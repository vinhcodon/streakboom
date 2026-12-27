# The dry suite of perf-run.ps1 (T5): offline, no Streakboom program, no live lock, no app data. Each check runs the real perf-run.ps1 with -Dry on
# t3b1-fakeprogram.ps1 (a PowerShell stand-in that reads the same command file and writes the same log lines) in a scratch folder with a scratch lock.
# live-lock: not-live it drives perf-run.ps1 -Dry only: scratch data, scratch lock, the fake program; the live refusals it checks stop before anything starts
# Run: powershell -NoProfile -ExecutionPolicy Bypass -File scripts\windows\perf-run-dry.ps1 [-TimeScale 0.1] [-Full] [-KeepScratch]   (-Full: segment 1 at the given scale; -KeepScratch: the scratch folder stays after a pass too, for its destroy.csv and logs)
param([double]$TimeScale = 0.1, [switch]$Full, [switch]$KeepScratch, [string]$Scratch = (Join-Path $env:TEMP ("perf-dry-" + (Get-Date -Format "yyyyMMdd-HHmmss"))))
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$repo = Split-Path -Parent (Split-Path -Parent $here)
. (Join-Path $here "live-lock.ps1")
$run = Join-Path $here "perf-run.ps1"
$sc = Join-Path $repo "scripts\perf\scenarios"
$fails = 0
function Check([bool]$ok, [string]$what) { if ($ok) { "ok   $what" } else { "FAIL $what"; $script:fails++ } }
New-Item -ItemType Directory -Force $Scratch | Out-Null
function Fresh([string]$name) {
  $d = Join-Path $Scratch $name; New-Item -ItemType Directory -Force (Join-Path $d "data") | Out-Null
  Set-Content (Join-Path $d "data\pet.json") '{"name":"dry"}' -Encoding utf8 # a file that must come back byte for byte
  New-Item -ItemType Directory -Force (Join-Path $d "data\sub") | Out-Null; Set-Content (Join-Path $d "data\sub\memory.json") '{"m":1}' -Encoding utf8
  $lock = Join-Path $d "live.lock"
  @{ dir = $d; data = (Join-Path $d "data"); lock = $lock; root = (Join-Path $d "run") }
}
function Hashes([string]$dir) { @(Get-ChildItem $dir -Recurse -File | ForEach-Object { "{0} {1}" -f $_.FullName.Substring($dir.Length), (Get-FileHash $_.FullName).Hash } | Sort-Object) -join "|" }
function Invoke-Run($f, [string]$lease, [string[]]$plan, [string[]]$extra = @()) {
  $ErrorActionPreference = "Continue" # the run's own exit code is the result; its error stream is kept as text
  $out = & powershell -NoProfile -ExecutionPolicy Bypass -File $run -Lease $lease -Exe "C:\dry\streakboom.exe" -Root $f.root -Plan ($plan -join ",") -Data $f.data -LockFile $f.lock -Dry -TimeScale $TimeScale @extra 2>&1
  @{ code = $LASTEXITCODE; out = (($out | Out-String) -replace "\r?\n", "") } # the console wraps long errors: lines are joined before matching
}
function Invoke-Raw([scriptblock]$sb) { $ErrorActionPreference = "Continue"; ((& $sb) | Out-String) -replace "\r?\n", "" }
$small = @("$sc\baseline-solo.json=1", "$sc\t5-duo.json=1")

