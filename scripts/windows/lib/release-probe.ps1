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
  $rows = New-Object System.Collections.ArrayList # filled row by row: PowerShell would flatten a single row into its fields
  if ($DryFile) { if (Test-Path -LiteralPath $DryFile) { foreach ($line in (Get-Content -LiteralPath $DryFile)) { if ($line) { [void]$rows.Add([string[]]($line -split ',')) } } } }
  else { foreach ($x in [ReleaseProbe.Tcp]::Rows()) { [void]$rows.Add($x) } }
  @($rows | Where-Object { $Pids -contains [int]$_[0] -and $_[3] -notin @("Listen", "Closed", "") -and -not (Test-Loopback $_[1]) } | ForEach-Object { "{0}:{1} {2}" -f $_[1], $_[2], $_[3] })
}

# The watch runs on its own thread (a runspace), so the invitation step can type while it samples. It records every sample's time; Stop-ConnWatch returns
# the connections seen, the number of samples and the largest gap, the gap from the program's start to the first sample and from the last sample to the stop
# included. -StallMs (dry only) makes it miss a stretch once, to show that a missed stretch is VOID.
# Start it before the program (no -ProcessId): the thread warms up and waits, and Set-ConnWatchTarget gives it the process and its start time, so the thread's
# own start-up is not counted as a gap of the watch.
function Start-ConnWatch([int]$ProcessId = 0, [DateTime]$StartUtc = [DateTime]::UtcNow, [string]$DryFile = "", [int]$EveryMs = 50, [int]$StallMs = 0) {
  $st = [hashtable]::Synchronized(@{ stop = $false; pid = $ProcessId; conns = (New-Object System.Collections.ArrayList); samples = 0; maxGap = 0.0; last = $StartUtc; error = "" })
  $ps = [PowerShell]::Create()
  [void]$ps.AddScript({
    param($st, $procId, $dryFile, $every, $stall)
    try {
      [void][ReleaseProbe.Tcp]::Rows() # warm up
      while ($st.pid -eq 0 -and -not $st.stop) { Start-Sleep -Milliseconds 5 }
      $procId = $st.pid
      $stalled = $false; $t0 = [DateTime]::UtcNow
      while (-not $st.stop) {
        $rows = New-Object System.Collections.ArrayList
        if ($dryFile) { if (Test-Path -LiteralPath $dryFile) { foreach ($line in (Get-Content -LiteralPath $dryFile)) { if ($line) { [void]$rows.Add([string[]]($line -split ',')) } } } }
        else { foreach ($x in [ReleaseProbe.Tcp]::Rows()) { [void]$rows.Add($x) } }
        foreach ($r in $rows) {
          if ([int]$r[0] -eq $procId -and $r[3] -notin @("Listen", "Closed", "") -and $r[1] -notmatch '^(127\.|::1$|0\.0\.0\.0$|::$|::ffff:127\.)') { [void]$st.conns.Add(("{0}:{1} {2}" -f $r[1], $r[2], $r[3])) }
        }
        $now = [DateTime]::UtcNow; $g = ($now - $st.last).TotalMilliseconds; if ($g -gt $st.maxGap) { $st.maxGap = $g }; $st.last = $now; $st.samples++
        if ($stall -and -not $stalled -and ($now - $t0).TotalMilliseconds -ge 800) { Start-Sleep -Milliseconds $stall; $stalled = $true }
        Start-Sleep -Milliseconds $every
      }
    } catch { $st.error = $_.Exception.Message }
  }).AddArgument($st).AddArgument($ProcessId).AddArgument($DryFile).AddArgument($EveryMs).AddArgument($StallMs)
  [pscustomobject]@{ ps = $ps; handle = $ps.BeginInvoke(); st = $st }
}
function Set-ConnWatchTarget($W, [int]$ProcessId, [DateTime]$StartUtc) { $W.st.last = $StartUtc; $W.st.pid = $ProcessId }
function Stop-ConnWatch($W) {
  $W.st.stop = $true; [void]$W.handle.AsyncWaitHandle.WaitOne(5000)
  $end = ([DateTime]::UtcNow - $W.st.last).TotalMilliseconds
  $finished = $W.handle.IsCompleted
  try { $W.ps.EndInvoke($W.handle) | Out-Null } catch {}
  $W.ps.Dispose()
  [pscustomobject]@{ conns = @($W.st.conns | Select-Object -Unique); samples = $W.st.samples; maxGap = [Math]::Max($W.st.maxGap, $end); error = $W.st.error; finished = $finished }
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

# The build's identity (C1 c1-c3-live-72): since 84091a8 every build carries the text of both test identifiers, so the exe's strings cannot tell the release-check
# build from duospike. Two things decide instead, both before anything is typed:
#   1. the build record written by release-check-build.ps1 next to the exe: the releasecheck config, a commit that contains the guard's commit, and the exe's
#      SHA-256 as it is now;
#   2. at its start, the program writes into the releasecheck data folders and into no other identifier's (Get-StartFolder, polled after the start).
function Test-BuildRecord([string]$Exe, [string]$Repo, [string]$GateCommit) {
  $p = "$Exe.build.json"
  if (-not (Test-Path -LiteralPath $p)) { return @("no build record $p (made by release-check-build.ps1)") }
  $r = Get-Content -LiteralPath $p -Raw | ConvertFrom-Json
  $bad = @()
  if ($r.identifier -ne "com.streakboom.releasecheck") { $bad += "the record's identifier is '$($r.identifier)'" }
  if ($r.config -ne "src-tauri/tauri.releasecheck.conf.json") { $bad += "the record's config is '$($r.config)'" }
  $sha = (Get-FileHash -LiteralPath $Exe -Algorithm SHA256).Hash
  if ($r.sha256 -ne $sha) { $bad += "the exe's SHA-256 $sha is not the record's $($r.sha256)" }
  if (-not (Test-GateInBuild $Repo $GateCommit $r.commit)) { $bad += "the record's commit '$($r.commit)' does not contain the guard's commit '$GateCommit'" }
  $bad
}
function Get-BuildCommit([string]$Exe) { $p = "$Exe.build.json"; if (Test-Path -LiteralPath $p) { (Get-Content -LiteralPath $p -Raw | ConvertFrom-Json).commit } else { "" } }
# Files under the given folders written after $Since: "own" (the releasecheck folders) and "other" (every other identifier's folders, the real ones included).
function Get-StartFolder([string[]]$Own, [string[]]$Other, [DateTime]$Since) {
  $newer = { param($fs) @(foreach ($f in $fs) { if (Test-Path -LiteralPath $f) { Get-ChildItem -LiteralPath $f -Recurse -Force -File -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTimeUtc -gt $Since -or $_.CreationTimeUtc -gt $Since } | ForEach-Object { $_.FullName } } }) }
  [pscustomobject]@{ own = (& $newer $Own); other = (& $newer $Other) }
}

# The no-provider guarantee (the coordinator's choice, 2026-12-25): the build's commit contains the commit that makes the provider guard refuse the releasecheck
# identifier. The checked build therefore differs from the release in that one refusal.
function Test-GateInBuild([string]$Repo, [string]$GateCommit, [string]$BuildCommit) { # called by Test-BuildRecord with the record's commit
  if (-not $GateCommit -or -not $BuildCommit) { return $false }
  & git -C $Repo merge-base --is-ancestor $GateCommit $BuildCommit 2>$null
  $LASTEXITCODE -eq 0
}
