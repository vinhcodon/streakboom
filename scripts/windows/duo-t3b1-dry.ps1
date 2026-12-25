# Offline dry runs of the T3b1 harness (duo-t3b1.ps1 -Dry) and of its runner (run-t3b1.ps1 -Dry) in a scratch folder: no build, no real input, no app data, no real
# lock (a scratch lock file only). The harness runs against t3b1-fakeprogram.ps1 (the same command file and log lines, its own windows, never the foreground).
# Each case checks the exit code and the log lines. The boundaries of R2 and R3 of #28 (Codex X1) are exercised here: real text loss fails, a missing, late or
# unseen stimulus is inconclusive (VOID), the row 28b hide-out and the ending precondition are asserted, and the runner touches no data while a program is still running.
# Exit 0 all pass, 1 a failure.
param([string]$Scratch = "", [string]$Only = "")
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$Harness = Join-Path $here "duo-t3b1.ps1"; $Runner = Join-Path $here "run-t3b1.ps1"
. (Join-Path $here "live-lock.ps1")
. (Join-Path $here "own-process.ps1")
if (-not $Scratch) { $Scratch = Join-Path ([System.IO.Path]::GetTempPath()) ("t3b1-dry-" + [guid]::NewGuid().ToString("N")) }
New-Item -ItemType Directory -Force $Scratch | Out-Null
$idle = Join-Path $Scratch "idle.txt"; Set-Content $idle "300000 200000" -Encoding ascii
$never = Join-Path $Scratch "idle-never.txt"; Set-Content $never "-1 200000" -Encoding ascii
$data = Join-Path $Scratch "data"
$results = @()
# the judgement of the bubble beside the box, on readings no dry run can time (-Only beside)
if (-not $Only -or $Only -eq "beside") {
  $src = Get-Content $Harness -Raw; $from = $src.IndexOf("function Judge-Beside"); $to = $src.IndexOf("# Codex on #29 (row 29): the outcome"); Invoke-Expression $src.Substring($from, $to - $from)
  function Both($ms, $bubble, $box) { [pscustomobject]@{ ms = $ms; bubble = $bubble; box = $box } }
  function BesideCase($name, $want, $samples, $commit = 2400) { $j = Judge-Beside $samples 1000 $commit; $script:results += $(if ($j.verdict -eq $want) { "PASS beside-$name ($($j.verdict))" } else { "FAIL beside-$name ($($j.verdict) $($j.why), wanted $want)" }) }
  BesideCase "gone-in-time" "pass" @((Both 1100 $true $false), (Both 2300 $true $true), (Both 2500 $false $true))
  BesideCase "stays" "fail" @((Both 1100 $true $false), (Both 2300 $true $true), (Both 2900 $true $true))
  BesideCase "never-seen" "void" @((Both 1100 $false $false), (Both 2300 $false $true))
  BesideCase "with-the-box-at-once" "void" @((Both 2300 $true $true), (Both 2400 $false $true))
  BesideCase "after-its-time" "void" @((Both 1100 $true $false), (Both 5200 $false $true))
  BesideCase "no-box" "void" @((Both 1100 $true $false))
  # Codex on #29: readings that all come before the commit prove nothing; a bubble back at the commit is beside the box
  BesideCase "only-before-commit" "void" @((Both 1100 $true $false), (Both 2300 $false $true), (Both 3100 $false $true)) 3300
  BesideCase "back-at-commit" "fail" @((Both 1100 $true $false), (Both 2300 $false $true), (Both 3100 $false $true), (Both 3350 $true $true)) 3300
}
# the judgement of the body case on readings no dry run can time: no window, no program (-Only judge)
if (-not $Only -or $Only -eq "judge") {
  $src = Get-Content $Harness -Raw; $from = $src.IndexOf("function Judge-Body"); $to = $src.IndexOf("function Body-Timeline"); Invoke-Expression $src.Substring($from, $to - $from)
  function Read-At($ms, $visible, $handled, $before, $after) { [pscustomobject]@{ ms = $ms; visible = $visible; handledBefore = $handled; markBefore = $before; markAfter = $after } }
  function Line-At($ms, $t) { [pscustomobject]@{ ms = $ms; t = $t } }
  $h = "box shows: no bubble for paws"; $fx = "sync_fix peak state_out=true"
  function JudgeCase($name, $want, $samples, $lines) { $j = Judge-Body $samples $lines; $script:results += $(if ($j.verdict -eq $want) { "PASS judge-$name ($($j.verdict))" } else { "FAIL judge-$name ($($j.verdict) $($j.why), wanted $want)" }) }
  JudgeCase "codex-straddle" "fail" @((Read-At 110 $false $true $false $false), (Read-At 115 $true $true $false $false)) @((Line-At 109 $h), (Line-At 120 $fx))
  JudgeCase "marker-between-readings" "void" @((Read-At 110 $false $true $false $false), (Read-At 115 $true $true $false $true)) @((Line-At 109 $h), (Line-At 116 $fx))
  JudgeCase "normal-repair" "pass" @((Read-At 110 $false $true $false $false), (Read-At 1100 $true $true $true $true)) @((Line-At 109 $h), (Line-At 1090 $fx))
  JudgeCase "no-repair-stays-hidden" "pass" @((Read-At 110 $false $true $false $false)) @((Line-At 109 $h))
  JudgeCase "reveal-no-repair" "fail" @((Read-At 115 $true $true $false $false)) @((Line-At 109 $h))
  JudgeCase "no-hidden-after-marker" "void" @((Read-At 100 $false $false $false $false), (Read-At 1100 $true $true $true $true)) @((Line-At 109 $h), (Line-At 1090 $fx))
  JudgeCase "repair-first" "void" @((Read-At 950 $true $false $true $true)) @((Line-At 900 $fx), (Line-At 960 $h))
  JudgeCase "no-line-marker" "void" @((Read-At 1100 $true $false $true $true)) @((Line-At 1090 $fx))
}
function Case([string]$name, [int]$want, [string[]]$must, [string[]]$a) {
  if ($Only -and $name -ne $Only) { return }
  $out = Join-Path $Scratch "out-$name"; if (Test-Path $out) { Remove-Item $out -Recurse -Force }
  if (Test-Path $data) { Remove-Item $data -Recurse -Force }; New-Item -ItemType Directory -Force $data | Out-Null; Set-Content (Join-Path $data "pet.json") "{}" -Encoding ascii
  & powershell -NoProfile -ExecutionPolicy Bypass -File $Harness -Dry -Out $out -Data $data -StartWaitSec 4 -KeyMs 5 -RecreateWaitSec 6 -Seed 42 @a *> (Join-Path $Scratch "console-$name.txt")
  $code = $LASTEXITCODE
  $log = (@(Get-Content (Join-Path $out "duo-t3b1-log.txt") -ErrorAction SilentlyContinue) -join "`n")
  $bad = @($must | Where-Object { $log -notmatch $_ })
  if ($code -eq $want -and $bad.Count -eq 0) { $script:results += "PASS $name (exit $code)" } else { $script:results += "FAIL $name (exit $code, wanted $want; missing: $($bad -join ' | '))" }
}
Case "clean" 0 @("done: 52 passed, 0 failed", "typing: while the reply renders 2 whole, 0 broken; with the reply already shown 2 whole, 0 broken", "ending: the shortcut was routed \d+ ms after the visit ended", "recreate-evidence: idle wait starts; old window handle [1-9]\d*", "recreate-evidence: old window seen gone \d+ ms after the idle start", "recreate-evidence: new window handle [1-9]\d* \(different from the old [1-9]", "recreate-evidence: first editable focus seen \d+ ms after the double click", "recreate-evidence: bubble windows at the idle start: 1 ", "recreate-evidence: bubble windows at the end of the wait: [01] ", "recreate-evidence: bubble windows after the double click: 1 ", "PASS\s+recreate: at most one bubble window after the double click") @("-IdleFile", $idle, "-Trials", "2")
Case "boxonsolo" 1 @("FAIL\s+dblclick: the box does not show") @("-IdleFile", $idle, "-Fault", "boxonsolo", "-Cases", "dblclick")
Case "noshow" 1 @("FAIL\s+second: Peak is shown") @("-IdleFile", $idle, "-Fault", "noshow", "-Cases", "second")
Case "stealfront" 1 @("FAIL\s+passive: the stand-in keeps the keyboard") @("-IdleFile", $idle, "-Fault", "stealfront", "-Cases", "passive")
Case "orphan" 1 @("FAIL\s+recreate: at most one bubble window") @("-IdleFile", $idle, "-Fault", "orphan", "-Cases", "recreate")
Case "reopenbox" 1 @("FAIL\s+ending: the box is (hidden and does not come back|still hidden)") @("-IdleFile", $idle, "-Fault", "reopenbox", "-Cases", "ending")
Case "nodestroy" 1 @("FAIL\s+recreate: the bubble window is gone") @("-IdleFile", $idle, "-Fault", "nodestroy", "-Cases", "dblclick,recreate")
Case "strayfront" 2 @("VOID\s+typing stopped: the window in front is neither", "evidence \(typing\): in front: .*; thread: active ", "evidence \(typing\): the program's windows: .*\[\d+ shown ", "evidence \(typing\): the program is running") @("-IdleFile", $idle, "-Fault", "strayfront", "-Cases", "typing", "-Trials", "2")
Case "idle-notmet" 2 @("VOID\s+the person was not idle long enough") @("-IdleFile", $never, "-IdleCapSec", "3", "-Cases", "dblclick")
Case "idle-hidden" 2 @("CASE\s+hidden", "VOID\s+the person was not idle long enough") @("-IdleFile", $never, "-IdleCapSec", "3", "-Cases", "tray,hidden")
# R2: real text loss fails (before: exit 0)
Case "dropletter" 1 @("FAIL\s+typing trial \d+ \(reply\): the text was not whole") @("-IdleFile", $idle, "-Fault", "dropletter", "-Cases", "typing", "-Trials", "2")
Case "noline" 2 @("VOID\s+typing: inconclusive", "not counted: no reply arrived") @("-IdleFile", $idle, "-Fault", "noline", "-Cases", "typing", "-Trials", "2")
Case "noreveal" 2 @("VOID\s+typing: inconclusive", "not counted: the reply was already whole before the first key") @("-IdleFile", $idle, "-Fault", "noreveal", "-Cases", "typing", "-Trials", "2")
Case "locked" 2 @("VOID\s+typing trial 2: the field is not editable", "not counted: the field did not become editable") @("-IdleFile", $idle, "-Fault", "locked", "-Cases", "typing", "-Trials", "1", "-MinValid", "1")
Case "bodyrepair" 0 @("PASS\s+body: Peak is not revealed for Paws") @("-IdleFile", $idle, "-Cases", "body")
Case "bodyreveal" 1 @("FAIL\s+body: Peak is not revealed for Paws") @("-IdleFile", $idle, "-Fault", "bodyreveal", "-Cases", "body")
Case "bodyearly" 2 @("body: the program's repair came before the line of Paws was handled") @("-IdleFile", $idle, "-Fault", "bodyearly", "-Cases", "body")
Case "bodynoline" 2 @("body: the line of Paws never reached the box route") @("-IdleFile", $idle, "-Fault", "bodynoline", "-Cases", "body")
Case "asleeptimes" 0 @("PASS\s+asleep \(3 of 3\): the page's acts are wake, then open") @("-IdleFile", $idle, "-Cases", "asleep", "-AsleepTimes", "3")
Case "asleepinput" 2 @("asleep: there was input between the sleep command and the press") @("-IdleFile", $idle, "-Fault", "inputasleep", "-Cases", "asleep")
Case "asleepatpress" 2 @("asleep: there was input between the press and its outcome") @("-IdleFile", $idle, "-Fault", "inputatpress", "-Cases", "asleep")
Case "besidebox" 1 @("FAIL\s+visit: no bubble beside the box after Paws enters") @("-IdleFile", $idle, "-Fault", "besidebox", "-Cases", "visit")
Case "nopeakline" 2 @("VOID\s+visit: Peak said no line at the invitation") @("-IdleFile", $idle, "-Fault", "nopeakline", "-Cases", "visit")
Case "unseenbubble" 2 @("VOID\s+visit: the bubble window was not seen before the box took over") @("-IdleFile", $idle, "-Fault", "unseenbubble", "-Cases", "visit")
Case "nowake" 1 @("FAIL\s+asleep: the page's acts are wake, then open") @("-IdleFile", $idle, "-Fault", "nowake", "-Cases", "asleep")
Case "gap" 0 @("PASS\s+gap: the pending view renders in the new window with no press", "PASS\s+gap: it is the marked line") @("-IdleFile", $idle, "-Cases", "gap")
Case "nogapfix" 1 @("FAIL\s+gap: the ensure left a new bubble window") @("-IdleFile", $idle, "-Fault", "nogapfix", "-Cases", "gap")
Case "stays" 0 @("PASS\s+stays: no automatic fade", "PASS\s+stays: the bubble input opens") @("-IdleFile", $idle, "-Cases", "stays")
Case "fades" 1 @("FAIL\s+stays: the box is still showing after Paws left") @("-IdleFile", $idle, "-Fault", "fades", "-Cases", "stays")
Case "lostview" 1 @("FAIL\s+gap: it is the marked line") @("-IdleFile", $idle, "-Fault", "lostview", "-Cases", "gap")
# ADR-0203: the closed box destroyed and built again; the faults each fail their own check
Case "reopen" 0 @("PASS\s+reopen \(pawsinvite\): the closed box is destroyed", "PASS\s+reopen \(type:call Paws\): it is a new window", "PASS\s+reopen \(draft\): the typed text is still there", "PASS\s+reopen \(gap\): the showing waited and built a new window") @("-IdleFile", $idle, "-Cases", "reopen", "-BoxAgeMs", "3000")
Case "earlydestroy" 1 @("FAIL\s+reopen \(pawsinvite\): not destroyed before it was hidden") @("-IdleFile", $idle, "-Fault", "earlydestroy", "-Cases", "reopen", "-BoxAgeMs", "3000")
Case "keepbox" 1 @("FAIL\s+reopen \(pawsinvite\): the closed box is destroyed") @("-IdleFile", $idle, "-Fault", "keepbox", "-Cases", "reopen", "-BoxAgeMs", "3000")
Case "destroydraft" 1 @("FAIL\s+reopen \(draft\): it is not destroyed") @("-IdleFile", $idle, "-Fault", "destroydraft", "-Cases", "reopen", "-BoxAgeMs", "3000")
Case "lostbox" 1 @("FAIL\s+reopen \(pawsinvite\): no lost path") @("-IdleFile", $idle, "-Fault", "lostbox", "-Cases", "reopen", "-BoxAgeMs", "3000")
Case "nobuild" 1 @("FAIL\s+reopen \(pawsinvite\): the invitation builds and shows the box again") @("-IdleFile", $idle, "-Fault", "nobuild", "-Cases", "reopen", "-BoxAgeMs", "3000")
Case "nogapbuild" 1 @("FAIL\s+reopen \(gap\): the showing waited and built a new window") @("-IdleFile", $idle, "-Fault", "nogapbuild", "-Cases", "reopen", "-BoxAgeMs", "3000")
Case "boxlost" 0 @("PASS\s+boxlost \(boxreload\): the unsent text is the draft") @("-IdleFile", $idle, "-Cases", "boxlost")
Case "lostdraft" 1 @("FAIL\s+boxlost \(boxdestroy\): the unsent text is the draft") @("-IdleFile", $idle, "-Fault", "lostdraft", "-Cases", "boxlost")
Case "noend" 2 @("FAIL\s+boxlost \(boxdestroy\): the visit ends") @("-IdleFile", $idle, "-Fault", "noend", "-Cases", "boxlost")
Case "body" 0 @("PASS\s+body: Peak is not revealed for Paws") @("-IdleFile", $idle, "-Cases", "body")
# row 31 (#29, Codex's points 2 and 3): an independent reference DPI apart from the work area, every read validated, the route judged on the settled reading
Case "scale" 2 @("VOID\s+scale: neither the display scale \(reference DPI\) nor the work area changed", "INFO\s+scale: before: box .*; box DPI [1-9]\d*; reference DPI [1-9]\d*(\r?\n|$)") @("-IdleFile", $idle, "-Cases", "scale")
Case "scale-dpi" 0 @("INFO\s+scale: settled \(dpi route; first change seen: dpi", "PASS\s+scale: the box follows the new DPI", "PASS\s+scale: the box is at its bottom right") @("-IdleFile", $idle, "-Fault", "scale-dpi", "-Cases", "scale")
Case "scale-nofollow" 1 @("FAIL\s+scale: the box follows the new DPI") @("-IdleFile", $idle, "-Fault", "scale-nofollow", "-Cases", "scale")
Case "scale-work" 0 @("INFO\s+scale: settled \(work route", "INFO\s+scale: the work area changed with the DPI unchanged", "PASS\s+scale: the box is inside the work area") @("-IdleFile", $idle, "-Fault", "scale-work", "-Cases", "scale")
Case "scale-invalid" 2 @("VOID\s+scale: neither the display scale \(reference DPI\) nor the work area changed within the time \([1-9]\d* invalid reads\)") @("-IdleFile", $idle, "-Fault", "scale-invalid", "-Cases", "scale")
Case "scale-workthendpi" 0 @("INFO\s+scale: first change seen \(work\)", "INFO\s+scale: settled \(dpi route; first change seen: work", "PASS\s+scale: the box follows the new DPI") @("-IdleFile", $idle, "-Fault", "scale-workthendpi", "-Cases", "scale")
Case "tourcard" 1 @("FAIL\s+firstcards: no card opens during the box session") @("-IdleFile", $idle, "-Fault", "tourcard", "-Cases", "firstcards")
Case "othercard" 1 @("FAIL\s+firstcards: a deferred card opens after the close") @("-IdleFile", $idle, "-Fault", "othercard", "-Cases", "firstcards")
Case "earlycard" 1 @("FAIL\s+firstcards: no card opens during the box session", "FAIL\s+firstcards: a deferred card opens after the close") @("-IdleFile", $idle, "-Fault", "earlycard", "-Cases", "firstcards")
Case "reopened" 2 @("firstcards: the box session ended before the close") @("-IdleFile", $idle, "-Fault", "reopened", "-Cases", "firstcards")
Case "firstcards" 0 @("PASS\s+firstcards: no card opens during the box session", "PASS\s+firstcards: a deferred card opens after the close") @("-IdleFile", $idle, "-Cases", "firstcards")
Case "quick" 0 @("PASS\s+quick: both refused texts are back in the field, in order, once", "PASS\s+quick: only the later refused text comes back", "PASS\s+quick: two sends in all, no duplicate") @("-IdleFile", $idle, "-Cases", "quick")
# Codex on #29 (V-252): the input that never becomes editable is VOID, with the evidence that tells a refused keyboard from a field without focus
Case "deafquick" 1 @("FAIL\s+quick: after a double click on Peak itself the bubble input did not take the keyboard", "evidence \(quick\): field enabled: False; shown: True", "evidence \(quick\): in front: ") @("-IdleFile", $idle, "-Fault", "deaf", "-Cases", "quick")
Case "coveredquick" 2 @("VOID\s+quick: Peak was not double clicked: no point of Peak's window takes the pointer: nothing clicked") @("-IdleFile", $idle, "-Fault", "peakcovered", "-Cases", "quick")
Case "peaknotsent" 2 @("VOID\s+quick: Peak was not double clicked: SendInput did not send click 1: 0 click\(s\) sent") @("-IdleFile", $idle, "-Fault", "peaknotsent", "-Cases", "quick")
Case "peaknoroute" 1 @("FAIL\s+quick: after a double click on Peak itself the program did not route a double click") @("-IdleFile", $idle, "-Fault", "peaknoroute", "-Cases", "quick")
Case "peaknoopen" 1 @("FAIL\s+quick: after a double click on Peak itself the bubble input did not open") @("-IdleFile", $idle, "-Fault", "peaknoopen", "-Cases", "quick")
Case "deaftyping" 2 @("VOID\s+typing: the bubble input did not take the keyboard", "evidence \(typing\): field enabled: False; shown: True", "evidence \(typing\): in front: ") @("-IdleFile", $idle, "-Fault", "deaf", "-Cases", "typing", "-Trials", "1")
Case "lostgive" 1 @("FAIL\s+quick: both refused texts are back in the field") @("-IdleFile", $idle, "-Fault", "lostgive", "-Cases", "quick")
# R2: no stimulus, a stimulus after the typing: inconclusive, never a pass (before: exit 0)
# R2: row 28b: a press outside the box's hide-out did not test it; the ending needs an open visit (before: a pass)
Case "latepress" 2 @("VOID\s+ending: the shortcut was routed \d+ ms after the visit ended, not within the box's 300 ms hide-out") @("-IdleFile", $idle, "-Fault", "latepress", "-Cases", "ending")
Case "nobox" 2 @("VOID\s+ending: precondition not met: the box is not showing") @("-IdleFile", $idle, "-Fault", "nobox", "-Cases", "ending")