# 1. a full pass: every phase sampled, every Paws move seen in the fake program's log, the data restored by hash, the lock released, the summaries written
$f = Fresh "pass"; $h0 = Hashes $f.data; $lease = New-LiveLease $f.lock "dry" "#9" "perf dry" 60
$plan = if ($Full) { @("$sc\baseline-solo.json=3", "$sc\t5-duo.json=3", "$sc\baseline-solo.json=3") } else { $small }
$pe = Join-Path $f.dir "power-events.csv"; Set-Content $pe "t_ms,provider,id,detail" -Encoding ascii # the System log of the session, as read: no event
$t0 = Get-Date; $r = Invoke-Run $f $lease $plan @("-DryPowerEvents", $pe); $took = ((Get-Date) - $t0).TotalSeconds
Check ($r.code -eq 0) "pass: exit 0 ($($r.code)) in $([int]$took) s at time scale $TimeScale"
Check ((Hashes $f.data) -eq $h0) "pass: the data folder is back, every hash the same (the fake program's log and command files are gone)"
Check (-not (Test-Path $f.lock)) "pass: the lease is released after the restore"
Check (Test-Path (Join-Path $f.root "done.txt")) "pass: done.txt"
$ph = if (Test-Path (Join-Path $f.root "phases.csv")) { Import-Csv (Join-Path $f.root "phases.csv") } else { @() }
$ev = if (Test-Path (Join-Path $f.root "events.csv")) { @(Get-Content (Join-Path $f.root "events.csv")) } else { @() }
Check (@($ev | Where-Object { $_ -match '^b1\.1,env,.*STREAKBOOM_TEST_NO_BRAIN=1' }).Count -eq 1) "pass: the baseline launch runs with STREAKBOOM_TEST_NO_BRAIN=1 (C2: no provider is contacted)"
Check (@($ev | Where-Object { $_ -match '^b1\.1,env,.*STREAKBOOM_DUO=0' }).Count -eq 1) "pass: the baseline launch runs with STREAKBOOM_DUO=0, the duo switched off (ADR-0205)"
Check (@($ev | Where-Object { $_ -match '^b2\.1,env,.*STREAKBOOM_DUO_FAKE=1' -and $_ -match 'STREAKBOOM_TEST_NO_BRAIN=1' }).Count -eq 1) "pass: the T5 launch has STREAKBOOM_TEST_NO_BRAIN=1 too, set explicitly beside the fake flag (Codex on #9)"
$want = @("b1/0_baseline_idle", "b2/1_solo_idle", "b2/2_visit_idle", "b2/3_visit_talk", "b2/4_box_open_paws_gone", "b2/5a_closed_kept", "b2/5b_after_destroy", "b2/6a_repeat_visit", "b2/6b_repeat_paws_gone", "b2/6c_repeat_after_close", "b2/7_teardown")
foreach ($w in $want) { Check ([bool]($ph | Where-Object { $_.phase -eq $w -and [int]$_.valid -ge 1 })) "pass: phase $w has valid intervals" }
$ev = if (Test-Path (Join-Path $f.root "events.csv")) { Import-Csv (Join-Path $f.root "events.csv") } else { @() }
Check (@($ev | Where-Object { $_.kind -eq "expected" }).Count -eq 18) "pass: 18 moves confirmed by the program's own line (6 invitations, 6 Paws home, 6 closes): $(@($ev | Where-Object { $_.kind -eq 'expected' }).Count)"
Check (@($ev | Where-Object { $_.kind -eq "received" -and $_.cmd -like "type:*" }).Count -ge 10) "pass: the scripted talk lines were taken by the program"
Check (@($ev | Where-Object { $_.kind -in @("timeout", "missing", "void") }).Count -eq 0) "pass: no timeout, no missing line, no VOID"
$tr = if (Test-Path (Join-Path $f.root "trend.csv")) { Import-Csv (Join-Path $f.root "trend.csv") } else { @() }
Check ([bool]($tr | Where-Object { $_.phase -eq "b2/6c_repeat_after_close" -and [int]$_.intervals -eq 5 })) "pass: trend.csv has the five repeated visits"
# where the memory sits (C1 on #9): every sample has a kind and a parent pid; the stand-in's root is main and its own children are other (no WebView2
# process, so no command line is read in a dry run); the kinds add up to the tree's total in every interval; destroy.csv names what ended in the gap
$ks = @(Import-Csv (Join-Path $f.root "samples.csv"))
$kOk = @("main", "browser", "renderer", "gpu", "utility", "crashpad", "other", "unknown")
Check ($ks.Count -gt 0 -and @($ks | Where-Object { $_.kind -notin $kOk -or $_.ppid -notmatch '^\d+$' }).Count -eq 0 -and @($ks | Where-Object { $_.kind -eq "main" }).Count -gt 0) "pass: every sample has a kind and a parent pid ($((($ks | Group-Object kind | ForEach-Object { $_.Name + ':' + $_.Count }) -join ', ')))"
$ki = @(Import-Csv (Join-Path $f.root "intervals.csv") | Where-Object { $_.valid -eq "true" })
$kBad = @($ki | Where-Object { $iv = $_; [math]::Abs((($kOk | ForEach-Object { [double]$iv."private_mb_$_" }) | Measure-Object -Sum).Sum - [double]$iv.private_mb_mean) -gt 0.5 })
Check ($ki.Count -gt 0 -and $kBad.Count -eq 0) "pass: in every valid interval the kinds add up to the tree's private MB ($($kBad.Count) off)"
# ADR-0203: destroy.csv says per launch whether the stand-in's destroy line fell in the 5a to 5b gap, and 5b is called after-destroy exactly when it did
# (whichever stand-in runs: with no destroy, or one at another delay, the rows must still agree)
$dc = @(if (Test-Path (Join-Path $f.root "destroy.csv")) { Import-Csv (Join-Path $f.root "destroy.csv") }) # @() outside the if: an if hands back one row as an object, with no Count in PowerShell 5.1
if ($dc.Count -eq 0) { $dc = @([pscustomobject]@{ in_gap = ""; box_renderer = ""; note = "no destroy.csv"; destroyed_ms = ""; gap_from_ms = ""; gap_to_ms = ""; built_ms = "" }) ; $dcMissing = $true } else { $dcMissing = $false } # a VOID run writes none: the checks fail, the suite goes on
$d5b = @($ph | Where-Object { $_.phase -eq "b2/5b_after_destroy" })
# Codex on #9 (814bc2b): a destroy in the gap with a flag (early, late, a wrong window step) makes 5b "unverified", out of the comparison
$want5b = if ($dc.Count -eq 1 -and $dc[0].in_gap -eq "1") { if ($dc[0].note) { "unverified" } else { "yes" } } else { "no" }
Check (-not $dcMissing -and $dc.Count -eq 1 -and $dc[0].PSObject.Properties.Name -contains "box_renderer" -and $dc[0].box_renderer -ne "") "pass: destroy.csv says what ended in the gap and whether a renderer is a candidate for the box's ($($dc[0].box_renderer))"
Check (-not $dcMissing -and $dc.Count -eq 1 -and $d5b.Count -eq 1 -and $d5b[0].after_destroy -eq $want5b) "pass: destroy.csv has the T5 launch and 5b's after_destroy agrees with it (in_gap $($dc[0].in_gap), 5b $($d5b[0].after_destroy); $($dc[0].note))"
# the positive case: at scale 1 a stand-in that destroys the box must do it in the gap and the next visit rebuild it; at other scales the gap is
# not scaled exactly (the runner's own overheads are not), so where the destroy fell is only reported (C1 on #9)
if ($TimeScale -eq 1) {
  Check (-not $dcMissing -and $dc.Count -eq 1 -and $dc[0].in_gap -eq "1" -and $dc[0].built_ms -ne "") "pass: at time scale 1 the destroy fell in the 5a to 5b gap and the next visit rebuilt the box (destroyed $($dc[0].destroyed_ms), built $($dc[0].built_ms))"
} elseif (-not $dcMissing -and $dc.Count -eq 1) {
  "info at time scale ${TimeScale}: in_gap $($dc[0].in_gap), destroyed $($dc[0].destroyed_ms), gap $($dc[0].gap_from_ms)-$($dc[0].gap_to_ms), box renderer: $($dc[0].box_renderer); $($dc[0].note)"
}
$talk = $ph | Where-Object { $_.phase -eq "b2/3_visit_talk" }
Check ($talk -and [int]$talk.talk_intended -eq 12 -and [int]$talk.talk_issued -ge 1 -and [int]$talk.talk_issued -le 12) "pass: phases.csv says the talk phase planned 12 lines and how many were written ($($talk.talk_intended), $($talk.talk_issued); at a shortened time scale lines can stay queued, which is what the count is for)"
Check (@($ph | Where-Object { [int]$_.valid -gt 0 -and [int]$_.job_complete -ne [int]$_.valid }).Count -eq 0) "pass: phases.csv carries the job coverage; every valid interval of the stand-in is complete"
$smp = Import-Csv (Join-Path $f.root "samples.csv")
Check (@($smp | Where-Object { $_.in_job -eq "0" }).Count -eq 0) "pass: every sampled process of the fake program is in the job"
Check (@($smp | Select-Object -ExpandProperty job_cpu_s -Unique).Count -gt 2) "pass: the job's CPU counter moves"
Check ([bool](Select-String -Path (Join-Path $f.root "runner.txt") -Pattern "every hash matches; lock: released" -SimpleMatch)) "pass: runner.txt records the restore and the release"
# a returning user in every launch (C1, 2026-12-24): the folder as backed up plus the seed as pet.json, before the program starts; its card log is on
$nl = @($ev | Where-Object { $_.kind -eq "launched" }).Count
Check ($nl -ge 2 -and @($ev | Where-Object { $_.kind -eq "seeded" -and $_.cmd -like "pet.json <- returning-user.ps1 sha256=*" }).Count -eq $nl) "pass: each of the $nl launches was seeded by returning-user.ps1"
$order = @($ev | Where-Object { $_.kind -in @("seeded", "launched") } | ForEach-Object { "$($_.launch):$($_.kind)" }) -join " "
Check ($order -eq ((@($ev | Where-Object { $_.kind -eq "launched" }) | ForEach-Object { "$($_.launch):seeded $($_.launch):launched" }) -join " ")) "pass: each launch is seeded before it starts"
Check (@($ev | Where-Object { $_.kind -eq "startline" -and $_.cmd -eq '^panel log on$' }).Count -eq $nl) "pass: every launch logged that it logs its cards, within the warm-up"
$iv = if (Test-Path (Join-Path $f.root "intervals.csv")) { Import-Csv (Join-Path $f.root "intervals.csv") } else { @() }
Check ($iv.Count -gt 0 -and ($iv[0].PSObject.Properties.Name -contains "card") -and @($iv | Where-Object { $_.card }).Count -eq 0) "pass: intervals.csv has the card column and no interval had a card open"

