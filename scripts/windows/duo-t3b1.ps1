# T3b1 (issue 28; ADR-0166 rows 26 and 27, ADR-0167 decision 4 and rows 26, 28a, 28b, ADR-0186 decisions 6 and 7, ADR-0187, ADR-0168 E3): where a press goes
# with the group chat, read from the running program, on a RELEASE duo build with canned replies (STREAKBOOM_DUO=1, STREAKBOOM_DUO_FAKE=1), Paws as a chat
# member (STREAKBOOM_PAWS_CHAT=1), no key. A test-only harness, separate from the product code.
#
# Presses go through the developer command file (`press:double click`, `press:shortcut`, `press:tray`, routed as the real ones), except two that are real:
# a second start (the build started again, a second process that only hands over and ends) and one real box shortcut (Ctrl+Alt+P as keys) sent while the
# test's own stand-in window is in front, to see Peak's bubble take the keyboard from another program by the person's press. Keys are sent only after reading
# that the window in front is the one the step allows (the stand-in for the shortcut, Peak's bubble for typing, Esc and clearing); anyone else in front makes
# the run VOID. One real double click, in quick, on Peak's own window only. Window titles are compared and never written. Judged from the program's own log lines of this run, its windows, and the window in front.
#
# Cases, in order (a FAIL is recorded and the run goes on; a VOID stops it):
#   dblclick    solo: the bubble input opens (not the box), takes the keyboard, a word typed arrives, Esc hides it
#   shortcut    solo, Peak shown: the bubble input opens; the real shortcut from the stand-in gives it the keyboard
#   tray        solo: the tray hides Peak and the box stays hidden; the tray again shows it
#   hidden      solo, Peak hidden by the tray: the shortcut shows Peak and opens the input
#   asleep      solo, Peak held asleep (test aid): the shortcut's page acts are "wake, open"
#   second      solo, Peak hidden by the tray: a second start shows it
#   visit       an invitation enters; with the keyboard given to the stand-in, a double click, the shortcut and a second start each give the box the keyboard
#   ending      the tray ends the visit; the shortcut right after goes to the bubble and the box does not come back
#   passive     solo, the stand-in in front: Peak's passive line shows its bubble and the stand-in keeps the keyboard (E3)
#   recreate    the bubble is destroyed after it stays unused (45 s), and a double click makes and opens it again
#   typing      ADR-0187: typing into Peak's bubble field while a long canned reply is revealed above it, against the same reply already shown (-Trials pairs);
#               the send and the busy period end before any key; a trial whose render was not seen between the first and last key is not counted, with its reason
#   gap         (not in the default list; V-249) a bubble_ensure inside the destroy of the old window, by the test aid bubblegap
#   stays       (not in the default list; ADR-0200) Paws leaves, the box stays: no fade, presses and Peak's answers stay in it, a close returns to the bubble
#   reopen      (not in the default list; ADR-0203) the closed box destroyed after 45 s and built again by an invitation; a draft keeps it; a showing inside the destroy
#   boxlost     (not in the default list; T3b2 row 30a) the box destroyed and reloaded by test aids in a visit
#   body        (not in the default list; row 29) sleep and an outside hide of Peak keep the visit
#   scale       (not in the default list; row 31) by hand: the person changes the display scale while the box shows. The harness reads the box's rectangle,
#               its monitor's work area, the box's DPI and an independent reference DPI apart (#29, Codex's points 2 and 3): the reference is GetDpiForWindow on
#               a 1x1 transparent, never-activated per-monitor-aware window of the harness's own on the box's monitor (GetDpiForMonitor is not for a per-monitor-
#               aware thread). Every read is validated. The route is judged on the SETTLED observation (unchanged for 4 s): a new reference DPI is a scale
#               change, and the box must follow it; a new work area with the same DPI is the display route. No change, no settling, or an invalid read: VOID.
#   t6*         (not in the default list; ADR-0165 T6) t6place, t6talk, t6mention, t6restart, t6off: in duo-t6-cases.ps1, after every other case. No dry run with
#               the stand-in program (it does not know them): their inert test is duo-t6-inert.ps1
#   quick       (not in the default list) the held reply: refused submits come back in order, once; after the restored draft is sent only the later one comes back
# Exit: 0 every case passed, 1 a FAIL, 2 VOID or incomplete (a required thing was not observed: an UNSEEN line; a script error, the idle precondition not met, someone else in front, a test aid that did not act, a case whose
# precondition or stimulus was not there). Decided BEFORE the run (R2 of #28, Codex X1):
#   typing    every counted trial with lost, added or changed text is a FAIL (with the reply or without it). A trial counts only if its stimulus is valid: a reply
#             line must be logged after the first key and before the last (while keys were sent), PRESENTED in the bubble in time (the program's own `shown peak` line
#             after it and before the last key, not only the `line peak say` that comes before the presentation), and the bubble must still show and have the keyboard; a control
#             counts only if no line came by itself. Fewer than -MinValid (default 75% of -Trials) valid trials of either kind: the case is INCONCLUSIVE, a VOID (exit 2),
#             never a pass.
#   ending    (row 28b) the box must show before the tray (an open visit), and the shortcut must be routed after the visit ended and within -HideOutMs (300) of
#             it; a press outside that window did not test the hide-out: VOID, not a pass.
#
# -Dry: offline, for the dry run only, with the same control flow. Only these primitives differ: the program is t3b1-fakeprogram.ps1 (the same command file
# and log lines, its own Peak, bubble and box windows, read with UI Automation), the window in front is the one the stand-in program says (never taken),
# letters are set through UI Automation, Esc, clearing and the real shortcut go to the stand-in through a file, a fake idle file is used. What stays live-only:
# SendInput, SetForegroundWindow and the real window in front, the idle reading, the real program's routing, windows, keyboard rights and lines.
param([string]$Exe = "", [Parameter(Mandatory = $true)][string]$Out, [string]$ApprovedSha256 = "",
      [string]$Data = "$env:APPDATA\com.streakboom.duospike",
      [string[]]$Cases = @("dblclick,shortcut,tray,hidden,asleep,second,visit,ending,passive,recreate,typing"), # a list or one comma string (-File passes a list as one string)
      [int]$Trials = 20, [int]$KeyMs = 70, [int]$Seed = 0, [int]$RecreateWaitSec = 55, [int]$StartWaitSec = 9,
      [int]$IdleCapSec = 360, [int]$IdleMarginMs = 10000, [string]$IdleFile = "",
      [switch]$Dry, [string]$Fault = "", [string]$FakeProgram = "", [string]$StandIn = "",
      [string]$Lease = "", [string]$LockFile = "", [int]$NeedMinutes = 25, [int]$MinValid = 0, [int]$HideOutMs = 300,
      [int]$AsleepTimes = 1, # the asleep case, this many times in one program session, each with its own result line
      [int]$BoxAgeMs = 45000, # reopen: the closed box is not destroyed before it has been seen hidden this long (the program's figure; a dry run gives the stand-in's)
      [int]$StartBoundSec = 20, [switch]$StartCheck) # -StartCheck: start the program, see Peak, end: no case, no input (the harmless check of the start path)
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path # $PSScriptRoot is empty in a default of PowerShell 5.1
. (Join-Path $here "own-process.ps1") # what this run started is held, written down and ended; nothing else is
. (Join-Path $here "live-lock.ps1") # ADR-0190: a live run holds the exact lease before it starts the program, sends input or touches app data. This script never releases it (the data restore of the runner comes after); the runner does.
if (-not $LockFile) { $LockFile = $script:LiveLockDefault }
if ($Dry -and ($Data -eq "$env:APPDATA\com.streakboom.duospike")) { Write-Host "a dry run needs a scratch -Data folder, never the test data"; exit 2 }
if (-not $FakeProgram) { $FakeProgram = Join-Path $here "t3b1-fakeprogram.ps1" }
if (-not $StandIn) { $StandIn = Join-Path $here "leave-standin.ps1" }
New-Item -ItemType Directory -Force $Out | Out-Null
$startedFile = Join-Path $Out "started.txt" # id and start time of every process this run starts; the runner ends only these
$logFile = Join-Path $Out "duo-t3b1-log.txt"; "" | Set-Content -Encoding utf8 $logFile
$csv = Join-Path $Out "duo-t3b1-typing.csv"; "n,kind,sent,whole,missing,extra,first_diff,words_at_key2,words_at_end,words_total,counted,note" | Set-Content -Encoding utf8 $csv
$script:fails = 0; $script:passes = 0
function NowMs { [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() }
function Note([string]$kind, [string]$text) { $l = "{0} {1,-6} {2}" -f (Get-Date -Format "HH:mm:ss.fff"), $kind, $text; if ($kind -eq "FAIL") { $script:fails++ }; if ($kind -eq "PASS") { $script:passes++ }; Write-Host $l; Add-Content -Encoding utf8 $logFile $l }
function Check([bool]$ok, [string]$text) { if ($ok) { Note "PASS" $text } else { Note "FAIL" $text } }
function VoidErr([string]$m) { throw "VOID: $m" }
# Something the run had to see and did not see well enough to judge: neither a pass nor a failure. The run goes on, but it cannot end 0 (Codex on T6).
$script:unseen = 0
function Unseen([string]$text) { $script:unseen++; Note "UNSEEN" "not observed: $text" }
# the exit code: a VOID stays one; a FAIL is a FAIL also when something was not seen; with no FAIL, anything not seen makes the run incomplete (VOID, 2)
function End-Code([int]$sofar, [int]$failed, [int]$notSeen) { if ($sofar -ne 0) { $sofar } elseif ($failed -gt 0) { 1 } elseif ($notSeen -gt 0) { 2 } else { 0 } }

Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
public static class T3 {
    [StructLayout(LayoutKind.Sequential)] struct KEYBDINPUT { public ushort wVk; public ushort wScan; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
    [StructLayout(LayoutKind.Sequential)] struct MOUSEINPUT { public int dx; public int dy; public uint mouseData; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
    [StructLayout(LayoutKind.Explicit)] struct UNION { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
    [StructLayout(LayoutKind.Sequential)] struct INPUT { public uint type; public UNION u; }
    [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint n, INPUT[] i, int size);
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowTextW(IntPtr h, StringBuilder s, int n);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassNameW(IntPtr h, StringBuilder s, int n);
    public static string ClassOf(IntPtr h) { var s = new StringBuilder(128); GetClassNameW(h, s, 128); return s.ToString(); }
    [StructLayout(LayoutKind.Sequential)] struct RECT { public int l, t, r, b; }
    [StructLayout(LayoutKind.Sequential)] struct GUITHREADINFO { public int cbSize, flags; public IntPtr active, focus, capture, menu, move, caret; public RECT rc; }
    [DllImport("user32.dll")] static extern bool GetGUIThreadInfo(uint tid, ref GUITHREADINFO i);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
    /// the foreground thread's active, focus and capture windows (a window can be active while GetForegroundWindow answers nothing)
    public static string GuiInfo() {
        var i = new GUITHREADINFO(); i.cbSize = Marshal.SizeOf(i);
        if (!GetGUIThreadInfo(0, ref i)) return "GetGUIThreadInfo failed";
        Func<IntPtr, string> d = h => h == IntPtr.Zero ? "none" : ((long)h + " (pid " + PidOf(h) + ", " + ClassOf(h) + ")");
        return "active " + d(i.active) + "; focus " + d(i.focus) + "; capture " + d(i.capture);
    }
    /// the top-level windows of process pid: handle, shown or not, minimised or not, class, own title, size
    public static string WindowsOf(uint pid) {
        var o = new StringBuilder();
        EnumWindows((h, l) => {
            if (PidOf(h) != pid) return true;
            var t = new StringBuilder(128); GetWindowTextW(h, t, 128); RECT r; GetWindowRect(h, out r);
            o.Append("[" + (long)h + (IsWindowVisible(h) ? " shown" : " hidden") + (IsIconic(h) ? " minimised" : "") + " " + ClassOf(h) + " '" + t + "' " + (r.r - r.l) + "x" + (r.b - r.t) + "] ");
            return true;
        }, IntPtr.Zero);
        return o.ToString();
    }
    delegate bool EnumProc(IntPtr h, IntPtr l);
    [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr l);
    [DllImport("winmm.dll")] static extern uint timeBeginPeriod(uint p);
    public static uint PidOf(IntPtr h) { uint p; GetWindowThreadProcessId(h, out p); return p; }
    // the one real click of this harness (quick): the pointer and the window under it, in real pixels whatever the scale
    [StructLayout(LayoutKind.Sequential)] struct POINT { public int x, y; }
    [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr c);
    [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] static extern bool GetCursorPos(out POINT p);
    [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(POINT p);
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint f);
    [DllImport("user32.dll")] static extern int GetSystemMetrics(int i);
    static T Real<T>(Func<T> f) { var old = SetThreadDpiAwarenessContext(new IntPtr(-4)); try { return f(); } finally { SetThreadDpiAwarenessContext(old); } }
    public static int[] RectOf(IntPtr h) { return Real(() => { RECT r; GetWindowRect(h, out r); return new int[] { r.l, r.t, r.r, r.b }; }); }
    public static int[] CursorAt() { return Real(() => { POINT p; GetCursorPos(out p); return new int[] { p.x, p.y }; }); }
    public static bool MoveCursor(int x, int y) { return Real(() => SetCursorPos(x, y)); }
    public static IntPtr RootAt(int x, int y) { return Real(() => { var h = WindowFromPoint(new POINT { x = x, y = y }); return h == IntPtr.Zero ? h : GetAncestor(h, 2); }); }
    /// down and up of the person's primary button, where the pointer is (no movement); swapped buttons are followed
    public static bool LeftClick() {
        bool sw = GetSystemMetrics(23) != 0; var a = new INPUT { type = 0 }; var b = new INPUT { type = 0 };
        a.u.mi.dwFlags = sw ? 0x0008u : 0x0002u; b.u.mi.dwFlags = sw ? 0x0010u : 0x0004u;
        return Send(new List<INPUT> { a, b });
    }
    static INPUT Key(ushort vk, ushort scan, uint flags) { var i = new INPUT { type = 1 }; i.u.ki = new KEYBDINPUT { wVk = vk, wScan = scan, dwFlags = flags }; return i; }
    static bool Send(List<INPUT> l) { return SendInput((uint)l.Count, l.ToArray(), Marshal.SizeOf(typeof(INPUT))) == l.Count; }
    public static bool Unicode(char c) { return Send(new List<INPUT> { Key(0, c, 4), Key(0, c, 4 | 2) }); }
    /// virtual keys pressed together then released in reverse (Esc alone; Ctrl+A; Ctrl+Alt+P)
    public static bool Chord(ushort[] vks) { var l = new List<INPUT>(); foreach (var v in vks) l.Add(Key(v, 0, 0)); for (int i = vks.Length - 1; i >= 0; i--) l.Add(Key(vks[i], 0, 2)); return Send(l); }
    /// EVERY top-level window of process `pid` whose title is `title`, as "handle:shown" or "handle:hidden" (a second window of one name is the orphan of 2026-12-17)
    public static string AllOf(uint pid, string title) {
        var o = new List<string>();
        EnumWindows((h, l) => {
            if (PidOf(h) != pid) return true;
            var s = new StringBuilder(256); GetWindowTextW(h, s, 256);
            if (s.ToString() == title) o.Add(((long)h).ToString() + ":" + (IsWindowVisible(h) ? "shown" : "hidden"));
            return true;
        }, IntPtr.Zero);
        return string.Join(",", o);
    }
    /// the top-level window of process `pid` whose title is `title` (compared here, never written); `visible`: only a shown one
    public static IntPtr Find(uint pid, string title, bool visible) {
        IntPtr r = IntPtr.Zero;
        EnumWindows((h, l) => {
            if (PidOf(h) != pid || (visible && !IsWindowVisible(h))) return true;
            var s = new StringBuilder(256); GetWindowTextW(h, s, 256);
            if (s.ToString() == title) { r = h; return false; }
            return true;
        }, IntPtr.Zero);
        return r;
    }
    /// One typing trial: before every key the window in front must be `allowed` (read through `front`); otherwise it stops ("front"). At key `trig` `trigger`
    /// runs. `post` (the dry run) replaces SendInput.
    public static int Type(string text, int ms, Func<IntPtr> front, IntPtr allowed, int trig, Action trigger, Action<char> post, out string stop) {
        timeBeginPeriod(1); stop = "";
        for (int i = 0; i < text.Length; i++) {
            if (i == trig && trigger != null) trigger();
            if (front() != allowed) { stop = "front"; return i; }
            if (post != null) post(text[i]); else if (!Unicode(text[i])) { stop = "sendinput"; return i; }
            Thread.Sleep(ms);
        }
        return text.Length;
    }
}
'@
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes

# ---------------------------------------------------------------- the program's command file and log (as in T3a's harness)
# the program reads the command file and then deletes it: a write in the instant between is refused ("Access is denied", seen in the dry suite on 12-17 and 12-23); try again for up to 2 s
function WriteCmd([string]$f, [string]$command) {
  $end = (Get-Date).AddMilliseconds(2000)
  while ($true) { try { [System.IO.File]::WriteAllText($f, $command, [System.Text.Encoding]::ASCII); return } catch [System.UnauthorizedAccessException], [System.IO.IOException] { if ((Get-Date) -gt $end) { throw }; Start-Sleep -Milliseconds 40 } }
}
# whether the command file is still there: Test-Path under Stop throws "Access is denied" when it meets the file while the program is deleting it (C3's perf-run,
# 83c2aa8). Only that refusal and an IOException are retried, for up to 2 s; one that lasts longer stays an error that names the file.
function Test-CmdFile([string]$f) {
  $end = (Get-Date).AddMilliseconds(2000)
  while ($true) {
    try { return (Test-Path -LiteralPath $f) }
    catch [System.UnauthorizedAccessException], [System.IO.IOException] { if ((Get-Date) -gt $end) { throw "the command file $f refused access for more than 2 s: $($_.Exception.Message)" }; Start-Sleep -Milliseconds 30 }
  }
}
function Cmd([string]$command) {
  $f = Join-Path $Data "duo-cmd.txt"; $sent = NowMs
  WriteCmd $f $command
  $end = (Get-Date).AddMilliseconds(3000); while ((Test-CmdFile $f) -and (Get-Date) -lt $end) { Start-Sleep -Milliseconds 30 }
  if (Test-CmdFile $f) { VoidErr "the program did not read the command '$command' within 3 s" }
  Note "INFO" "sent $command"; return $sent
}
function CmdNoWait([string]$command) { WriteCmd (Join-Path $Data "duo-cmd.txt") $command }
function CmdConsumed { $f = Join-Path $Data "duo-cmd.txt"; $end = (Get-Date).AddMilliseconds(3000); while ((Test-CmdFile $f) -and (Get-Date) -lt $end) { Start-Sleep -Milliseconds 30 }; -not (Test-CmdFile $f) }
function Lines { @(Get-Content (Join-Path $Data "duo-log.txt") -Encoding utf8 -ErrorAction SilentlyContinue | ForEach-Object { if ($_ -match '^(\d{13}) (.*)$') { $ms = [long]$matches[1]; if ($ms -ge $runStart) { [pscustomobject]@{ ms = $ms; t = $matches[2] } } } }) }
function LinesAfter([long]$after, [string]$pattern) { @(Lines | Where-Object { $_.ms -ge $after -and $_.t -match $pattern }) }
function WaitLine([long]$after, [string]$pattern, [int]$ms) { $end = (Get-Date).AddMilliseconds($ms); while ((Get-Date) -lt $end) { $l = @(LinesAfter $after $pattern) | Select-Object -First 1; if ($l) { return $l }; Start-Sleep -Milliseconds 100 }; $null }
# the program's log as one text, read without keeping the program from appending to it; a whole line counted in it
function RawLog {
  $f = Join-Path $Data "duo-log.txt"
  try { $fs = New-Object System.IO.FileStream($f, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, ([System.IO.FileShare]"ReadWrite, Delete")) } catch [System.IO.FileNotFoundException] { return "" }
  try { (New-Object System.IO.StreamReader($fs)).ReadToEnd() } finally { $fs.Dispose() }
}
function Count-Line([string]$raw, [string]$text) { [regex]::Matches($raw, "(?m)^\d{13} " + [regex]::Escape($text) + "\r?$").Count }
$BodyHandled = "box shows: no bubble for paws"; $BodyRepair = "sync_fix peak state_out=true"
# Codex on #29: the accept line's bubble and the box. $samples, in time order: {ms, bubble, box} (the windows as read); $said: when the page logged the line. The
# window must be seen with the line and without the box, and then be gone beside the box, after the commit, while the line's own time (4000 ms at least) still runs.
# A bubble still up 500 ms after the box was first read, or at any reading from the commit on, is beside it.
function Judge-Beside($samples, [long]$said, [long]$commit) {
  $first = @($samples | Where-Object { $_.box }) | Select-Object -First 1
  if (-not $first) { return @{ verdict = "void"; why = "the box was never read on screen"; seen = "no box in $(@($samples).Count) reads" } }
  $before = @($samples | Where-Object { $_.ms -ge $said -and $_.ms -lt $first.ms -and $_.bubble -and -not $_.box })
  $seen = "bubble read before the box $($before.Count) times; box first read $($first.ms - $said) ms after the line"
  if (-not $before.Count) { return @{ verdict = "void"; why = "the bubble window was not seen before the box took over"; seen = $seen } }
  if (@($samples | Where-Object { $_.box -and $_.bubble -and $_.ms -ge $first.ms + 500 }).Count) { return @{ verdict = "fail"; why = "the bubble stayed up beside the box"; seen = $seen } }
  if (@($samples | Where-Object { $_.box -and $_.bubble -and $_.ms -ge $commit }).Count) { return @{ verdict = "fail"; why = "the bubble was beside the box at or after the commit"; seen = $seen } }
  $gone = @($samples | Where-Object { $_.box -and -not $_.bubble -and $_.ms -ge $commit -and $_.ms - $said -lt 4000 }) | Select-Object -First 1
  if (-not $gone) { return @{ verdict = "void"; why = "the box was not read without the bubble after the commit while the line's own time ran"; seen = $seen } }
  @{ verdict = "pass"; why = ""; seen = "$seen; gone $($gone.ms - $said) ms after the line" }
}

# Codex on #29 (row 29): the outcome of the line of Paws with Peak hidden from outside. $samples, in time order: {ms, visible, handledBefore (the line's marker was
# in the log before the window was read), markBefore, markAfter (the program's repair line was in the log before, after that reading)}. $lines: the program's lines
# since the hide, in the log's order. The program writes its repair line and then shows the window: seen with the line in neither reading is a reveal by something
# else; a line that appears between the two readings cannot be ordered against what the window showed. The repair line shows intent only; the window is read.
function Judge-Body($samples, $lines) {
  $lines = @($lines); $handled = 0; while ($handled -lt $lines.Count -and $lines[$handled].t -cne "box shows: no bubble for paws") { $handled++ }
  if ($handled -ge $lines.Count) { return @{ verdict = "void"; why = "the line of Paws never reached the box route (no marker)" } }
  if (@($samples | Where-Object { $_.visible -and -not $_.markBefore -and -not $_.markAfter }).Count) { return @{ verdict = "fail"; why = "Peak was visible before any repair of the program" } }
  $repair = 0; while ($repair -lt $lines.Count -and $lines[$repair].t -cne "sync_fix peak state_out=true") { $repair++ }
  if ($repair -lt $handled) { return @{ verdict = "void"; why = "the program's repair came before the line of Paws was handled" } }
  $seen = @($samples | Where-Object { $_.visible }) | Select-Object -First 1
  if ($seen -and -not $seen.markBefore) { return @{ verdict = "void"; why = "the repair line appeared while the window was read visible: the order cannot be told" } }
  if (-not @($samples | Where-Object { -not $_.visible -and $_.handledBefore -and -not $_.markAfter }).Count) { return @{ verdict = "void"; why = "Peak was not read hidden between the line's arrival and the repair: the order cannot be told" } }
  @{ verdict = "pass"; why = "" }
}
function Body-Timeline([long]$hid, $samples, $lines) {
  $events = @(); $last = $null
  foreach ($s in @($samples)) { if ($s.visible -ne $last) { $events += ,@($s.ms, $(if ($s.visible) { "read visible" } else { "read hidden" })); $last = $s.visible } }
  foreach ($l in @($lines)) { if ($l.t -ceq "box shows: no bubble for paws" -or $l.t -like "sync_fix peak *") { $events += ,@($l.ms, $l.t) } }
  $events += ,@($(if (@($samples).Count) { @($samples)[-1].ms } else { $hid }), "last read ($(@($samples).Count) reads)")
  ($events | Sort-Object { $_[0] } | ForEach-Object { "+$($_[0] - $hid) $($_[1])" }) -join "; "
}
function Route([long]$after, [string]$press) { $l = WaitLine $after ("^press " + [regex]::Escape($press) + ": .* -> (.*)$") 5000; if ($l -and $l.t -match '-> (.*)$') { $matches[1] } else { "" } }

# ---------------------------------------------------------------- windows (titles compared, never written)
function Win([string]$title, [bool]$visible = $true) { [T3]::Find($script:progPid, $title, $visible) }
function Shown([string]$title) { (Win $title) -ne [IntPtr]::Zero }
# a window that must not come is watched for a while, not read once: a single read can be made before the window it looks for
function StaysAway([string]$title, [int]$ms = 700) { $end = (Get-Date).AddMilliseconds($ms); do { if (Shown $title) { return $false }; Start-Sleep -Milliseconds 40 } while ((Get-Date) -lt $end); $true }
function WaitShown([string]$title, [bool]$want, [int]$ms) { $end = (Get-Date).AddMilliseconds($ms); while ((Get-Date) -lt $end) { if ($title -eq $BUBBLE) { BubbleSample }; if ((Shown $title) -eq $want) { if ($title -eq $BUBBLE) { BubbleSample }; return $true }; Start-Sleep -Milliseconds 100 }; (Shown $title) -eq $want }
$PEAK = "Streakboom"; $BUBBLE = "Streakboom bubble"; $BOX = "Streakboom chat"
Add-Type @"
using System; using System.Runtime.InteropServices;
public static class T3S {
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
  [StructLayout(LayoutKind.Sequential)] struct R { public int l, t, r, b; }
  [StructLayout(LayoutKind.Sequential)] struct MI { public int size; public R mon; public R work; public int flags; }
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr c);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out R r);
  [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr h, int f);
  [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr m, ref MI i);
  [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr CreateWindowEx(int ex, string cls, string name, uint style, int x, int y, int w, int h, IntPtr parent, IntPtr menu, IntPtr inst, IntPtr p);
  [DllImport("user32.dll")] static extern bool DestroyWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool SetLayeredWindowAttributes(IntPtr h, uint key, byte alpha, uint flags);
  [StructLayout(LayoutKind.Sequential)] struct MSG { public IntPtr h; public uint m; public IntPtr w; public IntPtr l; public uint t; public int x, y; }
  [DllImport("user32.dll")] static extern int GetMessage(out MSG m, IntPtr h, uint a, uint b);
  [DllImport("user32.dll")] static extern bool TranslateMessage(ref MSG m);
  [DllImport("user32.dll")] static extern IntPtr DispatchMessage(ref MSG m);
  [DllImport("user32.dll")] static extern bool PostThreadMessage(uint t, uint m, IntPtr w, IntPtr l);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  static IntPtr refWin = IntPtr.Zero; static uint refThread = 0;
  // Row 31: the reference window, made and pumped on its own thread under per-monitor-v2 awareness, so the system keeps its DPI current. Its own window only:
  // 1x1, layered and fully transparent, click-through, a tool window that is never activated.
  public static IntPtr RefStart(IntPtr box) {
    var old = SetThreadDpiAwarenessContext(new IntPtr(-4)); var i = new MI(); i.size = Marshal.SizeOf(typeof(MI)); bool ok = GetMonitorInfo(MonitorFromWindow(box, 0), ref i);
    SetThreadDpiAwarenessContext(old); if (!ok) return IntPtr.Zero;
    int x = i.work.l + 8, y = i.work.t + 8; var ready = new System.Threading.ManualResetEvent(false);
    var t = new System.Threading.Thread(() => {
      SetThreadDpiAwarenessContext(new IntPtr(-4));
      refWin = CreateWindowEx(0x08000000 | 0x80 | 0x80000 | 0x20, "STATIC", "StreakboomScaleRef", 0x80000000, x, y, 1, 1, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero); // NOACTIVATE|TOOLWINDOW|LAYERED|TRANSPARENT, POPUP
      if (refWin != IntPtr.Zero) { SetLayeredWindowAttributes(refWin, 0, 0, 2); ShowWindow(refWin, 4); } // alpha 0; SW_SHOWNOACTIVATE
      refThread = GetCurrentThreadId(); ready.Set();
      MSG m; while (GetMessage(out m, IntPtr.Zero, 0, 0) > 0) { TranslateMessage(ref m); DispatchMessage(ref m); }
      if (refWin != IntPtr.Zero) DestroyWindow(refWin); refWin = IntPtr.Zero;
    });
    t.IsBackground = true; t.Start(); ready.WaitOne(5000); return refWin;
  }
  public static void RefStop() { if (refThread != 0) PostThreadMessage(refThread, 0x12, IntPtr.Zero, IntPtr.Zero); refThread = 0; } // WM_QUIT
  // "box;work;box DPI;reference DPI;problem", in real pixels. The problem is empty when every read is valid, else the first one that was not.
  public static string Place(IntPtr h) {
    var old = SetThreadDpiAwarenessContext(new IntPtr(-4)); // real pixels, whatever the scale
    string bad = "";
    R w; bool okw = GetWindowRect(h, out w); var mon = MonitorFromWindow(h, 0); var i = new MI(); i.size = Marshal.SizeOf(typeof(MI)); bool okm = mon != IntPtr.Zero && GetMonitorInfo(mon, ref i);
    uint wd = GetDpiForWindow(h); uint rd = refWin != IntPtr.Zero && IsWindow(refWin) ? GetDpiForWindow(refWin) : 0;
    var rmon = refWin != IntPtr.Zero ? MonitorFromWindow(refWin, 0) : IntPtr.Zero;
    SetThreadDpiAwarenessContext(old);
    if (!okw || w.r <= w.l || w.b <= w.t) bad = "the box's rectangle";
    else if (!okm || i.work.r <= i.work.l || i.work.b <= i.work.t) bad = "the work area";
    else if (wd == 0) bad = "the box's DPI";
    else if (rd == 0) bad = "the reference DPI";
    else if (rmon != mon) bad = "the reference window is not on the box's monitor";
    return w.l + "," + w.t + "," + w.r + "," + w.b + ";" + i.work.l + "," + i.work.t + "," + i.work.r + "," + i.work.b + ";" + wd + ";" + rd + ";" + bad;
  }
}
"@
# Row 31 (#29, Codex's points 2 and 3): one read of the box's place as an object (rdpi: the reference DPI; problem: an invalid read, or ""). The route compares
# the settled read with the one before: "dpi" when the reference DPI changed (a scale change, whatever the work area did), "work" when only the work area
# changed, "" when neither did. -Fault scale-dpi, scale-nofollow, scale-work, scale-invalid and scale-workthendpi make the dry run's reads after the first
# look like each case ($k counts the reads; the fake program's windows cannot change scale); live they are never used.
function ScaleRead([IntPtr]$h, [int]$k) {
  $p = ([T3S]::Place($h)).Split(";")
  $r = [pscustomobject]@{ box = @($p[0].Split(",") | ForEach-Object { [int]$_ }); work = @($p[1].Split(",") | ForEach-Object { [int]$_ }); wdpi = [int]$p[2]; rdpi = [int]$p[3]; problem = $p[4] }
  if ($Dry -and $k -ge 1 -and $Fault -like "scale-*") {
    $dpi = $Fault -in @("scale-dpi", "scale-nofollow") -or ($Fault -eq "scale-workthendpi" -and $k -ge 4)
    $work = $Fault -eq "scale-work" -or $Fault -eq "scale-workthendpi"
    if ($work) { $r.work = @($r.work[0], $r.work[1], $r.work[2], ($r.work[3] - 40)) }
    if ($dpi) { $r.rdpi = $r.rdpi + 48; if ($Fault -ne "scale-nofollow") { $r.wdpi = $r.rdpi } }
    if ($Fault -eq "scale-invalid") { $r.rdpi = 0; $r.problem = "the reference DPI" }
    $r.box = @(($r.work[2] - ($r.box[2] - $r.box[0])), ($r.work[3] - ($r.box[3] - $r.box[1])), $r.work[2], $r.work[3]) # the box as the app places it: bottom right
  }
  $r
}
function ScaleText($r) { "box $($r.box -join ','); work $($r.work -join ','); box DPI $($r.wdpi); reference DPI $($r.rdpi)" + $(if ($r.problem) { "; INVALID: $($r.problem)" } else { "" }) }
function ScaleKey($r) { "$($r.box -join ',');$($r.work -join ',');$($r.wdpi);$($r.rdpi)" }
function ScaleRoute($a, $b) { if ($b.rdpi -ne $a.rdpi) { "dpi" } elseif (($b.work -join ',') -ne ($a.work -join ',')) { "work" } else { "" } }

# Evidence for the recreate case (Codex's proposal on #28, 2026-12-17): the bubble window as the harness SEES it (handle and whether it is shown), with the
# time each change was first seen. Sampling, so a change is timed to the sample, not to the instant; a change between two samples of one state is missed.
$script:bubbleSeen = $null; $script:bubbleChanges = New-Object System.Collections.Generic.List[string]
function BubbleSample {
  $h = Win $BUBBLE $false; $state = if ($h -eq [IntPtr]::Zero) { "no window" } else { "hwnd {0}, {1}" -f [int64]$h, $(if (Shown $BUBBLE) { "shown" } else { "hidden" }) }
  if ($state -ne $script:bubbleSeen) { $script:bubbleSeen = $state; $script:bubbleChanges.Add(("{0} {1}: {2}" -f (NowMs), (Get-Date -Format "HH:mm:ss.fff"), $state)) }
}
# every window titled like the bubble, at a named moment; more than one at any moment is a FAIL (never a pass by the first match)
function BubbleWindows([string]$moment) {
  $all = [T3]::AllOf($script:progPid, $BUBBLE); $n = @($all -split "," | Where-Object { $_ }).Count
  Evidence ("bubble windows {0}: {1} ({2})" -f $moment, $n, $(if ($all) { $all } else { "none" }))
  Check ($n -le 1) ("recreate: at most one bubble window {0} (found {1})" -f $moment, $n)
}
function Evidence([string]$text) { Note "INFO" "recreate-evidence: $text"; Add-Content -Encoding utf8 (Join-Path $Out "recreate-evidence.txt") ("{0} {1}" -f (NowMs), $text) }
# the window in front: live, the system's; dry, the handle the stand-in program says is in front (it never takes the foreground)
function Front { if ($Dry) { $v = (Get-Content (Join-Path $Data "dry-front.txt") -ErrorAction SilentlyContinue | Select-Object -First 1); if ($v -match '^\d+$') { [IntPtr][int64]$v } else { [IntPtr]::Zero } } else { [T3]::GetForegroundWindow() } }
$frontFn = [Func[IntPtr]] { Front }
function WaitFront([IntPtr]$h, [int]$ms) { $end = (Get-Date).AddMilliseconds($ms); while ((Get-Date) -lt $end) { if ((Front) -eq $h) { return $true }; Start-Sleep -Milliseconds 100 }; (Front) -eq $h }
function FrontIsOurs { $f = Front; if ($f -eq [IntPtr]::Zero) { return $false }; $p = [T3]::PidOf($f); ($p -eq $script:progPid) -or ($script:standinProc -and $f -eq $script:standinH) }

# What is in front, by names only (process name, window class, whether it is the program's or the stand-in): never a title or any content.
function FrontDesc {
  $f = Front; if ($f -eq [IntPtr]::Zero) { return "no window (a focus change in progress or the desktop)" }
  $p = [T3]::PidOf($f); $n = try { (Get-Process -Id $p -ErrorAction Stop).ProcessName } catch { "?" }
  "hwnd {0}, pid {1} ({2}), class {3}, {4}" -f [int64]$f, $p, $n, [T3]::ClassOf($f), $(if ($p -eq $script:progPid) { "the program's" } elseif ($script:standinProc -and $f -eq $script:standinH) { "the stand-in" } else { "not ours" })
}
# The evidence of a window-in-front VOID: what the foreground thread reports three times, and every window of the program, and a copy of the program's own log
# (the runner restores the data folder after the run, so the log would be lost). Names, classes, sizes and the program's own window labels only.
function FrontEvidence([string]$what) {
  for ($i = 0; $i -lt 3; $i++) { Note "INFO" ("evidence ({0}): in front: {1}; thread: {2}" -f $what, (FrontDesc), [T3]::GuiInfo()); Start-Sleep -Milliseconds 300 }
  Note "INFO" ("evidence ({0}): the program's windows: {1}" -f $what, [T3]::WindowsOf($script:progPid))
  Note "INFO" ("evidence ({0}): the program is {1}" -f $what, $(if (-not $script:proc -or $script:proc.HasExited) { "no longer running" } else { "running" }))
  SaveProgramLog
}
# No run of this harness may contact a provider: a "brain peak" or "brain paws" line is written only for a real request. Refusals are counted and shown.
function CheckNoProvider {
  $all = @(Get-Content (Join-Path $Data "duo-log.txt") -Encoding utf8 -ErrorAction SilentlyContinue)
  if (-not $all.Count) { return }
  Check (-not @($all | Where-Object { $_ -match ' brain (peak|paws) provider=| provider request: ' }).Count) "no request to a provider in duo-log"
  Note "INFO" ("provider requests refused (test build): {0}" -f @($all | Where-Object { $_ -match ' provider blocked: brain_' }).Count)
}
function SaveProgramLog {
  try { Copy-Item (Join-Path $Data "duo-log.txt") (Join-Path $Out "program-log.txt") -Force -ErrorAction Stop } catch { }
  # the bubble's own trace (made, fit, hide, destroyed after idle) is written only by a Preview build or one with the terrain-overlay feature
  $t = Join-Path $Data "bubble-trace.log"
  if (Test-Path $t) { try { Copy-Item $t (Join-Path $Out "bubble-trace.log") -Force -ErrorAction Stop } catch { } }
  else { Set-Content -Encoding utf8 (Join-Path $Out "bubble-trace.absent.txt") "no bubble-trace.log in the data folder: the program writes it only when overlay_allowed() (a Preview build or the terrain-overlay feature)" }
}
# ---------------------------------------------------------------- keys: only after reading the window in front
function DryKey([string]$k) { [System.IO.File]::WriteAllText((Join-Path $Data "dry-key.txt"), $k, [System.Text.Encoding]::ASCII); $end = (Get-Date).AddMilliseconds(3000); while ((Test-Path (Join-Path $Data "dry-key.txt")) -and (Get-Date) -lt $end) { Start-Sleep -Milliseconds 30 } }
function SendChord([uint16[]]$vks) { [void][T3]::Chord($vks) } # the one place a real key leaves the harness (the inert tests replace it)
function KeysTo([IntPtr]$allowed, [string]$what, [string]$dryWord, [uint16[]]$vks) { # (not named $dry: PowerShell names are case-insensitive and the parameter shadowed the -Dry switch in this function and in everything it calls: the 12-10 Esc step read the dry-run front window and sent no key)
  if ($allowed -eq [IntPtr]::Zero) { Note "INFO" "keys: $what not sent (no target window)"; return $false } # a window that vanished is a target of zero: no key, never 'zero equals the zero foreground'
  if ((Front) -ne $allowed -and -not (FrontIsOurs)) { $end = (Get-Date).AddMilliseconds(1500); while ((Get-Date) -lt $end -and (Front) -ne $allowed -and -not (FrontIsOurs)) { Start-Sleep -Milliseconds 50 } } # a focus change in progress settles; a stray window does not
  if ((Front) -ne $allowed) { if (FrontIsOurs) { return $false }; FrontEvidence $what; VoidErr ("before '$what' the window in front is neither the test's nor the program's: no key sent. In front: " + (FrontDesc)) }
  if ($Dry) { DryKey $dryWord } else { SendChord $vks }
  Note "INFO" "keys: $what"; return $true
}
# FromHandle can fail for a moment while a window is being made or has just gone ("Unrecognized error", seen once in a dry run): the lookup is tried three times;
# a lookup that keeps failing is still the script error it was (a VOID), never a pass.
function UiaRoot([IntPtr]$h) { for ($i = 1; ; $i++) { try { return [System.Windows.Automation.AutomationElement]::FromHandle($h) } catch { if ($i -ge 3) { throw }; Note "INFO" "UI Automation lookup failed, trying again ($i of 3)"; Start-Sleep -Milliseconds 300 } } }
function EditOf([IntPtr]$h) { $root = UiaRoot $h; $root.FindFirst([System.Windows.Automation.TreeScope]::Descendants, (New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Edit))) }
function FieldText([IntPtr]$h) { $e = EditOf $h; if (-not $e) { VoidErr "the bubble's field could not be read" }; $vp = $null; if (-not $e.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern, [ref]$vp)) { VoidErr "the bubble's field has no value to read" }; $vp.Current.Value }
function BubbleText([IntPtr]$h) {
  if ($Dry) { $p = Join-Path $Data "dry-bubble-text.txt"; if (Test-Path $p) { return "$(Get-Content $p -Raw)" }; return "" }
  $all = (UiaRoot $h).FindAll([System.Windows.Automation.TreeScope]::Descendants, (New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Text)))
  ($all | ForEach-Object { $_.Current.Name }) -join " "
}
# the reply words showing in the bubble (the canned long reply is w01..w45), read from the text elements; the hidden copy that keeps the bubble's size is not in the tree
function ReplyWords([IntPtr]$h) {
  $root = [System.Windows.Automation.AutomationElement]::FromHandle($h)
  $all = $root.FindAll([System.Windows.Automation.TreeScope]::Descendants, (New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Text)))
  $t = ($all | ForEach-Object { $_.Current.Name }) -join " "
  [regex]::Matches($t, '\bw\d\d\b').Count
}
function FieldEnabled([IntPtr]$h) { $e = EditOf $h; [bool]($e -and $e.Current.IsEnabled) }
# the field must be editable and in front before a key is sent to it
function WaitEditable([IntPtr]$h, [int]$ms) { $end = (Get-Date).AddMilliseconds($ms); while ((Get-Date) -lt $end) { if ((FieldEnabled $h) -and (Front) -eq $h) { return $true }; Start-Sleep -Milliseconds 50 }; $false }
function WaitField([IntPtr]$h, [string]$want, [int]$ms) { $end = (Get-Date).AddMilliseconds($ms); while ((Get-Date) -lt $end) { if ((FieldText $h) -ceq $want) { return $true }; Start-Sleep -Milliseconds 50 }; (FieldText $h) -ceq $want }
function ShortLine([string]$s) { $c = ($s.Trim() -replace "\s+", " "); $c.Substring(0, [math]::Min(80, $c.Length)) }
function TypeInto([IntPtr]$h, [string]$text, [int]$trig = -1, [Action]$trigger = $null) {
  $post = $null
  if ($Dry) { $vp = (EditOf $h).GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern); $post = [Action[char]] { param($c) $vp.SetValue($vp.Current.Value + [string]$c) } }
  $stop = ""; $sent = [T3]::Type($text, $KeyMs, $frontFn, $h, $trig, $trigger, $post, [ref]$stop)
  if ($stop -eq "front" -and -not (FrontIsOurs)) { FrontEvidence "typing"; VoidErr ("typing stopped: the window in front is neither the test's nor the program's. In front: " + (FrontDesc)) }
  [pscustomobject]@{ sent = $sent; stop = $stop }
}

