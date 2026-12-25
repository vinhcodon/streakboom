# The invitation step of the release check (C1 c1-c3-live-71 point 4, V-255; docs/plans/release-check.md). Dot-source this file. In a build with no variable
# set it opens Peak's own input, types an invitation, sees the group chat open, sends one message, and reads the chat for a canned reply. The connection watch
# runs on its own thread meanwhile (release-probe.ps1), and the provider guard refuses the request.
# Input rules (the author's rule: scripts touch only the program under test's own windows):
#   - one double click, on Peak's own window, only if the point is on the primary screen (the absolute click maps to it alone) and the window under that
#     point belongs to the program; nothing else is ever clicked;
#   - before every key, the window in front must belong to the program's main process, and the focused element must be a text field of a process in the
#     program's own job (WebView2's content runs in msedgewebview2.exe; other programs run it too, so the name never decides: membership of the job the
#     program was started into does, read live with IsProcessInJob), not a password field and not named like a key field; otherwise the step stops at
#     once, VOID;
#   - a second window titled "Streakboom" (Settings, where the shared key can be changed) stops the step at once, VOID;
#   - what was typed is read back from the field before Enter; a mismatch stops the step, VOID (Enter is not sent).
# It never opens Settings or the brain card, never types a key, and reads only the program's own windows (UI Automation, read only).

Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
if (-not ("ReleaseInvite.Win" -as [type])) {
  Add-Type -TypeDefinition @'
using System; using System.Collections.Generic; using System.Runtime.InteropServices; using System.Text;
namespace ReleaseInvite {
  public static class Win {
    public delegate bool EnumProc(IntPtr h, IntPtr l);
    [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr l);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(POINT p);
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint flags);
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
    [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint n, INPUT[] i, int size);
    [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
    [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
    [StructLayout(LayoutKind.Sequential)] struct MOUSEINPUT { public int dx, dy; public uint data, flags, time; public IntPtr extra; }
    [StructLayout(LayoutKind.Sequential)] struct KEYBDINPUT { public ushort vk, scan; public uint flags, time; public IntPtr extra; }
    [StructLayout(LayoutKind.Explicit)] struct UNION { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
    [StructLayout(LayoutKind.Sequential)] struct INPUT { public uint type; public UNION u; }
    public static uint PidOf(IntPtr h) { uint p; GetWindowThreadProcessId(h, out p); return p; }
    public static uint ForegroundPid() { return PidOf(GetForegroundWindow()); }
    public static uint PidAt(int x, int y) { var p = new POINT { X = x, Y = y }; IntPtr h = WindowFromPoint(p); return h == IntPtr.Zero ? 0 : PidOf(GetAncestor(h, 2)); }
    // visible top-level windows of the process: handle, title, left, top, width, height
    public static List<object[]> Top(uint pid) {
      var o = new List<object[]>();
      EnumWindows((h, l) => {
        if (PidOf(h) == pid && IsWindowVisible(h)) {
          var sb = new StringBuilder(256); GetWindowText(h, sb, 256); RECT r; GetWindowRect(h, out r);
          o.Add(new object[] { h, sb.ToString(), r.L, r.T, r.R - r.L, r.B - r.T });
        }
        return true;
      }, IntPtr.Zero);
      return o;
    }
    public static void Click(int x, int y, int times) {
      var w = System.Windows.Forms.Screen.PrimaryScreen.Bounds;
      for (int k = 0; k < times; k++) {
        var i = new INPUT[2];
        for (int j = 0; j < 2; j++) {
          i[j].type = 0; i[j].u.mi.dx = (int)((x * 65535L) / (w.Width - 1)); i[j].u.mi.dy = (int)((y * 65535L) / (w.Height - 1));
          i[j].u.mi.flags = 0x8000u | 0x0001u | (j == 0 ? 0x0002u : 0x0004u); // absolute, move, left down / left up
        }
        SendInput(2, i, Marshal.SizeOf(typeof(INPUT))); System.Threading.Thread.Sleep(60);
      }
    }
    // one character as a Unicode key (VK_PACKET), down and up
    public static void Char(char c) {
      var i = new INPUT[2];
      for (int j = 0; j < 2; j++) { i[j].type = 1; i[j].u.ki.scan = c; i[j].u.ki.flags = 0x0004u | (j == 1 ? 0x0002u : 0u); }
      SendInput(2, i, Marshal.SizeOf(typeof(INPUT)));
    }
    public static void Enter() {
      var i = new INPUT[2];
      for (int j = 0; j < 2; j++) { i[j].type = 1; i[j].u.ki.vk = 0x0D; i[j].u.ki.flags = j == 1 ? 0x0002u : 0u; }
      SendInput(2, i, Marshal.SizeOf(typeof(INPUT)));
    }
  }
}
'@ -ReferencedAssemblies System.Windows.Forms, System.Drawing
}
[void][ReleaseInvite.Win]::SetProcessDPIAware()

# The canned replies of the test build (+page.svelte fakeReply, delivery.ts fakeSoloReply): none may appear in a build that is not the test build.
$script:CannedLines = @("Fine, as usual", "Duty is done", "the cushion is in perfect order", "Splendid, as always", "Shall I fetch the ball", "The cushion is in perfect order")

# The absolute click (SendInput, MOUSEEVENTF_ABSOLUTE without VIRTUALDESK) maps to the primary screen only: a point outside it would land elsewhere.
function Test-PointOnScreen([int]$X, [int]$Y, $Bounds) { $X -ge $Bounds.Left -and $X -lt $Bounds.Right -and $Y -ge $Bounds.Top -and $Y -lt $Bounds.Bottom }
# A process of the program: the main process, or a process in the program's job (children inherit it; a process that broke away is not counted).
function Test-OwnProcess([int]$Pid2, [int]$ProcessId, [IntPtr]$Job) {
  if ($Pid2 -eq $ProcessId) { return $true }
  if ($Job -eq [IntPtr]::Zero -or $Pid2 -le 0) { return $false }
  [PerfJob]::InJob($Pid2, $Job) -eq 1
}
function Get-OwnWindows([int]$ProcessId) {
  @([ReleaseInvite.Win]::Top([uint32]$ProcessId) | ForEach-Object { [pscustomobject]@{ h = $_[0]; title = $_[1]; x = $_[2]; y = $_[3]; w = $_[4]; h2 = $_[5] } })
}
# The guard of every input: the program's own window in front, a focused text field of the program that is not a password or key field, no Settings window.
function Test-InputSafe([int]$ProcessId, [IntPtr]$Job) {
  $wins = Get-OwnWindows $ProcessId
  if (@($wins | Where-Object { $_.title -eq "Streakboom" }).Count -gt 1) { return "a second window titled Streakboom is open (Settings): stopped" }
  if ([ReleaseInvite.Win]::ForegroundPid() -ne $ProcessId) { return "the window in front is not the program's (pid $([ReleaseInvite.Win]::ForegroundPid())): stopped" }
  $f = [Windows.Automation.AutomationElement]::FocusedElement
  if (-not $f -or -not (Test-OwnProcess $f.Current.ProcessId $ProcessId $Job)) { return "the focused element belongs to pid $(if ($f) { $f.Current.ProcessId }), not to the program's job: stopped" }
  $ct = $f.Current.ControlType
  if ($ct -ne [Windows.Automation.ControlType]::Edit -and $ct -ne [Windows.Automation.ControlType]::Document) { return "the focused element is a $($ct.ProgrammaticName), not a text field: stopped" }
  if ($f.Current.IsPassword -or $f.Current.Name -match '(?i)key|kh\u00f3a|khoa|\u30ad\u30fc|api|token') { return "the focused field looks like a key field ('$($f.Current.Name)'): stopped" }
  ""
}
function Get-FocusedValue {
  $f = [Windows.Automation.AutomationElement]::FocusedElement
  try { ($f.GetCurrentPattern([Windows.Automation.ValuePattern]::Pattern)).Current.Value } catch { "" }
}
# Types the text one key at a time with the guard before each, reads it back, then sends Enter. Returns "" on success or why it stopped.
function Send-OwnText([int]$ProcessId, [IntPtr]$Job, [string]$Text, [int]$KeyMs = 60) {
  foreach ($c in $Text.ToCharArray()) {
    $why = Test-InputSafe $ProcessId $Job; if ($why) { return $why }
    [ReleaseInvite.Win]::Char($c); Start-Sleep -Milliseconds $KeyMs
  }
  Start-Sleep -Milliseconds 200
  $v = Get-FocusedValue
  if ($v.Trim() -ne $Text) { return "the field reads '$v', not what was typed: Enter not sent" }
  $why = Test-InputSafe $ProcessId $Job; if ($why) { return $why }
  [ReleaseInvite.Win]::Enter(); ""
}
function Wait-Until([scriptblock]$Cond, [double]$Sec) { $t = [DateTime]::UtcNow; while (([DateTime]::UtcNow - $t).TotalSeconds -lt $Sec) { $r = & $Cond; if ($r) { return $r }; Start-Sleep -Milliseconds 250 }; $null }
function Get-WindowText($Win) {
  try {
    $e = [Windows.Automation.AutomationElement]::FromHandle($Win.h)
    @($e.FindAll([Windows.Automation.TreeScope]::Descendants, [Windows.Automation.Condition]::TrueCondition) | ForEach-Object { $_.Current.Name } | Where-Object { $_ }) -join "`n"
  } catch { "" }
}

# The step. Returns rows: check, outcome (pass, FAIL, VOID), detail. A VOID stops it: the checks after it are not shown.
function Invoke-Invitation([int]$ProcessId, [IntPtr]$Job, [string]$Out, [string]$Invite = "call Paws", [string]$Message = "hello, both of you") {
  $rows = New-Object System.Collections.Generic.List[object]
  function Row($c, $o, $d) { $rows.Add([pscustomobject]@{ check = $c; outcome = $o; detail = $d }) }
  $main = Wait-Until { @(Get-OwnWindows $ProcessId | Where-Object { $_.title -eq "Streakboom" }) | Select-Object -First 1 } 10
  if (-not $main) { Row "invitation typed" "VOID" "Peak's window was not found"; return $rows }
  # one double click on Peak, only if the point is the program's window
  $cx = [int]($main.x + $main.w / 2); $cy = [int]($main.y + $main.h2 * 0.6)
  $screen = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  if (-not (Test-PointOnScreen $cx $cy $screen)) { Row "invitation typed" "VOID" "Peak's window is not on the primary screen (point $cx,$cy; screen $($screen.Width)x$($screen.Height)): nothing clicked"; return $rows }
  if ([ReleaseInvite.Win]::PidAt($cx, $cy) -ne $ProcessId) { Row "invitation typed" "VOID" "the point ($cx,$cy) on Peak's window belongs to another window: nothing clicked"; return $rows }
  [ReleaseInvite.Win]::Click($cx, $cy, 2)
  $ready = Wait-Until { if (-not (Test-InputSafe $ProcessId $Job)) { $true } } 6
  if (-not $ready) { Row "invitation typed" "VOID" ("Peak's input did not take the keyboard: " + (Test-InputSafe $ProcessId $Job)); return $rows }
  $why = Send-OwnText $ProcessId $Job $Invite
  if ($why) { Row "invitation typed" "VOID" $why; return $rows }
  Row "invitation typed" "pass" "'$Invite' in Peak's own input, read back before Enter"
  $box = Wait-Until { @(Get-OwnWindows $ProcessId | Where-Object { $_.title -eq "Streakboom chat" }) | Select-Object -First 1 } 15
  if (-not $box) { Row "group chat opened" "FAIL" "no chat window within 15 s of the invitation, with no variable set"; return $rows }
  Row "group chat opened" "pass" ("the chat window opened; Paws's window: " + [bool](@(Get-OwnWindows $ProcessId | Where-Object { $_.title -eq "Streakboom Paws" }).Count))
  $ready = Wait-Until { if (-not (Test-InputSafe $ProcessId $Job) -and [ReleaseInvite.Win]::GetForegroundWindow() -eq $box.h) { $true } } 10
  if (-not $ready) { Row "message sent" "VOID" ("the chat's field did not take the keyboard: " + (Test-InputSafe $ProcessId $Job)); return $rows }
  $why = Send-OwnText $ProcessId $Job $Message
  if ($why) { Row "message sent" "VOID" $why; return $rows }
  Row "message sent" "pass" "'$Message' in the chat's own field"
  Start-Sleep -Seconds 12 # a canned reply comes in about 0.4 s; a refused request shows its note
  $text = Get-WindowText $box
  Set-Content -LiteralPath (Join-Path $Out "invite-chat.txt") $text -Encoding utf8
  $canned = @($script:CannedLines | Where-Object { $text.Contains($_) })
  if (-not $text) { Row "no canned reply" "VOID" "the chat's text could not be read"; return $rows }
  Row "no canned reply" $(if ($canned.Count) { "FAIL" } else { "pass" }) $(if ($canned.Count) { "canned: " + ($canned -join " | ") } else { "the chat's text is in invite-chat.txt" })
  $rows
}