# 2. VOID: a tray press outside a visit (the program hides Peak and writes no 'visit ended' line): the run stops, the data is restored, the lock released
$f = Fresh "void"; $h0 = Hashes $f.data; $lease = New-LiveLease $f.lock "dry" "#9" "perf dry" 60
$bad = Join-Path $f.dir "bad.json"
'{"name":"bad","build":"t5","env":{"STREAKBOOM_DUO":"1"},"warmupSec":60,"commandGapSec":5,"phases":[{"name":"x","commands":[{"cmd":"press:tray","expect":"^visit ended with the chat","timeoutMs":3000}],"intervals":1,"intervalSec":10}]}' | Set-Content $bad -Encoding ascii
$r = Invoke-Run $f $lease @("$bad=1")
Check ($r.code -eq 2) "void: exit 2 when the expected line does not come ($($r.code))"
Check ((Hashes $f.data) -eq $h0 -and -not (Test-Path $f.lock)) "void: the data is restored and the lock released"
Check ([bool](Select-String -Path (Join-Path $f.root "runner.txt") -Pattern "VOID: after 'press:tray'" -SimpleMatch)) "void: runner.txt says why"

# 2b. VOID: the same scenario without STREAKBOOM_DUO: the program never reads its command file (as the real one), the run says so and stops
$f = Fresh "noenv"; $h0 = Hashes $f.data; $lease = New-LiveLease $f.lock "dry" "#9" "perf dry" 60
$bad2 = Join-Path $f.dir "noenv.json"; (Get-Content $bad -Raw) -replace '"env":\{[^}]*\}', '"env":{}' | Set-Content $bad2 -Encoding ascii
$r = Invoke-Run $f $lease @("$bad2=1")
Check ($r.code -eq 2 -and (Hashes $f.data) -eq $h0 -and -not (Test-Path $f.lock) -and [bool](Select-String -Path (Join-Path $f.root "runner.txt") -Pattern "did not take 'press:tray'" -SimpleMatch)) "void: a program that does not read its command file (no STREAKBOOM_DUO) stops the run, restored and released"

