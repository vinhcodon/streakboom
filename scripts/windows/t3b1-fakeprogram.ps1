# T3b1 dry run only: a stand-in for the program, started by duo-t3b1.ps1 -Dry in place of the build (run with powershell -STA). It reads the same developer
# command file in the scratch -Data folder, deletes it once read, and writes the log lines the harness waits for, in the same form (a 13-digit ms stamp, a
# space, the text). It routes a press as press.rs does (copied here for the dry run; the real routing is tested in press.rs) and shows its own WPF windows with
# the program's titles: Peak, the bubble (a text field, read and written by the harness through UI Automation) and the box. It never takes the foreground: the
# window "in front" is the handle it writes to dry-front.txt. Keys of the harness arrive as words in dry-key.txt (esc, clear, hotkey, front:<handle>).
# -Second: a second start; it hands the press to the running one through the command file and ends. -Fault makes it misbehave on purpose:
#   boxonsolo   a solo double click shows the box;            noshow      a second start does not show a hidden Peak;
#   stealfront  a passive line takes the front;               dropletter  a reply arriving drops the field's last letter;
#   reopenbox   a press during the end of a visit shows the box again;   nodestroy  the bubble is never destroyed;   strayfront  someone else comes in front while typing
#   noline      a typed command never brings a reply line (no stimulus);   lateline  the line comes 2.5 s late, after the typing;
#   nopresent   the reply line is logged but never presented in the bubble (no `shown` line, no change);   latepresent  it is presented 2.5 s late
#   latepress   a shortcut in the box's hide-out is routed 600 ms late (outside the 0.3 s);   nobox  an invitation commits without showing the box
param([Parameter(Mandatory = $true)][string]$Data, [string]$Fault = "none", [switch]$Second, [int]$DestroySec = 3)
$ErrorActionPreference = "Stop"
$cmdFile = Join-Path $Data "duo-cmd.txt"; $logFile = Join-Path $Data "duo-log.txt"; $frontFile = Join-Path $Data "dry-front.txt"; $keyFile = Join-Path $Data "dry-key.txt"
$utf8 = New-Object System.Text.UTF8Encoding($false)
function NowMs { [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() }
function Log([string]$t) { [System.IO.File]::AppendAllText($logFile, ("{0} {1}`r`n" -f (NowMs), $t), $utf8) }
if ($Second) {
  $end = (Get-Date).AddSeconds(5); while ((Test-Path $cmdFile) -and (Get-Date) -lt $end) { Start-Sleep -Milliseconds 30 }
  [System.IO.File]::WriteAllText($cmdFile, "press:second-start", [System.Text.Encoding]::ASCII); exit 0
}
Add-Type -AssemblyName PresentationFramework, PresentationCore, WindowsBase
function NewWindow([string]$title, [int]$x, [int]$y, [int]$w, [int]$h) {
  $win = New-Object System.Windows.Window
  $win.Title = $title; $win.Left = $x; $win.Top = $y; $win.Width = $w; $win.Height = $h
  $win.WindowStyle = "ToolWindow"; $win.ShowInTaskbar = $false; $win.ShowActivated = $false; $win.Topmost = $true
  $win
}
function Hwnd($win) { (New-Object System.Windows.Interop.WindowInteropHelper($win)).EnsureHandle().ToInt64() }
function SetFront([long]$h) { [System.IO.File]::WriteAllText($frontFile, [string]$h, [System.Text.Encoding]::ASCII) }

$peak = NewWindow "Streakboom" 600 500 120 120; $peak.Content = New-Object System.Windows.Controls.TextBlock -Property @{ Text = "Peak" }
$box = NewWindow "Streakboom chat" 900 400 340 300; $boxField = New-Object System.Windows.Controls.TextBox; $box.Content = $boxField
$script:bubble = $null; $script:bubbleField = $null
$S = @{ entry = $false; visit = $false; panel = $null; pose = "idle"; ending = 0; gen = 0 }
$script:later = New-Object System.Collections.ArrayList
function Later([int]$ms, [scriptblock]$do, $arg = $null) { [void]$script:later.Add(@(((NowMs) + $ms), $do, $arg)) }

function BubbleWin {
  if (-not $script:bubble) {
    $script:bubble = NewWindow "Streakboom bubble" 560 380 260 90
    $sp = New-Object System.Windows.Controls.StackPanel
    $script:bubbleLine = New-Object System.Windows.Controls.TextBlock
    $script:bubbleField = New-Object System.Windows.Controls.TextBox
    [void]$sp.Children.Add($script:bubbleLine); [void]$sp.Children.Add($script:bubbleField)
    $script:bubble.Content = $sp
    if ($Fault -eq "orphan") { $script:orphan = NewWindow "Streakboom bubble" 560 380 260 90; [void](Hwnd $script:orphan) } # a second window of the same name, never closed (the 2026-12-17 race)
  }
  $script:bubble
}
$script:bubbleGen = 0
function BubbleHide {
  if (-not $script:bubble) { return }
  $script:bubble.Hide(); $S.panel = $null
  $g = ++$script:bubbleGen
  if ($Fault -ne "nodestroy") { Later ($DestroySec * 1000) { param($g) if ($script:bubbleGen -eq $g -and $script:bubble -and -not $script:bubble.IsVisible) { $script:bubble.Close(); $script:bubble = $null } } $g }
}
function OpenInput { $b = BubbleWin; $script:bubbleGen++; $script:bubbleField.Text = ""; $b.Show(); $S.panel = "chat"; SetFront (Hwnd $b) }
function PeakShow([bool]$on) { if ($on) { $peak.Show() } else { $peak.Hide(); BubbleHide } }

function Press([string]$p) {
  if ($Fault -eq "latepress" -and $p -eq "shortcut" -and $S.ending -gt 0 -and (NowMs) - $S.ending -lt 2000 -and -not $script:replay) { Later 600 { $script:replay = $true; try { Press "shortcut" } finally { $script:replay = $false } }; return }
  $pv = $peak.IsVisible
  $r = if ($p -eq "tray") { if ($S.entry -or $S.visit) { "BoxTray" } else { "TogglePeak" } }
       elseif ($S.entry) { "Defer" } elseif ($S.visit) { "FocusBox" }
       elseif ($p -eq "double click") { if ($pv) { "SoloInput { show_peak: false }" } else { "Nothing" } }
       elseif ($p -eq "shortcut") { "SoloInput { show_peak: $((-not $pv).ToString().ToLower()) }" }
       else { if ($pv) { "Nothing" } else { "ShowPeak" } }
  Log "press ${p}: entry=$($S.entry.ToString().ToLower()) visit=$($S.visit.ToString().ToLower()) peak_visible=$($pv.ToString().ToLower()) -> $r"
  switch -Wildcard ($r) {
    "SoloInput*" {
      if ($r -like "*true*") { PeakShow $true }
      if ($Fault -eq "boxonsolo" -and $p -eq "double click") { $box.Show() }
      if ($Fault -eq "reopenbox" -and $S.ending -gt 0 -and (NowMs) - $S.ending -lt 2000) { $box.Show() }
      $acts = @()
      if ($p -eq "double click") { $acts = if ($S.panel) { @("close") } else { @("open") } }
      else { if ($S.pose -eq "sleep") { $acts += "wake" }; if ($S.panel -eq "chat") { $acts += "keyboard" } else { if ($S.panel) { $acts += "close" }; $acts += "open" } }
      Log ("solo input ({0}): {1}" -f $p, ($acts -join ", "))
      foreach ($a in $acts) { if ($a -eq "wake") { $S.pose = "idle" } elseif ($a -eq "close") { BubbleHide } elseif ($a -eq "open") { OpenInput } elseif ($a -eq "keyboard") { SetFront (Hwnd $script:bubble) } }
    }
    "ShowPeak" { if ($Fault -ne "noshow") { PeakShow $true } }
    "TogglePeak" { PeakShow (-not $pv) }
    "FocusBox" { $box.Show(); SetFront (Hwnd $box) }
    "BoxTray" { $box.Hide(); $S.visit = $false; $S.ending = NowMs; Log "visit ended with the chat: paws is no longer a member" }
  }
}

function Handle([string]$c) {
  if ($c -like "press:*") { Press $c.Substring(6) }
  elseif ($c -eq "type:@paws hi") {
    $S.gen++; $g = $S.gen
    Log "entry g=${g}: committed"; if ($Fault -ne "nobox") { $box.Show(); SetFront (Hwnd $box) }; $S.visit = $true
    Log "entry g=${g}: the box shown and focused at the commit"
    Later 1200 { Log "box hold false" }
  }
  elseif ($c -like "type:*") {
    if ($Fault -eq "noline") { return }
    Later $(if ($Fault -eq "lateline") { 2500 } else { 250 }) {
      Log "line peak say to=person Fine, as usual."
      $show = { if ($script:bubble -and $S.panel -eq "chat") { $script:bubbleLine.Text = "Fine, as usual."; Log "shown peak 15"; if ($Fault -eq "dropletter") { $script:drops = 10 } } }
      if ($Fault -eq "latepresent") { Later 2500 $show } elseif ($Fault -ne "nopresent") { & $show }
    }
  }
  elseif ($c -like "say:peak:*") {
    if ($S.panel -ne "chat") { $b = BubbleWin; $script:bubbleGen++; $script:bubbleLine.Text = $c.Substring(9); $b.Show(); if ($Fault -eq "stealfront") { SetFront (Hwnd $b) }; Later 1500 { BubbleHide } }
  }
  elseif ($c -like "boxleave:*") { SetFront ([long]$c.Substring(9)) }
  elseif ($c -eq "peakpose:sleep") { $S.pose = "sleep" }
  elseif ($c -eq "peakpose:release") { $S.pose = "idle" }
  else { Log "unknown command (fake program)" }
}
function HandleKey([string]$k) {
  $front = (Get-Content $frontFile -ErrorAction SilentlyContinue | Select-Object -First 1)
  $onBubble = $script:bubble -and $script:bubble.IsVisible -and $front -eq [string](Hwnd $script:bubble)
  if ($k -eq "esc" -and $onBubble) { BubbleHide }
  elseif ($k -eq "clear" -and $onBubble) { $script:bubbleField.Text = "" }
  elseif ($k -eq "backspace") { } # the clear already emptied the field in the stand-in
  elseif ($k -eq "hotkey") { Press "shortcut" }
  elseif ($k -like "front:*") { SetFront ([long]$k.Substring(6)) }
}

$timer = New-Object System.Windows.Threading.DispatcherTimer
$timer.Interval = [TimeSpan]::FromMilliseconds(30)
$script:typed = 0; $script:drops = 0; $script:replay = $false
$timer.Add_Tick({
  foreach ($pair in @(@($cmdFile, "cmd"), @($keyFile, "key"))) {
    if (-not $script:devOn) { continue } # as the real program: without STREAKBOOM_DUO=1 the developer command file is never read
    try {
      if ([System.IO.File]::Exists($pair[0])) { $c = ([System.IO.File]::ReadAllText($pair[0])).Trim(); if ($c) { [System.IO.File]::Delete($pair[0]); foreach ($one in @($c -split '?
' | ForEach-Object { $_.Trim() } | Where-Object { $_ })) { if ($pair[1] -eq "cmd") { Handle $one } else { HandleKey $one } } } }
    } catch [System.IO.IOException] { } catch { Log ("fake program error: " + $_.Exception.Message) }
  }
  # the dry fault: after a line arrives the field loses its last letter on ten ticks (one lost between the harness's read and write of the field could be undone)
  if ($Fault -eq "dropletter" -and $script:drops -gt 0 -and $script:bubbleField -and $script:bubbleField.Text.Length -gt 0) { $script:drops--; $script:bubbleField.Text = $script:bubbleField.Text.Substring(0, $script:bubbleField.Text.Length - 1) }
  if ($Fault -eq "strayfront" -and $script:bubbleField -and $script:bubbleField.Text.Length -ge 30) { SetFront 4 }
  $now = NowMs
  foreach ($e in @($script:later.ToArray())) { if ($e[0] -le $now) { $script:later.Remove($e); $do = $e[1]; try { [void]$do.Invoke($e[2]) } catch { Log ("fake program error: " + $_.Exception.Message) } } }
})
$peak.Show()
$timer.Start()
if ($Fault -eq "noenv") { Remove-Item Env:STREAKBOOM_DUO -ErrorAction SilentlyContinue } # the dry fault: the program does not get its environment
$script:devOn = ($env:STREAKBOOM_DUO -eq "1")
Log "fake program started"
Log "env DUO=$env:STREAKBOOM_DUO FAKE=$env:STREAKBOOM_DUO_FAKE PAWS=$env:STREAKBOOM_PAWS_CHAT"
$app = New-Object System.Windows.Application
$app.ShutdownMode = "OnExplicitShutdown"
[void]$app.Run()
