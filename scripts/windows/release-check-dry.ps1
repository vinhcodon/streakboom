# Dry suite of release-check.ps1 (ADR-0205 point 5, V-255): offline, on release-standin.ps1 in scratch folders with a scratch lock; no Streakboom program,
# no window touched, no network. The clean stand-in must pass every check; each fault must fail exactly its own check; the refusals must refuse before
# anything starts. Prints "ok"/"FAIL" per check and exits 1 on any FAIL.
param([double]$RunSec = 3, [switch]$KeepScratch, [string]$Scratch = (Join-Path $env:TEMP ("release-dry-" + (Get-Date -Format "yyyyMMdd-HHmmss"))))
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $here "live-lock.ps1")
. (Join-Path $here "lib\release-probe.ps1")
$run = Join-Path $here "release-check.ps1"
New-Item -ItemType Directory -Path $Scratch -Force | Out-Null
$script:bad = 0; $script:n = 0
function Check([bool]$Ok, [string]$What) { $script:n++; if ($Ok) { "ok   $What" } else { $script:bad++; "FAIL $What" } }

function Invoke-Check([string]$Name, [string[]]$Extra, [string[]]$Cases = @("plain")) {
  $dir = Join-Path $Scratch $Name; New-Item -ItemType Directory -Path $dir -Force | Out-Null
  $lock = Join-Path $dir "live.lock"; $lease = New-LiveLease $lock "dry" "V-255" "release check dry" 30
  $root = Join-Path $dir "run"; $data = Join-Path $dir "com.streakboom.releasecheck"
  $out = & powershell -NoProfile -ExecutionPolicy Bypass -File $run -Lease $lease -LockFile $lock -Exe "C:\dry\streakboom.exe" -Root $root -Data $data -RunSec $RunSec -Cases ($Cases -join ",") -Dry @Extra 2>&1
  [pscustomobject]@{ code = $LASTEXITCODE; out = ($out -join "`n"); root = $root; data = $data; lock = $lock
    rows = $(if (Test-Path (Join-Path $root "results.csv")) { @(Import-Csv (Join-Path $root "results.csv")) } else { @() }) }
}
function Fails($r) { @($r.rows | Where-Object { $_.outcome -eq "FAIL" } | ForEach-Object { "$($_.case)/$($_.check)" }) }

if (@(Get-HotkeysHeld).Count) { "VOID: Ctrl+Alt+P or Ctrl+Alt+Shift+P is held by another program on this machine; the shortcut checks cannot run"; exit 2 }

# 1. the clean stand-in, all four cases
$r = Invoke-Check "clean" @("-NoProviderBy", "Gate") @("plain", "flags", "upgrade-0.10.0", "upgrade-0.11.11")
Check ($r.code -eq 0 -and $r.rows.Count -eq 24 -and @(Fails $r).Count -eq 0) "clean: all four cases pass every check (24 rows, exit 0); got exit $($r.code), $($r.rows.Count) rows, fails: $((Fails $r) -join ' ')"
Check (-not (Test-Path $r.data) -and -not (Test-Path $r.lock)) "clean: the data folder is removed and the scratch lock released"
$rt = Get-Content (Join-Path $r.root "runner.txt") -Raw
Check ($rt -match 'case flags: env \[STREAKBOOM_DUO_FAKE=1 STREAKBOOM_DUO_NOBRAIN=1 STREAKBOOM_TEST_NO_BRAIN=1\]' -and $rt -match 'case plain: env \[\]') "clean: the flags case has the three variables and the plain case none"
Check ((Test-Path (Join-Path $r.root "upgrade-0.11.11-pet.json")) -and ((Get-Content (Join-Path $r.root "upgrade-0.11.11-pet.json") -Raw) -match 'standinAdded')) "clean: the upgrade case keeps the file the program wrote back"