# 2b2. a program the run did not start, of the same binary as the one it launches (-DryHost): it is left running and named, the data is not touched, the backup
# and the lock stay. While it runs, two start records that were there before are refused: one with a row that names it exactly, and one that is a junction
$f = Fresh "foreign"; $lease = New-LiveLease $f.lock "dry" "#9" "perf dry" 60
$fexe = Join-Path $f.dir "perffake-foreign.exe"; Copy-Item (Join-Path $PSHOME "powershell.exe") $fexe
$fp = Start-Process $fexe -ArgumentList @("-NoProfile", "-Command", "Start-Sleep 600") -WindowStyle Hidden -PassThru; $null = $fp.Handle
$runForeign = { param($g, $l) Invoke-Raw {& powershell -NoProfile -ExecutionPolicy Bypass -File $run -Lease $l -Exe $fexe -DryHost $fexe -Root $g.root -Plan "$bad=1" -Data $g.data -LockFile $g.lock -Dry -TimeScale $TimeScale -ProcessFilter "perffake-foreign*" 2>&1 } }
try {
  $r = & $runForeign $f $lease
  $fr = if (Test-Path (Join-Path $f.root "runner.txt")) { Get-Content (Join-Path $f.root "runner.txt") -Raw } else { "" }
  $rec = @(if (Test-Path (Join-Path $f.root "started.txt")) { Get-Content (Join-Path $f.root "started.txt") | ForEach-Object { $_ | ConvertFrom-Json } })
  Check ($rec.Count -eq 1 -and $rec[0].path -eq $fexe -and $fp.Path -eq $fexe -and $rec[0].id -ne $fp.Id) "foreign: the run's own program and the foreign one are two processes of the same binary"
  Check ($rec.Count -eq 1 -and -not (Get-Process -Id $rec[0].id -ErrorAction SilentlyContinue | Where-Object { $_.StartTime.ToUniversalTime().Ticks -eq $rec[0].started })) "foreign: the run's own program is over"
  Check (-not $fp.HasExited) "foreign: the one that the run did not start is left running"
  Check ($r -match "a program is still running" -and $fr -match "left alone: process $($fp.Id) " -and (Test-Path (Join-Path $f.root "backup")) -and (Test-Path $f.lock)) "foreign: the run names it, and keeps the backup and the lock"

  $g = Fresh "oldrecord"; $h0 = Hashes $g.data; $l2 = New-LiveLease $g.lock "dry" "#9" "perf dry" 60
  New-Item -ItemType Directory $g.root | Out-Null
  $row = @{ id = $fp.Id; started = $fp.StartTime.ToUniversalTime().Ticks; what = "planted" } | ConvertTo-Json -Compress
  Set-Content (Join-Path $g.root "started.txt") $row -Encoding ascii
  $r = & $runForeign $g $l2
  Check ($r -match "already holds a start record" -and @(Get-ChildItem $g.root -Force).Count -eq 1 -and (Get-Content (Join-Path $g.root "started.txt")) -eq $row -and (Hashes $g.data) -eq $h0 -and (Test-Path $g.lock)) "refused: a start record that is already there; nothing written, the lock kept"
  Check (-not $fp.HasExited) "refused: the process its row names, by exact id and start time, is left running"

  $g = Fresh "linkrecord"; $h0 = Hashes $g.data; $l2 = New-LiveLease $g.lock "dry" "#9" "perf dry" 60
  New-Item -ItemType Directory $g.root | Out-Null; $to = Join-Path $g.dir "elsewhere"; New-Item -ItemType Directory $to | Out-Null
  $jl = Join-Path $g.root "started.txt"; cmd /c mklink /J "$jl" "$to" | Out-Null
  $made = Test-Path $jl; $r = & $runForeign $g $l2
  Check ($made -and $r -match "already holds a start record" -and @(Get-ChildItem $g.root -Force).Count -eq 1 -and @(Get-ChildItem $to -Force).Count -eq 0 -and (Hashes $g.data) -eq $h0 -and (Test-Path $g.lock)) "refused: a start record that is a junction; nothing written, not through it either"
  if ($made) { cmd /c rmdir "$jl" | Out-Null }
} finally { if (-not $fp.HasExited) { $fp.Kill(); [void]$fp.WaitForExit(5000) } } # ours: started just above, held by its handle

# 2b3. sampled in the tree is not a right to end: the run's own two functions, as written there, on two hidden sleepers of this suite. One is held as a launch's
# program, the other is only a member of the sampled tree, with its exact id and start time
. (Join-Path $here "own-process.ps1")
$tk = $null; $er = $null; $ast = [System.Management.Automation.Language.Parser]::ParseFile($run, [ref]$tk, [ref]$er)
. ([scriptblock]::Create((@($ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -in @("Alive-Members", "Stop-OwnAndList") }, $true)) | ForEach-Object { $_.Extent.Text }) -join "`n"))
$sleeper = { $p = Start-Process powershell -ArgumentList @("-NoProfile", "-Command", "Start-Sleep 120") -WindowStyle Hidden -PassThru; $null = $p.Handle; $p }
$mine = & $sleeper; $member = & $sleeper
try {
  $keys = @($mine, $member | ForEach-Object { "$($_.Id)@$($_.StartTime.ToUniversalTime().Ticks)" })
  $list = @(Stop-OwnAndList @($mine) $keys "")
  Check ($mine.HasExited -and -not $member.HasExited) "ending: the program held is ended, a process that was only sampled in the tree is left running"
  Check ($list.Count -eq 1 -and $list[0] -match "^process $($member.Id) .*sampled in this run's tree") "ending: the one left is named, so the restore waits; got: $($list -join '; ')"
} finally { foreach ($p in @($mine, $member)) { if (-not $p.HasExited) { $p.Kill(); [void]$p.WaitForExit(5000) } } }

