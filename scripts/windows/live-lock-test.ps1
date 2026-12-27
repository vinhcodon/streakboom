# Harmless proof of the live-test lock helper (ADR-0190 section 6): atomic acquisition, refusal when held, refusal when missing/invalid/expired/too long/other lease,
# owner-safe release, and that duo-t3b1.ps1 refuses a live start without the exact lease. Uses a scratch lock file only; starts no program, sends no input, touches no app data.
# Exit 0 all pass, 1 a failure.
param([string]$Scratch = "")
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $here "live-lock.ps1")
if (-not $Scratch) { $Scratch = Join-Path ([System.IO.Path]::GetTempPath()) ("live-lock-test-" + [guid]::NewGuid().ToString("N")) }
New-Item -ItemType Directory -Force $Scratch | Out-Null
$lock = Join-Path $Scratch "streakboom-live.lock"
$fails = 0
function Check([bool]$ok, [string]$t) { if ($ok) { Write-Host "PASS $t" } else { Write-Host "FAIL $t"; $script:fails++ } }
function Refuses([scriptblock]$b) { try { & $b | Out-Null; $false } catch { $_.Exception.Message -like "VOID:*" } }
function Put([hashtable]$h) { ($h | ConvertTo-Json) | Set-Content -LiteralPath $lock -Encoding utf8 }
function Now { [DateTimeOffset]::UtcNow }

Check (Refuses { Assert-LiveLease $lock "x" }) "missing lock: refused"
$a = New-LiveLease $lock "C2" "#28" "test" 60
Check ($a -and (Test-Path $lock)) "acquired when free"
$b = New-LiveLease $lock "other" "#99" "test" 60
Check ($null -eq $b) "second acquisition refused while held (create-new)"
Check ((Get-LiveLock $lock).id -eq $a) "the file still holds the first lease"
Check ($null -ne (Assert-LiveLease $lock $a 30)) "the exact lease is accepted"
Check (Refuses { Assert-LiveLease $lock "not-mine" }) "held by another lease: refused"
Check (Refuses { Assert-LiveLease $lock "" }) "no lease id given: refused"
Check (Refuses { Assert-LiveLease $lock $a 90 }) "lease with less time than the run needs: refused"
Check (-not (Remove-LiveLease $lock "not-mine") -and (Test-Path $lock)) "release by another lease: lock stays"
Check ((Remove-LiveLease $lock $a) -and -not (Test-Path $lock)) "release by the owner removes it"
Check (-not (Remove-LiveLease $lock $a)) "release when missing: reports false"

"{ not json" | Set-Content -LiteralPath $lock -Encoding ascii
Check (Refuses { Assert-LiveLease $lock "x" }) "invalid JSON: refused"
Check (-not (Remove-LiveLease $lock "x") -and (Test-Path $lock)) "invalid lock is not removed by a release"
Put @{ lease = "e1"; owner = "C2"; ticket = "#28"; purpose = "t"; started = (Now).AddMinutes(-100).ToString("o"); expires = (Now).AddMinutes(-10).ToString("o") }
Check (Refuses { Assert-LiveLease $lock "e1" }) "expired lease: refused"
Check ((Get-LiveLock $lock).id -eq "e1" -and (Test-Path $lock)) "an expired lock is left for the coordinator (never taken over)"
Put @{ lease = "l1"; owner = "C2"; ticket = "#28"; purpose = "t"; started = (Now).ToString("o"); expires = (Now).AddMinutes(200).ToString("o") }
Check (Refuses { Assert-LiveLease $lock "l1" }) "longer than 90 minutes: refused"
Put @{ lease = "t1"; owner = "C2"; ticket = "#28"; purpose = "t"; started = (Now).ToString("o"); expires = "yesterday-ish" }
Check (Refuses { Assert-LiveLease $lock "t1" }) "bad time: refused"
Put @{ owner = "C2"; started = (Now).ToString("o"); expires = (Now).AddMinutes(30).ToString("o") }
Check (Refuses { Assert-LiveLease $lock "x" }) "no lease id field: refused"
Put @{ leaseId = "alt"; owner = "C2"; ticket = "#28"; purpose = "t"; started = (Now).ToString("o"); expires = (Now).AddMinutes(30).ToString("o") }
Check ($null -ne (Assert-LiveLease $lock "alt")) "the field name leaseId is read too"
Remove-Item $lock -Force

# the harness: a live start (no -Dry) without the exact lease must stop before any program, input or data use
$h = Join-Path $here "duo-t3b1.ps1"
$out = Join-Path $Scratch "h-out"; $data = Join-Path $Scratch "h-data"; New-Item -ItemType Directory -Force $data | Out-Null; "{}" | Set-Content (Join-Path $data "pet.json")
$fake = Join-Path $Scratch "fake.exe"; "x" | Set-Content $fake
function Harness([string]$lease) { & powershell -NoProfile -ExecutionPolicy Bypass -File $h -Exe $fake -Out $out -Data $data -LockFile $lock -Lease $lease *> $null; $LASTEXITCODE }
Check ((Harness "none") -eq 2) "harness, no lock file: VOID (exit 2)"
& powershell -NoProfile -ExecutionPolicy Bypass -File $h -Exe $fake -Out $out -Data $data -LockFile $lock *> $null
Check ($LASTEXITCODE -eq 2) "harness, no lease given: VOID (exit 2)"
$c = New-LiveLease $lock "C2" "#28" "test" 60
Check ((Harness "other") -eq 2) "harness, lock held by another lease: VOID (exit 2)"
Check ((Test-Path $lock) -and (Get-LiveLock $lock).id -eq $c) "harness left the lock as it was"
Check (-not (Test-Path (Join-Path $data "duo-log.txt"))) "harness touched no program data"
Remove-LiveLease $lock $c | Out-Null
Remove-Item $Scratch -Recurse -Force -ErrorAction SilentlyContinue
if ($fails) { Write-Host "$fails failed"; exit 1 } else { Write-Host "all passed"; exit 0 }
