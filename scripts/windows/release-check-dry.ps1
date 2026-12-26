# Dry suite of release-check.ps1 (ADR-0205 point 5, V-255): offline, on release-standin.ps1 in scratch folders with a scratch lock and a scratch "real data"
# folder; no Streakboom program, no window touched, nothing sent off this machine (the connecting stand-in connects to this machine's own address). The clean
# stand-in must pass every check; each fault must give exactly its own FAIL or VOID; the refusals must refuse before anything starts. Prints "ok"/"FAIL" per
# check and exits 1 on any FAIL. It starts console stand-ins: run it only when the desktop is free (the coordinator says when).
param([double]$RunSec = 6, [switch]$KeepScratch, [string]$Scratch = (Join-Path $env:TEMP ("release-dry-" + (Get-Date -Format "yyyyMMdd-HHmmss"))))
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$repo = (Resolve-Path (Join-Path $here "..\..")).Path
. (Join-Path $here "live-lock.ps1")
. (Join-Path $here "lib\release-probe.ps1")
$run = Join-Path $here "release-check.ps1"
New-Item -ItemType Directory -Path $Scratch -Force | Out-Null
$script:bad = 0; $script:n = 0
function Check([bool]$Ok, [string]$What) { $script:n++; if ($Ok) { "ok   $What" } else { $script:bad++; "FAIL $What" } }

function Invoke-Check([string]$Name, [string[]]$Extra, [string[]]$Cases = @("plain")) {
  $dir = Join-Path $Scratch $Name; New-Item -ItemType Directory -Path $dir -Force | Out-Null
  $real = Join-Path $dir "real-app"; New-Item -ItemType Directory -Path $real -Force | Out-Null; Set-Content (Join-Path $real "memory.json") "{}"
  $lock = Join-Path $dir "live.lock"; $lease = New-LiveLease $lock "dry" "V-255" "release check dry" 30
  $root = Join-Path $dir "run"; $data = Join-Path $dir "com.streakboom.releasecheck"; $own = Join-Path $dir "local-releasecheck"
  $out = & powershell -NoProfile -ExecutionPolicy Bypass -File $run -Lease $lease -LockFile $lock -Exe "C:\dry\streakboom.exe" -Root $root -Data $data -RealData $real -OwnLocal $own -RunSec $RunSec -Cases ($Cases -join ",") -NoProviderBy Gate -Dry @Extra 2>&1
  [pscustomobject]@{ code = $LASTEXITCODE; out = ($out -join "`n"); root = $root; data = $data; lock = $lock
    rows = $(if (Test-Path (Join-Path $root "results.csv")) { @(Import-Csv (Join-Path $root "results.csv")) } else { @() }) }
}
function NotPass($r) { @($r.rows | Where-Object { $_.outcome -ne "pass" } | ForEach-Object { "$($_.case)/$($_.check)=$($_.outcome)" }) }

if (@(Get-HotkeysHeld).Count) { "VOID: Ctrl+Alt+P or Ctrl+Alt+Shift+P is held by another program on this machine; the shortcut checks cannot run"; exit 2 }

# 1. the clean stand-in, all four cases
$r = Invoke-Check "clean" @() @("plain", "flags", "upgrade-0.10.0", "upgrade-0.11.11")
Check ($r.code -eq 0 -and $r.rows.Count -eq 32 -and @(NotPass $r).Count -eq 0) "clean: every check of the four cases passes, identity, shortcut and real data included (32 rows, exit 0); got exit $($r.code), $($r.rows.Count) rows, not passed: $((NotPass $r) -join ' ')"
Check (-not (Test-Path $r.data) -and -not (Test-Path $r.lock)) "clean: the data folder is removed and the scratch lock released"
$rt = Get-Content (Join-Path $r.root "runner.txt") -Raw
Check ($rt -match 'case flags: env \[STREAKBOOM_DUO_FAKE=1 STREAKBOOM_DUO_NOBRAIN=1 STREAKBOOM_TEST_NO_BRAIN=1\]' -and $rt -match 'case plain: env \[\]') "clean: the flags case has the three variables and the plain case none"
Check ($rt -match 'differs from the release in that refusal') "clean: runner.txt says the checked build differs from the release in the guard's refusal"
$pic = { param($f) try { (Get-Content -LiteralPath (Join-Path $r.root $f) -Raw | ConvertFrom-Json).settings.screenPicture } catch { "unreadable" } }
Check ((& $pic "seed-0.11.11\pet.json") -eq $true -and (& $pic "upgrade-0.11.11-pet.json") -eq $true -and (& $pic "upgrade-0.10.0-pet.json") -ne $true) "clean: upgrade-0.11.11 is seeded with the screen picture's switch on, and what the program wrote back still has it on; upgrade-0.10.0 has none"
$gaps = @($r.rows | Where-Object { $_.check -eq "no remote connection" } | ForEach-Object { if ($_.detail -match 'largest gap ([\d,]+) ms') { [int]($Matches[1] -replace ',', '') } })
Check ($gaps.Count -eq 4 -and ($gaps | Measure-Object -Maximum).Maximum -le 500) "clean: the watch ran in every case with no gap over 500 ms (largest: $(($gaps | Measure-Object -Maximum).Maximum) ms)"

