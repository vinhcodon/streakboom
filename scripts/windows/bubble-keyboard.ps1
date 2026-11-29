# The bubble and the keyboard (B1, ADR-0173, issue 13): a test-only harness, separate from the product code.
# It replaces the retired probe-b1.ps1, whose first press could pass through the pet's click-through window to whatever lay beneath:
# every press here is made only after the pet's window is seen to take the cursor at that point (not click-through, and the window under
# the cursor is the pet's), and checked again before the second press of a double click. Keys are sent only while a window of the program
# under test or this script's own form has the keyboard. A cycle is judged by the bubble's own report (bubble-trace.log: the interactive
# fit and whether the keyboard was read back as taken), the window shown (IsWindowVisible) and a readback of the typed text, never by the
# foreground alone.
#
# Needs a test build (the terrain-overlay feature, so the trace is written), test data in com.streakboom.i14test, no key, no other
# streakboom.exe running. Run: powershell -File bubble-keyboard.ps1 -Exe <exe> -Out <folder> -Plan A|B|C [-Seed <pet.json>]
#   A (experiment off): three chats each after Esc, two chats over a speech line, two chats opened while this script's form takes the
#     keyboard back (Windows should refuse it), three speech lines while the form has the keyboard.
#   B (experiment off): a chat hidden by its own timeout then opened again (twice), and a chat after the window was destroyed and made again.
#   C (experiment on, canned replies): three speech lines while the form has the keyboard, and two double clicks that open the chat box.
#   D (experiment off): five chats each closed by Esc, each double click made only once Peak is still (four after-Esc cycles); two chats
#     left untyped to their own timeout and opened again; a second start while the form has the keyboard.
#   E (experiment on, canned replies): five chat boxes each closed by Esc once Peak is still (four after-Esc cycles); a second start and
#     the box shortcut (Ctrl+Alt+P), each while the form has the keyboard.
#   F (experiment off): up to 12 attempts to get a refused chat (the form takes the keyboard back at once), stopping at 4 refusals; in
#     each refused one, a press on the bubble's own text field (only once the window under the cursor is the bubble), then 'hi' read back.
#   G (experiment on): the box's first opening after start, the state of its text field when keys are sent, read back; then a second opening.
#   H (experiment on): four box shortcuts from a hidden box with the form proven in front, then four speech lines with the form proven in front.
#   I (experiment off): four speech lines with the form proven in front (the control of H's speech lines).
#   J (experiment on) and K (experiment off): four speech lines each with the foreground sampled continuously from before the form's
#     proof through the line and 1.8 s after it, judged retained, lost or invalid from the samples at the line's time; the window at
#     each form position the form is not under is logged.
# A case whose precondition is not met is reported SKIP and not counted.
param([Parameter(Mandatory = $true)][string]$Exe, [Parameter(Mandatory = $true)][string]$Out, [Parameter(Mandatory = $true)][ValidateSet("A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K")][string]$Plan, [string]$Seed = "")
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Windows.Forms, System.Drawing, UIAutomationClient, UIAutomationTypes
Add-Type @"
using System;
using System.Text;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public static class W {
    public delegate bool EnumProc(IntPtr h, IntPtr p);
    [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
    [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
    [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc f, IntPtr p);
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] public static extern void mouse_event(uint f, int x, int y, uint d, UIntPtr e);
    [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr h, uint flags);
    [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(POINT p);
    [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr h, int i);
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
    public static List<IntPtr> Of(uint pid) {
        var list = new List<IntPtr>();
        EnumWindows((h, p) => { uint q; GetWindowThreadProcessId(h, out q); if (q == pid) list.Add(h); return true; }, IntPtr.Zero);
        return list;
    }
    public static string Title(IntPtr h) { var s = new StringBuilder(256); GetWindowText(h, s, 256); return s.ToString(); }
    public static uint Pid(IntPtr h) { uint q; GetWindowThreadProcessId(h, out q); return q; }
    public static IntPtr RootAt(int x, int y) { var p = new POINT(); p.X = x; p.Y = y; return GetAncestor(WindowFromPoint(p), 2); }
    public static void Press() { mouse_event(2, 0, 0, 0, UIntPtr.Zero); mouse_event(4, 0, 0, 0, UIntPtr.Zero); }
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
    public static string Cls(IntPtr h) { var s = new StringBuilder(256); GetClassName(h, s, 256); return s.ToString(); }
}
// Plans J and K: the foreground window read about every 1 ms on a background thread, in Unix milliseconds (the clock of the
// pet's trace lines). Only reads; records each change, and every gap between two samples over 32 ms.
public static class FgSampler {
    static System.Threading.Thread t; static volatile bool run;
    public static List<long> Ms = new List<long>(); public static List<IntPtr> H = new List<IntPtr>();
    public static List<long> GapAt = new List<long>(); public static List<long> GapLen = new List<long>();
    public static long First, Last, Samples;
    // a 1 ms timer period for this process while sampling (per process since Windows 10 2004), so Sleep(1) is about 1 ms, not 15.6
    [DllImport("winmm.dll")] static extern uint timeBeginPeriod(uint p);
    [DllImport("winmm.dll")] static extern uint timeEndPeriod(uint p);
    public static void Begin() {
        Ms.Clear(); H.Clear(); GapAt.Clear(); GapLen.Clear(); First = 0; Last = 0; Samples = 0; run = true; timeBeginPeriod(1);
        t = new System.Threading.Thread(() => {
            IntPtr prev = new IntPtr(-1);
            while (run) {
                long now = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(); IntPtr f = W.GetForegroundWindow();
                lock (Ms) {
                    if (First == 0) First = now; else if (now - Last > 32) { GapAt.Add(now); GapLen.Add(now - Last); }
                    Last = now; Samples++;
                    if (f != prev) { Ms.Add(now); H.Add(f); prev = f; }
                }
                System.Threading.Thread.Sleep(1);
            }
        });
        t.IsBackground = true; t.Start();
    }
    public static void Stop() { run = false; if (t != null) { t.Join(); t = null; timeEndPeriod(1); } }
}
"@
[W]::SetProcessDPIAware() | Out-Null
New-Item -ItemType Directory -Force $Out | Out-Null
$log = Join-Path $Out "bubble-keyboard-log.txt"
"" | Set-Content -Encoding utf8 $log
$script:fails = 0; $script:passes = 0; $script:skips = 0
function Note([string]$kind, [string]$text) {
    $line = "{0} {1,-4} {2}" -f (Get-Date -Format "HH:mm:ss.fff"), $kind, $text
    if ($kind -eq "FAIL") { $script:fails++ } elseif ($kind -eq "PASS") { $script:passes++ } elseif ($kind -eq "SKIP") { $script:skips++ }
    Write-Host $line
    Add-Content -Encoding utf8 $log $line
}
function Check([bool]$ok, [string]$text) { if ($ok) { Note "PASS" $text } else { Note "FAIL" $text } }
function NowMs { [DateTimeOffset]::Now.ToUnixTimeMilliseconds() }

$exeName = [System.IO.Path]::GetFileNameWithoutExtension($Exe)
if (Get-Process streakboom, $exeName -ErrorAction SilentlyContinue) { throw "a streakboom.exe or $exeName.exe is already running; close it first (this script stops only what it starts)" }
$data = Join-Path $env:APPDATA "com.streakboom.i14test"
if (-not (Test-Path (Join-Path $data "pet.json"))) {
    if ($Seed -eq "" -or -not (Test-Path $Seed)) { throw "no pet.json in $data; pass -Seed" }
    New-Item -ItemType Directory -Force $data | Out-Null
    Copy-Item $Seed (Join-Path $data "pet.json")
}
$trace = Join-Path $data "bubble-trace.log"
Note "INFO" ("plan {0}; exe {1}; sha256 {2}; STREAKBOOM_DUO={3}; STREAKBOOM_DUO_FAKE={4}" -f $Plan, $Exe, (Get-FileHash $Exe -Algorithm SHA256).Hash, $env:STREAKBOOM_DUO, $env:STREAKBOOM_DUO_FAKE)

# The script's own form: the "other program in front". It takes the keyboard back and catches the letters typed while it has it.
$form = New-Object System.Windows.Forms.Form
$form.Text = "bubble-keyboard harness"; $form.StartPosition = "Manual"; $form.Location = New-Object System.Drawing.Point(20, 20)
$form.Size = New-Object System.Drawing.Size(320, 110); $form.TopMost = $true
$box = New-Object System.Windows.Forms.TextBox; $box.Dock = "Fill"; $box.Multiline = $true; $form.Controls.Add($box)
$form.Show(); [System.Windows.Forms.Application]::DoEvents()
$formH = $form.Handle
function Pump([int]$ms) { $end = (Get-Date).AddMilliseconds($ms); while ((Get-Date) -lt $end) { [System.Windows.Forms.Application]::DoEvents(); Start-Sleep -Milliseconds 15 } }
function WaitFor([scriptblock]$cond, [int]$ms) { $end = (Get-Date).AddMilliseconds($ms); while ((Get-Date) -lt $end) { if (& $cond) { return $true }; Pump 30 }; return [bool](& $cond) }

$proc = Start-Process $Exe -PassThru
Note "INFO" "started pid $($proc.Id)"
Pump 9000
function Wins { [W]::Of([uint32]$proc.Id) | ForEach-Object { [pscustomobject]@{ H = $_; Title = [W]::Title($_); Vis = [W]::IsWindowVisible($_) } } }
function Width($h) { $r = New-Object W+RECT; [W]::GetWindowRect($h, [ref]$r) | Out-Null; $r.R - $r.L }
function Main { Wins | Where-Object { $_.Title -eq "Streakboom" -and $_.Vis -and (Width $_.H) -lt 600 } | Select-Object -First 1 }
function Bubble { Wins | Where-Object { $_.Title -eq "Streakboom bubble" } | Select-Object -First 1 }
function ChatBox { Wins | Where-Object { $_.Title -eq "Streakboom chat" } | Select-Object -First 1 }
function FgH { [W]::GetForegroundWindow() }
function Fg { $h = FgH; $b = Bubble; $c = ChatBox; if ($b -and $h -eq $b.H) { "bubble" } elseif ($c -and $h -eq $c.H) { "chatbox" } elseif ($h -eq $formH) { "harness" } elseif ([W]::Pid($h) -eq $proc.Id) { "pet:" + [W]::Title($h) } else { "other" } }
function OwnHasKeyboard { $h = FgH; ($h -eq $formH) -or ([W]::Pid($h) -eq $proc.Id) }
function PeakPoint { $m = Main; if (-not $m) { return $null }; $r = New-Object W+RECT; [W]::GetWindowRect($m.H, [ref]$r) | Out-Null; [pscustomobject]@{ X = [int](($r.L + $r.R) / 2); Y = [int]($r.T + ($r.B - $r.T) * 0.62); H = $m.H } }
# The pet takes the cursor at (x, y): its window is not click-through (WS_EX_TRANSPARENT) and is the window the system finds there.
function PetTakes($p) { $ex = [W]::GetWindowLong($p.H, -20); (($ex -band 0x20) -eq 0) -and ([W]::RootAt($p.X, $p.Y) -eq $p.H) }
function SafeClick([string]$label, [bool]$dbl) {
    $p = PeakPoint
    if (-not $p) { Note "INFO" "$label no pet window; nothing pressed"; return $false }
    [W]::SetCursorPos($p.X, $p.Y) | Out-Null
    if (-not (WaitFor { PetTakes $p } 2000)) { Note "INFO" "$label the pet did not take the cursor within 2 s; nothing pressed"; return $false }
    Pump 60
    if (-not (PetTakes $p)) { Note "INFO" "$label the pet let the cursor go before the press; nothing pressed"; return $false }
    [W]::Press()
    if ($dbl) {
        Start-Sleep -Milliseconds 90
        if (-not (PetTakes $p)) { Note "INFO" "$label the pet let the cursor go before the second press; the second press was withheld"; return $false }
        [W]::Press()
    }
    return $true
}
# Peak is still: its window has not moved for $ms (a walking Peak turns a double click into two single presses).
function WaitStill([string]$label, [int]$ms = 1000, [int]$limit = 15000) {
    $end = (Get-Date).AddMilliseconds($limit); $since = Get-Date; $last = ""
    while ((Get-Date) -lt $end) {
        $m = Main; if (-not $m) { Pump 50; continue }
        $r = New-Object W+RECT; [W]::GetWindowRect($m.H, [ref]$r) | Out-Null; $k = "$($r.L),$($r.T)"
        if ($k -ne $last) { $last = $k; $since = Get-Date }
        if (((Get-Date) - $since).TotalMilliseconds -ge $ms) { return $true }
        Pump 50
    }
    Note "INFO" "$label Peak did not stay still for $ms ms within $limit ms"; return $false
}
# A press on the harness form; the time of the press, or 0 when nothing was pressed (never a time for a press that was not made).
function FormClick {
    $x = $form.Left + 160; $y = $form.Top + 70; [W]::SetCursorPos($x, $y) | Out-Null; Start-Sleep -Milliseconds 20
    $root = [W]::RootAt($x, $y)
    if ($root -ne $formH) { $d = Desc $root; $script:covers += , @($d, ([W]::Pid($root) -eq $proc.Id)); Note "INFO" "the harness form is not under the cursor at ($x,$y): $d; nothing pressed"; return [long]0 }
    [W]::Press(); return [long](NowMs)
}
# A window described for the log: title, class, process, rectangle, whether it is Peak's.
function Desc($h) { $r = New-Object W+RECT; [W]::GetWindowRect($h, [ref]$r) | Out-Null; "title='$([W]::Title($h))' class=$([W]::Cls($h)) pid=$([W]::Pid($h)) rect=$($r.L),$($r.T),$($r.R),$($r.B) peak=$([W]::Pid($h) -eq $proc.Id)" }
$script:covers = @()
function FocusForm { if ((FormClick) -gt 0) { Pump 250; $box.Focus() | Out-Null; Pump 80 } }
# The form proven in front and taking input: pressed (moved to another corner when something of the pet covers it), the foreground
# window, and a test letter typed into it read back. $true only when all of that held.
function FormReady([string]$label) {
    $wa = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
    foreach ($pos in @(@(20, 20), @(20, [int]($wa.Height / 2)), @([int]($wa.Width / 2 - 160), 20), @(20, ($wa.Bottom - 160)))) {
        $form.Location = New-Object System.Drawing.Point($pos[0], $pos[1]); Pump 150
        if ((FormClick) -eq 0) { continue }
        Pump 250; $box.Focus() | Out-Null; Pump 80
        if ((FgH) -ne $formH) { Note "INFO" "$label the form was pressed at ($($pos[0]),$($pos[1])) but is not in front ($(Fg))"; continue }
        $box.Text = ""; [System.Windows.Forms.SendKeys]::SendWait("q"); Pump 200
        if ($box.Text -ne "q") { Note "INFO" "$label the form is in front but a test letter did not arrive ('$($box.Text)')"; continue }
        $box.Text = ""; return $true
    }
    return $false
}
function KeysForm([string]$k) { if ((FgH) -eq $formH) { [System.Windows.Forms.SendKeys]::SendWait($k); return $true }; Note "INFO" "keys '$k' withheld: the form does not have the keyboard ($(Fg))"; return $false }
# The foreground every 20 ms for $ms, as a list of changes with the time since the start.
function FgTrail([int]$ms) { $t0 = Get-Date; $last = ""; $out = @(); while (((Get-Date) - $t0).TotalMilliseconds -lt $ms) { $f = Fg; if ($f -ne $last) { $out += ("+{0}ms {1}@{2}" -f [int]((Get-Date) - $t0).TotalMilliseconds, $f, (NowMs)); $last = $f }; Pump 20 }; return $out }
function TraceSince([long]$ms) { if (-not (Test-Path $trace)) { return @() }; Get-Content $trace | Where-Object { $_ -match '^(\d+) (.*)$' -and [long]$Matches[1] -ge $ms } }
function Keys([string]$k) { if (OwnHasKeyboard) { [System.Windows.Forms.SendKeys]::SendWait($k); return $true }; Note "INFO" "keys '$k' withheld: neither the pet nor the harness has the keyboard ($(Fg))"; return $false }
function EditValue($b) {
    if (-not $b) { return "<no bubble>" }
    try {
        $root = [System.Windows.Automation.AutomationElement]::FromHandle($b.H)
        $c = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Edit)
        $e = $root.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $c)
        if (-not $e) { return "<no edit field>" }
        # PowerShell 5.1 turns an exception in a property getter into $null, so a failed read is not an empty field
        $v = $e.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern).Current.Value
        if ($null -eq $v) { return "<unread>" }; return $v
    } catch { return "<uia error>" }
}
function BubbleHidden { $b = Bubble; -not ($b -and $b.Vis) }
function FitLine([long]$since, [string]$kind) { TraceSince $since | Where-Object { $_ -match "fit interactive=$kind " } | Select-Object -First 1 }

