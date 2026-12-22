<#
.SYNOPSIS
  Applies the QR Share repository security baseline with YOUR gh login.

.DESCRIPTION
  Repository settings as code: this file plus the ruleset-*.json files next to
  it are the reviewed, versioned source of truth for the repo's GitHub
  security settings (REQ-ADM-01). Change them only through a pull request.

  Run by a repo admin, not by a third-party app: least privilege (Saltzer &
  Schroeder, 1975). Idempotent (safe to re-run); prints one row per setting.
  Re-running is also the drift check: each ruleset is read back after it is
  written and compared with its JSON file (REQ-ADM-03). It makes GitHub API
  calls and nothing else, holds no secrets (it uses the caller's gh login),
  and works on Windows PowerShell 5.1 and PowerShell 7+.

  Baseline (each item is low-risk and reversible in Settings):
    1. Private vulnerability reporting       -> SECURITY.md points reporters here
    2. Dependabot alerts + security updates   -> GitHub Actions deps (.github/dependabot.yml)
    3. Secret scanning + push protection
    4. CodeQL default setup                   -> languages taken from what GitHub detects
    5. Actions: read-only GITHUB_TOKEN, cannot approve PRs, GitHub-owned actions only
    6. Wiki and Projects off                  -> smaller public write surface
    7. Ruleset "protect-main" (ruleset-main.json) on the default branch, no
       bypass (admins included): no deletion, no force-push, changes only
       through a PR, review threads resolved. 0 required approvals, so a solo
       maintainer can merge his own PR.
    8. Required status check "test" (from .github/workflows/ci.yml) on the same
       ruleset, kept ONLY if ci.yml is on main; otherwise a SKIPPED row.
    9. Ruleset "protect-release-tags" (ruleset-tags.json) on refs/tags/v*:
       only the repository Admin role may create, move or delete a release
       tag (REQ-ADM-02). Pushing a v* tag starts the release workflow, so tag
       creation is the "publish" privilege; separation of privilege keeps it
       apart from ordinary write access. The release workflow never creates
       tags (gh release create --verify-tag), so no app/Actions bypass exists.

  Version history: CHANGELOG.md, entries "Set-RepoSecurity x.y.z".

.EXAMPLE
  gh auth login            # once, as an org owner/admin
  powershell -ExecutionPolicy Bypass -File scripts\admin\Set-RepoSecurity.ps1
#>
#Requires -Version 5.1
[CmdletBinding()]
param([string]$Repo = 'taylor-consulting/qr-share-extension')

$ScriptVersion = '4.0.0'           # semver; bump with a CHANGELOG entry (test/admin-script.test.js)
$ErrorActionPreference = 'Stop'    # fail-safe default: anything unexpected stops the step
$results = [System.Collections.Generic.List[object]]::new()
# Windows PowerShell 5.1 ships an extended type for System.Array that makes
# ConvertTo-Json emit {"value":[...],"Count":n} for some arrays, which would
# corrupt request bodies built from the JSON files. Removing it affects this
# session only; PowerShell 7 does not have it.
if ($PSVersionTable.PSVersion.Major -lt 6) { Remove-TypeData System.Array -ErrorAction SilentlyContinue }
Write-Host "Set-RepoSecurity $ScriptVersion  repo: $Repo"

function Format-GhError {
  # Turn gh stderr + GitHub's JSON error body into one readable line.
  param([string]$Stderr, [string]$Stdout)
  $parts = @()
  if ($Stderr) { $parts += $Stderr }
  try {
    $e = $Stdout | ConvertFrom-Json
    if ($e.message) { $parts += "message: $($e.message)" }
    foreach ($x in @($e.errors)) {
      if ($null -eq $x) { continue }
      if ($x -is [string]) { $parts += "error: $x" }
      else { $parts += "error: " + (($x.PSObject.Properties | ForEach-Object { "$($_.Name)=$($_.Value)" }) -join ', ') }
    }
    if ($e.documentation_url) { $parts += "docs: $($e.documentation_url)" }
  } catch { if ($Stdout) { $parts += "body: $Stdout" } }
  ($parts -join ' | ')
}

function Invoke-Gh {
  # One choke point for every API call (complete mediation, Saltzer & Schroeder).
  # Request bodies go through a UTF-8 temp file, never through argv, so no
  # shell/native-argument quoting can alter them. Returns parsed JSON or $null.
  param([string]$Method, [string]$Path, [object]$Body)
  # Local override: let stderr be captured as data instead of aborting on line 1.
  $ErrorActionPreference = 'Continue'
  $ghArgs = @('api', '-X', $Method, '-H', 'Accept: application/vnd.github+json',
              '-H', 'X-GitHub-Api-Version: 2022-11-28')
  $inFile = $null
  try {
    if ($null -ne $Body) {
      $inFile = [System.IO.Path]::GetTempFileName()
      $json = $Body | ConvertTo-Json -Depth 10 -Compress
      [System.IO.File]::WriteAllText($inFile, $json, (New-Object System.Text.UTF8Encoding $false))
      $ghArgs += @('--input', $inFile)
    }
    $ghArgs += $Path
    $all = & gh @ghArgs 2>&1
    $code = $LASTEXITCODE
  } finally {
    if ($inFile) { Remove-Item -LiteralPath $inFile -Force -ErrorAction SilentlyContinue }
  }
  $errLines = @($all | Where-Object { $_ -is [System.Management.Automation.ErrorRecord] } |
                ForEach-Object { $_.Exception.Message })
  $stdout = (@($all | Where-Object { $_ -isnot [System.Management.Automation.ErrorRecord] }) -join "`n").Trim()
  if ($code -ne 0) { throw (Format-GhError (($errLines -join ' ').Trim()) $stdout) }
  if ($stdout) { return ($stdout | ConvertFrom-Json) }
}

function Test-GhPath {
  # $true if the API path exists, $false on 404, rethrow anything else
  # (fail-safe: an auth or network error must not read as "absent").
  param([string]$Path)
  try { Invoke-Gh GET $Path | Out-Null; return $true }
  catch { if ($_.Exception.Message -match 'HTTP 404') { return $false }; throw }
}

function Step {
  # A step may return a short detail string; anything else is discarded.
  param([string]$Name, [scriptblock]$Action)
  try {
    $detail = @(& $Action | Where-Object { $_ -is [string] }) -join '; '
    $results.Add([pscustomobject]@{ Setting = $Name; Result = 'OK'; Detail = $detail })
  } catch {
    $results.Add([pscustomobject]@{ Setting = $Name; Result = 'FAILED'; Detail = $_.Exception.Message })
  }
}

function Read-Ruleset {
  # Desired state comes from the reviewed JSON file, not from a copy in this
  # script: one source of truth, so the two cannot silently disagree.
  param([string]$FileName)
  $path = Join-Path $PSScriptRoot $FileName
  if (-not (Test-Path -LiteralPath $path)) { throw "Missing $path (run the script from a clone of the repo)." }
  [System.IO.File]::ReadAllText($path, [System.Text.Encoding]::UTF8) | ConvertFrom-Json
}

function Get-RulesetDiff {
  # Compares the security-relevant parts of a live ruleset with the desired
  # one. Returns one string per difference; empty means no drift.
  param([object]$Live, [object]$Want)
  $d = @()
  $norm = { param($xs) (@($xs) | Where-Object { $null -ne $_ } | ForEach-Object { "$_" } | Sort-Object) -join ',' }
  foreach ($k in 'target', 'enforcement') { if ("$($Live.$k)" -ne "$($Want.$k)") { $d += "$k is '$($Live.$k)', want '$($Want.$k)'" } }
  foreach ($k in 'include', 'exclude') {
    $l = & $norm $Live.conditions.ref_name.$k; $w = & $norm $Want.conditions.ref_name.$k
    if ($l -ne $w) { $d += "ref_name.$k is [$l], want [$w]" }
  }
  $l = & $norm (@($Live.rules) | ForEach-Object { $_.type }); $w = & $norm (@($Want.rules) | ForEach-Object { $_.type })
  if ($l -ne $w) { $d += "rules are [$l], want [$w]" }
  $actor = { param($xs) & $norm (@($xs) | Where-Object { $_ } | ForEach-Object { "$($_.actor_type):$($_.actor_id):$($_.bypass_mode)" }) }
  $l = & $actor $Live.bypass_actors; $w = & $actor $Want.bypass_actors
  if ($l -ne $w) { $d += "bypass_actors are [$l], want [$w]" }
  $checks = { param($rs) & $norm (@($rs.rules) | Where-Object { $_.type -eq 'required_status_checks' } |
              ForEach-Object { @($_.parameters.required_status_checks) } | ForEach-Object { "$($_.context):$($_.integration_id)" }) }
  $l = & $checks $Live; $w = & $checks $Want
  if ($l -ne $w) { $d += "required checks are [$l], want [$w]" }
  , $d
}

function Set-Ruleset {
  # Upsert by name (repo-level rulesets only; org rulesets are not editable
  # here), then read back and verify: trust, but verify the end state.
  param([object]$Want)
  $list = Invoke-Gh GET "repos/$Repo/rulesets?includes_parents=false&per_page=100"
  $found = @(@($list) | Where-Object { $_.name -eq $Want.name })
  if ($found.Count -gt 1) { throw "More than one ruleset named '$($Want.name)' (ids: $($found.id -join ', ')). Delete the extras in Settings > Rules." }
  if ($found.Count -eq 1) {
    $id = $found[0].id
    Invoke-Gh PUT "repos/$Repo/rulesets/$id" $Want | Out-Null
    $verb = 'updated'
  } else {
    $id = (Invoke-Gh POST "repos/$Repo/rulesets" $Want).id
    $verb = 'created'
  }
  $live = Invoke-Gh GET "repos/$Repo/rulesets/$id"
  $diff = Get-RulesetDiff $live $Want
  if ($diff.Count -gt 0) { throw "$verb id $id but read-back differs: $($diff -join '; ')" }
  "$verb id $id, read-back matches $($Want.name)"
}

# --- Preconditions (fail closed) ---------------------------------------------
if (-not (Get-Command gh -ErrorAction SilentlyContinue)) { throw 'GitHub CLI (gh) not found. Install: winget install GitHub.cli' }
$null = & gh auth status 2>&1
if ($LASTEXITCODE -ne 0) { throw 'Not logged in. Run: gh auth login' }
$repoInfo = Invoke-Gh GET "repos/$Repo"
if ($repoInfo.permissions.admin -ne $true) { throw "Your gh account is not an admin of $Repo." }
# Load both desired-state files before changing anything: a missing or broken
# file stops the run here instead of half-way through.
$mainRuleset = Read-Ruleset 'ruleset-main.json'
$tagRuleset  = Read-Ruleset 'ruleset-tags.json'

# --- Settings 1-6 ------------------------------------------------------------
Step 'Private vulnerability reporting' { Invoke-Gh PUT "repos/$Repo/private-vulnerability-reporting" }
Step 'Dependabot alerts'               { Invoke-Gh PUT "repos/$Repo/vulnerability-alerts" }
Step 'Dependabot security updates'     { Invoke-Gh PUT "repos/$Repo/automated-security-fixes" }
Step 'Secret scanning + push protection' {
  Invoke-Gh PATCH "repos/$Repo" @{ security_and_analysis = @{
    secret_scanning                 = @{ status = 'enabled' }
    secret_scanning_push_protection = @{ status = 'enabled' } } }
}
Step 'CodeQL default setup' {
  # GitHub linguist name -> CodeQL default-setup slug. Unknown names are skipped.
  $map = @{ 'JavaScript' = 'javascript-typescript'; 'TypeScript' = 'javascript-typescript'
            'Python' = 'python'; 'Ruby' = 'ruby'; 'Go' = 'go'; 'Java' = 'java-kotlin'
            'Kotlin' = 'java-kotlin'; 'C' = 'c-cpp'; 'C++' = 'c-cpp'; 'C#' = 'csharp'
            'Swift' = 'swift' }
  $detected = Invoke-Gh GET "repos/$Repo/languages"
  $langs = @(@($detected.PSObject.Properties.Name) | ForEach-Object { $map[$_] } |
             Where-Object { $_ } | Sort-Object -Unique)
  # 'actions' only if workflow files exist on the default branch.
  if (Test-GhPath "repos/$Repo/contents/.github/workflows") { $langs += 'actions' }
  $body = @{ state = 'configured'; query_suite = 'default' }
  if ($langs.Count -gt 0) { $body.languages = $langs }
  try {
    Invoke-Gh PATCH "repos/$Repo/code-scanning/default-setup" $body | Out-Null
    if ($langs.Count -gt 0) { "languages: $($langs -join ', ')" } else { 'languages: auto (GitHub-selected)' }
  } catch {
    # Fallback: GitHub's own detection can lag the languages API. Omit the
    # list and let GitHub choose rather than fail the whole step.
    if ($body.ContainsKey('languages') -and $_.Exception.Message -match 'not present') {
      $body.Remove('languages')
      Invoke-Gh PATCH "repos/$Repo/code-scanning/default-setup" $body | Out-Null
      'languages: auto (GitHub-selected; explicit list was rejected)'
    } else { throw }
  }
}
Step 'Actions: GITHUB_TOKEN read-only, cannot approve PRs' {
  Invoke-Gh PUT "repos/$Repo/actions/permissions/workflow" @{
    default_workflow_permissions = 'read'; can_approve_pull_request_reviews = $false }
}
Step 'Actions: GitHub-owned actions only' {
  Invoke-Gh PUT "repos/$Repo/actions/permissions" @{ enabled = $true; allowed_actions = 'selected' }
  Invoke-Gh PUT "repos/$Repo/actions/permissions/selected-actions" @{
    github_owned_allowed = $true; verified_allowed = $false; patterns_allowed = @() }
}
Step 'Wiki and Projects off' { Invoke-Gh PATCH "repos/$Repo" @{ has_wiki = $false; has_projects = $false } }

# --- Settings 7-8: protect-main + CI gate ------------------------------------
# REQ-CI-01: merge into main is blocked until the CI job named "test" succeeds.
# Fail-safe in the other direction too: a required check that never reports
# locks main for everyone (bypass_actors is empty). So the required check from
# ruleset-main.json is kept ONLY when .github/workflows/ci.yml is on the
# default branch AND declares a job named after the check. Otherwise it is
# dropped and a SKIPPED row says why. If the lookup errors, nothing is written.
$ciRule = @(@($mainRuleset.rules) | Where-Object { $_.type -eq 'required_status_checks' })
if ($ciRule.Count -ne 1 -or @($ciRule[0].parameters.required_status_checks).Count -ne 1) {
  throw 'ruleset-main.json must contain exactly one required_status_checks rule with one check.'
}
$ciCheck         = @($ciRule[0].parameters.required_status_checks)[0]
$ciContext       = $ciCheck.context          # == jobs.test.name in ci.yml; rename both together
$ciIntegrationId = $ciCheck.integration_id   # GitHub Actions app id: only Actions can satisfy it
$ciPath          = '.github/workflows/ci.yml'
$ciState = $null; $ciError = $null
try {
  $file = Invoke-Gh GET "repos/$Repo/contents/$ciPath`?ref=$($repoInfo.default_branch)"
  $yml  = [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String(($file.content -replace '\s', '')))
  if ($yml -match "(?m)^\s+name:\s*['`"]?$([regex]::Escape($ciContext))['`"]?\s*(#.*)?$") { $ciState = 'present' }
  else { $ciState = 'noname' }
} catch {
  if ($_.Exception.Message -match 'HTTP 404') { $ciState = 'absent' } else { $ciError = $_.Exception.Message }
}
if ($ciState -ne 'present') {
  $mainRuleset.rules = @(@($mainRuleset.rules) | Where-Object { $_.type -ne 'required_status_checks' })
}

Step 'Ruleset protect-main' {
  if ($ciError) { throw "Could not check $ciPath, ruleset left unchanged: $ciError" }
  Set-Ruleset $mainRuleset
}

$ciRow = "Required check: $ciContext (CI)"
$rulesetOk = (@($results | Where-Object { $_.Setting -eq 'Ruleset protect-main' -and $_.Result -eq 'OK' }).Count -eq 1)
switch ($ciState) {
  'present' {
    if ($rulesetOk) { $results.Add([pscustomobject]@{ Setting = $ciRow; Result = 'OK'
        Detail = "required on protect-main (integration_id $ciIntegrationId, strict=false)" }) }
    else { $results.Add([pscustomobject]@{ Setting = $ciRow; Result = 'FAILED'; Detail = 'ruleset write failed, see above' }) }
  }
  'absent' { $results.Add([pscustomobject]@{ Setting = $ciRow; Result = 'SKIPPED'
      Detail = "add ci.yml first: $ciPath is not on $($repoInfo.default_branch); merge it, then re-run" }) }
  'noname' { $results.Add([pscustomobject]@{ Setting = $ciRow; Result = 'SKIPPED'
      Detail = "add ci.yml first: $ciPath has no job named '$ciContext'; not requiring a check that would never report" }) }
  default  { $results.Add([pscustomobject]@{ Setting = $ciRow; Result = 'FAILED'; Detail = "lookup error: $ciError" }) }
}

# --- Setting 9: release tags (REQ-ADM-02) ------------------------------------
# Bypass = RepositoryRole actor_id 5 (Admin). GitHub does not document the
# role ids (community-established: 2 maintain, 4 write, 5 admin), so the
# read-back in Set-Ruleset confirms what GitHub stored. Check the bypass list
# under Settings > Rules > protect-release-tags shows "Repository admin".
Step 'Ruleset protect-release-tags (v*)' { Set-Ruleset $tagRuleset }

$results | Format-Table -AutoSize -Wrap
$failed = @($results | Where-Object { $_.Result -eq 'FAILED' })
if ($failed.Count -gt 0) {
  # Full, unwrapped error bodies so failures are diagnosable.
  $failed | Format-List Setting, Detail
  exit 1
}