# ---------------------------------------------------------------- one real double click, on Peak's own window only (quick)
# Every read of the pointer and every click goes through these, so that the dry run and the inert fixtures can replace them.
$script:PeakIO = @{
  Rect   = { param($h) [T3]::RectOf($h) }
  Cursor = { [T3]::CursorAt() }
  Move   = { param($x, $y) [void][T3]::MoveCursor($x, $y) }
  RootAt = { param($x, $y) [T3]::RootAt($x, $y) }
  Click  = { [T3]::LeftClick() } # true only when SendInput took both the down and the up
  # the visible windows of the program titled like Peak (Settings has the same title)
  Named  = { @([T3]::AllOf($script:progPid, $PEAK) -split "," | Where-Object { $_ -like "*:shown" }).Count }
  Sleep  = { param($ms) Start-Sleep -Milliseconds $ms }
}
# The point is still the one asked for (the person did not move the pointer) and the window under it is Peak's.
function PeakUnderCursor([IntPtr]$h, [int]$x, [int]$y) { $c = & $script:PeakIO.Cursor; ($c[0] -eq $x) -and ($c[1] -eq $y) -and ((& $script:PeakIO.RootAt $x $y) -eq $h) }
# Returns "" or why nothing (or only one click) was sent. Peak's window lets the pointer through outside the cat, so a few points of its lower half are
# tried and each is waited for until the window takes the pointer. The check is made again before each of the two clicks; the pointer is put back.
function DoubleClickPeak([IntPtr]$h) {
  if ($h -eq [IntPtr]::Zero) { return "Peak's window was not found" }
  $io = $script:PeakIO
  $r = & $io.Rect $h; $was = & $io.Cursor
  $x = [int](($r[0] + $r[2]) / 2); $found = $false
  foreach ($f in @(0.65, 0.75, 0.55)) {
    $y = [int]($r[1] + ($r[3] - $r[1]) * $f); & $io.Move $x $y
    for ($i = 0; $i -lt 30 -and -not $found; $i++) { if (PeakUnderCursor $h $x $y) { $found = $true } else { & $io.Sleep 50 } }
    if ($found) { break }
  }
  $why = ""
  if (-not $found) { $why = "no point of Peak's window takes the pointer: nothing clicked" }
  else {
    foreach ($n in 1, 2) {
      # read before each click: the pointer search above can take a few seconds, and Settings may open meanwhile
      if ((& $io.Named) -gt 1) { $why = "the program has more than one visible window titled like Peak (Settings): $($n - 1) click(s) sent"; break } # [check:one-peak]
      if (-not (PeakUnderCursor $h $x $y)) { $why = "the point left Peak (or the pointer was moved): $($n - 1) click(s) sent"; break } # [check:peak-again]
      $sent = & $io.Click
      if (-not $sent) { $why = "SendInput did not send click ${n}: $($n - 1) click(s) sent"; break } # [check:click-sent]
      & $io.Sleep 60
    }
  }
  $c = & $io.Cursor; if ($c[0] -eq $x -and $c[1] -eq $y) { & $io.Move $was[0] $was[1] }
  if (-not $why) { Note "INFO" "double clicked Peak itself at $x,$y" }
  $why
}
# dry: the stand-in program takes no real pointer: the two clicks become its double click
if ($Dry) {
  $script:dryCursor = @(0, 0); $script:dryClicks = 0
  $script:PeakIO.Rect = { param($h) @(0, 0, 200, 200) }
  $script:PeakIO.Cursor = { $script:dryCursor }
  $script:PeakIO.Move = { param($x, $y) $script:dryCursor = @($x, $y) }
  $script:PeakIO.RootAt = { param($x, $y) if ($Fault -eq "peakcovered") { [IntPtr]1 } else { Win $PEAK } }
  $script:PeakIO.Click = { if ($Fault -eq "peaknotsent") { return $false }; $script:dryClicks++; if ($script:dryClicks % 2 -eq 0 -and $Fault -ne "peaknoroute") { DryKey "peakdblclick" }; $true }
}
# ---------------------------------------------------------------- the idle precondition and the stand-in (as in T3a's harness)
$script:idleFirst = $null
function IdleNow {
  if ($IdleFile) {
    $v = @((Get-Content $IdleFile -TotalCount 1).Trim() -split '\s+' | ForEach-Object { [long]$_ })
    if ($null -eq $script:idleFirst) { $script:idleFirst = NowMs }
    $idle = if ($v[0] -lt 0) { 0 } else { $v[0] + (NowMs) - $script:idleFirst }
    return [pscustomobject]@{ idle = [long]$idle; timeout = [long]$v[1] }
  }
  if (-not ("T3Idle.Idle" -as [type])) {
    Add-Type -Namespace T3Idle -Name Idle -MemberDefinition @'
[StructLayout(LayoutKind.Sequential)] public struct LII { public uint cbSize; public uint dwTime; }
[DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LII i);
[DllImport("kernel32.dll")] static extern uint GetTickCount();
[DllImport("user32.dll")] static extern bool SystemParametersInfo(uint a, uint b, ref uint c, uint d);
public static long IdleMs() { LII i = new LII(); i.cbSize = (uint)Marshal.SizeOf(i); if (!GetLastInputInfo(ref i)) return -1; return unchecked(GetTickCount() - i.dwTime); }
public static long LastTick() { LII i = new LII(); i.cbSize = (uint)Marshal.SizeOf(i); if (!GetLastInputInfo(ref i)) return -1; return i.dwTime; }
public static long LockMs() { uint v = 0; if (!SystemParametersInfo(0x2000, 0, ref v, 0)) return -1; return v; }
'@
  }
  $idle = [T3Idle.Idle]::IdleMs(); $lock = [T3Idle.Idle]::LockMs()
  if ($idle -lt 0 -or $lock -lt 0) { VoidErr "the idle time or the foreground lock timeout could not be read" }
  [pscustomobject]@{ idle = [long]$idle; timeout = [long]$lock }
}
# the stamp of the person's last input (a tick count): two equal readings mean no input between them. In a dry run, the fake's dry-input.txt.
function LastInput {
  if ($IdleFile) { $f = Join-Path $Data "dry-input.txt"; if (Test-Path $f) { return [long](Get-Content $f -TotalCount 1) }; return [long]0 }
  $t = [T3Idle.Idle]::LastTick()
  if ($t -lt 0) { VoidErr "the time of the last input could not be read" }
  [long]$t
}
function WaitIdle {
  $start = Get-Date; $s = IdleNow; $need = $s.timeout + $IdleMarginMs
  while ($s.idle -lt $need) {
    if (((Get-Date) - $start).TotalSeconds -ge $IdleCapSec) { VoidErr ("the person was not idle long enough within {0} s" -f $IdleCapSec) }
    Start-Sleep -Milliseconds 500; $s = IdleNow
    $waited = [int]((Get-Date) - $start).TotalSeconds
    if ($waited -ge 60 -and $waited % 60 -eq 0 -and $waited -ne $script:lastBeat) { $script:lastBeat = $waited; Note "WAIT" "still waiting for the person to be idle: $waited s, idle $($s.idle) ms of $need" } # a wait is never silent
  }
  Note "INFO" ("idle precondition met: {0} ms without input after {1:N0} s" -f $s.idle, ((Get-Date) - $start).TotalSeconds)
}
# The program is started through System.Diagnostics.Process in a runspace that is waited for at most $StartBoundSec s: a start that does not return is a VOID with
# its reason, never a silent wait (the 2026-12-10 run waited 25 minutes with no line after the lease). $hang (dry fault only) makes the runspace stall on purpose.
function StartProgram([string]$file, [string]$arguments) {
  $ps = [powershell]::Create()
  [void]$ps.AddScript({ param($f, $a, $hang, $nowin)
    if ($hang) { Start-Sleep 60 }
    # Start-Process, as the runs that worked before (a program started like this has no handle of the harness's output): the bound is the only change. The
    # first bounded version used Process.Start with UseShellExecute=false, which hands the harness's own standard handles to the program; the 2026-12-10 live run
    # started and showed Peak that way but the program never read its command file. The environment (STREAKBOOM_*) does reach a child started from the
    # runspace (checked with a probe), so it was not that.
    $sp = @{ FilePath = $f; PassThru = $true }
    if ($a) { $sp.ArgumentList = $a }
    if ($nowin) { $sp.WindowStyle = "Hidden" }
    Start-Process @sp
  }).AddArgument($file).AddArgument($arguments).AddArgument(($Dry -and $Fault -eq "hangstart")).AddArgument([bool]$Dry)
  $h = $ps.BeginInvoke()
  if (-not $h.AsyncWaitHandle.WaitOne($StartBoundSec * 1000)) { $ps.BeginStop($null, $null) | Out-Null; VoidErr "starting the program did not return within $StartBoundSec s (the start call is stuck: nothing further was done)" }
  try { $proc = @($ps.EndInvoke($h))[0] } catch { VoidErr ("starting the program failed: " + $_.Exception.Message) }
  if ($ps.HadErrors -and $ps.Streams.Error.Count -gt 0) { VoidErr ("starting the program failed: " + $ps.Streams.Error[0].Exception.Message) }
  if (-not $proc) { VoidErr "starting the program returned no process" }
  try { Add-OwnProcess $startedFile $proc "program" } catch { $m = $_.Exception.Message; VoidErr ("the started program could not be written down: $m " + (Stop-OwnProcess $proc)) }
  $proc
}
# The end of the program and of the stand-in, through the objects held since their start. A process that is over is let go, so that nothing is ended twice.
function StopProgram { $why = Stop-OwnProcess $script:proc; if (-not $why) { $script:proc = $null; $script:progPid = [uint32]0 }; $why }
function StopAll {
  foreach ($why in @(StopProgram; Stop-OwnProcess $script:standinProc)) { if ($why) { Note "FAIL" "at the end: $why" } }
  if ($script:standinProc -and $script:standinProc.HasExited) { $script:standinProc = $null }
}
function StartStandIn {
  $hf = Join-Path $Out "standin-hwnd.txt"; Remove-Item $hf -ErrorAction SilentlyContinue
  $script:standinProc = Start-Process powershell -WindowStyle Hidden -PassThru -RedirectStandardError (Join-Path $Out "standin-err.txt") -ArgumentList @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "`"$StandIn`"", "-HwndFile", "`"$hf`"")
  Add-OwnProcess $startedFile $script:standinProc "stand-in"
  $end = (Get-Date).AddSeconds(20); while (-not (Test-Path $hf) -and (Get-Date) -lt $end) { Start-Sleep -Milliseconds 200 }
  $v = if (Test-Path $hf) { (Get-Content $hf -TotalCount 1).Trim() } else { "" }
  if ($v -notmatch '^\d+$') { VoidErr "the stand-in window did not start" }
  $script:standinH = [IntPtr][int64]$v
}
# the stand-in takes the foreground: live, the harness asks for it once the person is idle (Windows allows it only then); dry, the stand-in program is told
function StandInFront([string]$why) {
  if ($Dry) { DryKey "front:$([int64]$script:standinH)" }
  else { WaitIdle; [void][T3]::SetForegroundWindow($script:standinH); Start-Sleep -Milliseconds 400 }
  if (-not (WaitFront $script:standinH 2000)) { VoidErr "the stand-in did not take the foreground ($why): the step cannot be made" }
}
function BoxLeave { [void](Cmd "boxleave:$([int64]$script:standinH)"); if (-not (WaitFront $script:standinH 3000)) { VoidErr "the box did not give the keyboard to the stand-in (test aid)" } }
function SecondStart {
  $t = NowMs
  $second = if ($Dry) { Start-Process powershell -WindowStyle Hidden -PassThru -ArgumentList @("-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-File", "`"$FakeProgram`"", "-Data", "`"$Data`"", "-Second") } else { Start-Process $Exe -PassThru }
  Add-OwnProcess $startedFile $second "second start" # it hands over and ends by itself; one that stays is ended by the runner
  Note "INFO" "a second start"; return $t
}
function BubbleEsc { if (Shown $BUBBLE) { if (KeysTo (Win $BUBBLE) "Esc in the bubble" "esc" @(0x1B)) { [void](WaitShown $BUBBLE $false 3000) } else { Note "INFO" "the bubble does not have the keyboard: no Esc" } } }
# ---------------------------------------------------------------- the run
$Text = "passive committee balloon coffee bookkeeper address letters glass spoon sheep apple success mississippi hello" # A4's text, 109 characters
if ($Seed -eq 0) { $Seed = [int]((NowMs) % 100000) + 1 }
$rng = [System.Random]::new($Seed)
$list = @($Cases | ForEach-Object { $_ -split "," } | ForEach-Object { $_.Trim() } | Where-Object { $_ })
$runStart = NowMs; $code = 0; $script:proc = $null; $script:standinProc = $null; $script:standinH = [IntPtr]::Zero; $summary = [ordered]@{}
Note "INFO" ("T3b1 harness; cases {0}; seed {1}; approved sha256 [{3}]; {2}" -f ($list -join ","), $Seed, $(if ($Dry) { "DRY RUN (the stand-in program; no key sent)" } else { "exe sha256 " + (Get-FileHash $Exe -Algorithm SHA256).Hash }), $ApprovedSha256)
try {
  if (-not $Dry -or $Lease) { $lk = Assert-LiveLease $LockFile $Lease $(if ($Dry) { 0 } else { $NeedMinutes }); Note "INFO" ("holds the live-test lease {0} (owner {1}, ticket {2}), expires {3}" -f $lk.id, $lk.owner, $lk.ticket, $lk.expires.ToString("o")) }
  if (-not $Dry) { . (Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) "exe-identity.ps1"); try { Assert-ExeIdentity $Exe $Data -ApprovedSha256 $ApprovedSha256 } catch { VoidErr $_.Exception.Message } }
  if (-not $Dry -and (Get-Process streakboom* -ErrorAction SilentlyContinue)) { VoidErr "a streakboom program is running: not touching it" }
  if (-not (Test-Path $Data)) { VoidErr "no data folder $Data (the runner makes it)" }
  CheckNoProvider # the earlier program's log, before it is removed
  Remove-Item (Join-Path $Data "duo-log.txt"), (Join-Path $Data "duo.json"), (Join-Path $Data "duo-cmd.txt"), (Join-Path $Data "dry-front.txt"), (Join-Path $Data "dry-key.txt"), (Join-Path $Data "dry-input.txt") -ErrorAction SilentlyContinue
  # no shortcut is set by default (ADR-0205): the test data folder gets the one the real-keys case presses, read by the program at its start
  [System.IO.File]::WriteAllText((Join-Path $Data "duo-keys.json"), '{"box":"Ctrl+Alt+P"}', [System.Text.Encoding]::ASCII)
  Note "STEP" "starting the test's own stand-in window"
  StartStandIn
  Note "STEP" "stand-in window up"
  if ($list -contains "firstcards") {
    if ($list.Count -ne 1) { VoidErr "firstcards runs alone: it needs a first-install start of its own" }
    Remove-Item (Join-Path $Data "pet.json"), (Join-Path $Data "memory.json") -ErrorAction SilentlyContinue
  } else { . (Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) "returning-user.ps1"); Set-ReturningUser $Data } # no tour or consent card over a case
  $env:STREAKBOOM_DUO = "1"; $env:STREAKBOOM_DUO_FAKE = "1"; $env:STREAKBOOM_PAWS_CHAT = "1"
  Note "STEP" "starting the program (bounded to $StartBoundSec s)"
  $script:proc = if ($Dry) { StartProgram "powershell" $(if ($Fault -eq "exitstart") { "-NoProfile -Command exit 3" } else { "-NoProfile -STA -ExecutionPolicy Bypass -File `"$FakeProgram`" -Data `"$Data`" -Fault $(if ($Fault) { $Fault } else { 'none' })" }) } else { StartProgram $Exe "" }
  $script:progPid = [uint32]$script:proc.Id
  Note "INFO" "started the program, pid $($script:progPid)"
  Start-Sleep 2
  if ($script:proc.HasExited) { VoidErr "the program ended within 2 s of its start (exit code $($script:proc.ExitCode))" }
  Start-Sleep ([math]::Max(0, $StartWaitSec - 2))
  Note "STEP" "waiting for Peak's window (up to 30 s)"
  if (-not (WaitShown $PEAK $true 30000)) { VoidErr "Peak is not shown within 30 s after the start" } # a slow start is waited for, not read as a result
  Note "STEP" "Peak is shown"
  if (Shown $BOX) { VoidErr "the box shows at the start: not a solo start" }
  if ($StartCheck) {
    Check $true "start check: the program started, stayed up and showed Peak"
    # the proof that it runs as the test needs (STREAKBOOM_DUO=1): it reads one inert command (the same line the asleep case ends with) from its command file
    $t = Cmd "peakpose:release"
    Check $true "start check: the program read its command file (STREAKBOOM_DUO reached it); no key or click was sent"
    if ($Dry) { Check ([bool](WaitLine $runStart '^env DUO=1 FAKE=1 PAWS=1$' 2000)) "start check (dry): the program's own log shows the three variables" }
    $list = @()
  }

  if ($list -contains "firstcards") {
    Note "CASE" "firstcards: a first install, the invite at once; no card opens over the box, and a card comes after the box is closed"
    if (-not (WaitLine $runStart '^panel log on$' 5000)) { VoidErr "firstcards: the program writes no panel lines: nothing can be said about cards" }
    $t = Cmd "pawsinvite"
    if (-not (WaitLine $t 'paws joined the chat' 10000)) { VoidErr "firstcards: Paws did not join" }
    if (-not (WaitShown $BOX $true 8000)) { VoidErr "firstcards: the box did not show" }
    Start-Sleep -Seconds $(if ($Dry) { 6 } else { 30 }) # past the tour's 4 s, the consent's 12 s and its first retry
    $t2 = Cmd "pawsleave"
    if (-not (WaitLine $t2 'paws left the chat' 5000)) { VoidErr "firstcards: Paws did not leave" }
    Start-Sleep -Seconds 1
    $t2 = Cmd "press:tray"
    # the interval of the box session ends at the program's own line, not at the command's time; on equal times the log's order decides
    $closed = WaitLine $t2 '^box session ends$' 3000
    if (-not $closed) { VoidErr "firstcards: no 'box session ends' line after the close: the box session's interval cannot be told" }
    $since = @(LinesAfter $t '.')
    # the interval ends at that very line, by its place in the log; an end before the close means the session was not one piece
    $end = 0; while ($end -lt $since.Count -and -not ($since[$end].ms -eq $closed.ms -and $since[$end].t -eq $closed.t)) { $end++ }
    if (@($since | Select-Object -First $end | Where-Object { $_.t -eq "box session ends" }).Count -gt 0) { VoidErr "firstcards: the box session ended before the close: the case needs one uninterrupted session" }
    Check (@($since | Select-Object -First $end | Where-Object { $_.t -match '^panel open ' }).Count -eq 0) "firstcards: no card opens during the box session"
    $until = (Get-Date).AddSeconds(30); $after = $false
    while (-not $after -and (Get-Date) -lt $until) { $after = [bool](@(LinesAfter $t '.' | Select-Object -Skip ($end + 1) | Where-Object { $_.t -match '^panel open (tour|consent)$' }).Count); if (-not $after) { Start-Sleep -Milliseconds 200 } }
    Check $after "firstcards: a deferred card opens after the close"
  }

  if ($list -contains "dblclick") {
    Note "CASE" "dblclick: solo, a double click opens Peak's bubble input"
    WaitIdle # the input takes the keyboard from a developer command only when Windows allows it (a real double click is the person's own input)
    $t = Cmd "press:double click"
    Check ((Route $t "double click") -eq "SoloInput { show_peak: false }") "dblclick: routed to Peak's solo input"
    Check ([bool](WaitLine $t '^solo input \(double click\): open$' 3000)) "dblclick: the page opens the input"
    Check (WaitShown $BUBBLE $true 3000) "dblclick: the bubble shows"
    Check (StaysAway $BOX) "dblclick: the box does not show"
    $b = Win $BUBBLE
    if (WaitFront $b 3000) {
      Note "PASS" "dblclick: the bubble has the keyboard"
      $r = TypeInto $b "hello peak"; Start-Sleep -Milliseconds 300
      Check ((FieldText $b) -ceq "hello peak") "dblclick: the word typed arrives whole in the bubble's field"
      BubbleEsc; Check (-not (Shown $BUBBLE)) "dblclick: Esc hides the bubble"
    } else { Note "FAIL" "dblclick: the bubble does not have the keyboard (front: $(if (FrontIsOurs) { 'the test or the program' } else { 'another program' }))"; BubbleEsc }
  }

  if ($list -contains "shortcut") {
    Note "CASE" "shortcut: solo, Peak shown"
    $t = Cmd "press:shortcut"
    Check ((Route $t "shortcut") -eq "SoloInput { show_peak: false }") "shortcut: routed to Peak's solo input"
    Check (WaitShown $BUBBLE $true 3000) "shortcut: the bubble shows"
    Check (StaysAway $BOX) "shortcut: the box does not show"
    BubbleEsc
    if (Shown $BUBBLE) { [void](Cmd "press:double click"); Start-Sleep -Milliseconds 500 } # a double click closes an open input (as without the experiment)
    # the real shortcut, from the test's own stand-in (another program): Peak's bubble takes the keyboard by the person's press
    StandInFront "before the real shortcut"
    $t = NowMs
    if (-not (KeysTo $script:standinH "Ctrl+Alt+P from the stand-in" "hotkey" @(0x11, 0x12, 0x50))) { VoidErr "the stand-in lost the foreground before the real shortcut: no key sent" } # the key goes only while the test's own stand-in is in front
    Check ((Route $t "shortcut") -eq "SoloInput { show_peak: false }") "shortcut (real keys): routed to Peak's solo input"
    Check (WaitShown $BUBBLE $true 3000) "shortcut (real keys): the bubble shows"
    Check (WaitFront (Win $BUBBLE) 3000) "shortcut (real keys): the bubble takes the keyboard from the stand-in"
    BubbleEsc
  }

  if ($list -contains "tray") {
    Note "CASE" "tray: solo, the tray hides and shows Peak"
    $t = Cmd "press:tray"
    Check ((Route $t "tray") -eq "TogglePeak") "tray: routed to Peak"
    Check (WaitShown $PEAK $false 3000) "tray: Peak is hidden"
    Check (StaysAway $BOX) "tray: the box does not show"
    Start-Sleep 5 # the check of ADR-0158 runs every few seconds: a hide that the saved state did not follow would be undone here
    Check (-not (Shown $PEAK)) "tray: Peak stays hidden (the saved state followed)"
    $t = Cmd "press:tray"
    Check (WaitShown $PEAK $true 3000) "tray: the tray again shows Peak"
  }

  if ($list -contains "hidden") {
    Note "CASE" "hidden: solo, Peak hidden by the tray, the shortcut shows it and opens the input"
    # the input takes the keyboard from a developer command only when Windows allows it, as in dblclick: started 25 s after a real click, the bubble showed
    # but did not come to the front (T6 slot, 2026-12-26; the cause is likely, not proven)
    WaitIdle
    [void](Cmd "press:tray"); [void](WaitShown $PEAK $false 3000)
    $t = Cmd "press:shortcut"
    Check ((Route $t "shortcut") -eq "SoloInput { show_peak: true }") "hidden: routed to show Peak and open the input"
    Check (WaitShown $PEAK $true 3000) "hidden: Peak is shown"
    Check (WaitShown $BUBBLE $true 3000) "hidden: the bubble shows"
    Check (StaysAway $BOX) "hidden: the box does not show"
    BubbleEsc; if (Shown $BUBBLE) { [void](Cmd "press:double click"); Start-Sleep -Milliseconds 500 }
  }

  if ($list -contains "asleep") {
    Note "CASE" "asleep: solo, Peak held asleep (test aid), the shortcut wakes it and opens the input$(if ($AsleepTimes -gt 1) { ", $AsleepTimes times" })"
    WaitIdle # a click on Peak ends the held sleep (run 3 of 2026-12-24 could not tell whether one had)
    for ($n = 1; $n -le $AsleepTimes; $n++) {
      $of = if ($AsleepTimes -gt 1) { " ($n of $AsleepTimes)" } else { "" }
      $before = LastInput
      [void](Cmd "peakpose:sleep"); Start-Sleep 1
      $atPress = LastInput
      Note "INFO" "asleep$($of): last input $before before the sleep command, $atPress before the press"
      if ($atPress -ne $before) { VoidErr "asleep$($of): there was input between the sleep command and the press: Peak may not have been asleep" }
      $t = Cmd "press:shortcut"
      $woke = [bool](WaitLine $t '^solo input \(shortcut\): wake, open$' 3000)
      $after = LastInput # before any key of the harness: input while the shortcut was on its way may have ended the held sleep
      Note "INFO" "asleep$($of): last input $after after the outcome"
      if ($after -ne $before) { VoidErr "asleep$($of): there was input between the press and its outcome: Peak may not have been asleep" }
      Check $woke "asleep$($of): the page's acts are wake, then open"
      [void](Cmd "peakpose:release")
      BubbleEsc; if (Shown $BUBBLE) { [void](Cmd "press:double click"); Start-Sleep -Milliseconds 500 }
    }
  }

  if ($list -contains "second") {
    Note "CASE" "second: solo, Peak hidden by the tray, a second start shows it"
    [void](Cmd "press:tray"); [void](WaitShown $PEAK $false 3000)
    $t = SecondStart
    Check ((Route $t "second-start") -eq "ShowPeak") "second: routed to show Peak"
    Check (WaitShown $PEAK $true 5000) "second: Peak is shown"
    Start-Sleep 5; Check (Shown $PEAK) "second: Peak stays shown (the saved state followed)"
    Check (StaysAway $BOX) "second: the box does not show"
  }

  if ($list -contains "visit" -or $list -contains "ending") {
    Note "CASE" "visit: an invitation enters, then every press gives the box the keyboard"
    WaitIdle # the box takes the keyboard at the entry only when Windows allows it (T3a's first live check)
    [void](Cmd "peakpose:idle") # held awake: asleep or dozing, Peak says no line and a bubble beside the box could not be seen
    $t = Cmd "type:call Paws"
    $seenAt = New-Object System.Collections.ArrayList
    if ($list -contains "visit") {
      # both windows read from the line's dispatch until the visit is committed and a reading after that has seen the box without the bubble (or the line's own
      # time is over): a reading made before the commit says nothing about what stands beside the box afterwards
      $until = (Get-Date).AddSeconds(10); $said = 0; $commit = 0
      while ((Get-Date) -lt $until) {
        if (-not $said) { $l = @(LinesAfter $t '^shown peak \d+$') | Select-Object -First 1; if ($l) { $said = $l.ms } }
        if (-not $commit) { $l = @(LinesAfter $t '^entry g=\d+: committed') | Select-Object -First 1; if ($l) { $commit = $l.ms } }
        $at = NowMs; $onBox = [bool](Shown $BOX); $onBubble = [bool](Shown $BUBBLE)
        [void]$seenAt.Add([pscustomobject]@{ ms = $at; bubble = $onBubble; box = $onBox })
        if ($commit -and $at -ge $commit -and $onBox -and ((-not $onBubble) -or $at -ge $commit + 500)) { break }
        if ($said -and $at - $said -gt 4500) { break }
        Start-Sleep -Milliseconds 30
      }
    }
    $c = WaitLine $t '^entry g=\d+: committed' 10000
    $f = WaitLine $t '^entry g=\d+: (the box shown and focused at the commit|not focused)' 10000
    if (-not $c) { VoidErr "visit: Paws did not join (no commit in 10 s)" }
    if (-not $f -or $f.t -match 'not focused') { VoidErr "visit: the box was not given the keyboard at the entry" }
    if ($list -contains "visit") {
      $said = @(LinesAfter $t '^shown peak \d+$') | Select-Object -First 1
      if (-not $said) { VoidErr "visit: Peak said no line at the invitation: the check for a bubble beside the box would prove nothing" }
      $j = Judge-Beside @($seenAt) $said.ms $c.ms
      Note "INFO" "visit: $($j.seen)"
      if ($j.verdict -eq "void") { VoidErr "visit: $($j.why)" }
      Check ($j.verdict -eq "pass") "visit: no bubble beside the box after Paws enters$(if ($j.why) { ': ' + $j.why })"
    }
    [void](Cmd "peakpose:release")
    [void](WaitLine $c.ms '^box hold false' 20000); Start-Sleep -Milliseconds 500
    if ($list -contains "visit") {
      foreach ($p in @("double click", "shortcut", "second-start")) {
        BoxLeave
        $t = if ($p -eq "second-start") { SecondStart } else { Cmd "press:$p" }
        Check ((Route $t $p) -eq "FocusBox") "visit, ${p}: routed to the box"
        Check (WaitFront (Win $BOX) 3000) "visit, ${p}: the box has the keyboard again"
        Check (StaysAway $BUBBLE) "visit, ${p}: no bubble beside the box"
      }
    }
    if ($list -contains "ending") {
      Note "CASE" "ending: the tray ends the visit; the shortcut right after goes to Peak's bubble and the box does not come back"
      # the tray and the shortcut in ONE write: the program reads the lines one after the other, so the shortcut comes inside the box's 0.3 s hide-out (row 28b)
      if (-not (Shown $BOX)) { VoidErr "ending: precondition not met: the box is not showing, so there is no open visit to end (row 28b not exercised)" }
      $t = NowMs
      CmdNoWait "press:tray`npress:shortcut"
      if (-not (CmdConsumed)) { VoidErr "ending: the program did not read the commands" }
      Check ((Route $t "tray") -eq "BoxTray") "ending: the tray takes T3a's path in the visit"
      $e = WaitLine $t '^visit ended with the chat' 3000
      Check ([bool]$e) "ending: the visit ends"
      $r2 = WaitLine $t '^press shortcut: ' 3000
      $gap = if ($e -and $r2) { $r2.ms - $e.ms } else { -1 }
      Note "INFO" ("ending: the shortcut was routed {0} ms after the visit ended (the box hides over {1} ms)" -f $gap, $HideOutMs)
      if ($gap -lt 0 -or $gap -ge $HideOutMs) { VoidErr "ending: the shortcut was routed $gap ms after the visit ended, not within the box's $HideOutMs ms hide-out: row 28b was not exercised" }
      Check ($r2 -and $r2.t -match '-> SoloInput \{ show_peak: false \}$') "ending: the shortcut goes to Peak's solo input"
      Check (WaitShown $BOX $false 2000) "ending: the box is hidden and does not come back"
      Start-Sleep 1; Check (-not (Shown $BOX)) "ending: the box is still hidden a second later"
      Check (Shown $BUBBLE) "ending: the bubble input shows"
      BubbleEsc; if (Shown $BUBBLE) { [void](Cmd "press:double click"); Start-Sleep -Milliseconds 500 }
    }
  }

  if ($list -contains "stays") {
    Note "CASE" "stays (ADR-0200): Paws leaves and the box stays as Peak's chat past the old fade; presses focus it, Peak answers there; only a close brings the bubble back"
    WaitIdle
    $t = Cmd "pawsinvite"
    if (-not (WaitLine $t 'paws joined the chat' 10000)) { VoidErr "stays: Paws did not join" }
    if (-not (WaitShown $BOX $true 8000)) { VoidErr "stays: the box did not show" }
    Start-Sleep -Seconds 6
    $t = Cmd "pawsleave"
    if (-not (WaitLine $t 'paws left the chat' 5000)) { VoidErr "stays: Paws did not leave" }
    Check (Shown $BOX) "stays: the box is still showing after Paws left"
    BoxLeave
    Start-Sleep -Seconds $(if ($Dry) { 3 } else { 30 }) # past the 20 s and the 4 s of the old fade
    Check ((Shown $BOX) -and @(LinesAfter $t 'box fade begins|box faded away').Count -eq 0) "stays: no automatic fade"
    foreach ($p in @("double click", "shortcut")) {
      BoxLeave
      $t = Cmd "press:$p"
      Check ((Route $t $p) -eq "FocusBox") "stays, ${p}: routed to the box"
      Check (WaitFront (Win $BOX) 3000) "stays, ${p}: the box has the keyboard"
      Check (StaysAway $BUBBLE) "stays, ${p}: no bubble beside the box"
    }
    $t = Cmd "type:still there"
    Check ([bool](WaitLine $t '^line peak say' 9000)) "stays: Peak answers"
    Start-Sleep -Seconds 1
    Check (StaysAway $BUBBLE) "stays: the bubble stays quiet"
    $t = Cmd "press:tray"
    Check (WaitShown $BOX $false 3000) "stays: a tray click closes the box"
    Check ([bool](WaitLine $t 'box session ends' 3000)) "stays: the box session ends"
    Start-Sleep -Seconds 1
    $t = Cmd "press:double click"
    Check ((Route $t "double click") -like "SoloInput*") "stays: after the close a press goes to Peak's bubble"
    Check (WaitShown $BUBBLE $true 4000) "stays: the bubble input opens"
    BubbleEsc
  }

  if ($list -contains "passive") {
    Note "CASE" "passive: solo, the stand-in in front, Peak's passive line does not take the keyboard (E3)"
    StandInFront "before the passive line"
    $t = Cmd "say:peak:a passive line"
    Check (WaitShown $BUBBLE $true 3000) "passive: the bubble shows the line"
    Start-Sleep 1
    Check ((Front) -eq $script:standinH) "passive: the stand-in keeps the keyboard"
  }

  if ($list -contains "recreate") {
    Note "CASE" "recreate: the bubble is destroyed after it stays unused, and made again by a double click"
    if (-not (WaitShown $BUBBLE $false 15000)) { [void](Cmd "press:double click"); BubbleEsc }
    BubbleSample
    Evidence ("bubble changes seen before the idle wait: " + ($(if ($script:bubbleChanges.Count) { ($script:bubbleChanges -join " | ") } else { "none" })))
    $old = Win $BUBBLE $false
    BubbleWindows "at the idle start"
    Evidence ("idle wait starts; old window handle {0}" -f [int64]$old)
    Note "INFO" "waiting $RecreateWaitSec s with the bubble unused"
    $idleStart = NowMs; $gone = 0; $mark = $script:bubbleChanges.Count; $end = (Get-Date).AddSeconds($RecreateWaitSec)
    while ((Get-Date) -lt $end) { BubbleSample; if (-not $gone -and (Win $BUBBLE $false) -eq [IntPtr]::Zero) { $gone = NowMs }; Start-Sleep -Milliseconds 200 }
    if (-not $gone -and (Win $BUBBLE $false) -eq [IntPtr]::Zero) { $gone = NowMs }
    BubbleWindows "at the end of the wait"
    Evidence ($(if ($gone) { "old window seen gone {0} ms after the idle start" -f ($gone - $idleStart) } else { "old window still there after the whole wait: handle {0}" -f [int64](Win $BUBBLE $false) }))
    for ($i = $mark; $i -lt $script:bubbleChanges.Count; $i++) { Evidence ("during the wait: " + $script:bubbleChanges[$i]) }
    Check ((Win $BUBBLE $false) -eq [IntPtr]::Zero) "recreate: the bubble window is gone"
    $t = Cmd "press:double click"
    Check (WaitShown $BUBBLE $true 5000) "recreate: a double click makes and shows it again"
    $new = Win $BUBBLE $false
    BubbleWindows "after the double click"
    Evidence ("new window handle {0} ({1} the old {2}), seen shown {3} ms after the double click" -f [int64]$new, $(if ($new -eq $old) { "the SAME as" } else { "different from" }), [int64]$old, ((NowMs) - $t))
    $focusAt = 0; $end = (Get-Date).AddMilliseconds(3000)
    while ((Get-Date) -lt $end -and -not $focusAt) { if ((Front) -eq $new) { $e = EditOf $new; if ($e -and ($Dry -or $e.Current.HasKeyboardFocus)) { $focusAt = NowMs } }; if (-not $focusAt) { Start-Sleep -Milliseconds 50 } }
    Evidence ($(if ($focusAt) { "first editable focus seen {0} ms after the double click" -f ($focusAt - $t) } else { "no editable focus seen within 3 s of the window being shown" }))
    Check ([bool](WaitLine $t '^solo input \(double click\): open$' 3000)) "recreate: the page opens the input"
    BubbleEsc; if (Shown $BUBBLE) { [void](Cmd "press:double click"); Start-Sleep -Milliseconds 500 }
  }

  if ($list -contains "quick") {
    Note "CASE" "quick: the reply held on purpose; further submits are refused and come back in order; after the restored draft is sent only the later refusal comes back"
    $hold = "solo: a second message while the first is being handled is not taken"
    WaitIdle
    # A REAL double click on Peak (C1 c1-c2-box-106, V-252): the injected press gives the program no input of its own, so Windows may keep the keyboard
    # with the stand-in (two live runs). The person's click is the path under test: once both clicks were sent, a press that is not routed, an input that does
    # not open or a keyboard that does not arrive is a FAIL, never a VOID. VOID only when a click was not sent or a guard stopped it.
    $tp = NowMs
    $why = DoubleClickPeak (Win $PEAK)
    if ($why) { FrontEvidence "quick"; VoidErr "quick: Peak was not double clicked: $why" }
    if (-not (WaitLine $tp '^press double click: ' 3000)) {
      FrontEvidence "quick"; Note "FAIL" "quick: after a double click on Peak itself the program did not route a double click"
    } elseif (-not (WaitShown $BUBBLE $true 3000)) {
      FrontEvidence "quick"; Note "FAIL" "quick: after a double click on Peak itself the bubble input did not open"
    } elseif (-not (WaitEditable ($b = Win $BUBBLE) 3000)) {
      Note "INFO" "evidence (quick): field enabled: $(FieldEnabled $b); shown: $(Shown $BUBBLE)"; FrontEvidence "quick"
      Note "FAIL" "quick: after a double click on Peak itself the bubble input did not take the keyboard"
    } else {
      $t0 = Cmd "type:one [fake:slow]"
      if (-not (WaitLine $t0 '^call peak solo$' 4000)) { VoidErr "quick: the first message was not sent" }
      $t = Cmd "type:two [fake:slow]"
      Check ([bool](WaitLine $t ('^' + [regex]::Escape($hold)) 2000)) "quick: the second submit is refused while the first is held"
      $t = Cmd "type:three"
      Check ([bool](WaitLine $t ('^' + [regex]::Escape($hold)) 2000)) "quick: the third submit is refused too"
      if (@(LinesAfter $t0 '^line peak say').Count -gt 0) { VoidErr "quick: the first reply arrived before the two further submits were made: not the held state" }
      Check (WaitField $b "two [fake:slow] three" 3000) "quick: both refused texts are back in the field, in order, once"
      Note "INFO" ("quick: field: " + (FieldText $b))
      Check ([bool](WaitLine $t0 '^line peak say' 9000)) "quick: the held reply arrives"
      Check (@(LinesAfter $t0 '^call peak solo$').Count -eq 1) "quick: the accepted send happened once"
      if (-not (WaitEditable $b 4000)) { VoidErr "quick: the field is not editable after the reply" }
      Check ((FieldText $b) -ceq "two [fake:slow] three") "quick: the restored draft is still there after the reply"
      $t1 = NowMs
      if (-not (KeysTo $b "Enter in the bubble (send the restored draft)" "enter" @(0x0D))) { VoidErr "quick: the bubble lost the keyboard before Enter" }
      if (-not (WaitLine $t1 '^call peak solo$' 4000)) { VoidErr "quick: the restored draft was not sent" }
      $t = Cmd "type:four"
      Check ([bool](WaitLine $t ('^' + [regex]::Escape($hold)) 2000)) "quick: a later submit is refused while the restored one is held"
      Check (WaitField $b "four" 3000) "quick: only the later refused text comes back"
      Note "INFO" ("quick: field: " + (FieldText $b))
      Check ([bool](WaitLine $t1 '^line peak say' 9000)) "quick: the second held reply arrives"
      Start-Sleep 1
      Check (@(LinesAfter $t0 '^call peak solo$').Count -eq 2) "quick: two sends in all, no duplicate"
      Check ((FieldText $b) -ceq "four") "quick: the field still holds only the later refused text"
    }
    BubbleEsc; if (Shown $BUBBLE) { [void](Cmd "press:double click"); Start-Sleep -Milliseconds 500 }
  }

  if ($list -contains "gap") {
    Note "CASE" "gap: a bubble_ensure inside the moment the old bubble window is being destroyed (V-249); a new window is made and the input opens in it"
    WaitIdle
    [void](Cmd "press:double click")
    if (-not (WaitShown $BUBBLE $true 3000)) { VoidErr "gap: the bubble input did not open" }
    BubbleEsc
    if (-not (WaitShown $BUBBLE $false 3000)) { VoidErr "gap: the bubble input could not be closed" }
    $old = Win $BUBBLE $false
    if ($old -eq [IntPtr]::Zero) { VoidErr "gap: no hidden bubble window to destroy" }
    [void](Cmd "bubblegap")
    $mark = "gapmark-$((NowMs) % 100000)"
    $t = Cmd "say:peak:$mark" # a real view, delivered by the page's own path: its bubble_ensure is the one the armed aid puts inside the destroy
    if (-not (WaitLine $t '^bubblegap: (done|skipped|TIMEOUT|rejected)' 12000)) { VoidErr "gap: the test aid logged no end" }
    foreach ($x in @(LinesAfter $t '^bubblegap: ')) { Note "INFO" ("gap: " + $x.t) }
    if (@(LinesAfter $t '^bubblegap: (skipped|TIMEOUT|rejected)').Count) { VoidErr "gap: not exercised (skipped, rejected or timed out: see the lines above)" }
    if (-not (@(LinesAfter $t 'still recorded: yes').Count)) { VoidErr "gap: the boundary was not hit: the old window was not recorded at the ensure" }
    Check (@(LinesAfter $t 'was unregistered before the replacement was made').Count -eq 1) "gap: the replacement was made after the old window was unregistered"
    Check (@(LinesAfter $t '^bubblegap: done: .*a new window: yes').Count -eq 1) "gap: the ensure left a new bubble window"
    Check (WaitShown $BUBBLE $true 6000) "gap: the pending view renders in the new window with no press"
    if (Shown $BUBBLE) { $seen = $false; $end = (Get-Date).AddSeconds(4); while (-not $seen -and (Get-Date) -lt $end) { $seen = (BubbleText (Win $BUBBLE)).Contains($mark); if (-not $seen) { Start-Sleep -Milliseconds 100 } }; Check $seen "gap: it is the marked line" }
    BubbleWindows "after the gap"
    Check ((Win $BUBBLE $false) -ne $old) "gap: the window is not the old one"
    [void](Cmd "press:double click")
    Check (WaitShown $BUBBLE $true 4000) "gap: the input opens in the new window"
    if (Shown $BUBBLE) { Check (WaitEditable (Win $BUBBLE) 4000) "gap: its field is editable with the keyboard" }
    BubbleEsc
  }

  if ($list -contains "boxlost") {
    Note "CASE" "boxlost (row 30a): the box destroyed, then reloaded, in a visit: the visit ends once and the unsent draft is the bubble input's draft at its next opening"
    # the third run: Paws has left and the box stayed (ADR-0200); a lost box then does the same
    foreach ($run in @("boxdestroy", "boxreload", "boxdestroy after Paws left")) {
      $aid = ($run -split " ")[0]
      WaitIdle
      $t = Cmd "type:call Paws"
      if (-not (WaitShown $BOX $true 8000)) { VoidErr "boxlost ($run): the box did not show: no visit" }
      Start-Sleep -Seconds 3
      if ($run -ne $aid) {
        $l = Cmd "pawsleave"
        if (-not (WaitLine $l "paws left the chat" 5000)) { VoidErr "boxlost ($run): Paws did not leave" }
        Start-Sleep -Seconds 2
        if (-not (Shown $BOX)) { VoidErr "boxlost ($run): the box did not stay" }
      }
      $want = "unsent words for $aid"
      [void](Cmd "draft:$want")
      Start-Sleep -Seconds 1
      $t = Cmd $aid
      if (-not (WaitLine $t ('^' + $aid + ': yes') 3000)) { VoidErr "boxlost ($aid): the test aid did not act" }
      Check ([bool](WaitLine $t 'visit ended with the chat' 5000)) "boxlost (${aid}): the visit ends"
      Start-Sleep -Seconds 3
      Check (@(LinesAfter $t 'visit ended with the chat').Count -eq 1) "boxlost (${aid}): it ends once"
      Check (StaysAway $BOX) "boxlost (${aid}): the box is off the screen"
      Check (StaysAway $BUBBLE) "boxlost (${aid}): nothing opens by itself"
      [void](Cmd "press:double click")
      if (-not (WaitShown $BUBBLE $true 4000)) { VoidErr "boxlost ($aid): the bubble input did not open" }
      $b = Win $BUBBLE
      Check (WaitField $b $want 4000) "boxlost (${aid}): the unsent text is the draft of Peak's bubble input"
      Note "INFO" ("boxlost (${aid}): field: " + (FieldText $b))
      Check (@(LinesAfter $t '^call peak solo$').Count -eq 0) "boxlost (${aid}): nothing is sent"
      BubbleEsc
      Start-Sleep -Seconds 2
    }
  }

  if ($list -contains "reopen") {
    Note "CASE" "reopen (ADR-0203): a closed box is destroyed after 45 s hidden and an invitation builds it again (tray and typed); a draft keeps it; a showing inside the destroy builds a new one. A composition that keeps it is covered by the unit test only."
    function CloseVisit([string]$why) {
      $l = Cmd "pawsleave"
      if (-not (WaitLine $l "paws left the chat" 5000)) { VoidErr "reopen ($why): Paws did not leave" }
      Start-Sleep -Seconds 2
      $script:closedAt = Cmd "boxclose"
      if (-not (WaitShown $BOX $false 4000)) { VoidErr "reopen ($why): the box did not close" }
    }
    WaitIdle
    $t = Cmd "pawsinvite"
    if (-not (WaitShown $BOX $true 8000)) { VoidErr "reopen: the box did not show: no visit" }
    Start-Sleep -Seconds 3
    foreach ($entry in @("pawsinvite", "type:call Paws")) {
      CloseVisit $entry
      $gone = WaitLine $script:closedAt '^box destroyed after 45 s hidden' 60000
      Check ([bool]$gone) "reopen (${entry}): the closed box is destroyed"
      $seenHidden = @(LinesAfter $script:closedAt '^box hidden ') | Select-Object -Last 1
      $old = if ($gone -and $gone.t -match '\(window (\d+)\)') { [int]$Matches[1] } else { 0 }
      $age = if ($gone -and $seenHidden) { $gone.ms - $seenHidden.ms } else { -1 }
      Note "INFO" "reopen (${entry}): first seen hidden at $($seenHidden.ms), destroyed at $($gone.ms), ${age} ms later (window $old)"
      Check ($age -ge $BoxAgeMs) "reopen (${entry}): not destroyed before it was hidden $BoxAgeMs ms"
      Check ((Win $BOX $false) -eq [IntPtr]::Zero) "reopen (${entry}): its window is gone"
      Check (@(LinesAfter $script:closedAt '^box lost').Count -eq 0) "reopen (${entry}): no lost path"
      Start-Sleep -Seconds 1
      $t = Cmd $entry
      Check (WaitShown $BOX $true 8000) "reopen (${entry}): the invitation builds and shows the box again"
      $built = WaitLine $t '^box built' 2000
      $new = if ($built -and $built.t -match '\(window (\d+)\)') { [int]$Matches[1] } else { 0 }
      Note "INFO" "reopen (${entry}): old window $old, new window $new"
      Check ($old -gt 0 -and $new -gt $old) "reopen (${entry}): it is a new window"
      Check ([bool](WaitLine $t '^entry g=\d+: committed' 8000)) "reopen (${entry}): the entry commits"
      Start-Sleep -Seconds 3
    }
    # a draft keeps the box, and comes back with it
    [void](Cmd "draft:kept words")
    Start-Sleep -Seconds 1
    CloseVisit "draft"
    Check ([bool](WaitLine $script:closedAt '^box kept: a draft is in the field' 60000)) "reopen (draft): the box is kept for the draft"
    Check (@(LinesAfter $script:closedAt '^box destroyed').Count -eq 0) "reopen (draft): it is not destroyed"
    $t = Cmd "pawsinvite"
    if (-not (WaitShown $BOX $true 8000)) { VoidErr "reopen (draft): the box did not show again" }
    Check (WaitField (Win $BOX) "kept words" 4000) "reopen (draft): the typed text is still there"
    Start-Sleep -Seconds 3
    [void](Cmd "draft:")
    Start-Sleep -Seconds 1
    # a showing inside the destroy
    CloseVisit "gap"
    Start-Sleep -Seconds 2
    $t = Cmd "boxgap"
    if (-not (WaitLine $t '^boxgap: (done|skipped|rejected)' 12000)) { VoidErr "reopen (gap): the test aid logged no end" }
    foreach ($x in @(LinesAfter $t '^boxgap: ')) { Note "INFO" ("reopen (gap): " + $x.t) }
    if (@(LinesAfter $t '^boxgap: (skipped|rejected)').Count) { VoidErr "reopen (gap): not exercised (see the lines above)" }
    if (-not @(LinesAfter $t 'still recorded: yes').Count) { VoidErr "reopen (gap): the boundary was not hit" }
    Check (@(LinesAfter $t '^boxgap: done: a new window: yes').Count -eq 1) "reopen (gap): the showing waited and built a new window"
    Check (WaitShown $BOX $true 6000) "reopen (gap): the box shows"
    [void](Cmd "boxclose")
    [void](WaitShown $BOX $false 4000)
  }

  if ($list -contains "body") {
    Note "CASE" "body (row 29): sleep and an outside hide of Peak during a visit keep the visit, and a line of Paws does not reveal Peak (touch, drag, push and leaving are by hand)"
    WaitIdle
    [void](Cmd "type:call Paws")
    if (-not (WaitShown $BOX $true 8000)) { VoidErr "body: the box did not show: no visit" }
    [void](Cmd "pinbox")
    Start-Sleep -Seconds 4
    $t = Cmd "peakpose:sleep"
    [void](Cmd "say:paws:a line while peak sleeps")
    Start-Sleep -Seconds 2
    Check ((Shown $BOX) -and @(LinesAfter $t 'visit ended').Count -eq 0) "body: the visit stays while Peak sleeps"
    [void](Cmd "peakpose:release")
    $p = Win $PEAK
    if ($p -eq [IntPtr]::Zero) { VoidErr "body: Peak's window was not found" }
    $t = NowMs
    $raw = RawLog; $handledBase = Count-Line $raw $BodyHandled; $repairBase = Count-Line $raw $BodyRepair
    [void][T3S]::ShowWindow($p, 0) # hidden from outside: only the program under test's own window
    try {
      # the line at once: the program puts a window hidden from outside back by its own check of ADR-0158 ("sync_fix peak"), from about 0.9 s after the hide.
      # One timeline from the hide through that repair: the window read first, then the log, so that "no repair line yet" holds for the reading
      CmdNoWait "say:paws:a line while peak is hidden"
      $samples = New-Object System.Collections.ArrayList
      $until = (Get-Date).AddSeconds(6) # the repair's check runs every 3 s and waits 0.9 s
      while ((Get-Date) -lt $until) {
        # the log read right before and right after the window: a repair line that was in neither reading was not yet written when the window was seen
        $at = NowMs; $r1 = RawLog; $visible = [bool](Shown $PEAK); $r2 = RawLog
        $handledBefore = (Count-Line $r1 $BodyHandled) -gt $handledBase
        [void]$samples.Add([pscustomobject]@{ ms = $at; visible = $visible; handledBefore = $handledBefore; markBefore = (Count-Line $r1 $BodyRepair) -gt $repairBase; markAfter = (Count-Line $r2 $BodyRepair) -gt $repairBase })
        if ($visible -and $handledBefore) { break }
        Start-Sleep -Milliseconds 40
      }
      if (-not (CmdConsumed)) { VoidErr "body: the program did not read the line of Paws" }
      $j = Judge-Body @($samples) @(LinesAfter $t '.')
      Note "INFO" ("body timeline (ms after the hide): " + (Body-Timeline $t @($samples) @(LinesAfter $t '.')))
      if ($j.verdict -eq "void") { VoidErr "body: $($j.why)" }
      Check ($j.verdict -eq "pass") "body: Peak is not revealed for Paws$(if ($j.why) { ': ' + $j.why })"
      Check ((Shown $BOX) -and @(LinesAfter $t 'visit ended').Count -eq 0) "body: the visit stays with Peak hidden from outside"
    } finally { [void][T3S]::ShowWindow($p, 8) }
    [void](Cmd "unpinbox")
    [void](Cmd "boxclose")
    [void](WaitShown $BOX $false 4000)
  }

  if ($list -contains "scale") {
    Note "CASE" "scale (row 31, by hand): the box shows; the PERSON changes the display scale; the harness reads the box's rectangle, the work area, the box's DPI and a reference DPI"
    WaitIdle
    [void](Cmd "type:call Paws")
    if (-not (WaitShown $BOX $true 8000)) { VoidErr "scale: the box did not show" }
    [void](Cmd "pinbox")
    Start-Sleep -Seconds 4
    $h = Win $BOX
    if ([T3S]::RefStart($h) -eq [IntPtr]::Zero) { VoidErr "scale: the reference window could not be made" }
    try {
      $before = ScaleRead $h 0
      Note "INFO" "scale: before: $(ScaleText $before)"
      if ($before.problem) { VoidErr "scale: an invalid read before the change: $($before.problem)" }
      Write-Host ">>> CHANGE THE DISPLAY SCALE NOW (Settings > Display), within 120 s <<<"
      $end = (Get-Date).AddSeconds($(if ($Dry) { 8 } else { 120 })); $settleMs = $(if ($Dry) { 1500 } else { 4000 })
      $k = 0; $first = ""; $last = $null; $since = $null; $settled = $null; $invalid = 0
      while ((Get-Date) -lt $end) {
        Start-Sleep -Milliseconds 500; $k++; $s = ScaleRead $h $k
        if ($s.problem) { $invalid++; $last = $null; $since = $null; continue } # an invalid read is never judged, and it breaks the settling
        if (-not $first -and (ScaleKey $s) -ne (ScaleKey $before)) { $first = ScaleRoute $before $s; if (-not $first) { $first = "box" }; Note "INFO" "scale: first change seen ($first): $(ScaleText $s)" }
        if ($first) {
          if ($last -and (ScaleKey $s) -eq (ScaleKey $last)) { if (-not $since) { $since = Get-Date } elseif (((Get-Date) - $since).TotalMilliseconds -ge $settleMs) { $settled = $s; break } }
          else { $since = $null }
          $last = $s
        }
      }
      if (-not $first) { VoidErr "scale: neither the display scale (reference DPI) nor the work area changed within the time ($invalid invalid reads)" }
      if (-not $settled) { VoidErr "scale: the change did not settle within the time ($invalid invalid reads; first change: $first)" }
      $route = ScaleRoute $before $settled
      Note "INFO" "scale: settled ($(if ($route) { $route } else { 'none' }) route; first change seen: $first; $invalid invalid reads): $(ScaleText $settled)"
      if (-not $route) { VoidErr "scale: the settled reading has the DPI and the work area of before (the change came back)" }
      if ($route -eq "dpi") { Check ($settled.wdpi -eq $settled.rdpi) "scale: the box follows the new DPI ($($before.rdpi) -> $($settled.rdpi); the box's is $($settled.wdpi))" }
      else { Note "INFO" "scale: the work area changed with the DPI unchanged ($($settled.rdpi)): the display route, not a scale change" }
      $box4 = $settled.box; $work = $settled.work
      Check ($box4[0] -ge $work[0] - 2 -and $box4[1] -ge $work[1] - 2 -and $box4[2] -le $work[2] + 2 -and $box4[3] -le $work[3] + 2) "scale: the box is inside the work area after the change"
      Check ([math]::Abs($box4[2] - $work[2]) -le 2 -and [math]::Abs($box4[3] - $work[3]) -le 2) "scale: the box is at its bottom right"
    } finally { [T3S]::RefStop() }
    [void](Cmd "unpinbox")
    [void](Cmd "boxclose")
    Write-Host ">>> put the display scale back <<<"
  }

  if ($list -contains "typing") {
    Note "CASE" "typing: Peak's bubble field typed in while a long reply is being revealed above it, against the same reply already shown (ADR-0187)"
    WaitIdle
    [void](Cmd "press:double click")
    if (-not (WaitShown $BUBBLE $true 3000)) { VoidErr "typing: the bubble input did not open" }
    $b = Win $BUBBLE
    if (-not (WaitEditable $b 3000)) { Note "INFO" "evidence (typing): field enabled: $(FieldEnabled $b); shown: $(Shown $BUBBLE)"; FrontEvidence "typing"; VoidErr "typing: the bubble input did not take the keyboard" }
    $total = 45
    # paired: each pair is one reveal trial and one static trial of the same reply, in a random order
    $kinds = @(); for ($i = 0; $i -lt $Trials; $i++) { $kinds += @(@("reply", "control") | Sort-Object { $rng.Next() }) }
    $tally = @{ reply = @(0, 0); control = @(0, 0) }; $voids = New-Object System.Collections.Generic.List[string]
    if ($MinValid -le 0) { $MinValid = [int][math]::Ceiling(0.75 * $Trials) }
    $n = 0
    foreach ($k in $kinds) {
      $n++
      $why = ""; $w1 = -1; $w2 = -1; $sent = 0; $whole = $false; $got = ""
      $b = Win $BUBBLE
      if ($b -eq [IntPtr]::Zero) { VoidErr "typing trial ${n}: the bubble input is gone" }
      if (-not (WaitEditable $b 8000)) { VoidErr "typing trial ${n}: the field is not editable with the keyboard" }
      if (-not (KeysTo $b "clear the field (Ctrl+A, Backspace)" "clear" @(0x11, 0x41))) { VoidErr "typing trial ${n}: the bubble lost the keyboard" }
      if (-not (KeysTo $b "clear the field (Backspace)" "backspace" @(0x08))) { VoidErr "typing trial ${n}: the bubble lost the keyboard before Backspace" } # the foreground is read again for this key too
      Start-Sleep -Milliseconds 400
      if ((FieldText $b) -ne "") { VoidErr "typing trial ${n}: the field could not be cleared" }
      $t0 = NowMs
      CmdNoWait "type:[fake:long] p$n"
      if (-not (CmdConsumed)) { VoidErr "typing trial ${n}: the program did not read the command" }
      # the send and the busy period end before any key: keys are only ever sent to an editable field
      if (-not (WaitLine $t0 '^line peak say' 8000)) { $why = "no reply arrived" }
      elseif (-not (WaitEditable $b 4000)) { $why = "the field did not become editable with the keyboard" }
      else {
        $want = if ($k -eq "reply") { 1 } else { $total }
        $end = (Get-Date).AddMilliseconds(10000); while ((Get-Date) -lt $end -and (ReplyWords $b) -lt $want) { Start-Sleep -Milliseconds 50 }
        $w0 = ReplyWords $b
        if ($w0 -lt $want) { $why = "the reply was not observed in the bubble ($w0 of $total words)" }
        elseif ($k -eq "reply" -and $w0 -ge $total) { $why = "the reply was already whole before the first key" }
      }
      if (-not $why) {
        $script:w1 = -1; $script:trialB = $b
        $act = [Action] { $script:w1 = ReplyWords $script:trialB } # read between the first and the last key, the same read in both arms
        $r = TypeInto $b $Text 2 $act
        $w2 = ReplyWords $b; $w1 = $script:w1; $sent = $r.sent
        if ($r.stop -eq "front") { VoidErr "typing trial ${n}: the bubble lost the keyboard during the trial" }
        Start-Sleep -Milliseconds 800
        $got = FieldText $b; $whole = $Text -ceq $got
        if ($r.stop) { $why = "typing stopped early ($($r.stop))" }
        elseif (-not (FieldEnabled $b)) { $why = "the field was not editable at the end" }
        elseif ($k -eq "reply" -and -not ($w1 -lt $total -and $w2 -gt $w1)) { $why = "the reply did not render between the first and last key ($w1 then $w2 of $total)" }
        elseif ($k -eq "control" -and -not ($w1 -eq $total -and $w2 -eq $total)) { $why = "the static reply changed ($w1 then $w2 of $total)" }
      }
      $i = 0; while ($i -lt $Text.Length -and $i -lt $got.Length -and $Text[$i] -eq $got[$i]) { $i++ }
      $counted = -not $why
      if ($counted) { if ($whole) { $tally[$k][0]++ } else { $tally[$k][1]++; Note "FAIL" ("typing trial {0} ({1}): the text was not whole (missing {2}, extra {3}, first difference at {4})" -f $n, $k, [math]::Max(0, $Text.Length - $got.Length), [math]::Max(0, $got.Length - $Text.Length), $i) } }
      else { $voids.Add("$k $n`: $why"); Note "INFO" "typing trial ${n} (${k}) not counted: $why" }
      $note = $why; if (-not $whole -and $sent) { $note = ($note + " got: " + $got).Trim() }
      Add-Content -Encoding utf8 $csv ("{0},{1},{2},{3},{4},{5},{6},{7},{8},{9},{10},{11}" -f $n, $k, $sent, $whole, [math]::Max(0, $Text.Length - $got.Length), [math]::Max(0, $got.Length - $Text.Length), $(if ($whole -or -not $sent) { -1 } else { $i }), $w1, $w2, $total, $counted, ($note -replace ",", ";"))
    }
    $summary["typing"] = ("while the reply renders {0} whole, {1} broken; with the reply already shown {2} whole, {3} broken; not counted: {4}" -f $tally.reply[0], $tally.reply[1], $tally.control[0], $tally.control[1], $voids.Count)
    Note "RESULT" "typing: $($summary['typing'])"
    foreach ($v in $voids) { Note "INFO" "typing: not counted: $v" }
    BubbleEsc
    $validReply = $tally.reply[0] + $tally.reply[1]; $validControl = $tally.control[0] + $tally.control[1]
    if ($validReply -lt $MinValid -or $validControl -lt $MinValid) { VoidErr "typing: inconclusive: $validReply valid trials while the reply renders and $validControl with it shown, fewer than the $MinValid required" }
  }

  if (@($list | Where-Object { $_ -like "t6*" }).Count) {
    if ($Dry) { VoidErr "the t6 cases have no dry run with the stand-in program: run duo-t6-inert.ps1" }
    . (Join-Path $here "duo-t6-cases.ps1")
    $unknown = @($list | Where-Object { $_ -like "t6*" -and $script:T6Cases -notcontains $_ }); if ($unknown.Count) { VoidErr "unknown case $($unknown -join ', ')" }
    Invoke-T6Cases $list
  }
} catch {
  $m = $_.Exception.Message
  $code = 2
  if ($m -like "VOID: *") { Note "VOID" $m.Substring(6) } else { Note "VOID" ("script error: " + $m + " [line " + $_.InvocationInfo.ScriptLineNumber + ": " + (ShortLine ($_.InvocationInfo.Line + "")) + "]") }
} finally {
  CheckNoProvider
  SaveProgramLog # before the program is stopped and the runner restores the data folder
  StopAll
  Remove-Item Env:STREAKBOOM_DUO, Env:STREAKBOOM_DUO_FAKE, Env:STREAKBOOM_PAWS_CHAT, Env:STREAKBOOM_TEST_NO_BRAIN -ErrorAction SilentlyContinue
}
$code = End-Code $code $script:fails $script:unseen
if ($script:unseen) { Note "RESULT" "INCOMPLETE: $($script:unseen) required observation(s) not made (the UNSEEN lines); the passes above stand, the run does not pass" }
foreach ($k in $summary.Keys) { Note "SUMMARY" "${k}: $($summary[$k])" }
Note "INFO" ("done: {0} passed, {1} failed; exit {2} (0 every case passed, 1 a FAIL, 2 VOID or incomplete); not observed: {3}" -f $script:passes, $script:fails, $code, $script:unseen)
exit $code