# 2c. VOID: a build that does not log its cards (the start line never comes): the run stops before the first interval, the data is restored
$f = Fresh "nocardlog"; $h0 = Hashes $f.data; $lease = New-LiveLease $f.lock "dry" "#9" "perf dry" 60
$bad3 = Join-Path $f.dir "nocardlog.json"; (Get-Content "$sc\baseline-solo.json" -Raw) -replace '"\^panel log on\$"', '"^this line never comes$"' | Set-Content $bad3 -Encoding ascii
$r = Invoke-Run $f $lease @("$bad3=1")
$sp3 = Join-Path $f.root "samples.csv"; $noSamples = (-not (Test-Path $sp3)) -or (@(Import-Csv $sp3).Count -eq 0)
Check ($r.code -eq 2 -and $noSamples -and (Hashes $f.data) -eq $h0 -and -not (Test-Path $f.lock) -and [bool](Select-String -Path (Join-Path $f.root "runner.txt") -Pattern "does not log its cards" -SimpleMatch)) "void: no start line, no interval measured, the data restored, the lock released ($($r.code))"
# the dry floor (lib\warmup.ps1, C1 on #9) waits for the line but does not hide its absence: the VOID comes at the floor, not before
$nev = @(if (Test-Path (Join-Path $f.root "events.csv")) { Import-Csv (Join-Path $f.root "events.csv") })
$nl3 = @($nev | Where-Object { $_.kind -eq "launched" })[0]; $nm3 = @($nev | Where-Object { $_.kind -eq "missing" })[0]
$waited = if ($nl3 -and $nm3) { [long]$nm3.t_ms - [long]$nl3.t_ms } else { -1 }
Check ($waited -ge 9500) "void: the dry run looked for the start line up to the 10 s floor before the VOID ($waited ms after the launch)"