# 2. each fault gives exactly its own outcome
$faults = [ordered]@{
  "readcmd"   = @("plain", "plain/cmd file kept=FAIL", 1)
  "log"       = @("flags", "flags/no dev files=FAIL", 1)
  "dump"      = @("plain", "plain/no dev files=FAIL", 1)
  "result"    = @("flags", "flags/no dev files=FAIL", 1)
  "hotkey"    = @("plain", "plain/no shortcut=FAIL", 1)
  "touchreal" = @("plain", "all/real data unchanged=FAIL", 1)
  "connect"   = @("plain", "plain/no remote connection=FAIL", 1)
  "lose"      = @("upgrade-0.11.11", "upgrade-0.11.11/pet kept=FAIL", 1)
  "reset"     = @("upgrade-0.10.0", "upgrade-0.10.0/pet kept=FAIL", 1)
  "clearpicture" = @("upgrade-0.11.11", "upgrade-0.11.11/pet kept=FAIL", 1)
  "nowrite"   = @("upgrade-0.10.0", "upgrade-0.10.0/memory kept=VOID upgrade-0.10.0/pet kept=VOID", 2)
  "dropkey"   = @("upgrade-0.11.11", "upgrade-0.11.11/shortcut kept=FAIL", 1)
  "wrongfolder" = @("plain", "all/real data unchanged=FAIL plain/identity=FAIL", 1)
  "silent"    = @("plain", "plain/identity=VOID", 2)
  "late"      = @("plain", "plain/identity=VOID", 2)
  "latewrong" = @("plain", "all/real data unchanged=FAIL plain/identity=FAIL", 1)
}
# the row says which it was, so that a slow machine is told from a fault (C1 c1-c3-t6-builds-3)
$idText = @{ "silent" = "never wrote into a releasecheck folder: .*still running"; "late" = "wrote late: the first file in its own folders is from [\d.]+ s after the start, the limit is"; "latewrong" = "wrote into another identifier's folder" }
foreach ($f in $faults.Keys) {
  $case = $faults[$f][0]
  $r = Invoke-Check "fault-$f" @("-Fault", $f, "-FaultCase", $case) @($case)
  $np = (@(NotPass $r) | Sort-Object) -join " "
  Check ($r.code -eq $faults[$f][2] -and $np -eq $faults[$f][1]) "fault ${f}: only '$($faults[$f][1])' (exit $($faults[$f][2])); got exit $($r.code): $np$(if ($np -ne $faults[$f][1]) { '; ' + (@($r.rows | Where-Object { $_.check -eq 'identity' } | ForEach-Object { $_.detail }) -join ' ') })"
  if ($idText[$f]) { $d = (@($r.rows | Where-Object { $_.check -eq "identity" }) | Select-Object -First 1).detail; Check ($d -match $idText[$f]) "fault ${f}: the identity row says which it was; got: $d" }
}
$r = Invoke-Check "fault-exit" @("-Fault", "exit", "-FaultCase", "plain") @("plain")
Check ($r.code -eq 2 -and (@(NotPass $r) -contains "plain/started=VOID")) "fault exit: a program that ends early is VOID, not passed; got exit $($r.code): $((NotPass $r) -join ' ')"
$r = Invoke-Check "fault-stall" @("-DryStallMs", "900") @("plain")
Check ($r.code -eq 2 -and ((@(NotPass $r)) -join " ") -eq "plain/no remote connection=VOID") "a watch that missed 900 ms is VOID, not passed; got exit $($r.code): $((NotPass $r) -join ' ')"
$r = Invoke-Check "fault-identity-stops" @("-Fault", "wrongfolder", "-FaultCase", "plain") @("plain", "flags")
Check (@($r.rows | Where-Object { $_.case -eq "flags" }).Count -eq 0 -and @($r.rows | Where-Object { $_.case -eq "plain" }).Count -eq 1 -and (Get-Content (Join-Path $r.root "runner.txt") -Raw) -match 'STOPPED at the identity check') "a wrong identity stops the run: no other row of that case, no later case"
# the stated limit, recorded and not judged: a connection of about 10 ms can fall between two samples
$r = Invoke-Check "limit-blip" @("-Fault", "blip", "-FaultCase", "plain") @("plain")
"info a 10 ms connection was $(if (@(NotPass $r) -contains 'plain/no remote connection=FAIL') { 'caught' } else { 'missed' }) by the 50 ms watch in this run (a second line, not the guarantee)"