# 2. each fault fails its own check, and only that one
$faults = [ordered]@{
  "readcmd" = @("plain", "plain/cmd file kept"); "log" = @("flags", "flags/no dev files"); "dump" = @("plain", "plain/no dev files"); "result" = @("flags", "flags/no dev files")
  "hotkey" = @("plain", "plain/no shortcut"); "lose" = @("upgrade-0.11.11", "upgrade-0.11.11/pet kept"); "reset" = @("upgrade-0.10.0", "upgrade-0.10.0/pet kept")
}
foreach ($f in $faults.Keys) {
  $case = $faults[$f][0]
  $r = Invoke-Check "fault-$f" @("-NoProviderBy", "Gate", "-Fault", $f, "-FaultCase", $case) @($case)
  $fl = @(Fails $r)
  Check ($r.code -eq 1 -and $fl.Count -eq 1 -and $fl[0] -eq $faults[$f][1]) "fault ${f}: only '$($faults[$f][1])' fails (exit 1); got exit $($r.code), fails: $($fl -join ' ')"
}
$cf = Join-Path $Scratch "conn.txt"; "0,142.250.1.1,443,Established" | Set-Content $cf
$r = Invoke-Check "fault-conn" @("-NoProviderBy", "Firewall", "-Fault", "none", "-FaultCase", "plain", "-DryConnections", $cf) @("plain")
# the stand-in's pid is not known beforehand: the dry table's pid 0 never matches, so this case checks the opposite, then a table with the real pid follows
Check ($r.code -eq 0) "a connection of another process is not counted; got exit $($r.code)"
Check ((Get-RemoteConnections @(4242) $cf).Count -eq 0 -and (@(Get-RemoteConnections @(0) $cf)).Count -eq 1) "the connection probe counts only the given processes"
"0,127.0.0.1,443,Established`n0,::1,443,Established`n0,10.0.0.5,80,Listen" | Set-Content $cf
Check ((@(Get-RemoteConnections @(0) $cf)).Count -eq 0) "loopback and listening sockets are not remote connections"

# 3. refusals, before anything starts
$r = Invoke-Check "noguard" @() @("plain")
Check ($r.code -eq 2 -and $r.out -match 'no -NoProviderBy' -and -not (Test-Path $r.data)) "refused: no no-provider guarantee given"
$r = Invoke-Check "hotkeytaken" @("-NoProviderBy", "Gate", "-DryHotkeyTaken") @("plain")
Check ($r.code -eq 2 -and $r.out -match 'already holds' -and -not (Test-Path $r.data)) "refused: a shortcut already held by another program"
$dir = Join-Path $Scratch "notseeded"; New-Item -ItemType Directory -Path (Join-Path $dir "com.streakboom.releasecheck") -Force | Out-Null; Set-Content (Join-Path $dir "com.streakboom.releasecheck\pet.json") "{}"
$lock = Join-Path $dir "live.lock"; $lease = New-LiveLease $lock "dry" "V-255" "dry" 30
$out = & powershell -NoProfile -ExecutionPolicy Bypass -File $run -Lease $lease -LockFile $lock -Exe "C:\dry\x.exe" -Root (Join-Path $dir "run") -Data (Join-Path $dir "com.streakboom.releasecheck") -NoProviderBy Gate -Dry 2>&1
Check ($LASTEXITCODE -eq 2 -and ($out -join " ") -match 'not made by this check' -and (Test-Path (Join-Path $dir "com.streakboom.releasecheck\pet.json"))) "refused: a data folder this check did not make is left as it was"
$out = & powershell -NoProfile -ExecutionPolicy Bypass -File $run -Lease "wrong" -LockFile $lock -Exe "C:\dry\x.exe" -Root (Join-Path $dir "run2") -Data (Join-Path $dir "x") -NoProviderBy Gate -Dry 2>&1
Check ($LASTEXITCODE -eq 2 -and ($out -join " ") -match 'another lease') "refused: a lease that is not the lock's"
# the live path's own refusals (no -Dry), on names only: nothing is started because each fails before the program step
$out = & powershell -NoProfile -ExecutionPolicy Bypass -File $run -Lease $lease -LockFile $lock -Exe "C:\dry\x.exe" -Root (Join-Path $dir "run3") -Data "$env:APPDATA\com.streakboom.app" -NoProviderBy Gate 2>&1
Check ($LASTEXITCODE -eq 2 -and ($out -join " ") -match "com.streakboom.releasecheck's own") "refused live: the installed Peak's data folder"
$out = & powershell -NoProfile -ExecutionPolicy Bypass -File $run -Lease $lease -LockFile $lock -Exe "C:\dry\x.exe" -Root (Join-Path $dir "run4") -NoProviderBy Gate 2>&1
Check ($LASTEXITCODE -eq 2 -and ($out -join " ") -match 'no build at') "refused live: no build at the path (the identity check runs before the guarantee)"

"$($script:n - $script:bad) ok, $script:bad FAIL; scratch $Scratch"
if (-not $KeepScratch -and -not $script:bad) { Remove-Item -LiteralPath $Scratch -Recurse -Force -ErrorAction SilentlyContinue }
exit $(if ($script:bad) { 1 } else { 0 })
