#!/usr/bin/env node
// Maintainer tool (NOT shipped in the extension): reports whether the vendored
// Project Nayuki library has moved upstream since we pinned and last reviewed it.
//
// Design notes
// - Detect, never auto-apply. Updating vendored code stays a human, reviewed
//   change (diff review, re-derive, re-pin hashes, golden fixtures), the same
//   "separation of mechanism and decision" as a change-control board. This
//   script only gathers facts.
// - Least privilege: read-only GETs to one hard-coded host (api.github.com).
//   Nothing downloaded is executed or written to disk. An optional GITHUB_TOKEN
//   is used only to raise the API rate limit.
// - Single source of truth: vendor/<component>/vendor.json, one per component
//   (layout and pins asserted by test/vendor.test.js). Adding a vendor needs no
//   change here.
//
// Usage:  node scripts/check-vendor-upstream.mjs
// Exit:   worst result over all components: 0 up to date · 2 newer upstream TAG ·
//         3 untagged upstream changes to a vendored file since its last review · 1 error
// Stdout: a Markdown report (used verbatim as the GitHub issue body by CI).

import { readFileSync, readdirSync, statSync } from 'node:fs';

const API = 'https://api.github.com';
const SLUG = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const SHA = /^[0-9a-f]{40}$/;
const VENDOR = new URL('../vendor/', import.meta.url);

function loadComponents() {
  return readdirSync(VENDOR)
    .filter((c) => c !== 'README.md' && statSync(new URL(c, VENDOR)).isDirectory())
    .sort()
    .map((c) => {
      const meta = JSON.parse(readFileSync(new URL(`${c}/vendor.json`, VENDOR), 'utf8'));
      if (!SLUG.test(meta.repository) || !SHA.test(meta.pinned.commit) || !SHA.test(meta.reviewed.upstreamCommit)) {
        throw new Error(`vendor/${c}/vendor.json: malformed repository or commit`);
      }
      return { dir: c, ...meta };
    });
}

async function gh(path) {
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'qr-share-vendor-check' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await fetch(API + path, { headers, redirect: 'error', signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`GitHub API ${res.status} for ${path}`);
  return res.json();
}

const semver = (t) => (/^v?(\d+)\.(\d+)\.(\d+)$/.exec(t) || []).slice(1).map(Number);
const newer = (a, b) => { // is tag a > tag b ?
  const [x, y] = [semver(a), semver(b)];
  if (x.length !== 3 || y.length !== 3) return false;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
};
// Commit messages end up in an issue body: keep one line, cap length, and
// defuse @mentions / Markdown links so upstream text cannot ping or phish.
const clean = (s) => s.split('\n')[0].slice(0, 120).replace(/@/g, '@\u200b').replace(/[[\]<>]/g, '');

async function checkComponent(meta) {
  const { repository, upstreamFile, pinned, reviewed } = meta;
  const repoInfo = await gh(`/repos/${repository}`);
  const tags = await gh(`/repos/${repository}/tags?per_page=100`);
  const newerTags = tags.map((t) => t.name).filter((n) => newer(n, pinned.tag))
    .sort((a, b) => (newer(a, b) ? -1 : 1));

  const cmp = await gh(`/repos/${repository}/compare/${reviewed.upstreamCommit}...${repoInfo.default_branch}`);
  const fileChanged = (cmp.files || []).some((f) => f.filename === upstreamFile);
  const fileCommits = fileChanged
    ? await gh(`/repos/${repository}/commits?path=${encodeURIComponent(upstreamFile)}&sha=${repoInfo.default_branch}&per_page=30`)
    : [];
  // Only commits that are actually newer than the review point (the review
  // commit itself need not touch the file, so we cannot just "walk until it").
  const sinceReview = new Set((cmp.commits || []).map((c) => c.sha));
  const unreviewed = fileCommits.filter((c) => sinceReview.has(c.sha));

  const base = `https://github.com/${repository}`;
  const lines = [
    `## \`vendor/${meta.dir}/\`: ${meta.name}`,
    '',
    `- Pinned: \`${pinned.tag}\` ([${pinned.commit.slice(0, 10)}](${base}/commit/${pinned.commit}))`,
    `- Last reviewed upstream commit: [${reviewed.upstreamCommit.slice(0, 10)}](${base}/commit/${reviewed.upstreamCommit}) on ${reviewed.date}`,
    `- Upstream \`${repoInfo.default_branch}\` is ${cmp.ahead_by} commit(s) ahead of the last review`,
    '',
  ];
  if (newerTags.length) {
    lines.push(`### Newer upstream tag(s): ${newerTags.map((t) => `\`${t}\``).join(', ')}`,
      `Diff: ${base}/compare/${pinned.tag}...${newerTags[0]}`, '');
  }
  if (unreviewed.length) {
    lines.push(`### Unreviewed commits touching \`${upstreamFile}\``);
    for (const c of unreviewed) {
      lines.push(`- [${c.sha.slice(0, 10)}](${base}/commit/${c.sha}) ${c.commit.committer.date.slice(0, 10)} ${clean(c.commit.message)}`);
    }
    lines.push('');
  }
  if (!newerTags.length && !unreviewed.length) lines.push('Up to date: no newer tag and no unreviewed changes to the vendored file.');
  else lines.push(`Next step: follow "Updating (maintainers)" in vendor/${meta.dir}/README.md. Either update the pin, or record the review in vendor/${meta.dir}/vendor.json (\`reviewed\`).`);

  return { report: lines.join('\n'), code: newerTags.length ? 2 : unreviewed.length ? 3 : 0 };
}

async function main() {
  const results = [];
  for (const meta of loadComponents()) results.push(await checkComponent(meta)); // sequential: gentle on rate limits
  console.log(['# Vendored dependency check', ...results.map((r) => r.report)].join('\n\n'));
  const codes = results.map((r) => r.code); // a new tag (2) outranks untagged changes (3)
  return codes.includes(2) ? 2 : codes.includes(3) ? 3 : 0;
}

main().then((code) => process.exit(code), (err) => { console.error(String(err.message || err)); process.exit(1); });
