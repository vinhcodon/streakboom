# The release-identifier check and the upgrade check (ADR-0205 point 5 and consequences, V-255; C1 c1-c3-live-67, -68, -71; docs/plans/release-check.md).
# A build made from the release source with its own identifier (com.streakboom.releasecheck, its own data folder) is started on synthetic data, and the check
# shows, from outside the program:
#   - the developer command file duo-cmd.txt is neither read nor removed, and no duo-log.txt, duo-dump.txt or duo-cmd-result.txt appears;
#   - STREAKBOOM_DUO_FAKE, STREAKBOOM_DUO_NOBRAIN and STREAKBOOM_TEST_NO_BRAIN change none of that (case "flags");
#   - no global shortcut is held: Ctrl+Alt+P and Ctrl+Alt+Shift+P stay free while the program runs (they must be free before it starts);
#   - files written by 0.10.0 and 0.11.11 (synthetic, made by those versions' own code) still read: what the program writes back keeps every field and value
#     they had, except what a run moves by itself (scripts/upgrade/compare-data.mjs). A file the program did not write in the run is VOID, never a pass;
#   - the main process opens no TCP connection to another machine, watched every 50 ms from its start to its end (a second line, see below);
#   - the app's real data folders do not change (names, sizes and write times; never opened).
# Not shown here yet: the group chat on with no variable set, and one message with no canned reply (the invitation step comes with C2's final build).
#
# No provider request: the key entry is shared by every identifier (brain.rs KEY_SERVICE "streakboom") and the program calls a provider by itself. The guarantee
# is the provider guard, which refuses the identifier com.streakboom.releasecheck before any key is read (the coordinator's choice, 2026-12-25). So THE CHECKED
# BUILD DIFFERS FROM THE RELEASE IN THAT ONE REFUSAL. The run refuses to start unless the build's commit (-BuildCommit) contains the guard's commit (-GateCommit).
# The connection watch is the second line: it samples the TCP table every 50 ms, so a connection that opens and closes inside one gap can be missed; a gap over
# 500 ms anywhere from the program's start to its end makes the case VOID.
# The script never reads the key store, never prints or stores a key, and touches no window.
#
# Live (the coordinator's slot and Vinh's go; holds the lease of D:\Claude\projects\streakboom-live.lock):
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\windows\release-check.ps1 -Lease <id> -Exe <releasecheck build> -Root <new folder>
#     -NoProviderBy Gate -GateCommit <sha> -BuildCommit <sha>
# Exit 0: every check passed; 1: a check failed; 2: refused, or a check VOID (not shown) and none failed.
param(
  [string]$Lease = "", [string]$Exe = "", [string]$Root = "", [string]$Data = "$env:APPDATA\com.streakboom.releasecheck",
  [string]$RealData = "$env:APPDATA\com.streakboom.app,$env:LOCALAPPDATA\com.streakboom.app,$env:APPDATA\com.streakboom.preview",
  [string]$LockFile = "D:\Claude\projects\streakboom-live.lock", [ValidateSet("", "Gate")][string]$NoProviderBy = "",
  [string]$GateCommit = "", [string]$BuildCommit = "", [double]$RunSec = 90, [string]$Cases = "plain,flags,upgrade-0.10.0,upgrade-0.11.11",
  [switch]$Dry, [string]$Fault = "none", [string]$FaultCase = "", [string]$DryConnections = "", [switch]$DryHotkeyTaken, [int]$DryStallMs = 0
)
$ErrorActionPreference = "Stop"
$caseList = @($Cases -split "[,\s]+" | ForEach-Object { $_.Trim() } | Where-Object { $_ })
$realList = @($RealData -split "," | ForEach-Object { $_.Trim() } | Where-Object { $_ })
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$repo = (Resolve-Path (Join-Path $here "..\..")).Path
. (Join-Path $here "live-lock.ps1")
. (Join-Path $here "exe-identity.ps1")
. (Join-Path $here "returning-user.ps1")
. (Join-Path $here "lib\proc-sample.ps1")
. (Join-Path $here "lib\release-probe.ps1")
$fixtures = Join-Path $repo "app\src\lib\fixtures\upgrade"
$compare = Join-Path $repo "scripts\upgrade\compare-data.mjs"
$identifier = "com.streakboom.releasecheck"
$sampleMs = 50; $maxGapMs = 500