# 3. the probe on its own
$cf = Join-Path $Scratch "conn.txt"; "0,142.250.1.1,443,Established" | Set-Content $cf
Check ((@(Get-RemoteConnections @(4242) $cf)).Count -eq 0 -and (@(Get-RemoteConnections @(0) $cf)).Count -eq 1) "the connection probe counts only the given processes"
"0,127.0.0.1,443,Established`n0,::1,443,Established`n0,10.0.0.5,80,Listen`n0,10.0.0.6,443,SynSent" | Set-Content $cf
Check (((@(Get-RemoteConnections @(0) $cf)) -join "|") -eq "10.0.0.6:443 SynSent") "loopback and listening sockets are not counted; an attempt (SynSent) is"
# the two readers are read in turn, slow, fast, slow, fast: a connection that both slow reads have must be in the fast read between them, and one that both fast
# reads have must be in the slow read between them. One that comes or goes meanwhile is in only one of a pair and says nothing, so no difference is allowed.
function Get-TableMisses([string[]]$Slow1, [string[]]$Fast1, [string[]]$Slow2, [string[]]$Fast2) {
  @($Slow1 | Where-Object { $_ -and $Slow2 -contains $_ -and $Fast1 -notcontains $_ } | ForEach-Object { "the fast reader misses $_" })
  @($Fast1 | Where-Object { $_ -and $Fast2 -contains $_ -and $Slow2 -notcontains $_ } | ForEach-Object { "Get-NetTCPConnection misses $_" })
}
Check (@(Get-TableMisses @("a", "b", "gone") @("a", "b", "new") @("a", "b", "new", "blip") @("a", "b", "new2")).Count -eq 0) "the table comparison: connections that come and go between the reads are not counted"
Check ((@(Get-TableMisses @("a", "b") @("a") @("a", "b") @("a")) -join "|") -eq "the fast reader misses b" -and (@(Get-TableMisses @("a") @("a", "c") @("a") @("a", "c")) -join "|") -eq "Get-NetTCPConnection misses c") "the table comparison: one missing connection that stays is found, on either side"
$readFast = { @([ReleaseProbe.Tcp]::Rows() | Where-Object { $_[3] -eq "Established" } | ForEach-Object { "$($_[0]),$($_[1]),$($_[2])" } | Sort-Object -Unique) }
$readSlow = { @(Get-NetTCPConnection -State Established -ErrorAction SilentlyContinue | ForEach-Object { "$($_.OwningProcess),$($_.RemoteAddress),$($_.RemotePort)" } | Sort-Object -Unique) }
# a loopback connection of the test's own, open through all four reads: both its ends must be in each, so the check does not rest on what else the machine has open
$tl = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, 0); $tc = New-Object System.Net.Sockets.TcpClient; $ta = $null
try {
  $tl.Start(); $tc.Connect([System.Net.IPAddress]::Loopback, $tl.LocalEndpoint.Port); $ta = $tl.AcceptTcpClient()
  $pair = @("$PID,127.0.0.1,$($tl.LocalEndpoint.Port)", "$PID,127.0.0.1,$($tc.Client.LocalEndPoint.Port)")
  $ts1 = @(& $readSlow); $tf1 = @(& $readFast); $ts2 = @(& $readSlow); $tf2 = @(& $readFast)
} finally { if ($ta) { $ta.Close() }; $tc.Close(); $tl.Stop() }
$held = @(foreach ($t in @(@("slow 1", $ts1), @("fast 1", $tf1), @("slow 2", $ts2), @("fast 2", $tf2))) { foreach ($e in $pair) { if ($t[1] -notcontains $e) { $t[0] } } })
Check ($held.Count -eq 0) "both ends of the test's own loopback connection are in all four reads$(if ($held.Count) { '; missing in: ' + ($held -join ', ') })"
$miss = @(Get-TableMisses $ts1 $tf1 $ts2 $tf2); $stay = @($ts1 | Where-Object { $ts2 -contains $_ }).Count
Check ($miss.Count -eq 0) "the fast table reader agrees with Get-NetTCPConnection on every connection that stayed ($stay of $($ts1.Count) and $($ts2.Count) read)$(if ($miss.Count) { ': ' + ($miss.Count) + ' missed' })"

