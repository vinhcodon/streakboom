# Checks lib\proc-sample.ps1 on a harmless tree of PowerShell processes (not Streakboom, no lock needed): a parent starts two children
# that burn about 1.5 s of CPU each and exit; the job's counter must keep their CPU after they are gone, the samples must have followed
# them, and closing the job must end the tree. Run: powershell -NoProfile -File scripts\windows\test-proc-sample.ps1 (about 10 s).
. (Join-Path $PSScriptRoot "lib\proc-sample.ps1")
$fail = 0
function Check($name, $ok) { if ($ok) { "ok   $name" } else { "FAIL $name"; $script:fail++ } }

$ps = (Get-Command powershell.exe).Source
$burn = '$e=(Get-Date).AddMilliseconds(1500); while((Get-Date) -lt $e){}'
$child = "-NoProfile -Command `"$burn`""
$parentCmd = "`$a=Start-Process '$ps' -ArgumentList '$child' -PassThru -WindowStyle Hidden; `$b=Start-Process '$ps' -ArgumentList '$child' -PassThru -WindowStyle Hidden; Start-Sleep 6"
$enc = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($parentCmd))

$job = New-PerfJob
try {
  $root = Start-InPerfJob -Job $job -Exe $ps -Arguments "-NoProfile -WindowStyle Hidden -EncodedCommand $enc"
  Check "the program started in the job" ($root -gt 0)
  $members = New-Object 'System.Collections.Generic.HashSet[string]'
  $seen = @{}; $lastCpu = @{}; $inJob = @{}
  $end = (Get-Date).AddSeconds(5.5)
  while ((Get-Date) -lt $end) {
    foreach ($r in (Get-TreeSample -RootPid $root -Members $members -Job $job)) {
      $k = "$($r.pid)@$($r.start)"; $seen[$k] = $r.name; $lastCpu[$k] = $r.cpu_s; if ($r.in_job -ne "-1") { $inJob[$k] = $r.in_job }
    }
    Start-Sleep -Milliseconds 300
  }
  $acc = Get-PerfJobAccounting $job
  $children = @($seen.Keys | Where-Object { -not $_.StartsWith("$root@") })
  $childCpu = ($children | ForEach-Object { $lastCpu[$_] } | Measure-Object -Sum).Sum
  "  job: cpu $([math]::Round($acc.CpuS, 2)) s, processes total $($acc.Total), active $($acc.Active), exited $($acc.Exited); sampled children $($children.Count), their last-seen cpu $([math]::Round($childCpu, 2)) s"
  Check "both children were followed by the samples" ($children.Count -ge 2)
  Check "the children were in the job" (@($children | Where-Object { $inJob[$_] -eq "1" }).Count -ge 2)
  Check "the job counted the processes that exited" ($acc.Exited -ge 2)
  Check "the job's CPU includes the exited children (at least 2 s of the about 3 s burnt)" ($acc.CpuS -ge 2.0)
  Check "the job's CPU is not less than what the samples saw" ($acc.CpuS + 0.05 -ge $childCpu)
  Check "the root is still alive" ($acc.Active -ge 1)
} catch {
  "FAIL the check threw: $($_.Exception.Message)"; $fail++
} finally {
  Close-PerfJob $job
}
Start-Sleep -Milliseconds 500
Check "closing the job ended the tree" ($root -and -not (Get-Process -Id $root -ErrorAction SilentlyContinue))
# the stall guard (C1 on #9): the planned waits are allowed, more than 60 s beyond them is a stall
Check "no stall before the first sample" ((Get-StallMs 0 5000000 0) -eq 0)
Check "a 1 s sample gap is no stall" ((Get-StallMs 1000 2000 0) -eq 0)
Check "a 60 s settle wait plus 13 s of commands is no stall" ((Get-StallMs 1000 75000 60000) -eq 0)
Check "the 1732 s sleep of 2026-12-24 is a stall" ((Get-StallMs 1798126716502 1798128448583 0) -eq 1732081)
Check "61 s beyond the planned waits is a stall" ((Get-StallMs 1000 122000 60000) -eq 61000)
if ($fail -gt 0) { "$fail check(s) failed"; exit 1 } else { "all checks passed" }