# 3. refusals before anything is touched: another lease, an expired lease, a plan over 85 minutes, a dry run on an app's data folder, a live run on scratch data
$f = Fresh "wronglease"; $null = New-LiveLease $f.lock "dry" "#9" "someone else" 60
$r = Invoke-Run $f ([guid]::NewGuid().ToString()) $small
Check ($r.code -ne 0 -and $r.out -match "held by another lease" -and -not (Test-Path $f.root) -and (Test-Path $f.lock)) "refused: another lease (nothing created, the lock untouched)"
$f = Fresh "expired"; $id = [guid]::NewGuid().ToString(); $n = [DateTimeOffset]::UtcNow
(@{ lease = $id; owner = "dry"; ticket = "#9"; purpose = "x"; started = $n.AddMinutes(-80).ToString("o"); expires = $n.AddMinutes(-1).ToString("o") } | ConvertTo-Json) | Set-Content $f.lock -Encoding utf8
$r = Invoke-Run $f $id $small
Check ($r.code -ne 0 -and $r.out -match "expired" -and -not (Test-Path $f.root)) "refused: an expired lease"
$f = Fresh "short"; $id = [guid]::NewGuid().ToString(); $n = [DateTimeOffset]::UtcNow
(@{ lease = $id; owner = "dry"; ticket = "#9"; purpose = "x"; started = $n.ToString("o"); expires = $n.AddMinutes(2).ToString("o") } | ConvertTo-Json) | Set-Content $f.lock -Encoding utf8
$r = Invoke-Raw {& powershell -NoProfile -ExecutionPolicy Bypass -File $run -Lease $id -Exe "C:\dry\streakboom.exe" -Root $f.root -Plan ($small -join ",") -Data $f.data -LockFile $f.lock -Dry -TimeScale 1 2>&1 }
Check ($r -match "min left and the run needs" -and -not (Test-Path $f.root)) "refused: a lease with fewer minutes left than the segment needs"
$f = Fresh "long"; $lease = New-LiveLease $f.lock "dry" "#9" "x" 60
$r = Invoke-Run $f $lease @("$sc\t5-duo.json=7")
Check ($r.code -ne 0 -and $r.out -match "ADR-0192 allows at most 85" -and -not (Test-Path $f.root)) "refused: a segment over 85 minutes (7 launches of t5-duo)"
$f = Fresh "appdata"; $lease = New-LiveLease $f.lock "dry" "#9" "x" 60
$r = Invoke-Raw {& powershell -NoProfile -ExecutionPolicy Bypass -File $run -Lease $lease -Exe "C:\dry\streakboom.exe" -Root $f.root -Plan ($small -join ",") -Data "$env:APPDATA\com.streakboom.duospike" -LockFile $f.lock -Dry 2>&1 }
Check ($r -match "scratch -Data" -and -not (Test-Path $f.root)) "refused: a dry run on the test data folder"
$r = Invoke-Raw {& powershell -NoProfile -ExecutionPolicy Bypass -File $run -Lease $lease -Exe "C:\dry\streakboom.exe" -Root $f.root -Plan ($small -join ",") -Data $f.data -Dry 2>&1 }
Check ($r -match "scratch -LockFile" -and -not (Test-Path $f.root)) "refused: a dry run on the live lock"
$dummy = Join-Path $f.dir "streakboom.exe"; Set-Content $dummy "not a program STREAKBOOM_TEST_NO_BRAIN provider blocked: provider request: " -Encoding ascii
# live runs take only the canonical lock (Codex on #9): a live run with any other lock file is refused before anything, so the later live refusals
# are checked on their own functions below, and their place in perf-run.ps1 (before the run folder and the backup) by reading it
$lh0 = Get-FileHash $f.lock
$r = Invoke-Raw {& powershell -NoProfile -ExecutionPolicy Bypass -File $run -Lease $lease -Exe $dummy -Root $f.root -Plan ($small -join ",") -Data $f.data -LockFile $f.lock 2>&1 }
Check ($r -match "a live run uses only the live lock" -and -not (Test-Path $f.root) -and (Get-FileHash $f.lock).Hash -eq $lh0.Hash) "refused: a live run with a scratch lock (only the canonical lock), nothing written, the lock untouched"
. (Join-Path $here "exe-identity.ps1")
$msg = ""; try { Assert-ExeIdentity $dummy $f.data } catch { $msg = $_.Exception.Message }
Check ($msg -match "not an approved test identifier") "the identity check refuses a build without an approved test identifier"
$src = Get-Content -Raw $run
$iBackup = $src.IndexOf('Copy-Item $Data $bak'); $iGuard = $src.IndexOf('foreach ($b in $builds) { if (Test-Path $b) { Assert-ProviderGuard $b } }'); $iId = $src.IndexOf('Assert-ExeIdentity $b $Data'); $iLock = $src.IndexOf('a live run uses only the live lock'); $iPaths = $src.IndexOf('Assert-RunPaths $Data $Root'); $iRoot = $src.IndexOf('New-Item -ItemType Directory -Force $Root')
Check ($iLock -gt 0 -and $iPaths -gt $iLock -and $iGuard -gt $iPaths -and $iId -gt $iGuard -and $iRoot -gt $iId -and $iBackup -gt $iRoot) "perf-run.ps1 checks, in order, the live lock, the paths, the provider guard of every build and the identity, all before the run folder and the backup"
# the provider guard (C1, 2026-12-23): a build without it is refused before anything; the run's log is scanned for a request
. (Join-Path $here "lib\provider-guard.ps1")
$noguard = Join-Path $f.dir "noguard.exe"; Set-Content $noguard "com.streakboom.duospike STREAKBOOM_TEST_NO_BRAIN" -Encoding ascii
$guarded = Join-Path $f.dir "guarded.exe"; Set-Content $guarded "com.streakboom.duospike STREAKBOOM_TEST_NO_BRAIN ... provider blocked: ... provider request: ..." -Encoding ascii
$norequest = Join-Path $f.dir "norequest.exe"; Set-Content $norequest "com.streakboom.duospike STREAKBOOM_TEST_NO_BRAIN ... provider blocked: ..." -Encoding ascii
$msg = ""; try { Assert-ProviderGuard $noguard } catch { $msg = $_.Exception.Message }
Check ($msg -match "noguard.exe lacks the provider guard") "refused: a build without the provider guard (main before a1868eb); perf-run checks every build, the baseline included"
$ok = $true; try { Assert-ProviderGuard $guarded } catch { $ok = $false }
Check $ok "the guard check accepts a build that carries the guard and its request line"
$msg = ""; try { Assert-ProviderGuard $norequest } catch { $msg = $_.Exception.Message }
Check ($msg -match "does not log a provider request") "refused: a build that does not log the requests it lets through"
$u = Get-ProviderUse @("1798000000000 provider blocked: brain_chat", "1798000000001 brain peak provider=groq model=x", "1798000000002 entry g=1: committed", "1798000000003 provider request: brain_chat", "1798000000004 provider request: brain_paws", "a line that says provider request: inside")
Check ($u.admitted -eq 3 -and $u.refused -eq 1) "the log scan counts the current marker (2) and the old one (1) as admitted, and one refusal: $($u.admitted), $($u.refused)"
# -Root and -Data never overlap, and no path is redirected (Codex on #9): refused before any write, on scratch folders only
$f = Fresh "rootindata"; $h0 = Hashes $f.data; $lease = New-LiveLease $f.lock "dry" "#9" "perf dry" 60
$inner = Join-Path $f.data "run"
$r = Invoke-Raw {& powershell -NoProfile -ExecutionPolicy Bypass -File $run -Lease $lease -Exe "C:\dry\streakboom.exe" -Root $inner -Plan ($small -join ",") -Data $f.data -LockFile $f.lock -Dry -TimeScale $TimeScale 2>&1 }
Check ($r -match "is inside -Data" -and -not (Test-Path $inner) -and (Hashes $f.data) -eq $h0 -and (Test-Path $f.lock)) "refused: a -Root inside -Data, nothing written"
$r = Invoke-Raw {& powershell -NoProfile -ExecutionPolicy Bypass -File $run -Lease $lease -Exe "C:\dry\streakboom.exe" -Root $f.dir -Plan ($small -join ",") -Data $f.data -LockFile $f.lock -Dry -TimeScale $TimeScale 2>&1 }
Check ($r -match "-Data .* is inside -Root" -and (Hashes $f.data) -eq $h0 -and -not (Test-Path (Join-Path $f.dir "runner.txt"))) "refused: a -Data inside -Root, nothing written"
$target = Join-Path $f.dir "elsewhere"; New-Item -ItemType Directory -Force $target | Out-Null
$jroot = Join-Path $f.dir "jroot"; cmd /c mklink /J "$jroot" "$target" | Out-Null
$r = Invoke-Raw {& powershell -NoProfile -ExecutionPolicy Bypass -File $run -Lease $lease -Exe "C:\dry\streakboom.exe" -Root (Join-Path $jroot "run") -Plan ($small -join ",") -Data $f.data -LockFile $f.lock -Dry -TimeScale $TimeScale 2>&1 }
Check ((Test-Path $jroot) -and $r -match "-Root .* is redirected" -and @(Get-ChildItem $target -Force).Count -eq 0 -and (Hashes $f.data) -eq $h0) "refused: a -Root under a junction, nothing written through it"
$jin = Join-Path $f.data "link"; cmd /c mklink /J "$jin" "$target" | Out-Null; Set-Content (Join-Path $target "keep.txt") "must survive" -Encoding ascii
$r = Invoke-Raw {& powershell -NoProfile -ExecutionPolicy Bypass -File $run -Lease $lease -Exe "C:\dry\streakboom.exe" -Root (Join-Path $f.dir "run2") -Plan ($small -join ",") -Data $f.data -LockFile $f.lock -Dry -TimeScale $TimeScale 2>&1 }
Check ($r -match "holds a redirected entry" -and (Test-Path (Join-Path $target "keep.txt")) -and -not (Test-Path (Join-Path $f.dir "run2"))) "refused: a -Data that holds a junction, the junction's target untouched"
cmd /c rmdir "$jin" | Out-Null; cmd /c rmdir "$jroot" | Out-Null

