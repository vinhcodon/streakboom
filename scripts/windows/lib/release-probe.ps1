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
$script:ProbeCs = @'
using System; using System.Collections.Generic; using System.Diagnostics; using System.IO; using System.Net; using System.Runtime.InteropServices; using System.Threading;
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
  public class Watch {
    [DllImport("winmm.dll")] static extern uint timeBeginPeriod(uint p);
    [DllImport("winmm.dll")] static extern uint timeEndPeriod(uint p);
    public volatile bool Stop; public volatile int Pid; public long StartTicks; // UTC ticks of the start, set with the target
    public int Samples; public double MaxGap; public double MaxGapAt; public long LastTicks; public string Error = ""; public bool Finished;
    // what made the largest gap: the sleep before it (measured), the table read that ended it, and the garbage collections of this process across it
    public double GapSleepMs, GapReadMs; public string GapGc = "0/0/0";
    public readonly List<string> Conns = new List<string>();
    public readonly ManualResetEvent Warm = new ManualResetEvent(false);
    readonly string dryFile; readonly int every, stall; Thread t;
    public Watch(string dryFile, int every, int stall) { this.dryFile = dryFile; this.every = every; this.stall = stall; }
    static bool Loopback(string a) { return a.StartsWith("127.") || a == "::1" || a == "0.0.0.0" || a == "::" || a.StartsWith("::ffff:127."); }
    public void Begin() { t = new Thread(Run); t.IsBackground = true; t.Priority = ThreadPriority.AboveNormal; t.Start(); }
    public void Target(int pid, long startTicks) { lock (this) { StartTicks = startTicks; LastTicks = startTicks; } Pid = pid; }
    public bool Halt(int ms) { Stop = true; return t.Join(ms); }
    public string[] ConnList() { lock (Conns) return Conns.ToArray(); } // a copy under the lock: the thread may still run if the join timed out
    void Run() {
      timeBeginPeriod(1);
      try {
        Tcp.Rows(); Tcp.Rows(); // warm up: the table API's DLL, this loop's code and the first allocations, before any target
        Warm.Set();
        while (Pid == 0 && !Stop) Thread.Sleep(1);
        int pid = Pid; bool stalled = false; var since = Stopwatch.StartNew(); var clock = Stopwatch.StartNew();
        double sleptMs = 0; int g0 = GC.CollectionCount(0), g1 = GC.CollectionCount(1), g2 = GC.CollectionCount(2);
        while (!Stop) {
          long r0 = clock.ElapsedTicks;
          List<string[]> rows;
          if (!string.IsNullOrEmpty(dryFile)) { rows = new List<string[]>(); if (File.Exists(dryFile)) foreach (var l in File.ReadAllLines(dryFile)) if (l.Length > 0) rows.Add(l.Split(',')); }
          else rows = Tcp.Rows();
          double readMs = (clock.ElapsedTicks - r0) * 1000.0 / Stopwatch.Frequency;
          foreach (var r in rows) {
            int rp; if (!int.TryParse(r[0], out rp) || rp != pid) continue;
            if (r[3] == "Listen" || r[3] == "Closed" || r[3] == "" || Loopback(r[1])) continue;
            lock (Conns) Conns.Add(r[1] + ":" + r[2] + " " + r[3]);
          }
          long now = DateTime.UtcNow.Ticks;
          int n0 = GC.CollectionCount(0), n1 = GC.CollectionCount(1), n2 = GC.CollectionCount(2);
          lock (this) {
            double g = (now - LastTicks) / 10000.0;
            if (g > MaxGap) { MaxGap = g; MaxGapAt = (LastTicks - StartTicks) / 10000.0; GapSleepMs = sleptMs; GapReadMs = readMs; GapGc = (n0 - g0) + "/" + (n1 - g1) + "/" + (n2 - g2); }
            LastTicks = now; Samples++;
          }
          g0 = n0; g1 = n1; g2 = n2;
          long s0 = clock.ElapsedTicks;
          if (stall > 0 && !stalled && since.ElapsedMilliseconds >= 800) { Thread.Sleep(stall); stalled = true; }
          Thread.Sleep(every);
          sleptMs = (clock.ElapsedTicks - s0) * 1000.0 / Stopwatch.Frequency;
        }
        Finished = true;
      } catch (Exception e) { Error = e.Message; Warm.Set(); }
      finally { timeEndPeriod(1); }
    }
  }
}
'@
$script:WatchMainCs = @'

