# The "Access is denied" race of the command file (2026-12-24): perf-run.ps1's exact calls around one command, under $ErrorActionPreference = "Stop"
# (the wait before, the write with its retry, the wait for the receipt), while cmdfile-race-deleter.ps1 reads and deletes the file in another process.
# Without -Fixed the waits use plain Test-Path (before 83c2aa8: 4 and 9 errors in about 1,800 commands); with -Fixed, perf-run.ps1's own Test-CmdFile (0).
# Run: start cmdfile-race-deleter.ps1 -Dir <scratch> -Sec 62 in another process, then cmdfile-race-check.ps1 -Dir <scratch> -Sec 60 [-Fixed]
# live-lock: not-live it touches only the -Dir scratch folder; no Streakboom program, no app data
param([string]$Dir, [int]$Sec = 60, [switch]$Fixed)
$ErrorActionPreference = "Stop"
$cmdFile = Join-Path $Dir "duo-cmd.txt"
function Write-CmdFile([string]$text) {
  $end = (Get-Date).AddMilliseconds(2000)
  while ($true) { try { [System.IO.File]::WriteAllText($cmdFile, $text, [System.Text.Encoding]::ASCII); return } catch [System.UnauthorizedAccessException], [System.IO.IOException] { if ((Get-Date) -gt $end) { throw }; Start-Sleep -Milliseconds 40 } }
}
if ($Fixed) { # the function as perf-run.ps1 has it, read from there, so the check follows the runner
  $src = Get-Content -Raw (Join-Path $PSScriptRoot "perf-run.ps1"); $i = $src.IndexOf("function Test-CmdFile"); $j = $src.IndexOf("function LogAfter(")
  if ($i -lt 0 -or $j -lt $i) { throw "Test-CmdFile was not found in perf-run.ps1" }
  . ([scriptblock]::Create($src.Substring($i, $j - $i)))
}
function Has([string]$f) { if ($Fixed) { Test-CmdFile } else { Test-Path $f } }
$counts = @{}; $ok = 0; $end = (Get-Date).AddSeconds($Sec)
while ((Get-Date) -lt $end) {
  $where = ""
  try {
    $where = "wait-before (Test-Path)"; $e = (Get-Date).AddSeconds(5); while ((Has $cmdFile) -and (Get-Date) -lt $e) { Start-Sleep -Milliseconds 20 }
    $where = "write (WriteAllText with retry)"; Write-CmdFile "pawsinvite"
    $where = "wait-receipt (Test-Path)"; $e = (Get-Date).AddSeconds(3); while ((Has $cmdFile) -and (Get-Date) -lt $e) { Start-Sleep -Milliseconds 10 }
    $where = "after-receipt (Test-Path)"; $null = Has $cmdFile
    $ok++
  } catch { $k = "$where : $($_.Exception.GetType().Name): $($_.Exception.Message)"; $counts[$k] = 1 + [int]$counts[$k] }
}
"commands $ok"
foreach ($k in $counts.Keys) { "{0,5} {1}" -f $counts[$k], $k }
