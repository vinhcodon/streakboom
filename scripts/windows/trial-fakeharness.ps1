# A stand-in for paws-trial.ps1 in paws-trial-dry.ps1: on scratch folders only it does what the real one does to the data and to a child process, then ends early.
# STREAKBOOM_TRIAL_FAKE: stopped (the child is ended here), left (the child is left to the runner), abort (ends before the folder is emptied),
# smokeok (as a smoke run that passed: writes its run.json and exits 0),
# spoilt (the backup is changed meanwhile, in a hidden file only, so the restore cannot match).
param([string]$Exe, [string]$Out, [string]$Data, [string]$Lease, [string]$LockFile, [switch]$Dry)
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $here "own-process.ps1"); . (Join-Path $here "lib\path-guard.ps1"); . (Join-Path $here "lib\run-backup.ps1")
if (-not $Dry -or -not (Test-PathWithin $Data ([IO.Path]::GetTempPath()))) { throw "scratch folders only" }
New-Item -ItemType Directory -Force $Out | Out-Null
$root = Split-Path -Parent $Out
Assert-RunPaths $Data $root; Assert-BackupRecord $root $Data $Lease
if ($env:STREAKBOOM_TRIAL_FAKE -eq "abort") { exit 2 }
if ($env:STREAKBOOM_TRIAL_FAKE -eq "smokeok") { @{ mode = "smoke"; outcome = "complete"; exit = 0; build = "dry"; messages = "L" } | ConvertTo-Json | Set-Content (Join-Path $Out "run.json") -Encoding utf8; exit 0 }
Get-ChildItem -LiteralPath $Data -Force | Remove-Item -Recurse -Force
Set-Content (Join-Path $Data "trial-trace.jsonl") "{}" -Encoding ascii; Set-Content (Join-Path $Data "pet.json") "changed" -Encoding ascii
$p = Start-Process powershell -ArgumentList "-NoProfile", "-Command", "Start-Sleep 60" -WindowStyle Hidden -PassThru
Add-OwnProcess (Join-Path $Out "started.txt") $p "stand-in"
Set-Content (Join-Path $root "child.txt") $p.Id -Encoding ascii
if ($env:STREAKBOOM_TRIAL_FAKE -eq "spoilt") { $h = Get-Item -LiteralPath (Join-Path $root "backup\hidden.txt") -Force; $h.Attributes = "Normal"; Set-Content $h.FullName "spoilt" -Encoding ascii; $h.Attributes = "Hidden" }
if ($env:STREAKBOOM_TRIAL_FAKE -in "stopped", "spoilt") { $why = Stop-OwnProcess $p; if ($why) { throw $why } }
exit 2
