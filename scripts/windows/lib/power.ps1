# The power state of the machine for perf-run.ps1 (C1 on #9, after T5 segment 1 changed from battery to AC in the middle): the source (AC, battery
# or unknown) and the active power plan's GUID, read with no process start so it can be read at every sample. Read-only.
# A dry run reads a file instead ("<source>|<plan>", -DryPower), so the suite can start on battery or change the source in the middle; a dry run
# without one is "AC|dry".
if (-not ("PerfPower" -as [type])) {
  Add-Type @'
using System; using System.Runtime.InteropServices;
public static class PerfPower {
  [StructLayout(LayoutKind.Sequential)] struct POWER { public byte AC, Battery, BatteryLife, Saver; public int LifeTime, FullLifeTime; }
  [DllImport("kernel32.dll")] static extern bool GetSystemPowerStatus(out POWER p);
  [DllImport("powrprof.dll")] static extern uint PowerGetActiveScheme(IntPtr root, out IntPtr guid);
  [DllImport("kernel32.dll")] static extern IntPtr LocalFree(IntPtr p);
  public static string Source() { POWER p; if (!GetSystemPowerStatus(out p)) return "unknown"; return p.AC == 1 ? "AC" : p.AC == 0 ? "battery" : "unknown"; }
  public static string Plan() {
    IntPtr g; if (PowerGetActiveScheme(IntPtr.Zero, out g) != 0) return "unknown";
    try { return ((Guid)Marshal.PtrToStructure(g, typeof(Guid))).ToString(); } finally { LocalFree(g); }
  }
}
'@
}

function Get-PowerNow([string]$DryPower = "", [switch]$Dry) {
  if ($Dry) {
    if ($DryPower -and (Test-Path -LiteralPath $DryPower)) {
      $v = ((Get-Content -Raw -LiteralPath $DryPower) -replace '\s', '') -split '\|', 2
      return [pscustomobject]@{ source = $v[0]; plan = $(if ($v.Count -gt 1 -and $v[1]) { $v[1] } else { "dry" }) }
    }
    return [pscustomobject]@{ source = "AC"; plan = "dry" }
  }
  [pscustomobject]@{ source = [PerfPower]::Source(); plan = [PerfPower]::Plan() }
}

# a live start (and a dry one, on its file) on anything but AC is refused unless battery is wanted; unknown counts as not AC
function Assert-PowerForStart($Power, [switch]$AllowBattery) {
  if ($Power.source -eq "AC") { return }
  if ($Power.source -eq "battery" -and $AllowBattery) { return }
  throw "the machine is on $($Power.source) power: a run starts on AC only, or with -AllowBattery when battery is what is measured (C1 on #9). Refused, nothing was written and the lease was not used"
}

# Codex on #9 (00146c3): the System log's power events over the session (Kernel-Power 105 power source, 42 sleep, 107 resume, 131 firmware power state,
# Power-Troubleshooter 1 woke), read once at the end, so a change and its recovery between two samples, or in a warm-up, is not missed. Read-only.
function Get-PowerEvents([datetime]$From, [datetime]$To) {
  $ids = @{ "Microsoft-Windows-Kernel-Power" = @(105, 42, 107, 131); "Microsoft-Windows-Power-Troubleshooter" = @(1) }
  try { $all = @(Get-WinEvent -FilterHashtable @{ LogName = "System"; ProviderName = @($ids.Keys); StartTime = $From; EndTime = $To } -ErrorAction Stop) }
  catch { if ($_.FullyQualifiedErrorId -match "NoMatchingEventsFound") { $all = @() } else { throw } }
  @($all | Where-Object { $ids[$_.ProviderName] -contains $_.Id } | Sort-Object TimeCreated | ForEach-Object {
    $d = ""
    if ($_.Id -eq 105) { $ac = (([xml]$_.ToXml()).Event.EventData.Data | Where-Object { $_.Name -eq "AcOnline" }).'#text'; if ($ac) { $d = "AcOnline=$ac" } }
    [pscustomobject]@{ t_ms = ([DateTimeOffset]$_.TimeCreated).ToUnixTimeMilliseconds(); provider = $_.ProviderName; id = $_.Id; detail = $d }
  })
}
# Writes power-events.csv and power-log.json (status read, unreadable or dry) into the run folder and returns the line for runner.txt. A dry run reads a
# file of events instead (-DryPowerEvents, the same columns), or none: then the status is "dry" and the session's power is unverified.
function Write-PowerLog([string]$Root, [datetime]$From, [datetime]$To, [switch]$Dry, [string]$DryPowerEvents = "") {
  $status = "read"; $reason = ""; $rows = @()
  if ($Dry) {
    if ($DryPowerEvents -and (Test-Path -LiteralPath $DryPowerEvents)) { $rows = @(Import-Csv -LiteralPath $DryPowerEvents) }
    elseif ($DryPowerEvents) { $status = "unreadable"; $reason = "the dry events file $DryPowerEvents is missing" }
    else { $status = "dry" }
  } else { try { $rows = @(Get-PowerEvents $From $To) } catch { $status = "unreadable"; $reason = $_.Exception.Message } }
  $csv = Join-Path $Root "power-events.csv"
  "t_ms,provider,id,detail" | Set-Content -Encoding ascii $csv
  foreach ($r in $rows) { "$($r.t_ms),$($r.provider),$($r.id),$($r.detail)" | Add-Content -Encoding ascii $csv }
  [ordered]@{ status = $status; reason = $reason; from = $From.ToString("o"); to = $To.ToString("o"); events = $rows.Count } | ConvertTo-Json | Set-Content -Encoding utf8 (Join-Path $Root "power-log.json")
  "power log: $status$(if ($reason) { " ($reason)" }), $($rows.Count) event(s) from $($From.ToString('HH:mm:ss')) to $($To.ToString('HH:mm:ss'))"
}
