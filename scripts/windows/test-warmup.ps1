# Checks for lib\warmup.ps1: the live warm-up is unchanged, the dry one has a floor. Pure arithmetic: starts nothing, needs no lock.
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\windows\test-warmup.ps1
$ErrorActionPreference = "Stop"
. (Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) "lib\warmup.ps1")
$fail = 0
function Check($ok, $what) { if ($ok) { "ok   $what" } else { "FAIL $what"; $script:fail++ } }
$live = Get-WarmupPlan 30 1
Check ($live.sleepMs -eq 30000 -and $live.lookMs -eq 30000) "live: the warm-up is the scenario's, one check at its end, exactly as before ($($live.sleepMs), $($live.lookMs))"
$liveShort = Get-WarmupPlan 3 1
Check ($liveShort.lookMs -eq 3000) "live: no floor, even for a warm-up under 10 s"
$dry = Get-WarmupPlan 30 0.1 -Dry
Check ($dry.sleepMs -eq 3000 -and $dry.lookMs -eq 10000) "dry at 0.1: sleeps 3 s, then looks for the line up to 10 s after the launch"
$dryLong = Get-WarmupPlan 30 1 -Dry
Check ($dryLong.sleepMs -eq 30000 -and $dryLong.lookMs -eq 30000) "dry at 1: a warm-up longer than the floor is kept as it is"
Check ((Get-WarmupPlan 30 0.1).lookMs -eq 3000) "the floor needs -Dry: a scaled run without it has none"
if ($fail) { "$fail check(s) FAILED"; exit 1 } else { "all checks passed" }
