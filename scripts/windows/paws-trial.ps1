# The Paws real-model trial (docs/plans/paws-real-model-trial.md). IT SENDS REQUESTS TO A PROVIDER with the key the program finds by itself; this script never
# reads, prints or copies a key. It needs Vinh's go for that run (-VinhSaidGo), a booked lease, and is started by run-t3b1.ps1 -Harness (backup and restore of the test data).
# Hands off the machine: the chat box takes the keyboard once, when Paws joins. No key and no click is sent; the messages go through the developer command file.
# Exit: 0 every message sent and as it must be, 1 something was not, 2 the run was stopped or not started.
param([Parameter(Mandatory = $true)][string]$Exe, [Parameter(Mandatory = $true)][string]$Out, [Parameter(Mandatory = $true)][string]$Data, [Parameter(Mandatory = $true)][string]$Lease,
      [string]$LockFile = "", [string]$ApprovedSha256 = "", [ValidateSet("gemini", "claude", "openai")][string]$Provider = "gemini", [string]$Model = "",
      [Parameter(Mandatory = $true)][int]$Ceiling, [switch]$VinhSaidGo, [int]$IdleCapSec = 360)
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $here "live-lock.ps1"); . (Join-Path $here "own-process.ps1"); . (Join-Path $here "exe-identity.ps1"); . (Join-Path $here "paws-trial-lib.ps1")
if (-not $LockFile) { $LockFile = $script:LiveLockDefault }
if (-not $VinhSaidGo) { Write-Host "this run sends requests with Vinh's key: it needs Vinh's own go for it (-VinhSaidGo)"; exit 2 }
New-Item -ItemType Directory -Force $Out | Out-Null
$utf8 = New-Object System.Text.UTF8Encoding($false)
$notes = Join-Path $Out "trial.txt"
function Note([string]$t) { $l = "$(Get-Date -Format HH:mm:ss) $t"; Write-Host $l; [IO.File]::AppendAllText($notes, "$l`r`n", $utf8) }
$defaults = @{} # the model the app takes by itself, from the source of this commit
foreach ($p in "gemini", "claude", "openai") {
  $f = Join-Path $here "..\..\app\src-tauri\src\$(if ($p -eq 'gemini') { 'brain' } else { $p }).rs"
  $defaults[$p] = [regex]::Match([IO.File]::ReadAllText($f), 'pub const DEFAULT_MODEL: &str = "([^"]+)"').Groups[1].Value
}
$wantModel = if ($Model) { $Model } else { $defaults[$Provider] }
$code = 2; $script:proc = $null; $r = $null
try {
  # the runner has checked all this before its backup; the script does not rest on who starts it, because it empties the data folder
  $null = Assert-LiveLease $LockFile $Lease 15
  Assert-ExeIdentity $Exe $Data -ApprovedSha256 $ApprovedSha256
  if (Get-Process "streakboom*" -ErrorAction SilentlyContinue) { throw "a streakboom program is running" }
  if (-not (Test-Path (Join-Path (Split-Path -Parent $Out) "backup"))) { throw "no backup beside ${Out}: start this through run-t3b1.ps1 -Harness" }
  if ((Get-Date).Hour -eq 23) { throw "the app's daily count starts again at midnight: not run in the last hour of the day" }
  $order = @(([IO.File]::ReadAllText((Join-Path $here "paws-trial-messages.json"), $utf8) | ConvertFrom-Json).items)
  $planned = [int](@($order | ForEach-Object { Trial-Cost $_ }) | Measure-Object -Sum).Sum
  if ($Ceiling -gt $script:TrialMost -or $planned -gt $Ceiling) { throw "the list plans $planned requests, the ceiling is $Ceiling (at most $($script:TrialMost))" }
  $start = $script:TrialCap - $Ceiling
  # A fresh folder: nothing of an earlier run, no name, no note, no kept day. The app's own daily counter starts so high that exactly the ceiling is left; no line by itself
  # (hush, remarks, and their count used up), no notes taken from the talk (aiLearn, and their count used up), no update check, no cards.
  Get-ChildItem -LiteralPath $Data -Force | Remove-Item -Recurse -Force
  $day = Get-Date -Format "yyyy-MM-dd"
  $pet = [ordered]@{ v = 1; hush = $true; tour = @{ done = $true }; telemetry = @{ consent = "unset"; asks = 2 }; startup = @{ done = $true }
    settings = @{ lang = "vi"; gentle = $false; updates = "off"; remarks = $false; groundMap = $false; screenPicture = $false }
    ai = [ordered]@{ day = $day; chat = $start; proactive = 6; note = 20; coolUntil = 0; pawsDay = $day } }
  [IO.File]::WriteAllText((Join-Path $Data "pet.json"), ($pet | ConvertTo-Json -Depth 5 -Compress), $utf8)
  [IO.File]::WriteAllText((Join-Path $Data "memory.json"), '{"v":1,"learn":false,"aiLearn":false,"aiNotice":true,"pawsIntroduced":true}', $utf8)
  $state = [ordered]@{ x = $null; y = $null; quiet = $false; provider = $Provider }
  if ($Model) { $state[$(if ($Provider -eq "gemini") { "model" } else { "${Provider}_model" })] = $Model }
  [IO.File]::WriteAllText((Join-Path $Data "state.json"), ($state | ConvertTo-Json -Compress), $utf8)
  Note "planned $planned requests in $($order.Count) messages; ceiling $Ceiling; the app's counter starts at $start of $($script:TrialCap); $Provider $wantModel; build $ApprovedSha256"

  $logPath = Join-Path $Data "duo-log.txt"; $cmdPath = Join-Path $Data "duo-cmd.txt"
  $script:TrialIO = @{
    Now = { [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() }
    Sleep = { param($ms) Start-Sleep -Milliseconds $ms }
    Log = { try { $fs = New-Object System.IO.FileStream($logPath, [IO.FileMode]::Open, [IO.FileAccess]::Read, ([IO.FileShare]"ReadWrite, Delete")) } catch [System.IO.FileNotFoundException] { return "" }
      try { (New-Object System.IO.StreamReader($fs, $utf8)).ReadToEnd() } finally { $fs.Dispose() } }
    Kill = { $why = Stop-OwnProcess $script:proc; if ($why) { Note "NOT STOPPED: $why" } }
    # written beside and renamed, in UTF-8: the program never reads half a message
    Send = { param($c) if ($script:proc.HasExited) { throw "the program has ended" }
      $end = (Get-Date).AddSeconds(3); [IO.File]::WriteAllText("$cmdPath.new", $c, $utf8)
      while ($true) { try { [IO.File]::Move("$cmdPath.new", $cmdPath); break } catch { if ((Get-Date) -gt $end) { throw "the program does not take commands: $($_.Exception.Message)" }; Start-Sleep -Milliseconds 50 } }
      while ([IO.File]::Exists($cmdPath)) { if ((Get-Date) -gt $end) { throw "the program did not read a command within 3 s" }; Start-Sleep -Milliseconds 30 } }
  }
  function Wait-Log([string]$pattern, [int]$sec) { $end = (Get-Date).AddSeconds($sec); while ((Get-Date) -lt $end) { if (@(Read-TrialLog (& $script:TrialIO.Log) | Where-Object { $_.t -match $pattern }).Count) { return $true }; Start-Sleep -Milliseconds 200 }; $false }
  # the box takes the keyboard when Paws joins, which Windows allows only after the person has been idle for the foreground lock time
  Add-Type -Namespace PawsTrial -Name Idle -MemberDefinition @'
[StructLayout(LayoutKind.Sequential)] public struct LII { public uint cbSize; public uint dwTime; }
[DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LII i);
[DllImport("kernel32.dll")] static extern uint GetTickCount();
public static uint Ms() { var i = new LII(); i.cbSize = 8; GetLastInputInfo(ref i); return unchecked(GetTickCount() - i.dwTime); }
'@
  $end = (Get-Date).AddSeconds($IdleCapSec); while ([PawsTrial.Idle]::Ms() -lt 210000) { if ((Get-Date) -gt $end) { throw "the machine was not left alone for 210 s" }; Start-Sleep -Milliseconds 500 }
  $env:STREAKBOOM_DUO = "1"; $env:STREAKBOOM_PAWS_CHAT = "1"; Remove-Item Env:STREAKBOOM_DUO_FAKE, Env:STREAKBOOM_TEST_NO_BRAIN -ErrorAction SilentlyContinue
  $script:proc = Start-Process -FilePath $Exe -PassThru
  try { Add-OwnProcess (Join-Path $Out "started.txt") $script:proc "program" } catch { & $script:TrialIO.Kill; throw }
  Start-Sleep -Seconds 12
  & $script:TrialIO.Send "pawsinvite"
  if (-not (Wait-Log '^paws joined the chat$' 15)) { throw "Paws did not join" }
  & $script:TrialIO.Send "pinbox"; Start-Sleep -Seconds 5
  if (@(Read-TrialLog (& $script:TrialIO.Log) | Where-Object { $_.t -match '^(provider |call )' }).Count) { throw "a request before the first message" }
  $r = Invoke-Trial $order $Provider $wantModel $start $Ceiling
  $code = if ($r.stop) { 2 } elseif ($r.bad.Count) { 1 } else { 0 }
} catch { Note "STOPPED: $($_.Exception.Message)" }
finally {
  if ($script:proc) { & $script:TrialIO.Kill }
  Remove-Item Env:STREAKBOOM_DUO, Env:STREAKBOOM_PAWS_CHAT -ErrorAction SilentlyContinue
  if (Test-Path (Join-Path $Data "duo-log.txt")) { Copy-Item (Join-Path $Data "duo-log.txt") (Join-Path $Out "program-log.txt") -Force } # the prepared messages and their answers only
  if ($r) {
    [IO.File]::WriteAllText((Join-Path $Out "replies.jsonl"), ((@($r.records | ForEach-Object { $_ | ConvertTo-Json -Compress -Depth 5 }) -join "`n") + "`n"), $utf8)
    foreach ($b in $r.bad) { Note "NOT AS IT MUST BE: $b" }
    if ($r.stop) { Note "STOPPED: $($r.stop)" }
    Note "sent $($r.sent) of $($order.Count) messages; $($r.requests) requests of the app; $($r.records.Count) replies"
    [IO.File]::WriteAllText((Join-Path $Out "run.json"), ([ordered]@{ provider = $Provider; model = $wantModel; build = $ApprovedSha256; messages = (Get-FileHash (Join-Path $here "paws-trial-messages.json") -Algorithm SHA256).Hash
      planned = $planned; ceiling = $Ceiling; requests = $r.requests; sent = $r.sent; stop = $r.stop; bad = @($r.bad); exit = $code } | ConvertTo-Json), $utf8)
  }
}
exit $code