namespace ReleaseProbe {
  // The watch as a process of its own (rcwatch-<hash>.exe, compiled by Start-ConnWatch into the run's folder): arguments dry file, every ms, stall ms,
  // the script's pid, and a dry fault; stdin "target <pid> <utc ticks>", then "stop"; stdout "ready" once warm, then the result lines and "end".
  // stdin is read as UTF-8 with a byte-order mark skipped, whatever the console's code page: started from a console with input code page 65001, .NET
  // Framework writes that mark into the pipe before the first command, and "target" was not recognised (T6 slot, 2026-12-26). A command that still cannot
  // be read, or a target that never came, is an error of its own in the result, and no gap is given: there was no target to measure one from.
  // It always ends: on "stop", when its stdin closes (the script ended or was killed, so the pipe broke), and when the script's process is gone
  // (waited on by handle, so a reused pid cannot keep it alive).
  public static class WatchMain {
    static string Ascii(string s) { var b = new System.Text.StringBuilder(); foreach (char c in s) { if (b.Length > 80) { b.Append("..."); break; } if (c >= ' ' && c <= '~') b.Append(c); else b.Append("\\u" + ((int)c).ToString("x4")); } return b.ToString(); }
    static string F(double v) { return v.ToString("0.0", System.Globalization.CultureInfo.InvariantCulture); }
    public static int Main(string[] a) {
      try { Process.GetCurrentProcess().PriorityClass = ProcessPriorityClass.AboveNormal; } catch { }
      try { var parent = Process.GetProcessById(int.Parse(a[3])); var pw = new Thread(() => { parent.WaitForExit(); Environment.Exit(3); }); pw.IsBackground = true; pw.Start(); }
      catch { return 3; } // the script is already gone
      string fault = a.Length > 4 ? a[4] : "";
      var w = new Watch(a[0] == "-" ? "" : a[0], int.Parse(a[1]), int.Parse(a[2]));
      w.Begin(); w.Warm.WaitOne(10000);
      if (fault != "silent") { Console.WriteLine("ready"); Console.Out.Flush(); } // dry: "silent" never says ready
      TextReader commands = Console.In;
      commands = new StreamReader(Console.OpenStandardInput(), System.Text.Encoding.UTF8, true); // [check:watch-stdin]
      string line, bad = ""; bool aimed = false;
      while ((line = commands.ReadLine()) != null) {
        var p = line.Split(' '); int pid; long ticks;
        if (p[0] == "target" && p.Length == 3 && int.TryParse(p[1], out pid) && long.TryParse(p[2], out ticks) && pid > 0) { w.Target(pid, ticks); aimed = true; if (fault == "die") { Thread.Sleep(1000); Environment.Exit(4); } } // dry: "die" ends in the case
        else if (p[0] == "stop") break;
        else if (bad.Length == 0) bad = "the watch could not read a command: '" + Ascii(line) + "'";
      }
      long stopAt = DateTime.UtcNow.Ticks;
      bool joined = w.Halt(5000);
      double end; double gap, at; string why;
      lock (w) {
        end = (stopAt - w.LastTicks) / 10000.0; gap = w.MaxGap; at = w.MaxGapAt;
        why = "sleep " + F(w.GapSleepMs) + " ms, table read " + F(w.GapReadMs) + " ms, collections " + w.GapGc;
        if (!aimed) { gap = 0; at = 0; why = "no target"; if (bad.Length == 0) bad = "the watch was never given its target"; }
        else if (end > gap) { gap = end; at = (w.LastTicks - w.StartTicks) / 10000.0; why = "from the last sample to the stop"; }
      }
      Console.WriteLine("result " + w.Samples + " " + F(gap) + " " + F(at) + " " + (joined && w.Finished ? "1" : "0"));
      Console.WriteLine("why " + why);
      string error = w.Error.Length > 0 && bad.Length > 0 ? w.Error + "; " + bad : w.Error + bad;
      if (error.Length > 0) Console.WriteLine("error " + error.Replace("\r", " ").Replace("\n", " "));
      foreach (var c in w.ConnList()) Console.WriteLine("conn " + c);
      Console.WriteLine("end"); Console.Out.Flush();
      return 0;
    }
  }
}
'@
if (-not ("ReleaseProbe.Watch" -as [type])) { Add-Type -TypeDefinition $script:ProbeCs } # one compiled block: the watch uses Tcp
function Test-Loopback([string]$Address) { $Address -match '^(127\.|::1$|0\.0\.0\.0$|::$|::ffff:127\.)' }
function Get-RemoteConnections([int[]]$Pids, [string]$DryFile = "") {
  $rows = New-Object System.Collections.ArrayList # filled row by row: PowerShell would flatten a single row into its fields
  if ($DryFile) { if (Test-Path -LiteralPath $DryFile) { foreach ($line in (Get-Content -LiteralPath $DryFile)) { if ($line) { [void]$rows.Add([string[]]($line -split ',')) } } } }
  else { foreach ($x in [ReleaseProbe.Tcp]::Rows()) { [void]$rows.Add($x) } }
  @($rows | Where-Object { $Pids -contains [int]$_[0] -and $_[3] -notin @("Listen", "Closed", "") -and -not (Test-Loopback $_[1]) } | ForEach-Object { "{0}:{1} {2}" -f $_[1], $_[2], $_[3] })
}

