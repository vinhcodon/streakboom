# A4 (ADR-0168, ADR-0175, ADR-0186 decision 1): is a typed letter lost while a passive bubble appears? A test-only harness, separate from the product code,
# run on a RELEASE duo build with canned replies (STREAKBOOM_DUO=1, STREAKBOOM_DUO_FAKE=1, STREAKBOOM_PAWS_CHAT=1), no key, no click.
#
# The keys. Every key is a real key-down and key-up sent with SendInput, at a person's rate (-KeyMs). Before EVERY key the harness reads which process owns the
# window in front; a key is sent only if it is the process the stage allows (the harness itself, or the program under test in stage 3). Otherwise the trial
# stops; if the window in front belongs to anyone else, the run stops and is VOID. It never clicks. The keys of the stages are Unicode keys (VK_PACKET), which
# carry the letter itself; stage 1 also types a few diagnostic trials with virtual keys, as the earlier harness did (SendKeys), to see whether the person's
# input method rewrites them (a Vietnamese input method in Telex reads "ss" as a tone mark and its removal: "passive" -> "pasive"). The harness notes only
# whether a known Vietnamese input method is running (yes or no), never its name or any setting, and changes nothing.
#
# Stages, in order; a stage that fails stops the run, because nothing after it can be read:
#   1 harness  no streakboom program running. The test's own window (a small form at the top left, "Streakboom test field") takes the foreground once the
#              person has been idle longer than Windows' foreground lock timeout (read only, as in T3a). The text is typed -Trials1 times into its field and
#              read back. PASS only if every trial arrives whole. Then -Diag trials of "passive" with virtual keys, recorded, not judged.
#   2 bubble   the program is started (solo, Paws not invited, the chat box never opened). The test's field keeps the foreground. -Trials2 trials with
#              Peak's passive bubble made to appear at a random key (`say:peak:<line>` written to the developer command file during the typing) and as many
#              control trials without, in a random order (the seed is logged). Each trial: was the text whole, did the bubble show, did the foreground
#              move. A control trial during which a bubble showed by itself is not counted.
#   3 box      Paws is invited (`type:@paws`); the box takes the keyboard (the product's entry). -Trials3 trials typed into the box's own field while a canned
#              reply arrives in the box (`type:a4 ping` written during the typing: Peak's line goes to the box as a row while it shows, by reading of
#              placeLine at 41d5a9b, so this is the program's own input while a line arrives, not a passive bubble over it), and as many controls. The field
#              is cleared with `draft:` (no key) and read with UI Automation (read only). Enter is never sent.
# Judged per stage: the counts of whole and broken trials with and without the event. The run's exit: 0 every stage ran and was readable; 1 stage 1 failed
# (the harness is not trustworthy: A4 stays open with that reason); 2 VOID (a script error, the idle precondition not met, the field not given the foreground,
# the window in front not the test's or the program's).
#
# -Dry: offline, for the dry run only. No program is started and no key is sent: each letter is posted to the field as its own message (WM_CHAR), the "bubble"
# is a second form of the harness, the "box" a plain field in another process (a4-fakebox.ps1, read with WM_GETTEXT: .NET's UI Automation does not read a plain
# Win32 field without its client-side providers; the real box is read with UI Automation, checked once in the live run against a draft the program put in), and
# the window in front is the harness's by fiat. -Fault makes a dry run go wrong on purpose.
param([string]$Exe = "", [Parameter(Mandatory = $true)][string]$Out,
      [string]$Data = "$env:APPDATA\com.streakboom.duospike",
      [string]$Stages = "1,2,3", [int]$Trials1 = 20, [int]$Diag = 5, [int]$Trials2 = 20, [int]$Trials3 = 20, [int]$KeyMs = 70, [int]$Seed = 0,
      [int]$IdleCapSec = 360, [int]$IdleMarginMs = 10000, [string]$IdleFile = "",
      [switch]$Dry, [ValidateSet("", "dropdouble", "fgother", "bubbleloss", "spont", "boxloss")][string]$Fault = "", [string]$FakeBox = "")
