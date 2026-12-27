# T3b1 dry run only: a stand-in for the program, started by duo-t3b1.ps1 -Dry in place of the build (run with powershell -STA). It reads the same developer
# command file in the scratch -Data folder, deletes it once read, and writes the log lines the harness waits for, in the same form (a 13-digit ms stamp, a
# space, the text). It routes a press as press.rs does (copied here for the dry run; the real routing is tested in press.rs) and shows its own WPF windows with
# the program's titles: Peak, the bubble (a text field, read and written by the harness through UI Automation) and the box. It never takes the foreground: the
# window "in front" is the handle it writes to dry-front.txt. Keys of the harness arrive as words in dry-key.txt (esc, clear, hotkey, front:<handle>).
# -Second: a second start; it hands the press to the running one through the command file and ends. -Fault makes it misbehave on purpose:
#   boxonsolo   a solo double click shows the box;            noshow      a second start does not show a hidden Peak;
#   stealfront  a passive line takes the front;               dropletter  a reply arriving drops the field's last letter;
#   earlydestroy  the closed box is destroyed before its time;
#   reopenbox   a press during the end of a visit shows the box again;   nodestroy  the bubble is never destroyed;   strayfront  someone else comes in front while typing
#   noline      a typed command never brings a reply line (no stimulus);   lateline  the line comes 2.5 s late, after the typing;
#   nopresent   the reply line is logged but never presented in the bubble (no `shown` line, no change);   latepresent  it is presented 2.5 s late
#   latepress   a shortcut in the box's hide-out is routed 600 ms late (outside the 0.3 s);   nobox  an invitation commits without showing the box
param([Parameter(Mandatory = $true)][string]$Data, [string]$Fault = "none", [switch]$Second, [int]$DestroySec = 3, [double]$BoxSec = 3)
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

$script:boxGen = 0; $script:boxGone = $false; $script:boxNo = 1
function NewBox { $script:box = NewWindow "Streakboom chat" 900 400 340 300; $script:boxField = New-Object System.Windows.Controls.TextBox; $script:box.Content = $script:boxField; [void](Hwnd $script:box) }
# ADR-0203 in the stand-in; the faults: keepbox never destroys, destroydraft takes a box with text, lostbox says the destroy was a loss, nobuild shows nothing again
function BoxIdle($g) {
  if ($script:boxGen -ne $g -or $box.IsVisible -or $Fault -eq "keepbox") { return }
  if ($boxField.Text -and $Fault -ne "destroydraft") { Log "box kept: a draft is in the field"; return }
  $script:kept = $boxField.Text; $box.Close(); $script:boxGone = $true; Log "box destroyed after 45 s hidden (window $($script:boxNo))"
  if ($Fault -eq "lostbox") { Log "box lost" }
}
function BoxShowing { $script:boxGen++; if ($script:boxGone) { NewBox; $script:boxGone = $false; if ($Fault -eq "nobuild" -and -not $script:brokeOnce) { $script:brokeOnce = $true; $script:box = NewWindow "not the box" 0 0 10 10 } else { $script:boxNo++; Log "box built (window $($script:boxNo))" } } }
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
function OpenInput { $b = BubbleWin; $given = $script:returned; $script:returned = ""; $script:bubbleGen++; $script:bubbleField.Text = ""; $script:bubbleField.IsEnabled = ($Fault -ne "deaf"); $script:hold = $false; $script:reveal = $null; $script:bubbleLine.Text = ""; $b.Show(); $S.panel = "chat"; if ($given -and $Fault -ne "lostdraft") { $script:bubbleField.Text = $given }; SetFront (Hwnd $b) }
function PeakShow([bool]$on) { if ($on) { $peak.Show() } else { $peak.Hide(); BubbleHide } }

function Press([string]$p) {
  if ($Fault -eq "latepress" -and $p -eq "shortcut" -and $S.ending -gt 0 -and (NowMs) - $S.ending -lt 2000 -and -not $script:replay) { Later 600 { $script:replay = $true; try { Press "shortcut" } finally { $script:replay = $false } }; return }
  $pv = $peak.IsVisible
  if ($Fault -eq "inputatpress" -and $p -eq "shortcut" -and $S.pose -eq "sleep") { [System.IO.File]::WriteAllText((Join-Path $Data "dry-input.txt"), [string](NowMs), [System.Text.Encoding]::ASCII) }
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
    "BoxTray" { if ($Fault -eq "earlycard") { Log "panel open tour" } elseif (-not (Test-Path (Join-Path $Data "pet.json"))) { Later 2000 { if ($Fault -ne "othercard") { Log "panel open tour" }; (BubbleWin).Show() } }; $box.Hide(); $S.visit = $false; $S.ending = NowMs; Log "box session ends"; Log "visit ended with the chat: paws is no longer a member" }
  }
}

