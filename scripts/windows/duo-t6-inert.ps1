# Inert test of the T6 cases (duo-t6-cases.ps1): no window, no program, no input, no app data, no lock. The harness's own primitives are replaced by a small model
# of the program on a clock of its own, so every case runs in full in seconds; each fault of the model must be found by the check that is there for it.
# It proves the control flow and the judgements, not the real program. Exit 0 all pass, 1 a failure.
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$PEAK = "Streakboom"; $BUBBLE = "Streakboom bubble"; $BOX = "Streakboom chat"
. (Join-Path $here "duo-t6-cases.ps1")
$Data = Join-Path ([System.IO.Path]::GetTempPath()) ("t6-inert-" + [guid]::NewGuid().ToString("N")); New-Item -ItemType Directory $Data | Out-Null
$bad = 0; $script:now = [long]1000000000000

# the clock: a sleep moves it, and what the model planned until then happens in order
function NowMs { $script:now }
function Start-Sleep { param([int]$Milliseconds = 0, [int]$Seconds = 0)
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
function Cmd([string]$c) { $t = $script:now; Start-Sleep -Milliseconds 200; Handle $c; $t }
function DoubleClickPeak($h) { $M.bubble = $true; if ($M.fault -eq "offbox") { $M.box = $true }; "" }
$script:T6IO = @{
  Rect = { param($h) if ([int64]$h -eq 2) { $x = $(if ($M.fault -eq "nofollow" -or ($M.fault -eq "lostanchor" -and $M.visits)) { 1400 } else { $M.x }); , @(($x - 60), 700, ($x + 200), 808) } else { , @($M.x, 800, ($M.x + 140), 940) } }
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
function Join { $M.paws = $true; Log "paws joined the chat"; Later 300 { $M.box = $true; $M.bubble = $false; Log "box hold false (report 1)" } }
function Walk([int]$from, [int]$to, [scriptblock]$end) {
  $M.x = $from; $n = 40; if ($M.fault -eq "nowalk") { $n = 1 }
  for ($i = 1; $i -le $n; $i++) { Later (100 * $i) { param($x) $M.x = $x } ([int]($from + ($to - $from) * $i / $n)) }
  Later (100 * $n + 100) $end
}
function Handle([string]$c) {
  if ($c -eq "press:double click") { Log "press double click: x -> SoloInput { show_peak: false }"; $M.bubble = -not $M.bubble }
  elseif ($c -like "say:peak:*") { $M.bubble = $true; Later 4000 { $M.bubble = $false } }
  elseif ($c -eq "pawsinvite") { Join }
  elseif ($c -eq "boxclose") { $M.visits++; $M.box = $false; $M.paws = $false; if ($M.fault -ne "noend") { Log "visit ended with the chat: paws is no longer a member" } }
  elseif ($c -eq "dump") { Set-Content (Join-Path $Data "duo-dump.txt") "main visible=true`n$(if ($M.fault -eq 'pawswindow') { 'paws visible=true' } else { 'paws none' })`nball none`nscale 1" }
  elseif ($c -eq "cmd:peak:in") { $M.home = $M.x; Walk $M.x 1920 { $M.peak = $false } }
  elseif ($c -eq "type:hello everyone") { Say "peak" 500 "person+paws"; if ($M.fault -ne "onevoice") { Say "paws" 3000 } }
  elseif ($c -like "type:ask Paws*") { Later 50 { Log "line peak turn to=paws " }; Later $(if ($M.fault -eq "hurry") { 100 } else { 900 }) { Log "call paws relayed" }; Say "paws" 1300; if ($M.fault -eq "pawsbubble") { Log "bubble paws anchor=box" } }
  elseif ($c -eq "type:@peak hello") { $M.peak = $true; Walk 1920 $M.home { Log "call peak first"; Say "peak" 400; Later 9000 { if ($M.fault -ne "stuck") { $M.x += 20 } } } }
  elseif ($c -eq "type:@paws hello") { if ($M.listens) { if ($M.fault -eq "mentioncalls") { Join }; Log "call peak solo"; Say "peak" 100 } }
}
function Case([string]$name, [string]$fault, [string]$cases, [string[]]$must, [bool]$clean = $false) {
  $script:M = @{ log = New-Object System.Collections.ArrayList; notes = New-Object System.Collections.ArrayList; later = New-Object System.Collections.ArrayList
    x = 900; peak = $true; bubble = $false; box = $false; paws = $false; duo = $true; listens = $true; visits = 0; cmd = ""; fault = $fault; home = 900 }
  $env:STREAKBOOM_DUO = "1"
  try { Invoke-T6Cases ($cases -split ",") } catch { Note $(if ($_.Exception.Message -like "VOID: *") { "VOID" } else { "ERROR" }) $_.Exception.Message }
  $all = $M.notes -join "`n"; $missing = @($must | Where-Object { $all -notmatch $_ })
  $ok = -not $missing.Count -and $all -notmatch "(?m)^ERROR " -and (-not $clean -or $all -notmatch "(?m)^(FAIL|VOID) ")
  if ($ok) { Write-Host "PASS $name" } else { $script:bad++; Write-Host "FAIL $name; missing: $($missing -join ' | ')`n$all" }
}
function Judge([string]$name, [bool]$ok) { if ($ok) { Write-Host "PASS $name" } else { $script:bad++; Write-Host "FAIL $name" } }
$saved = @{}; foreach ($v in "STREAKBOOM_DUO", "STREAKBOOM_DUO_FAKE", "STREAKBOOM_PAWS_CHAT", "STREAKBOOM_TEST_NO_BRAIN") { $saved[$v] = [Environment]::GetEnvironmentVariable($v) }
try {
  Judge "place-above" ((Judge-Place @(900, 800, 1040, 940) @(840, 700, 1100, 808) 1).side -eq "above")
  Judge "place-right-at-150" ((Judge-Place @(0, 0, 210, 210) @(198, 40, 600, 200) 1.5).side -eq "right")
  Judge "place-far-above" (-not (Judge-Place @(900, 800, 1040, 940) @(840, 600, 1100, 708) 1).side)
  Judge "place-shifted" (-not (Judge-Place @(900, 800, 1040, 940) @(1400, 700, 1660, 808) 1).side)
  Judge "walk-steps" ((Judge-Walk @(1, 2, 3, 4, 5, 6)).steps -eq 6)
  Case "clean" "" ($script:T6Cases -join ",") @("PASS t6place: .*after a visit: above", "PASS t6talk: the relay: asked", "PASS t6mention: @peak brings Peak back on foot", "PASS t6mention: Peak moves by itself", "PASS t6restart: the saved state is Peak alone", "PASS t6off: no developer channel", "PASS t6place: .*with the group chat off") $true
  Case "nofollow" "nofollow" "t6place" @("FAIL t6place: the bubble stands beside Peak, after Peak moved")
  Case "lostanchor" "lostanchor" "t6place" @("PASS t6place: .*at the input: above", "FAIL t6place: .*at the input after a visit")
  Case "nomove" "nomove" "t6place" @("VOID .*Peak's window did not move")
  Case "pawswindow" "pawswindow" "t6talk" @("FAIL t6talk: no window for Paws")
  Case "onevoice" "onevoice" "t6talk" @("FAIL t6talk: paws does not answer")
  Case "hurry" "hurry" "t6talk" @("FAIL t6talk: the relay: asked")
  Case "nobeat" "nobeat" "t6talk" @("FAIL t6talk: peak answers; presented 20 ms", "FAIL t6talk: the relay")
  Case "pawsbubble" "pawsbubble" "t6talk" @("FAIL t6talk: the bubble was never given to Paws")
  Case "noend" "noend" "t6talk" @("FAIL t6talk: closing the box ends the visit")
  Case "mentioncalls" "mentioncalls" "t6mention" @("FAIL t6mention: @paws in solo calls nobody")
  Case "nowalk" "nowalk" "t6mention" @("FAIL t6mention: Peak walks out", "FAIL t6mention: @peak brings Peak back on foot")
  Case "stuck" "stuck" "t6mention" @("INFO t6mention: Peak did not move by itself")
  Case "keepsvisit" "keepsvisit" "t6restart" @("FAIL t6restart: @paws in solo calls nobody", "FAIL t6restart: the saved state is Peak alone")
  Case "restart-mention" "mentioncalls" "t6restart" @("FAIL t6restart: @paws in solo calls nobody")
  Case "offbox" "offbox" "t6off" @("FAIL t6off: a double click opens no box")
} finally {
  foreach ($v in $saved.Keys) { [Environment]::SetEnvironmentVariable($v, $saved[$v]) }
  Remove-Item $Data -Recurse -Force -ErrorAction SilentlyContinue
}
if ($bad) { Write-Host "$bad failed"; exit 1 } else { Write-Host "all passed"; exit 0 }
