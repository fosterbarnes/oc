[CmdletBinding()]
param(
    [Alias('b', 'nb')]
    [switch]$NoBuild,
    [switch]$SkipBunInstall,
    # Install one flavor only. Default installs oc (+ occ link) and native opencode.
    [switch]$Oc,
    [switch]$Native
)

$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\scriptHelper.ps1"
assertExternalInstall -BuildCommand '.\.scripts\build.ps1' -InstallCommand '.\.scripts\install.ps1 -NoBuild'
if ($Oc -and $Native) { throw 'Use -Oc or -Native, not both.' }
$installOc = -not $Native
$installNative = -not $Oc
$ocBinary = $ocDistBinary
$nativeBinary = $nativeDistBinary
Write-Host "Installing to $installDir"
if (-not $NoBuild) {
    $buildArgs = @()
    if ($SkipBunInstall) { $buildArgs += '-SkipInstall' }
    if ($Oc) { $buildArgs += '-Oc' }
    if ($Native) { $buildArgs += '-Native' }
    & (Join-Path $PSScriptRoot 'build.ps1') @buildArgs
}

$required = @()
if ($installOc) { $required += $ocBinary }
if ($installNative) { $required += $nativeBinary }
foreach ($file in $required) {
    if (!(Test-Path -LiteralPath $file -PathType Leaf)) { throw "Built binary not found: $file. Run build.ps1 first." }
}

# Stop only oc/opencode processes running from the install folder, after the build and artifact checks
# (stock opencode elsewhere keeps running). A null Path means the process is not inspectable: skip it.
$processNames = @('opencode', 'oc', 'occ')
$installRoot = [IO.Path]::GetFullPath($installDir).TrimEnd([IO.Path]::DirectorySeparatorChar, [IO.Path]::AltDirectorySeparatorChar) + [IO.Path]::DirectorySeparatorChar
function getInstalledProcesses {
    @($processNames | ForEach-Object { Get-Process -Name $_ -ErrorAction SilentlyContinue } |
        Where-Object { $_.Path -and [IO.Path]::GetFullPath($_.Path).StartsWith($installRoot, [StringComparison]::OrdinalIgnoreCase) })
}
$running = getInstalledProcesses
if ($running) {
    Write-Host "Stopping running oc and opencode processes under $installDir..."
    $running | Stop-Process -Force
    $deadline = (Get-Date).AddSeconds(30)
    while (getInstalledProcesses) {
        if ((Get-Date) -gt $deadline) { throw 'oc or opencode is still running after Stop-Process.' }
        Start-Sleep -Milliseconds 200
    }
}

New-Item -ItemType Directory -Path $installDir -Force | Out-Null

$ocDestination = Join-Path $installDir "oc$exeSuffix"
$occLink = Join-Path $installDir "occ$exeSuffix"
$nativeDestination = Join-Path $installDir "opencode$exeSuffix"
$obsoleteAliases = @('ocbug.exe', 'oc-debug.exe')
# Older installs put the removed Cursor relay here.
$obsoleteFolders = @('cursor-runtime')

# Remove a name before writing it: copying onto a hard link also rewrites the file's other names
# (installs before the native split linked oc.exe and occ.exe to opencode.exe). On macOS the new
# inode also keeps the kernel from killing a binary whose cached code signature no longer matches.
function replaceFile([string]$Source, [string]$Destination) {
    if (Test-Path -LiteralPath $Destination) { Remove-Item -LiteralPath $Destination -Force }
    if (Test-Path -LiteralPath $Destination -PathType Leaf) { throw "Could not remove $Destination before install." }
    Copy-Item -LiteralPath $Source -Destination $Destination
    if ($IsMacOS) { assertSigned $Destination }
}

# Apple Silicon refuses unsigned binaries. Bun signs compiled output ad hoc and a copy keeps that
# signature, so this re-signs only when the check fails. Runs before occ links to the file.
function assertSigned([string]$File) {
    & codesign --verify $File 2>$null
    if (-not $LASTEXITCODE) { return }
    Write-Host "Signing $File ad hoc."
    runNativeCommand codesign @('--force', '--sign', '-', $File) "codesign $File"
    runNativeCommand codesign @('--verify', $File) "codesign --verify $File"
}

# macOS stat field for hard-link checks: %i inode, %l link count.
function getStat([string]$Format, [string]$File) {
    $value = "$(& stat -f $Format $File)".Trim()
    if ($LASTEXITCODE) { throw "stat failed for $File (exit $LASTEXITCODE)." }
    $value
}