# a current marker in a run fails it (Codex on #9): the stand-in logs one request in each launch
$f = Fresh "providerleak"; $h0 = Hashes $f.data; $lease = New-LiveLease $f.lock "dry" "#9" "perf dry" 60
$r = Invoke-Run $f $lease $small @("-Fault", "providerleak")
$lr = if (Test-Path (Join-Path $f.root "runner.txt")) { Get-Content (Join-Path $f.root "runner.txt") -Raw } else { "" }
Check ($r.code -ne 0 -and $lr -match "provider: 2 attempts admitted past the guard" -and (Hashes $f.data) -eq $h0 -and -not (Test-Path $f.lock)) "a 'provider request:' line in the run makes it exit nonzero ($($r.code)); the data is restored, the lock released"
# power (C1 on #9, T5 segment 1 changed from battery to AC): a start on battery is refused before the lease is used and before any write, unless
# -AllowBattery; every sample carries the source and the plan; an interval with a change is invalid and phases.csv keeps each state in its own row
$f = Fresh "battery"; $bh0 = Hashes $f.data; $lease = New-LiveLease $f.lock "dry" "#9" "perf dry" 60; $lh0 = (Get-FileHash $f.lock).Hash
$pf = Join-Path $f.dir "power.txt"; Set-Content $pf "battery|g1" -Encoding ascii
$r = Invoke-Run $f $lease $small @("-DryPower", $pf)
Check ($r.code -ne 0 -and $r.out -match "on battery power: a run starts on AC only" -and -not (Test-Path $f.root) -and (Get-FileHash $f.lock).Hash -eq $lh0 -and (Hashes $f.data) -eq $bh0) "refused: a start on battery, nothing written, the lock untouched"
Set-Content $pf "unknown|g1" -Encoding ascii
$r = Invoke-Run $f $lease $small @("-DryPower", $pf, "-AllowBattery")
Check ($r.code -ne 0 -and $r.out -match "on unknown power" -and -not (Test-Path $f.root)) "refused: an unknown power source, even with -AllowBattery"
Set-Content $pf "battery|g1" -Encoding ascii
$ex = Join-Path $f.dir "expired.lock"; $id = [guid]::NewGuid().ToString(); $n = [DateTimeOffset]::UtcNow
(@{ lease = $id; owner = "dry"; ticket = "#9"; purpose = "x"; started = $n.AddMinutes(-10).ToString("o"); expires = $n.AddMinutes(-1).ToString("o") } | ConvertTo-Json) | Set-Content $ex -Encoding utf8
$r = Invoke-Raw {& powershell -NoProfile -ExecutionPolicy Bypass -File $run -Lease $id -Exe "C:\dry\streakboom.exe" -Root $f.root -Plan ($small -join ",") -Data $f.data -LockFile $ex -Dry -TimeScale $TimeScale -DryPower $pf -AllowBattery 2>&1 }
Check ($r -match "expired" -and $r -notmatch "on battery power" -and -not (Test-Path $f.root)) "with -AllowBattery a start on battery passes the power check (and is stopped here by an expired lease)"
$r = Invoke-Raw {& powershell -NoProfile -ExecutionPolicy Bypass -File $run -Lease $lease -Exe "C:\dry\streakboom.exe" -Root $f.root -Plan ($small -join ",") -Data $f.data -LockFile $f.lock -DryPower $pf 2>&1 }
Check ($r -match "-DryPower and -DryPowerEvents are for dry runs only" -and -not (Test-Path $f.root)) "refused: -DryPower in a live run"
$r = Invoke-Raw {& powershell -NoProfile -ExecutionPolicy Bypass -File $run -Lease $lease -Exe "C:\dry\streakboom.exe" -Root $f.root -Plan ($small -join ",") -Data $f.data -LockFile $f.lock -DryHost "C:\dry\host.exe" 2>&1 }
Check ($r -match "-DryHost is for dry runs only" -and -not (Test-Path $f.root)) "refused: -DryHost in a live run"
$psm = Import-Csv (Join-Path (Join-Path $Scratch "pass") "run\samples.csv")
$pm = Get-Content -Raw (Join-Path (Join-Path $Scratch "pass") "run\meta.json") | ConvertFrom-Json
Check (@($psm | Where-Object { $_.power -ne "AC" -or $_.plan -ne "dry" }).Count -eq 0 -and $pm.power -eq "AC" -and $pm.powerPlan -eq "dry") "pass: every sample and meta.json carry the power (AC) and the plan"
# a change in the middle: the run starts on battery (-AllowBattery) and a hidden watcher switches the file to AC during the second interval
$f = Fresh "powerchange"; $h0 = Hashes $f.data; $lease = New-LiveLease $f.lock "dry" "#9" "perf dry" 60
$pf = Join-Path $f.dir "power.txt"; Set-Content $pf "battery|g1" -Encoding ascii
$smpPath = Join-Path $f.root "samples.csv"
$watch = "`$e = (Get-Date).AddMinutes(10); while ((Get-Date) -lt `$e) { if ((Test-Path '$smpPath') -and (Select-String -Path '$smpPath' -Pattern ',2,1,' -Quiet)) { Set-Content '$pf' 'AC|g1' -Encoding ascii; break }; Start-Sleep -Milliseconds 30 }"
$wp = Start-Process powershell -ArgumentList @("-NoProfile", "-Command", $watch) -WindowStyle Hidden -PassThru
$cpe = Join-Path $f.dir "power-events.csv"; Set-Content $cpe "t_ms,provider,id,detail`r`n1798000000000,Microsoft-Windows-Kernel-Power,105,AcOnline=true" -Encoding ascii # the change, as the log would hold it
$r = Invoke-Run $f $lease @("$sc\baseline-solo.json=1") @("-DryPower", $pf, "-AllowBattery", "-DryPowerEvents", $cpe)
if (-not $wp.HasExited) { Stop-Process -Id $wp.Id -Force } # only the watcher this suite started
$cm = Get-Content -Raw (Join-Path $f.root "meta.json") | ConvertFrom-Json
$civ = if (Test-Path (Join-Path $f.root "intervals.csv")) { @(Import-Csv (Join-Path $f.root "intervals.csv")) } else { @() }
$cph = if (Test-Path (Join-Path $f.root "phases.csv")) { @(Import-Csv (Join-Path $f.root "phases.csv")) } else { @() }
$csm = @(Import-Csv $smpPath | Select-Object -ExpandProperty power -Unique)
Check ($r.code -eq 0 -and $cm.power -eq "battery" -and $cm.allowBattery -and (Hashes $f.data) -eq $h0) "power change: the run started on battery with -AllowBattery, exit 0 ($($r.code)), the data restored"
Check ($csm -contains "battery" -and $csm -contains "AC") "power change: the samples record both sources ($($csm -join ', '))"
# Codex on #9 (00146c3): the check must not pass with no mixed row unnoticed. The watcher switches inside interval 2 (after its sample 1); should the switch
# land between two intervals instead, the check says so: a boundary change, caught by the samples on both sides and by the log, not an in-interval one
$mixedN = @($civ | Where-Object { $_.power -eq "mixed" }).Count
$cse = @(if (Test-Path (Join-Path $f.root "session-power.csv")) { Import-Csv (Join-Path $f.root "session-power.csv") })
if ($mixedN -ge 1) { Check (@($civ | Where-Object { $_.power -eq "mixed" -and ($_.valid -ne "false" -or $_.note -notmatch "power source or plan changed") }).Count -eq 0) "power change: the change fell inside an interval ($mixedN mixed row(s)), and that interval is invalid" }
else { Check ($csm -contains "battery" -and $csm -contains "AC") "power change: the change fell between two intervals (no mixed row): recorded as a boundary change, seen in the samples on both sides" }
Check ($cse.Count -eq 1 -and $cse[0].verdict -eq "not continuous AC" -and $cse[0].reasons -match "samples on" -and $cse[0].reasons -match "launch b1\.1 started on battery" -and $cse[0].reasons -match "105 AcOnline=true") "power change: the session is not continuous AC, by the samples, the launch check and the log ($(if ($cse.Count) { $cse[0].reasons }))"
$rowsOf = @($cph | Where-Object { $_.phase -eq "b1/0_baseline_idle" })
Check (@($rowsOf | Where-Object { $_.power -eq "battery" }).Count -eq 1 -and @($rowsOf | Where-Object { $_.power -eq "AC" }).Count -eq 1 -and @($rowsOf | Select-Object -ExpandProperty power -Unique).Count -eq $rowsOf.Count) "power change: phases.csv gives the phase one row per power state, never pooled ($(($rowsOf | ForEach-Object { $_.power + ':' + $_.intervals }) -join ', '))"
# Codex on #9 (00146c3): the session as a whole. The pass run: AC in every sample, at every launch, and no power event in the log read at the end
$pRun = Join-Path (Join-Path $Scratch "pass") "run"
$pse = @(if (Test-Path (Join-Path $pRun "session-power.csv")) { Import-Csv (Join-Path $pRun "session-power.csv") })
$pev = @(if (Test-Path (Join-Path $pRun "events.csv")) { Import-Csv (Join-Path $pRun "events.csv") })
$plj = if (Test-Path (Join-Path $pRun "power-log.json")) { Get-Content -Raw (Join-Path $pRun "power-log.json") | ConvertFrom-Json } else { $null }
Check ($pse.Count -eq 1 -and $pse[0].verdict -eq "continuous AC" -and $plj.status -eq "read" -and @($pev | Where-Object { $_.kind -eq "power" }).Count -eq @($pev | Where-Object { $_.kind -eq "launched" }).Count -and @($pev | Where-Object { $_.kind -eq "power" -and $_.cmd -ne "AC|dry" }).Count -eq 0) "pass: the power is checked at each launch and the session is continuous AC ($(if ($pse.Count) { $pse[0].verdict + '; ' + $pse[0].reasons }))"
$pr = if (Test-Path (Join-Path (Join-Path $Scratch "pass") "run\runner.txt")) { Get-Content (Join-Path (Join-Path $Scratch "pass") "run\runner.txt") -Raw } else { "" }
Check ($pr -match "provider: 0 attempts admitted past the guard, \d+ refused") "pass: runner.txt states the provider count"
""
if ($fails) { "$fails check(s) FAILED (scratch: $Scratch)"; exit 1 } else { "all checks passed (scratch: $Scratch$(if ($KeepScratch) { ", kept" }))"; if (-not $KeepScratch) { Remove-Item $Scratch -Recurse -Force -ErrorAction SilentlyContinue }; exit 0 }