function Refuse([string]$Why) { if ($Root -and (Test-Path $Root)) { Add-Content (Join-Path $Root "runner.txt") "REFUSED: $Why" }; Write-Output "REFUSED: $Why"; exit 2 }

# ---- preflight: nothing is started or written to the data folder before all of it passes
if (-not $Root) { Refuse "no -Root" }
if (Test-Path -LiteralPath $Root) { Refuse "-Root $Root exists: give a new folder" }
New-Item -ItemType Directory -Path $Root | Out-Null
try { $null = Assert-LiveLease $LockFile $Lease 15 } catch { Refuse $_.Exception.Message }
if ((Split-Path ([IO.Path]::GetFullPath($Data).TrimEnd('\')) -Leaf) -ne $identifier -and -not $Dry) { Refuse "the data folder must be $identifier's own" }
foreach ($r in $realList) { if ([IO.Path]::GetFullPath($r).TrimEnd('\') -ieq [IO.Path]::GetFullPath($Data).TrimEnd('\')) { Refuse "the data folder is one of the real data folders" } }
if (-not $Dry) {
  try { Assert-ExeIdentity -Exe $Exe -Data $Data -Approved @($identifier) } catch { Refuse $_.Exception.Message }
  if (@(Get-Process "streakboom*" -ErrorAction SilentlyContinue).Count) { Refuse "a Streakboom program is running: the machine is not quiet, and the real data folder could change" }
}
if ($NoProviderBy -ne "Gate") { Refuse "no -NoProviderBy Gate: the key entry is shared by every identifier, so a run needs the provider guard's refusal of $identifier in the build" }
if (-not $Dry -and -not (Test-GateInBuild $repo $GateCommit $BuildCommit)) { Refuse "the build's commit '$BuildCommit' does not contain the guard's commit '$GateCommit'" }
if (Test-Path -LiteralPath $Data) {
  if (-not (Test-Path -LiteralPath (Join-Path $Data ".releasecheck-seeded"))) { Refuse "$Data exists and was not made by this check: look at it first" }
  Remove-Item -LiteralPath $Data -Recurse -Force
}
$held = if ($DryHotkeyTaken) { @("Ctrl+Alt+P") } else { Get-HotkeysHeld }
if ($held.Count) { Refuse "another program already holds $($held -join ', '): the shortcut check could not tell" }
$realBefore = Get-FolderPrint $realList

$results = Join-Path $Root "results.csv"
"case,check,outcome,detail" | Set-Content $results -Encoding utf8
$script:failed = 0; $script:void = 0
function Result([string]$Case, [string]$Check, [string]$Outcome, [string]$Detail = "") {
  if ($Outcome -eq "FAIL") { $script:failed++ } elseif ($Outcome -eq "VOID") { $script:void++ }
  ('{0},{1},{2},"{3}"' -f $Case, $Check, $Outcome, ($Detail -replace '"', "'")) | Add-Content $results -Encoding utf8
}
function PassFail([bool]$Ok) { if ($Ok) { "pass" } else { "FAIL" } }
"release check: exe $Exe; sha256 $(if ($Dry) { 'dry' } else { (Get-FileHash $Exe -Algorithm SHA256).Hash }); data $Data; real data watched: $($realList -join ', '); no provider by the guard (gate $GateCommit in build $BuildCommit; the checked build differs from the release in that refusal); cases $($caseList -join ','); watch every $sampleMs ms, VOID over $maxGapMs ms; script $(git -C $repo rev-parse HEAD 2>$null)$(if ($Dry) { "; DRY, fault $Fault in $FaultCase" })" | Set-Content (Join-Path $Root "runner.txt")

$saved = @{}; Get-ChildItem env: | Where-Object { $_.Name -like "STREAKBOOM_*" } | ForEach-Object { $saved[$_.Name] = $_.Value }
try {
  foreach ($case in $caseList) {
    # seed: the synthetic folder, and a command file a test build would run and remove
    New-Item -ItemType Directory -Path $Data -Force | Out-Null
    Set-Content -LiteralPath (Join-Path $Data ".releasecheck-seeded") "made by release-check.ps1"
    $old = $null
    if ($case -like "upgrade-*") {
      $v = $case.Substring(8)
      Copy-Item (Join-Path $fixtures "$v\pet.json") (Join-Path $Data "pet.json"); Copy-Item (Join-Path $fixtures "$v\memory.json") (Join-Path $Data "memory.json")
      $old = Join-Path $fixtures $v
    } else { Set-ReturningUser $Data }
    Set-Content -LiteralPath (Join-Path $Data "duo-cmd.txt") "dump" -Encoding ascii
    $before = Get-DevFileState $Data
    $stamp = @{}; foreach ($k in @("pet", "memory")) { $p = Join-Path $Data "$k.json"; $stamp[$k] = $(if (Test-Path $p) { (Get-Item $p).LastWriteTimeUtc } else { [DateTime]::MinValue }) }
    Get-ChildItem env: | Where-Object { $_.Name -like "STREAKBOOM_*" } | ForEach-Object { Remove-Item "env:$($_.Name)" }
    if ($case -eq "flags") { $env:STREAKBOOM_DUO_FAKE = "1"; $env:STREAKBOOM_DUO_NOBRAIN = "1"; $env:STREAKBOOM_TEST_NO_BRAIN = "1" }
    $envLine = (@(Get-ChildItem env: | Where-Object { $_.Name -like "STREAKBOOM_*" } | Sort-Object Name | ForEach-Object { "$($_.Name)=$($_.Value)" })) -join " "
    Add-Content (Join-Path $Root "runner.txt") "case ${case}: env [$envLine]"

    $isFault = $Dry -and $case -eq $FaultCase
    $f = if ($isFault) { $Fault } else { "none" }
    $dc = if ($isFault) { $DryConnections } else { "" }
    $job = New-PerfJob
    $rootPid = if ($Dry) {
      Start-InPerfJob -Job $job -Exe (Get-Command powershell.exe).Source -Arguments "-NoProfile -ExecutionPolicy Bypass -File `"$(Join-Path $here 'release-standin.ps1')`" -Data `"$Data`" -Sec $RunSec -Fault $f -Real `"$($realList[0])`""
    } else { Start-InPerfJob -Job $job -Exe $Exe }
    # the watch: from the program's start to the moment its tree is closed, every gap measured
    $proc = Get-Process -Id $rootPid -ErrorAction SilentlyContinue
    $startUtc = if ($proc) { $proc.StartTime.ToUniversalTime() } else { [DateTime]::UtcNow }
    $conns = New-Object System.Collections.Generic.List[string]
    $last = $startUtc; $maxGap = 0.0; $samples = 0; $hot = @(); $probed = $false; $stalled = $false
    $t0 = [DateTime]::UtcNow
    while ($true) {
      foreach ($c in (Get-RemoteConnections @($rootPid) $dc)) { $conns.Add($c) }
      $now = [DateTime]::UtcNow; $gap = ($now - $last).TotalMilliseconds; if ($gap -gt $maxGap) { $maxGap = $gap }; $last = $now; $samples++
      $el = ($now - $t0).TotalSeconds
      if (-not $probed -and $el -ge $RunSec * 0.85) { $hot = Get-HotkeysHeld; $probed = $true } # while the program still runs
      if ($el -ge $RunSec * 0.9) { break }
      if ($DryStallMs -and -not $stalled -and $el -ge $RunSec * 0.3) { Start-Sleep -Milliseconds $DryStallMs; $stalled = $true } # the dry fault: a missed stretch
      Start-Sleep -Milliseconds $sampleMs
    }
    $alive = [bool](Get-Process -Id $rootPid -ErrorAction SilentlyContinue)
    foreach ($c in (Get-RemoteConnections @($rootPid) $dc)) { $conns.Add($c) }
    $endGap = ([DateTime]::UtcNow - $last).TotalMilliseconds; if ($endGap -gt $maxGap) { $maxGap = $endGap }
    Close-PerfJob $job # ends the whole tree
    Start-Sleep -Milliseconds 500
    $after = Get-DevFileState $Data

    Result $case "started" $(if ($alive) { "pass" } else { "VOID" }) $(if ($alive) { "still running at the end of the wait" } else { "the program had ended before the wait was over: nothing after that was shown" })
    Result $case "cmd file kept" (PassFail ($after.cmdPresent -and $after.cmdHash -eq $before.cmdHash)) $(if (-not $after.cmdPresent) { "duo-cmd.txt was removed" } elseif ($after.cmdHash -ne $before.cmdHash) { "duo-cmd.txt changed" } else { "" })
    Result $case "no dev files" (PassFail ($after.written.Count -eq 0)) ($after.written -join " ")
    Result $case "no shortcut" $(if (-not $probed) { "VOID" } else { PassFail ($hot.Count -eq 0) }) ($hot -join " ")
    $watchDetail = "{0} samples, largest gap {1:N0} ms (start to first sample included)" -f $samples, $maxGap
    $connOutcome = if ($conns.Count) { "FAIL" } elseif ($maxGap -gt $maxGapMs) { "VOID" } else { "pass" }
    Result $case "no remote connection" $connOutcome $(if ($conns.Count) { ((@($conns | Select-Object -Unique)) -join " ") + "; $watchDetail" } else { $watchDetail })
    if ($old) {
      foreach ($k in @("pet", "memory")) {
        $p = Join-Path $Data "$k.json"
        $wrote = (Test-Path $p) -and (Get-Item $p).LastWriteTimeUtc -gt $stamp[$k]
        $out = & node $compare (Join-Path $old "$k.json") $p $k 2>&1
        $ok = $LASTEXITCODE -eq 0
        $outcome = if (-not $ok) { "FAIL" } elseif (-not $wrote) { "VOID" } else { "pass" }
        Result $case "$k kept" $outcome ((@($out) -join "; ") + $(if (-not $wrote) { "the program did not write $k.json in the run: not shown" } else { "" }))
        if (Test-Path $p) { Copy-Item $p (Join-Path $Root "$case-$k.json") }
      }
    }
    Remove-Item -LiteralPath $Data -Recurse -Force
  }
} finally {
  Get-ChildItem env: | Where-Object { $_.Name -like "STREAKBOOM_*" } | ForEach-Object { Remove-Item "env:$($_.Name)" }
  foreach ($k in $saved.Keys) { Set-Item "env:$k" $saved[$k] }
  if (Test-Path -LiteralPath (Join-Path $Data ".releasecheck-seeded")) { Remove-Item -LiteralPath $Data -Recurse -Force -ErrorAction SilentlyContinue }
  $changed = Compare-FolderPrint $realBefore (Get-FolderPrint $realList)
  Result "all" "real data unchanged" (PassFail ($changed.Count -eq 0)) (($changed | Select-Object -First 10) -join "; ")
  $released = Remove-LiveLease $LockFile $Lease
  Add-Content (Join-Path $Root "runner.txt") ("finished: {0} failed, {1} VOID; data folder removed: {2}; lock released: {3}" -f $script:failed, $script:void, -not (Test-Path -LiteralPath $Data), $released)
}
exit $(if ($script:failed) { 1 } elseif ($script:void) { 2 } else { 0 })
