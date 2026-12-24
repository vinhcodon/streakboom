# The warm-up of a launch in perf-run.ps1 (C1 on #9, 2026-12-25). A live run sleeps the scenario's warm-up and then checks once for the start line, exactly as
# before. A dry run sleeps the same scaled warm-up and then keeps looking for the line until a floor of $script:DryWarmupFloorMs from the launch: the stand-in
# is a PowerShell process whose cold start took more than 3 s three times, which voided the run. A line that never comes still ends in a VOID, at the floor.
$script:DryWarmupFloorMs = 10000

# Returns sleepMs (the fixed sleep after the launch, both kinds) and lookMs (how long after the launch the start line may still come).
function Get-WarmupPlan([double]$WarmupSec, [double]$TimeScale, [switch]$Dry) {
  $sleep = [int]($WarmupSec * 1000 * $TimeScale)
  $look = if ($Dry) { [math]::Max($sleep, $script:DryWarmupFloorMs) } else { $sleep }
  [pscustomobject]@{ sleepMs = $sleep; lookMs = [int]$look }
}
