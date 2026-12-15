#requires -Version 7.0
# Non-interactive push for the agent-push skill. agentPush.json beside this script says which
# steps this repo has; -Context prints them (and only them) plus what the agent needs to write
# buildNotes.txt. The default mode validates the message, folds checkpoint commits, runs
# prePush.ps1 and push.ps1 quietly, pushes the wiki clone, then reports.
# -Tags prints 10 candidate version tags; -SetTag writes the one the user picked.
# -Wiki pushes only the wiki clone (after a wiki rebase conflict was resolved by hand).
# -Quick pushes changes that touch no app files (agentPush.json "appPaths"): plain line 1, no build notes, tag, checks or wiki.
[CmdletBinding()]
param([switch]$Context, [switch]$Tags, [string]$SetTag, [switch]$Wiki, [switch]$Quick, [string]$ApprovedRange)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\scriptHelper.ps1"
Set-Location -LiteralPath $repoRoot

$settings = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'agentPush.json') -Raw | ConvertFrom-Json
$steps = @(
    if ($settings.buildNotes) { 'buildNotes' }
    if ($settings.tags) { 'tag' }
    'message'
    if ($settings.tests) { 'tests' }
    'push'
    if ($settings.wiki) { 'wiki' }
)
$wikiDir = if ($settings.wiki) { [IO.Path]::GetFullPath((Join-Path $repoRoot $settings.wiki)) }
$current = requireVersion

if ($Tags -or $SetTag) {
    if (-not $settings.tags) { throw 'Version tags are off for this repo (agentPush.json "tags").' }
    if ($Tags) { getVersionTags 10; return }
    $set = setVersionTag $SetTag
    Write-Host "line 1: v$current $set [<label> > <summary>]  (inside [ ]: max $(getSubjectBudget "v$current $set") chars)"
    return
}
$tagWord = requireVersionTag

# Pushes the wiki clone: commits any change, rebases onto the remote, pushes. A rebase conflict stops
# here for the agent to merge by hand; then `agentPush.ps1 -Wiki` finishes the push.
function pushWiki {
    if (-not (Test-Path -LiteralPath (Join-Path $wikiDir '.git'))) { throw "Wiki clone not found: $wikiDir" }
    if (git -C $wikiDir status --porcelain) {
        runNativeCommand git @('-C', $wikiDir, 'add', '-A') 'wiki git add'
        runNativeCommand git @('-C', $wikiDir, 'commit', '-q', '-m', "Update wiki for $(Split-Path $repoRoot -Leaf) $current") 'wiki git commit'
    }
    git -C $wikiDir pull --rebase -q
    if ($LASTEXITCODE) {
        git -C $wikiDir status --short
        throw "Wiki rebase stopped on conflicts in $wikiDir. Merge each file by hand, then run agentPush.ps1 -Wiki."
    }
    runNativeCommand git @('-C', $wikiDir, 'push', '-q') 'wiki git push'
    Write-Host "--- wiki pushed $(git -C $wikiDir rev-parse --short=7 HEAD)"
}

if ($Wiki) {
    if (-not $settings.wiki) { throw 'This repo has no wiki step (agentPush.json "wiki").' }
    if (git -C $wikiDir status --porcelain | Where-Object { $_ -match '^(UU|AA|DD) ' }) { throw "Wiki still has unmerged files in $wikiDir." }
    if (Test-Path -LiteralPath (Join-Path $wikiDir '.git/rebase-merge')) {
        runNativeCommand git @('-C', $wikiDir, '-c', 'core.editor=true', 'rebase', '--continue') 'wiki rebase --continue'
    }
    pushWiki
    return
}


function invokePushGit {
    git @args
    if ($LASTEXITCODE) { throw "git $args failed." }
}