# the invitation step's two rules, on their own (C2 on f1d0f4a): the click only on the primary screen; input only to a process of the program's own job
. (Join-Path $here "lib\proc-sample.ps1"); . (Join-Path $here "lib\release-invite.ps1")
$b = New-Object System.Drawing.Rectangle 0, 0, 1920, 1080
Check ((Test-PointOnScreen 960 540 $b) -and -not (Test-PointOnScreen 1920 10 $b) -and -not (Test-PointOnScreen -5 10 $b) -and -not (Test-PointOnScreen 2500 500 $b) -and -not (Test-PointOnScreen 100 1080 $b)) "the click is allowed only on the primary screen (a point on a second screen, left, right or below, is refused)"
$jb = New-PerfJob
$kid = Start-InPerfJob -Job $jb -Exe (Get-Command powershell.exe).Source -Arguments "-NoProfile -Command Start-Sleep -Seconds 8"
Start-Sleep -Milliseconds 500
$ownOk = (Test-OwnProcess $kid 4242 $jb) -and (Test-OwnProcess 4242 4242 $jb) -and -not (Test-OwnProcess $PID 4242 $jb) -and -not (Test-OwnProcess 0 4242 $jb) -and -not (Test-OwnProcess $kid 4242 ([IntPtr]::Zero))
Close-PerfJob $jb
Check $ownOk "input goes only to the main process or a process in the program's job; a process outside it (this script) is refused, whatever its name"

# the order of the invitation's checks, offline, with fakes (Codex on #29): every fixture ok on the library; with one check removed, its fixture turns bad
$fx = Join-Path $here "release-invite-fixtures.ps1"; $lib = Join-Path $here "lib\release-invite.ps1"
$out = @(& powershell -NoProfile -ExecutionPolicy Bypass -File $fx -Lib $lib 2>&1 | ForEach-Object { "$_" })
Check ($out.Count -eq 17 -and @($out | Where-Object { $_ -notmatch ' ok$' }).Count -eq 0) "the invitation's order fixtures pass: focus lost during the read-back (nothing read or recorded, no Enter), focus moved during the read (no Enter), the window in front lost during the read (no Enter), another window of the program in front of the chat (no Enter), the click target changed (no second click), a window that lets the pointer through until hovered (pointer moved, then both clicks), a point never the program's (no click), the invitation bound to the bubble by its title though Peak's main window was in front first, a key field's name not printed, the network line (with a key: present after the message passes, missing or only before it FAILs, in another language FAILs; no key or no placeholder VOID), and the control; got: $($out -join ' | ')"
foreach ($m in @(@("readback-before", "readback-focus-lost"), @("readback-same", "readback-focus-moved"), @("click-again", "click-target-changed"), @("readback-after", "readback-front-lost"), @("expected-window", "expected-window"), @("click-first", "click-never-own"), @("input-by-title", "input-is-the-bubble"), @("net-nokey", "net-nokey"), @("net-after", "net-before-only"), @("net-line", "net-missing"))) {
  $copy = Join-Path $Scratch "mutant-$($m[0]).ps1"
  # removed, except [input-by-title], which is replaced by the old binding (whatever window of the program is in front when the guard first passes)
  @(Get-Content -LiteralPath $lib | ForEach-Object { if ($_ -notmatch [regex]::Escape("[check:$($m[0])]")) { $_ } elseif ($m[0] -eq "input-by-title") { '    $w = [pscustomobject]@{ h = (& $io.ForegroundWindow); title = "" }' } }) | Set-Content -LiteralPath $copy -Encoding ascii
  $mo = @(& powershell -NoProfile -ExecutionPolicy Bypass -File $fx -Lib $copy 2>&1 | ForEach-Object { "$_" })
  Check (@($mo | Where-Object { $_ -match "^fixture $($m[1]) bad" }).Count -eq 1) "mutation: without the check [$($m[0])]$(if ($m[0] -eq 'input-by-title') { ' (the old binding in its place)' }) the fixture $($m[1]) fails"
}

# the watch and this script's garbage collection (C1 c1-c3-live-82): a forced full collection of a large heap in the script's process leaves the watch, in
# its own process, without a long gap; the old arrangement (the same watch on a thread of this process) shows the gap (the mutation)
$gcProbe = Join-Path $Scratch "gc-probe.ps1"
Set-Content -LiteralPath $gcProbe -Encoding ascii -Value @'
param([string]$Lib, [string]$Dir, [switch]$InProcess)
. $Lib
Add-Type -TypeDefinition 'public static class GcHeap { public static object[] Keep; public static void Fill(int n) { Keep = new object[n]; for (int i = 0; i < n; i++) Keep[i] = new int[4]; } }'
[GcHeap]::Fill(15000000)
if ($InProcess) { $w = New-Object ReleaseProbe.Watch("", 50, 0); $w.Begin(); [void]$w.Warm.WaitOne(10000); $w.Target($PID, [DateTime]::UtcNow.Ticks) }
else { $w = Start-ConnWatch -Dir $Dir; Set-ConnWatchTarget $w $PID ([DateTime]::UtcNow) }
Start-Sleep -Milliseconds 300
$t = [Diagnostics.Stopwatch]::StartNew(); [GC]::Collect(2, [GCCollectionMode]::Forced, $true); $gc = $t.ElapsedMilliseconds
Start-Sleep -Milliseconds 300
if ($InProcess) { [void]$w.Halt(5000); $gap = $w.MaxGap } else { $gap = (Stop-ConnWatch $w).maxGap }
"{0} {1}" -f $gc, [int]$gap
'@
$probeLib = Join-Path $here "lib\release-probe.ps1"
$iso = @(& powershell -NoProfile -ExecutionPolicy Bypass -File $gcProbe -Lib $probeLib -Dir $Scratch 2>&1 | Select-Object -Last 1) -split " "
$inp = @(& powershell -NoProfile -ExecutionPolicy Bypass -File $gcProbe -Lib $probeLib -InProcess 2>&1 | Select-Object -Last 1) -split " "
$meaningful = $iso.Count -eq 2 -and $inp.Count -eq 2 -and [int]$inp[0] -ge 150
Check ($meaningful -and [int]$iso[1] -lt [int]$iso[0] / 2) "the watch in its own process is not held by the script's garbage collection: a $($iso[0]) ms full collection, largest gap $($iso[1]) ms"
Check ($meaningful -and [int]$inp[1] -ge [int]$inp[0] * 0.8) "mutation: the same watch on a thread of the script's process is held by it: a $($inp[0]) ms collection, largest gap $($inp[1]) ms"

