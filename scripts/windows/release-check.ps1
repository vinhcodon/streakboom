# The release-identifier check and the upgrade check (ADR-0205 point 5 and consequences, V-255; C1 c1-c3-live-67, -68, -71; docs/plans/release-check.md).
# A build made from the release source with its own identifier (com.streakboom.releasecheck, its own data folder) is started on synthetic data, and the check
# shows, from outside the program:
#   - the developer command file duo-cmd.txt is neither read nor removed, and no duo-log.txt, duo-dump.txt or duo-cmd-result.txt appears;
#   - STREAKBOOM_DUO_FAKE, STREAKBOOM_DUO_NOBRAIN and STREAKBOOM_TEST_NO_BRAIN change none of that (case "flags");
#   - no global shortcut is held on fresh data: Ctrl+Alt+P and Ctrl+Alt+Shift+P stay free while the program runs (they must be free before it starts), and
#     none is saved; in upgrade-0.11.11 a shortcut the person saved (duo-keys.json, Ctrl+Alt+P) stays registered and saved (Codex on #29);
#   - files written by 0.10.0 and 0.11.11 (synthetic, made by those versions' own code) still read: what the program writes back keeps every field and value
#     they had, except what a run moves by itself and two exact changes the program makes on purpose: tour.done false -> true, keptCheck -> the day of the
#     run (scripts/upgrade/compare-data.mjs). An empty list or object the run filled is kept. A file the program did not write in the run is VOID;
#   - the main process opens no TCP connection to another machine, watched every 50 ms from its start to its end (a second line, see below);
#   - the app's real data folders do not change (names, sizes and write times; never opened).
#   - case "invite": with no variable set, an invitation typed into Peak's own input opens the group chat, and one message sent there gets no canned reply
#     (lib/release-invite.ps1: input only into the program's own windows, checked before every key; a foreign window in front, a Settings window or a
#     key field stops it, VOID). Case "invite-flags" does the same with the three variables set: a canned reply there would mean FAKE works in a release.
#     Not in the dry suite: its stand-in has no windows.
#
# No provider request: the key entry is shared by every identifier (brain.rs KEY_SERVICE "streakboom") and the program calls a provider by itself. The guarantee
# is the provider guard, which refuses the identifier com.streakboom.releasecheck before any key is read (the coordinator's choice, 2026-12-25). So THE CHECKED
# BUILD DIFFERS FROM THE RELEASE IN THAT ONE REFUSAL. The run refuses to start unless the build record's commit contains the guard's commit (-GateCommit).
# Identity (c1-c3-live-72): every build carries the text of both test identifiers, so the exe's strings do not decide. The build record next to the exe
# (test-build.ps1: identifier, config, commit, SHA-256) must match, the exe's SHA-256 must be the approved one (-ApprovedSha256), and in each case the program must write into the releasecheck folders and into no other
# identifier's within the first seconds; otherwise the run stops there, before anything is typed (FAIL if it wrote elsewhere, VOID if it wrote nowhere).
# The connection watch is the second line: it samples the TCP table every 50 ms, so a connection that opens and closes inside one gap can be missed; a gap over
# 500 ms anywhere from the program's start to its end makes the case VOID.
# The script never reads the key store, never prints or stores a key, and touches no window.
#
# Live (the coordinator's slot and Vinh's go; holds the lease of D:\Claude\projects\streakboom-live.lock):
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\windows\release-check.ps1 -Lease <id> -Exe <releasecheck build> -Root <new folder>
#     -NoProviderBy Gate -GateCommit <sha> -ApprovedSha256 <the build's SHA-256>
# Exit 0: every check passed; 1: a check failed; 2: refused, or a check VOID (not shown) and none failed.
param(
  [string]$Lease = "", [string]$Exe = "", [string]$Root = "", [string]$Data = "$env:APPDATA\com.streakboom.releasecheck",
  [string]$RealData = "$env:APPDATA\com.streakboom.app,$env:LOCALAPPDATA\com.streakboom.app,$env:APPDATA\com.streakboom.preview,$env:LOCALAPPDATA\com.streakboom.preview,$env:APPDATA\com.streakboom.duospike,$env:LOCALAPPDATA\com.streakboom.duospike",
  [string]$OwnLocal = "$env:LOCALAPPDATA\com.streakboom.releasecheck",
  [string]$LockFile = "D:\Claude\projects\streakboom-live.lock", [ValidateSet("", "Gate")][string]$NoProviderBy = "",
  [string]$GateCommit = "", [string]$ApprovedSha256 = "", [double]$RunSec = 90, [string]$Cases = "plain,flags,upgrade-0.10.0,upgrade-0.11.11,invite,invite-flags",
  [string]$SavedShortcutCase = "upgrade-0.11.11", [string]$PictureCase = "upgrade-0.11.11", [switch]$Dry, [string]$Fault = "none", [string]$FaultCase = "", [string]$DryConnections = "", [ValidateSet("", "silent", "die")][string]$DryWatchFault = "", [switch]$DryHotkeyTaken, [int]$DryStallMs = 0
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
if (@($caseList | Where-Object { $_ -like "invite*" }).Count) { . (Join-Path $here "lib\release-invite.ps1") }
$fixtures = Join-Path $repo "app\src\lib\fixtures\upgrade"
$compare = Join-Path $repo "scripts\upgrade\compare-data.mjs"
$identifier = "com.streakboom.releasecheck"
$sampleMs = 50; $maxGapMs = 500; $identityEveryMs = 500
# the program must have written into its own folders by then. A dry run has a limit of its own, 10 s: its stand-in is a PowerShell script, whose start took 1.1 s
# as a rule and up to about 5 s on Vinh's machine (2026-12-26), so half of the 6 s of a dry case judged the machine
$identitySec = if ($Dry) { 10 } else { [Math]::Min(20, $RunSec * 0.5) }
$lateSec = [Math]::Max(10, $identitySec) # a program that has not is watched this much longer, only to say whether it writes late or not at all: VOID either way

function Refuse([string]$Why) { if ($Root -and (Test-Path $Root)) { Add-Content (Join-Path $Root "runner.txt") "REFUSED: $Why" }; Write-Output "REFUSED: $Why"; exit 2 }

$watch = $null
# ---- preflight: nothing is started or written to the data folder before all of it passes
if (-not $Root) { Refuse "no -Root" }
$Root = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Root) # absolute: the watch's build, its hash and its start all use this path
if (Test-Path -LiteralPath $Root) { Refuse "-Root $Root exists: give a new folder" }
New-Item -ItemType Directory -Path $Root | Out-Null
try { $null = Assert-LiveLease $LockFile $Lease 15 } catch { Refuse $_.Exception.Message }
if ((Split-Path ([IO.Path]::GetFullPath($Data).TrimEnd('\')) -Leaf) -ne $identifier -and -not $Dry) { Refuse "the data folder must be $identifier's own" }
foreach ($r in @($realList + $OwnLocal)) { if ($r -ne $OwnLocal -and [IO.Path]::GetFullPath($r).TrimEnd('\') -ieq [IO.Path]::GetFullPath($Data).TrimEnd('\')) { Refuse "the data folder is one of the real data folders" } }
if (-not $Dry) {
  try { Assert-ExeIdentity -Exe $Exe -Data $Data -Approved @($identifier) -ApprovedSha256 $ApprovedSha256 } catch { Refuse $_.Exception.Message } # the record and the approved SHA-256
  if (@(Get-Process "streakboom*" -ErrorAction SilentlyContinue).Count) { Refuse "a Streakboom program is running: the machine is not quiet, and the real data folder could change" }
}
if ($NoProviderBy -ne "Gate") { Refuse "no -NoProviderBy Gate: the key entry is shared by every identifier, so a run needs the provider guard's refusal of $identifier in the build" }
$BuildCommit = if ($Dry) { "dry" } else { Get-BuildCommit $Exe }
if (-not $Dry -and -not (Test-GateInBuild $repo $GateCommit $BuildCommit)) { Refuse "the build record's commit '$BuildCommit' does not contain the guard's commit '$GateCommit'" }
# the chat's own words for the network-line check, read from the build's own commit (never from the checkout, which may be newer)
$chatTexts = $null
if (-not $Dry -and @($caseList | Where-Object { $_ -like "invite*" }).Count) {
  $j = & node (Join-Path $here "lib\chat-texts.mjs") $repo $BuildCommit 2>$null # ASCII JSON: git show is read as UTF-8 inside node, never through this pipe
  try { $o = $j | ConvertFrom-Json; $chatTexts = @{}; foreach ($p in $o.PSObject.Properties) { $chatTexts[$p.Name] = $p.Value } } catch { Refuse "the chat's texts of the build's commit could not be read" }
  if (-not $chatTexts.Count) { Refuse "no chat texts were read from the build's commit" }
}
if (Test-Path -LiteralPath $Data) {
  if (-not (Test-Path -LiteralPath (Join-Path $Data ".releasecheck-seeded"))) { Refuse "$Data exists and was not made by this check: look at it first" }
  Remove-Item -LiteralPath $Data -Recurse -Force
}
$held = if ($DryHotkeyTaken) { @("Ctrl+Alt+P") } else { Get-HotkeysHeld }
if ($held.Count) { Refuse "another program already holds $($held -join ', '): the shortcut check could not tell" }
$realBefore = Get-FolderPrint $realList

$results = Join-Path $Root "results.csv"
"case,check,outcome,detail" | Set-Content $results -Encoding utf8
$script:failed = 0; $script:void = 0; $script:abort = $false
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
      if ($case -eq $PictureCase) {
        # the screen picture's switch, left on in a Preview (ADR-0207, V-258): the seed is compared with what the program writes back, so the choice must stay
        $seed = [IO.File]::ReadAllText((Join-Path $old "pet.json")); $on = $seed -replace '"screenPicture": false', '"screenPicture": true'
        if ($on -ceq $seed) { throw "the fixture of $v holds no screenPicture: false to switch on" }
        $old = Join-Path $Root "seed-$v"; New-Item -ItemType Directory -Path $old | Out-Null
        Copy-Item (Join-Path $fixtures "$v\memory.json") $old; [IO.File]::WriteAllText((Join-Path $old "pet.json"), $on)
        Copy-Item (Join-Path $old "pet.json") (Join-Path $Data "pet.json") -Force
      }
    } else { Set-ReturningUser $Data }
    Set-Content -LiteralPath (Join-Path $Data "duo-cmd.txt") "dump" -Encoding ascii
    # the shortcut (ADR-0205; Codex on #29): fresh data has none and must keep none; upgrade-0.11.11 carries one the person saved, which must stay set
    $savedKey = $case -eq $SavedShortcutCase
    if ($savedKey) { [IO.File]::WriteAllText((Join-Path $Data "duo-keys.json"), '{"box":"Ctrl+Alt+P"}', [Text.Encoding]::ASCII) }
    $before = Get-DevFileState $Data
    $stamp = @{}; foreach ($k in @("pet", "memory")) { $p = Join-Path $Data "$k.json"; $stamp[$k] = $(if (Test-Path $p) { (Get-Item $p).LastWriteTimeUtc } else { [DateTime]::MinValue }) }
    Get-ChildItem env: | Where-Object { $_.Name -like "STREAKBOOM_*" } | ForEach-Object { Remove-Item "env:$($_.Name)" }
    if ($case -in @("flags", "invite-flags")) { $env:STREAKBOOM_DUO_FAKE = "1"; $env:STREAKBOOM_DUO_NOBRAIN = "1"; $env:STREAKBOOM_TEST_NO_BRAIN = "1" }
    $envLine = (@(Get-ChildItem env: | Where-Object { $_.Name -like "STREAKBOOM_*" } | Sort-Object Name | ForEach-Object { "$($_.Name)=$($_.Value)" })) -join " "
    Add-Content (Join-Path $Root "runner.txt") "case ${case}: env [$envLine]"

    $isFault = $Dry -and $case -eq $FaultCase
    $f = if ($isFault) { $Fault } else { "none" }
    $dc = if ($isFault) { $DryConnections } else { "" }
    $watchStartError = ""
    try { $watch = Start-ConnWatch -Dir $Root -DryFile $dc -EveryMs $sampleMs -StallMs $(if ($isFault -or $FaultCase -eq "") { $DryStallMs } else { 0 }) -Fault $(if ($isFault -or $FaultCase -eq "") { $DryWatchFault } else { "" }) }
    catch { $watch = $null; $watchStartError = $_.Exception.Message } # the case goes on; its connection row is VOID
    $job = New-PerfJob
    $startUtc = [DateTime]::UtcNow # just before the process is created: the gap to the first sample is counted from here (no Get-Process in between)
    $rootPid = if ($Dry) {
      Start-InPerfJob -Job $job -Exe (Get-Command powershell.exe).Source -Arguments "-NoProfile -ExecutionPolicy Bypass -File `"$(Join-Path $here 'release-standin.ps1')`" -Data `"$Data`" -Sec $RunSec -Fault $f -Real `"$($realList[0])`" -Local `"$OwnLocal`""
    } else { Start-InPerfJob -Job $job -Exe $Exe }
    # the watch, on its own thread: from the program's start to the moment its tree is closed, every gap measured
    Set-ConnWatchTarget $watch $rootPid $startUtc
    $hot = @(); $probed = $false; $inviteRows = @()
    $identity = ""; $idDetail = "" # "" until decided; then pass, FAIL or VOID
    $t0 = [DateTime]::UtcNow
    $runDays = @($startUtc.ToLocalTime().ToString("yyyy-MM-dd")) # the local days the case ran on (the program's day keys are local), for keptCheck (compare-data.mjs)
    while (-not $identity) {
      $el = ([DateTime]::UtcNow - $t0).TotalSeconds
      $sf = Get-StartFolder @($Data, $OwnLocal) $realList $startUtc
      if ($sf.other.Count) { $identity = "FAIL"; $idDetail = "the program wrote into another identifier's folder: " + (($sf.other | Select-Object -First 5) -join " ") }
      elseif ($sf.own.Count) { # judged by the file's own time, not by when this loop saw it: a slow poll does not make a program late
        $at = Get-FirstWriteSec $sf.own $startUtc; if ($null -eq $at) { $at = $el }
        if ($at -le $identitySec) { $identity = "pass"; $idDetail = "wrote into its own folders {0:N1} s after the start, e.g. {1}" -f $at, $sf.own[0] }
        else { $identity = "VOID"; $idDetail = "the program wrote late: the first file in its own folders is from {0:N1} s after the start, the limit is {1} s (a slow start, not a missing write); e.g. {2}" -f $at, $identitySec, $sf.own[0] }
      }
      elseif ($el -ge $identitySec + $lateSec) {
        $gp = Get-Process -Id $rootPid -ErrorAction SilentlyContinue
        $identity = "VOID"; $idDetail = "the program never wrote into a releasecheck folder: nothing within {0:N0} s (the limit is {1} s); it {2}" -f $el, $identitySec, $(if ($gp) { "is still running and used {0:N1} s of processor time" -f $gp.CPU } else { "had ended" })
      }
      else { Start-Sleep -Milliseconds $identityEveryMs }
    }
    $waitFrom = if ($Dry -and $identity -eq "pass") { $t0.AddSeconds($at) } else { $t0 } # dry: the stand-in's own time runs from its start-up, so a slow one still gets its whole case
    if ($identity -eq "pass") { # nothing is typed before the identity is shown
      if ($case -like "invite*") { $inviteRows = @(Invoke-Invitation -ProcessId $rootPid -Job $job -Out $Root -Texts $chatTexts -ChatFile "$case-chat.txt") }
      while (([DateTime]::UtcNow - $waitFrom).TotalSeconds -lt $RunSec * 0.9) {
        if (-not $probed -and ([DateTime]::UtcNow - $waitFrom).TotalSeconds -ge $RunSec * 0.85) { $hot = Get-HotkeysHeld; $probed = $true } # while the program still runs
        Start-Sleep -Milliseconds 100
      }
      if (-not $probed) { $hot = Get-HotkeysHeld; $probed = $true }
    }
    $alive = [bool](Get-Process -Id $rootPid -ErrorAction SilentlyContinue)
    $w = Stop-ConnWatch $watch $watchStartError; $watch = $null
    $conns = $w.conns; $samples = $w.samples; $maxGap = $w.maxGap
    Close-PerfJob $job # ends the whole tree
    Start-Sleep -Milliseconds 500
    $after = Get-DevFileState $Data

    Result $case "identity" $identity $idDetail
    if ($identity -ne "pass") { $script:abort = $true; Remove-Item -LiteralPath $Data -Recurse -Force; break } # nothing else of a build that is not the releasecheck build is judged
    Result $case "started" $(if ($alive) { "pass" } else { "VOID" }) $(if ($alive) { "still running at the end of the wait" } else { "the program had ended before the wait was over: nothing after that was shown" })
    Result $case "cmd file kept" (PassFail ($after.cmdPresent -and $after.cmdHash -eq $before.cmdHash)) $(if (-not $after.cmdPresent) { "duo-cmd.txt was removed" } elseif ($after.cmdHash -ne $before.cmdHash) { "duo-cmd.txt changed" } else { "" })
    Result $case "no dev files" (PassFail ($after.written.Count -eq 0)) ($after.written -join " ")
    foreach ($ir in $inviteRows) { Result $case $ir.check $ir.outcome $ir.detail }
    $kp = Join-Path $Data "duo-keys.json"
    $keyBox = if (Test-Path -LiteralPath $kp) { try { [string](Get-Content -LiteralPath $kp -Raw | ConvertFrom-Json).box } catch { "unreadable" } } else { "" }
    if ($savedKey) {
      $okKept = $probed -and (($hot | Sort-Object) -join ",") -eq "Ctrl+Alt+P" -and $keyBox -eq "Ctrl+Alt+P"
      Result $case "shortcut kept" $(if (-not $probed) { "VOID" } else { PassFail $okKept }) ("held while running: [{0}]; saved in duo-keys.json: '{1}' (expected Ctrl+Alt+P for both)" -f ($hot -join " "), $keyBox)
    } else {
      Result $case "no shortcut" $(if (-not $probed) { "VOID" } else { PassFail ($hot.Count -eq 0) }) ($hot -join " ")
      Result $case "shortcut unset" (PassFail ($keyBox -eq "")) $(if ($keyBox) { "duo-keys.json holds '$keyBox' on fresh data" } else { "no shortcut saved" })
    }
    $watchDetail = if ($w.error -and -not $samples) { "no samples: $($w.error)" } else { "{0} samples, largest gap {1:N0} ms at {3:N0} ms after the start (start to first sample included; that gap: {4}){2}" -f $samples, $maxGap, $(if ($w.error) { "; the watch stopped: $($w.error)" } else { "" }), $w.maxGapAt, $w.why }
    $connOutcome = Get-ConnOutcome $w $maxGapMs
    Result $case "no remote connection" $connOutcome $(if ($conns.Count) { ((@($conns | Select-Object -Unique)) -join " ") + "; $watchDetail" } else { $watchDetail })
    if ($old) {
      foreach ($k in @("pet", "memory")) {
        $p = Join-Path $Data "$k.json"
        $wrote = (Test-Path $p) -and (Get-Item $p).LastWriteTimeUtc -gt $stamp[$k]
        $days = (@($runDays + (Get-Date).ToString("yyyy-MM-dd")) | Select-Object -Unique) -join ","
        $out = & node $compare (Join-Path $old "$k.json") $p $k $days 2>&1
        $ok = $LASTEXITCODE -eq 0
        $outcome = if (-not $ok) { "FAIL" } elseif (-not $wrote) { "VOID" } else { "pass" }
        Result $case "$k kept" $outcome ((@($out) -join "; ") + $(if (-not $wrote) { "the program did not write $k.json in the run: not shown" } else { "" }))
        if (Test-Path $p) { Copy-Item $p (Join-Path $Root "$case-$k.json") }
      }
    }
    Remove-Item -LiteralPath $Data -Recurse -Force
  }
} finally {
  Close-ConnWatch $watch # a case cut short by an error leaves no watch behind
  Get-ChildItem env: | Where-Object { $_.Name -like "STREAKBOOM_*" } | ForEach-Object { Remove-Item "env:$($_.Name)" }
  foreach ($k in $saved.Keys) { Set-Item "env:$k" $saved[$k] }
  if (Test-Path -LiteralPath (Join-Path $Data ".releasecheck-seeded")) { Remove-Item -LiteralPath $Data -Recurse -Force -ErrorAction SilentlyContinue }
  $changed = Compare-FolderPrint $realBefore (Get-FolderPrint $realList)
  Result "all" "real data unchanged" (PassFail ($changed.Count -eq 0)) (($changed | Select-Object -First 10) -join "; ")
  $released = Remove-LiveLease $LockFile $Lease
  Add-Content (Join-Path $Root "runner.txt") ("finished: {0} failed, {1} VOID{4}; data folder removed: {2}; lock released: {3}" -f $script:failed, $script:void, -not (Test-Path -LiteralPath $Data), $released, $(if ($script:abort) { "; STOPPED at the identity check, later cases not run" } else { "" }))
}
exit $(if ($script:failed) { 1 } elseif ($script:void) { 2 } else { 0 })
