# Per-process sampling and Windows job accounting for the resource measurement (issue #9, ADR-0191). Dot-source it.
#
# - A job: the harness starts the program suspended, puts it in a new job and resumes it, so every process it starts (WebView2's included,
#   unless one breaks away) is in the job from its first instruction. The job's own counter adds up the CPU of all its processes,
#   including those that already exited; that is what endpoint subtraction over live processes could not do (#3, Codex 2026-11-23).
#   The job is created with kill-on-close, so the program never outlives a crashed harness.
# - Per-process samples: one Win32_Process query per sample (CPU time, private bytes, working set, parent, creation time), for the
#   processes of the tree. Membership is sticky (a process stays followed after its parent exits) and keyed by pid and creation time,
#   so a reused pid is a new process. Each row says whether the process is in the job.
# Reads only process counters of the program's own tree. No window title, no content, nothing of other programs.
# live-lock: not-live a library: the harness that calls Start-InPerfJob takes the lease (perf-run.ps1)
# Tests: powershell -NoProfile -File scripts\windows\test-proc-sample.ps1 (a harmless tree of PowerShell processes, not Streakboom).

if (-not ("PerfJob" -as [type])) {
  Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class PerfJob {
  [StructLayout(LayoutKind.Sequential)] struct BASIC_LIMIT { public long PerProcessUserTimeLimit, PerJobUserTimeLimit; public uint LimitFlags; public UIntPtr MinimumWorkingSetSize, MaximumWorkingSetSize; public uint ActiveProcessLimit; public UIntPtr Affinity; public uint PriorityClass, SchedulingClass; }
  [StructLayout(LayoutKind.Sequential)] struct IO_COUNTERS { public ulong a, b, c, d, e, f; }
  [StructLayout(LayoutKind.Sequential)] struct EXTENDED_LIMIT { public BASIC_LIMIT Basic; public IO_COUNTERS Io; public UIntPtr ProcessMemoryLimit, JobMemoryLimit, PeakProcessMemoryUsed, PeakJobMemoryUsed; }
  [StructLayout(LayoutKind.Sequential)] public struct ACCOUNTING { public long TotalUserTime, TotalKernelTime, ThisPeriodTotalUserTime, ThisPeriodTotalKernelTime; public uint TotalPageFaultCount, TotalProcesses, ActiveProcesses, TotalTerminatedProcesses; }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct STARTUPINFO { public int cb; public string lpReserved, lpDesktop, lpTitle; public int dwX, dwY, dwXSize, dwYSize, dwXCountChars, dwYCountChars, dwFillAttribute, dwFlags; public short wShowWindow, cbReserved2; public IntPtr lpReserved2, hStdInput, hStdOutput, hStdError; }
  [StructLayout(LayoutKind.Sequential)] struct PROCESS_INFORMATION { public IntPtr hProcess, hThread; public int dwProcessId, dwThreadId; }
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr CreateJobObject(IntPtr a, string name);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool SetInformationJobObject(IntPtr job, int cls, ref EXTENDED_LIMIT info, int len);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool QueryInformationJobObject(IntPtr job, int cls, out ACCOUNTING info, int len, IntPtr ret);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool AssignProcessToJobObject(IntPtr job, IntPtr proc);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool IsProcessInJob(IntPtr proc, IntPtr job, out bool result);
  [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr OpenProcess(uint access, bool inherit, int pid);
  [DllImport("kernel32.dll", SetLastError = true)] static extern uint ResumeThread(IntPtr thread);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool TerminateProcess(IntPtr proc, uint code);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool CreateProcess(string app, System.Text.StringBuilder cmd, IntPtr pa, IntPtr ta, bool inherit, uint flags, IntPtr env, string cwd, ref STARTUPINFO si, out PROCESS_INFORMATION pi);

  public static IntPtr Create() {
    IntPtr job = CreateJobObject(IntPtr.Zero, null);
    if (job == IntPtr.Zero) throw new System.ComponentModel.Win32Exception();
    var info = new EXTENDED_LIMIT(); info.Basic.LimitFlags = 0x2000; // JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
    if (!SetInformationJobObject(job, 9, ref info, Marshal.SizeOf(typeof(EXTENDED_LIMIT)))) throw new System.ComponentModel.Win32Exception();
    return job;
  }
  /// Starts the program suspended, assigns it to the job, resumes it. The environment is the caller's (set $env: first). Returns the pid.
  public static int Start(IntPtr job, string exe, string args, string cwd) {
    var si = new STARTUPINFO(); si.cb = Marshal.SizeOf(typeof(STARTUPINFO));
    PROCESS_INFORMATION pi;
    var cmd = new System.Text.StringBuilder("\"" + exe + "\"" + (string.IsNullOrEmpty(args) ? "" : " " + args));
    if (!CreateProcess(exe, cmd, IntPtr.Zero, IntPtr.Zero, false, 0x00000004 /* CREATE_SUSPENDED */, IntPtr.Zero, string.IsNullOrEmpty(cwd) ? null : cwd, ref si, out pi)) throw new System.ComponentModel.Win32Exception();
    try {
      if (!AssignProcessToJobObject(job, pi.hProcess)) { TerminateProcess(pi.hProcess, 1); throw new System.ComponentModel.Win32Exception(); }
      ResumeThread(pi.hThread);
      return pi.dwProcessId;
    } finally { CloseHandle(pi.hThread); CloseHandle(pi.hProcess); }
  }
  public static ACCOUNTING Accounting(IntPtr job) {
    ACCOUNTING a;
    if (!QueryInformationJobObject(job, 1, out a, Marshal.SizeOf(typeof(ACCOUNTING)), IntPtr.Zero)) throw new System.ComponentModel.Win32Exception();
    return a;
  }
  /// 1 in the job, 0 not, -1 unknown (the process is gone or cannot be opened).
  public static int InJob(int pid, IntPtr job) {
    IntPtr h = OpenProcess(0x1000 /* PROCESS_QUERY_LIMITED_INFORMATION */, false, pid);
    if (h == IntPtr.Zero) return -1;
    try { bool r; return IsProcessInJob(h, job, out r) ? (r ? 1 : 0) : -1; } finally { CloseHandle(h); }
  }
  /// Closing the job kills every process still in it (kill-on-close).
  public static void Close(IntPtr job) { CloseHandle(job); }
}
'@
}

function New-PerfJob { [PerfJob]::Create() }
function Start-InPerfJob([IntPtr]$Job, [string]$Exe, [string]$Arguments = "", [string]$WorkingDirectory = $null) { [PerfJob]::Start($Job, $Exe, $Arguments, $WorkingDirectory) }
function Close-PerfJob([IntPtr]$Job) { [PerfJob]::Close($Job) }

# The job's counter: CPU seconds of every process it ever held, and its process counts. Exited = Total - Active (the API's own
# TotalTerminatedProcesses counts only processes ended by a job limit, which this job never sets).
function Get-PerfJobAccounting([IntPtr]$Job) {
  $a = [PerfJob]::Accounting($Job)
  [pscustomobject]@{ CpuS = ($a.TotalUserTime + $a.TotalKernelTime) / 1e7; Total = $a.TotalProcesses; Active = $a.ActiveProcesses; Exited = $a.TotalProcesses - $a.ActiveProcesses }
}

# The kind of a process of the measured tree (C1 on #9, for T5 segment 1: where the memory sits): main (the root), browser, renderer, gpu, utility,
# crashpad or other (WebView2's processes by the value of --type), other (anything else in the tree), unknown (the command line could not be read,
# or the process ended first). Only the mapped value is kept: the command line is read into a local variable, never stored, logged or put in an
# error text, and only for msedgewebview2 processes that are members of the measured tree. Read once per process (pid and creation time), cached.
function ConvertTo-ProcKind([string]$Name, $CommandLine, [bool]$IsRoot) {
  if ($IsRoot) { return "main" }
  if ($Name -notmatch '^msedgewebview2') { return "other" }
  if ($null -eq $CommandLine -or "$CommandLine" -eq "") { return "unknown" }
  $m = [regex]::Match("$CommandLine", '(?:^|\s)--type=("?)([A-Za-z-]+)\1')
  if (-not $m.Success) { return "browser" }
  switch ($m.Groups[2].Value) { "renderer" { "renderer" } "gpu-process" { "gpu" } "utility" { "utility" } "crashpad-handler" { "crashpad" } default { "other" } }
}
$script:ProcKind = @{}
function Get-ProcKind($p, [string]$Key, [bool]$IsRoot) {
  if ($script:ProcKind.ContainsKey($Key)) { return $script:ProcKind[$Key] }
  $kind = "unknown"
  if ($IsRoot -or $p.Name -notmatch '^msedgewebview2') { $kind = ConvertTo-ProcKind $p.Name $null $IsRoot }
  else {
    try {
      $q = Get-CimInstance Win32_Process -Filter "ProcessId=$([int]$p.ProcessId)" -Property CommandLine, CreationDate -ErrorAction Stop
      # the same process (a reused pid is another one): else unknown
      if ($q -and $q.CreationDate.ToUniversalTime().Ticks -eq $p.CreationDate.ToUniversalTime().Ticks) { $kind = ConvertTo-ProcKind $p.Name $q.CommandLine $false }
    } catch { $kind = "unknown" } # no text of the error is kept: it could carry the command line
    $q = $null
  }
  $script:ProcKind[$Key] = $kind
  $kind
}

# One sample of the tree. $Members is a HashSet[string] of "pid@creation" keys, kept by the caller across samples (sticky membership).
# A process joins when it is the root, a child of a member, or (with a job) in the job. Returns one row per member alive now.
function Get-TreeSample {
  param([int]$RootPid, [System.Collections.Generic.HashSet[string]]$Members, [IntPtr]$Job = [IntPtr]::Zero)
  $all = @(Get-CimInstance Win32_Process -Property ProcessId, ParentProcessId, Name, CreationDate, KernelModeTime, UserModeTime, PrivatePageCount, WorkingSetSize)
  $key = { param($p) "$($p.ProcessId)@$($p.CreationDate.ToUniversalTime().Ticks)" }
  $memberPids = New-Object 'System.Collections.Generic.HashSet[int]'
  foreach ($p in $all) { if ($Members.Contains((& $key $p))) { [void]$memberPids.Add([int]$p.ProcessId) } }
  do {
    $before = $Members.Count
    foreach ($p in $all) {
      $k = & $key $p
      if ($Members.Contains($k)) { continue }
      $join = ($p.ProcessId -eq $RootPid) -or $memberPids.Contains([int]$p.ParentProcessId)
      if (-not $join -and $Job -ne [IntPtr]::Zero -and $p.Name -match '^(msedgewebview2|streakboom)') { $join = ([PerfJob]::InJob([int]$p.ProcessId, $Job) -eq 1) }
      if ($join) { [void]$Members.Add($k); [void]$memberPids.Add([int]$p.ProcessId) }
    }
  } while ($Members.Count -ne $before)
  foreach ($p in $all) {
    $k = & $key $p
    if (-not $Members.Contains($k)) { continue }
    $inJob = if ($Job -eq [IntPtr]::Zero) { "" } else { [string][PerfJob]::InJob([int]$p.ProcessId, $Job) }
    [pscustomobject]@{
      pid = [int]$p.ProcessId; start = $p.CreationDate.ToUniversalTime().Ticks; name = $p.Name
      cpu_s = ([double]$p.KernelModeTime + [double]$p.UserModeTime) / 1e7
      private_b = [int64]$p.PrivatePageCount; ws_b = [int64]$p.WorkingSetSize; in_job = $inJob
      kind = (Get-ProcKind $p $k ($p.ProcessId -eq $RootPid)); ppid = [int]$p.ParentProcessId
    }
  }
}

# C1 on #9: a gap between two samples longer than the plan allows (its waits since the last sample, plus 60 s) means the machine slept or the runner
# stalled; the run is worth nothing after it. Returns the excess in ms (0: no stall, or no sample yet).
$script:StallSlackMs = 60000
function Get-StallMs([long]$LastMs, [long]$NowMs, [long]$PlannedMs) {
  if ($LastMs -le 0) { return 0 }
  $over = $NowMs - $LastMs - $PlannedMs
  if ($over -gt $script:StallSlackMs) { return $over } else { return 0 }
}
