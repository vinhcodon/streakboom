# A4 dry run only: a stand-in for the program, started by a4-typing.ps1 -Dry in place of the build (run with powershell -STA).
# It reads the same developer command file in the scratch -Data folder, deletes it once read, and writes the log lines the harness waits for, in the same
# form (a 13-digit ms stamp, a space, the text). Its windows are WPF, shown without taking the foreground: "Streakboom bubble" (no field) for say:, and
# "Streakboom chat" with a text field (read and written by the harness through UI Automation, as the real box is read). It sends no key, takes no
# foreground, and touches no window but its own. -Fault makes it misbehave on purpose:
#   deaf         never reads a command;                       nobubble   logs say: but shows no bubble;
#   noentry      the entry logs "not focused";                badread    the box's field shows a draft with one letter more;
#   spontline    a line of its own arrives after the 2nd to 7th clears of the field;   stuckbubble  the bubble never hides.
param([Parameter(Mandatory = $true)][string]$Data, [string]$Fault = "none")
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName PresentationFramework, PresentationCore, WindowsBase
$cmdFile = Join-Path $Data "duo-cmd.txt"; $logFile = Join-Path $Data "duo-log.txt"
$utf8 = New-Object System.Text.UTF8Encoding($false)
function Log([string]$t) { [System.IO.File]::AppendAllText($logFile, ("{0} {1}`r`n" -f [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds(), $t), $utf8) }
function NowMs { [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() }

function NewWindow([string]$title, [int]$x, [int]$y, [int]$w, [int]$h) {
  $win = New-Object System.Windows.Window
  $win.Title = $title; $win.Left = $x; $win.Top = $y; $win.Width = $w; $win.Height = $h
  $win.WindowStyle = "ToolWindow"; $win.ShowInTaskbar = $false; $win.ShowActivated = $false; $win.Topmost = $true
  $win
}
$bubble = NewWindow "Streakboom bubble" 8 110 300 70
$bubble.Content = New-Object System.Windows.Controls.TextBlock
$box = NewWindow "Streakboom chat" 8 200 420 120
$field = New-Object System.Windows.Controls.TextBox
$box.Content = $field

$script:later = New-Object System.Collections.ArrayList   # [ms, scriptblock]
function Later([int]$ms, [scriptblock]$do) { [void]$script:later.Add(@(((NowMs) + $ms), $do)) }
$script:clears = 0; $script:g = 0

function Handle([string]$c) {
  if ($c -like "say:peak:*") {
    Log "say peak (fake program)"
    if ($Fault -ne "nobubble") {
      $bubble.Content.Text = $c.Substring(9); $bubble.Show()
      if ($Fault -ne "stuckbubble") { Later 1500 { $bubble.Hide() } }
    }
  } elseif ($c -eq "type:@paws") {
    $script:g++
    Log "entry g=$($script:g): committed"
    $box.Show()
    if ($Fault -eq "noentry") { Log "entry g=$($script:g): not focused" } else { Log "entry g=$($script:g): the box shown and focused at the commit" }
    Later 1200 { Log "box hold false" }
  } elseif ($c -like "draft:*") {
    $d = $c.Substring(6)
    if ($Fault -eq "badread" -and $d) { $d = $d + "x" }
    $field.Text = $d
    if (-not $d) {
      $script:clears++
      if ($Fault -eq "spontline" -and $script:clears -ge 2 -and $script:clears -le 7) { Later 1500 { Log "line peak say (fake program, by itself)" } }
    }
  } elseif ($c -like "type:*") {
    Later 800 { Log "line paws say (fake program)" }
    Later 2000 { Log "box hold false" }
  } else { Log "unknown command (fake program)" }
}

$timer = New-Object System.Windows.Threading.DispatcherTimer
$timer.Interval = [TimeSpan]::FromMilliseconds(30)
$timer.Add_Tick({
  try {
    if ($Fault -ne "deaf" -and [System.IO.File]::Exists($cmdFile)) {
      $c = ([System.IO.File]::ReadAllText($cmdFile)).Trim()
      if ($c) { [System.IO.File]::Delete($cmdFile); Handle $c }
    }
  } catch [System.IO.IOException] { } # the harness may be writing the file at this moment: read it at the next tick
  catch { Log ("fake program error: " + $_.Exception.Message) }
  $now = NowMs
  foreach ($e in @($script:later.ToArray())) {
    if ($e[0] -le $now) { $script:later.Remove($e); $do = $e[1]; try { $do.Invoke() } catch { Log ("fake program error: " + $_.Exception.Message) } }
  }
})
$timer.Start()
Log "fake program started"
$app = New-Object System.Windows.Application
$app.ShutdownMode = "OnExplicitShutdown"
[void]$app.Run()
