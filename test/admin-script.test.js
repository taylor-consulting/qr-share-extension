// Evals E-ADM-01..03 — repository settings as code (REQ-ADM-01..03).
//
// scripts/admin/ holds the reviewed desired state of the repo's GitHub
// security settings. The live API cannot be called from CI (it needs an
// admin), so these static checks guard the parts a careless edit could
// weaken: the rulesets' rules and bypass lists, version/CHANGELOG sync, and
// the script's PowerShell 5.1 constraints.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (rel) => readFileSync(new URL(rel, root), 'utf8');
const ps1 = read('scripts/admin/Set-RepoSecurity.ps1');
const main = JSON.parse(read('scripts/admin/ruleset-main.json'));
const tags = JSON.parse(read('scripts/admin/ruleset-tags.json'));
const types = (rs) => rs.rules.map((r) => r.type).sort();

test('E-ADM-01: protect-main keeps its rules, no bypass, and requires the CI job', () => {
  assert.equal(main.name, 'protect-main');
  assert.equal(main.target, 'branch');
  assert.equal(main.enforcement, 'active');
  assert.deepEqual(main.conditions.ref_name.include, ['~DEFAULT_BRANCH']);
  assert.deepEqual(main.bypass_actors, [], 'no one, admins included, may bypass main');
  assert.deepEqual(types(main), ['deletion', 'non_fast_forward', 'pull_request', 'required_status_checks']);
  const checks = main.rules.find((r) => r.type === 'required_status_checks').parameters.required_status_checks;
  assert.deepEqual(checks, [{ context: 'test', integration_id: 15368 }]);
  // The check must name a real job, or it would never report and lock main.
  assert.match(read('.github/workflows/ci.yml'), /^\s+name:\s*['"]?test['"]?\s*(#.*)?$/m);
});

test('E-ADM-02: v* tags are protected and only the repository Admin role may bypass', () => {
  assert.equal(tags.name, 'protect-release-tags');
  assert.equal(tags.target, 'tag');
  assert.equal(tags.enforcement, 'active');
  assert.deepEqual(tags.conditions.ref_name, { include: ['refs/tags/v*'], exclude: [] });
  for (const t of ['creation', 'update', 'deletion']) assert.ok(types(tags).includes(t), `rule ${t} missing`);
  // Least privilege: exactly one bypass, the Admin repository role (id 5).
  // No Integration (apps, Actions) and no OrganizationAdmin bypass.
  assert.deepEqual(tags.bypass_actors, [{ actor_id: 5, actor_type: 'RepositoryRole', bypass_mode: 'always' }]);
});

test('E-ADM-02: the release workflow never creates tags itself', () => {
  let release;
  try { release = read('.github/workflows/release.yml'); } catch { return; } // not merged yet
  assert.match(release, /--verify-tag/);
  assert.doesNotMatch(release, /git\s+push\b[^\n]*\btags?\b|git\s+tag\s+(?!-l|--list)/);
});

test('E-ADM-03: the script reads both ruleset files and is versioned in CHANGELOG', () => {
  const v = ps1.match(/^\$ScriptVersion = '(\d+\.\d+\.\d+)'/m);
  assert.ok(v, 'semver $ScriptVersion missing');
  assert.ok(read('CHANGELOG.md').includes(`Set-RepoSecurity ${v[1]}`), `CHANGELOG has no "Set-RepoSecurity ${v[1]}" entry`);
  assert.match(ps1, /Read-Ruleset 'ruleset-main\.json'/);
  assert.match(ps1, /Read-Ruleset 'ruleset-tags\.json'/);
  assert.match(ps1, /Get-RulesetDiff \$live \$Want/, 'rulesets must be read back and compared');
});

test('E-ADM-03: the script holds no secrets and stays PowerShell 5.1-safe', () => {
  assert.doesNotMatch(ps1, /gh[pousr]_[A-Za-z0-9]{20,}|github_pat_|Authorization:/i, 'no tokens in the script');
  // Without a BOM, Windows PowerShell 5.1 reads files as ANSI: keep it ASCII.
  assert.ok(/^[\x09\x0a\x0d\x20-\x7e]*$/.test(ps1), 'Set-RepoSecurity.ps1 must be pure ASCII');
  // 5.1 strips inner double quotes from native arguments; bodies go via --input.
  assert.doesNotMatch(ps1, /--jq/);
});
