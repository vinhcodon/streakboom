# The probes of the release-identifier check (ADR-0205 point 5, V-255; scripts/windows/release-check.ps1). Dot-source this file. Each probe only reads, except
# Test-HotkeyFree, which registers a combination for this script's own thread and unregisters it at once. None reads the key store, and none opens a file of
# the installed Peak's data (Get-FolderPrint lists names, sizes and times only).

# The duo's developer files (duo.rs): a release must not read or remove the command file, and must write none of the others.
$script:DuoDevFiles = @("duo-log.txt", "duo-dump.txt", "duo-cmd-result.txt")

function Get-DevFileState([string]$Data) {
  $cmd = Join-Path $Data "duo-cmd.txt"
  [pscustomobject]@{
    cmdPresent = (Test-Path -LiteralPath $cmd)
    cmdHash    = $(if (Test-Path -LiteralPath $cmd) { (Get-FileHash -LiteralPath $cmd -Algorithm SHA256).Hash } else { "" })
    written    = @($script:DuoDevFiles | Where-Object { Test-Path -LiteralPath (Join-Path $Data $_) })
  }
}

if (-not ("ReleaseProbe.Hotkey" -as [type])) {
  Add-Type -Namespace ReleaseProbe -Name Hotkey -MemberDefinition @'
[DllImport("user32.dll", SetLastError = true)] public static extern bool RegisterHotKey(IntPtr hWnd, int id, uint fsModifiers, uint vk);
[DllImport("user32.dll", SetLastError = true)] public static extern bool UnregisterHotKey(IntPtr hWnd, int id);
'@
}
# The experiment's two default combinations (duo_keys.rs): Ctrl+Alt+P and Ctrl+Alt+Shift+P. MOD_ALT 1, MOD_CONTROL 2, MOD_SHIFT 4, MOD_NOREPEAT 0x4000; P is 0x50.
$script:DuoHotkeys = @(@{ name = "Ctrl+Alt+P"; mods = 0x4003; vk = 0x50 }, @{ name = "Ctrl+Alt+Shift+P"; mods = 0x4007; vk = 0x50 })

# True when nobody holds the combination: this thread could register it (and released it again at once). False when another program holds it.
function Test-HotkeyFree([uint32]$Mods, [uint32]$Vk) {
  $id = 0x5B00 + ($Mods -band 0xFF)
  $ok = [ReleaseProbe.Hotkey]::RegisterHotKey([IntPtr]::Zero, $id, $Mods, $Vk)
  if ($ok) { [void][ReleaseProbe.Hotkey]::UnregisterHotKey([IntPtr]::Zero, $id) }
  $ok
}
function Get-HotkeysHeld { @($script:DuoHotkeys | Where-Object { -not (Test-HotkeyFree $_.mods $_.vk) } | ForEach-Object { $_.name }) }