# One chat opened by a double click and judged: the bubble's report says the keyboard was taken, the window is shown, it is the
# foreground window and a typed 'hi' is read back from its field. $close: "esc", "keep" (left open), "wait" (left to its own timeout).
function Chat([string]$label, [string]$close, [string]$needBefore = "") {
    $t0 = NowMs
    if (-not (SafeClick $label $true)) { Note "FAIL" "$label not run: the double click was not made"; return }
    $got = WaitFor { [bool](FitLine $t0 "1") } 3000
    Pump 400
    $fit = FitLine $t0 "1"; $b = Bubble; $vis = [bool]($b -and $b.Vis); $fg = Fg
    Note "INFO" "$label fit: $fit | shown=$vis foreground=$fg | trace since: $((TraceSince $t0) -join ' / ')"
    if ($needBefore -ne "" -and -not ($fit -match $needBefore)) { Note "INFO" "$label precondition '$needBefore' not met by this fit" }
    $read = "<not typed>"
    if ($close -eq "wait-untyped") {
        Check ($got -and ($fit -match "result=keyboard taken") -and $vis -and $fg -eq "bubble") "$label the chat bubble reports the keyboard taken, is shown and in front (left untyped: a draft keeps a chat open)"
        Check (WaitFor { BubbleHidden } 30000) "$label hidden by its own timeout within 30 s"
        Pump 800; return
    }
    if ($fg -eq "bubble") { if (Keys "hi") { Pump 400; $read = EditValue $b } }
    Check ($got -and ($fit -match "result=keyboard taken") -and $vis -and $fg -eq "bubble" -and $read -like "*hi*") "$label the chat bubble reports the keyboard taken, is shown, in front and 'hi' reads back ('$read')"
    if ($close -eq "esc" -and $fg -eq "bubble") { Keys "{ESC}" | Out-Null; Check (WaitFor { BubbleHidden } 4000) "$label hidden within 4 s after Esc" }
    elseif ($close -eq "wait") { Check (WaitFor { BubbleHidden } 30000) "$label hidden by its own timeout within 30 s" }
    Pump 800
}
# A chat opened by a double click while this script's form takes the keyboard back at once: Windows should refuse the keyboard to the
# bubble. Judged: the bubble's report does not say taken, the bubble is shown, the form keeps the keyboard and letters typed reach the form.
function ChatRefused([string]$label) {
    $t0 = NowMs
    if (-not (SafeClick $label $true)) { Note "FAIL" "$label not run: the double click was not made"; return }
    $tForm = FormClick; $box.Text = ""
    $got = WaitFor { [bool](FitLine $t0 "1") } 3000
    Pump 400
    $fit = FitLine $t0 "1"; $b = Bubble; $vis = [bool]($b -and $b.Vis); $fg = Fg
    $fitMs = if ($fit -match '^(\d+) ') { [long]$Matches[1] } else { 0 }
    if ($tForm -eq 0) { Note "SKIP" "$label the form was not pressed, so this is not a case of the form in front (fit: $fit; foreground $fg)"; if ((Fg) -eq "bubble") { Keys "{ESC}" | Out-Null }; WaitFor { BubbleHidden } 30000 | Out-Null; Pump 800; return }
    Note "INFO" "$label fit: $fit | form pressed at $tForm, fit at $fitMs (precondition: the form first = $($tForm -lt $fitMs)) | shown=$vis foreground=$fg"
    if ($fg -eq "harness") { $box.Focus() | Out-Null; Keys "abc" | Out-Null; Pump 300 }
    if ($fit -match "result=keyboard taken") { Note "INFO" "$label Windows gave the bubble the keyboard (the form's press did not count against it); the report says taken" ; Check ($vis -and $fg -eq "bubble") "$label reported taken and it is true (shown, in front)" }
    else { Check ($got -and ($fit -match "result=keyboard not taken") -and $vis -and $fg -eq "harness" -and $box.Text -eq "abc") "$label reported not taken, shown, the form keeps the keyboard and gets 'abc' ('$($box.Text)')" }
    if ((Fg) -eq "bubble") { Keys "{ESC}" | Out-Null }
    Check (WaitFor { BubbleHidden } 30000) "$label the bubble goes within 30 s"
    Pump 800
}
# A refused chat, then a press on the bubble's text field: does the click give it the keyboard? Returns "refused", "granted" or "none".
function ClickRefused([string]$label) {
    WaitStill $label | Out-Null
    $t0 = NowMs
    if (-not (SafeClick $label $true)) { Note "INFO" "$label the double click was not made"; return "none" }
    $tForm = FormClick; $box.Text = ""
    $got = WaitFor { [bool](FitLine $t0 "1") } 3000
    Pump 400
    $fit = FitLine $t0 "1"; $b = Bubble; $vis = [bool]($b -and $b.Vis); $fg = Fg
    $fitMs = if ($fit -match '^(\d+) ') { [long]$Matches[1] } else { 0 }
    if ($tForm -eq 0) { Note "SKIP" "$label the form was not pressed (fit: $fit; foreground $fg)"; if ((Fg) -eq "bubble") { Keys "{ESC}" | Out-Null }; WaitFor { BubbleHidden } 20000 | Out-Null; Pump 1500; return "none" }
    Note "INFO" "$label fit: $fit | form pressed at $tForm, fit at $fitMs (the form first = $($tForm -lt $fitMs)) | shown=$vis foreground=$fg"
    if (-not $got) { Note "INFO" "$label no interactive fit (not a chat)"; WaitFor { BubbleHidden } 20000 | Out-Null; Pump 1500; return "none" }
    if ($fit -match "result=keyboard taken") {
        Note "INFO" "$label granted by Windows (reported taken; foreground $fg): not a refused case"
        if ((Fg) -eq "bubble") { Keys "{ESC}" | Out-Null }
        WaitFor { BubbleHidden } 20000 | Out-Null; Pump 1500; return "granted"
    }
    Check ($vis -and $fg -eq "harness") "$label refused: reported not taken, the bubble shown, the form keeps the keyboard"
    # the bubble's own text field, found through UI Automation; pressed only when the window under the cursor is the bubble
    $rect = $null
    try {
        $root = [System.Windows.Automation.AutomationElement]::FromHandle($b.H)
        $cond = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Edit)
        $e = $root.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $cond)
        if ($e) { $rect = $e.Current.BoundingRectangle }
    } catch { }
    if (-not $rect -or $rect.IsEmpty) { Note "FAIL" "$label the bubble's text field was not found; nothing pressed"; WaitFor { BubbleHidden } 20000 | Out-Null; return "refused" }
    $x = [int]($rect.X + $rect.Width / 2); $y = [int]($rect.Y + $rect.Height / 2)
    [W]::SetCursorPos($x, $y) | Out-Null
    $on = WaitFor { [W]::RootAt($x, $y) -eq $b.H } 1500
    if (-not $on) { Note "FAIL" "$label the window under the cursor at the field is not the bubble; nothing pressed"; WaitFor { BubbleHidden } 20000 | Out-Null; return "refused" }
    [W]::Press(); Pump 400
    $fg2 = Fg; $read = "<not typed>"
    if ($fg2 -eq "bubble") { if (Keys "hi") { Pump 400; $read = EditValue $b } }
    Check ($fg2 -eq "bubble" -and $read -like "*hi*") "$label a press on the bubble's field gives it the keyboard: foreground $fg2, 'hi' reads back ('$read')"
    if ((Fg) -eq "bubble") { Keys "{ESC}" | Out-Null }
    WaitFor { BubbleHidden } 20000 | Out-Null; Pump 1500
    return "refused"
}
# A speech line from a poke while this script's form takes the keyboard back: the line must never take it.
function Speech([string]$label) {
    foreach ($try in 1..3) {
        FocusForm; $box.Text = ""
        $t0 = NowMs
        if (-not (SafeClick "$label try $try" $false)) { continue }
        $null = FormClick
        if (WaitFor { [bool](FitLine $t0 "0") } 2500) {
            Pump 300
            $fit = FitLine $t0 "0"; $b = Bubble; $vis = [bool]($b -and $b.Vis); $fg = Fg
            $box.Focus() | Out-Null; Keys "abc" | Out-Null; Pump 300
            Check (($fit -match "result=speech") -and $vis -and $fg -eq "harness" -and $box.Text -eq "abc") "$label a speech line is shown without the keyboard (fit: $fit; shown=$vis; foreground=$fg; form got '$($box.Text)')"
            WaitFor { BubbleHidden } 15000 | Out-Null; Pump 3300
            return
        }
        Pump 3300 # a poke speaks at most every 3 s
    }
    Note "FAIL" "$label no speech line came after three pokes"
}
# A chat opened over a speech line that is still showing.
function OverSpeech([string]$label) {
    foreach ($try in 1..3) {
        $t0 = NowMs
        if (-not (SafeClick "$label poke $try" $false)) { Pump 3300; continue }
        if (WaitFor { ([bool](FitLine $t0 "0")) -and -not (BubbleHidden) } 2500) {
            Pump 200
            if (BubbleHidden) { Note "INFO" "$label the speech line went before the double click" }
            Chat "$label (over the speech line)" "esc" "was_visible=1"
            return
        }
        Pump 3300
    }
    Note "FAIL" "$label no speech line came after three pokes"
}
function BoxValue($c) {
    if (-not $c) { return "<no box>" }
    try {
        $root = [System.Windows.Automation.AutomationElement]::FromHandle($c.H)
        $cond = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Edit)
        $e = $root.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $cond)
        if (-not $e) { return "<no edit field>" }
        $v = $e.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern).Current.Value
        if ($null -eq $v) { return "<unread>" }; return $v
    } catch { return "<uia error>" }
}
# The box opened by a double click once Peak is still, typed into, read back and closed by Esc (the experiment's after-Esc cycle).
function BoxEsc([string]$label) {
    WaitStill $label | Out-Null
    if (-not (SafeClick $label $true)) { Note "FAIL" "$label not run: the double click was not made"; return }
    $ok = WaitFor { $c = ChatBox; $c -and $c.Vis -and (Fg) -eq "chatbox" } 3000
    $c = ChatBox; $read = "<not typed>"
    if ((Fg) -eq "chatbox") { if (Keys "hi") { Pump 400; $read = BoxValue $c } }
    Check ($ok -and $read -like "*hi*") "$label the chat box is shown, in front and 'hi' reads back ('$read'; foreground $(Fg))"
    if ((Fg) -eq "chatbox") { Keys "^a{BACKSPACE}" | Out-Null; Pump 150; Keys "{ESC}" | Out-Null }
    Check (WaitFor { $c = ChatBox; -not ($c -and $c.Vis) } 6000) "$label the box goes within 6 s after Esc"
    Pump 1200
}
# A second start while this script's form has the keyboard: the running Peak stays the only one, nothing interactive opens, the form keeps the keys.
function SecondStart([string]$label) {
    FocusForm; $box.Text = ""
    $t0 = NowMs
    $p2 = Start-Process $Exe -PassThru
    Pump 3000
    $alive = -not $p2.HasExited
    $fit = FitLine $t0 "1"; $c = ChatBox
    $box.Focus() | Out-Null; Keys "abc" | Out-Null; Pump 300
    Check ((-not $alive) -and (-not $fit) -and -not ($c -and $c.Vis -and (Fg) -eq "chatbox") -and $box.Text -eq "abc") "$label a second start: it exits (exited=$(-not $alive)), no interactive bubble, the form keeps the keys ('$($box.Text)'; foreground $(Fg))"
    if ($alive) { Stop-Process -Id $p2.Id -Force -ErrorAction SilentlyContinue }
}
# The box shortcut while this script's form has the keyboard: reports whether the box took the keyboard or Windows refused it.
function Shortcut([string]$label) {
    FocusForm; $box.Text = ""
    if (-not (Keys "^%p")) { Note "FAIL" "$label not run: the form did not have the keyboard"; return }
    $shown = WaitFor { $c = ChatBox; $c -and $c.Vis } 3000
    Pump 400
    $fg = Fg
    Note "INFO" "$label the box shortcut with the form in front: box shown=$shown, foreground=$fg ($(if ($fg -eq 'chatbox') { 'the keyboard was taken' } elseif ($fg -eq 'harness') { 'the keyboard stayed with the form' } else { 'the keyboard went elsewhere' }))"
    Check $shown "$label the box shortcut shows the box"
    if ($fg -eq "chatbox") { Keys "{ESC}" | Out-Null; WaitFor { $c = ChatBox; -not ($c -and $c.Vis) } 6000 | Out-Null }
}
function BoxEdit($c) {
    if (-not $c) { return $null }
    try {
        $root = [System.Windows.Automation.AutomationElement]::FromHandle($c.H)
        $cond = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Edit)
        return $root.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $cond)
    } catch { return $null }
}
function EditState($c) {
    $e = BoxEdit $c
    if (-not $e) { return "field=none" }
    # a property getter's exception reads as $null here (PowerShell 5.1), so an unread value is named, never shown as empty
    try { $f = [System.Windows.Automation.AutomationElement]::FocusedElement; $ct = $f.Current.ControlType.ProgrammaticName; $fe = if ($null -eq $ct) { "<unread>" } else { "$ct pid=$($f.Current.ProcessId)" } } catch { $fe = "<uia error>" }
    try { $en = $e.Current.IsEnabled; $kf = $e.Current.HasKeyboardFocus } catch { return "field=<uia error> focused-element=$fe" }
    if ($null -eq $en -or $null -eq $kf) { return "field=found, its state unread focused-element=$fe" }
    "field=found enabled=$en keyboard-focus=$kf focused-element=$fe"
}
# G: the box's first opening after start. When the box is first in front, the state of its field is recorded and 'hi' is sent at once
# (as E-esc1 did), read back; 1.5 s later the state again, 'yo' sent, read back. Then the box is cleared and closed, and opened a second time.
function BoxFirst([string]$label) {
    if (-not (WaitStill $label)) { Note "SKIP" "$label Peak was not still, so no double click was made"; return }
    $t0 = NowMs
    if (-not (SafeClick $label $true)) { Note "SKIP" "$label the double click was not made"; return }
    $trail = @(); $tShown = 0; $tFront = 0; $tFocus = 0
    $end = (Get-Date).AddMilliseconds(3000)
    while ((Get-Date) -lt $end) {
        $c = ChatBox
        if ($c -and $c.Vis -and $tShown -eq 0) { $tShown = (NowMs) - $t0 }
        if ((Fg) -eq "chatbox" -and $tFront -eq 0) { $tFront = (NowMs) - $t0; break }
        Pump 20
    }
    $c = ChatBox
    if ($tFront -eq 0) { Note "SKIP" "$label the box was not in front within 3 s (shown after $tShown ms; foreground $(Fg))"; return }
    $s1 = EditState $c
    $r1 = if (Keys "hi") { Pump 400; "'hi' sent at once -> '$(BoxValue $c)'" } else { "'hi' withheld" }
    Note "RES" "$label first opening: shown +$tShown ms, in front +$tFront ms; at the keys: $s1; $r1"
    Pump 1500
    $s2 = EditState $c
    $r2 = if ((Fg) -eq "chatbox" -and (Keys "yo")) { Pump 400; "'yo' sent -> '$(BoxValue $c)'" } else { "'yo' not sent: the box is not in front ($(Fg)); the field holds '$(BoxValue $c)'" }
    Note "RES" "$label 1.9 s later: $s2; $r2"
    if ((Fg) -eq "chatbox") { Keys "^a{BACKSPACE}" | Out-Null; Pump 150; Keys "{ESC}" | Out-Null }
    if (-not (WaitFor { $c = ChatBox; -not ($c -and $c.Vis) } 6000)) { Note "SKIP" "$label second opening: the box did not close, so a second opening cannot be made"; return }
    Pump 1200
    if (-not (WaitStill "$label second")) { Note "SKIP" "$label second opening: Peak was not still, so no double click was made"; return }
    if (-not (SafeClick "$label second" $true)) { Note "SKIP" "$label second opening: the double click was not made"; return }
    $ok = WaitFor { (Fg) -eq "chatbox" } 3000
    $c = ChatBox; $s3 = EditState $c
    $r3 = if ($ok -and (Keys "hi")) { Pump 400; "'hi' -> '$(BoxValue $c)'" } else { "'hi' not sent: the box is not in front ($(Fg))" }
    Note "RES" "$label second opening: in front=$ok; at the keys: $s3; $r3"
    if ((Fg) -eq "chatbox") { Keys "^a{BACKSPACE}" | Out-Null; Pump 150; Keys "{ESC}" | Out-Null }
    WaitFor { $c = ChatBox; -not ($c -and $c.Vis) } 6000 | Out-Null
}
# H: the box shortcut from a hidden box with the form proven in front; whether the box takes the keyboard, and a readback.
function Shortcut2([string]$label) {
    if (-not (WaitFor { $c = ChatBox; -not ($c -and $c.Vis) } 8000)) { Note "SKIP" "$label the box was not hidden first"; return }
    if (-not (FormReady $label)) { Note "SKIP" "$label the form could not be proven in front and taking input"; return }
    $t0 = NowMs
    if (-not (KeysForm "^%p")) { Note "SKIP" "$label the form lost the keyboard before the shortcut"; return }
    $shown = WaitFor { $c = ChatBox; $c -and $c.Vis } 3000
    $trail = FgTrail 600
    $c = ChatBox; $fg = Fg; $read = "<not typed>"; $st = EditState $c
    if ($fg -eq "chatbox") { Keys "hi" | Out-Null; Pump 400; $read = BoxValue $c }
    $kind = if ($fg -eq "chatbox" -and $read -like "*hi*") { "taken, typed into" } elseif ($fg -eq "chatbox") { "in front, the field did not get the keys" } elseif ($fg -eq "harness") { "shown, the form kept the keyboard" } else { "the keyboard went to $fg" }
    Note "RES" "$label precondition met (box hidden, the form in front and taking input); shortcut sent at $t0; box shown=$shown; $kind ('$read'); field: $st; foreground after: $($trail -join ' ')"
    if ((Fg) -eq "chatbox") { Keys "^a{BACKSPACE}" | Out-Null; Pump 150; Keys "{ESC}" | Out-Null }
    WaitFor { $c = ChatBox; -not ($c -and $c.Vis) } 8000 | Out-Null
    Pump 1000
}
# H and I: a speech line from a poke while the form, proven in front again after the poke, should keep the keys.
function Speech2([string]$label) {
    foreach ($try in 1..3) {
        WaitStill "$label try $try" | Out-Null
        if (-not (FormReady "$label try $try")) { Note "SKIP" "$label try $try the form could not be proven in front before the poke"; Pump 3300; continue }
        $t0 = NowMs
        if (-not (SafeClick "$label try $try" $false)) { Note "SKIP" "$label try $try the poke was not made"; Pump 3300; continue }
        Pump 150
        if (-not (FormReady "$label try $try after the poke")) { Note "SKIP" "$label try $try the form could not be proven in front after the poke"; Pump 3300; continue }
        $tBack = NowMs
        $trail = FgTrail 1800
        $fit = FitLine $t0 "0"
        if (-not $fit) { Note "INFO" "$label try $try no speech line came (foreground after the poke: $($trail -join ' '))"; Pump 3300; continue }
        $b = Bubble; $vis = [bool]($b -and $b.Vis); $fg = Fg; $box.Text = ""
        if ($fg -eq "harness") { KeysForm "abc" | Out-Null; Pump 300 }
        $kind = if ($fg -eq "harness" -and $box.Text -eq "abc") { "keys retained by the form" } elseif ($fg -eq "bubble") { "the BUBBLE took the keyboard" } elseif ($fg -like "pet:*") { "Peak's own window took the keyboard" } else { "the keyboard went to $fg" }
        Note "RES" "$label $kind; form back in front at $tBack; fit: $fit; bubble shown=$vis; form got '$($box.Text)'; foreground after: $($trail -join ' ')"
        WaitFor { BubbleHidden } 15000 | Out-Null; Pump 3300
        return
    }
    Note "SKIP" "$label no valid case in three tries"
}
# A window handle named for the log, like Fg but for any handle.
function Nm($h) { $b = Bubble; $c = ChatBox; if ($b -and $h -eq $b.H) { "bubble" } elseif ($c -and $h -eq $c.H) { "chatbox" } elseif ($h -eq $formH) { "harness" } elseif ([W]::Pid($h) -eq $proc.Id) { "pet:" + [W]::Title($h) } elseif ($h -eq [IntPtr]::Zero) { "none" } else { "other:" + [W]::Cls($h) } }
# The sampler's changes as text, times relative to $at.
function SampleTrail([long]$at) { $o = @(); for ($k = 0; $k -lt [FgSampler]::Ms.Count; $k++) { $o += ("{0:+0;-0}ms {1}" -f ([FgSampler]::Ms[$k] - $at), (Nm ([FgSampler]::H[$k]))) }; return ($o -join ' ') }
# From the sampler: A, the first moment at or after $from when the form is the foreground (no later than $until); then the first
# change away from the form up to $until (who and when), and when the form had it again.
function Anchor([long]$from, [long]$until) {
    $sMs = @([FgSampler]::Ms.ToArray()); $sH = @([FgSampler]::H.ToArray())
    $a = $null; $iA = -1; $prev = -1
    for ($k = 0; $k -lt $sMs.Count; $k++) { if ($sMs[$k] -le $from) { $prev = $k } }
    if ($prev -ge 0 -and $sH[$prev] -eq $formH) { $a = $from; $iA = $prev }
    else { for ($k = $prev + 1; $k -lt $sMs.Count; $k++) { if ($sMs[$k] -gt $until) { break }; if ($sH[$k] -eq $formH) { $a = $sMs[$k]; $iA = $k; break } } }
    $leave = $null; $who = $null; $back = $null
    if ($null -ne $a) {
        for ($k = $iA + 1; $k -lt $sMs.Count; $k++) {
            if ($sMs[$k] -gt $until) { break }
            if ($sH[$k] -ne $formH) {
                $leave = $sMs[$k]; $who = Nm $sH[$k]
                for ($j = $k + 1; $j -lt $sMs.Count; $j++) { if ($sMs[$j] -gt $until) { break }; if ($sH[$j] -eq $formH) { $back = $sMs[$j]; break } }
                break
            }
        }
    }
    [pscustomobject]@{ A = $a; Leave = $leave; Who = $who; Back = $back }
}
# The reason FormReady failed, from the windows found at the form's positions.
function CoverWhy {
    $n = @($script:covers).Count
    if ($n -eq 0) { return "" }
    $peak = @($script:covers | Where-Object { $_[1] }).Count
    $what = (@($script:covers | ForEach-Object { $_[0] }) | Select-Object -Unique) -join ' | '
    if ($n -ge 4 -and $peak -eq $n) { return "; Peak's windows cover every form position ($n of $n): $what" }
    return "; covered at $n position(s), $peak by Peak's windows: $what"
}
# J and K: a speech line from a poke with the form in front, the foreground sampled continuously from before FormReady through the
# line and 1.8 s after it (plan in fixruns5/PLAN.md). Outcome from the sampler around the fit time: retained, lost, invalid; or SKIP.
function Speech3([string]$label) {
    foreach ($try in 1..3) {
        $tl = "$label try $try"
        if (-not (WaitStill $tl)) { Note "SKIP" "$tl Peak was not still for 1 s (or its window was not found)"; Pump 3300; continue }
        $script:covers = @()
        [FgSampler]::Begin(); Pump 30
        if (-not (FormReady $tl)) { [FgSampler]::Stop(); Note "SKIP" "$tl the form could not be proven in front before the poke$(CoverWhy)"; Pump 3300; continue }
        $t0 = NowMs
        if (-not (SafeClick $tl $false)) { [FgSampler]::Stop(); Note "SKIP" "$tl the poke was not made; trail: $(SampleTrail $t0)"; Pump 3300; continue }
        $tPoked = NowMs   # just after the poke's press: a keyboard taken by that press is not the line's
        $tPress = FormClick
        $from = if ($tPress) { $tPress } else { $tPoked }
        if (-not (WaitFor { [bool](FitLine $t0 "0") } 2500)) {
            [FgSampler]::Stop(); $an = Anchor $from (NowMs)
            $after = if ($null -eq $an.A) { "the form never came to the front after the second press" } elseif ($null -ne $an.Leave) { "after A the form lost the keyboard to $($an.Who) at +$($an.Leave - $an.A) ms from A ($($an.Leave - $tPoked) ms after the poke's press)$(if ($null -ne $an.Back) { ", back at +$($an.Back - $an.A) ms" })" } else { "after A the form kept the keyboard" }
            Note "SKIP" "$tl no speech line within 2.5 s (form pressed again: $(if ($tPress) { 'yes' } else { 'no' })); $after; trail: $(SampleTrail $t0)"; Pump 3300; continue
        }
        $fit = FitLine $t0 "0"; $tFit = [long](($fit -split ' ')[0])
        while ((NowMs) -lt $tFit + 1800) { Pump 20 }
        [FgSampler]::Stop()
        $bub = Bubble; $vis = [bool]($bub -and $bub.Vis); $box.Text = ""
        if ((FgH) -eq $formH) { KeysForm "abc" | Out-Null; Pump 300 }
        $got = $box.Text
        $end = $tFit + 1800
        # the fit line is written after the show, so the judgement is anchored on the form being in front (A), not on the fit time
        $an = Anchor $from $end
        $gapsA = @(); $gapsP = @()
        for ($k = 0; $k -lt [FgSampler]::GapAt.Count; $k++) {
            $ga = [FgSampler]::GapAt[$k]; $gl = [FgSampler]::GapLen[$k]; $txt = "$gl ms ending at $($ga - $tFit) ms from the line"
            if ($ga -ge $t0 -and ($ga - $gl) -le $end) { $gapsP += $txt }
            if ($null -ne $an.A -and $ga -ge $an.A -and ($ga - $gl) -le $end) { $gapsA += $txt }
        }
        $fa = if ($null -ne $an.A) { $tFit - $an.A } else { $null }
        $kind =
            if ($null -eq $an.A -or $an.A -gt $tFit) { "INVALID: the form never came to the front before the line" }
            elseif ($null -ne $an.Leave) { "LOST: $($an.Who) took the keyboard at $($an.Leave - $tFit) ms from the line ($($an.Leave - $tPoked) ms after the poke's press)$(if ($null -ne $an.Back) { "; the form had it again at $($an.Back - $tFit) ms" } else { '; the form did not get it back by +1800 ms' })$(if ($gapsA.Count) { "; gaps from A: $($gapsA -join ', ')" })" }
            elseif ($gapsA.Count -gt 0) { "INVALID: a sampler gap over 32 ms from A to +1800 ms ($($gapsA -join ', '))" }
            elseif ($fa -lt 100) { "INVALID: too close to tell (the form in front only $fa ms before the line)" }
            elseif ($got -ne "abc") { "INVALID: the form stayed in front but 'abc' did not read back ('$got')" }
            else { "RETAINED: the form in front from A through +1800 ms; 'abc' read back" }
        Note "RES" "$tl $kind | F-A $(if ($null -ne $fa) { "$fa ms" } else { 'none' }) | fit $fit | form pressed again: $(if ($tPress) { "$($tPress - $tFit) ms from the line" } else { 'no, the form was not under the cursor' }); bubble shown=$vis; gaps from the poke: $(if ($gapsP.Count) { $gapsP -join ', ' } else { 'none' }); samples $([FgSampler]::Samples) from $([FgSampler]::First - $tFit) to $([FgSampler]::Last - $tFit) ms; trail: $(SampleTrail $tFit)"
        WaitFor { BubbleHidden } 15000 | Out-Null; Pump 3300
        return
    }
    Note "SKIP" "$label no case in three tries"
}
# The chat box of the experiment (not the bubble): a double click opens it in front.
function BoxOpen([string]$label) {
    if (-not (SafeClick $label $true)) { Note "FAIL" "$label not run: the double click was not made"; return }
    $ok = WaitFor { $c = ChatBox; $c -and $c.Vis -and (Fg) -eq "chatbox" } 3000
    $t1 = NowMs
    Check $ok "$label the chat box is shown and in front ($(Fg))"
    $bubbleFit = TraceSince ($t1 - 3000) | Where-Object { $_ -match "fit interactive=1" }
    Check (-not $bubbleFit) "$label no interactive bubble was shown with the box"
    if ((Fg) -eq "chatbox") { Keys "{ESC}" | Out-Null }
    WaitFor { $c = ChatBox; -not ($c -and $c.Vis) } 6000 | Out-Null
    Pump 1500
}