# the watch always ends and is never taken for a pass when it does not work (C1 c1-c3-live-84)
foreach ($wf in @("silent", "die")) {
  $r = Invoke-Check "watch-$wf" @("-DryWatchFault", $wf) @("plain")
  $row = @($r.rows | Where-Object { $_.check -eq "no remote connection" }) | Select-Object -First 1
  Check ($r.code -eq 2 -and ((@(NotPass $r)) -join " ") -eq "plain/no remote connection=VOID" -and $row.detail -match $(if ($wf -eq "silent") { "did not start" } else { "did not answer|stopped" })) "a watch that $(if ($wf -eq 'silent') { 'never says it is ready' } else { 'dies during the case' }) gives VOID, not a pass; got exit $($r.code): $((NotPass $r) -join ' '); $($row.detail)"
  Check (@(Get-Process -Name "rcwatch-*" -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$Scratch*" }).Count -eq 0) "no watch process is left after the $wf case"
}
# the caller's console code page must not matter (the T6 slot of 2026-12-26: from a console with input code page 65001 every connection row was VOID with 0
# samples). The page is the console's, shared with the scripts started here, so it is set around the run and put back.
function With-InputPage([int]$Page, [scriptblock]$Do) {
  $old = [Console]::InputEncoding.CodePage
  try { [Console]::InputEncoding = [Text.Encoding]::GetEncoding($Page); & $Do } finally { [Console]::InputEncoding = [Text.Encoding]::GetEncoding($old) }
}
$pageProbe = Join-Path $Scratch "page-probe.ps1"
Set-Content -LiteralPath $pageProbe -Encoding ascii -Value @'
param([string]$Lib, [string]$Dir)
. $Lib
New-Item -ItemType Directory -Force $Dir | Out-Null
$w = Start-ConnWatch -Dir $Dir; Set-ConnWatchTarget $w $PID ([DateTime]::UtcNow); Start-Sleep -Milliseconds 600
$o = Stop-ConnWatch $w
"{0}|{1}|{2}|{3}|{4}" -f [Console]::InputEncoding.CodePage, [Console]::InputEncoding.GetPreamble().Length, $o.samples, [long]$o.maxGap, $o.error
'@
$pageMut = Join-Path $Scratch "probe-console-stdin.ps1" # the watch reading its commands through the console's encoding, as before
[IO.File]::WriteAllText($pageMut, (([IO.File]::ReadAllText($probeLib) -split "`n" | Where-Object { $_ -notmatch [regex]::Escape("[check:watch-stdin]") }) -join "`n"))
$askPage = { param($Page, $Lib, $Name) $x = With-InputPage $Page { & powershell -NoProfile -ExecutionPolicy Bypass -File $pageProbe -Lib $Lib -Dir (Join-Path $Scratch $Name) 2>&1 | Select-Object -Last 1 }; "$x" }
$p437 = & $askPage 437 $probeLib "page-437"; $p65001 = & $askPage 65001 $probeLib "page-65001"; $pMut = & $askPage 65001 $pageMut "page-mutant"
$g = $p437 -split "\|"; Check ($g.Count -eq 5 -and $g[0] -eq "437" -and [int]$g[2] -ge 2 -and -not $g[4]) "input code page 437: the watch takes its target and samples; got $p437"
$g = $p65001 -split "\|"; Check ($g.Count -eq 5 -and $g[0] -eq "65001" -and $g[1] -eq "3" -and [int]$g[2] -ge 2 -and -not $g[4]) "input code page 65001 (a 3-byte mark goes into the pipe first): the watch takes its target and samples; got $p65001"
$g = $pMut -split "\|"; Check ($g.Count -eq 5 -and $g[0] -eq "65001" -and $g[2] -eq "0" -and $g[3] -eq "0" -and $g[4] -match "could not read a command: '.*target ") "mutation: without [watch-stdin] the same start gives no samples, and says that a command could not be read, not a gap; got $pMut"
$r = With-InputPage 65001 { Invoke-Check "page-65001-run" @() @("plain") }
Check ($r.code -eq 0 -and @(NotPass $r).Count -eq 0) "the whole check from a console with input code page 65001 passes; got exit $($r.code): $((NotPass $r) -join ' ')"
$okW = [pscustomobject]@{ conns = @(); samples = 300; maxGap = 80.0; error = ""; finished = $true }
$fixW = [ordered]@{
  "clean" = @($okW, "pass")
  "a connection" = @([pscustomobject]@{ conns = @("1.2.3.4:443 SynSent"); samples = 300; maxGap = 80.0; error = ""; finished = $true }, "FAIL")
  "never started" = @([pscustomobject]@{ conns = @(); samples = 0; maxGap = 0.0; error = "the watch did not start: x"; finished = $false }, "VOID")
  "died in the case" = @([pscustomobject]@{ conns = @(); samples = 20; maxGap = 60.0; error = "the watch process did not answer"; finished = $false }, "VOID")
  "a command not read" = @([pscustomobject]@{ conns = @(); samples = 300; maxGap = 80.0; error = "the watch could not read a command: 'x'"; finished = $true }, "VOID")
  "a long gap" = @([pscustomobject]@{ conns = @(); samples = 300; maxGap = 528.0; error = ""; finished = $true }, "VOID")
}
$judgeW = { param([string]$Src) $bad = @(); . ([scriptblock]::Create($Src)); foreach ($k in $fixW.Keys) { $got = Get-ConnOutcome $fixW[$k][0] 500; if ($got -ne $fixW[$k][1]) { $bad += "${k}: $got" } }; $bad }
$coSrc = [regex]::Match([IO.File]::ReadAllText($probeLib), '(?s)function Get-ConnOutcome.*?
}
').Value
Check ($coSrc -and @(& $judgeW $coSrc).Count -eq 0) "the connection row: a connection FAIL; a watch that never started, died, or missed over 500 ms VOID; a clean watch pass"
Check (@(& $judgeW (($coSrc -split "`n" | Where-Object { $_ -notmatch [regex]::Escape("[check:watch-broken]") }) -join "`n")).Count -ge 2) "mutation: without [watch-broken], a watch that never started or died passes"
$hd = Join-Path $Scratch "watch-hash"; New-Item -ItemType Directory -Force $hd | Out-Null
$hashOut = & powershell -NoProfile -ExecutionPolicy Bypass -Command "& { . '$probeLib'; `$e = Get-ConnWatchExe '$hd'; Add-Content -LiteralPath `$e -Value 'x'; try { [void](Get-ConnWatchExe '$hd'); 'reused' } catch { 'refused' } }" 2>&1
Check ("$hashOut" -match "refused") "a watch program changed after its build is refused, never run; got: $hashOut"
$gsrc = [IO.File]::ReadAllText($probeLib); $gmut = Join-Path $Scratch "probe-nohash.ps1"
[IO.File]::WriteAllText($gmut, (($gsrc -split "`n" | Where-Object { $_ -notmatch [regex]::Escape("[check:watch-hash]") }) -join "`n"))
$hd2 = Join-Path $Scratch "watch-hash2"; New-Item -ItemType Directory -Force $hd2 | Out-Null
$hashMut = & powershell -NoProfile -ExecutionPolicy Bypass -Command "& { . '$gmut'; `$e = Get-ConnWatchExe '$hd2'; Add-Content -LiteralPath `$e -Value 'x'; try { [void](Get-ConnWatchExe '$hd2'); 'reused' } catch { 'refused' } }" 2>&1
Check ("$hashMut" -match "reused") "mutation: without [watch-hash], the changed program is reused; got: $hashMut"
# the script killed: its watch ends by itself (the script's process gone, its stdin closed)
$kd = Join-Path $Scratch "watch-kill"; New-Item -ItemType Directory -Force $kd | Out-Null; $kf = Join-Path $kd "pid.txt"
$host1 = Start-Process powershell.exe -PassThru -WindowStyle Hidden -ArgumentList "-NoProfile -ExecutionPolicy Bypass -Command `"& { . '$probeLib'; `$w = Start-ConnWatch -Dir '$kd'; Set-ConnWatchTarget `$w `$PID ([DateTime]::UtcNow); Set-Content -LiteralPath '$kf' `$w.p.Id; Start-Sleep 60 }`""
$t = [DateTime]::UtcNow; while (-not (Test-Path $kf) -and ([DateTime]::UtcNow - $t).TotalSeconds -lt 30) { Start-Sleep -Milliseconds 200 }
$wpid = if (Test-Path $kf) { [int](Get-Content $kf) } else { 0 }
Stop-Process -Id $host1.Id -Force # the script that started the watch, killed (ours)
$t = [DateTime]::UtcNow; while ($wpid -and (Get-Process -Id $wpid -ErrorAction SilentlyContinue) -and ([DateTime]::UtcNow - $t).TotalSeconds -lt 5) { Start-Sleep -Milliseconds 100 }
$left = $wpid -and [bool](Get-Process -Id $wpid -ErrorAction SilentlyContinue)
if ($left) { Stop-Process -Id $wpid -Force -ErrorAction SilentlyContinue }
Check ($wpid -and -not $left) "a watch whose script is killed ends by itself within 5 s (watch pid $wpid)"

# the chat texts of the network-line check, through the same reader and the same pipe as the live run (node's output read by this PowerShell), compared
# exactly with the expected words, written here in ASCII JSON so that this file's own encoding cannot hide a mangled pipe (C2's finding on 1fdf87f)
function Read-ChatTexts([string]$Reader, [string]$Commit) {
  $j = & node $Reader $repo $Commit 2>$null
  try { $o = $j | ConvertFrom-Json } catch { return $null }
  $h = @{}; foreach ($p in $o.PSObject.Properties) { $h[$p.Name] = $p.Value }; $h
}
$wantTexts = '{"en":{"network":"I can\u0027t reach the internet right now.","say":"Say something\u2026","noBrain":"No brain connected: commands only"},"vi":{"network":"Gi\u1edd m\u00ecnh kh\u00f4ng k\u1ebft n\u1ed1i \u0111\u01b0\u1ee3c internet.","say":"N\u00f3i g\u00ec \u0111\u00f3 \u0111i\u2026","noBrain":"Ch\u01b0a c\u00f3 b\u1ed9 n\u00e3o: ch\u1ec9 d\u00f9ng \u0111\u01b0\u1ee3c l\u1ec7nh"},"ja":{"network":"\u3044\u307e\u30a4\u30f3\u30bf\u30fc\u30cd\u30c3\u30c8\u306b\u3064\u306a\u304c\u3089\u306a\u3044\u3088\u3002","say":"\u306a\u306b\u304b\u8a71\u3057\u304b\u3051\u3066\u306d\u2026","noBrain":"\u30d6\u30ec\u30a4\u30f3\u304c\u672a\u63a5\u7d9a\u3067\u3059\uff1a\u30b3\u30de\u30f3\u30c9\u306e\u307f"}}' | ConvertFrom-Json
function Test-ChatTexts($Got) {
  if (-not $Got) { return "nothing read" }
  $bad = @(foreach ($l in "en", "vi", "ja") { foreach ($k in "network", "say", "noBrain") { if (-not $Got[$l] -or $Got[$l].$k -cne $wantTexts.$l.$k) { "$l.$k" } } })
  $bad -join ", "
}
$reader = Join-Path $here "lib\chat-texts.mjs"
$headCommit = (& git -C $repo rev-parse HEAD).Trim()
$r1 = Test-ChatTexts (Read-ChatTexts $reader "-"); $r2 = Test-ChatTexts (Read-ChatTexts $reader $headCommit)
Check (-not $r1 -and -not $r2) "the chat texts come through the live run's pipe exactly, from the checkout and from a commit (git show): Peak's network line and both placeholders in en, vi and ja$(if ($r1 -or $r2) { "; differ: $r1 | $r2" })"
$mutDir = Join-Path $Scratch "chat-texts-mut"; New-Item -ItemType Directory -Force $mutDir | Out-Null
$mutReader = Join-Path $mutDir "chat-texts.mjs"
[IO.File]::WriteAllText($mutReader, ((Get-Content -LiteralPath $reader -Encoding UTF8 | ForEach-Object { if ($_ -match "\[check:ascii-json\]") { "  console.log(JSON.stringify(out));" } else { $_ } }) -join "`n"), (New-Object Text.UTF8Encoding $false))
$rm = Test-ChatTexts (Read-ChatTexts $mutReader $headCommit)
Check ([bool]$rm) "mutation ascii-json: the reader printing raw UTF-8 is caught (differ: $rm)"

# the upgrade compare (C1 c1-c3-live-79): its tests pass, and with each exactness check weakened in a copy, a test fails (a real loss would pass)
$cmpDir = Join-Path $Scratch "compare-mut"; $upDir = Join-Path $cmpDir "scripts\upgrade"; $fxDir = Join-Path $cmpDir "app\src\lib\fixtures"
New-Item -ItemType Directory -Force $upDir, $fxDir | Out-Null
Copy-Item (Join-Path $repo "app\src\lib\fixtures\upgrade") $fxDir -Recurse -Force
Copy-Item (Join-Path $repo "scripts\upgrade\compare-data.test.mjs") $upDir -Force
$cmpSrc = [IO.File]::ReadAllText((Join-Path $repo "scripts\upgrade\compare-data.mjs"))
function Test-CompareCopy([string]$Text) { [IO.File]::WriteAllText((Join-Path $upDir "compare-data.mjs"), $Text); & node --test (Join-Path $upDir "compare-data.test.mjs") 2>&1 | Out-Null; $LASTEXITCODE }
Check ((Test-CompareCopy $cmpSrc) -eq 0) "the upgrade compare's tests pass: a filled empty list or object is kept, one gone or of another kind is lost; tour.done only false -> true in pet; keptCheck only to a day of the run, forward, in memory"
foreach ($m in @(
    @("empty-same-kind", " && kindOf(afterNodes.get(k)) === kindOf(was)", "", "an empty list that became another kind would pass"),
    @("allow-tour", "from === false && to === true", "true", "tour.done true -> false would pass"),
    @("allow-kept", 'days.includes(to) && (from === "" || from < to)', "true", "keptCheck to any value would pass"))) {
  $line = @($cmpSrc -split "`n" | Where-Object { $_ -match [regex]::Escape("[check:$($m[0])]") })
  $ok = $line.Count -eq 1 -and $line[0].Contains($m[1])
  Check ($ok -and (Test-CompareCopy ($cmpSrc.Replace($line[0], $line[0].Replace($m[1], $m[2])))) -ne 0) "mutation: with [$($m[0])] weakened ($($m[3])), the compare's tests fail"
}

# 4. refusals, before anything starts
$r = Invoke-Check "hotkeytaken" @("-DryHotkeyTaken") @("plain")
Check ($r.code -eq 2 -and $r.out -match 'already holds' -and -not (Test-Path $r.data)) "refused: a shortcut already held by another program"
$dir = Join-Path $Scratch "refusals"; New-Item -ItemType Directory -Path (Join-Path $dir "com.streakboom.releasecheck") -Force | Out-Null; Set-Content (Join-Path $dir "com.streakboom.releasecheck\pet.json") "{}"
$lock = Join-Path $dir "live.lock"; $lease = New-LiveLease $lock "dry" "V-255" "dry" 30
$common = @("-LockFile", $lock, "-Exe", "C:\dry\x.exe", "-RealData", (Join-Path $dir "real"))
$out = & powershell -NoProfile -ExecutionPolicy Bypass -File $run -Lease $lease @common -Root (Join-Path $dir "r1") -Data (Join-Path $dir "com.streakboom.releasecheck") -Dry 2>&1
Check ($LASTEXITCODE -eq 2 -and ($out -join " ") -match 'no -NoProviderBy Gate') "refused: no provider guarantee given"
$out = & powershell -NoProfile -ExecutionPolicy Bypass -File $run -Lease $lease @common -Root (Join-Path $dir "r2") -Data (Join-Path $dir "com.streakboom.releasecheck") -NoProviderBy Gate -Dry 2>&1
Check ($LASTEXITCODE -eq 2 -and ($out -join " ") -match 'not made by this check' -and (Test-Path (Join-Path $dir "com.streakboom.releasecheck\pet.json"))) "refused: a data folder this check did not make is left as it was"
$out = & powershell -NoProfile -ExecutionPolicy Bypass -File $run -Lease "wrong" @common -Root (Join-Path $dir "r3") -Data (Join-Path $dir "x") -NoProviderBy Gate -Dry 2>&1
Check ($LASTEXITCODE -eq 2 -and ($out -join " ") -match 'another lease') "refused: a lease that is not the lock's"
$out = & powershell -NoProfile -ExecutionPolicy Bypass -File $run -Lease $lease -LockFile $lock -Exe "C:\dry\x.exe" -RealData (Join-Path $dir "y") -Root (Join-Path $dir "r4") -Data (Join-Path $dir "y") -NoProviderBy Gate -Dry 2>&1
Check ($LASTEXITCODE -eq 2 -and ($out -join " ") -match 'one of the real data folders') "refused: a data folder that is a real data folder"
$out = & powershell -NoProfile -ExecutionPolicy Bypass -File $run -Lease $lease @common -Root (Join-Path $dir "r5") -Data "$env:APPDATA\com.streakboom.app" -NoProviderBy Gate 2>&1
Check ($LASTEXITCODE -eq 2 -and ($out -join " ") -match "com.streakboom.releasecheck's own") "refused live: the installed Peak's data folder"
$out = & powershell -NoProfile -ExecutionPolicy Bypass -File $run -Lease $lease @common -Root (Join-Path $dir "r6") -NoProviderBy Gate 2>&1
Check ($LASTEXITCODE -eq 2 -and ($out -join " ") -match 'no build at') "refused live: no build at the path (the identity check comes first)"

"$($script:n - $script:bad) ok, $script:bad FAIL; scratch $Scratch"
if (-not $KeepScratch -and -not $script:bad) { Remove-Item -LiteralPath $Scratch -Recurse -Force -ErrorAction SilentlyContinue }
exit $(if ($script:bad) { 1 } else { 0 })
