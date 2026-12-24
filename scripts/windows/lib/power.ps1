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
