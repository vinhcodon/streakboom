# Test of which processes a live run may end (own-process.ps1, and StopProgram, StopAll and the T6 restart as written in the harness). It starts a few hidden
# powershell processes that only sleep (no window, no streakboom name) and ends every one of them; no program, no input, no app data, no lock. The runner's own
# cases with a foreign process of the same path are in duo-t3b1-dry.ps1 (-Only closed, mixed, stopped). Exit 0 all pass, 1 a failure.
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $here "own-process.ps1")
$tokens = $null; $errs = $null; $ast = [System.Management.Automation.Language.Parser]::ParseFile((Join-Path $here "duo-t3b1.ps1"), [ref]$tokens, [ref]$errs)
. ([scriptblock]::Create((@($ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -in @("StopProgram", "StopAll") }, $true)) | ForEach-Object { $_.Extent.Text }) -join "`n"))
. (Join-Path $here "duo-t6-cases.ps1")
$dir = Join-Path ([System.IO.Path]::GetTempPath()) ("own-process-" + [guid]::NewGuid().ToString("N")); New-Item -ItemType Directory $dir | Out-Null
$rec = Join-Path $dir "started.txt"; $bad = 0; $held = New-Object System.Collections.ArrayList; $notes = New-Object System.Collections.ArrayList
function Check([bool]$ok, [string]$t) { if ($ok) { Write-Host "PASS $t" } else { Write-Host "FAIL $t"; $script:bad++ } }
function Note([string]$k, [string]$t) { [void]$notes.Add("$k $t") }
function VoidErr([string]$m) { throw "VOID: $m" }
function Sleeper { $p = Start-Process powershell -WindowStyle Hidden -PassThru -ArgumentList @("-NoProfile", "-Command", "Start-Sleep 60"); $null = $p.Handle; [void]$held.Add($p); $p }
# a stand-in process object that counts the kills asked of it
function Fake([bool]$over, [bool]$dies = $true) {
  $o = [pscustomobject]@{ Id = 4242; HasExited = $over; kills = 0; dies = $dies }
  $o | Add-Member ScriptMethod Kill { $this.kills++; if ($this.dies) { $this.HasExited = $true } }
  $o | Add-Member ScriptMethod WaitForExit { param($ms) $this.HasExited }
  $o
}
try {
  $f = Fake $true; Check ((Stop-OwnProcess $f) -eq "" -and $f.kills -eq 0) "a process that is over is not ended again"
  $f = Fake $false; Check ((Stop-OwnProcess $f) -eq "" -and $f.kills -eq 1) "a running one is ended once, through its object"
  $f = Fake $false $false; Check ((Stop-OwnProcess $f) -match "did not end") "one that does not end is reported"
  Check ((Stop-OwnProcess $null) -eq "") "no process: nothing to do"

  # the restart of the T6 cases
  $script:proc = Fake $true; $old = $script:proc; $script:progPid = [uint32]4242
  & $script:T6IO.Stop
  Check ($old.kills -eq 0 -and $null -eq $script:proc -and $script:progPid -eq 0) "ended by itself before the restart: nothing is ended, and it is let go"
  $script:proc = Fake $false; $old = $script:proc; $Exe = "x"; $threw = $false
  function StartProgram($a, $b) { throw "VOID: starting the program failed" }
  & $script:T6IO.Stop
  try { & $script:T6IO.Start } catch { $threw = $true }
  $script:standinProc = Fake $true; $si = $script:standinProc
  StopAll
  Check ($threw -and $old.kills -eq 1 -and $null -eq $script:proc -and $si.kills -eq 0 -and $notes.Count -eq 0) "a start that fails after the stop: the old program is not ended a second time, nor a stand-in that is over"
  $script:proc = Fake $false $false; $script:standinProc = Fake $false; $si = $script:standinProc; StopAll
  Check ($notes.Count -eq 1 -and "$notes" -match "^FAIL at the end: process 4242 did not end" -and $si.kills -eq 1) "a program that does not end is a FAIL at the end, and the stand-in is still ended"

  # the record, with real processes
  $own = Sleeper; $foreign = Sleeper; $reused = Sleeper; $over = Sleeper
  Check ($own.Path -eq $foreign.Path) "the foreign process has the same path as ours"
  Add-OwnProcess $rec $own "program"; Add-OwnProcess $rec $over "program"
  $over.Kill(); [void]$over.WaitForExit(5000)
  # an id that Windows gave to another process: the record has our start time, the running process another
  Add-Content $rec ('{{"id":{0},"started":{1},"what":"program"}}' -f $reused.Id, ($reused.StartTime.ToUniversalTime().Ticks - 50000000)) -Encoding ascii
  $left = @(Stop-RecordedOwn $rec)
  Check ($left.Count -eq 0 -and $own.HasExited) "the recorded process is ended"
  Check (-not $foreign.HasExited) "a process of the same path that is not in the record survives"
  Check (-not $reused.HasExited) "a process with a recorded id but another start time survives"
  Check (@(Stop-RecordedOwn (Join-Path $dir "none.txt")).Count -eq 0) "no record: nothing is ended"
  Set-Content $rec "not a record" -Encoding ascii
  Check ((@(Stop-RecordedOwn $rec) -join "") -match "cannot be read" -and -not $foreign.HasExited) "a record that cannot be read is reported, nothing is ended"
  $gone = Start-Process powershell -WindowStyle Hidden -PassThru -ArgumentList @("-NoProfile", "-Command", "exit"); $null = $gone.Handle; [void]$gone.WaitForExit(20000)
  Add-OwnProcess (Join-Path $dir "gone.txt") $gone "second start"; Check $true "a process that is over at once can be written down"
} finally {
  foreach ($p in $held) { [void](Stop-OwnProcess $p) }
  Remove-Item $dir -Recurse -Force -ErrorAction SilentlyContinue
}
if ($bad) { Write-Host "$bad failed"; exit 1 } else { Write-Host "all passed"; exit 0 }
