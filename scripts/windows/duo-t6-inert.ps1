# Inert test of the T6 cases (duo-t6-cases.ps1): no window, no program, no input, no app data, no lock. The harness's own primitives are replaced by a small model
# of the program on a clock of its own, so every case runs in full in seconds; each fault of the model must be found by the check that is there for it.
# It proves the control flow and the judgements, not the real program. Exit 0 all pass, 1 a failure.
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$PEAK = "Streakboom"; $BUBBLE = "Streakboom bubble"; $BOX = "Streakboom chat"
. (Join-Path $here "duo-t6-cases.ps1")
# how the harness counts what was not seen, and its exit code: as written there
$tokens = $null; $errs = $null; $ast = [System.Management.Automation.Language.Parser]::ParseFile((Join-Path $here "duo-t3b1.ps1"), [ref]$tokens, [ref]$errs)
. ([scriptblock]::Create((@($ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -in @("Unseen", "End-Code") }, $true)) | ForEach-Object { $_.Extent.Text }) -join "`n"))
$Data = Join-Path ([System.IO.Path]::GetTempPath()) ("t6-inert-" + [guid]::NewGuid().ToString("N")); New-Item -ItemType Directory $Data | Out-Null
$bad = 0; $script:now = [long]1000000000000

# the clock: a sleep moves it, and what the model planned until then happens in order
function NowMs { $script:now }
function Start-Sleep { param([int]$Milliseconds = 0, [int]$Seconds = 0)
  if ($Milliseconds -eq 60 -and $M.fault -eq "slowreads") { $Milliseconds = 1500 } # the harness itself is slow: a walk is read too seldom
  if ($Milliseconds -eq 50 -and $M.fault -eq "slowbubble") { $Milliseconds = 1500 }
  $to = $script:now + $Milliseconds + 1000 * $Seconds
  while ($true) { $e = @($M.later | Sort-Object { $_.at } | Where-Object { $_.at -le $to }) | Select-Object -First 1; if (-not $e) { break }; [void]$M.later.Remove($e); $script:now = [math]::Max($script:now, $e.at); & $e.do $e.arg }
  $script:now = $to
}
function Later([int]$ms, [scriptblock]$do, $arg = $null) { [void]$M.later.Add([pscustomobject]@{ at = $script:now + $ms; do = $do; arg = $arg }) }
function Log([string]$t) { [void]$M.log.Add([pscustomobject]@{ ms = $script:now; t = $t }) }
# the harness's primitives
function Note([string]$kind, [string]$text) { [void]$M.notes.Add("$kind $text") }
function Check([bool]$ok, [string]$text) { Note $(if ($ok) { "PASS" } else { "FAIL" }) $text }
function VoidErr([string]$m) { throw "VOID: $m" }
function WaitIdle { }
function LinesAfter([long]$after, [string]$pattern) { @($M.log | Where-Object { $_.ms -ge $after -and $_.t -match $pattern }) }
function WaitLine([long]$after, [string]$pattern, [int]$ms) { $end = $script:now + $ms; while ($script:now -lt $end) { $l = @(LinesAfter $after $pattern) | Select-Object -First 1; if ($l) { return $l }; Start-Sleep -Milliseconds 100 }; $null }
function Route([long]$after, [string]$press) { $l = WaitLine $after "^press ${press}: " 5000; if ($l) { ($l.t -split "-> ")[1] } else { "" } }
function Shown([string]$title) { switch ($title) { $PEAK { $M.peak } $BUBBLE { $M.bubble } $BOX { $M.box } } }
function Win([string]$title) { if (Shown $title) { [IntPtr]$(switch ($title) { $PEAK { 1 } $BUBBLE { 2 } $BOX { 3 } }) } else { [IntPtr]::Zero } }
function WaitShown([string]$title, [bool]$want, [int]$ms) { $end = $script:now + $ms; while ($script:now -lt $end) { if ((Shown $title) -eq $want) { return $true }; Start-Sleep -Milliseconds 100 }; $false }
function StaysAway([string]$title, [int]$ms = 700) { $end = $script:now + $ms; do { if (Shown $title) { return $false }; Start-Sleep -Milliseconds 40 } while ($script:now -lt $end); $true }
function CmdNoWait([string]$c) { $M.cmd = $c; if ($M.duo) { Later 200 { Handle $M.cmd; $M.cmd = "" } } }
function CmdConsumed { Start-Sleep -Milliseconds 3000; -not $M.cmd }
function Test-CmdFile([string]$f) { [bool]$M.cmd }
function Cmd([string]$c) { $t = $script:now; Start-Sleep -Milliseconds 200; Handle $c; $t }
function DoubleClickPeak($h) { $M.bubble = $true; if ($M.fault -eq "offbox") { $M.box = $true }; "" }
$script:T6IO = @{
  Rect = { param($h) WalkOn; if ([int64]$h -eq 2) { $x = $(if ($M.fault -eq "nofollow" -or ($M.fault -eq "lostanchor" -and $M.visits)) { 1400 } else { $M.x }); , @(($x - 60), 700, ($x + 200), 808) } else { , @($M.x, 800, ($M.x + 140), 940) } }
  Scale = { 1.0 }; Work = { , @(0, 0, 1920, 1040) }
  MoveTo = { param($h, $x, $y) if ($M.fault -ne "nomove") { $M.x = $x }; $true }
  Json = { [pscustomobject]@{ pets = [pscustomobject]@{ paws = [pscustomobject]@{ out = $M.paws } } } }
  Stop = { $M.later.Clear(); $M.peak = $false; $M.bubble = $false; $M.box = $false }
  Start = {
    $script:progPid = 7; $M.duo = $env:STREAKBOOM_DUO -ne "0"; $M.listens = $false; Later 900 { $M.listens = $true }
    if ($M.fault -ne "keepsvisit") { $M.paws = $false } else { $M.box = $true }
    Later 400 { $M.peak = $true }
  }
}
# the program, as far as these cases look at it
function Say([string]$pet, [int]$ms, [string]$to = "person") { Later $ms { param($a) Log "line $($a[0]) say to=$($a[1]) words" } @($pet, $to); Later ($ms + $(if ($M.fault -eq "nobeat") { 20 } else { 500 })) { param($a) Log "presented $($a[0]) row" } @($pet) }
function Call([string]$pet, [int]$ms, [string]$role) { Later $ms { param($a) Log "call $($a[0]) $($a[1])" } @($pet, $role) }
function Join { $M.paws = $true; Log "paws joined the chat"; Later 300 { $M.box = $true; $M.bubble = $false; Log "box hold false (report 1)" } }
# the window at 60 px a second, by the clock; faults: nowalk is there at once; jump covers most of the way in one step and then makes small moves
function WalkOn {
  $w = $M.walk; if (-not $w) { return }
  $f = [math]::Min(1.0, ($script:now - $w.t0) / $w.ms) # 1.0: with 1 the whole-number Min is taken
  if ($M.fault -eq "nowalk") { $f = 1 } elseif ($M.fault -eq "jump" -and $f -gt 0.05 -and $f -lt 1) { $f = 0.95 + 0.05 * $f }
  $M.x = [int]($w.from + ($w.to - $w.from) * $f)
}
function Walk([int]$from, [int]$to, [scriptblock]$end) {
  $ms = [int]([math]::Abs($to - $from) / 60 * 1000); $M.x = $from; $M.walk = @{ from = $from; to = $to; t0 = $script:now; ms = $ms }
  Later ($ms + 20) { param($do) WalkOn; $M.walk = $null; & $do } $end
}
function Handle([string]$c) {
  if ($c -eq "press:double click") { Log "press double click: x -> SoloInput { show_peak: false }"; $M.bubble = -not $M.bubble }
  elseif ($c -like "say:peak:*") { $M.bubble = $true; Later 4000 { $M.bubble = $false } }
  elseif ($c -eq "pawsinvite") { Join }
  elseif ($c -eq "boxclose") { $M.visits++; $M.box = $false; $M.paws = $false; if ($M.fault -ne "noend") { Log "visit ended with the chat: paws is no longer a member" } }
  elseif ($c -eq "dump") { Set-Content (Join-Path $Data "duo-dump.txt") "main visible=true`n$(if ($M.fault -eq 'pawswindow') { 'paws visible=true' } else { 'paws none' })`nball none`nscale 1" }
  elseif ($c -eq "cmd:peak:in") { $M.home = $M.x; if ($M.fault -eq "vanish") { Later 3000 { $M.peak = $false } } else { Walk $M.x 1920 { $M.peak = $false } } }
  elseif ($c -eq "type:hello everyone") {
    Call "peak" 100 "first"; Say "peak" 500 "person+paws"
    if ($M.fault -eq "together") { Call "paws" 150 "second"; Say "paws" 3000 } elseif ($M.fault -ne "onevoice") { Call "paws" 1400 "second"; Say "paws" 1800 }
    if ($M.fault -eq "twice") { Say "paws" 5000 }
    if ($M.fault -eq "flash") { Later 700 { $M.bubble = $true }; Later 1000 { $M.bubble = $false } } }
  elseif ($c -like "type:ask Paws*") { Later 50 { Log "line peak turn to=paws " }; Call "paws" $(if ($M.fault -eq "hurry") { 100 } else { 950 }) "relayed"; Say "paws" $(if ($M.fault -eq "saidfirst") { 150 } else { 1350 }); if ($M.fault -eq "pawsbubble") { Log "bubble paws anchor=box" } }
  elseif ($c -eq "type:@peak hello") { $M.peak = $true; Walk 1920 $M.home { Call "peak" 10 "first"; Say "peak" 400; Later 9000 { if ($M.fault -ne "stuck") { $M.walk = $null; $M.x += 20 } } } }
  elseif ($c -eq "type:@paws hello") { if ($M.listens) { if ($M.fault -eq "mentioncalls") { Join }; Log "call peak solo"; Say "peak" 100 } }
}
function Case([string]$name, [string]$fault, [string]$cases, [string[]]$must, [bool]$clean = $false, [int]$exit = -1) { # $exit: the code the harness would end with
  $script:M = @{ log = New-Object System.Collections.ArrayList; notes = New-Object System.Collections.ArrayList; later = New-Object System.Collections.ArrayList
    x = 900; peak = $true; bubble = $false; box = $false; paws = $false; duo = $true; listens = $true; visits = 0; cmd = ""; walk = $null; fault = $fault; home = 900 }
  $env:STREAKBOOM_DUO = "1"; $script:unseen = 0
  try { Invoke-T6Cases ($cases -split ",") } catch { Note $(if ($_.Exception.Message -like "VOID: *") { "VOID" } else { "ERROR" }) $_.Exception.Message }
  $all = $M.notes -join "`n"; $missing = @($must | Where-Object { $all -notmatch $_ })
  $n = { param($k) @($M.notes | Where-Object { $_ -like "$k *" }).Count }
  $code = End-Code $(if (& $n "VOID") { 2 } else { 0 }) (& $n "FAIL") $script:unseen
  if ($exit -ge 0 -and $code -ne $exit) { $missing += "exit $exit (it is $code)" }
  $ok = -not $missing.Count -and $all -notmatch "(?m)^ERROR " -and (-not $clean -or $all -notmatch "(?m)^(FAIL|VOID|UNSEEN) ")
  if ($ok) { Write-Host "PASS $name" } else { $script:bad++; Write-Host "FAIL $name; missing: $($missing -join ' | ')`n$all" }
}
function Judge([string]$name, [bool]$ok) { if ($ok) { Write-Host "PASS $name" } else { $script:bad++; Write-Host "FAIL $name" } }
$saved = @{}; foreach ($v in "STREAKBOOM_DUO", "STREAKBOOM_DUO_FAKE", "STREAKBOOM_PAWS_CHAT", "STREAKBOOM_TEST_NO_BRAIN") { $saved[$v] = [Environment]::GetEnvironmentVariable($v) }
try {
  Judge "place-above" ((Judge-Place @(900, 800, 1040, 940) @(840, 700, 1100, 808) 1).side -eq "above")
  Judge "place-right-at-150" ((Judge-Place @(0, 0, 210, 210) @(198, 40, 600, 200) 1.5).side -eq "right")
  Judge "place-far-above" (-not (Judge-Place @(900, 800, 1040, 940) @(840, 600, 1100, 708) 1).side)
  Judge "place-shifted" (-not (Judge-Place @(900, 800, 1040, 940) @(1400, 700, 1660, 808) 1).side)
  # the walk: 100 to 700 px at 60 px a second, read every 100 ms, unless the case says otherwise
  function At($ms, $x) { [pscustomobject]@{ ms = $ms; x = $x } }
  function WalkOf([scriptblock]$x, [int]$every = 100) { @(for ($m = 0; $m -le 10000; $m += $every) { At $m (& $x $m) }) }
  function WalkVerdict([string]$name, [string]$want, $samples, $from = 100, $to = 700) { $j = Judge-Walk $samples $from $to 1; Judge "walk-$name ($($j.verdict): $($j.why))" ($j.verdict -eq $want) }
  WalkVerdict "steady" "pass" (WalkOf { param($m) 100 + 0.06 * $m })
  WalkVerdict "jump-with-jitter" "fail" (WalkOf { param($m) if ($m -lt 1000) { 100 + $m / 200 } else { 690 + $m / 1000 } }) # many places, one jump: passed before
  WalkVerdict "jump-spread-over-readings" "fail" (WalkOf { param($m) [math]::Min(700, 100 + 0.15 * $m) }) # each step small enough, the whole too fast
  WalkVerdict "back-and-forth" "fail" (WalkOf { param($m) 100 + 0.06 * $m - $(if ($m % 1000 -eq 500) { 14 } else { 0 }) })
  WalkVerdict "stops-half-way" "fail" (WalkOf { param($m) [math]::Min(400, 100 + 0.06 * $m) })
  WalkVerdict "starts-elsewhere" "fail" (WalkOf { param($m) 300 + 0.04 * $m })
  WalkVerdict "too-few-readings" "unseen" (WalkOf { param($m) 100 + 0.06 * $m } 5000)
  WalkVerdict "none" "unseen" @()
  WalkVerdict "short-way" "unseen" (WalkOf { param($m) 100 + 0.001 * $m }) 100 110
  function LinesOf($pairs) { @($pairs | ForEach-Object { [pscustomobject]@{ ms = $_[0]; t = $_[1] } }) }
  $turn = "line peak turn to=paws "; $call = "call paws relayed"; $line = "line paws say to=person x"; $row = "presented paws row"
  Judge "relay-in-order" (Judge-Relay (LinesOf @(@(0, $turn), @(900, $call), @(1300, $line), @(1800, $row)))).ok
  $j = Judge-Relay (LinesOf @(@(0, $turn), @(100, $line), @(900, $call), @(1500, $row))) # Codex's example: passed before
  Judge "relay-line-before-call ($($j.why))" (-not $j.ok)
  $j = Judge-Relay (LinesOf @(@(0, $turn), @(900, "call paws first"), @(1300, $line), @(1800, $row)))
  Judge "relay-wrong-role ($($j.why))" (-not $j.ok -and $j.why -match "relayed")
  $j = Judge-Relay (LinesOf @(@(0, $turn), @(900, $call), @(1300, "line paws say to=peak x"), @(1800, $row)))
  Judge "relay-wrong-addressee ($($j.why))" (-not $j.ok -and $j.why -match "not to the person")
  Judge "relay-line-to-both" (-not (Judge-Relay (LinesOf @(@(0, $turn), @(900, $call), @(1300, "line paws say to=person+peak x"), @(1800, $row)))).ok)
  Judge "exit-all-seen" ((End-Code 0 0 0) -eq 0)
  Judge "exit-incomplete" ((End-Code 0 0 1) -eq 2)
  Judge "exit-fail-and-incomplete" ((End-Code 0 1 1) -eq 1)
  Judge "exit-void-stays" ((End-Code 2 1 1) -eq 2)
  Judge "relay-two-lines" (-not (Judge-Relay (LinesOf @(@(0, $turn), @(900, $call), @(1300, $line), @(1800, $row), @(2500, $line)))).ok)
  Judge "relay-same-ms-log-order" (-not (Judge-Relay (LinesOf @(@(0, $turn), @(900, $line), @(900, $call), @(1500, $row)))).ok)
  Case "clean" "" ($script:T6Cases -join ",") @("PASS t6place: .*after a visit: above", "PASS t6talk: both pets answer: peak then paws", "PASS t6talk: the relay: turn, call, line", "PASS t6talk: no bubble beside the box", "PASS t6mention: Peak walks out", "PASS t6mention: Peak comes back on foot", "PASS t6mention: Peak moves by itself", "PASS t6restart: the saved state is Peak alone", "PASS t6off: no developer channel", "PASS t6place: .*with the group chat off") $true 0
  Case "nofollow" "nofollow" "t6place" @("FAIL t6place: the bubble stands beside Peak, after Peak moved")
  Case "lostanchor" "lostanchor" "t6place" @("PASS t6place: .*at the input: above", "FAIL t6place: .*at the input after a visit")
  Case "nomove" "nomove" "t6place" @("VOID .*Peak's window did not move")
  Case "pawswindow" "pawswindow" "t6talk" @("FAIL t6talk: no window for Paws")
  Case "onevoice" "onevoice" "t6talk" @("FAIL t6talk: both pets answer: paws asked: found 0 times")
  Case "together" "together" "t6talk" @("FAIL t6talk: both pets answer: paws asked comes before peak line")
  Case "twice" "twice" "t6talk" @("FAIL t6talk: both pets answer: paws line: found 2 times")
  Case "flash" "flash" "t6talk" @("PASS t6talk: both pets answer", "FAIL t6talk: no bubble beside the box from the first message")
  Case "saidfirst" "saidfirst" "t6talk" @("FAIL t6talk: the relay: line comes before call")
  Case "hurry" "hurry" "t6talk" @("FAIL t6talk: the relay: turn, call, line, presented in this order; asked 50 ms")
  Case "nobeat" "nobeat" "t6talk" @("FAIL t6talk: both pets answer: .*presented 20 and 20 ms", "FAIL t6talk: the relay")
  Case "pawsbubble" "pawsbubble" "t6talk" @("FAIL t6talk: the bubble was never given to Paws")
  Case "noend" "noend" "t6talk" @("FAIL t6talk: closing the box ends the visit")
  Case "mentioncalls" "mentioncalls" "t6mention" @("FAIL t6mention: @paws in solo calls nobody")
  Case "nowalk" "nowalk" "t6mention" @("FAIL t6mention: Peak walks out .*first read at 1920, the walk starts at 900", "FAIL t6mention: Peak comes back on foot")
  Case "jump" "jump" "t6mention" @("FAIL t6mention: Peak walks out .*jump", "FAIL t6mention: Peak comes back on foot .*jump")
  Case "vanish" "vanish" "t6mention" @("FAIL t6mention: Peak walks out .*last read at")
  Case "slowreads" "slowreads" "t6mention" @("UNSEEN not observed: t6mention: Peak walks out", "UNSEEN not observed: t6mention: Peak comes back on foot", "PASS t6mention: Peak answers") $false 2
  Case "slowbubble" "slowbubble" "t6talk" @("UNSEEN not observed: t6talk: no bubble beside the box", "PASS t6talk: the relay", "PASS t6talk: both pets answer") $false 2
  Case "stuck" "stuck" "t6mention" @("INFO t6mention: Peak did not move by itself") $true 0 # an optional note: the run still passes
  Case "keepsvisit" "keepsvisit" "t6restart" @("FAIL t6restart: @paws in solo calls nobody", "FAIL t6restart: the saved state is Peak alone")
  Case "restart-mention" "mentioncalls" "t6restart" @("FAIL t6restart: @paws in solo calls nobody")
  Case "offbox" "offbox" "t6off" @("FAIL t6off: a double click opens no box")
} finally {
  foreach ($v in $saved.Keys) { [Environment]::SetEnvironmentVariable($v, $saved[$v]) }
  Remove-Item $Data -Recurse -Force -ErrorAction SilentlyContinue
}
if ($bad) { Write-Host "$bad failed"; exit 1 } else { Write-Host "all passed"; exit 0 }
