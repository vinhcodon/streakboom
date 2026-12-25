# The short extra live run of T6 (ADR-0165, DU-13): what the T4 runs and the release check do not look at. Dot-sourced by duo-t3b1.ps1 when one of these cases is
# asked for, so the lease, the build's identity, the idle wait, the canned replies, the data restore and the "own windows only" rules are the harness's own.
#   t6place    Peak's bubble stands beside Peak: the input, after Peak is moved, a passive line, and again after a visit (the stored anchor is gone)
#   t6talk     a visit: both pets answer, then one relay ("ask Paws ..."): the order and the pauses in the program's own log; no window and no bubble for Paws
#   t6mention  @paws in solo calls nobody; in a visit Peak walks out through its door, @peak brings it back on foot and it answers; afterwards it moves by itself
#   t6restart  the program is ended in the middle of a visit and started again: Peak alone; @paws at once after the start calls nobody; an invitation still works
#   t6off      STREAKBOOM_DUO=0: Peak alone, no developer channel, one real double click on Peak opens its bubble beside it (the last case; the program is started again)
# No key is sent. The one click is DoubleClickPeak's, on Peak's own window. Peak is moved with SetWindowPos on the program's own window. Only the program this
# harness started is ended, through the process object it holds (own-process.ps1). Not covered: a touch during Peak's walk (by hand). The inert test is duo-t6-inert.ps1 (no window, no program).
$script:T6Cases = @("t6place", "t6talk", "t6mention", "t6restart", "t6off")

