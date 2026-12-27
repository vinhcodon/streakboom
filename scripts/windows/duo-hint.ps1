# T2c (ADR-0165 point 5, ADR-0177; ADR-0185): the box's field and the help line on inviting Paws, read from the running program, on a RELEASE duo build with canned replies
# (STREAKBOOM_DUO=1, STREAKBOOM_DUO_FAKE=1), Paws as a chat member (STREAKBOOM_PAWS_CHAT=1), no key. A test-only harness, separate from the product code.
#
# It makes no click and sends no key. The box is shown by the developer command `traysingle`, Paws is invited by `type:@paws`, Settings is opened by
# `opensettings`; the texts are read with UI Automation (the box's field carries its placeholder as its accessible name). Judged:
#   1. while Paws is not in the group, the box's empty field shows the plain line (BOX_UI.say; ADR-0185 removed the hint from the field; the T2c run of
#      2026-12-01 saw the hint as it was then);
#   2. once Paws is in the group, the field shows the plain placeholder (BOX_UI.say);
#   3. the Shortcuts card of Settings has the help line (UI.shortcutInvite).
# The run's boundaries come from the harness's own clock; only well-formed lines of this run are read from the program's log; a malformed or older line fails
# the run; a script error makes the run VOID (exit 2), a FAIL exits 1. This file is saved as UTF-8 with a BOM (Windows PowerShell 5.1 needs it for the words).
param([Parameter(Mandatory = $true)][string]$Exe, [Parameter(Mandatory = $true)][string]$Out,
      [string]$Data = "$env:APPDATA\com.streakboom.duospike") # the test build's own data folder (a dry run passes another)
. (Join-Path $PSScriptRoot "duo-guard.ps1") $Exe
$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force $Out | Out-Null
$logFile = Join-Path $Out "duo-hint-log.txt"
"" | Set-Content -Encoding utf8 $logFile
$script:fails = 0; $script:passes = 0; $script:err = $null
function NowMs { [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() }
function Note([string]$kind, [string]$text) { $l = "{0} {1,-4} {2}" -f (Get-Date -Format "HH:mm:ss.fff"), $kind, $text; if ($kind -eq "FAIL") { $script:fails++ } elseif ($kind -eq "PASS") { $script:passes++ }; Write-Host $l; Add-Content -Encoding utf8 $logFile $l }
function Check([bool]$ok, [string]$text) { if ($ok) { Note "PASS" $text } else { Note "FAIL" $text } }

# the words of ADR-0177 and the plain placeholder, as the product has them (the dry run compares these with the product's own source); in single quotes,
# since PowerShell reads the curly quotes of “call Paws” as string quotes
$WORDS = @{
  en = @{ say = "Say something…"; help = 'To bring Paws into the chat, start a message with @Paws or type “call Paws”.' }
  vi = @{ say = "Nói gì đó đi…"; help = 'Để rủ Paws vào trò chuyện, bắt đầu tin nhắn bằng @Paws hoặc gõ “gọi Paws”.' }
  ja = @{ say = "なにか話しかけてね…"; help = "Pawsをチャットに呼ぶには、メッセージを@Pawsで始めるか「Pawsを呼んで」と入力してね。" }
}

Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
Add-Type @"
using System; using System.Collections.Generic; using System.Runtime.InteropServices; using System.Text;
public static class HW {
  delegate bool EnumProc(IntPtr h, IntPtr p);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr p);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  public static List<IntPtr> Of(uint pid) { var l = new List<IntPtr>(); EnumWindows((h, p) => { uint q; GetWindowThreadProcessId(h, out q); if (q == pid) l.Add(h); return true; }, IntPtr.Zero); return l; }
  public static string Title(IntPtr h) { var s = new StringBuilder(256); GetWindowText(h, s, 256); return s.ToString(); }
}
"@
# one command, then wait until the program has read it (it removes the file)
function Cmd([string]$command) {
  $f = Join-Path $Data "duo-cmd.txt"
  Set-Content -Path $f -Value $command -Encoding ascii # no BOM: the program matches the command at the start of the line
  $end = (Get-Date).AddMilliseconds(3000); while ((Test-Path $f) -and (Get-Date) -lt $end) { Start-Sleep -Milliseconds 30 }
  if (Test-Path $f) { throw "the program did not read the command '$command' within 3 s" }
  Start-Sleep -Milliseconds 100
}
function RawLines { @(Get-Content (Join-Path $Data "duo-log.txt") -Encoding utf8 -ErrorAction SilentlyContinue) }
function Lines { @(RawLines | ForEach-Object { if ($_ -match '^(\d{13}) (.*)$') { $ms = [long]$matches[1]; if ($ms -ge $runStart) { [pscustomobject]@{ ms = $ms; t = $matches[2] } } } }) }
function LogHealth { $raw = RawLines; $bad = @($raw | Where-Object { $_ -notmatch '^\d{13} ' }).Count; $old = @($raw | Where-Object { ($_ -match '^(\d{13}) ') -and ([long]$matches[1] -lt $runStart) }).Count; [pscustomobject]@{ total = $raw.Count; malformed = $bad; stale = $old } }
function WaitLine($pattern, [int]$ms) { $end = (Get-Date).AddMilliseconds($ms); while ((Get-Date) -lt $end) { $l = Lines | Where-Object { $_.t -match $pattern } | Select-Object -First 1; if ($l) { return $l }; Start-Sleep -Milliseconds 100 }; return $null }
# the box's field: its accessible name is its placeholder
function FieldName {
  foreach ($h in [HW]::Of([uint32]$p.Id)) {
    if ([HW]::Title($h) -ne "Streakboom chat") { continue }
    $root = [System.Windows.Automation.AutomationElement]::FromHandle($h)
    $cond = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Edit)
    $e = $root.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $cond)
    if ($e) { return [string]$e.Current.Name }
  }
  return $null
}
# a text of any window of the program under test, read until it is there or the time is up
function FindText([string]$want, [int]$ms) {
  $end = (Get-Date).AddMilliseconds($ms)
  do {
    foreach ($h in [HW]::Of([uint32]$p.Id)) {
      $root = [System.Windows.Automation.AutomationElement]::FromHandle($h)
      $cond = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::NameProperty, $want)
      if ($root.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $cond)) { return $true }
    }
    Start-Sleep -Milliseconds 250
  } while ((Get-Date) -lt $end)
  return $false
}
function WaitName([string]$want, [int]$ms) { $end = (Get-Date).AddMilliseconds($ms); do { $n = FieldName; if ($n -eq $want) { return $n }; Start-Sleep -Milliseconds 200 } while ((Get-Date) -lt $end); return $n }

