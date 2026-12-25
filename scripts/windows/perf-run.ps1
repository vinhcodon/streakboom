# The resource measurement of T5 (ADR-0165 T5, issue #9, ADR-0191, ADR-0192): ONE segment of at most 85 minutes, with its own booked slot and lease.
# Blocks of launches (for the A/B baseline: baseline, T5, baseline), each launch started suspended inside a Windows job so the CPU of every process it
# starts is counted (scripts/windows/lib/proc-sample.ps1), driven through the developer command file, sampled per process, then ended by closing the job.
# The order, the repeats and the minutes come from scripts/perf/plan.mjs (tested); the arithmetic from scripts/perf/summarise.mjs (tested). The method and
# the run list are in docs/plans/cpu-method.md.
#
# The guards are those of run-t3b1.ps1:
#   - ADR-0190: the exact lease (-Lease) is checked before the process check, the backup or any data use, with the minutes the plan needs; again before every
#     interval (at least 3 minutes left for the restore, or the segment stops early); it is released only in the `finally`, after every program of the run has
#     stopped and the data folder is restored with every hash matching, and only if the lease id still matches. Otherwise the lock stays and it is reported.
#   - The build is the build of the data folder (exe-identity.ps1): only %APPDATA%\com.streakboom.duospike, never the installed Peak's com.streakboom.app.
#   - The data folder is backed up and restored, checked by a SHA-256 of every file; nothing of the data is touched while a program of the run is alive.
#   - It ends only the job's processes (kill-on-close) and each launch's program through the handle held since its start. Being sampled in the tree is not a
#     right to end a process: one that is left, and any other streakboom process, the same build included, is left running and named, and the run fails closed.
#   - The start record (started.txt) is evidence only, never read back by the run; one that is already there, whatever it is, refuses the run before any write.
#   - A command that moves Paws must be followed by the program's own log line (`expect`), or the run is VOID (exit 2): a tray press outside a visit would hide
#     Peak and the rest of the launch would measure the wrong thing.
# Power (C1 on #9): a run starts on AC only, unless -AllowBattery says battery is measured; every sample records the source and the plan, and the summary
# invalidates an interval with a change inside it and never pools intervals of different power in one phase row.
# Reads only process counters of the program's own tree, the machine's total busy time and the program's own log. No window title, no content, no click, no key.
# Of each msedgewebview2 process of that tree it reads the command line once, to keep only the kind (--type mapped to a fixed set); the text itself is never kept.
#
# -Dry: offline, the same control flow on t3b1-fakeprogram.ps1 (a PowerShell stand-in that reads the same command file and writes the same log lines) in a
# scratch -Data folder with a scratch -LockFile; -TimeScale shortens the waits (dry only). What stays live-only: the real build in the job (and whether its
# WebView2 processes stay in it), the real program's lines and timings, exe identity.
#
# Example (live, once the coordinator has booked the slot and Vinh has given the go):
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\windows\perf-run.ps1 -Lease <id> -Exe <T3 build>.exe -ApprovedSha256 <its SHA-256> -Root D:\perf\t5-seg1 `
#     -Plan scripts\perf\scenarios\baseline-solo.json=3,scripts\perf\scenarios\t5-duo.json=3,scripts\perf\scenarios\baseline-solo.json=3
param([Parameter(Mandatory = $true)][string]$Lease, [Parameter(Mandatory = $true)][string]$Exe, [Parameter(Mandatory = $true)][string]$Root,
      [Parameter(Mandatory = $true)][string[]]$Plan, [string]$BaselineExe = "",
      [string]$Data = "$env:APPDATA\com.streakboom.duospike", [string]$LockFile = "", [string]$ProcessFilter = "streakboom*",
      [switch]$Dry, [double]$TimeScale = 1, [string]$FakeProgram = "", [string]$DryHost = "", [string]$Fault = "none",
      [switch]$AllowBattery, [string]$DryPower = "", [string]$DryPowerEvents = "", [string]$ApprovedSha256 = "") # one SHA-256, or the build's and the baseline's with a comma
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$repo = Split-Path -Parent (Split-Path -Parent $here)
. (Join-Path $here "live-lock.ps1")
. (Join-Path $here "own-process.ps1")
$lookForOthers = -not $Dry -or $PSBoundParameters.ContainsKey("ProcessFilter") # a dry run looks for foreign processes only under a filter of its own
if (-not $LockFile) { $LockFile = $script:LiveLockDefault }
if (-not $FakeProgram) { $FakeProgram = Join-Path $here "t3b1-fakeprogram.ps1" }
$fakeTakesBoxSec = $Dry -and (Test-Path $FakeProgram) -and ((Get-Content -Raw $FakeProgram) -match '\[double\]\$BoxSec') # read once; an older stand-in is started as before
if ($Dry) {
  $full = [System.IO.Path]::GetFullPath($Data).TrimEnd('\')
  if ((Split-Path $full -Leaf) -like "com.streakboom*") { throw "a dry run needs a scratch -Data folder, never an app's data folder" }
  if ($LockFile -eq $script:LiveLockDefault) { throw "a dry run needs a scratch -LockFile, never the live lock" }
} else {
  if ($TimeScale -ne 1) { throw "-TimeScale is for dry runs only" }
  if ($DryPower -or $DryPowerEvents) { throw "-DryPower and -DryPowerEvents are for dry runs only" }
  if ($DryHost) { throw "-DryHost is for dry runs only" }
  # live: only the one shared lock of ADR-0190 (Codex on #9), checked before anything else
  if ([System.IO.Path]::GetFullPath($LockFile) -ne [System.IO.Path]::GetFullPath($script:LiveLockDefault)) { throw "a live run uses only the live lock $script:LiveLockDefault, not $LockFile. Refused, nothing was written" }
}
# -Root and -Data never overlap and are not redirected, in dry runs too (lib\path-guard.ps1), before any write
. (Join-Path $here "lib\path-guard.ps1")
Assert-RunPaths $Data $Root

# 1. the plan (pure: nothing is touched): the steps and the minutes, refused if a scenario has a problem or the segment is over 85 minutes
$planArgs = @(); foreach ($p in ($Plan | ForEach-Object { $_ -split "," } | Where-Object { $_ })) { $kv = $p -split "=", 2; $planArgs += @($kv[0].Trim(), $(if ($kv.Count -gt 1) { $kv[1].Trim() } else { "1" })) }
$planJson = & node (Join-Path $repo "scripts\perf\plan.mjs") @planArgs
$planCode = $LASTEXITCODE
$pl = $planJson | ConvertFrom-Json
if ($planCode -ne 0) { throw ("the plan is refused (nothing was started): " + ($pl.problems -join "; ")) }
# the pet.json each launch starts from (T5: a returning user, C1 2026-12-24): the duo harnesses' shared helper, scripts\windows\returning-user.ps1
# (Set-ReturningUser: the tour done, consent asked twice and unanswered, updates off). Loaded now, so a missing helper refuses before any data use.
foreach ($b in $pl.blocks) { if ($b.seedPet -and $b.seedPet -ne "returning") { throw "seedPet '$($b.seedPet)' is unknown (only 'returning'): the plan is refused (nothing was started)" } }
if (@($pl.blocks | Where-Object { $_.seedPet }).Count) { . (Join-Path $here "returning-user.ps1") }
$need = [int][math]::Ceiling($pl.segment.needLeaseMinutes * $(if ($Dry) { [math]::Max($TimeScale, 0.05) } else { 1 }))

# the power (C1 on #9): AC only, unless -AllowBattery says battery is what is measured; before the lease is used and before any write
. (Join-Path $here "lib\power.ps1")
. (Join-Path $here "lib\warmup.ps1") # the warm-up: live as before, a floor in dry runs only
$powerAtStart = Get-PowerNow $DryPower -Dry:$Dry
Assert-PowerForStart $powerAtStart -AllowBattery:$AllowBattery

# 2. the lease, before the process check, the backup or any data use
$null = Assert-LiveLease $LockFile $Lease $need
$builds = @($Exe); if ($BaselineExe) { $builds += $BaselineExe }
# no provider is ever contacted (C1 and C2, 2026-12-23): every launch gets STREAKBOOM_TEST_NO_BRAIN=1, which only a duospike build with C2's guard honours;
# live, every build, the baseline included, must carry the guard and its request line (lib\provider-guard.ps1) or is refused.
. (Join-Path $here "lib\provider-guard.ps1")
if (-not $Dry) {
  foreach ($b in $builds) { if (Test-Path $b) { Assert-ProviderGuard $b } } # before the identity and the process checks: reads the exe only
  if (Get-Process $ProcessFilter -ErrorAction SilentlyContinue) { throw "a streakboom program is running: not run (the lock is kept)" }
  . (Join-Path $here "exe-identity.ps1")
  foreach ($b in $builds) { if (-not (Test-Path $b)) { throw "no build at $b (the lock is kept)" }; Assert-ExeIdentity $b $Data -ApprovedSha256 @($ApprovedSha256 -split ',') }
}
. (Join-Path $here "lib\proc-sample.ps1")

# 3. the backup, checked by hash
# before any write: no start record may be there, not as a file, a folder, a link or a junction (listed by name, so a link to nowhere is seen too)
if ((Test-Path -LiteralPath $Root) -and @(Get-ChildItem -LiteralPath $Root -Force | Where-Object { $_.Name -eq "started.txt" }).Count) { throw "$Root already holds a start record (started.txt): not run, nothing was written (the lock is kept)" }
if (-not (Test-Path $Data)) { New-Item -ItemType Directory -Force $Data | Out-Null }
if (Test-Path (Join-Path $Root "runner.txt")) { throw "$Root already holds a run: a run never writes over an earlier one (the lock is kept)" }
New-Item -ItemType Directory -Force $Root | Out-Null
$bak = Join-Path $Root "backup"
if (Test-Path $bak) { throw "a backup is already there ($bak): an earlier run was not restored; look before running again (the lock is kept)" }
# the start record is this segment's own: made new or not at all, and held open, so nothing else writes to it until the run ends
$ownRecord = New-Object System.IO.FileStream((Join-Path $Root "started.txt"), [System.IO.FileMode]::CreateNew, [System.IO.FileAccess]::Write, [System.IO.FileShare]::Read)
function Manifest([string]$dir) { @(Get-ChildItem $dir -Recurse -File | ForEach-Object { "{0} {1}" -f $_.FullName.Substring($dir.Length).TrimStart('\'), (Get-FileHash $_.FullName -Algorithm SHA256).Hash } | Sort-Object) }
$hash = { param($f) if ($Dry) { "dry" } else { (Get-FileHash $f -Algorithm SHA256).Hash } }
"runner: lease $Lease; segment about $($pl.segment.minutes) min (need $need); build sha256 $(& $hash $Exe)$(if ($BaselineExe) { "; baseline build sha256 $(& $hash $BaselineExe)" } else { '; baseline = the same build with the duo flags off' }); data $Data; plan $($Plan -join ','); script $(git -C $repo rev-parse HEAD 2>$null)$(if ($Dry) { "; DRY, time scale $TimeScale, fault $Fault" })" | Set-Content (Join-Path $Root "runner.txt")
$before = @(Manifest $Data)
Copy-Item $Data $bak -Recurse
if (-not (Test-Path $bak)) { New-Item -ItemType Directory -Force $bak | Out-Null }
if (@(Manifest $bak).Count -ne $before.Count -or (Compare-Object @(Manifest $bak) @($before))) { Remove-Item $bak -Recurse -Force; throw "the backup does not match the data folder: not run (the lock is kept)" }

if (-not ("PerfSys" -as [type])) {
  Add-Type @'
using System; using System.Runtime.InteropServices;
public static class PerfSys {
  [DllImport("kernel32.dll")] static extern bool GetSystemTimes(out long idle, out long kernel, out long user);
  public static double BusyS() { long i, k, u; GetSystemTimes(out i, out k, out u); return (k - i + u) / 1e7; }
}
'@
}
function NowMs { [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() }
function Void([string]$why) { throw "VOID: $why" }
$samplesCsv = Join-Path $Root "samples.csv"; $eventsCsv = Join-Path $Root "events.csv"
"launch,phase,interval,sample,t_ms,pid,start,name,cpu_s,private_b,ws_b,job_cpu_s,in_job,sys_busy_s,power,plan,kind,ppid" | Set-Content -Encoding ascii $samplesCsv
"launch,kind,cmd,t_ms" | Set-Content -Encoding ascii $eventsCsv
$sessionFrom = Get-Date # the System log's power events are read from here to the end, once (Codex on #9)
function Add-Event($launch, $kind, $cmd) { $c = '"' + ($cmd -replace '"', '""') + '"'; "$launch,$kind,$c,$(NowMs)" | Add-Content -Encoding utf8 $eventsCsv }
[ordered]@{ segment = $pl.segment; blocks = @($pl.blocks | ForEach-Object { [ordered]@{ file = $_.file; name = $_.name; launches = $_.launches; env = $_.env } }); exe = $Exe; baselineExe = $BaselineExe
  logicalCores = [Environment]::ProcessorCount; sampleSec = 1; power = $powerAtStart.source; powerPlan = $powerAtStart.plan; allowBattery = [bool]$AllowBattery; os = [Environment]::OSVersion.VersionString; started = (Get-Date).ToUniversalTime().ToString("o")
  lease = $Lease; dry = [bool]$Dry; timeScale = $TimeScale } | ConvertTo-Json -Depth 6 | Set-Content -Encoding utf8 (Join-Path $Root "meta.json")

$cmdFile = Join-Path $Data "duo-cmd.txt"; $logFile = Join-Path $Data "duo-log.txt"
# the program reads the command file and then deletes it: a write in the instant between is refused; try again for up to 2 s (as duo-t3b1.ps1)
function Write-CmdFile([string]$text) {
  $end = (Get-Date).AddMilliseconds(2000)
  while ($true) { try { [System.IO.File]::WriteAllText($cmdFile, $text, [System.Text.Encoding]::ASCII); return } catch [System.UnauthorizedAccessException], [System.IO.IOException] { if ((Get-Date) -gt $end) { throw }; Start-Sleep -Milliseconds 40 } }
}
# whether the command file is still there. Under $ErrorActionPreference Stop, Test-Path throws "Access is denied" (UnauthorizedAccessException)
# when it meets the file while the program is deleting it: on Windows a file being deleted by another process refuses access for a moment. Seen
# 2 of 6 dry suites on 2026-12-24 and reproduced by a loop (4 in 1868 commands, all in the wait for the receipt). Only that refusal and an
# IOException are retried, for up to 2 s, as duo-t3b1.ps1's WriteCmd; one that lasts longer stays an error that names the file.
function Test-CmdFile {
  $end = (Get-Date).AddMilliseconds(2000)
  while ($true) {
    try { return (Test-Path -LiteralPath $cmdFile) }
    catch [System.UnauthorizedAccessException], [System.IO.IOException] { if ((Get-Date) -gt $end) { throw "the command file $cmdFile refused access for more than 2 s: $($_.Exception.Message)" }; Start-Sleep -Milliseconds 20 }
  }
}
function LogAfter([long]$after, [string]$pattern) {
  @(Get-Content $logFile -Encoding utf8 -ErrorAction SilentlyContinue | ForEach-Object { if ($_ -match '^(\d{13}) (.*)$') { $ms = [long]$matches[1]; if ($ms -ge $after -and $matches[2] -match $pattern) { $ms } } }) | Select-Object -First 1
}
# one command: written, taken by the program (it deletes the file: the receipt), and, if the step says so, the program's own line after it
function Send-Step($launch, [string]$cmd, [string]$expect = "", [int]$timeoutMs = 0) {
  $end = (Get-Date).AddSeconds(5); while ((Test-CmdFile) -and (Get-Date) -lt $end) { Start-Sleep -Milliseconds 20 }
  if (Test-CmdFile) { Void "the program did not take the previous command" }
  $w = NowMs; Write-CmdFile $cmd; Add-Event $launch "written" $cmd
  $end = (Get-Date).AddSeconds(3); while ((Test-CmdFile) -and (Get-Date) -lt $end) { Start-Sleep -Milliseconds 10 }
  if (Test-CmdFile) { Add-Event $launch "timeout" $cmd; Void "the program did not take '$cmd' within 3 s" }
  Add-Event $launch "received" $cmd
  if ($expect) {
    $end = (Get-Date).AddMilliseconds($timeoutMs)
    while ((Get-Date) -lt $end) { $ms = LogAfter $w $expect; if ($ms) { Add-Event $launch "expected" "$cmd -> $expect"; return }; Start-Sleep -Milliseconds 100 }
    Add-Event $launch "missing" "$cmd -> $expect"; Void "after '$cmd' the program's line '$expect' did not come within $timeoutMs ms"
  }
}
function Assert-Running($launch, $job) {
  $a = Get-PerfJobAccounting $job
  if ($a.Active -lt 1) { Add-Event $launch "exited" ""; Void "the program of launch $launch is no longer running" }
}
function Sample-Interval($launch, $phase, $label, [double]$sec, $rootPid, $members, $job, [string[]]$during, [double]$gapSec) {
  $n = [math]::Max(2, [int][math]::Round($sec) + 1)
  $t0 = Get-Date
  $queue = [System.Collections.Generic.Queue[string]]::new(); foreach ($c in $during) { if ($c) { $queue.Enqueue($c) } }
  $nextSend = 0.0; $intended = $queue.Count; $issued = 0
  for ($i = 0; $i -lt $n; $i++) {
    $due = $t0.AddSeconds($i * $sec / ($n - 1))
    while ((Get-Date) -lt $due) { Start-Sleep -Milliseconds 20 }
    $t = NowMs
    $stall = Get-StallMs $script:lastSampleMs $t $script:plannedMs
    if ($stall) { Add-Event $launch "stall" "$stall"; Void "the machine slept or stalled for $([int]($stall / 1000)) s between two samples" }
    $script:lastSampleMs = $t; $script:plannedMs = 0
    $acc = Get-PerfJobAccounting $job; $busy = [PerfSys]::BusyS(); $pw = Get-PowerNow $DryPower -Dry:$Dry # the power with every sample (C1 on #9)
    $lines = foreach ($r in (Get-TreeSample -RootPid $rootPid -Members $members -Job $job)) { "$launch,$phase,$label,$i,$t,$($r.pid),$($r.start),$($r.name),$($r.cpu_s),$($r.private_b),$($r.ws_b),$($acc.CpuS),$($r.in_job),$busy,$($pw.source),$($pw.plan),$($r.kind),$($r.ppid)" }
    $lines | Add-Content -Encoding ascii $samplesCsv
    $el = ((Get-Date) - $t0).TotalSeconds
    if ($queue.Count -and $el -ge $nextSend -and $i -lt $n - 1) { Send-Step $launch $queue.Dequeue(); $issued++; $nextSend = $el + $gapSec } # a scripted talk sends inside the interval
  }
  # planned against written (Codex on #9): late samples or slow command handling can end the interval with lines still queued
  if ($intended) { Add-Event $launch "talk" "$phase|$label|$intended|$issued" }
}
# the processes sampled in a launch's tree that are still alive, by pid and creation time. Enough to hold the restore back, not to end one: the tree takes a
# process in by its parent's id too, and the times are compared to 1 ms
function Alive-Members($members) {
  @(foreach ($k in $members) { $pidS, $ticks = $k -split "@"; $p = Get-Process -Id ([int]$pidS) -ErrorAction SilentlyContinue; if ($p) { try { if ([math]::Abs($p.StartTime.ToUniversalTime().Ticks - [long]$ticks) -lt 10000) { $p } } catch { } } }) # CIM's creation time has microseconds, the process's 100 ns: within 1 ms is the same process
}

# Ends the programs this run started, through the handles held since their start, and returns what still runs, as texts: a sampled process or, with a filter,
# any process of that name. Those are left alone.
function Stop-OwnAndList($own, $members, [string]$filter) {
  $left = @(foreach ($p in $own) { $why = Stop-OwnProcess $p; if ($why) { $why } })
  Start-Sleep 1
  $seen = @{}
  foreach ($p in (Alive-Members $members)) { if (-not $seen[$p.Id]) { $seen[$p.Id] = $true; $left += "process $($p.Id) ($($p.ProcessName)) was sampled in this run's tree and is running, not ended" } }
  if ($filter) { foreach ($p in (Get-Process $filter -ErrorAction SilentlyContinue)) { if (-not $seen[$p.Id]) { $seen[$p.Id] = $true; $left += "process $($p.Id) ($($p.ProcessName)) is running, not started by this run" } } }
  $left
}

$own = New-Object System.Collections.ArrayList # the program of each launch, held by its handle
$code = 0; $voidWhy = ""; $allMembers = New-Object 'System.Collections.Generic.List[string]'
$savedEnv = @{}; Get-ChildItem env: | Where-Object { $_.Name -like "STREAKBOOM_*" } | ForEach-Object { $savedEnv[$_.Name] = $_.Value }
try {
  $bi = 0
  foreach ($b in $pl.blocks) {
    $bi++
    $isBase = ((Get-Content -Raw $b.file | ConvertFrom-Json).build -eq "baseline")
    $exeOf = if ($isBase -and $BaselineExe) { $BaselineExe } else { $Exe }
    for ($l = 1; $l -le $b.launches; $l++) {
      $launch = "b$bi.$l"
      Get-ChildItem env: | Where-Object { $_.Name -like "STREAKBOOM_*" } | ForEach-Object { Remove-Item "env:$($_.Name)" }
      foreach ($p in $b.env.PSObject.Properties) { Set-Item -Path "env:$($p.Name)" -Value $p.Value }
      $env:STREAKBOOM_TEST_NO_BRAIN = "1" # in every launch, both arms, also with the fake flag (which blocks only with the experiment on; Codex on #9)
      Add-Event $launch "env" ((@(Get-ChildItem env: | Where-Object { $_.Name -like "STREAKBOOM_*" } | Sort-Object Name | ForEach-Object { "$($_.Name)=$($_.Value)" })) -join " ")
      $null = Assert-LiveLease $LockFile $Lease 3
      # every launch starts from the same data: the folder as backed up, then the scenario's seed as pet.json (only into the checked test folder,
      # after the backup; the folder is restored by hash at the end as before). Never while a program of an earlier launch is still running.
      if ((Alive-Members $allMembers).Count) { Void "a program of an earlier launch is still running: launch $launch was not started" }
      Get-ChildItem $Data -Force | Remove-Item -Recurse -Force
      if (@(Get-ChildItem $bak -Force).Count -gt 0) { Copy-Item (Join-Path $bak "*") $Data -Recurse -Force }
      if ($b.seedPet) {
        $pj = Join-Path $Data "pet.json"; Set-ReturningUser $Data
        $pb = [System.IO.File]::ReadAllBytes($pj)
        if ($pb.Length -lt 2 -or $pb[0] -ne 0x7B) { Void "the returning-user pet.json was not written as plain JSON (no byte-order mark): launch $launch was not started" }
        Add-Event $launch "seeded" "pet.json <- returning-user.ps1 sha256=$((Get-FileHash -LiteralPath $pj -Algorithm SHA256).Hash)"
      } else { Add-Event $launch "seeded" "none: the data as backed up" }
      $job = New-PerfJob; $members = New-Object 'System.Collections.Generic.HashSet[string]'
      $launchMs = NowMs
      $script:lastSampleMs = 0; $script:plannedMs = 0 # the stall guard starts again with each launch (C1 on #9)
      try {
        if ($Dry) {
          $fa = if ($Fault -ne "none") { " -Fault $Fault" } else { "" }
          # ADR-0203: a stand-in that takes -BoxSec (C2's, 2f88ab5 on) destroys the closed box after 45 s scaled like every other wait, so it falls in the 5a to 5b gap
          if ($fakeTakesBoxSec) { $fa += " -BoxSec " + (45 * $TimeScale).ToString([System.Globalization.CultureInfo]::InvariantCulture) }
          $rootPid = Start-InPerfJob -Job $job -Exe $(if ($DryHost) { $DryHost } else { (Get-Command powershell.exe).Source }) -Arguments "-NoProfile -STA -ExecutionPolicy Bypass -File `"$FakeProgram`" -Data `"$Data`"$fa"
        } else { $rootPid = Start-InPerfJob -Job $job -Exe $exeOf }
        # the handle first, then the question whether this id is in the launch's job: the id cannot pass to another process while the handle is open, so a yes
        # is about the process held. A program that is already over needs no ending
        $lp = Get-Process -Id $rootPid -ErrorAction SilentlyContinue
        try { if ($lp) { $null = $lp.Handle } } catch { $lp = $null }
        if ($lp -and [PerfJob]::InJob($rootPid, $job) -eq 1) {
          [void]$own.Add($lp)
          $row = [System.Text.Encoding]::UTF8.GetBytes(([ordered]@{ id = $lp.Id; started = $lp.StartTime.ToUniversalTime().Ticks; what = "launch $launch"; path = "$($lp.Path)" } | ConvertTo-Json -Compress) + "`r`n")
          $ownRecord.Write($row, 0, $row.Length); $ownRecord.Flush()
        }
        $pwL = Get-PowerNow $DryPower -Dry:$Dry; Add-Event $launch "power" "$($pwL.source)|$($pwL.plan)" # the power at each launch (Codex on #9)
        Add-Event $launch "launched" "pid=$rootPid block=$($b.name) build=$(& $hash $exeOf)"
        $wu = Get-WarmupPlan $b.warmupSec $TimeScale -Dry:$Dry
        Start-Sleep -Milliseconds $wu.sleepMs
        # the build must log its cards (C1 2026-12-24: an interval with a card open is invalid), so its own start line is required in the warm-up. A live run
        # checks once at the warm-up's end, as before; a dry run keeps looking up to the floor (the stand-in's cold start, C1 on #9), and a line that never
        # comes is still a VOID there
        $seen = if ($b.startLine) { LogAfter $launchMs $b.startLine } else { $null }
        while ($b.startLine -and -not $seen -and $Dry -and (NowMs) -lt $launchMs + $wu.lookMs) { Start-Sleep -Milliseconds 100; $seen = LogAfter $launchMs $b.startLine }
        if ($b.startLine) { if ($seen) { Add-Event $launch "startline" $b.startLine; Add-Event $launch "startline_at" "$($seen - $launchMs)" } else { Add-Event $launch "missing" "start -> $($b.startLine)"; Void "the program did not write '$($b.startLine)' during the warm-up: this build does not log its cards, so an open card could not be seen" } }
        foreach ($s in $b.steps) {
          Assert-Running $launch $job
          if ($s.kind -eq "cmd") { Send-Step $launch $s.cmd $s.expect ([int]$s.timeoutMs) }
          elseif ($s.kind -eq "wait") { $script:plannedMs += [long]($s.sec * 1000 * $TimeScale); Start-Sleep -Milliseconds ([int]($s.sec * 1000 * $TimeScale)) }
          else {
            try { $null = Assert-LiveLease $LockFile $Lease 3 } catch { Void ("the lease is ending, the segment stops early: " + $_.Exception.Message) }
            Sample-Interval $launch "b$bi/$($s.phase)" $s.label ([double]$s.sec * $TimeScale) $rootPid $members $job @($s.during) ([double]$b.commandGapSec * $TimeScale)
          }
        }
      } finally {
        foreach ($k in $members) { $allMembers.Add($k) }
        Close-PerfJob $job # kill-on-close: every process of this launch that is still in the job ends
        Add-Event $launch "stopped" ""
        $end = (Get-Date).AddSeconds(10); while ((Alive-Members $members).Count -and (Get-Date) -lt $end) { Start-Sleep -Milliseconds 200 }
        if (Test-Path $logFile) { Get-Content $logFile -Encoding utf8 | Where-Object { $_ -match '^(\d{13}) ' -and [long]$matches[1] -ge $launchMs } | Add-Content -Encoding utf8 (Join-Path $Root "duo-log.txt") }
      }
    }
  }
} catch {
  if ($_.Exception.Message -like "VOID:*") { $code = 2; $voidWhy = $_.Exception.Message } else { $code = 3; $voidWhy = "ERROR: " + $_.Exception.Message + " (perf-run.ps1 line $($_.InvocationInfo.ScriptLineNumber): $($_.InvocationInfo.Line.Trim()))" }
  Add-Event 0 "void" $voidWhy
} finally {
  Get-ChildItem env: | Where-Object { $_.Name -like "STREAKBOOM_*" } | ForEach-Object { Remove-Item "env:$($_.Name)" }
  foreach ($k in $savedEnv.Keys) { Set-Item "env:$k" $savedEnv[$k] }
  # only once no program of this run is left is the data folder cleared and restored (fail closed, as run-t3b1.ps1); the jobs are closed by now, and only the programs held are ended
  $stopped = $false; $left = @()
  $ownRecord.Dispose()
  for ($try = 0; $try -lt 5; $try++) {
    $left = @(Stop-OwnAndList $own $allMembers $(if ($lookForOthers) { $ProcessFilter } else { "" }))
    $stopped = $left.Count -eq 0
    if ($stopped) { break }
  }
  $restoreNote = "not restored: a program is still running, the data folder was not touched, the backup is kept in $bak; left alone: $($left -join ', ')"; $same = $false; $released = $false
  if ($stopped) {
    Get-ChildItem $Data -Force | Remove-Item -Recurse -Force
    if (@(Get-ChildItem $bak -Force).Count -gt 0) { Copy-Item (Join-Path $bak "*") $Data -Recurse -Force }
    $after = @(Manifest $Data)
    $same = $after.Count -eq $before.Count -and -not (Compare-Object @($after) @($before))
    if ($same) { Remove-Item $bak -Recurse -Force; $released = Remove-LiveLease $LockFile $Lease }
    $restoreNote = "restored: {0} files, {1}" -f $after.Count, $(if ($same) { "every hash matches" } else { "RESTORE MISMATCH" })
  }
  Add-Content (Join-Path $Root "runner.txt") ("segment finished (exit {0}: 0 measured, 2 VOID, 3 error){1}; programs stopped: {2}; {3}; lock: {4}" -f $code, $(if ($voidWhy) { " - $voidWhy" } else { "" }), $stopped, $restoreNote, $(if ($released) { "released" } else { "KEPT (report it to the coordinator)" }))
}
if (-not $stopped) { throw "a program is still running ($($left -join ', ')): the data was not touched, the backup is kept in $bak and the lock is kept" }
if (-not $same) { throw "the data could not be put back exactly; the backup is kept in $bak and the lock is kept" }
if (-not $released) { throw "the lock was not released (the lease changed or the file is not accessible); report it to the coordinator" }
$use = Get-ProviderUse @(Get-Content (Join-Path $Root "duo-log.txt") -Encoding utf8 -ErrorAction SilentlyContinue)
Add-Content (Join-Path $Root "runner.txt") ("provider: {0} attempts admitted past the guard, {1} refused by the test build's guard" -f $use.admitted, $use.refused)
if ($use.admitted -gt 0) { Write-Warning "a provider request was let through the guard during the run ($($use.admitted) in duo-log.txt): the run fails; report it to the coordinator"; $code = 3 }
Add-Content (Join-Path $Root "runner.txt") (Write-PowerLog $Root $sessionFrom (Get-Date) -Dry:$Dry -DryPowerEvents $DryPowerEvents)
& node (Join-Path $repo "scripts\perf\summarise.mjs") $Root
$sp = Join-Path $Root "session-power.csv"
if (Test-Path $sp) { $v = @(Import-Csv $sp)[0]; Add-Content (Join-Path $Root "runner.txt") ("power of the session: {0}{1}" -f $v.verdict, $(if ($v.reasons) { " - " + $v.reasons } else { "" })) }
if ($LASTEXITCODE -ne 0) { Write-Warning "the summary failed: the raw files are in $Root (run node scripts\perf\summarise.mjs on them)"; if ($code -eq 0) { $code = 3 } }
"done" | Set-Content (Join-Path $Root "done.txt")
exit $code
