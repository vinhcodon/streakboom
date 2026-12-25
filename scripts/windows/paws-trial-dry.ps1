# Offline test of what stands around the Paws real-model trial: the path guard, the record of the backup, and the runner's restore after an early end, on scratch
# folders with a scratch lock and a hidden stand-in process. No Streakboom program, no window, no key, no request, no app data. Exit 0 all pass, 1 a failure.
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $here "live-lock.ps1"); . (Join-Path $here "lib\path-guard.ps1"); . (Join-Path $here "lib\run-backup.ps1"); . (Join-Path $here "paws-trial-lib.ps1")
$scratch = Join-Path ([IO.Path]::GetTempPath()) ("trial-dry-" + [guid]::NewGuid().ToString("N")); New-Item -ItemType Directory $scratch | Out-Null
$fails = 0; $n = 0; $lock = Join-Path $scratch "lock.json"
function T([bool]$ok, [string]$what) { $script:n++; if (-not $ok) { $script:fails++; Write-Host "FAIL  $what" } else { Write-Host "PASS  $what" } }
function Throws([string]$pattern, [scriptblock]$do, [string]$what) { $m = ""; try { & $do } catch { $m = $_.Exception.Message }; T ($m -match $pattern) "refused: $what ($m)" }
function Fresh([string]$name) {
  $d = Join-Path $scratch $name; New-Item -ItemType Directory "$d\data\sub" | Out-Null; Set-Content "$d\data\pet.json" "before" -Encoding ascii; Set-Content "$d\data\sub\x.txt" "x" -Encoding ascii
  Set-Content "$d\data\hidden.txt" "h" -Encoding ascii; (Get-Item "$d\data\hidden.txt").Attributes = "Hidden"; (New-Item -ItemType Directory "$d\data\hiddenfolder").Attributes = "Hidden, Directory"; Set-Content "$d\data\hiddenfolder\y.txt" "y" -Encoding ascii
  $now = [DateTimeOffset]::UtcNow; @{ lease = "L-$name"; owner = "dry"; started = $now.ToString("o"); expires = $now.AddMinutes(60).ToString("o") } | ConvertTo-Json | Set-Content $lock -Encoding ascii
  $d
}
function Run-Runner([string]$d, [string]$lease, [string]$root, [string]$filter = "no-such-program-*") {
  & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $here "run-t3b1.ps1") -Dry -Lease $lease -Exe none -Root $root -Data "$d\data" -LockFile $lock -Harness (Join-Path $here "trial-fakeharness.ps1") -ProcessFilter $filter *> "$d\console.txt"
  $LASTEXITCODE
}
$link = $null; $other = $null
try {
  $ErrorActionPreference = "Continue"
  # early end: the data comes back to the byte, whoever ended the child
  foreach ($c in "stopped", "left", "abort") {
    $d = Fresh $c; $before = Get-FolderHash "$d\data"; $env:STREAKBOOM_TRIAL_FAKE = $c
    $code = Run-Runner $d "L-$c" "$d\root"
    $child = if (Test-Path "$d\root\child.txt") { Get-Process -Id ([int](Get-Content "$d\root\child.txt")) -ErrorAction SilentlyContinue }
    T ($code -eq 2 -and (Get-FolderHash "$d\data") -eq $before -and (Get-Content "$d\data\hidden.txt" -Force) -eq "h" -and (Test-Path "$d\data\hiddenfolder\y.txt") -and -not $child -and -not (Test-Path "$d\root\backup") -and -not (Test-Path $lock) -and (Test-Path "$d\root\backup.json")) "ended early ($c): exit $code, data restored with its hidden file and folder, no child left, lock released"
  }
  # what the real runner writes down is what a real run asks for afterwards; and one step short of it is not enough
  $d = Fresh "smokeok"; $env:STREAKBOOM_TRIAL_FAKE = "smokeok"; $code = Run-Runner $d "L-smokeok" "$d\root"
  $h = (Get-FileHash (Join-Path $here "trial-fakeharness.ps1") -Algorithm SHA256).Hash
  $m = ""; try { Assert-SmokeRun "$d\root\t3b1\run.json" "dry" "L" $h } catch { $m = $_.Exception.Message }; T ($code -eq 0 -and $m -eq "") "the record of a finished smoke run, as the runner writes it, is accepted: exit $code $m"
  Remove-Item "$d\root\done.txt"; $m = ""; try { Assert-SmokeRun "$d\root\t3b1\run.json" "dry" "L" $h } catch { $m = $_.Exception.Message }; T ($m -match "did not finish") "the same without done.txt is not"
  $d = Fresh "spoilt"; $env:STREAKBOOM_TRIAL_FAKE = "spoilt"; $code = Run-Runner $d "L-spoilt" "$d\root"
  T ($code -ne 0 -and (Test-Path "$d\root\backup") -and (Test-Path $lock) -and (Get-Content "$d\root\runner.txt" -Raw) -match "RESTORE MISMATCH" -and -not (Test-Path "$d\root\done.txt")) "a restore that differs in a hidden file only: exit $code, backup and lock kept"
  $h1 = Get-FolderHash "$scratch\stopped\data"; Set-Content "$scratch\stopped\data\hiddenfolder\y.txt" "z" -Encoding ascii; T ((Get-FolderHash "$scratch\stopped\data") -ne $h1) "the digest sees a change in a hidden folder"
  # a program that is not this run's is left alone: nothing is touched, backup and lock stay
  $copy = Join-Path $scratch "trialother.exe"; Copy-Item (Join-Path $env:SystemRoot "System32\ping.exe") $copy
  $other = Start-Process $copy -ArgumentList "-n", "90", "127.0.0.1" -WindowStyle Hidden -PassThru
  $d = Fresh "notstopped"; $env:STREAKBOOM_TRIAL_FAKE = "stopped"
  $code = Run-Runner $d "L-notstopped" "$d\root" "trialother*"
  T ($code -ne 0 -and -not $other.HasExited -and (Get-Content "$d\data\pet.json") -eq "changed" -and (Get-Content "$d\root\backup\pet.json") -eq "before" -and (Test-Path $lock)) "a program that could not be ended: exit $code, data untouched, backup and lock kept"
  $other.Kill(); $other.WaitForExit()
  # paths: refused before anything is written
  $d = Fresh "overlap"; $h = Get-FolderHash "$d\data"
  $code = Run-Runner $d "L-overlap" "$d\data\root"; T ($code -ne 0 -and (Get-FolderHash "$d\data") -eq $h -and (Test-Path $lock)) "the run's folder inside the data: exit $code, nothing written"
  $code = Run-Runner $d "L-overlap" $d; T ($code -ne 0 -and -not (Test-Path "$d\runner.txt") -and -not (Test-Path "$d\backup")) "the data inside the run's folder: exit $code, nothing written"
  $link = Join-Path $scratch "link"; $null = cmd /c mklink /J "$link" "$d"
  $code = Run-Runner $link "L-overlap" "$scratch\r1"; T ($code -ne 0 -and -not (Test-Path "$scratch\r1")) "a data folder below a junction: exit $code, nothing written"
  $code = Run-Runner $d "L-overlap" "$link\r2"; T ($code -ne 0 -and -not (Test-Path "$d\r2")) "a run's folder below a junction: exit $code, nothing written"
  # the folder the run writes into: already there, or a junction to another place
  $else = Join-Path $scratch "elsewhere"; New-Item -ItemType Directory $else, "$d\r3", "$d\r4\t3b1" | Out-Null; $null = cmd /c mklink /J "$d\r3\t3b1" "$else"
  $code = Run-Runner $d "L-overlap" "$d\r3"; T ($code -ne 0 -and -not @(Get-ChildItem $else -Force).Count -and -not (Test-Path "$d\r3\runner.txt") -and (Test-Path $lock)) "the run's t3b1 is a junction: exit $code, nothing written there or beside it"
  $code = Run-Runner $d "L-overlap" "$d\r4"; T ($code -ne 0 -and -not (Test-Path "$d\r4\runner.txt")) "the run's t3b1 is already there: exit $code, nothing written"
  $harness = Join-Path $here "paws-trial.ps1"
  foreach ($o in "$d\r3\t3b1", "$d\r4\t3b1") { & powershell -NoProfile -ExecutionPolicy Bypass -File $harness -Mode smoke -Exe none -Out $o -Data "$d\data" -Lease "L-overlap" -LockFile $lock *> "$d\console.txt"
    T ($LASTEXITCODE -eq 2 -and -not @(Get-ChildItem $o -Force).Count -and (Get-Content "$d\console.txt" -Raw) -match "nothing was written") "the harness by itself, the same folder: exit $LASTEXITCODE, nothing written" }
  & powershell -NoProfile -ExecutionPolicy Bypass -File $harness -Mode real -Exe none -Out "$d\r5\t3b1" -Data "$d\data" -Lease "L-overlap" -LockFile $lock *> "$d\console.txt"; T ($LASTEXITCODE -eq 2 -and -not (Test-Path "$d\r5")) "a real run without Vinh's go: exit $LASTEXITCODE, nothing written"
  [IO.Directory]::Delete("$d\r3\t3b1") # the junction only
  # the record of the backup
  $ErrorActionPreference = "Stop"
  $d = Fresh "rec"; $root = "$d\root"; New-Item -ItemType Directory $root | Out-Null; Copy-Item "$d\data" "$root\backup" -Recurse
  Throws "no backup of this run" { Assert-BackupRecord $root "$d\data" "L" } "a folder called backup without a record"
  Write-BackupRecord $root "$d\data" "L"; $m = ""; try { Assert-BackupRecord $root "$d\data" "L" } catch { $m = $_.Exception.Message }; T ($m -eq "") "this run's own backup is accepted $m"
  Throws "another lease" { Assert-BackupRecord $root "$d\data" "L2" } "a backup of another lease"
  Throws "another lease" { Assert-BackupRecord $root "$d\data" "" } "no lease"
  Throws "another folder" { Assert-BackupRecord $root "$scratch\overlap\data" "L" } "a backup of another folder"
  Set-Content "$d\data\pet.json" "later" -Encoding ascii; Throws "changed since" { Assert-BackupRecord $root "$d\data" "L" } "data changed since the backup"; Set-Content "$d\data\pet.json" "before" -Encoding ascii
  Set-Content "$root\backup\new.txt" "x" -Encoding ascii; Throws "not as it was recorded" { Assert-BackupRecord $root "$d\data" "L" } "a backup changed since its record"
  Throws "does not match" { Write-BackupRecord $root "$d\data" "L" } "a record of a backup that is not the data"
} finally {
  Remove-Item Env:STREAKBOOM_TRIAL_FAKE -ErrorAction SilentlyContinue
  if ($other -and -not $other.HasExited) { $other.Kill(); [void]$other.WaitForExit(5000) }
  if ($link -and (Test-Path $link)) { [IO.Directory]::Delete($link) } # the junction only, never what it points to
  Remove-Item -LiteralPath $scratch -Recurse -Force -ErrorAction SilentlyContinue
}
Write-Host "$($n - $fails) of $n pass"; exit $(if ($fails) { 1 } else { 0 })