# ---------------------------------------------------------------- judgements (pure)
# Peak's square inside its window: 10, 10 and 120 logical px (PET_LEFT, PET_TOP, PET_SIZE in lib.rs); the bubble stands 2 px off one side of it (layout.rs) and
# overlaps it along that side. $main, $bubble: l,t,r,b in real pixels. Returns the side, or "" with the reason.
function Judge-Place([int[]]$main, [int[]]$bubble, [double]$scale) {
  $l = $main[0] + 10 * $scale; $t = $main[1] + 10 * $scale; $s = 120 * $scale; $r = $l + $s; $b = $t + $s
  $tol = 4 + 2 * $scale
  $gaps = [ordered]@{ above = $t - $bubble[3]; below = $bubble[1] - $b; right = $bubble[0] - $r; left = $l - $bubble[2] }
  $text = ($gaps.Keys | ForEach-Object { "{0} {1:N0}" -f $_, $gaps[$_] }) -join ", "
  foreach ($side in $gaps.Keys) {
    $along = if ($side -in @("above", "below")) { $bubble[0] -lt $r -and $bubble[2] -gt $l } else { $bubble[1] -lt $b -and $bubble[3] -gt $t }
    if ($along -and [math]::Abs($gaps[$side] - 2 * $scale) -le $tol) { return @{ side = $side; why = $text } }
  }
  @{ side = ""; why = "the bubble is not beside Peak (px off each side: $text)" }
}
# The steps of one turn in the program's log ($lines from the message on, in the log's own order): each pattern exactly once, and in the order given.
# Returns their times by name, or why not.
function Read-Steps($lines, $steps) {
  $lines = @($lines); $at = @{}; $last = -1; $lastName = ""
  foreach ($s in $steps) {
    $hits = @(for ($i = 0; $i -lt $lines.Count; $i++) { if ($lines[$i].t -match $s[1]) { $i } })
    if ($hits.Count -ne 1) { return @{ why = "$($s[0]): found $($hits.Count) times, wanted once" } }
    if ($hits[0] -le $last) { return @{ why = "$($s[0]) comes before $lastName" } }
    $last = $hits[0]; $lastName = $s[0]; $at[$s[0]] = $lines[$last].ms
  }
  @{ why = ""; at = $at }
}
# The relay: Peak turns to Paws, Paws is asked after a beat (600 to 1200 ms), Paws's line is written after that, and it is presented 500 ms after it was written
# and 1400 ms (900 for the turn, 500 before the line) after the turn at the least. The upper bounds are loose: a slow machine.
function Judge-Relay($lines) {
  if (@($lines | Where-Object { $_.t -match '^(call peak|line peak say)' }).Count) { return @{ ok = $false; why = "Peak spoke too" } }
  $r = Read-Steps $lines @(@("turn", '^line peak turn to=paws'), @("call", '^call paws '), @("line", '^line paws say '), @("presented", '^presented paws row'))
  if ($r.why) { return @{ ok = $false; why = $r.why } }
  # each is there once whatever its role and addressee; now the role and the addressee themselves
  if (-not @($lines | Where-Object { $_.t -match '^call paws relayed$' }).Count) { return @{ ok = $false; why = "Paws was not asked as the relayed pet" } }
  if (-not @($lines | Where-Object { $_.t -match '^line paws say to=person( |$)' }).Count) { return @{ ok = $false; why = "the line of Paws is not to the person" } }
  $c = $r.at.call - $r.at.turn; $p = $r.at.presented - $r.at.line; $w = $r.at.presented - $r.at.turn
  @{ ok = ($c -ge 590 -and $c -le 3000 -and $p -ge 490 -and $p -le 3000 -and $w -ge 1390); why = "turn, call, line, presented in this order; asked $c ms after the turn; presented $p ms after the line and $w ms after the turn" }
}
# A message to both: one pet is asked first and its line written; after a beat (600 ms at the least) the other is asked and its line written; each line is presented
# 500 ms after it was written at the least, the first one's before the second one's.
function Judge-Talk($lines) {
  $first = @($lines | Where-Object { $_.t -match '^call (peak|paws) first$' }) | Select-Object -First 1
  if (-not $first) { return @{ ok = $false; why = "no pet was asked first" } }
  $a = ($first.t -split " ")[1]; $b = if ($a -eq "peak") { "paws" } else { "peak" }
  $one = Read-Steps $lines @(@("$a asked", "^call $a "), @("$a line", "^line $a say "), @("$b asked", "^call $b second$"), @("$b line", "^line $b say "), @("$b presented", "^presented $b row"))
  $two = Read-Steps $lines @(@("$a line", "^line $a say "), @("$a presented", "^presented $a row"), @("$b presented", "^presented $b row"))
  foreach ($r in $one, $two) { if ($r.why) { return @{ ok = $false; why = $r.why } } }
  $beat = $one.at["$b asked"] - $one.at["$a line"]; $pa = $two.at["$a presented"] - $two.at["$a line"]; $pb = $one.at["$b presented"] - $one.at["$b line"]
  @{ ok = ($beat -ge 590 -and $pa -ge 490 -and $pb -ge 490); why = "$a then $b; $b asked $beat ms after the line of $a; presented $pa and $pb ms after their lines" }
}
# Peak's window over a walk of the program (peak_walk in duo.rs): a straight line at 60 logical px a second. $samples, in time order: {ms, x}, read while the
# window was visible; $from and $to: where the walk starts and ends. Every place must be one the pace allows since the reading before AND since the first one (a
# window can be drawn 250 ms late), so a jump is not hidden by small steps around it. Verdict: pass, fail, or unseen (too few or too sparse readings, or too
# short a way, to say anything).
function Judge-Walk($samples, [double]$from, [double]$to, [double]$scale) {
  $s = @($samples); $pace = 60 * $scale / 1000; $near = 40 * $scale + 4; $far = [math]::Abs($to - $from)
  $text = "$($s.Count) readings, $([int]$far) px"
  if ($far -lt 30 * $scale) { return @{ verdict = "unseen"; why = "the way is too short to tell a walk ($text)" } }
  if ($s.Count -lt 2) { return @{ verdict = "unseen"; why = "Peak's window was hardly read ($text)" } }
  $way = [math]::Sign($to - $from); $most = [double]0; $gap = [long]0; $moving = 0
  for ($i = 1; $i -lt $s.Count; $i++) {
    $dt = $s[$i].ms - $s[$i - 1].ms; $dx = $s[$i].x - $s[$i - 1].x; $gap = [math]::Max($gap, $dt); $most = [math]::Max($most, [math]::Abs($dx)); if ($dx) { $moving++ }
    if ([math]::Abs($dx) -gt $pace * ($dt + 250) + 2) { return @{ verdict = "fail"; why = "a jump of $([int]$dx) px within $dt ms ($text)" } }
    if ([math]::Abs($s[$i].x - $s[0].x) -gt $pace * ($s[$i].ms - $s[0].ms + 250) + 2) { return @{ verdict = "fail"; why = "$([int][math]::Abs($s[$i].x - $s[0].x)) px within $($s[$i].ms - $s[0].ms) ms is faster than the walk ($text)" } }
    if ($dx * $way -lt -4) { return @{ verdict = "fail"; why = "a step back of $([int]$dx) px ($text)" } }
  }
  if ($gap -gt 1000) { return @{ verdict = "unseen"; why = "$gap ms without a reading ($text)" } }
  if ([math]::Abs($s[0].x - $from) -gt $near) { return @{ verdict = "fail"; why = "first read at $([int]$s[0].x), the walk starts at $([int]$from) ($text)" } }
  if ([math]::Abs($s[-1].x - $to) -gt $near) { return @{ verdict = "fail"; why = "last read at $([int]$s[-1].x), the walk ends at $([int]$to) ($text)" } }
  if ($moving -lt 5) { return @{ verdict = "unseen"; why = "only $moving readings show a move ($text)" } }
  @{ verdict = "pass"; why = "$text, largest step $([int]$most) px, largest gap $gap ms" }
}