# TCP connections owned by the given processes to an address that is not this machine's loopback (C1 c1-c3-live-68, point 2). A provider request goes out from
# the main process (ureq, in brain.rs); WebView2 runs in its own processes, which are not passed here. The table is read with GetExtendedTcpTable (IPv4 and
# IPv6, with the owning process), about a millisecond a read, so the watch samples every 50 ms. A connection that opens and closes between two samples is still
# missed: the watch is a second line, and the guarantee is the provider guard. -DryFile: lines "pid,remote,port,state" replace the table.
if (-not ("ReleaseProbe.Tcp" -as [type])) {
  Add-Type -TypeDefinition @'
using System; using System.Collections.Generic; using System.Net; using System.Runtime.InteropServices;
namespace ReleaseProbe {
  public static class Tcp {
    [DllImport("iphlpapi.dll", SetLastError = true)] static extern uint GetExtendedTcpTable(IntPtr t, ref int size, bool order, int af, int cls, int reserved);
    static readonly string[] States = { "", "Closed", "Listen", "SynSent", "SynReceived", "Established", "FinWait1", "FinWait2", "CloseWait", "Closing", "LastAck", "TimeWait", "DeleteTcb" };
    static int Port(int p) { return ((p & 0xFF) << 8) | ((p >> 8) & 0xFF); }
    // rows of { pid, remote address, remote port, state }; TCP_TABLE_OWNER_PID_ALL = 5
    public static List<string[]> Rows() {
      var o = new List<string[]>();
      foreach (int af in new[] { 2, 23 }) {
        int size = 0; GetExtendedTcpTable(IntPtr.Zero, ref size, false, af, 5, 0);
        size += 8192; IntPtr buf = Marshal.AllocHGlobal(size);
        try {
          uint r = GetExtendedTcpTable(buf, ref size, false, af, 5, 0);
          if (r != 0) throw new Exception("GetExtendedTcpTable failed: " + r);
          int n = Marshal.ReadInt32(buf); IntPtr row = buf + 4;
          for (int i = 0; i < n; i++) {
            if (af == 2) { // MIB_TCPROW_OWNER_PID: state, local addr, local port, remote addr, remote port, pid (6 x 4 bytes)
              int st = Marshal.ReadInt32(row), ra = Marshal.ReadInt32(row + 12), rp = Marshal.ReadInt32(row + 16), pid = Marshal.ReadInt32(row + 20);
              o.Add(new[] { pid.ToString(), new IPAddress(BitConverter.GetBytes(ra)).ToString(), Port(rp).ToString(), st < States.Length ? States[st] : "?" });
              row += 24;
            } else { // MIB_TCP6ROW_OWNER_PID: local addr 16, scope 4, port 4, remote addr 16, scope 4, port 4, state 4, pid 4 (56 bytes)
              byte[] a = new byte[16]; Marshal.Copy(row + 24, a, 0, 16);
              int rp = Marshal.ReadInt32(row + 44), st = Marshal.ReadInt32(row + 48), pid = Marshal.ReadInt32(row + 52);
              o.Add(new[] { pid.ToString(), new IPAddress(a).ToString(), Port(rp).ToString(), st < States.Length ? States[st] : "?" });
              row += 56;
            }
          }
        } finally { Marshal.FreeHGlobal(buf); }
      }
      return o;
    }
  }
}
'@
}
function Test-Loopback([string]$Address) { $Address -match '^(127\.|::1$|0\.0\.0\.0$|::$|::ffff:127\.)' }
function Get-RemoteConnections([int[]]$Pids, [string]$DryFile = "") {
  $rows = if ($DryFile) {
    if (Test-Path -LiteralPath $DryFile) { @(Get-Content -LiteralPath $DryFile | Where-Object { $_ } | ForEach-Object { , ([string[]]($_ -split ',')) }) } else { @() }
  } else { @([ReleaseProbe.Tcp]::Rows()) }
  @($rows | Where-Object { $Pids -contains [int]$_[0] -and $_[3] -notin @("Listen", "Closed", "") -and -not (Test-Loopback $_[1]) } | ForEach-Object { "{0}:{1} {2}" -f $_[1], $_[2], $_[3] })
}

# The app's real data folders (C1 c1-c3-live-68, point 4): names, sizes and write times only, never opened. A run fails if any of them changes.
function Get-FolderPrint([string[]]$Folders) {
  @(foreach ($f in $Folders) {
    if (-not (Test-Path -LiteralPath $f)) { "$f|absent"; continue }
    Get-ChildItem -LiteralPath $f -Recurse -Force -File -ErrorAction SilentlyContinue | Sort-Object FullName | ForEach-Object { "{0}|{1}|{2}" -f $_.FullName, $_.Length, $_.LastWriteTimeUtc.Ticks }
  })
}
function Compare-FolderPrint([string[]]$Before, [string[]]$After) {
  @(Compare-Object -ReferenceObject @($Before + "") -DifferenceObject @($After + "") | ForEach-Object { "{0} {1}" -f $(if ($_.SideIndicator -eq "=>") { "now" } else { "was" }), $_.InputObject })
}

# The no-provider guarantee (the coordinator's choice, 2026-12-25): the build's commit contains the commit that makes the provider guard refuse the releasecheck
# identifier. The checked build therefore differs from the release in that one refusal.
function Test-GateInBuild([string]$Repo, [string]$GateCommit, [string]$BuildCommit) {
  if (-not $GateCommit -or -not $BuildCommit) { return $false }
  & git -C $Repo merge-base --is-ancestor $GateCommit $BuildCommit 2>$null
  $LASTEXITCODE -eq 0
}
