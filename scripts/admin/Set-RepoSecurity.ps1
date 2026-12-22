<#
.SYNOPSIS
  Applies the QR Share repository security baseline with YOUR gh login.

.DESCRIPTION
  Run by a repo admin, not by a third-party app: least privilege (Saltzer &
  Schroeder, 1975). Idempotent (safe to re-run); prints one row per setting.
  It makes GitHub API calls and nothing else. Works on Windows PowerShell 5.1
  and PowerShell 7+.

  Baseline (each item is low-risk and reversible in Settings):
    1. Private vulnerability reporting       -> SECURITY.md points reporters here
    2. Dependabot alerts + security updates   -> GitHub Actions deps (.github/dependabot.yml)
    3. Secret scanning + push protection
    4. CodeQL default setup                   -> languages taken from what GitHub detects
    5. Actions: read-only GITHUB_TOKEN, cannot approve PRs, GitHub-owned actions only
    6. Wiki and Projects off                  -> smaller public write surface
    7. Ruleset "protect-main" on the default branch, no bypass (admins included):
         no deletion, no force-push, changes only through a PR, review threads
         resolved. 0 required approvals, so a solo maintainer can merge his own PR.
    8. Required status check "test" (from .github/workflows/ci.yml) on the same
       ruleset, added ONLY if ci.yml is on main; otherwise a SKIPPED row.

  v3 (2026-12-22): adds item 8 (CI gate). Items 1-7 and their rows are unchanged.

  v2 fixes (2026-12-22):
    - Ruleset lookup no longer uses `gh --jq` with embedded double quotes.
      Windows PowerShell 5.1 strips those quotes when calling native programs,
      so the filter became select(.name==protect-main), which jq parses as
      `protect - main` -> "function not defined: main/0". The lookup came back
      empty, the script POSTed a second ruleset with the same name, and GitHub
      answered 422. JSON is now parsed with ConvertFrom-Json instead.
    - CodeQL languages are derived from the repo (languages API + presence of
      .github/workflows), not hard-coded. 'actions' was requested while the
      repo had no workflow files -> 422 "languages ... not present".
    - Failures now show GitHub's full error body (message, errors[], docs URL).
      Under PS 5.1 + ErrorActionPreference=Stop, the first stderr line of a
      native command was thrown immediately and the JSON body was lost.

.EXAMPLE
  gh auth login            # once, as an org owner/admin
  .\Set-RepoSecurity.ps1
#>
#Requires -Version 5.1
[CmdletBinding()]
param([string]$Repo = 'taylor-consulting/qr-share-extension')

$ErrorActionPreference = 'Stop'   # fail-safe default: anything unexpected stops the step
$results = [System.Collections.Generic.List[object]]::new()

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

# --- Preconditions (fail closed) ---------------------------------------------
if (-not (Get-Command gh -ErrorAction SilentlyContinue)) { throw 'GitHub CLI (gh) not found. Install: winget install GitHub.cli' }
$null = & gh auth status 2>&1
if ($LASTEXITCODE -ne 0) { throw 'Not logged in. Run: gh auth login' }
$repoInfo = Invoke-Gh GET "repos/$Repo"
if ($repoInfo.permissions.admin -ne $true) { throw "Your gh account is not an admin of $Repo." }

# --- Settings 1-6 (unchanged API calls from v1) --------------------------------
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

# --- Setting 7: ruleset (same payload as ruleset-main.json) --------------------
# bypass_actors empty: no one, admins included, can skip the rules
# (fail-safe defaults). 0 approvals keeps a solo maintainer unblocked.
$ruleset = @{
  name          = 'protect-main'
  target        = 'branch'
  enforcement   = 'active'
  bypass_actors = @()
  conditions    = @{ ref_name = @{ include = @('~DEFAULT_BRANCH'); exclude = @() } }
  rules = @(
    @{ type = 'deletion' },
    @{ type = 'non_fast_forward' },
    @{ type = 'pull_request'; parameters = @{
        required_approving_review_count   = 0
        dismiss_stale_reviews_on_push     = $true
        require_code_owner_review         = $false
        require_last_push_approval        = $false
        required_review_thread_resolution = $true
        allowed_merge_methods             = @('merge', 'squash') } }
  )
}

# --- Setting 8: CI gate (required status check "test") ------------------------
# REQ-CI-01: merge into main is blocked until the CI job named "test" succeeds.
# Fail-safe in the other direction too: a required check that never reports
# locks main for everyone (bypass_actors is empty). So the rule is added ONLY
# when .github/workflows/ci.yml is on the default branch AND declares a job
# named "test". Otherwise the ruleset is written without it and a SKIPPED row
# says why. If the lookup itself errors, the ruleset is left untouched.
$ciContext       = 'test'    # == jobs.test.name in ci.yml; rename both together
$ciIntegrationId = 15368     # GitHub Actions app id: only Actions can satisfy the check
$ciPath          = '.github/workflows/ci.yml'
$ciState = $null; $ciError = $null
try {
  $file = Invoke-Gh GET "repos/$Repo/contents/$ciPath`?ref=$($repoInfo.default_branch)"
  $yml  = [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String(($file.content -replace '\s', '')))
  if ($yml -match "(?m)^\s+name:\s*['`"]?$ciContext['`"]?\s*(#.*)?$") { $ciState = 'present' }
  else { $ciState = 'noname' }
} catch {
  if ($_.Exception.Message -match 'HTTP 404') { $ciState = 'absent' } else { $ciError = $_.Exception.Message }
}
if ($ciState -eq 'present') {
  # strict=false: a solo maintainer is not forced to re-sync every PR with main
  # before merging; the push-to-main run of the same job still tests the merge
  # result. Flip to $true once several people merge concurrently.
  $ruleset.rules += @{ type = 'required_status_checks'; parameters = @{
      strict_required_status_checks_policy = $false
      do_not_enforce_on_create             = $false
      required_status_checks = @(@{ context = $ciContext; integration_id = $ciIntegrationId }) } }
}

Step 'Ruleset protect-main' {
  if ($ciError) { throw "Could not check $ciPath, ruleset left unchanged: $ciError" }
  # Upsert by name. Repo-level rulesets only (org rulesets are not editable here).
  $list = Invoke-Gh GET "repos/$Repo/rulesets?includes_parents=false&per_page=100"
  $found = @(@($list) | Where-Object { $_.name -eq $ruleset.name })
  if ($found.Count -gt 1) { throw "More than one ruleset named '$($ruleset.name)' (ids: $($found.id -join ', ')). Delete the extras in Settings > Rules." }
  if ($found.Count -eq 1) {
    Invoke-Gh PUT "repos/$Repo/rulesets/$($found[0].id)" $ruleset | Out-Null
    "updated id $($found[0].id)"
  } else {
    $new = Invoke-Gh POST "repos/$Repo/rulesets" $ruleset
    "created id $($new.id)"
  }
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

$results | Format-Table -AutoSize -Wrap
$failed = @($results | Where-Object { $_.Result -eq 'FAILED' })
if ($failed.Count -gt 0) {
  # Full, unwrapped error bodies so failures are diagnosable.
  $failed | Format-List Setting, Detail
  exit 1
}
