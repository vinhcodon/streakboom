# T3a (ADR-0167 rows 16 to 21, ADR-0184): the fade and the end of a visit, read from the running program, on a RELEASE duo build with canned replies
# (STREAKBOOM_DUO=1, STREAKBOOM_DUO_FAKE=1), Paws as a chat member (STREAKBOOM_PAWS_CHAT=1), no key. A test-only harness, separate from the product code.
# (duo-fade.ps1 is an older look test of the box, with clicks; this one is not.)
#
# It makes no click and sends no key. Everything goes through the developer command file: `type:` (a message as the box sends it), `boxleave:<hwnd>` (the box gives the
# foreground to the test's own stand-in window, and the native path of a blur runs), `pinbox`/`unpinbox`, `draft:` (a draft in the box's own field), `traysingle` (the tray click), `call`, `scene`,
# `traydouble`, `dump`. Judged from the program's own log (only well-formed lines of this run) and its window dump. Plans:
#   whole     the fade begins 20 s after the box last mattered (the keyboard given back, the last hold released), completes 4 s later, the page answers "end"
#             for that completion, the visit ends once, and the next message goes to Peak alone
#   held      a slow canned reply holds the fade: no fade while held, and the 20 s start from the release
#   interrupt during a fade the pin, a draft and a new message each call it off, the visit stays; after each release a new fade; one end in all
#   tray      a tray click on the box that lets the mouse through, during a visit, ends the visit at once (no fade completion)
#   old       with the trial flags the old paths create no Paws window and no ball (call, scene, the tray's double click, /call)
# A script error, or the pointer resting on the box (the harness cannot move it), makes the run VOID (exit 2); a FAIL exits 1.
#
# The idle precondition (T3a's first live check, 2026-12-02: the box was refused the keyboard at the entry while the person was using another program). Windows
# lets a program in the background take the foreground only when the person has given no input for longer than the foreground lock timeout (an inference from
# that check, not shown). So before each entry the harness reads, without sending anything, how long there has been no input (GetLastInputInfo) and the lock
# timeout (SPI_GETFOREGROUNDLOCKTIMEOUT), and waits until the idle time exceeds the timeout plus a margin, at most -IdleCapSec seconds. Not met: the run is
# VOID with that reason, never a FAIL. After the entry it notes whether the box became the foreground (yes or no, no titles), from the program's own log; a box
# refused the foreground although the person was idle is VOID too (the visit the plan needs does not exist), with its own reason. -IdleFile is for the dry
# run only: a file holding "<idle ms> <timeout ms>", where the idle grows with the time since the first reading, or -1 for a person who keeps giving input.
#
# The leave (after T3a's second live check, 2026-12-02: the plain `boxleave` left the hidden-and-shown box in front, so it never stopped mattering): every
# plan with a visit starts a small window of the test's own (leave-standin.ps1, window class StreakboomLeaveStandIn, shown without the foreground, no input),
# and leaves the box with `boxleave:<its handle>`: the test build gives that window the foreground and the box's own blur runs, as when a person goes to
# another program. No window of anyone else is touched (the test build refuses any other class). The program logs whether the stand-in took the foreground
# and whether the box still has the keyboard; the harness also reads which window is in front (yes or no, no titles). No answer, a refusal, or the box still
# having the keyboard makes the run VOID ("the test aid did not take the keyboard away"), never a FAIL.
param([Parameter(Mandatory = $true)][string]$Exe, [Parameter(Mandatory = $true)][string]$Out,
      [Parameter(Mandatory = $true)][ValidateSet("whole", "held", "interrupt", "tray", "old")][string]$Plan,
      [string]$Data = "$env:APPDATA\com.streakboom.duospike",
      [int]$IdleCapSec = 360, [int]$IdleMarginMs = 10000, [string]$IdleFile = "",
      [string]$StandIn = "")