# Review and push the same branch. Pin both ends so approval cannot cover a different set of commits.
$pushBranch = invokePushGit symbolic-ref --quiet --short HEAD
$upstream = invokePushGit rev-parse --symbolic-full-name '@{u}'
if ($upstream -cne "refs/remotes/origin/$pushBranch") { throw "Expected origin/$pushBranch as upstream, found $upstream." }
$pushBase = invokePushGit rev-parse $upstream
$pushTip = invokePushGit rev-parse HEAD
if ((invokePushGit merge-base $pushBase $pushTip) -ne $pushBase) { throw "Branch is behind or diverged from origin/$pushBranch." }
$pushRange = "$pushBase..$pushTip"
$unpushed = @(invokePushGit log --reverse --format='%h %s' $pushRange)
$needsApproval = [bool]($unpushed | Where-Object { $_ -notmatch '^\w+ checkpoint:' })
$fold = $unpushed.Count -gt 0 -and -not $needsApproval
$pushOnly = $needsApproval -and -not (invokePushGit status --porcelain)
if (-not $unpushed -and -not (invokePushGit status --porcelain)) {
    if ($Context) { Write-Host 'Nothing to commit or push.'; return }
    throw 'Nothing to commit or push.'
}
if (-not $Context -and ($needsApproval -or $ApprovedRange) -and $ApprovedRange -cne $pushRange) {
    throw 'Missing or stale approval. Run -Context and confirm the listed commits before pushing.'
}

function showPushPlan {
    if ($fold) { Write-Host "NOTE: $($unpushed.Count) checkpoint commit(s) will be folded into this push." }
    if ($needsApproval) {
        Write-Host 'ACTION: Ask before pushing these existing commits unchanged:'
        $unpushed
        Write-Host "After approval, pass -ApprovedRange $pushRange"
    }
}

function assertPushHead {
    if ((invokePushGit symbolic-ref --short HEAD) -cne $pushBranch -or (invokePushGit rev-parse HEAD) -ne $pushTip) {
        throw 'Branch changed during checks. Run -Context again.'
    }
}

$notesChanged = -not $pushOnly -and (testBuildNotesChanged)
$unbumped = if ($settings.version) { getUnbumpedCodeChanges } else { @() }
$bumpFix = "Code changed but the version is still $current. Run .scripts\bumpVersion.ps1, update this " +
    "session's buildNotes.md heading and Version bullet, then rerun agentPush.ps1 -Context."

# Folds checkpoint commits, runs each script in-process (closeOut is a no-op when not the -File
# entry; log tail printed only on failure), then reports the pushed commit.
function invokePushScripts {
    param([Parameter(Mandatory)][string[]]$Scripts)
    assertPushHead
    if ($fold) {
        invokePushGit reset -q --soft $pushBase
        $pushTip = $pushBase
        Write-Host "Folded $($unpushed.Count) checkpoint commit(s); their changes are staged."
    }
    foreach ($step in $Scripts) {
        if ($step -eq 'push') {
            Set-Location -LiteralPath $repoRoot
            assertPushHead
            if ($pushOnly) {
                if (invokePushGit status --porcelain) { throw 'Checks changed the working tree. Run -Context again.' }
                invokePushGit push -q origin "${pushTip}:refs/heads/$pushBranch"
                continue
            }
        }
        $log = [Collections.Generic.List[string]]::new()
        try { & "$PSScriptRoot\$step.ps1" *>&1 | ForEach-Object { $log.Add("$_") } }
        catch {
            $log | Select-Object -Last 40
            throw "$step.ps1 failed: $_"
        }
        Write-Host "$step.ps1 passed."
    }
    Set-Location -LiteralPath $repoRoot
    Write-Host "--- pushed to origin/$pushBranch"
    invokePushGit log --reverse --format='%h %B' --name-status "$pushBase..HEAD"
}