$ErrorActionPreference = "Stop"
if ($Dry -and -not $FakeBox) { $FakeBox = Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) "a4-fakebox.ps1" } # $PSScriptRoot is empty in a default of PowerShell 5.1
New-Item -ItemType Directory -Force $Out | Out-Null
$logFile = Join-Path $Out "a4-log.txt"; "" | Set-Content -Encoding utf8 $logFile
$csv = Join-Path $Out "a4-trials.csv"; "stage,n,kind,method,sent,whole,missing,extra,first_diff,trigger_key,event_seen,front_moved,counted,note" | Set-Content -Encoding utf8 $csv
function NowMs { [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() }
function Note([string]$kind, [string]$text) { $l = "{0} {1,-6} {2}" -f (Get-Date -Format "HH:mm:ss.fff"), $kind, $text; Write-Host $l; Add-Content -Encoding utf8 $logFile $l }
function VoidErr([string]$m) { throw "VOID: $m" }

Add-Type -ReferencedAssemblies System.Windows.Forms, System.Drawing -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;

public class A4Field {
    public Form F; public TextBox T; public IntPtr H, TH;
    readonly ManualResetEvent ready = new ManualResetEvent(false);
    public A4Field(string title, int x, int y, bool activate) {
        var th = new Thread(() => {
            F = new Form { Text = title, StartPosition = FormStartPosition.Manual, Location = new System.Drawing.Point(x, y), Size = new System.Drawing.Size(560, 80),
                           ShowInTaskbar = false, FormBorderStyle = FormBorderStyle.FixedToolWindow };
            if (!activate) F.ShowInTaskbar = false;
            T = new TextBox { Dock = DockStyle.Fill, Multiline = false, MaxLength = 0 };
            F.Controls.Add(T);
            F.Load += (s, e) => { H = F.Handle; TH = T.Handle; ready.Set(); };
            if (activate) Application.Run(F);
            else { F.Opacity = 1; var dummy = F.Handle; H = F.Handle; TH = T.Handle; ready.Set(); Application.Run(); }
        });
        th.SetApartmentState(ApartmentState.STA); th.IsBackground = true; th.Start();
        if (!ready.WaitOne(15000)) throw new Exception("the test's own form did not start");
    }
    public string Text() { return (string)F.Invoke(new Func<string>(() => T.Text)); }
    public void Clear() { F.Invoke(new Action(() => { T.Text = ""; T.Focus(); })); }
    public void FocusField() { F.Invoke(new Action(() => T.Focus())); }
    public void ShowNoActivate(bool on) { F.Invoke(new Action(() => { if (on) A4.ShowWindow(H, 4); else A4.ShowWindow(H, 0); })); }
    public bool IsShown() { return (bool)F.Invoke(new Func<bool>(() => A4.IsWindowVisible(H))); }
    public void Post(char c) { A4.PostMessageW(TH, 0x0102, (IntPtr)c, IntPtr.Zero); }
    public void Close() { try { F.Invoke(new Action(() => { F.Close(); Application.ExitThread(); })); } catch { } }
}

public class A4Result { public int Sent; public string Stop = ""; public bool Seen; public bool FrontMoved; public long TriggerMs = -1; }

public static class A4 {
    [StructLayout(LayoutKind.Sequential)] struct KEYBDINPUT { public ushort wVk; public ushort wScan; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
    [StructLayout(LayoutKind.Sequential)] struct MOUSEINPUT { public int dx; public int dy; public uint mouseData; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
    [StructLayout(LayoutKind.Explicit)] struct UNION { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
    [StructLayout(LayoutKind.Sequential)] struct INPUT { public uint type; public UNION u; }
    [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint n, INPUT[] i, int size);
    [DllImport("user32.dll")] static extern short VkKeyScanW(char c);
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
    [DllImport("user32.dll")] public static extern bool PostMessageW(IntPtr h, uint m, IntPtr w, IntPtr l);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr SendMessageW(IntPtr h, uint m, IntPtr w, string l);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr SendMessageW(IntPtr h, uint m, IntPtr w, StringBuilder l);
    /// The dry run's box: its field's text (WM_GETTEXT; the real box is read with UI Automation).
    public static string GetText(IntPtr h) { var b = new StringBuilder(4096); SendMessageW(h, 0x000D, (IntPtr)4096, b); return b.ToString(); }
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowTextW(IntPtr h, StringBuilder s, int n);
    delegate bool EnumProc(IntPtr h, IntPtr l);
    [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr l);
    [DllImport("winmm.dll")] static extern uint timeBeginPeriod(uint p);

    public static uint FakeFrontPid = 0;      // the dry run: the window in front is this process's (0: read the real one)
    public static int FakeOtherAtKey = -1;    // the dry run: from this key of the next trial on, someone else is in front
    public static uint PidOf(IntPtr h) { uint p; GetWindowThreadProcessId(h, out p); return p; }
    public static uint FrontPid() { return FakeFrontPid != 0 ? FakeFrontPid : PidOf(GetForegroundWindow()); }

    static INPUT Key(ushort vk, ushort scan, uint flags) { var i = new INPUT { type = 1 }; i.u.ki = new KEYBDINPUT { wVk = vk, wScan = scan, dwFlags = flags }; return i; }
    public static bool KeyUnicode(char c) {
        var a = new[] { Key(0, c, 4), Key(0, c, 4 | 2) }; // KEYEVENTF_UNICODE, then with KEYEVENTF_KEYUP
        return SendInput(2, a, Marshal.SizeOf(typeof(INPUT))) == 2;
    }
    public static bool KeyVirtual(char c) {
        short v = VkKeyScanW(c); if (v == -1) return false;
        ushort vk = (ushort)(v & 0xff); bool shift = ((v >> 8) & 1) != 0;
        var l = new List<INPUT>();
        if (shift) l.Add(Key(0x10, 0, 0));
        l.Add(Key(vk, 0, 0)); l.Add(Key(vk, 0, 2));
        if (shift) l.Add(Key(0x10, 0, 2));
        return SendInput((uint)l.Count, l.ToArray(), Marshal.SizeOf(typeof(INPUT))) == l.Count;
    }
    /// A visible top-level window of process `pid` whose title is `title` (read only; the title is compared here and never written anywhere).
    public static bool Visible(uint pid, string title) {
        bool found = false;
        EnumWindows((h, l) => {
            if (PidOf(h) != pid || !IsWindowVisible(h)) return true;
            var s = new StringBuilder(256); GetWindowTextW(h, s, 256);
            if (s.ToString() == title) { found = true; return false; }
            return true;
        }, IntPtr.Zero);
        return found;
    }
    public static IntPtr Find(uint pid, string title) {
        IntPtr r = IntPtr.Zero;
        EnumWindows((h, l) => {
            if (PidOf(h) != pid) return true;
            var s = new StringBuilder(256); GetWindowTextW(h, s, 256);
            if (s.ToString() == title) { r = h; return false; }
            return true;
        }, IntPtr.Zero);
        return r;
    }
    /// One trial: `text` typed key by key every `ms`. Before each key the window in front must belong to `allowed`; if it belongs to `program` instead, the
    /// trial stops ("front:program", a finding); anyone else stops it as "front:other" (the run is VOID). At key `trig` (or never, -1) `trigger` runs.
    /// `watch` reports whether the event is visible (a bubble shown); read before every key and for `after` ms after the last one.
    public static A4Result Type(string text, int ms, bool unicode, uint allowed, uint program, int trig, Action trigger, Func<bool> watch, int after,
                                IntPtr post, int dropAt) {
        timeBeginPeriod(1);
        var r = new A4Result();
        for (int i = 0; i < text.Length; i++) {
            if (i == trig && trigger != null) { r.TriggerMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(); trigger(); }
            if (watch != null && watch()) r.Seen = true;
            uint front = (FakeOtherAtKey >= 0 && i >= FakeOtherAtKey) ? 4 : FrontPid();
            if (front != allowed) {
                r.FrontMoved = true;
                r.Stop = (program != 0 && front == program) ? "front:program" : "front:other";
                FakeOtherAtKey = -1;
                return r;
            }
            if (post != IntPtr.Zero) { if (i != dropAt) PostMessageW(post, 0x0102, (IntPtr)text[i], IntPtr.Zero); }
            else if (!(unicode ? KeyUnicode(text[i]) : KeyVirtual(text[i]))) { r.Stop = "sendinput"; return r; }
            r.Sent++;
            Thread.Sleep(ms);
        }
        FakeOtherAtKey = -1;
        long end = Environment.TickCount + after;
        while (Environment.TickCount < end) { if (watch != null && watch()) r.Seen = true; Thread.Sleep(50); }
        return r;
    }
}
'@
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes

# ---------------------------------------------------------------- reading only: idle time and the lock timeout (as in T3a's harness)
$script:idleFirst = $null
function IdleNow {
  if ($IdleFile) {
    $v = @((Get-Content $IdleFile -TotalCount 1).Trim() -split '\s+' | ForEach-Object { [long]$_ })
    if ($null -eq $script:idleFirst) { $script:idleFirst = NowMs }
    $idle = if ($v[0] -lt 0) { 0 } else { $v[0] + (NowMs) - $script:idleFirst }
    return [pscustomobject]@{ idle = [long]$idle; timeout = [long]$v[1] }
  }
  if (-not ("A4Idle.Idle" -as [type])) {
    Add-Type -Namespace A4Idle -Name Idle -MemberDefinition @'
[StructLayout(LayoutKind.Sequential)] public struct LII { public uint cbSize; public uint dwTime; }
[DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LII i);
[DllImport("kernel32.dll")] static extern uint GetTickCount();
[DllImport("user32.dll")] static extern bool SystemParametersInfo(uint a, uint b, ref uint c, uint d);
public static long IdleMs() { LII i = new LII(); i.cbSize = (uint)Marshal.SizeOf(i); if (!GetLastInputInfo(ref i)) return -1; return unchecked(GetTickCount() - i.dwTime); }
public static long LockMs() { uint v = 0; if (!SystemParametersInfo(0x2000, 0, ref v, 0)) return -1; return v; }
'@
  }
  $idle = [A4Idle.Idle]::IdleMs(); $lock = [A4Idle.Idle]::LockMs()
  if ($idle -lt 0 -or $lock -lt 0) { VoidErr "the idle time or the foreground lock timeout could not be read" }
  return [pscustomobject]@{ idle = [long]$idle; timeout = [long]$lock }
}
function WaitIdle {
  $start = Get-Date; $s = IdleNow; $need = $s.timeout + $IdleMarginMs
  Note "INFO" ("idle precondition: {0} ms without input, the foreground lock timeout {1} ms, needed {2} ms (at most {3} s of waiting)" -f $s.idle, $s.timeout, $need, $IdleCapSec)
  while ($s.idle -lt $need) {
    if (((Get-Date) - $start).TotalSeconds -ge $IdleCapSec) { VoidErr ("the person was not idle long enough within {0} s: the test's field could not take the foreground" -f $IdleCapSec) }
    Start-Sleep -Milliseconds 500; $s = IdleNow
  }
  Note "INFO" ("idle precondition met: {0} ms without input after {1:N0} s of waiting" -f $s.idle, ((Get-Date) - $start).TotalSeconds)
}
# a known Vietnamese input method running: yes or no (process names compared here, never written)
function ImeRunning { if ($Dry) { return "not read (dry run)" }; $n = @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -match '^(unikey|unikeynt|evkey|evkey64|openkey|vietkey)' }).Count; if ($n -gt 0) { "yes" } else { "no" } }

# ---------------------------------------------------------------- the program's command file and log (as in T3a's harness)
function Cmd([string]$command) {
  if ($Dry) { Note "INFO" "dry: would send $command"; return NowMs }
  $f = Join-Path $Data "duo-cmd.txt"; $sent = NowMs
  Set-Content -Path $f -Value $command -Encoding ascii
  $end = (Get-Date).AddMilliseconds(3000); while ((Test-Path $f) -and (Get-Date) -lt $end) { Start-Sleep -Milliseconds 30 }
  if (Test-Path $f) { VoidErr "the program did not read the command '$command' within 3 s" }
  Note "INFO" "sent $command"; return $sent
}
# written during the typing, without waiting (the program reads it on its own); checked after the trial
function CmdNoWait([string]$command) { [System.IO.File]::WriteAllText((Join-Path $Data "duo-cmd.txt"), $command, [System.Text.Encoding]::ASCII) }
function CmdConsumed { $f = Join-Path $Data "duo-cmd.txt"; $end = (Get-Date).AddMilliseconds(3000); while ((Test-Path $f) -and (Get-Date) -lt $end) { Start-Sleep -Milliseconds 30 }; -not (Test-Path $f) }
function Lines { @(Get-Content (Join-Path $Data "duo-log.txt") -Encoding utf8 -ErrorAction SilentlyContinue | ForEach-Object { if ($_ -match '^(\d{13}) (.*)$') { $ms = [long]$matches[1]; if ($ms -ge $runStart) { [pscustomobject]@{ ms = $ms; t = $matches[2] } } } }) }
function WaitLine([long]$after, [string]$pattern, [int]$ms) { $end = (Get-Date).AddMilliseconds($ms); while ((Get-Date) -lt $end) { $l = @(Lines | Where-Object { $_.ms -ge $after -and $_.t -match $pattern }) | Select-Object -First 1; if ($l) { return $l }; Start-Sleep -Milliseconds 100 }; $null }

# ---------------------------------------------------------------- comparing what was typed with what arrived
function Compare-Typed([string]$want, [string]$got) {
  $i = 0; while ($i -lt $want.Length -and $i -lt $got.Length -and $want[$i] -eq $got[$i]) { $i++ }
  [pscustomobject]@{ whole = ($want -ceq $got); missing = [math]::Max(0, $want.Length - $got.Length); extra = [math]::Max(0, $got.Length - $want.Length); first = $(if ($want -ceq $got) { -1 } else { $i }) }
}
function Row($stage, $n, $kind, $method, $sent, $cmp, $trig, $seen, $moved, $counted, $note) {
  Add-Content -Encoding utf8 $csv ("{0},{1},{2},{3},{4},{5},{6},{7},{8},{9},{10},{11},{12},{13}" -f $stage, $n, $kind, $method, $sent, $cmp.whole, $cmp.missing, $cmp.extra, $cmp.first, $trig, $seen, $moved, $counted, ($note -replace ',', ';'))
}

# the text: lower-case words with doubled letters, a space between them, no Enter; about 110 characters
$Text = "passive committee balloon coffee bookkeeper address letters glass spoon sheep apple success mississippi hello"
if ($Seed -eq 0) { $Seed = [int]((NowMs) % 100000) + 1 }
$rng = [System.Random]::new($Seed)
$list = @($Stages -split "," | ForEach-Object { [int]$_.Trim() })
$summary = [ordered]@{}
$code = 0; $script:proc = $null; $field = $null; $fakeBubble = $null; $script:fakeBoxProc = $null
$runStart = NowMs
$me = [uint32]$PID
Note "INFO" ("A4 harness; stages {0}; seed {1}; key every {2} ms; {3}" -f ($list -join ","), $Seed, $KeyMs, $(if ($Dry) { "DRY RUN (no key sent, no program started)" } else { "exe sha256 " + (Get-FileHash $Exe -Algorithm SHA256).Hash }))
Note "INFO" ("a known Vietnamese input method is running: {0}" -f (ImeRunning))
if ($Dry) { [A4]::FakeFrontPid = $me }
try {
  if (-not $Dry -and (Get-Process streakboom* -ErrorAction SilentlyContinue)) { VoidErr "a streakboom program is running: not touching it" }
  if (-not $Dry -and -not (Test-Path (Join-Path $Data "pet.json"))) { VoidErr "no test data in $Data" }
  # the test's own field; it takes the foreground once the person is idle (Windows lets a background process do so only then)
  WaitIdle
  $field = [A4Field]::new("Streakboom test field", 8, 8, (-not $Dry)) # the dry run never takes the foreground: its windows are shown without it
  if ($Dry) { $field.ShowNoActivate($true) }
  if (-not $Dry) {
    [void][A4]::SetForegroundWindow($field.H); Start-Sleep -Milliseconds 400; $field.FocusField()
    if ([A4]::FrontPid() -ne $me) { VoidErr "Windows did not give the test's own field the foreground; no key was sent" }
  }
  Note "INFO" "the test's own field is up and in front"
  $postTo = $(if ($Dry) { $field.TH } else { [IntPtr]::Zero })

  # ---------------- stage 1: the harness alone
  if ($list -contains 1) {
    Note "STAGE" "1: the harness alone, no streakboom program running"
    $ok = 0
    for ($n = 1; $n -le $Trials1; $n++) {
      $field.Clear(); Start-Sleep -Milliseconds 300
      $drop = -1
      if ($Fault -eq "dropdouble" -and $n -eq 3) { $drop = 2 }          # "passive" loses its second s
      $r = [A4]::Type($Text, $KeyMs, $true, $me, 0, -1, $null, $null, 300, $postTo, $drop)
      if ($r.Stop -eq "front:other") { VoidErr "stage 1 trial ${n}: the window in front was not the test's; typing stopped before the next key" }
      Start-Sleep -Milliseconds 300
      $cmp = Compare-Typed $Text ($field.Text())
      if ($cmp.whole) { $ok++ }
      Row 1 $n "harness" "unicode" $r.Sent $cmp -1 $false $r.FrontMoved $true $(if ($cmp.whole) { "" } else { "got: " + $field.Text() })
    }
    $summary["stage 1"] = "$ok of $Trials1 whole (unicode keys)"
    $dok = 0
    for ($n = 1; $n -le $Diag; $n++) {
      $field.Clear(); Start-Sleep -Milliseconds 300
      $r = [A4]::Type("passive", $KeyMs, $false, $me, 0, -1, $null, $null, 300, $postTo, $(if ($Dry -and $Fault -eq "") { -1 } else { -1 }))
      if ($r.Stop -eq "front:other") { VoidErr "stage 1 diagnostic ${n}: the window in front was not the test's" }
      Start-Sleep -Milliseconds 300
      $got = $field.Text(); $cmp = Compare-Typed "passive" $got
      if ($cmp.whole) { $dok++ }
      Row 1 $n "diagnostic" "virtual" $r.Sent $cmp -1 $false $r.FrontMoved $false "got: $got"
    }
    $summary["stage 1 diagnostic"] = "$dok of $Diag whole (virtual keys, as the earlier harness; not judged)"
    Note "RESULT" ("stage 1: {0}; diagnostic: {1}" -f $summary["stage 1"], $summary["stage 1 diagnostic"])
    if ($ok -ne $Trials1) { $code = 1; Note "FAIL" "stage 1: the harness did not deliver every text whole; nothing after it can be read; A4 stays open with this reason"; throw "stop" }
    Note "PASS" "stage 1: the harness delivers the text whole, $Trials1 of $Trials1"
  }

  # ---------------- the program (stages 2 and 3)
  if ($list -contains 2 -or $list -contains 3) {
    if ($Dry) {
      $progPid = $me
      $fakeBubble = [A4Field]::new("A4 dry bubble", 600, 8, $false)
      # the dry run's box is a form in another process (UI Automation does not read a window of its own process reliably), as the program's box is
      $hf = Join-Path $Out "fakebox-hwnd.txt"; Remove-Item $hf -ErrorAction SilentlyContinue
      $script:fakeBoxProc = Start-Process powershell -WindowStyle Hidden -PassThru -ArgumentList @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "`"$FakeBox`"", "-HwndFile", "`"$hf`"")
      $end = (Get-Date).AddSeconds(20); while (-not (Test-Path $hf) -and (Get-Date) -lt $end) { Start-Sleep -Milliseconds 200 }
      $v = @(if (Test-Path $hf) { (Get-Content $hf -TotalCount 1).Trim() -split ' ' } else { @() })
      if ($v.Count -ne 2) { VoidErr "the dry run's box did not start" }
      $fakeBoxH = [IntPtr][int64]$v[0]; $fakeBoxEdit = [IntPtr][int64]$v[1]
    } else {
      Remove-Item (Join-Path $Data "duo-log.txt"), (Join-Path $Data "duo.json"), (Join-Path $Data "duo-cmd.txt"), (Join-Path $Data "duo-dump.txt") -ErrorAction SilentlyContinue
      $env:STREAKBOOM_DUO = "1"; $env:STREAKBOOM_DUO_FAKE = "1"; $env:STREAKBOOM_PAWS_CHAT = "1"
      $script:proc = Start-Process $Exe -PassThru; $progPid = [uint32]$script:proc.Id
      Note "INFO" "started the program, pid $progPid"
      Start-Sleep 9
      if ([A4]::FrontPid() -ne $me) { [void][A4]::SetForegroundWindow($field.H); Start-Sleep -Milliseconds 400; $field.FocusField() }
      if ([A4]::FrontPid() -ne $me) { VoidErr "after the program started the test's field could not take the foreground back" }
    }
  }

  # ---------------- stage 2: Peak's passive bubble over typing in the test's own field
  if ($list -contains 2) {
    Note "STAGE" "2: Peak's passive bubble appearing while the test's own field is typed in"
    $kinds = @(@("bubble") * $Trials2 + @("control") * $Trials2) | Sort-Object { $rng.Next() }
    $tally = @{ bubble = @(0, 0); control = @(0, 0); moved = 0; spont = 0; unseen = 0 }
    $watch = if ($Dry) { [Func[bool]] { $fakeBubble.IsShown() } } else { [Func[bool]] { [A4]::Visible($progPid, "Streakboom bubble") } }
    $n = 0
    foreach ($k in $kinds) {
      $n++
      $field.Clear(); Start-Sleep -Milliseconds 300
      $front = [A4]::FrontPid()
      if ($front -ne $me) {
        if ($front -ne $progPid) { VoidErr "stage 2 trial ${n}: the window in front is neither the test's nor the program's" }
        [void][A4]::SetForegroundWindow($field.H); Start-Sleep -Milliseconds 300; $field.FocusField() # the program's bubble took it: the test's field takes it back
        if ([A4]::FrontPid() -ne $me) { VoidErr "stage 2 trial ${n}: the test's field could not take the foreground back" }
      }
      $trig = -1; $act = $null; $drop = -1
      if ($k -eq "bubble") {
        $trig = $rng.Next(15, 70)
        $act = if ($Dry) { [Action] { $fakeBubble.ShowNoActivate($true) } } else { [Action] { CmdNoWait "say:peak:A4 check $n" } }
        if ($Dry -and $Fault -eq "bubbleloss") { $drop = $trig + 2 }
      } elseif ($Dry -and $Fault -eq "spont" -and $n -le 4) { $trig = 10; $act = [Action] { $fakeBubble.ShowNoActivate($true) } }
      if ($Dry -and $Fault -eq "fgother" -and $n -eq 3) { [A4]::FakeOtherAtKey = 20 }
      $r = [A4]::Type($Text, $KeyMs, $true, $me, $progPid, $trig, $act, $watch, 2500, $postTo, $drop)
      if ($r.Stop -eq "front:other") { VoidErr "stage 2 trial ${n}: the window in front was neither the test's nor the program's; typing stopped" }
      if ($act -and -not $Dry -and -not (CmdConsumed)) { VoidErr "stage 2 trial ${n}: the program did not read the command" }
      Start-Sleep -Milliseconds 300
      $got = $field.Text(); $cmp = Compare-Typed $Text $got
      if ($Dry) { $fakeBubble.ShowNoActivate($false) } else { $end = (Get-Date).AddSeconds(15); while ((& $watch) -and (Get-Date) -lt $end) { Start-Sleep -Milliseconds 200 } }
      $counted = $true; $note = ""
      if ($r.Stop -eq "front:program") { $tally.moved++; $note = "the program's window took the foreground during the trial" }
      if ($k -eq "control" -and $r.Seen) { $counted = $false; $tally.spont++; $note = "a bubble showed by itself: not counted" }
      if ($k -eq "bubble" -and -not $r.Seen) { $counted = $false; $tally.unseen++; $note = "the bubble was not seen: not counted" }
      if ($counted) { if ($cmp.whole) { $tally[$k][0]++ } else { $tally[$k][1]++ } }
      Row 2 $n $k "unicode" $r.Sent $cmp $trig $r.Seen $r.FrontMoved $counted $(if ($cmp.whole) { $note } else { ("$note got: $got").Trim() })
    }
    $summary["stage 2"] = ("with the bubble {0} whole, {1} broken; without {2} whole, {3} broken; the program's window took the foreground {4} times; not counted: {5} spontaneous bubbles, {6} bubbles not seen" -f $tally.bubble[0], $tally.bubble[1], $tally.control[0], $tally.control[1], $tally.moved, $tally.spont, $tally.unseen)
    Note "RESULT" "stage 2: $($summary['stage 2'])"
  }

  # ---------------- stage 3: the program's own input (the box's field) while a line arrives
  if ($list -contains 3) {
    Note "STAGE" "3: the box's own field typed in while a canned reply arrives in the box"
    if ($Dry) {
      $boxH = $fakeBoxH; $boxPid = $me
    } else {
      $t = Cmd "type:@paws"
      $c = WaitLine $t '^entry g=\d+: committed' 10000
      $f = WaitLine $t '^entry g=\d+: (the box shown and focused at the commit|not focused)' 10000
      if (-not $c) { VoidErr "stage 3: Paws did not join (no commit in 10 s)" }
      if (-not $f -or $f.t -match 'not focused') { VoidErr "stage 3: the box was not given the keyboard at the entry" }
      [void](WaitLine $c.ms '^box hold false' 20000); Start-Sleep -Milliseconds 500
      $boxPid = $progPid
      $boxH = [A4]::Find($progPid, "Streakboom chat")
      if ($boxH -eq [IntPtr]::Zero) { VoidErr "stage 3: the box's window was not found" }
      if ([A4]::FrontPid() -ne $progPid) { VoidErr "stage 3: the box is not in front after the entry" }
    }
    # the field, read with UI Automation (read only)
    function BoxText {
      if ($Dry) { return [A4]::GetText($fakeBoxEdit) }
      $root = [System.Windows.Automation.AutomationElement]::FromHandle($boxH)
      $cond = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Edit)
      $e = $root.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $cond)
      if (-not $e) { VoidErr "stage 3: the box's field could not be read" }
      $vp = $null
      if (-not $e.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern, [ref]$vp)) { VoidErr "stage 3: the box's field has no value to read" }
      $vp.Current.Value
    }
    # the reading is checked once before the trials: a draft put in by the program itself must read back exactly (no key)
    if (-not $Dry) {
      [void](Cmd "draft:a4 reading check"); Start-Sleep -Milliseconds 500
      $probe = BoxText
      if ($probe -ne "a4 reading check") { VoidErr "stage 3: the box's field did not read back the draft the program put in (UI Automation)" }
      Note "INFO" "stage 3: the box's field reads back a draft put in by the program"
    }
    $kinds = @(@("line") * $Trials3 + @("control") * $Trials3) | Sort-Object { $rng.Next() }
    $tally = @{ line = @(0, 0); control = @(0, 0); moved = 0; spont = 0 }
    $postBox = $(if ($Dry) { $fakeBoxEdit } else { [IntPtr]::Zero })
    $n = 0
    foreach ($k in $kinds) {
      $n++
      if ($Dry) { [void][A4]::SendMessageW($fakeBoxEdit, 0x000C, [IntPtr]::Zero, "") } else { [void](Cmd "draft:") }
      Start-Sleep -Milliseconds 400
      $t0 = NowMs; $trig = -1; $act = $null; $drop = -1
      if ($k -eq "line") {
        $trig = $rng.Next(15, 70)
        $act = if ($Dry) { [Action] { } } else { [Action] { CmdNoWait "type:a4 ping $n" } }
        if ($Dry -and $Fault -eq "boxloss") { $drop = $trig + 1 }
      }
      $r = [A4]::Type($Text, $KeyMs, $true, $boxPid, 0, $trig, $act, $null, 300, $postBox, $drop)
      if ($r.Stop -eq "front:other") { VoidErr "stage 3 trial ${n}: the window in front was not the program's; typing stopped" }
      if ($act -and -not $Dry -and -not (CmdConsumed)) { VoidErr "stage 3 trial ${n}: the program did not read the command" }
      Start-Sleep -Milliseconds 600
      $got = BoxText; $cmp = Compare-Typed $Text $got
      $counted = $true; $note = ""
      if (-not $Dry) {
        $arrived = @(Lines | Where-Object { $_.ms -ge $t0 -and $_.t -match '^line ' }).Count
        if ($k -eq "control" -and $arrived -gt 0) { $counted = $false; $tally.spont++; $note = "a line arrived by itself: not counted" }
        if ($k -eq "line" -and $arrived -eq 0) { $counted = $false; $note = "no line arrived during the trial: not counted" }
        if ($k -eq "line") { [void](WaitLine $t0 '^box hold false' 15000) } # the reply and its read beat are over before the next trial
      }
      if ($counted) { if ($cmp.whole) { $tally[$k][0]++ } else { $tally[$k][1]++ } }
      Row 3 $n $k "unicode" $r.Sent $cmp $trig "" $r.FrontMoved $counted $(if ($cmp.whole) { $note } else { ("$note got: $got").Trim() })
    }
    $summary["stage 3"] = ("with a line arriving {0} whole, {1} broken; without {2} whole, {3} broken; not counted: {4} lines that came by themselves" -f $tally.line[0], $tally.line[1], $tally.control[0], $tally.control[1], $tally.spont)
    Note "RESULT" "stage 3: $($summary['stage 3'])"
    if (-not $Dry) { [void](Cmd "draft:") }
  }
} catch {
  $m = $_.Exception.Message
  if ($m -like "VOID: *") { $code = 2; Note "VOID" $m.Substring(6) }
  elseif ($m -ne "stop") { $code = 2; Note "VOID" ("script error: " + $m) }
} finally {
  if ($field) { $field.Close() }; if ($fakeBubble) { $fakeBubble.Close() }; if ($script:fakeBoxProc) { Stop-Process -Id $script:fakeBoxProc.Id -Force -ErrorAction SilentlyContinue }
  if ($script:proc) { Stop-Process -Id $script:proc.Id -Force -ErrorAction SilentlyContinue; Note "INFO" "stopped pid $($script:proc.Id)" }
}
foreach ($k in $summary.Keys) { Note "SUMMARY" "${k}: $($summary[$k])" }
Note "INFO" ("done: exit {0} (0 every stage ran and was readable, 1 stage 1 failed, 2 VOID)" -f $code)
exit $code