. (Join-Path $PSScriptRoot "duo-guard.ps1") $Exe
$ErrorActionPreference = "Stop"
if (-not $StandIn) { $StandIn = Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) "leave-standin.ps1" } # $PSScriptRoot is empty in a default of PowerShell 5.1
New-Item -ItemType Directory -Force $Out | Out-Null
$logFile = Join-Path $Out "duo-fadeend-log.txt"
"" | Set-Content -Encoding utf8 $logFile
$script:fails = 0; $script:passes = 0; $script:err = $null
function NowMs { [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() }
function Note([string]$kind, [string]$text) { $l = "{0} {1,-4} {2}" -f (Get-Date -Format "HH:mm:ss.fff"), $kind, $text; if ($kind -eq "FAIL") { $script:fails++ } elseif ($kind -eq "PASS") { $script:passes++ }; Write-Host $l; Add-Content -Encoding utf8 $logFile $l }
function Check([bool]$ok, [string]$text) { if ($ok) { Note "PASS" $text } else { Note "FAIL" $text } }
function Near([long]$got, [long]$want, [long]$tol) { [math]::Abs($got - $want) -le $tol }

function Cmd([string]$command) {
  $f = Join-Path $Data "duo-cmd.txt"
  $sent = NowMs # before the write: the program may act on it before the file is seen gone
  Set-Content -Path $f -Value $command -Encoding ascii # no BOM: the program matches the command at the start of the line
  $end = (Get-Date).AddMilliseconds(3000); while ((Test-Path $f) -and (Get-Date) -lt $end) { Start-Sleep -Milliseconds 30 }
  if (Test-Path $f) { throw "the program did not read the command '$command' within 3 s" }
  Note "INFO" "sent $command"
  return $sent
}
function RawLines { @(Get-Content (Join-Path $Data "duo-log.txt") -Encoding utf8 -ErrorAction SilentlyContinue) }
function Lines { @(RawLines | ForEach-Object { if ($_ -match '^(\d{13}) (.*)$') { $ms = [long]$matches[1]; if ($ms -ge $runStart) { [pscustomobject]@{ ms = $ms; t = $matches[2] } } } }) }
function LinesAfter([long]$ms, [string]$pattern) { @(Lines | Where-Object { $_.ms -ge $ms -and $_.t -match $pattern }) }
function WaitLine([long]$after, [string]$pattern, [int]$ms) { $end = (Get-Date).AddMilliseconds($ms); while ((Get-Date) -lt $end) { $l = LinesAfter $after $pattern | Select-Object -First 1; if ($l) { return $l }; Start-Sleep -Milliseconds 100 }; return $null }
function LogHealth { $raw = RawLines; $bad = @($raw | Where-Object { $_ -notmatch '^\d{13} ' }).Count; $old = @($raw | Where-Object { ($_ -match '^(\d{13}) ') -and ([long]$matches[1] -lt $runStart) }).Count; [pscustomobject]@{ total = $raw.Count; malformed = $bad; stale = $old } }
# after `boxleave` the box must stop mattering; if it still does because the pointer rests on it, the harness (which cannot move the pointer) cannot judge: VOID
function PointerCheck([long]$after) {
  $free = WaitLine $after '^box matters=false' 1500
  if ($free) { return }
  $m = Lines | Where-Object { $_.t -match '^box matters=' } | Select-Object -Last 1
  if ($m -and $m.t -match 'inside=true') { throw "the pointer rests on the box (the harness cannot move it): the fade cannot be judged" }
  Check $false "the box stopped mattering after boxleave ($(if ($m) { $m.t } else { 'no matters line' }))"
}

# how long the person has given no input, and the foreground lock timeout, both in ms; read only
$script:idleFirst = $null
function IdleNow {
  if ($IdleFile) {
    $v = @((Get-Content $IdleFile -TotalCount 1).Trim() -split '\s+' | ForEach-Object { [long]$_ })
    if ($null -eq $script:idleFirst) { $script:idleFirst = NowMs }
    $idle = if ($v[0] -lt 0) { 0 } else { $v[0] + (NowMs) - $script:idleFirst }
    return [pscustomobject]@{ idle = [long]$idle; timeout = [long]$v[1] }
  }
  if (-not ("Fadeend.Idle" -as [type])) {
    Add-Type -Namespace Fadeend -Name Idle -MemberDefinition @'
[StructLayout(LayoutKind.Sequential)] public struct LII { public uint cbSize; public uint dwTime; }
[DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LII i);
[DllImport("kernel32.dll")] static extern uint GetTickCount();
[DllImport("user32.dll")] static extern bool SystemParametersInfo(uint a, uint b, ref uint c, uint d);
public static long IdleMs() { LII i = new LII(); i.cbSize = (uint)Marshal.SizeOf(i); if (!GetLastInputInfo(ref i)) return -1; return unchecked(GetTickCount() - i.dwTime); }
public static long LockMs() { uint v = 0; if (!SystemParametersInfo(0x2000, 0, ref v, 0)) return -1; return v; }
'@
  }
  $idle = [Fadeend.Idle]::IdleMs(); $lock = [Fadeend.Idle]::LockMs()
  if ($idle -lt 0 -or $lock -lt 0) { throw "the idle time or the foreground lock timeout could not be read: the entry cannot be judged" }
  return [pscustomobject]@{ idle = [long]$idle; timeout = [long]$lock }
}
# waits until the person has been idle longer than the lock timeout plus the margin; VOID (a thrown error) if not within the cap
function WaitIdle {
  $start = Get-Date; $first = IdleNow
  $need = $first.timeout + $IdleMarginMs
  Note "INFO" ("idle precondition: {0} ms without input, the foreground lock timeout {1} ms, needed {2} ms (at most {3} s of waiting)" -f $first.idle, $first.timeout, $need, $IdleCapSec)
  $s = $first
  while ($s.idle -lt $need) {
    if (((Get-Date) - $start).TotalSeconds -ge $IdleCapSec) { throw ("the person was not idle long enough within {0} s ({1} ms without input, {2} needed): Windows would refuse the box the foreground; not a result" -f $IdleCapSec, $s.idle, $need) }
    Start-Sleep -Milliseconds 500
    $s = IdleNow
  }
  Note "INFO" ("idle precondition met: {0} ms without input after {1:N0} s of waiting" -f $s.idle, ((Get-Date) - $start).TotalSeconds)
}

# the test's own stand-in window for "another program"; its handle, and which window is in front (read only)
$script:standinProc = $null; $script:standinHwnd = $null
function StartStandIn {
  $hf = Join-Path $Out "standin-hwnd.txt"; Remove-Item $hf -ErrorAction SilentlyContinue
  $script:standinProc = Start-Process powershell -WindowStyle Hidden -PassThru -RedirectStandardError (Join-Path $Out "standin-err.txt") -ArgumentList @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "`"$StandIn`"", "-HwndFile", "`"$hf`"")
  $end = (Get-Date).AddSeconds(20); while (-not (Test-Path $hf) -and (Get-Date) -lt $end) { Start-Sleep -Milliseconds 200 }
  $v = if (Test-Path $hf) { (Get-Content $hf -TotalCount 1).Trim() } else { "" }
  if ($v -notmatch '^\d+$') { throw "the stand-in window did not start: the leave cannot be made; not a result" }
  $script:standinHwnd = $v
  Note "INFO" "the stand-in window is up (pid $($script:standinProc.Id))"
}
function FrontIsStandIn {
  try {
    if (-not ("Fadeend.Front" -as [type])) { Add-Type -Namespace Fadeend -Name Front -MemberDefinition '[DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();' }
    if ([int64][Fadeend.Front]::GetForegroundWindow() -eq [int64]$script:standinHwnd) { "yes" } else { "no" }
  } catch { "unknown" }
}

# Paws invited and in the group, its canned greeting delivered, the box given the keyboard back; returns when the box last mattered
function Visit {
  WaitIdle
  $t = Cmd "type:@paws"
  $c = WaitLine $t '^entry g=\d+: committed' 10000
  $fg = @(LinesAfter $t '^entry g=\d+: (the box shown and focused at the commit|not focused)')
  $after = IdleNow
  if ($fg.Count -gt 0) { Note "INFO" ("entry: the box became the foreground: {0} ({1} ms without input just after)" -f $(if (@($fg | Where-Object { $_.t -match 'focused at the commit' }).Count -gt 0) { "yes" } else { "no" }), $after.idle) }
  else { Note "INFO" ("entry: no focus line in the program's log ({0} ms without input just after)" -f $after.idle) }
  if (-not $c -and @($fg | Where-Object { $_.t -match 'not focused' }).Count -gt 0) {
    $why = if ($after.idle -lt (NowMs) - $t) { "input came during the entry" } else { "although the person was idle" }
    throw "the box was refused the foreground at the entry, $($why): no visit, the plan cannot go on; not a result"
  }
  Check ($null -ne $c) "Paws joined through the entry ($(if ($c) { $c.t } else { 'no commit in 10 s' }))"
  if (-not $c) { throw "no visit: the plan cannot go on" }
  $rel = WaitLine $c.ms '^box hold false' 20000 # the greeting's line and its read beat held the fade; then released
  Start-Sleep -Milliseconds 300
  $leave = Cmd "boxleave:$($script:standinHwnd)"
  $ans = WaitLine $leave '^boxleave: ' 4000
  Note "INFO" ("after the leave, the stand-in is the window in front (read by the harness): {0}" -f (FrontIsStandIn))
  if (-not $ans) { throw "the test aid gave no answer: the leave cannot be judged; not a result" }
  Note "INFO" "the test aid: $($ans.t)"
  if ($ans.t -match '^boxleave: (refused|no box)') { throw "the test aid refused the leave: not a result" }
  if ($ans.t -match 'the box has the keyboard now: yes') { throw "the test aid did not take the keyboard away: not a result" }
  Start-Sleep -Milliseconds 400
  PointerCheck $leave
  $base = if ($rel -and $rel.ms -gt $leave) { $rel.ms } else { $leave }
  Note "INFO" ("visit open; the box last mattered at +{0} ms" -f ($base - $runStart))
  return $base
}
# one whole fade from `base`: begins about 20 s later, asks 4 s after that, the page answers end, the box fades away and the visit ends, each once
function FadeEnds([long]$base, [string]$what) {
  $b = WaitLine $base '^box fade begins' 30000
  Check ($null -ne $b -and (Near ($b.ms - $base) 20000 1500)) "$what the fade begins 20 s after the box last mattered (+$(if ($b) { $b.ms - $base } else { 'none' }) ms)"
  if (-not $b) { return }
  $a = WaitLine $b.ms '^box fade complete: asking the page \(completion (\d+)\)' 8000
  Check ($null -ne $a -and (Near ($a.ms - $b.ms) 4000 700)) "$what it completes 4 s later and the page is asked (+$(if ($a) { $a.ms - $b.ms } else { 'none' }) ms)"
  if (-not $a) { return }
  $n = [regex]::Match($a.t, 'completion (\d+)').Groups[1].Value
  $ans = WaitLine $a.ms "^box fade completion ${n}: end" 3000
  Check ($null -ne $ans) "$what the page answers end for completion $n ($(if ($ans) { $ans.t } else { 'no answer' }))"
  $gone = WaitLine $a.ms "^box faded away \(completion ${n}\)" 3000
  $ended = WaitLine $a.ms '^visit ended with the chat: paws is no longer a member' 3000
  Check ($null -ne $gone -and $null -ne $ended) "$what the box faded away and the visit ended"
}

if (Get-Process streakboom* -ErrorAction SilentlyContinue) { throw "a streakboom program is running: not touching it (this script stops only what it starts)" }
if (-not (Test-Path (Join-Path $Data "pet.json"))) { throw "no test data in $Data" }
Remove-Item (Join-Path $Data "duo-log.txt"), (Join-Path $Data "duo.json"), (Join-Path $Data "duo-cmd.txt"), (Join-Path $Data "duo-dump.txt") -ErrorAction SilentlyContinue
$env:STREAKBOOM_DUO = "1"; $env:STREAKBOOM_DUO_FAKE = "1"; $env:STREAKBOOM_PAWS_CHAT = "1"
Note "INFO" ("plan {0}; exe {1}; sha256 {2}" -f $Plan, $Exe, (Get-FileHash $Exe -Algorithm SHA256).Hash)
$runStart = NowMs
$p = Start-Process $Exe -PassThru
Note "INFO" "started pid $($p.Id)"
try {
  if ($Plan -ne "old") { StartStandIn }
  Start-Sleep 9
  switch ($Plan) {
    "whole" {
      $base = Visit
      FadeEnds $base "whole:"
      Check (@(LinesAfter $runStart '^box faded away').Count -eq 1) "whole: the visit ended once (one fade completion ended anything)"
      $t = Cmd "type:hello again"
      $peak = WaitLine $t '^call peak' 10000
      Start-Sleep 2
      Check ($null -ne $peak -and @(LinesAfter $t '^call paws').Count -eq 0) "whole: the next message goes to Peak alone, Paws is not called"
    }
    "held" {
      $base = Visit
      Start-Sleep 2
      $t = Cmd "type:[fake:slow] tell me a story"
      $h = WaitLine $t '^box hold true' 3000
      Check ($null -ne $h) "held: the slow reply holds the fade ($(if ($h) { '+' + ($h.ms - $t) + ' ms' } else { 'no hold' }))"
      $r = WaitLine $t '^box hold false' 30000
      Check ($null -ne $r -and ($r.ms - $t) -ge 6000) "held: the hold is released only after the slow reply and its reading (+$(if ($r) { $r.ms - $t } else { 'none' }) ms)"
      Check (@(LinesAfter $t '^box fade begins' | Where-Object { $r -and $_.ms -lt $r.ms }).Count -eq 0) "held: no fade begins while held"
      if ($r) { FadeEnds $r.ms "held:" }
    }
    "interrupt" {
      $base = Visit
      $cases = @(@("pinbox", "unpinbox", "the pin"), @("draft:a draft", "draft:", "a draft"), @("type:one more thing", "", "a new message"))
      foreach ($c in $cases) {
        $b = WaitLine $base '^box fade begins' 30000
        if (-not $b) { Check $false "interrupt ($($c[2])): no fade began to interrupt"; break }
        Start-Sleep -Milliseconds 1200
        $t = Cmd $c[0]
        $off = WaitLine $t '^box fade called off' 2000
        Start-Sleep 5
        Check ($null -ne $off -and @(LinesAfter $t '^box fade complete').Count -eq 0 -and @(LinesAfter $t '^visit ended').Count -eq 0) "interrupt: $($c[2]) calls the fade off and the visit stays"
        if ($c[1]) { $base = Cmd $c[1] } else { $rel = WaitLine $t '^box hold false' 20000; $base = if ($rel) { $rel.ms } else { NowMs } }
      }
      FadeEnds $base "interrupt, afterwards:"
      Check (@(LinesAfter $runStart '^box faded away').Count -eq 1) "interrupt: one end in all"
    }
    "tray" {
      $base = Visit
      Start-Sleep 2
      $t = Cmd "traysingle"
      $ended = WaitLine $t '^visit ended with the chat: paws is no longer a member' 3000
      Check ($null -ne $ended -and ($ended.ms - $t) -le 2000) "tray: a tray click on the box that lets the mouse through ends the visit at once (+$(if ($ended) { $ended.ms - $t } else { 'none' }) ms)"
      Check (@(LinesAfter $t '^box fade complete').Count -eq 0) "tray: not through a fade"
      Start-Sleep 2
      $u = Cmd "type:hello again"
      $peak = WaitLine $u '^call peak' 10000
      Start-Sleep 2
      Check ($null -ne $peak -and @(LinesAfter $u '^call paws').Count -eq 0) "tray: the next message goes to Peak alone"
    }
    "old" {
      foreach ($c in @("call", "scene", "traydouble", "type:/call")) { [void](Cmd $c); Start-Sleep 3 }
      Remove-Item (Join-Path $Data "duo-dump.txt") -ErrorAction SilentlyContinue
      [void](Cmd "dump")
      $end = (Get-Date).AddSeconds(5); while (-not (Test-Path (Join-Path $Data "duo-dump.txt")) -and (Get-Date) -lt $end) { Start-Sleep -Milliseconds 100 }
      $dump = @(Get-Content (Join-Path $Data "duo-dump.txt") -ErrorAction SilentlyContinue)
      Copy-Item (Join-Path $Data "duo-dump.txt") (Join-Path $Out "duo-dump.txt") -ErrorAction SilentlyContinue
      Check ($dump.Count -gt 0) "old: the program dumped its windows ($($dump.Count) lines)"
      Check ($dump -contains "paws none") "old: no Paws window (the walking Paws and the portrait) was created"
      Check ($dump -contains "ball none") "old: no ball window (the scenes) was created"
    }
  }
  $health = LogHealth
  Check ($health.malformed -eq 0 -and $health.stale -eq 0) "the program's log holds only this run's lines, all well formed ($($health.total) lines, $($health.malformed) malformed, $($health.stale) from before this run)"
} catch {
  $script:err = $_
  Note "VOID" ("a script error ends the run, which is void: {0} (line {1})" -f $_.Exception.Message, $_.InvocationInfo.ScriptLineNumber)
} finally {
  Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
  if ($script:standinProc) { Stop-Process -Id $script:standinProc.Id -Force -ErrorAction SilentlyContinue }
  Remove-Item Env:STREAKBOOM_DUO, Env:STREAKBOOM_DUO_FAKE, Env:STREAKBOOM_PAWS_CHAT -ErrorAction SilentlyContinue
  Copy-Item (Join-Path $Data "duo-log.txt") (Join-Path $Out "duo-log.txt") -ErrorAction SilentlyContinue
  if ($script:err) { Note "INFO" "done: VOID, a script error ($($script:passes) PASS, $($script:fails) FAIL before it)" }
  elseif ($script:fails -gt 0) { Note "INFO" "done: FAILED, $($script:passes) PASS, $($script:fails) FAIL" }
  else { Note "INFO" "done: $($script:passes) PASS, $($script:fails) FAIL" }
}
if ($script:err) { exit 2 } elseif ($script:fails -gt 0) { exit 1 } else { exit 0 }
