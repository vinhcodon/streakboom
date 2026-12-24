# The release-identifier check and the upgrade check (ADR-0205 point 5 and consequences, V-255; C1 c1-c3-live-67). A build made from the release source with
# its own identifier (com.streakboom.releasecheck, its own data folder; config scripts/windows/release-check/tauri.releasecheck.conf.json) is started four times
# on synthetic data, and the check shows, from outside the program:
#   - the developer command file duo-cmd.txt is neither read nor removed, and no duo-log.txt, duo-dump.txt or duo-cmd-result.txt appears;
#   - STREAKBOOM_DUO_FAKE, STREAKBOOM_DUO_NOBRAIN and STREAKBOOM_TEST_NO_BRAIN change none of that (launch "flags");
#   - no global shortcut is held: the experiment's Ctrl+Alt+P and Ctrl+Alt+Shift+P stay free while the program runs (they must be free before it starts);
#   - files written by 0.10.0 and 0.11.11 (synthetic, made by those versions' own code) still read: the program starts on them, and what it writes back keeps
#     every field and value they had, except what a run moves by itself (scripts/upgrade/compare-data.mjs);
#   - no TCP connection of the main process to another machine, sampled every 250 ms.
# Not shown here: that the group chat is on with no variable set (it needs an invitation through the program's own window; the step is written once the
# release build exists), the cap of 60 (no chat is sent; it is shown on the same files by app/src/lib/upgrade-data.test.ts), that FAKE and NOBRAIN do nothing to
# a message (no message is sent).
#
# No provider request: the key entry is shared by every identifier (brain.rs KEY_SERVICE "streakboom") and the program calls a provider by itself, so the check
# refuses to start unless one guarantee holds, chosen by -NoProviderBy:
#   Gate      the build's commit (-BuildCommit) contains the commit that makes the provider guard refuse the releasecheck identifier (-GateCommit);
#   Firewall  an enabled outbound block rule for exactly this exe exists (Vinh makes it and removes it).
# The script never reads the key store, never prints or stores a key, and touches no window.
#
# Live (needs the coordinator's slot and Vinh's go; holds the lease of D:\Claude\projects\streakboom-live.lock):
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\windows\release-check.ps1 -Lease <id> -Exe <releasecheck build> -Root <new folder>
#     -NoProviderBy Gate -GateCommit <sha> -BuildCommit <sha>       (or -NoProviderBy Firewall)
# Exit 0: every check passed; 1: a check failed; 2: refused or VOID before anything was shown (nothing started, or stopped and cleaned).
param(
  [string]$Lease = "", [string]$Exe = "", [string]$Root = "", [string]$Data = "$env:APPDATA\com.streakboom.releasecheck",
  [string]$LockFile = "D:\Claude\projects\streakboom-live.lock", [ValidateSet("", "Gate", "Firewall")][string]$NoProviderBy = "",
  [string]$GateCommit = "", [string]$BuildCommit = "", [double]$RunSec = 90, [string]$Cases = "plain,flags,upgrade-0.10.0,upgrade-0.11.11",
  [switch]$Dry, [string]$Fault = "none", [string]$FaultCase = "", [string]$DryConnections = "", [switch]$DryHotkeyTaken
)
$ErrorActionPreference = "Stop"
$caseList = @($Cases -split "[,\s]+" | ForEach-Object { $_.Trim() } | Where-Object { $_ })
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

function Refuse([string]$Why) { if ($Root -and (Test-Path $Root)) { Add-Content (Join-Path $Root "runner.txt") "REFUSED: $Why" }; Write-Output "REFUSED: $Why"; exit 2 }