function Handle([string]$c) {
  if ($c -like "press:*") { Press $c.Substring(6) }
  elseif ($c -eq "type:call Paws") {
    # Peak's accept line first, its bubble on screen for a moment, then the entry: the bubble goes and the box comes
    $S.gen++; $g = $S.gen
    if ($Fault -ne "nopeakline") { Log "shown peak 31"; if ($Fault -ne "unseenbubble") { (BubbleWin).Show() } }
    Later 600 {
      param($g)
      if ($Fault -ne "besidebox" -and $script:bubble) { BubbleHide }
      BoxShowing
      Log "entry g=${g}: committed"; if ($Fault -ne "nobox") { $box.Show(); SetFront (Hwnd $box) }; $S.visit = $true
      Log "entry g=${g}: the box shown and focused at the commit"
      Later 1200 { Log "box hold false" }
    } $g
  }
  elseif ($c -like "type:*") { Submit $c.Substring(5) }
  elseif ($c -eq "pawsinvite") { BoxShowing; $box.Show(); SetFront (Hwnd $box); $S.visit = $true; Log "box session begins"; Log "paws joined the chat"; $S.gen++; Log "entry g=$($S.gen): committed"; if ($Fault -eq "reopened") { Log "box session ends"; Log "box session begins"; Log "panel open tour" }; if ($Fault -eq "tourcard") { Later 2000 { Log "panel open consent"; (BubbleWin).Show() }; Later 3000 { BubbleHide } } }
  elseif ($c -eq "pawsleave") { Log "paws left the chat"; if ($Fault -eq "fades") { $box.Hide(); Log "box fade begins" } }
  elseif ($c -like "draft:*") { $boxField.Text = $c.Substring(6) }
  elseif ($c -eq "boxgap") {
    Log "boxgap: showing asked, the old window still recorded: yes"
    if ($Fault -eq "nogapbuild") { Log "boxgap: done: a new window: no"; return }
    NewBox; $box.Show(); $script:boxGone = $false; $script:boxGen++; $script:boxNo++; Log "box built (window $($script:boxNo))"; Log "boxgap: done: a new window: yes"
  }
  elseif ($c -eq "boxdestroy" -or $c -eq "boxreload") {
    Log "${c}: yes"; $script:returned = $boxField.Text; $boxField.Text = ""
    if ($Fault -ne "noend") { $box.Hide(); $S.visit = $false; $S.ending = NowMs; Log "visit ended with the chat: paws is no longer a member" }
  }
  elseif ($c -eq "boxclose") { $was = $box.IsVisible; $box.Hide(); $S.visit = $false; if ($was) { Log "box session ends"; Log "box hidden (window $($script:boxNo))"; $g = ++$script:boxGen; Later ([int]($(if ($Fault -eq "earlydestroy") { 1 } else { $BoxSec }) * 1000)) { param($g) BoxIdle $g } $g } } # as the app's end_box_session (C3 for T5: its expect)
  elseif ($c -eq "say:paws:a line while peak is hidden") { # Peak was hidden by the harness from outside; the real program repairs that by itself (ADR-0158)
    $repair = { Log "sync_fix peak state_out=true"; $peak.Hide(); $peak.Show() }
    if ($Fault -eq "bodyearly") { & $repair }
    if ($Fault -eq "bodyreveal") { $peak.Hide(); $peak.Show() }
    if ($Fault -ne "bodynoline") { Log "box shows: no bubble for paws" }
    if ($Fault -ne "bodyearly" -and $Fault -ne "bodyreveal") { Later 1000 $repair }
  }
  elseif ($c -like "say:paws:*") { Log "box shows: no bubble for paws" }
  elseif ($c -eq "pinbox" -or $c -eq "unpinbox") { }
  elseif ($c -eq "bubblegap") { $script:gap = $true }
  elseif ($c -like "say:peak:*" -and $script:gap) {
    $script:gap = $false
    if ($script:bubble) { $script:bubble.Close(); $script:bubble = $null }
    Log "bubblegap: destroy posted (old handle 1)"; Log "bubblegap: ensure arrived, the old window still recorded: yes"
    Log "bubblegap: the old window was unregistered before the replacement was made"
    if ($Fault -eq "nogapfix") { Log "bubblegap: done: replacement handle 0, a new window: no"; return }
    $b = BubbleWin; $script:bubbleGen++; $mark = if ($Fault -eq "lostview") { "" } else { $c.Substring(9) }
    $script:bubbleLine.Text = $mark; [System.IO.File]::WriteAllText((Join-Path (Split-Path $cmdFile) "dry-bubble-text.txt"), $mark); $b.Show()
    Log "bubblegap: done: replacement handle 2, a new window: yes"; Later 4000 { BubbleHide }
  }
  elseif ($c -like "say:peak:*") {
    if ($S.panel -ne "chat") { $b = BubbleWin; $g = ++$script:bubbleGen; $script:bubbleLine.Text = $c.Substring(9); $b.Show(); if ($Fault -eq "stealfront") { SetFront (Hwnd $b) }; Later 1500 { param($g) if ($script:bubbleGen -eq $g) { BubbleHide } } $g }
  }
  elseif ($c -like "boxleave:*") { SetFront ([long]$c.Substring(9)) }
  elseif ($c -eq "peakpose:sleep") { if ($Fault -ne "nowake") { $S.pose = "sleep" }; if ($Fault -eq "inputasleep") { [System.IO.File]::WriteAllText((Join-Path $Data "dry-input.txt"), [string](NowMs), [System.Text.Encoding]::ASCII) } }
  elseif ($c -eq "peakpose:release") { $S.pose = "idle" }
  else { Log "unknown command (fake program)" }
}
# the solo bubble's send: one at a time; a held or long reply as the real program's canned branch (lib/delivery.ts fakeSoloReply)
$script:hold = $false; $script:given = @(); $script:reveal = $null; $script:revealAt = 0
function Submit([string]$t) {
  if ($S.visit) { Log "call peak solo"; Log "line peak say to=person Fine, as usual."; return }
  if ($script:hold) {
    Log "solo: a second message while the first is being handled is not taken"
    $script:given += $t
    if ($Fault -eq "lostgive") { $script:bubbleField.Text = $t } else { $script:bubbleField.Text = ($script:given -join " ") }
    return
  }
  $script:given = @(); $script:hold = $true
  if ($script:bubbleField) { $script:bubbleField.Text = ""; $script:bubbleField.IsEnabled = $false }
  Log "call peak solo"
  if ($Fault -eq "noline") { $script:hold = $false; $script:bubbleField.IsEnabled = $true; return }
  $slow = $t.Contains("[fake:slow]")
  $line = if ($t.Contains("[fake:long]")) { ((1..45 | ForEach-Object { "w{0:D2}" -f $_ }) -join " ") + "." } else { "Fine, as usual." }
  Later $(if ($slow) { 6000 } else { 100 }) {
    param($line)
    Log "line peak say to=person $line"
    $script:hold = $false
    if ($script:bubbleField -and $Fault -ne "locked") { $script:bubbleField.IsEnabled = $true }
    if ($script:bubble -and $S.panel -eq "chat") {
      if ($Fault -eq "noreveal") { $script:bubbleLine.Text = $line } else { $script:bubbleLine.Text = ""; $script:reveal = [System.Collections.Queue]::new([object[]]($line -split " ")) }
      if ($Fault -eq "dropletter") { $script:drops = 10 }
    }
  } $line
}
function HandleKey([string]$k) {
  $front = (Get-Content $frontFile -ErrorAction SilentlyContinue | Select-Object -First 1)
  $onBubble = $script:bubble -and $script:bubble.IsVisible -and $front -eq [string](Hwnd $script:bubble)
  if ($k -eq "esc" -and $onBubble) { BubbleHide }
  elseif ($k -eq "clear" -and $onBubble) { $script:bubbleField.Text = "" }
  elseif ($k -eq "backspace") { } # the clear already emptied the field in the stand-in
  elseif ($k -eq "enter" -and $onBubble -and $script:bubbleField.IsEnabled) { $x = $script:bubbleField.Text; $script:bubbleField.Text = ""; Submit $x }
  elseif ($k -eq "hotkey") { Press "shortcut" }
  elseif ($k -eq "peakdblclick") { if ($Fault -eq "peaknoopen") { Log "press double click: entry=false visit=false peak_visible=true -> SoloInput { show_peak: false }" } else { Press "double click" } }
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
  # the reply is revealed word by word above the field, as the bubble's typewriter does
  if ($script:reveal -and $script:reveal.Count -gt 0 -and (NowMs) -ge $script:revealAt) { $script:bubbleLine.Text = ($script:bubbleLine.Text + " " + $script:reveal.Dequeue()).Trim(); $script:revealAt = (NowMs) + 30 }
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
Log "panel log on"
if ($Fault -eq "providerleak") { Log "provider request: brain_chat" } # a request let through the guard, as the duospike build logs it (C3 for T5: the runner must fail)
[void]$app.Run()