# ---------------------------------------------------------------- the machine (replaced in the inert test)
$script:T6IO = @{
  Rect  = { param($h) [T3]::RectOf($h) }
  Scale = { param($h) [double](([T3S]::Place($h)).Split(";")[2]) / 96 }
  Work  = { param($h) @(([T3S]::Place($h)).Split(";")[1].Split(",") | ForEach-Object { [int]$_ }) }
  MoveTo = { param($h, $x, $y)
    if (-not ("T6W" -as [type])) { Add-Type @"
using System; using System.Runtime.InteropServices;
public static class T6W {
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr c);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int t, uint f);
  // place only: no size, no order, no activation
  public static bool Move(IntPtr h, int x, int y) { var old = SetThreadDpiAwarenessContext(new IntPtr(-4)); try { return SetWindowPos(h, IntPtr.Zero, x, y, 0, 0, 0x0001 | 0x0004 | 0x0010); } finally { SetThreadDpiAwarenessContext(old); } }
}
"@ }
    [T6W]::Move($h, $x, $y) }
  Json  = { Get-Content (Join-Path $Data "duo.json") -Raw -ErrorAction Stop | ConvertFrom-Json }
  Stop  = { $why = StopProgram; if ($why) { VoidErr "t6: $why" }; Start-Sleep -Seconds 3 } # its web view ends a moment later
  Start = { $script:proc = StartProgram $Exe ""; $script:progPid = [uint32]$script:proc.Id }
}
function T6Rect([IntPtr]$h) { & $script:T6IO.Rect $h }

