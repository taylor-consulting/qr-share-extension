# Releasing QR Share

Downloads live in one place: **GitHub Releases**,
https://github.com/taylor-consulting/qr-share-extension/releases/latest.
Releases are built and published by
[`.github/workflows/release.yml`](../.github/workflows/release.yml), not from
anyone's laptop. Traceability: OD-5, REQ-REL-01..05 ([SPEC.md](SPEC.md) §2a),
[features/release.feature](../features/release.feature), E-REL-01..05
([EVALS.md](EVALS.md) §2b).

## Why it works this way

| Choice | Reason |
|---|---|
| Build in CI from a tag on `main` | Only code that went through a PR (the `protect-main` ruleset) can ship. A laptop build would be an unreviewed, unrecorded path to users. |
| Two jobs: `build` (read-only) and `release` (write) | Least privilege and privilege separation (Saltzer & Schroeder, 1975): the job that runs repository code cannot write; the job that can write runs no repository code. |
| Tag = `manifest.json` = `package.json` = CHANGELOG section, or fail | Complete mediation at the one point where a version becomes public (`scripts/release-check.mjs`). |
| Build twice, require identical bytes | Reproducible builds: anyone can rebuild the tag and compare SHA-256 values. |
| Build-provenance attestation | SLSA provenance: a signed statement of which repo, workflow and commit produced each zip, checkable with `gh attestation verify`. |
| Never overwrite an existing release | Fail-safe: a published version is immutable. Fixes ship as a new patch version. |

## Steps

1. **Bump the version** on a branch, in one PR:
   * `manifest.json` `"version"` and `package.json` `"version"`, both `X.Y.Z`.
   * `CHANGELOG.md`: rename `## [Unreleased]` to `## [X.Y.Z] — YYYY-MM-DD` and
     add a fresh empty `## [Unreleased]` above it.
   * Check locally: `node scripts/release-check.mjs --tag vX.Y.Z` and `npm test`.
   * Run the manual checklist (EVALS.md §3) in Chrome, Edge, Dia and Firefox.
2. **Merge the PR** into `main` (CI `test` must be green).
3. **Tag the merge commit on `main`** and push the tag:
   ```bash
   git switch main
   git pull --ff-only
   git tag -a vX.Y.Z -m "QR Share vX.Y.Z"
   git push origin vX.Y.Z
   ```
   Or in the GitHub web UI: *Releases → Draft a new release → Choose a tag →*
   type `vX.Y.Z`, target `main`, and **Publish**. That creates the tag, but the
   workflow then stops at "release already exists" because you just created
   the release by hand. Prefer the git commands above.
4. **The workflow publishes** (Actions tab → *Release*): tests, version
   checks, the "commit is on main" check, reproducible package, SHA256SUMS,
   attestation, then `gh release create` with notes taken from the CHANGELOG
   section.
5. **Verify** the published release (E-REL-03..05):
   ```bash
   gh release download vX.Y.Z --repo taylor-consulting/qr-share-extension --dir /tmp/qr
   cd /tmp/qr && sha256sum --check SHA256SUMS
   gh attestation verify qr-share-chromium.zip --repo taylor-consulting/qr-share-extension
   gh attestation verify qr-share-firefox.zip  --repo taylor-consulting/qr-share-extension
   ```
   Then install the downloaded zips in each browser (README → Download).

**Dry run** without publishing: Actions → *Release* → *Run workflow* on
`main`. It runs the `build` job only.

## If something fails

| Symptom | Fix |
|---|---|
| `tag version A != manifest.json version "B"` | You tagged before merging the bump. Delete the tag (`git push origin :refs/tags/vX.Y.Z`; `git tag -d vX.Y.Z`), merge the bump, tag again. |
| `CHANGELOG.md has no non-empty "## [X.Y.Z]" section` | Add the section in a PR, then re-tag as above. |
| `Commit … is not on main` | The tag points at a branch commit. Delete it and tag the merge commit on `main`. |
| `A release for vX.Y.Z already exists` | By design. Bump to the next patch version. (If the existing one is a hand-made **draft**, delete the draft first, then re-run the failed workflow.) |
| Locally, `vendor/qrcodegen/*` "matches its pinned SHA-256" fails, or E-EOL-01 reports CRLF | Your Windows checkout converted LF to CRLF (`core.autocrlf=true`). `.gitattributes` prevents this for new checkouts. For an existing clone: commit or stash your edits, delete the listed files, run `git checkout -- .`. Never re-pin the hashes to the CRLF values. |

## Repository settings (admin)

* **Tag ruleset `protect-release-tags`** for `refs/tags/v*` is defined in
  `scripts/admin/ruleset-tags.json` and applied by
  `scripts/admin/Set-RepoSecurity.ps1` (REQ-ADM-02). Only the repository Admin
  role can create, move or delete a `v*` tag, so only an admin can start a
  release. Apply it before pushing the first tag. The fixes in the table above
  that delete a tag also need the Admin role.
* **Immutable releases** (Settings → General → Releases), if available on the
  plan: assets and tags of a published release can no longer be changed.

## v1.1.0 (bootstrap)

v1.1.0 was tagged in the CHANGELOG before this workflow existed. A **draft**
v1.1.0 release with locally built zips (checksums, no attestation) was created
as an immediate download place. When `release.yml` is on `main`, you can either:

* **(recommended) delete the draft** and push tag `v1.1.0` on `main` to get a
  CI-built, attested release, or
* **publish the draft** as-is (no attestation). The tag push it creates
  triggers the workflow, which then stops at "release already exists". That
  is expected.