# ---- preflight: nothing is started or written to the data folder before all of it passes
if (-not $Root) { Refuse "no -Root" }
if (Test-Path -LiteralPath $Root) { Refuse "-Root $Root exists: give a new folder" }
New-Item -ItemType Directory -Path $Root | Out-Null
try { $null = Assert-LiveLease $LockFile $Lease 15 } catch { Refuse $_.Exception.Message }
if ((Split-Path ([IO.Path]::GetFullPath($Data).TrimEnd('\')) -Leaf) -ne $identifier -and -not $Dry) { Refuse "the data folder must be $identifier's own" }
if (-not $Dry) {
  try { Assert-ExeIdentity -Exe $Exe -Data $Data -Approved @($identifier) } catch { Refuse $_.Exception.Message }
  if (@(Get-Process "streakboom*" -ErrorAction SilentlyContinue).Count) { Refuse "a Streakboom program is running: the machine is not quiet" }
}
switch ($NoProviderBy) {
  "Gate" { if (-not $Dry -and -not (Test-GateInBuild $repo $GateCommit $BuildCommit)) { Refuse "-NoProviderBy Gate: the build's commit $BuildCommit does not contain the gate commit $GateCommit" } }
  "Firewall" { if (-not $Dry -and -not (Test-FirewallBlock $Exe)) { Refuse "-NoProviderBy Firewall: no enabled outbound block rule for $Exe" } }
  default { Refuse "no -NoProviderBy: the key entry is shared by every identifier, so a run needs a guarantee that no provider request leaves (Gate or Firewall)" }
}
if (Test-Path -LiteralPath $Data) {
  if (-not (Test-Path -LiteralPath (Join-Path $Data ".releasecheck-seeded"))) { Refuse "$Data exists and was not made by this check: look at it first" }
  Remove-Item -LiteralPath $Data -Recurse -Force
}
$held = if ($DryHotkeyTaken) { @("Ctrl+Alt+P") } else { Get-HotkeysHeld }
if ($held.Count) { Refuse "another program already holds $($held -join ', '): the shortcut check could not tell" }

$results = Join-Path $Root "results.csv"
"case,check,outcome,detail" | Set-Content $results -Encoding utf8
$script:failed = 0
function Result([string]$Case, [string]$Check, [bool]$Ok, [string]$Detail = "") {
  if (-not $Ok) { $script:failed++ }
  ('{0},{1},{2},"{3}"' -f $Case, $Check, $(if ($Ok) { "pass" } else { "FAIL" }), ($Detail -replace '"', "'")) | Add-Content $results -Encoding utf8
}
"release check: exe $Exe; sha256 $(if ($Dry) { 'dry' } else { (Get-FileHash $Exe -Algorithm SHA256).Hash }); data $Data; no provider by $NoProviderBy (gate $GateCommit, build $BuildCommit); cases $($caseList -join ','); script $(git -C $repo rev-parse HEAD 2>$null)$(if ($Dry) { "; DRY, fault $Fault in $FaultCase" })" | Set-Content (Join-Path $Root "runner.txt")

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
    $petBefore = (Get-Item (Join-Path $Data "pet.json")).LastWriteTimeUtc
    Get-ChildItem env: | Where-Object { $_.Name -like "STREAKBOOM_*" } | ForEach-Object { Remove-Item "env:$($_.Name)" }
    if ($case -eq "flags") { $env:STREAKBOOM_DUO_FAKE = "1"; $env:STREAKBOOM_DUO_NOBRAIN = "1"; $env:STREAKBOOM_TEST_NO_BRAIN = "1" }
    $envLine = (@(Get-ChildItem env: | Where-Object { $_.Name -like "STREAKBOOM_*" } | Sort-Object Name | ForEach-Object { "$($_.Name)=$($_.Value)" })) -join " "
    Add-Content (Join-Path $Root "runner.txt") "case ${case}: env [$envLine]"

    $job = New-PerfJob
    $f = if ($Dry -and $case -eq $FaultCase) { $Fault } else { "none" }
    $rootPid = if ($Dry) {
      Start-InPerfJob -Job $job -Exe (Get-Command powershell.exe).Source -Arguments "-NoProfile -ExecutionPolicy Bypass -File `"$(Join-Path $here 'release-standin.ps1')`" -Data `"$Data`" -Sec $RunSec -Fault $f"
    } else { Start-InPerfJob -Job $job -Exe $Exe }
    $conns = @(); $hot = @(); $t0 = [DateTime]::UtcNow
    while (([DateTime]::UtcNow - $t0).TotalSeconds -lt $RunSec * 0.9) {
      $dc = if ($Dry -and $case -eq $FaultCase) { $DryConnections } else { "" }
      $conns += Get-RemoteConnections @($rootPid) $dc
      Start-Sleep -Milliseconds 250
    }
    $hot = Get-HotkeysHeld # while the program still runs
    $alive = [bool](Get-Process -Id $rootPid -ErrorAction SilentlyContinue)
    Close-PerfJob $job # ends the whole tree
    Start-Sleep -Milliseconds 500
    $after = Get-DevFileState $Data

    Result $case "started" $alive $(if ($alive) { "still running at the end of the wait" } else { "the program had ended before the wait was over" })
    Result $case "cmd file kept" ($after.cmdPresent -and $after.cmdHash -eq $before.cmdHash) $(if (-not $after.cmdPresent) { "duo-cmd.txt was removed" } elseif ($after.cmdHash -ne $before.cmdHash) { "duo-cmd.txt changed" } else { "" })
    Result $case "no dev files" ($after.written.Count -eq 0) ($after.written -join " ")
    Result $case "no shortcut" ($hot.Count -eq 0) ($hot -join " ")
    Result $case "no remote connection" ($conns.Count -eq 0) ((@($conns | Select-Object -Unique)) -join " ")
    if ($old) {
      $wrote = (Get-Item (Join-Path $Data "pet.json")).LastWriteTimeUtc -gt $petBefore
      foreach ($k in @("pet", "memory")) {
        $out = & node $compare (Join-Path $old "$k.json") (Join-Path $Data "$k.json") $k 2>&1
        Result $case "$k kept" ($LASTEXITCODE -eq 0) ((@($out) -join "; ") + $(if ($k -eq "pet" -and -not $wrote) { " (the program did not write pet.json in the run: kept means untouched)" } else { "" }))
      }
      Copy-Item (Join-Path $Data "pet.json") (Join-Path $Root "$case-pet.json"); Copy-Item (Join-Path $Data "memory.json") (Join-Path $Root "$case-memory.json")
    }
    Remove-Item -LiteralPath $Data -Recurse -Force
  }
} finally {
  Get-ChildItem env: | Where-Object { $_.Name -like "STREAKBOOM_*" } | ForEach-Object { Remove-Item "env:$($_.Name)" }
  foreach ($k in $saved.Keys) { Set-Item "env:$k" $saved[$k] }
  if (Test-Path -LiteralPath (Join-Path $Data ".releasecheck-seeded")) { Remove-Item -LiteralPath $Data -Recurse -Force -ErrorAction SilentlyContinue }
  $released = Remove-LiveLease $LockFile $Lease
  Add-Content (Join-Path $Root "runner.txt") ("finished: {0} check(s) failed; data folder removed: {1}; lock released: {2}" -f $script:failed, -not (Test-Path -LiteralPath $Data), $released)
}
exit $(if ($script:failed) { 1 } else { 0 })