Check ($null -ne (Main)) "Peak's window is shown at start"
switch ($Plan) {
    "A" {
        foreach ($i in 1..3) { Chat "A-esc$i" "esc" }
        foreach ($i in 1..2) { OverSpeech "A-over$i" }
        foreach ($i in 1..2) { ChatRefused "A-front$i" }
        foreach ($i in 1..3) { Speech "A-speech$i" }
    }
    "B" {
        foreach ($i in 1..2) { Chat "B-timeout$i" "wait" }
        Chat "B-before-destroy" "esc"
        $t0 = NowMs
        $gone = WaitFor { [bool](TraceSince $t0 | Where-Object { $_ -match "destroyed after idle" }) } 70000
        Check $gone "B the hidden bubble's window was destroyed after its idle time"
        $t1 = NowMs
        Chat "B-after-destroy" "esc"
        Check ([bool](TraceSince $t1 | Where-Object { $_ -match " made$" })) "B the window was made again for that chat"
    }
    "C" {
        foreach ($i in 1..3) { Speech "C-speech$i" }
        foreach ($i in 1..2) { BoxOpen "C-box$i" }
    }
    "D" {
        foreach ($i in 1..5) { WaitStill "D-esc$i" | Out-Null; Chat "D-esc$i" "esc" }
        foreach ($i in 1..2) { WaitStill "D-timeout$i" | Out-Null; Chat "D-timeout$i" "wait-untyped" }
        WaitStill "D-reopen" | Out-Null; Chat "D-reopen (after the timeouts)" "esc"
        SecondStart "D-second-start"
    }
    "F" {
        $refused = 0; $granted = 0; $none = 0; $n = 0
        while ($n -lt 12 -and $refused -lt 4) {
            $n++
            switch (ClickRefused "F-try$n") { "refused" { $refused++ } "granted" { $granted++ } default { $none++ } }
        }
        Note "INFO" "F attempts ${n}: refused $refused, granted $granted, not a chat $none$(if ($refused -lt 4) { ' (fewer than the 4 refusals aimed at)' })"
    }
    "G" { BoxFirst "G-box" }
    "H" {
        foreach ($i in 1..4) { Shortcut2 "H-shortcut$i" }
        foreach ($i in 1..4) { Speech2 "H-speech$i" }
    }
    "I" { foreach ($i in 1..4) { Speech2 "I-speech$i" } }
    "J" { foreach ($i in 1..4) { Speech3 "J-speech$i" } }
    "K" { foreach ($i in 1..4) { Speech3 "K-speech$i" } }
    "E" {
        foreach ($i in 1..5) { BoxEsc "E-esc$i" }
        SecondStart "E-second-start"
        Shortcut "E-shortcut"
    }
}
Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
Note "INFO" "done: $($script:passes) PASS, $($script:fails) FAIL, $($script:skips) SKIP"
$form.Close()