# Quick push: no path changed since the upstream may match agentPush.json "appPaths"; an app file
# needs the full push (version, build notes, checks, wiki).
if ($Quick) {
    if (-not $settings.appPaths) { throw 'agentPush.json has no "appPaths"; quick push needs it.' }
    $blockers = @(@(git -c core.quotepath=false diff --name-only '@{u}') + @(git -c core.quotepath=false ls-files -o --exclude-standard) |
        Where-Object { $_ -and $_ -match $settings.appPaths -and $_ -notmatch '\.md$' })
    if ($Context) {
        Write-Host "branch: $(git branch --show-current)"
        if ($blockers) {
            Write-Host "ACTION: not a quick push (app files changed); use the full push. App files: $($blockers -join ', ')"
            return
        }
        showPushPlan
        if ($pushOnly) { Write-Host 'steps: push'; return }
        Write-Host 'steps: message, push'
        Write-Host 'line 1: a plain summary, 72 characters or fewer, no version or tag; body optional'
        Write-Host 'message file: buildNotes.txt at the repo root (git-ignored)'
        Write-Host '--- status'
        git status --short 2>$null
        Write-Host '--- last 10 subjects'
        git log -10 --format=%s
        if (-not $pushOnly -and $notesChanged) { Write-Host 'WARN: buildNotes.txt already holds a new message; overwrite it.' }
        return
    }
    if ($blockers) { throw "Not a quick push (app files changed); use the full push. App files: $($blockers -join ', ')" }
    if (-not $pushOnly) {
        if (-not $notesChanged) { throw 'buildNotes.txt (repo root) has no new message: missing, empty, or line 1 matches the last commit; write the new message first.' }
        $subject = @([IO.File]::ReadAllLines($buildNotes))[0].Trim()
        if ($subject.Length -gt 72) { throw "Line 1 is $($subject.Length) characters; the limit is 72." }
        if ($subject -match '[^\x20-\x7E]') { throw 'Line 1 must be plain ASCII.' }
    }
    invokePushScripts @('push')
    return
}

if ($Context) {
    Write-Host "branch: $(git branch --show-current)  version: $current $tagWord"
    showPushPlan
    if ($pushOnly) { $steps = @('push') }
    Write-Host "steps: $($steps -join ', ')"
    Write-Host "line 1: v$current $tagWord [<label> > <summary>]  (inside [ ]: max $(getSubjectBudget "v$current $tagWord") chars)"
    Write-Host 'message file: buildNotes.txt at the repo root (git-ignored)'
    if ($settings.subjectRules) {
        Write-Host "labels (decision order; rules in $($settings.subjectRules)): $($commitLabels -join ' ')"
    }
    if ($settings.wiki) { Write-Host "wiki: $wikiDir" }
    Write-Host '--- status'
    git status --short 2>$null
    if ($settings.buildNotes) {
        Write-Host '--- new buildNotes.md lines'
        git diff -U0 HEAD -- $settings.buildNotes 2>$null | Where-Object { $_ -match '^\+(?!\+\+)' } | ForEach-Object { $_.Substring(1) }
    }
    Write-Host '--- last 10 subjects'
    git log -10 --format=%s
    Write-Host '--- last commit message (style sample)'
    git log -1 --format=%B
    if ($wikiDir -and -not (Test-Path -LiteralPath (Join-Path $wikiDir '.git'))) { Write-Host "ACTION: wiki clone not found at $wikiDir; ask the user." }
    if (-not $pushOnly -and $notesChanged) { Write-Host 'WARN: buildNotes.txt already holds a new message; overwrite it.' }
    if ($unbumped) { Write-Host "ACTION: $bumpFix" }
    return
}

# Fail on a bad message or state before the slow checks run.
if ($wikiDir -and -not (Test-Path -LiteralPath (Join-Path $wikiDir '.git'))) { throw "Wiki clone not found: $wikiDir" }
if ($unbumped) { throw "$bumpFix Changed: $($unbumped -join ', ')" }
if (-not $pushOnly) {
    if (-not $notesChanged) { throw 'buildNotes.txt (repo root) has no new message: missing, empty, or line 1 matches the last commit; write the new message first.' }
    $lines = @([IO.File]::ReadAllLines($buildNotes))
    assertCommitSubject $lines[0].Trim() "v$current $tagWord"
    if ($lines.Count -lt 3 -or $lines[1].Trim() -or -not ($lines[2..($lines.Count - 1)] -join '').Trim()) {
        throw 'buildNotes.txt needs line 1, one blank line, then a non-empty body.'
    }
}
invokePushScripts @('prePush', 'push')
if ($settings.wiki) { pushWiki }
