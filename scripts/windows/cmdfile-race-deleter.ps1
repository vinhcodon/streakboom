# The "Access is denied" race of the command file (2026-12-24), for perf-run-dry.ps1's companion check cmdfile-race-check.ps1: as t3b1-fakeprogram.ps1's tick,
# if the command file exists, read it, then delete it, here every ~1 ms instead of 30 ms to meet the window more often. Scratch folder only.
# live-lock: not-live it touches only the -Dir scratch folder; no Streakboom program, no app data
param([string]$Dir, [int]$Sec = 60)
$f = Join-Path $Dir "duo-cmd.txt"; $end = (Get-Date).AddSeconds($Sec); $n = 0
while ((Get-Date) -lt $end) {
  try { if ([System.IO.File]::Exists($f)) { $c = ([System.IO.File]::ReadAllText($f)).Trim(); if ($c) { [System.IO.File]::Delete($f); $n++ } } } catch [System.IO.IOException] { } catch { }
  Start-Sleep -Milliseconds 1
}
"deleted $n"