# the start path (2026-12-10: a live run waited 25 minutes with no line): every step is noted, a start that does not return is a VOID, one that ends at once is a VOID
Case "startcheck" 0 @("STEP\s+starting the program \(bounded to 20 s\)", "STEP\s+Peak is shown", "PASS\s+start check: the program read its command file", "PASS\s+start check \(dry\): the program's own log shows the three variables", "done: 4 passed, 0 failed") @("-IdleFile", $idle, "-StartCheck")
# the 2026-12-10 symptom (the program shows Peak but never reads its command file because it did not get its environment) is a VOID, never a pass
Case "noenv" 2 @("VOID\s+the program did not read the command 'peakpose:release' within 3 s") @("-IdleFile", $idle, "-Fault", "noenv", "-StartCheck")
Case "hangstart" 2 @("VOID\s+starting the program did not return within 3 s") @("-IdleFile", $idle, "-Fault", "hangstart", "-StartBoundSec", "3", "-Cases", "dblclick")
Case "exitstart" 2 @("VOID\s+the program ended within 2 s of its start \(exit code 3\)") @("-IdleFile", $idle, "-Fault", "exitstart", "-Cases", "dblclick")
Case "caselist" 0 @("cases dblclick,tray;", "done: \d+ passed, 0 failed") @("-IdleFile", $idle, "-Cases", "dblclick,tray")
# R3: the runner. A scratch lock, a stub harness that tampers with the data folder and (in one case) leaves a program running.
# $ours: the harness starts a program and writes it down; $foreign: a process of the SAME path is started and not written down (it must survive).
function RunnerCase([string]$name, [bool]$ours, [bool]$foreign) {
  if ($Only -and $name -ne $Only) { return }
  $dir = Join-Path $Scratch "runner-$name"; if (Test-Path $dir) { Remove-Item $dir -Recurse -Force }; New-Item -ItemType Directory -Force $dir | Out-Null
  $d = Join-Path $dir "data"; New-Item -ItemType Directory -Force $d | Out-Null; Set-Content (Join-Path $d "pet.json") '{"a":1}' -Encoding ascii
  $lock = Join-Path $dir "live.lock"; $lease = New-LiveLease $lock "C2" "#28" "dry" 60
  $fake = Join-Path $dir ("t3b1fake" + $name + ".exe"); Copy-Item (Join-Path $PSHOME "powershell.exe") $fake
  $stub = Join-Path $dir "stub-harness.ps1"
  Set-Content $stub -Encoding ascii @"
param([string]`$Exe, [string]`$Out, [string]`$Data, [string]`$Lease, [string]`$LockFile, [switch]`$Dry)
Set-Content (Join-Path `$Data "tamper.txt") "x" -Encoding ascii
Remove-Item (Join-Path `$Data "pet.json")
. "$here\own-process.ps1"; New-Item -ItemType Directory -Force `$Out | Out-Null
foreach (`$k in @($(@($(if ($ours) { "'started.txt'" }), $(if ($foreign) { "'foreign.txt'" })) -ne $null -join ", "))) {
  `$p = Start-Process "$fake" -ArgumentList @("-NoProfile", "-Command", "Start-Sleep 90") -WindowStyle Hidden -PassThru
  Add-OwnProcess (Join-Path `$Out `$k) `$p "fake"
}
Start-Sleep 1
exit 0
"@
  $filter = "t3b1fake$name*"
  $ErrorActionPreference = "Continue" # the runner's refusal is a line on its error stream; its exit code is the result
  & powershell -NoProfile -ExecutionPolicy Bypass -File $Runner -Dry -Lease $lease -Exe $fake -Root (Join-Path $dir "run") -Data $d -LockFile $lock -Harness $stub -ProcessFilter $filter -NeedMinutes 0 *> (Join-Path $dir "console.txt")
  $code = $LASTEXITCODE; $ErrorActionPreference = "Stop"
  $alive = { param($f) $f = Join-Path $dir "run\t3b1\$f"; if (Test-Path $f) { $e = Get-Content $f -Raw | ConvertFrom-Json; $q = Get-Process -Id $e.id -ErrorAction SilentlyContinue; [bool]($q -and $q.StartTime.ToUniversalTime().Ticks -eq $e.started) } else { $false } }
  $oursAlive = & $alive "started.txt"; $foreignAlive = & $alive "foreign.txt"
  $note = Get-Content (Join-Path $dir "run\runner.txt") -ErrorAction SilentlyContinue | Select-Object -Last 1
  $bakThere = Test-Path (Join-Path $dir "run\backup"); $tamper = Test-Path (Join-Path $d "tamper.txt"); $petBack = Test-Path (Join-Path $d "pet.json"); $lockThere = Test-Path $lock
  $still = @(@("started.txt", "foreign.txt") | ForEach-Object { Stop-RecordedOwn (Join-Path $dir "run\t3b1\$_") }) # the suite's own two, by id and start time
  if ($still.Count) { $script:results += "FAIL runner-$name (left behind: $($still -join ', '))" }
  if (-not $foreign) {
    $ok = ($code -eq 0) -and (Test-Path (Join-Path $dir "run\t3b1\started.txt")) -and (-not $oursAlive) -and (-not $bakThere) -and (-not $tamper) -and $petBack -and (-not $lockThere) -and ($note -match "program stopped: True; restored: 1 files, every hash matches; lock: released")
    $script:results += $(if ($ok) { "PASS runner-$name (the program stopped: data restored, backup dropped, lock released)" } else { "FAIL runner-$name (exit $code; backup $bakThere tamper $tamper pet $petBack lock $lockThere; $note)" })
  } else {
    $ok = ($code -ne 0) -and $bakThere -and $tamper -and (-not $petBack) -and $lockThere -and ($note -match "program stopped: False; not restored: the program is still running, the data folder was not touched.*left alone: process \d+ \(t3b1fake$name\) is running") -and $foreignAlive -and (-not $oursAlive)
    $script:results += $(if ($ok) { "PASS runner-$name (a process of the same path that the run did not start survives$(if ($ours) { ", its own is ended" }): the data folder untouched, the backup and the lock kept, reported by id, nonzero exit)" } else { "FAIL runner-$name (exit $code; backup $bakThere tamper $tamper pet $petBack lock $lockThere ours $oursAlive foreign $foreignAlive; $note)" })
  }
}
# No function parameter or local assignment may carry the name of a script parameter (PowerShell names are case-insensitive: 2026-12-10 KeysTo's own `$dry`
# shadowed the -Dry switch, so in a live run the Esc step read the dry-run front window, found none, and the run stopped with a VOID about a window that was fine).
if (-not $Only -or $Only -eq "shadow") {
  $bad = @()
  foreach ($f in @($Harness, $Runner)) {
    $tokens = $null; $errs = $null; $ast = [System.Management.Automation.Language.Parser]::ParseFile($f, [ref]$tokens, [ref]$errs)
    $top = @($ast.ParamBlock.Parameters | ForEach-Object { $_.Name.VariablePath.UserPath.ToLower() })
    foreach ($fn in $ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] }, $true)) {
      $own = @(); if ($fn.Parameters) { $own += $fn.Parameters } ; if ($fn.Body.ParamBlock) { $own += $fn.Body.ParamBlock.Parameters }
      foreach ($as in $fn.FindAll({ param($n) $n -is [System.Management.Automation.Language.AssignmentStatementAst] -and $n.Left -is [System.Management.Automation.Language.VariableExpressionAst] }, $true)) {
        $n = $as.Left.VariablePath.UserPath.ToLower(); if ($top -contains $n -and $as.Left.VariablePath.UserPath -notmatch "^script:") { $bad += "$(Split-Path $f -Leaf): function $($fn.Name) assigns `$$n, the name of a script parameter (use `$script: or another name)" }
      }
      foreach ($pa in $own) { $n = $pa.Name.VariablePath.UserPath.ToLower(); if ($top -contains $n) { $bad += "$(Split-Path $f -Leaf): function $($fn.Name) has a parameter named like the script parameter `$$n" } }
    }
  }
  $script:results += $(if ($bad.Count -eq 0) { "PASS shadow (no function parameter shares a script parameter's name)" } else { "FAIL shadow: " + ($bad -join "; ") })
}
# the one real double click, inert: the function as written, with a fake pointer and fake clicks; and with any one of its three checks removed the fixtures fail
if (-not $Only -or $Only -eq "peakclick") {
  $tokens = $null; $errs = $null; $ast = [System.Management.Automation.Language.Parser]::ParseFile($Harness, [ref]$tokens, [ref]$errs)
  $src = (@($ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -in @("PeakUnderCursor", "DoubleClickPeak") }, $true)) | ForEach-Object { $_.Extent.Text }) -join "`n"
  $run = {
    param([string]$text, [scriptblock]$rootAt, [int]$movedAfter = -1, [int]$namedFrom = 99, [int]$unsentAt = -1)
    $st = @{ clicks = 0; cursor = @(7, 9); movedAfter = $movedAfter; namedFrom = $namedFrom; unsentAt = $unsentAt }
    $r = & {
      function Note($a, $b) { }
      $script:PeakIO = @{ Rect = { param($h) @(100, 100, 300, 300) }; Cursor = { $st.cursor }; Move = { param($x, $y) $st.cursor = @($x, $y) }; RootAt = { param($x, $y) & $rootAt $st.clicks }
        Click = { $st.clicks++; if ($st.clicks -eq $st.movedAfter) { $st.cursor = @(1, 1) }; $st.clicks -ne $st.unsentAt }; Named = { if ($st.clicks -ge $st.namedFrom) { 2 } else { 1 } }; Sleep = { param($ms) } }
      . ([scriptblock]::Create($text)); DoubleClickPeak ([IntPtr]42)
    }
    [pscustomobject]@{ why = "$r"; clicks = $st.clicks; cursor = ($st.cursor -join ",") }
  }
  $judge = {
    param([string]$text)
    $bad = @()
    $a = & $run $text { param($n) [IntPtr]42 };                                   if ($a.why -or $a.clicks -ne 2 -or $a.cursor -ne "7,9") { $bad += "control: '$($a.why)', $($a.clicks) click(s), pointer $($a.cursor)" }
    $a = & $run $text { param($n) [IntPtr]5 };                                    if (-not $a.why -or $a.clicks -ne 0) { $bad += "another window at the point: $($a.clicks) click(s)" }
    $a = & $run $text { param($n) if ($n -ge 1) { [IntPtr]5 } else { [IntPtr]42 } }; if (-not $a.why -or $a.clicks -ne 1) { $bad += "another window after the first click: $($a.clicks) click(s)" }
    $a = & $run $text { param($n) [IntPtr]42 } 1;                                 if (-not $a.why -or $a.clicks -ne 1 -or $a.cursor -ne "1,1") { $bad += "the pointer moved by the person: $($a.clicks) click(s), pointer $($a.cursor)" }
    foreach ($u in 0, 1) { $a = & $run $text { param($n) [IntPtr]42 } -1 $u;     if (-not $a.why -or $a.clicks -ne $u) { $bad += "a second visible window titled like Peak after $u click(s): $($a.clicks) click(s)" } }
    foreach ($u in 1, 2) { $a = & $run $text { param($n) [IntPtr]42 } -1 99 $u;    if ($a.why -notmatch "did not send click $u" -or $a.clicks -ne $u) { $bad += "click $u not sent: '$($a.why)', $($a.clicks) attempt(s)" } }
    $bad
  }
  $bad = @(& $judge $src)
  foreach ($m in @(@("peak-again", 2), @("one-peak", 1), @("click-sent", 2))) {
    $mutant = ($src -split "`n" | Where-Object { $_ -notmatch [regex]::Escape("[check:$($m[0])]") }) -join "`n"
    if ($mutant -eq $src) { $bad += "the mutation $($m[0]) removed nothing" } elseif (@(& $judge $mutant).Count -lt $m[1]) { $bad += "without the check [$($m[0])] the fixtures still pass" }
  }
  $script:results += $(if ($bad.Count -eq 0) { "PASS peakclick (two clicks only while Peak's window is under the pointer the harness put there; none when another window is there, one when it changes or the person moves the pointer; the pointer is put back; none, or no second one, once a second window titled like Peak shows; a click SendInput did not take is reported; without any one of the three checks the fixtures fail)" } else { "FAIL peakclick: " + ($bad -join "; ") })
}
# KeysTo, inert (Codex review of #28, point 2): the function as written, with a fake foreground and a fake key sender; no real key can leave here
if (-not $Only -or $Only -eq "keysto") {
  $tokens = $null; $errs = $null; $ast = [System.Management.Automation.Language.Parser]::ParseFile($Harness, [ref]$tokens, [ref]$errs)
  $src = ($ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq "KeysTo" }, $true) | Select-Object -First 1).Extent.Text
  $bad = @()
  $run = {
    param([string]$text, [long]$frontH, [bool]$ours, [long]$allowedH)
    $script:chords = 0; $script:dry = $false
    $f = [scriptblock]::Create($text)
    $r = & {
      $Dry = $false; function Front { [IntPtr]$frontH }; function FrontIsOurs { $ours }; function FrontEvidence([string]$w) { }; function FrontDesc { "x" }; function Note($a, $b) { }; function VoidErr([string]$m) { throw "VOID: $m" }; function SendChord($v) { $script:chords++ }; function DryKey($k) { }
      . $f; try { [pscustomobject]@{ ret = (KeysTo ([IntPtr]$allowedH) "t" "w" @(0x1B)); err = "" } } catch { [pscustomobject]@{ ret = $null; err = $_.Exception.Message } }
    }
    [pscustomobject]@{ ret = $r.ret; err = $r.err; chords = $script:chords }
  }
  $a = & $run $src 0 $false 0;      if ($a.chords -ne 0 -or $a.ret -ne $false) { $bad += "a zero target with a zero foreground sent $($a.chords) key(s), returned '$($a.ret)'" }
  $a = & $run $src 55 $false 0;     if ($a.chords -ne 0) { $bad += "a zero target sent a key" }
  $a = & $run $src 55 $false 77;    if ($a.chords -ne 0 -or $a.err -notmatch "^VOID") { $bad += "a foreign window in front: $($a.chords) key(s), '$($a.err)'" }
  $a = & $run $src 77 $false 77;    if ($a.chords -ne 1 -or $a.ret -ne $true) { $bad += "the verified window in front did not send exactly one chord ($($a.chords))" }
  $typing = (Get-Content $Harness -Raw)
  if ($typing -match "\[T3\]::Chord\(@\(0x08\)\)") { $bad += "Backspace is sent raw, without the foreground check" }
  if ($typing -notmatch 'KeysTo \$b "clear the field \(Backspace\)"') { $bad += "the typing loop does not send Backspace through KeysTo" }
  $script:results += $(if ($bad.Count -eq 0) { "PASS keysto (zero target refused, foreign foreground VOID, verified foreground sends one chord, Backspace re-checked)" } else { "FAIL keysto: " + ($bad -join "; ") })
}
# the logs saved before the restore: the program's log, and the bubble's own trace when the build wrote one, or a note that it did not
if (-not $Only -or $Only -eq "savelog") {
  $tokens = $null; $errs = $null; $ast = [System.Management.Automation.Language.Parser]::ParseFile($Harness, [ref]$tokens, [ref]$errs)
  $src = ($ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq "SaveProgramLog" }, $true) | Select-Object -First 1).Extent.Text
  $d = Join-Path $Scratch "savelog-data"; $o = Join-Path $Scratch "savelog-out"; foreach ($x in $d, $o) { if (Test-Path $x) { Remove-Item $x -Recurse -Force }; New-Item -ItemType Directory -Force $x | Out-Null }
  Set-Content (Join-Path $d "duo-log.txt") "1797000000000 line"
  & { param($t, $Data, $Out) . ([scriptblock]::Create($t)); SaveProgramLog } $src $d $o
  $ok = (Test-Path (Join-Path $o "program-log.txt")) -and (Test-Path (Join-Path $o "bubble-trace.absent.txt")) -and (-not (Test-Path (Join-Path $o "bubble-trace.log")))
  Set-Content (Join-Path $d "bubble-trace.log") "1797000000001 destroyed after idle"
  & { param($t, $Data, $Out) . ([scriptblock]::Create($t)); SaveProgramLog } $src $d $o
  $ok = $ok -and (Test-Path (Join-Path $o "bubble-trace.log")) -and ((Get-Content (Join-Path $o "bubble-trace.log") -Raw) -match "destroyed after idle")
  $script:results += $(if ($ok) { "PASS savelog (program log and bubble trace are copied; an absent trace is said so)" } else { "FAIL savelog" })
}
# the unexpected-error line: a source line with much white space must not make the reporting itself throw
if (-not $Only -or $Only -eq "shortline") {
  $tokens = $null; $errs = $null; $ast = [System.Management.Automation.Language.Parser]::ParseFile($Harness, [ref]$tokens, [ref]$errs)
  $src = ($ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq "ShortLine" }, $true) | Select-Object -First 1).Extent.Text
  . ([scriptblock]::Create($src))
  $ok = $true; try { $ok = ((ShortLine ("a" + (" " * 200) + "b")) -ceq "a b") -and ((ShortLine ("x" * 200)).Length -eq 80) -and ((ShortLine "") -ceq "") } catch { $ok = $false }
  $script:results += $(if ($ok) { "PASS shortline (white space collapsed before it is cut)" } else { "FAIL shortline" })
}
# the build must carry the identifier of the data folder (2026-12-10: a build made without the duospike config ran on the installed Peak's real data)
if (-not $Only -or $Only -eq "identity") {
  . (Join-Path $here "exe-identity.ps1")
  $dir = Join-Path $Scratch "identity"; if (Test-Path $dir) { Remove-Item $dir -Recurse -Force }; New-Item -ItemType Directory -Force $dir | Out-Null
  $enc = [System.Text.Encoding]::ASCII
  # since 84091a8 every build carries both test identifiers' text (Codex on #29): a duospike and a releasecheck build differ only by their record
  [System.IO.File]::WriteAllBytes((Join-Path $dir "spike.exe"), $enc.GetBytes("MZ junk com.streakboom.duospike com.streakboom.releasecheck junk spike"))
  function Record($exe, $id, $sha = "") {
    $p = Join-Path $dir $exe; if (-not $sha) { $sha = (Get-FileHash $p -Algorithm SHA256).Hash }
    [ordered]@{ identifier = "com.streakboom.$id"; config = "src-tauri/tauri.$id.conf.json"; commit = "f16b820"; sha256 = $sha } | ConvertTo-Json | Set-Content "$p.build.json" -Encoding utf8
  }
  Record "spike.exe" "duospike"
  $spikeSha = (Get-FileHash (Join-Path $dir "spike.exe") -Algorithm SHA256).Hash
  [System.IO.File]::WriteAllBytes((Join-Path $dir "app.exe"), $enc.GetBytes("MZ junk com.streakboom.app junk"))
  [System.IO.File]::WriteAllBytes((Join-Path $dir "both.exe"), $enc.GetBytes("MZ com.streakboom.duospike com.streakboom.app"))
  $spikeData = "$env:APPDATA\com.streakboom.duospike"; $realData = "$env:APPDATA\com.streakboom.app"
  function Refuses($exe, $data, $word, $pin = $spikeSha) { try { Assert-ExeIdentity (Join-Path $dir $exe) $data -ApprovedSha256 $pin; return $false } catch { return ($_.Exception.Message -match $word) } }
  $bad = @()
  if (Refuses "spike.exe" $spikeData "x") { $bad += "the matching test build and test data were refused" }
  if (-not (Refuses "app.exe" $spikeData "does not carry the identifier com\.streakboom\.duospike")) { $bad += "an app build for the test data was accepted" }
  if (-not (Refuses "both.exe" $spikeData "real data")) { $bad += "a build carrying both identifiers was accepted" }
  if (-not (Refuses "spike.exe" $realData "real data")) { $bad += "the real data folder was accepted (any exe)" }
  if (-not (Refuses "app.exe" $realData "real data")) { $bad += "the real data folder with the app build was accepted" }
  if (-not (Refuses "spike.exe" (Join-Path $dir "scratchdata") "not an approved test identifier")) { $bad += "a scratch folder was accepted in live mode" }
  if (-not (Refuses "spike.exe" "$env:APPDATA\anything-else" "not an approved test identifier")) { $bad += "an arbitrary leaf was accepted" }
  if (-not (Refuses "spike.exe" "$env:APPDATA\com.streakboom.other" "not an approved test identifier")) { $bad += "an unknown streakboom identifier was accepted" }
  if (-not (Refuses "spike.exe" "C:\x\com.streakboom.duospike" "not directly under")) { $bad += "the test identifier outside %APPDATA% was accepted" }
  # the build record and the approved SHA-256 (Codex on #29, C1 c1-c3-live-74 point 3)
  $rcText = "MZ junk com.streakboom.duospike com.streakboom.releasecheck junk releasecheck" # a releasecheck build: the duospike text, not the Stable text
  foreach ($n in @("rc.exe", "rc-norecord.exe", "rc-spikerecord.exe")) { [System.IO.File]::WriteAllBytes((Join-Path $dir $n), $enc.GetBytes($rcText)) }
  [System.IO.File]::WriteAllBytes((Join-Path $dir "spike-other.exe"), $enc.GetBytes("MZ junk com.streakboom.duospike com.streakboom.releasecheck junk spike 2"))
  Record "rc.exe" "releasecheck"
  Record "spike-other.exe" "duospike" $spikeSha # a record for another build's SHA-256
  Copy-Item (Join-Path $dir "spike.exe.build.json") (Join-Path $dir "rc-spikerecord.exe.build.json") # a duospike record placed beside a releasecheck exe
  $rcSha = (Get-FileHash (Join-Path $dir "rc.exe") -Algorithm SHA256).Hash
  if (Refuses "spike.exe" $spikeData "x") { $bad += "a duospike build with its right record and approved SHA-256 was refused" }
  if (-not (Refuses "rc.exe" $spikeData "names 'com\.streakboom\.releasecheck'" $rcSha)) { $bad += "a releasecheck build carrying the duospike text was accepted for the duospike data" }
  if (-not (Refuses "rc-norecord.exe" $spikeData "no build record")) { $bad += "an exe without a build record was accepted" }
  if (-not (Refuses "spike-other.exe" $spikeData "is not its record's")) { $bad += "a record for another SHA-256 was accepted" }
  if (-not (Refuses "rc-spikerecord.exe" $spikeData "is not its record's" $rcSha)) { $bad += "a duospike record beside a releasecheck exe was accepted" }
  if (-not (Refuses "spike.exe" $spikeData "not the approved one" $rcSha)) { $bad += "a SHA-256 other than the approved one was accepted" }
  if (-not (Refuses "spike.exe" $spikeData "no approved SHA-256" "")) { $bad += "a run without an approved SHA-256 was accepted" }
  $g = Join-Path $here "duo-guard.ps1"
  $savedPin = $env:SBTEST_APPROVED_SHA256; $env:SBTEST_APPROVED_SHA256 = ""
  try { . $g (Join-Path $dir "spike.exe"); $bad += "duo-guard accepted a build without an approved SHA-256" } catch { if ($_.Exception.Message -notmatch "no approved SHA-256") { $bad += "duo-guard without a pin refused for another reason: $($_.Exception.Message)" } }
  $env:SBTEST_APPROVED_SHA256 = $rcSha
  try { . $g (Join-Path $dir "spike.exe"); $bad += "duo-guard accepted a build whose SHA-256 is not the approved one" } catch { }
  $env:SBTEST_APPROVED_SHA256 = $spikeSha
  try { . $g (Join-Path $dir "spike.exe") } catch { $bad += "duo-guard refused the duospike build with its record and pin: $($_.Exception.Message)" }
  try { . $g (Join-Path $dir "rc.exe"); $bad += "duo-guard accepted a releasecheck build" } catch { if ($_.Exception.Message -notmatch "not shown to be the duospike") { $bad += "duo-guard refused the releasecheck build for another reason: $($_.Exception.Message)" } }
  try { . $g (Join-Path $dir "rc-norecord.exe"); $bad += "duo-guard accepted an exe without a record" } catch { }
  $env:SBTEST_APPROVED_SHA256 = $savedPin
  # a junction named like the test folder (scratch only: a temp "APPDATA" with a junction inside it, never the real one)
  $fakeRoot = Join-Path $dir "appdata"; $elsewhere = Join-Path $dir "elsewhere"; New-Item -ItemType Directory -Force $fakeRoot, $elsewhere | Out-Null
  $jn = Join-Path $fakeRoot "com.streakboom.duospike"; if (Test-Path $jn) { (Get-Item $jn -Force).Delete() }
  New-Item -ItemType Junction -Path $jn -Target $elsewhere | Out-Null
  try { Assert-ExeIdentity (Join-Path $dir "spike.exe") $jn $fakeRoot -ApprovedSha256 $spikeSha; $bad += "a junction as the test data folder was accepted" } catch { if ($_.Exception.Message -notmatch "is a link") { $bad += "the junction was refused for another reason: $($_.Exception.Message)" } }
  (Get-Item $jn -Force).Delete()
  New-Item -ItemType Directory -Force $jn | Out-Null
  try { Assert-ExeIdentity (Join-Path $dir "spike.exe") $jn $fakeRoot -ApprovedSha256 $spikeSha } catch { $bad += "a plain folder in the same temp root was refused: $($_.Exception.Message)" }
  # the runner calls it before the backup (and before any start); the harness calls it before the start
  $rn = Get-Content $Runner -Raw; $hn = Get-Content $Harness -Raw
  if ($rn.IndexOf("Assert-ExeIdentity") -lt 0 -or $rn.IndexOf("Assert-ExeIdentity") -gt $rn.IndexOf('Copy-Item $Data $bak')) { $bad += "the runner does not check the identity before the backup" }
  if ($rn.IndexOf("Assert-ExeIdentity") -gt $rn.IndexOf('New-Item -ItemType Directory -Force $Data')) { $bad += "the runner creates the data folder before checking the identity" }
  if ($hn -notmatch "Assert-ExeIdentity") { $bad += "the harness does not check the identity" }
  $script:results += $(if ($bad.Count -eq 0) { "PASS identity (live mode is fail-closed: only the approved test identifier under %APPDATA%; the exe must not carry the real one, its build record must name that identifier and config and match its SHA-256, and that SHA-256 must be the approved one; a releasecheck build with the duospike text, no record, a record of another build and a duospike record beside a releasecheck exe are refused, also by duo-guard, which also refuses without an approved SHA-256 in SBTEST_APPROVED_SHA256 or with another one; refused before backup and start)" } else { "FAIL identity: " + ($bad -join "; ") })
}
# -Cases as a list (the form that failed on 2026-12-10 with "Cannot convert value to type System.String")
if (-not $Only -or $Only -eq "runner-caselist") {
  $dir = Join-Path $Scratch "runner-caselist"; if (Test-Path $dir) { Remove-Item $dir -Recurse -Force }; New-Item -ItemType Directory -Force $dir | Out-Null
  $d = Join-Path $dir "data"; New-Item -ItemType Directory -Force $d | Out-Null; Set-Content (Join-Path $d "pet.json") '{"a":1}' -Encoding ascii
  $lock = Join-Path $dir "live.lock"; $lease = New-LiveLease $lock "C2" "#28" "dry" 60
  $stub = Join-Path $dir "stub-harness.ps1"
  Set-Content $stub -Encoding ascii 'param([string]$Exe, [string]$Out, [string]$Data, [string]$Lease, [string]$LockFile, [string]$Cases, [switch]$Dry); Set-Content ($Out + "-cases.txt") $Cases; exit 0'
  $ErrorActionPreference = "Continue"
  & powershell -NoProfile -ExecutionPolicy Bypass -Command "& '$Runner' -Dry -Lease '$lease' -Exe '$dir\none.exe' -Root '$dir\run' -Data '$d' -LockFile '$lock' -Harness '$stub' -NeedMinutes 0 -Cases dblclick,tray,'second'" *> (Join-Path $dir "console.txt")
  $code = $LASTEXITCODE; $ErrorActionPreference = "Stop"
  $got = (Get-Content (Join-Path $dir "run\t3b1-cases.txt") -ErrorAction SilentlyContinue | Select-Object -First 1)
  $script:results += $(if ($code -eq 0 -and $got -eq "dblclick,tray,second") { "PASS runner-caselist (a list of cases reaches the harness as one string)" } else { "FAIL runner-caselist (exit $code; got '$got')" })
}
# the runner starts the REAL harness, with no approved SHA-256 and with one (C2 on f1d0f4a: Windows PowerShell 5.1 drops an empty native argument, so an
# empty -ApprovedSha256 "" took the next argument's place and the harness never started; the stub harness above hides that)
# It opens the stand-in's windows, so it needs the slot: the first thing to run there, before the rest of this suite and before any live case.
if (-not $Only -or $Only -eq "runner-realharness") {
  $bad = @()
  foreach ($sha in @("", "ABC123")) {
    $dir = Join-Path $Scratch ("runner-realharness-" + $(if ($sha) { "given" } else { "empty" })); if (Test-Path $dir) { Remove-Item $dir -Recurse -Force }; New-Item -ItemType Directory -Force (Join-Path $dir "data") | Out-Null
    $lock = Join-Path $dir "live.lock"; $lease = New-LiveLease $lock "C3" "#29" "dry" 60
    $shaPair = @(); if ($sha) { $shaPair = @("-ApprovedSha256", $sha) } # an empty native argument would be dropped here too
    $ErrorActionPreference = "Continue"
    & powershell -NoProfile -ExecutionPolicy Bypass -File $Runner -Dry -Lease $lease -Exe (Join-Path $dir "none.exe") -Root (Join-Path $dir "run") -Data (Join-Path $dir "data") -LockFile $lock -NeedMinutes 0 -Cases second @shaPair *> (Join-Path $dir "console.txt")
    $code = $LASTEXITCODE; $ErrorActionPreference = "Stop"
    $line = @(Get-Content (Join-Path $dir "run\t3b1\duo-t3b1-log.txt") -ErrorAction SilentlyContinue | Where-Object { $_ -match "T3b1 harness; cases" }) | Select-Object -First 1
    if ($code -ne 0 -or -not $line -or $line -notmatch "cases second;" -or $line -notmatch [regex]::Escape("approved sha256 [$sha]")) { $bad += "with '$sha': exit $code, harness line '$line'" }
  }
  $script:results += $(if ($bad.Count -eq 0) { "PASS runner-realharness (the real harness starts through the runner with no approved SHA-256 and with one, and gets the cases and the value)" } else { "FAIL runner-realharness: " + ($bad -join "; ") })
}
RunnerCase "closed" $false $true
RunnerCase "mixed" $true $true
RunnerCase "stopped" $true $false

$results | Set-Content (Join-Path $Scratch "dry-result.txt")
$results
if (@($results | Where-Object { $_ -like "FAIL*" }).Count) { exit 1 } else { exit 0 }