# The watch runs in a process of its own, so the invitation step can type while it samples. It records every sample's time; Stop-ConnWatch returns
# the connections seen, the number of samples, the largest gap, where it fell (ms after the start) and what made it (the measured sleep before it, the
# table read that ended it, and the watch's own garbage collections across it), the gap from the start to the first sample and from the last sample to
# the stop included. -StallMs (dry only) makes it miss a stretch once, to show that a missed stretch is VOID.
# Start it before the program: it warms up (the table API, its loop, its first allocations), says "ready", and waits; Set-ConnWatchTarget gives it the
# process and the start time, taken just before the process is created, so every gap from that moment counts. The 500 ms limit is unchanged.
# Why a process of its own (C1 c1-c3-live-82): the first case of both live runs had one long gap (628 ms, then 528 ms at 136 ms after the start), the
# other cases at most 96 ms. A thread inside this PowerShell process stops whenever the process collects garbage: shown here, a 274 ms forced
# collection made a 281 ms gap. The first case follows the preflight's work (the build's hash, the real folders' listing), so its first collection is
# likely the largest; that is an inference, not seen. In its own small process the watch shares no heap with this script. Whatever still holds it
# (the machine itself, the disk, a scan) is now named in the row, and still makes the case VOID.
# Its name does not start with "streakboom" (C1 c1-c3-live-84), so no check for a running Peak (Get-Process "streakboom*") can take it for the program,
# and no runner can stop it as the program under test. It is compiled into the run's own folder (a new folder each run, never %TEMP%), and its SHA-256
# is recorded at the build and compared before every start: a file changed in between is refused, never run.
$script:WatchExe = $null
function Get-ConnWatchExe([Parameter(Mandatory = $true)][string]$Dir) {
  if ($script:WatchExe -and $script:WatchExe.dir -eq $Dir) {
    if ((Get-FileHash -LiteralPath $script:WatchExe.path -Algorithm SHA256).Hash -ne $script:WatchExe.sha) { throw "the watch program in $Dir changed after it was built: refused" } # [check:watch-hash]
    return $script:WatchExe.path
  }
  $src = $script:ProbeCs + "`n" + $script:WatchMainCs
  $exe = Join-Path $Dir ("rcwatch-{0}.exe" -f [guid]::NewGuid().ToString("N").Substring(0, 8))
  Add-Type -TypeDefinition $src -OutputAssembly $exe -OutputType ConsoleApplication
  $script:WatchExe = @{ dir = $Dir; path = $exe; sha = (Get-FileHash -LiteralPath $exe -Algorithm SHA256).Hash }
  $exe
}
function Start-ConnWatch([Parameter(Mandatory = $true)][string]$Dir, [string]$DryFile = "", [int]$EveryMs = 50, [int]$StallMs = 0, [string]$Fault = "") {
  $psi = New-Object Diagnostics.ProcessStartInfo (Get-ConnWatchExe $Dir)
  $psi.Arguments = '"{0}" {1} {2} {3} "{4}"' -f $(if ($DryFile) { $DryFile } else { "-" }), $EveryMs, $StallMs, $PID, $Fault
  $psi.UseShellExecute = $false; $psi.RedirectStandardInput = $true; $psi.RedirectStandardOutput = $true; $psi.CreateNoWindow = $true
  $p = [Diagnostics.Process]::Start($psi)
  $r = $p.StandardOutput.ReadLineAsync()
  if (-not $r.Wait(20000) -or $r.Result -ne "ready") { try { $p.Kill() } catch {}; throw "the connection watch did not say it was ready within 20 s" }
  [pscustomobject]@{ p = $p }
}
function Set-ConnWatchTarget($W, [int]$ProcessId, [DateTime]$StartUtc) {
  if (-not $W) { return }
  try { $W.p.StandardInput.WriteLine("target $ProcessId $($StartUtc.ToUniversalTime().Ticks)"); $W.p.StandardInput.Flush() } catch { } # a dead watch is judged at the stop
}
# Ends the watch's process whatever state it is in (the check's finally calls it too).
function Close-ConnWatch($W) { if ($W -and $W.p -and -not $W.p.HasExited) { try { $W.p.Kill(); [void]$W.p.WaitForExit(2000) } catch { } } }
# What the row says: FAIL on any connection seen; VOID when the watch did not work (did not start, died, stopped early, fewer than two samples) or missed
# more than the limit; pass otherwise.
function Get-ConnOutcome($W, [double]$MaxGapMs) {
  if (@($W.conns).Count) { return "FAIL" }
  $broken = [bool]$W.error -or -not $W.finished -or $W.samples -lt 2 # [check:watch-broken]
  if ($broken -or $W.maxGap -gt $MaxGapMs) { return "VOID" }
  "pass"
}
function Stop-ConnWatch($W, [string]$StartError = "") {
  $o = [pscustomobject]@{ conns = @(); samples = 0; maxGap = 0.0; maxGapAt = 0.0; why = ""; error = ""; finished = $false }
  if (-not $W) { $o.error = "the watch did not start: $StartError"; return $o }
  $conns = New-Object System.Collections.ArrayList
  try {
    $W.p.StandardInput.WriteLine("stop"); $W.p.StandardInput.Flush()
    $end = [DateTime]::UtcNow.AddSeconds(10)
    while ([DateTime]::UtcNow -lt $end) {
      $t = $W.p.StandardOutput.ReadLineAsync()
      if (-not $t.Wait([Math]::Max(1, ($end - [DateTime]::UtcNow).TotalMilliseconds)) -or $null -eq $t.Result) { $o.error = "the watch process did not answer"; break }
      $l = $t.Result
      if ($l -eq "end") { break }
      $k, $v = $l -split " ", 2
      switch ($k) {
        "result" { $f = $v -split " "; $o.samples = [int]$f[0]; $o.maxGap = [double]::Parse($f[1], [Globalization.CultureInfo]::InvariantCulture); $o.maxGapAt = [double]::Parse($f[2], [Globalization.CultureInfo]::InvariantCulture); $o.finished = $f[3] -eq "1" }
        "why" { $o.why = $v } "error" { $o.error = $v } "conn" { [void]$conns.Add($v) }
      }
    }
  } catch { $o.error = "the watch process failed: $($_.Exception.Message)" }
  finally { if (-not $W.p.WaitForExit(2000)) { Close-ConnWatch $W } }
  $o.conns = @($conns | Select-Object -Unique)
  $o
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
#   1. the build record written by test-build.ps1 next to the exe, checked by Assert-ExeIdentity (exe-identity.ps1) with the approved SHA-256, and its
#      commit, which must contain the guard's commit (Test-GateInBuild);
#   2. at its start, the program writes into the releasecheck data folders and into no other identifier's (Get-StartFolder, polled after the start).
function Get-BuildCommit([string]$Exe) { $p = "$Exe.build.json"; if (Test-Path -LiteralPath $p) { (Get-Content -LiteralPath $p -Raw | ConvertFrom-Json).commit } else { "" } }
# Files under the given folders written after $Since: "own" (the releasecheck folders) and "other" (every other identifier's folders, the real ones included).
function Get-StartFolder([string[]]$Own, [string[]]$Other, [DateTime]$Since) {
  $newer = { param($fs) @(foreach ($f in $fs) { if (Test-Path -LiteralPath $f) { Get-ChildItem -LiteralPath $f -Recurse -Force -File -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTimeUtc -gt $Since -or $_.CreationTimeUtc -gt $Since } | ForEach-Object { $_.FullName } } }) }
  [pscustomobject]@{ own = (& $newer $Own); other = (& $newer $Other) }
}
# When the first of the given files was written, in seconds after $Since (its creation, or its last write if it was there before); $null if none can be read.
function Get-FirstWriteSec([string[]]$Files, [DateTime]$Since) {
  $first = $null
  foreach ($p in $Files) {
    $i = Get-Item -LiteralPath $p -Force -ErrorAction SilentlyContinue; if (-not $i) { continue }
    $t = if ($i.CreationTimeUtc -gt $Since) { $i.CreationTimeUtc } else { $i.LastWriteTimeUtc }
    if ($null -eq $first -or $t -lt $first) { $first = $t }
  }
  if ($null -eq $first) { $null } else { ($first - $Since).TotalSeconds }
}

# The no-provider guarantee (the coordinator's choice, 2026-12-25): the build's commit contains the commit that makes the provider guard refuse the releasecheck
# identifier. The checked build therefore differs from the release in that one refusal.
function Test-GateInBuild([string]$Repo, [string]$GateCommit, [string]$BuildCommit) { # with the build record's commit
  if (-not $GateCommit -or -not $BuildCommit) { return $false }
  & git -C $Repo merge-base --is-ancestor $GateCommit $BuildCommit 2>$null
  $LASTEXITCODE -eq 0
}