if (Get-Process streakboom* -ErrorAction SilentlyContinue) { throw "a streakboom program is running: not touching it (this script stops only what it starts)" }
$pet = Join-Path $Data "pet.json"
if (-not (Test-Path $pet)) { throw "no test data in $Data" }
$lang = "en"; try { $l = (Get-Content $pet -Raw -Encoding utf8 | ConvertFrom-Json).settings.lang; if ($WORDS.ContainsKey([string]$l)) { $lang = [string]$l } } catch { }
$w = $WORDS[$lang]
Remove-Item (Join-Path $Data "duo-log.txt"), (Join-Path $Data "duo.json"), (Join-Path $Data "duo-cmd.txt") -ErrorAction SilentlyContinue
$env:STREAKBOOM_DUO = "1"; $env:STREAKBOOM_DUO_FAKE = "1"; $env:STREAKBOOM_PAWS_CHAT = "1"
Note "INFO" ("exe {0}; sha256 {1}; the test data's language {2}" -f $Exe, (Get-FileHash $Exe -Algorithm SHA256).Hash, $lang)
$runStart = NowMs
$p = Start-Process $Exe -PassThru
Note "INFO" "started pid $($p.Id)"
try {
  Start-Sleep 9
  Cmd "traysingle"; Start-Sleep -Milliseconds 1500
  $n1 = WaitName $w.say 4000
  Check ($n1 -eq $w.say) "1. with Paws not in the group the box's empty field shows the plain line, no hint (ADR-0185; read: '$n1')"
  Cmd "type:@paws"
  $com = WaitLine '^entry g=\d+: committed' 10000
  Check ($null -ne $com) "Paws joined through the entry ($(if ($com) { $com.t } else { 'no commit in 10 s' }))"
  $n2 = WaitName $w.say 4000
  Check ($n2 -eq $w.say) "2. with Paws in the group the field shows the plain placeholder (read: '$n2')"
  Cmd "opensettings"
  Check (FindText $w.help 8000) "3. the Shortcuts card of Settings has the help line"
  $health = LogHealth
  Check ($health.malformed -eq 0 -and $health.stale -eq 0) "the program's log holds only this run's lines, all well formed ($($health.total) lines, $($health.malformed) malformed, $($health.stale) from before this run)"
} catch {
  $script:err = $_
  Note "VOID" ("a script error ends the run, which is void: {0} (line {1})" -f $_.Exception.Message, $_.InvocationInfo.ScriptLineNumber)
} finally {
  Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
  Remove-Item Env:STREAKBOOM_DUO, Env:STREAKBOOM_DUO_FAKE, Env:STREAKBOOM_PAWS_CHAT -ErrorAction SilentlyContinue
  Copy-Item (Join-Path $Data "duo-log.txt") (Join-Path $Out "duo-log.txt") -ErrorAction SilentlyContinue
  if ($script:err) { Note "INFO" "done: VOID, a script error ($($script:passes) PASS, $($script:fails) FAIL before it)" }
  elseif ($script:fails -gt 0) { Note "INFO" "done: FAILED, $($script:passes) PASS, $($script:fails) FAIL" }
  else { Note "INFO" "done: $($script:passes) PASS, $($script:fails) FAIL" }
}
if ($script:err) { exit 2 } elseif ($script:fails -gt 0) { exit 1 } else { exit 0 }