# Timestamped rollback copy of the current install (U16). Only the newest 3 backups are kept.
$backupDir = Join-Path $installDir ('backup-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
$backupTargets = @($ocDestination, $occLink, $nativeDestination)
$backedUp = @()
foreach ($target in $backupTargets) {
    if (Test-Path -LiteralPath $target -PathType Leaf) {
        if (-not (Test-Path -LiteralPath $backupDir)) { New-Item -ItemType Directory -Path $backupDir -Force | Out-Null }
        Copy-Item -LiteralPath $target -Destination (Join-Path $backupDir ([IO.Path]::GetFileName($target)))
        $backedUp += $target
    }
}
foreach ($old in @(Get-ChildItem -LiteralPath $installDir -Directory -Filter 'backup-*' | Sort-Object Name -Descending | Select-Object -Skip 3)) {
    Remove-Item -LiteralPath $old.FullName -Recurse -Force
}

try {
    foreach ($alias in $obsoleteAliases) {
        $aliasPath = Join-Path $installDir $alias
        if (Test-Path -LiteralPath $aliasPath) { Remove-Item -LiteralPath $aliasPath -Force }
    }
    foreach ($folder in $obsoleteFolders) {
        $folderPath = Join-Path $installDir $folder
        if (Test-Path -LiteralPath $folderPath) { Remove-Item -LiteralPath $folderPath -Recurse -Force }
    }
    if ($installOc) {
        if (Test-Path -LiteralPath $occLink) { Remove-Item -LiteralPath $occLink -Force }
        if (Test-Path -LiteralPath $occLink -PathType Leaf) { throw "Could not remove $occLink before install." }
        replaceFile $ocBinary $ocDestination
        New-Item -ItemType HardLink -Path $occLink -Target $ocDestination -Force | Out-Null
        # Verify link identity (same file, not byte equality): fsutil on Windows, inode on macOS.
        if ($IsWindows) {
            $linkList = & fsutil hardlink list "$occLink" 2>&1
            if ($LASTEXITCODE -ne 0) { throw "fsutil hardlink list failed for $occLink`: $linkList" }
            if (-not ($linkList -match '\\oc\.exe$')) { throw "Hard link verification failed: occ.exe not linked to $ocDestination" }
        } elseif ((getStat '%i' $occLink) -ne (getStat '%i' $ocDestination)) {
            throw "Hard link verification failed: occ not linked to $ocDestination"
        }
    }
    if ($installNative) { replaceFile $nativeBinary $nativeDestination }
    if ($IsWindows -and (Test-Path -LiteralPath $nativeDestination)) {
        $nativeLinks = @(& fsutil hardlink list "$nativeDestination" 2>&1)
        if ($LASTEXITCODE -ne 0) { throw "fsutil hardlink list failed for $nativeDestination`: $nativeLinks" }
        if ($nativeLinks.Count -ne 1) { throw "opencode.exe still shares a file with: $($nativeLinks -join ', '). Run a full install." }
    }
    if ($IsMacOS -and (Test-Path -LiteralPath $nativeDestination) -and (getStat '%l' $nativeDestination) -ne '1') {
        throw "opencode still shares a file with another name. Run a full install."
    }
} catch {
    foreach ($target in $backedUp) {
        $saved = Join-Path $backupDir ([IO.Path]::GetFileName($target))
        if (Test-Path -LiteralPath $saved -PathType Leaf) { Copy-Item -LiteralPath $saved -Destination $target -Force }
    }
    if ($backedUp -contains $occLink) {
        if (Test-Path -LiteralPath $occLink) { Remove-Item -LiteralPath $occLink -Force }
        New-Item -ItemType HardLink -Path $occLink -Target $ocDestination -Force | Out-Null
    }
    if ($_.Exception.Message -match 'being used by another process|cannot access') {
        Write-Host 'Install failed. A target executable is in use. Previous files were restored.' -ForegroundColor Red
        exit 1
    }
    throw
}

# macOS has no persistent user PATH API; the shell profile owns PATH there.
if (-not $IsWindows) {
    if (($env:PATH -split [IO.Path]::PathSeparator) -notcontains $installDir) {
        Write-Host "$installDir is not on PATH. Add it in your shell profile, e.g. ~/.zprofile:"
        Write-Host "  export PATH=`"$installDir`:`$PATH`""
        $env:PATH = "$installDir$([IO.Path]::PathSeparator)$env:PATH"
    }
    return
}

# Idempotent current-user PATH update
$userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
if ($null -eq $userPath) { $userPath = '' }
$normalized = $installDir.TrimEnd('\').ToLowerInvariant()
$hasPath = ($userPath -split ';' | Where-Object { $_ } | ForEach-Object { $_.TrimEnd('\').ToLowerInvariant() }) -contains $normalized
$currentPathHas = (($env:Path -split ';' | Where-Object { $_ } | ForEach-Object { $_.TrimEnd('\').ToLowerInvariant() }) -contains $normalized)
if (-not $hasPath) {
    $newUserPath = if (-not $userPath) { $installDir } elseif ($userPath.EndsWith(';')) { "$userPath$installDir" } else { "$userPath;$installDir" }
    [Environment]::SetEnvironmentVariable('Path', $newUserPath, 'User')
    Write-Host "Added $installDir to user PATH"
}
if (-not $currentPathHas) { $env:Path = "$installDir;$env:Path" }
