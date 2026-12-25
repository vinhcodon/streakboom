# The Paws real-model trial (docs/plans/paws-real-model-trial.md), in two modes of the same trial build:
#   -Mode smoke   the whole way with canned answers in the place of the request: no key is read, nothing is sent. The first stage of the slot.
#   -Mode real    IT SENDS REQUESTS TO A PROVIDER with the key the program finds by itself. It needs Vinh's go for that run (-VinhSaidGo) and the run.json of a
#                 smoke run of this very build that passed (-SmokeRun). A real run that stopped is not repeated without a new go.
# This script never reads, prints or copies a key. It needs a booked lease, the trial build (test-build.ps1 -Trial), and is started by
# run-t3b1.ps1 -Harness (backup and restore of the test data). The provider, the model, the list and the limit are fixed, here and in the build; there is no option.
# Hands off the machine: any key or mouse use ends the run. No key and no click is sent; the messages go through the developer command file.
# Exit: 0 every message sent and as it must be, 1 complete but something was not as it must be, 2 incomplete or not started.
param([Parameter(Mandatory = $true)][string]$Exe, [Parameter(Mandatory = $true)][string]$Out, [Parameter(Mandatory = $true)][string]$Data, [Parameter(Mandatory = $true)][string]$Lease,
      [string]$LockFile = "", [string]$ApprovedSha256 = "", [Parameter(Mandatory = $true)][ValidateSet("smoke", "real")][string]$Mode, [string]$SmokeRun = "", [switch]$VinhSaidGo, [int]$IdleCapSec = 360)
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $here "live-lock.ps1"); . (Join-Path $here "own-process.ps1"); . (Join-Path $here "exe-identity.ps1"); . (Join-Path $here "lib\path-guard.ps1"); . (Join-Path $here "lib\run-backup.ps1"); . (Join-Path $here "paws-trial-lib.ps1")
$Provider = "gemini"; $Model = "gemini-3.1-flash-lite" # Vinh's choice, 2026-12-25: Gemini, the automatic model
$ListHash = "ED327E3CE6628C9198E9B708C5D572AA6FE216EB63FBA1F4652047FF3C6C0F6C" # of paws-trial-messages.json (Get-TrialHash)
if (-not $LockFile) { $LockFile = $script:LiveLockDefault }
$Mode = $Mode.ToLowerInvariant()
if ($Mode -eq "real" -and -not $VinhSaidGo) { Write-Host "this run sends requests with Vinh's key: it needs Vinh's own go for it (-VinhSaidGo)"; exit 2 }
$root = Split-Path -Parent ([IO.Path]::GetFullPath($Out).TrimEnd('\'))
# before the first write: no redirected folder on the way, the leaf included, and nothing of an earlier run in it
try { $null = Assert-LiveLease $LockFile $Lease 15; Assert-RunPaths $Data $root; Assert-FreshLeaf $Out } catch { Write-Host $_.Exception.Message; exit 2 }
New-Item -ItemType Directory -Force $Out | Out-Null
$utf8 = New-Object System.Text.UTF8Encoding($false)
$notes = Join-Path $Out "trial.txt"
function Note([string]$t) { $l = "$(Get-Date -Format HH:mm:ss) $t"; Write-Host $l; [IO.File]::AppendAllText($notes, "$l`r`n", $utf8) }
$code = 2; $script:proc = $null; $script:TrialResult = $null; $run = [guid]::NewGuid().ToString()
$tracePath = Join-Path $Data "trial-trace.jsonl"; $cmdPath = Join-Path $Data "duo-cmd.txt"; $list = Join-Path $here "paws-trial-messages.json"
try {
  # the runner has checked most of this before its backup; the script does not rest on who starts it, because it empties the data folder
  $null = Assert-LiveLease $LockFile $Lease 15
  Assert-ExeIdentity $Exe $Data -ApprovedSha256 $ApprovedSha256
  if ((Get-Content -LiteralPath "$Exe.build.json" -Raw | ConvertFrom-Json).trial -ne $true) { throw "$Exe is not the trial build: without the guard in the program nothing is sent" }
  if (Get-Process "streakboom*" -ErrorAction SilentlyContinue) { throw "a streakboom program is running" }
  if ((Get-Date).Hour -eq 23) { throw "the app's daily count starts again at midnight: not run in the last hour of the day" }
  if ((Get-TrialHash $list) -ne $ListHash) { throw "paws-trial-messages.json is not the approved list" }
  if ($Mode -eq "real") { Assert-SmokeRun $SmokeRun $ApprovedSha256 $ListHash (Get-FileHash -LiteralPath $MyInvocation.MyCommand.Path -Algorithm SHA256).Hash }
  $items = @(([IO.File]::ReadAllText($list, $utf8) | ConvertFrom-Json).items)
  $planned = @($items | ForEach-Object { Trial-Asks $_ }).Count
  if ($items.Count -ne 16 -or $planned -ne $script:TrialMost) { throw "the list plans $planned requests in $($items.Count) messages, wanted $($script:TrialMost) in 16" }
  $start = $script:TrialCap - $script:TrialMost
  Assert-RunPaths $Data $root
  Assert-BackupRecord $root $Data $Lease # last before the folder is emptied: this run's own backup, the same as the folder now
  # A fresh folder: nothing of an earlier run, no name, no note, no kept day. The app's own daily counter starts so high that exactly the limit is left; no line by itself
  # (hush, remarks, and their count used up), no notes taken from the talk (aiLearn, and their count used up), no update check, no cards.
  Get-ChildItem -LiteralPath $Data -Force | Remove-Item -Recurse -Force
  $day = Get-Date -Format "yyyy-MM-dd"
  $pet = [ordered]@{ v = 1; hush = $true; tour = @{ done = $true }; telemetry = @{ consent = "unset"; asks = 2 }; startup = @{ done = $true }
    settings = @{ lang = "vi"; gentle = $false; updates = "off"; remarks = $false; groundMap = $false; screenPicture = $false }
    ai = [ordered]@{ day = $day; chat = $start; proactive = 6; note = 20; coolUntil = 0; pawsDay = $day } }
  [IO.File]::WriteAllText((Join-Path $Data "pet.json"), ($pet | ConvertTo-Json -Depth 5 -Compress), $utf8)
  [IO.File]::WriteAllText((Join-Path $Data "memory.json"), '{"v":1,"learn":false,"aiLearn":false,"aiNotice":true,"pawsIntroduced":true}', $utf8)
  [IO.File]::WriteAllText((Join-Path $Data "state.json"), ([ordered]@{ x = $null; y = $null; quiet = $false; provider = $Provider } | ConvertTo-Json -Compress), $utf8)
  Note "$Mode run ${run}: $planned requests planned in $($items.Count) messages, at most $($script:TrialMost); the app's counter starts at $start of $($script:TrialCap); $Provider $Model; build $ApprovedSha256"
  Add-Type -Namespace PawsTrial -Name Idle -MemberDefinition @'
[StructLayout(LayoutKind.Sequential)] public struct LII { public uint cbSize; public uint dwTime; }
[DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LII i);
[DllImport("kernel32.dll")] static extern uint GetTickCount();
public static uint Last() { var i = new LII(); i.cbSize = 8; if (!GetLastInputInfo(ref i)) throw new System.ComponentModel.Win32Exception(); return i.dwTime; }
public static uint Ms() { return unchecked(GetTickCount() - Last()); }
'@
  $script:TrialIO = @{
    Now = { [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() }
    Sleep = { param($ms) Start-Sleep -Milliseconds $ms }
    Log = { try { $fs = New-Object System.IO.FileStream($tracePath, [IO.FileMode]::Open, [IO.FileAccess]::Read, ([IO.FileShare]"ReadWrite, Delete")) } catch [System.IO.FileNotFoundException] { return "" }
      try { (New-Object System.IO.StreamReader($fs, $utf8)).ReadToEnd() } finally { $fs.Dispose() } }
    Input = { [PawsTrial.Idle]::Last() -ne $script:lastInput }
    Exited = { $script:proc.HasExited }
    Kill = { if (-not $script:proc) { return "" }; Stop-OwnProcess $script:proc }
    Start = {
      $script:proc = Start-Process -FilePath $Exe -PassThru
      Add-OwnProcess (Join-Path $Out "started.txt") $script:proc "program" }
    # written beside and renamed, in UTF-8: the program never reads half a message
    Send = { param($c) if ($script:proc.HasExited) { throw "the program has ended" }
      $end = (Get-Date).AddSeconds(3); [IO.File]::WriteAllText("$cmdPath.new", $c, $utf8)
      while ($true) { try { [IO.File]::Move("$cmdPath.new", $cmdPath); break } catch { if ((Get-Date) -gt $end) { throw "the program does not take commands: $($_.Exception.Message)" }; Start-Sleep -Milliseconds 50 } }
      while ([IO.File]::Exists($cmdPath)) { if ((Get-Date) -gt $end) { throw "the program did not read a command within 3 s" }; Start-Sleep -Milliseconds 30 } }
  }
  # the box takes the keyboard when Paws joins, which Windows allows only after the person has been idle for the foreground lock time
  $end = (Get-Date).AddSeconds($IdleCapSec); while ([PawsTrial.Idle]::Ms() -lt 210000) { if ((Get-Date) -gt $end) { throw "the machine was not left alone for 210 s" }; Start-Sleep -Milliseconds 500 }
  $script:lastInput = [PawsTrial.Idle]::Last()
  $env:STREAKBOOM_DUO = "1"; $env:STREAKBOOM_PAWS_CHAT = "1"; $env:STREAKBOOM_TRIAL_RUN = $run; $env:STREAKBOOM_TRIAL_MODE = $Mode; Remove-Item Env:STREAKBOOM_DUO_FAKE, Env:STREAKBOOM_TEST_NO_BRAIN -ErrorAction SilentlyContinue
  Invoke-Trial $items $run $Mode $Provider $Model $start
  $code = if (-not $script:TrialResult.complete) { 2 } elseif ($script:TrialResult.bad.Count) { 1 } else { 0 }
} catch { Note "INCOMPLETE: $($_.Exception.Message)" }
finally {
  if ($script:proc) { $why = Stop-OwnProcess $script:proc; if ($why) { $code = 2; Note "NOT STOPPED: $why" } }
  Remove-Item Env:STREAKBOOM_DUO, Env:STREAKBOOM_PAWS_CHAT, Env:STREAKBOOM_TRIAL_RUN, Env:STREAKBOOM_TRIAL_MODE -ErrorAction SilentlyContinue
  $r = $script:TrialResult
  if ($r) {
    if (Test-Path -LiteralPath $tracePath) { Copy-Item -LiteralPath $tracePath (Join-Path $Out "trial-trace.jsonl") -Force } # the prepared messages, their answers and the counts
    [IO.File]::WriteAllText((Join-Path $Out $(if ($Mode -eq "real") { "replies.jsonl" } else { "smoke-replies.jsonl" })), ((@($r.records | ForEach-Object { $_ | ConvertTo-Json -Compress -Depth 5 }) -join "`n") + "`n"), $utf8)
    foreach ($b in $r.bad) { Note "NOT AS IT MUST BE: $b" }
    if ($r.stop) { Note "INCOMPLETE: $($r.stop)" }
    Note "$(if ($r.complete) { 'complete' } else { 'incomplete' }): sent $($r.sent) of 16 messages; $($r.calls) requests of the app, $($r.attempts) attempts$(if ($Mode -eq "real") { " at the provider" } else { ", none sent" }); $($r.records.Count) replies"
    [IO.File]::WriteAllText((Join-Path $Out "run.json"), ([ordered]@{ run = $run; mode = $Mode; outcome = $(if ($r.complete) { "complete" } else { "incomplete" }); provider = $Provider; model = $Model; build = $ApprovedSha256; messages = $ListHash
      planned = $script:TrialMost; requests = $r.calls; attempts = $r.attempts; sentToProvider = $(if ($Mode -eq "real") { $r.attempts } else { 0 }); modelLookups = "refused by the guard, not measured"; sent = $r.sent; lineBreaks = "kept"; stop = $r.stop; bad = @($r.bad); exit = $code } | ConvertTo-Json), $utf8)
  }
}
exit $code