# Both windows read while Peak stands still, tried for 5 s: a bubble is measured and placed again a moment after its text.
function T6Place([string]$what) {
  if (-not (WaitShown $BUBBLE $true 5000)) { Note "FAIL" "t6place: no bubble ($what)"; return }
  $end = (NowMs) + 5000; $j = @{ side = ""; why = "Peak did not stand still, or a window went" }
  while ((NowMs) -lt $end) {
    $p = Win $PEAK; $b = Win $BUBBLE
    if ($p -ne [IntPtr]::Zero -and $b -ne [IntPtr]::Zero) {
      $r1 = T6Rect $p; $rb = T6Rect $b; $r2 = T6Rect $p
      if (($r1 -join ",") -eq ($r2 -join ",")) { $j = Judge-Place $r1 $rb (& $script:T6IO.Scale $p); if ($j.side) { break } }
    }
    Start-Sleep -Milliseconds 150
  }
  Check ([bool]$j.side) "t6place: the bubble stands beside Peak, ${what}: $(if ($j.side) { $j.side } else { $j.why })"
}
# Peak's input is opened and closed by the double click's own route: no key is sent, so the idle wait of the start is not lost
function T6Input([string]$name) {
  $t = Cmd "press:double click"
  Check ((Route $t "double click") -like "SoloInput*") "${name}: a double click goes to Peak's solo input"
  if (-not (WaitShown $BUBBLE $true 5000)) { VoidErr "${name}: the bubble input did not open" }
}
function T6InputClose { [void](Cmd "press:double click"); if (-not (WaitShown $BUBBLE $false 4000)) { VoidErr "t6: the bubble input did not close" } }
function T6Invite([string]$name) {
  $t = Cmd "pawsinvite"
  if (-not (WaitLine $t '^paws joined the chat$' 10000)) { VoidErr "${name}: Paws did not join" }
  if (-not (WaitShown $BOX $true 8000)) { VoidErr "${name}: the box did not show" }
  [void](WaitLine $t '^box hold false' 20000)
  T6Still # Peak may step aside for the box
}
# waits (30 s at the most) until Peak's window has stood still for 1.5 s
function T6Still {
  $still = NowMs; $last = ""; $end = (NowMs) + 30000
  while ((NowMs) -lt $end -and (NowMs) - $still -lt 1500) { $now = (T6Rect (Win $PEAK)) -join ","; if ($now -ne $last) { $last = $now; $still = NowMs }; Start-Sleep -Milliseconds 150 }
}
function T6Close([string]$name) {
  $t = Cmd "boxclose"
  Check ((WaitShown $BOX $false 4000) -and [bool](WaitLine $t '^visit ended with the chat' 4000)) "${name}: closing the box ends the visit"
  Start-Sleep -Milliseconds 800
}
function T6NobodyCalled([string]$name, [long]$after) {
  Check ((StaysAway $BOX 2000) -and @(LinesAfter $after '^paws joined the chat$').Count -eq 0) "${name}: @paws in solo calls nobody and opens no box"
}
function T6Dump {
  $f = Join-Path $Data "duo-dump.txt"; Remove-Item $f -ErrorAction SilentlyContinue; [void](Cmd "dump")
  $end = (NowMs) + 3000; $d = ""
  while ((NowMs) -lt $end -and $d -notmatch '(?m)^scale ') { Start-Sleep -Milliseconds 100; $d = "$(Get-Content $f -Raw -ErrorAction SilentlyContinue)" }
  $d
}
# samples Peak's window until $until (given the readings so far) says so: {ms, x} while it was visible. The time is read after the window, so a slow read never
# makes a step look faster than it was.
function T6Watch([scriptblock]$until, [int]$ms) {
  $read = New-Object System.Collections.ArrayList; $end = (NowMs) + $ms; $met = $false
  while ((NowMs) -lt $end) { $p = Win $PEAK; if ($p -ne [IntPtr]::Zero) { $x = (T6Rect $p)[0]; [void]$read.Add([pscustomobject]@{ ms = NowMs; x = $x }) }; if (& $until $read) { $met = $true; break }; Start-Sleep -Milliseconds 60 }
  @{ met = $met; read = @($read) }
}
function T6StoodStill($read, [int]$ms) { $n = $read.Count; if (-not $n) { return $false }; $i = $n - 1; while ($i -gt 0 -and $read[$i - 1].x -eq $read[$n - 1].x) { $i-- }; $read[$n - 1].ms - $read[$i].ms -ge $ms }
# the door nearer to $x: just past the left or the right side of the work area (peak_door in duo.rs)
function T6Door($work, [double]$width, [double]$x) { $l = $work[0] - $width; if ([math]::Abs($x - $l) -lt [math]::Abs($x - $work[2])) { $l } else { $work[2] } }
function T6Verdict([string]$text, $j) { if ($j.verdict -eq "unseen") { Unseen "${text}: $($j.why)" } else { Check ($j.verdict -eq "pass") "${text}: $($j.why)" } }
# Waits like WaitLine and reads the bubble window all the while, from T6BesideStart on: how often it was read, whether it was seen, and the longest time without a reading
function T6BesideStart { $script:T6Beside = @{ n = 0; seen = 0; last = NowMs; gap = 0 } }
function T6BesideRead { $b = $script:T6Beside; $on = [bool](Shown $BUBBLE); $now = NowMs; $b.gap = [math]::Max($b.gap, $now - $b.last); $b.last = $now; $b.n++; if ($on) { $b.seen++ } }
function T6BesideWait([scriptblock]$until, [int]$ms) { $end = (NowMs) + $ms; while ((NowMs) -lt $end) { T6BesideRead; if (& $until) { return $true }; Start-Sleep -Milliseconds 50 }; $false }
function T6BesideCmd([string]$command) { $t = NowMs; CmdNoWait $command; if (-not (T6BesideWait { -not (Test-CmdFile (Join-Path $Data "duo-cmd.txt")) } 3000)) { VoidErr "the program did not read the command '$command' within 3 s" }; $t }
function T6Restart([string]$name) {
  & $script:T6IO.Stop
  & $script:T6IO.Start
  Note "INFO" "${name}: started the program again, pid $($script:progPid)"
  if (-not (WaitShown $PEAK $true 30000)) { VoidErr "${name}: Peak is not shown within 30 s after the start" }
}

