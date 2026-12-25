# Runner of duo-t3b1.ps1 (T3b1, #28): one live run, with the duo test data folder backed up before it and restored after it, checked by a hash of every file.
# ADR-0190: the run holds the exact live-test lease (-Lease) before anything is started or touched, and releases it only in the `finally`, after the program has
# stopped and the data is restored with every hash matching, and only if the lease id still matches. If the restore fails, the lock stays and the failure is reported.
# Needs the coordinator's booked slot and Vinh's go. Hands off the machine for the whole run (about 25 minutes).
param([Parameter(Mandatory = $true)][string]$Lease, [Parameter(Mandatory = $true)][string]$Exe, [Parameter(Mandatory = $true)][string]$Root,
      [string]$Data = "$env:APPDATA\com.streakboom.duospike", [string]$LockFile = "", [string[]]$Cases = @(),
      [string]$Harness = "", [int]$NeedMinutes = 35, [switch]$Dry, [string]$HarnessArgs = "", [string]$ProcessFilter = "streakboom*", [string]$Repeat = "", [string]$ApprovedSha256 = "") # -Repeat "k/n": which of the planned repeats this is, recorded
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $here "live-lock.ps1")
. (Join-Path $here "own-process.ps1")
. (Join-Path $here "lib\path-guard.ps1")
. (Join-Path $here "lib\run-backup.ps1")
if (-not $LockFile) { $LockFile = $script:LiveLockDefault }
if (-not $Harness) { $Harness = Join-Path $here "duo-t3b1.ps1" }
if ($Dry -and ($Data -eq "$env:APPDATA\com.streakboom.duospike")) { throw "a dry run needs a scratch -Data folder" }
$null = Assert-LiveLease $LockFile $Lease $NeedMinutes # before the process check, the backup or any data use
if (-not $Dry -and (Get-Process $ProcessFilter -ErrorAction SilentlyContinue)) { throw "a streakboom program is running: not run (the lock is kept)" }
if (-not $Dry -and -not (Test-Path $Exe)) { throw "no build at $Exe (the lock is kept)" }
if (-not $Dry) { . (Join-Path $here "exe-identity.ps1"); Assert-ExeIdentity $Exe $Data -ApprovedSha256 $ApprovedSha256 } # the record and the approved SHA-256, before any backup or start (the lock is kept)
Assert-RunPaths $Data $Root # never inside one another, never redirected: before any write (the lock is kept)
foreach ($leaf in "t3b1", "backup", "backup.json", "runner.txt", "t3b1-console.txt", "done.txt") { Assert-FreshLeaf (Join-Path $Root $leaf) } # what this run writes: none there yet, none redirected
if (-not (Test-Path $Data)) { New-Item -ItemType Directory -Force $Data | Out-Null } # absent or empty is a valid start (the program writes its files on a first start); the restore puts it back empty
if (Test-Path (Join-Path $Root "runner.txt")) { throw "$Root already holds a run: a run never writes over an earlier one (the lock is kept)" }
New-Item -ItemType Directory -Force $Root | Out-Null
$bak = Join-Path $Root "backup"
if (Test-Path $bak) { throw "a backup is already there ($bak): an earlier run was not restored; look before running again (the lock is kept)" }
"runner: lease $Lease; build sha256 $(if ($Dry) { 'dry' } else { (Get-FileHash $Exe -Algorithm SHA256).Hash }); data $Data (the approved test identifier, checked before backup and start); harness sha256 $((Get-FileHash $Harness -Algorithm SHA256).Hash)$(if ($Repeat) { "; repeat $Repeat" })" | Set-Content (Join-Path $Root "runner.txt")
$before = Get-FolderHash $Data # one digest for the backup, the harness's check and the restore: every file and folder, hidden ones included
Copy-Item -LiteralPath $Data $bak -Recurse -Force
if (-not (Test-Path $bak)) { New-Item -ItemType Directory -Force $bak | Out-Null }
if ((Get-FolderHash $bak) -ne $before) { Remove-Item $bak -Recurse -Force; throw "the backup does not match the data folder: not run (the lock is kept)" }
try { Write-BackupRecord $Root $Data $Lease } catch { Remove-Item $bak -Recurse -Force; throw "$($_.Exception.Message): not run (the lock is kept)" } # which backup this is, for a harness that empties the folder
$out = Join-Path $Root "t3b1"
$extra = @($HarnessArgs -split "," | Where-Object { $_ })
$caseArg = @(); if ($Cases.Count -gt 0) { $caseArg = @("-Cases", (($Cases | ForEach-Object { $_ -split "," } | ForEach-Object { $_.Trim() } | Where-Object { $_ }) -join ",")) } # a list or one comma string, passed on as one string
$dryArg = @(); if ($Dry) { $dryArg = @("-Dry") }
$shaArg = @(); if ($ApprovedSha256) { $shaArg = @("-ApprovedSha256", $ApprovedSha256) } # only when given: Windows PowerShell 5.1 drops an empty native argument, and the next one would take its place
$code = $null; $same = $false; $stopped = $false
try {
  $ErrorActionPreference = "Continue" # the harness's own exit code is the result; a line on its error stream must not stop the restore
  & powershell -NoProfile -ExecutionPolicy Bypass -File $Harness -Exe $Exe -Out $out -Data $Data -Lease $Lease -LockFile $LockFile @shaArg @caseArg @dryArg @extra *> "$out-console.txt"
  $code = $LASTEXITCODE
  $ErrorActionPreference = "Stop"
} finally {
  # R3 of #28 (Codex X1): the data folder is cleared and restored, and the backup dropped, ONLY once no program of this run is left. If one cannot be stopped, nothing
  # of the data is touched, the backup and the lock stay, and the failure is reported (fail closed).
  # Only what the harness wrote down as started by it is ended (own-process.ps1). Any other streakboom process, the same build included, is not ours: it is left
  # running, reported by its id, and the run fails closed.
  $left = @()
  for ($try = 0; $try -lt 5; $try++) {
    $left = @(Stop-RecordedOwn (Join-Path $out "started.txt"))
    Start-Sleep 1
    $left += @(Get-Process $ProcessFilter -ErrorAction SilentlyContinue | ForEach-Object { "process $($_.Id) ($($_.ProcessName)) is running" })
    $stopped = $left.Count -eq 0
    if ($stopped) { break }
  }
  $restoreNote = "not restored: the program is still running, the data folder was not touched, the backup is kept in $bak; left alone: $($left -join ', ')"
  $after = ""; $released = $false
  if ($stopped) {
    Get-ChildItem $Data -Force | Remove-Item -Recurse -Force
    if (@(Get-ChildItem $bak -Force).Count -gt 0) { Copy-Item (Join-Path $bak "*") $Data -Recurse -Force }
    $after = Get-FolderHash $Data
    $same = $after -eq $before
    if ($same) { Remove-Item $bak -Recurse -Force }
    if ($same) { $released = Remove-LiveLease $LockFile $Lease }
    $restoreNote = "restored: {0} files and folders, {1}" -f ($after -split ":")[1], $(if ($same) { "every hash matches" } else { "RESTORE MISMATCH" })
  }
  Add-Content (Join-Path $Root "runner.txt") ("run finished (exit {0}: 0 every case passed, 1 a FAIL, 2 VOID); program stopped: {1}; {2}; lock: {3}" -f $code, $stopped, $restoreNote, $(if ($released) { "released" } else { "KEPT (report it to the coordinator)" }))
}
if (-not $stopped) { throw "a streakboom program is still running ($($left -join ', ')): the test data was not touched, the backup is kept in $bak and the lock is kept" }
if (-not $same) { throw "the test data could not be put back exactly; the backup is kept in $bak and the lock is kept" }
if (-not $released) { throw "the lock was not released (the lease changed or the file is not accessible); report it to the coordinator" }
"done" | Set-Content (Join-Path $Root "done.txt")
exit $code
