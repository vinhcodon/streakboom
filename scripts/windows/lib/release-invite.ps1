# The invitation step of the release check (C1 c1-c3-live-71 point 4, V-255; docs/plans/release-check.md). Dot-source this file. In a build with no variable
# set it opens Peak's own input, types an invitation, sees the group chat open, sends one message, and reads the chat for a canned reply. The connection watch
# runs on its own thread meanwhile (release-probe.ps1), and the provider guard refuses the request.
# Input rules (the author's rule: scripts touch only the program under test's own windows):
#   - one double click, on Peak's own window, only if the point is on the primary screen (the absolute click maps to it alone) and the window under that
#     point belongs to the program, checked before each of the two clicks; nothing else is ever clicked. The pointer is moved to the point first (no
#     button), since Peak's window lets the pointer through until it is over the cat;
#   - before every key, the window in front must belong to the program's main process, and the focused element must be a text field of a process in the
#     program's own job (WebView2's content runs in msedgewebview2.exe; other programs run it too, so the name never decides: membership of the job the
#     program was started into does, read live with IsProcessInJob), not a password field and not named like a key field; otherwise the step stops at
#     once, VOID;
#   - a second window titled "Streakboom" (Settings, where the shared key can be changed) stops the step at once, VOID;
#   - what was typed is read back before Enter from the focused element resolved once and validated before and after the read; a mismatch or a moved focus
#     stops the step, VOID (Enter is not sent). No text or name read from an element or window goes into a result, a log or the console, except the text of
#     the program's own chat window (invite-chat.txt), read by its handle after the handle is shown to be the program's.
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
    [DllImport("user32.dll")] static extern int GetSystemMetrics(int i);
    // the primary button: the left one, or the right one when the person swapped them (SM_SWAPBUTTON 23); SendInput sends physical buttons
    public static void Click(int x, int y, int times) {
      var w = System.Windows.Forms.Screen.PrimaryScreen.Bounds;
      bool swapped = GetSystemMetrics(23) != 0;
      for (int k = 0; k < times; k++) {
        var i = new INPUT[2];
        for (int j = 0; j < 2; j++) {
          i[j].type = 0; i[j].u.mi.dx = (int)((x * 65535L) / (w.Width - 1)); i[j].u.mi.dy = (int)((y * 65535L) / (w.Height - 1));
          i[j].u.mi.flags = 0x8000u | 0x0001u | (swapped ? (j == 0 ? 0x0008u : 0x0010u) : (j == 0 ? 0x0002u : 0x0004u)); // absolute, move, primary down / up
        }
        SendInput(2, i, Marshal.SizeOf(typeof(INPUT))); System.Threading.Thread.Sleep(60);
      }
    }
    // the pointer to (x, y) on the primary screen, no button
    public static void Move(int x, int y) {
      var w = System.Windows.Forms.Screen.PrimaryScreen.Bounds;
      var i = new INPUT[1];
      i[0].type = 0; i[0].u.mi.dx = (int)((x * 65535L) / (w.Width - 1)); i[0].u.mi.dy = (int)((y * 65535L) / (w.Height - 1)); i[0].u.mi.flags = 0x8000u | 0x0001u; // absolute, move
      SendInput(1, i, Marshal.SizeOf(typeof(INPUT)));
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

# Every read of the screen and every input goes through these, so that the dry suite can replace them (Codex on #29, 2026-12-25: the order of the checks is
# tested offline). Nothing read from another program's element or window is ever written to a result, a log or the console: a refusal says what failed,
# with numbers at most (pid, lengths), never a name or a text.
$script:InviteIO = @{
  ForegroundWindow = { [ReleaseInvite.Win]::GetForegroundWindow() }
  WindowPid        = { param($h) [int][ReleaseInvite.Win]::PidOf($h) }
  OwnWindows       = { param($procId) Get-OwnWindows $procId }
  Focused          = { [Windows.Automation.AutomationElement]::FocusedElement }
  ElementInfo      = { param($e)
    if (-not $e) { return $null }
    $c = $e.Current
    [pscustomobject]@{ pid = $c.ProcessId; text = ($c.ControlType -eq [Windows.Automation.ControlType]::Edit -or $c.ControlType -eq [Windows.Automation.ControlType]::Document)
      password = $c.IsPassword; keyLike = ($c.Name -match '(?i)key|kh\u00f3a|khoa|\u30ad\u30fc|api|token') } }
  SameElement      = { param($a, $b) [bool]($a -and $b -and [Windows.Automation.Automation]::Compare($a, $b)) }
  Read             = { param($e) try { [string]($e.GetCurrentPattern([Windows.Automation.ValuePattern]::Pattern)).Current.Value } catch { "" } }
  Key              = { param($ch) [ReleaseInvite.Win]::Char($ch) }
  Enter            = { [ReleaseInvite.Win]::Enter() }
  PidAt            = { param($x, $y) [int][ReleaseInvite.Win]::PidAt($x, $y) }
  Click            = { param($x, $y) [ReleaseInvite.Win]::Click($x, $y, 1) }
  Move             = { param($x, $y) [ReleaseInvite.Win]::Move($x, $y) }
  Sleep            = { param($ms) Start-Sleep -Milliseconds $ms }
}

# The guard of one element: no Settings window, the window in front is one of the program's own windows (handle and process), and the element is a text
# field of a process of the program's job that is not a password or key field. Returns "" or why it stopped (no content).
# $Window: when given, the window in front must be that very window (the chat's), not just any of the program's.
function Test-Target([int]$ProcessId, [IntPtr]$Job, $Element, $Window = $null) {
  $io = $script:InviteIO
  $wins = @(& $io.OwnWindows $ProcessId)
  if (@($wins | Where-Object { $_.title -eq "Streakboom" }).Count -gt 1) { return "a second window titled Streakboom is open (Settings): stopped" }
  $fg = & $io.ForegroundWindow
  if (@($wins | Where-Object { $_.h -eq $fg }).Count -eq 0 -or (& $io.WindowPid $fg) -ne $ProcessId) { return "the window in front is not one of the program's windows (pid $(& $io.WindowPid $fg)): stopped" }
  if ($null -ne $Window -and $fg -ne $Window) { return "the window in front is not the expected window of the program: stopped" } # [check:expected-window]
  $info = & $io.ElementInfo $Element
  if (-not $info) { return "no element has the focus: stopped" }
  if (-not (Test-OwnProcess $info.pid $ProcessId $Job)) { return "the focused element belongs to pid $($info.pid), not to the program's job: stopped" }
  if (-not $info.text) { return "the focused element is not a text field: stopped" }
  if ($info.password -or $info.keyLike) { return "the focused field is a password or key field: stopped" }
  ""
}
function Test-InputSafe([int]$ProcessId, [IntPtr]$Job, $Window = $null) { Test-Target $ProcessId $Job (& $script:InviteIO.Focused) $Window }

# Types the text one key at a time with the guard before each; then resolves the focused element once, validates it, reads that same element, validates it
# again (still focused, still the program's), and only then sends Enter. Returns "" on success or why it stopped; never what was read.
function Send-OwnText([int]$ProcessId, [IntPtr]$Job, [string]$Text, [int]$KeyMs = 60, $Window = $null) {
  $io = $script:InviteIO
  foreach ($ch in $Text.ToCharArray()) {
    $why = Test-InputSafe $ProcessId $Job $Window; if ($why) { return $why }
    & $io.Key $ch; & $io.Sleep $KeyMs
  }
  & $io.Sleep 200
  $el = & $io.Focused
  $why = Test-Target $ProcessId $Job $el $Window; if ($why) { return "before the read-back: $why (nothing read, Enter not sent)" } # [check:readback-before]
  $v = & $io.Read $el
  if (-not (& $io.SameElement $el (& $io.Focused))) { return "the focus moved during the read-back: Enter not sent" } # [check:readback-same]
  $why = Test-Target $ProcessId $Job $el $Window; if ($why) { return "after the read-back: $why (Enter not sent)" } # [check:readback-after]
  if ($v.Trim() -ne $Text) { return "the field did not match what was typed ($($Text.Length) characters typed, $($v.Trim().Length) read): Enter not sent" }
  & $io.Enter; ""
}
function Wait-Until([scriptblock]$Cond, [double]$Sec) { $t = [DateTime]::UtcNow; while (([DateTime]::UtcNow - $t).TotalSeconds -lt $Sec) { $r = & $Cond; if ($r) { return $r }; Start-Sleep -Milliseconds 250 }; $null }
# The text of one of the program's own windows, by its handle, only after the handle is shown to be the program's.
function Get-OwnWindowText([int]$ProcessId, $Win) {
  if ((& $script:InviteIO.WindowPid $Win.h) -ne $ProcessId) { return $null }
  try {
    $e = [Windows.Automation.AutomationElement]::FromHandle($Win.h)
    @($e.FindAll([Windows.Automation.TreeScope]::Descendants, [Windows.Automation.Condition]::TrueCondition) | ForEach-Object { $_.Current.Name } | Where-Object { $_ }) -join "`n"
  } catch { "" }
}
# The program's input window, by its title (its identity), once it is in front with a safe focused field: "Streakboom bubble" for Peak's input,
# "Streakboom chat" for the group chat. Returns the window or $null. Not "whatever is in front at the first safe moment": the live run of 2026-12-25
# (C1 c1-c3-live-82) took Peak's main window that way, since right after the double click the main window is in front and its page counts as a text
# field (a Document), and then stopped when the bubble came in front. The guard is the full one, with this window as the expected one.
function Get-OwnInputWindow([int]$ProcessId, [IntPtr]$Job, [string]$Title, [int]$Polls = 60) {
  $io = $script:InviteIO
  for ($k = 0; $k -lt $Polls; $k++) {
    $w = @(& $io.OwnWindows $ProcessId | Where-Object { $_.title -eq $Title }) | Select-Object -First 1 # [check:input-by-title]
    if ($w -and -not (Test-InputSafe $ProcessId $Job $w.h)) { return $w }
    & $io.Sleep 100
  }
  $null
}
# The opening double click on Peak: two single clicks, and the owner of the point is checked just before each.
# Peak's window lets the pointer through (it is click-through, WS_EX_TRANSPARENT) until the program's hit test sees the pointer over the cat
# (lib.rs spawn_hit_test, every 30 to 150 ms), and the point test skips a click-through window: the live run of 2026-12-25 found the point "belonging to
# another window" for that reason (C1 c1-c3-live-79). So the pointer is first moved there (the point is inside Peak's own window; nothing is pressed),
# and the step waits up to 2 s for the window to take it. The owner check before the first click is unchanged: if the point is still not the program's,
# nothing is clicked.
function Invoke-OwnDoubleClick([int]$ProcessId, [int]$X, [int]$Y) {
  $io = $script:InviteIO
  & $io.Move $X $Y
  for ($k = 0; $k -lt 40 -and (& $io.PidAt $X $Y) -ne $ProcessId; $k++) { & $io.Sleep 50 }
  if ((& $io.PidAt $X $Y) -ne $ProcessId) { return "the point ($X,$Y) on Peak's window belongs to another window, also 2 s after the pointer was moved there: nothing clicked" } # [check:click-first]
  & $io.Click $X $Y
  if ((& $io.PidAt $X $Y) -ne $ProcessId) { return "the point ($X,$Y) changed owner after the first click: no second click" } # [check:click-again]
  & $io.Click $X $Y
  ""
}

# ADR-0206 in the release identifier (C1 c1-c3-live-83, -85): the provider guard refuses the request as a network error, and Peak is out, so after the
# message the chat must show Peak's network line. The chat's own field tells the two states apart, with the texts read from the build's commit
# ($Texts: language -> network, say, noBrain; lib/chat-texts.mjs): its "no brain" placeholder means no key is stored, so no request is made and the
# refusal cannot show (VOID); its "say" placeholder means a key is stored, so the network line in that same language must follow the message (FAIL if not);
# neither placeholder is VOID. The key store is never touched: only the program's own chat window is read. Returns outcome and detail.
function Test-NetworkLine([string]$Text, [string]$Message, $Texts) {
  $langs = @($Texts.Keys)
  if (@($langs | Where-Object { $Text.Contains($Texts[$_].noBrain) }).Count) { return @("VOID", "the chat's field says no brain is connected: no key is stored, so no request is made and the guard's refusal cannot show") } # [check:net-nokey]
  $lang = @($langs | Where-Object { $Text.Contains($Texts[$_].say) }) | Select-Object -First 1
  if (-not $lang) { return @("VOID", "the chat's field shows neither placeholder: whether a key is stored cannot be told") }
  $at = $Text.LastIndexOf($Message)
  if ($at -lt 0) { return @("VOID", "the message sent is not in the chat's text") }
  $scope = $Text
  $scope = $Text.Substring($at + $Message.Length) # only what follows the message sent [check:net-after]
  $outcome = "VOID"
  $outcome = if ($scope.Contains($Texts[$lang].network)) { "pass" } else { "FAIL" } # [check:net-line]
  @($outcome, $(if ($outcome -eq "pass") { "Peak's network line ($lang) follows the message: the guard's refusal is put into words" } else { "a key is stored ($lang) and no network line of Peak's follows the message" }))
}

# The step. Returns rows: check, outcome (pass, FAIL, VOID), detail. A VOID stops it: the checks after it are not shown.
function Invoke-Invitation([int]$ProcessId, [IntPtr]$Job, [string]$Out, [string]$Invite = "call Paws", [string]$Message = "hello, both of you", $Texts = $null, [string]$ChatFile = "invite-chat.txt") {
  $rows = New-Object System.Collections.Generic.List[object]
  function Row($c, $o, $d) { $rows.Add([pscustomobject]@{ check = $c; outcome = $o; detail = $d }) }
  $main = Wait-Until { @(Get-OwnWindows $ProcessId | Where-Object { $_.title -eq "Streakboom" }) | Select-Object -First 1 } 10
  if (-not $main) { Row "invitation typed" "VOID" "Peak's window was not found"; return $rows }
  # one double click on Peak, only if the point is the program's window
  $cx = [int]($main.x + $main.w / 2); $cy = [int]($main.y + $main.h2 * 0.6)
  $screen = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  if (-not (Test-PointOnScreen $cx $cy $screen)) { Row "invitation typed" "VOID" "Peak's window is not on the primary screen (point $cx,$cy; screen $($screen.Width)x$($screen.Height)): nothing clicked"; return $rows }
  $why = Invoke-OwnDoubleClick $ProcessId $cx $cy
  if ($why) { Row "invitation typed" "VOID" $why; return $rows }
  $bubble = Get-OwnInputWindow $ProcessId $Job "Streakboom bubble" 60 # Peak's input, by its title, in front with a safe field (up to 6 s)
  if (-not $bubble) {
    $has = [bool](@(Get-OwnWindows $ProcessId | Where-Object { $_.title -eq "Streakboom bubble" }).Count)
    Row "invitation typed" "VOID" ("Peak's input (the window titled Streakboom bubble; shown: $has) did not take the keyboard: " + (Test-InputSafe $ProcessId $Job)); return $rows
  }
  $why = Send-OwnText $ProcessId $Job $Invite -Window $bubble.h # typed only while the bubble itself is in front
  if ($why) { Row "invitation typed" "VOID" $why; return $rows }
  Row "invitation typed" "pass" "'$Invite' in Peak's own input, read back before Enter"
  $box = Wait-Until { @(Get-OwnWindows $ProcessId | Where-Object { $_.title -eq "Streakboom chat" }) | Select-Object -First 1 } 15
  if (-not $box) { Row "group chat opened" "FAIL" "no chat window within 15 s of the invitation, with no variable set"; return $rows }
  Row "group chat opened" "pass" ("the chat window opened; Paws's window: " + [bool](@(Get-OwnWindows $ProcessId | Where-Object { $_.title -eq "Streakboom Paws" }).Count))
  $ready = Get-OwnInputWindow $ProcessId $Job "Streakboom chat" 100
  if ($ready -and $ready.h -ne $box.h) { $ready = $null } # the same window that opened
  if (-not $ready) { Row "message sent" "VOID" ("the chat's field did not take the keyboard: " + (Test-InputSafe $ProcessId $Job)); return $rows }
  $why = Send-OwnText $ProcessId $Job $Message -Window $box.h # the chat's own window, checked on every key and around the read-back
  if ($why) { Row "message sent" "VOID" $why; return $rows }
  Row "message sent" "pass" "'$Message' in the chat's own field"
  Start-Sleep -Seconds 12 # a canned reply comes in about 0.4 s; a refused request shows its note
  $text = Get-OwnWindowText $ProcessId $box # our own chat window, by its handle, checked again
  if ($null -eq $text) { Row "no canned reply" "VOID" "the chat window's handle no longer belongs to the program: nothing read"; return $rows }
  Set-Content -LiteralPath (Join-Path $Out $ChatFile) $text -Encoding utf8
  $canned = @($script:CannedLines | Where-Object { $text.Contains($_) })
  if (-not $text) { Row "no canned reply" "VOID" "the chat's text could not be read"; return $rows }
  Row "no canned reply" $(if ($canned.Count) { "FAIL" } else { "pass" }) $(if ($canned.Count) { "canned: " + ($canned -join " | ") } else { "the chat's text is in $ChatFile" })
  if ($Texts) { $nl = Test-NetworkLine $text $Message $Texts; Row "network line" $nl[0] $nl[1] } else { Row "network line" "VOID" "the build's texts could not be read" }
  $rows
}