# ---------------------------------------------------------------- the cases
function Invoke-T6Cases([string[]]$list) {
  WaitIdle # hands off: the box takes the keyboard at an entry

  if ($list -contains "t6place") {
    Note "CASE" "t6place: Peak's bubble stands beside Peak, also after Peak moves and after a visit"
    T6Input "t6place"; T6Place "at the input"
    $p = Win $PEAK; $r = T6Rect $p; $work = & $script:T6IO.Work $p; $by = [int](300 * (& $script:T6IO.Scale $p))
    $x = if ($r[0] - $by -ge $work[0]) { $r[0] - $by } else { $r[0] + $by }
    [void](& $script:T6IO.MoveTo $p $x $r[1]); Start-Sleep -Milliseconds 500
    if ([math]::Abs((T6Rect $p)[0] - $r[0]) -lt $by / 2) { VoidErr "t6place: Peak's window did not move: nothing said about the bubble following it" }
    T6Place "after Peak moved $($x - $r[0]) px"
    T6InputClose
    [void](Cmd "say:peak:a passive line"); T6Place "at a passive line"
    [void](WaitShown $BUBBLE $false 15000)
    T6Invite "t6place"; T6Close "t6place"
    T6Input "t6place"; T6Place "at the input after a visit"; T6InputClose
  }

  if ($list -contains "t6talk") {
    Note "CASE" "t6talk: both pets answer, then a relay; the order and the pauses as before; no window and no bubble for Paws"
    $from = NowMs
    T6Invite "t6talk"
    $d = T6Dump
    if (-not $d) { VoidErr "t6talk: no dump of the windows" }
    Check ($d -match '(?m)^paws none' -and $d -match '(?m)^ball none') "t6talk: no window for Paws and no ball"
    T6BesideStart
    $t = T6BesideCmd "type:hello everyone"
    $both = T6BesideWait { @("peak", "paws" | Where-Object { @(LinesAfter $t "^presented $_ row").Count }).Count -eq 2 } 20000
    [void](T6BesideWait { $false } 6000) # the read beat of the last line; a second line of a pet would come here too
    $j = Judge-Talk @(LinesAfter $t '.')
    Check $j.ok "t6talk: both pets answer: $($j.why)$(if (-not $both) { ' (not both presented within 20 s)' })"
    $t = T6BesideCmd "type:ask Paws what he did today"
    [void](T6BesideWait { @(LinesAfter $t '^presented paws row').Count } 20000)
    [void](T6BesideWait { $false } 3000)
    $j = Judge-Relay @(LinesAfter $t '.')
    Check $j.ok "t6talk: the relay: $($j.why)"
    $b = $script:T6Beside; $text = "from the first message to 3 s after the relay ($($b.n) readings, at most $($b.gap) ms apart)"
    if ($b.gap -gt 1000 -and -not $b.seen) { Unseen "t6talk: no bubble beside the box: read too seldom $text" } else { Check (-not $b.seen) "t6talk: no bubble beside the box $text$(if ($b.seen) { ': seen in ' + $b.seen })" }
    Check (@(LinesAfter $from '^bubble paws anchor').Count -eq 0) "t6talk: the bubble was never given to Paws"
    T6Close "t6talk"
  }

  if ($list -contains "t6mention") {
    Note "CASE" "t6mention: @paws in solo calls nobody; @peak brings Peak back through its door"
    $t = Cmd "type:@paws hello"
    if (-not (WaitLine $t '^call peak solo$' 5000)) { VoidErr "t6mention: the message was not handled in solo" }
    T6NobodyCalled "t6mention" $t
    Check ([bool](WaitLine $t '^line peak say' 9000)) "t6mention: Peak answers it"
    [void](WaitShown $BUBBLE $false 15000)
    T6Invite "t6mention"
    $p = Win $PEAK; $r = T6Rect $p; $work = & $script:T6IO.Work $p; $scale = & $script:T6IO.Scale $p; $wide = $r[2] - $r[0]
    [void](Cmd "cmd:peak:in")
    $w = T6Watch { -not (Shown $PEAK) } 60000
    if (-not $w.met) { Check $false "t6mention: Peak goes in (still shown after 60 s)" }
    else { T6Verdict "t6mention: Peak walks out through its door" (Judge-Walk $w.read $r[0] (T6Door $work $wide $w.read[-1].x) $scale) }
    Start-Sleep -Seconds 1
    Check (Shown $BOX) "t6mention: the box stays with Peak in"
    $t = Cmd "type:@peak hello"
    # the page waits 6 s for the walk at the most, so on a long way Peak may answer while still walking: watched until it has answered and stands still
    $w = T6Watch { param($read) @(LinesAfter $t '^line peak say').Count -gt 0 -and (T6StoodStill $read 1000) } 60000
    Check (Shown $PEAK) "t6mention: @peak brings Peak back"
    Check (@(LinesAfter $t '^line peak say').Count -gt 0) "t6mention: Peak answers"
    T6Verdict "t6mention: Peak comes back on foot from its door" (Judge-Walk $w.read (T6Door $work $wide $w.read[0].x) $w.read[-1].x $scale)
    T6Close "t6mention"
    # Peak's own life after the program's walk: it moves when it likes, so nothing seen is a note, not a failure
    $x0 = (T6Rect (Win $PEAK))[0]; $w = T6Watch { (Shown $PEAK) -and [math]::Abs((T6Rect (Win $PEAK))[0] - $x0) -gt 3 } 60000
    if ($w.met) { Check $true "t6mention: Peak moves by itself afterwards" } else { Note "INFO" "t6mention: Peak did not move by itself within 60 s: not seen, look by hand" }
  }

  if ($list -contains "t6restart") {
    Note "CASE" "t6restart: the program ends in the middle of a visit; the next start is Peak alone"
    T6Invite "t6restart"
    if (-not (& $script:T6IO.Json).pets.paws.out) { VoidErr "t6restart: the saved state does not have Paws in: not a visit" }
    $t = NowMs
    T6Restart "t6restart"
    # at once: the page may not listen yet, so the message is sent again until one is handled; none of them may call Paws
    $n = 0; $call = $null; $end = (NowMs) + 15000
    while (-not $call -and (NowMs) -lt $end) { $n++; [void](Cmd "type:@paws hello"); $call = WaitLine $t '^call peak solo$' 700 }
    if (-not $call) { VoidErr "t6restart: no message was handled within 15 s after the start" }
    Note "INFO" "t6restart: the message sent $n time(s) from Peak's first sight; whether one came before the page knew the mode cannot be told from here"
    T6NobodyCalled "t6restart" $t
    Check (-not (& $script:T6IO.Json).pets.paws.out) "t6restart: the saved state is Peak alone"
    [void](WaitLine $call.ms '^line peak say' 9000); [void](WaitShown $BUBBLE $false 15000)
    T6Invite "t6restart"
    Check $true "t6restart: Paws can be invited again"
    T6Close "t6restart"
  }

  if ($list -contains "t6off") {
    Note "CASE" "t6off: STREAKBOOM_DUO=0: Peak alone, as without the group chat"
    & $script:T6IO.Stop
    $env:STREAKBOOM_DUO = "0"; $env:STREAKBOOM_TEST_NO_BRAIN = "1" # no provider in this start either (the test identifier only)
    Remove-Item Env:STREAKBOOM_DUO_FAKE, Env:STREAKBOOM_PAWS_CHAT -ErrorAction SilentlyContinue
    & $script:T6IO.Start
    if (-not (WaitShown $PEAK $true 30000)) { VoidErr "t6off: Peak is not shown within 30 s after the start" }
    Start-Sleep -Seconds 5
    CmdNoWait "pawsinvite"
    Check (-not (CmdConsumed)) "t6off: no developer channel: the command is not read"
    Remove-Item (Join-Path $Data "duo-cmd.txt") -ErrorAction SilentlyContinue
    Check (StaysAway $BOX 1000) "t6off: no box"
    $why = DoubleClickPeak (Win $PEAK)
    if ($why) { VoidErr "t6off: Peak was not double clicked: $why" }
    T6Place "with the group chat off"
    Check (StaysAway $BOX 1000) "t6off: a double click opens no box"
  }
}
