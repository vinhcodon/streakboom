# The probes of the release-identifier check (ADR-0205 point 5, V-255; scripts/windows/release-check.ps1). Dot-source this file. Each probe only reads, except
# Test-HotkeyFree, which registers a combination for this script's own thread and unregisters it at once. None reads the key store or the data of the
# installed Peak.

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

# True when nobody holds the combination: this thread could register it (and released it again at once). False when another program holds it (1409).
function Test-HotkeyFree([uint32]$Mods, [uint32]$Vk) {
  $id = 0x5B00 + ($Vk % 0x100)
  $ok = [ReleaseProbe.Hotkey]::RegisterHotKey([IntPtr]::Zero, $id, $Mods, $Vk)
  if ($ok) { [void][ReleaseProbe.Hotkey]::UnregisterHotKey([IntPtr]::Zero, $id) }
  $ok
}

function Get-HotkeysHeld {
  @($script:DuoHotkeys | Where-Object { -not (Test-HotkeyFree $_.mods $_.vk) } | ForEach-Object { $_.name })
}

# TCP connections owned by the given processes to an address that is not this machine's loopback. A provider request goes out from the main process (ureq, in
# brain.rs); WebView2 runs in its own processes, which are not passed here. -DryFile: lines "pid,remote,port,state" stand for the system's table.
function Test-Loopback([string]$Address) { $Address -match '^(127\.|::1$|0\.0\.0\.0$|::$)' }
function Get-RemoteConnections([int[]]$Pids, [string]$DryFile = "") {
  $rows = if ($DryFile) {
    if (Test-Path -LiteralPath $DryFile) { @(Get-Content -LiteralPath $DryFile | Where-Object { $_ } | ForEach-Object { $f = $_ -split ','; [pscustomobject]@{ OwningProcess = [int]$f[0]; RemoteAddress = $f[1]; RemotePort = [int]$f[2]; State = $f[3] } }) } else { @() }
  } else { @(Get-NetTCPConnection -ErrorAction SilentlyContinue) }
  @($rows | Where-Object { $Pids -contains [int]$_.OwningProcess -and [string]$_.State -notin @("Listen", "Bound") -and -not (Test-Loopback ([string]$_.RemoteAddress)) } |
    ForEach-Object { "{0}:{1} {2}" -f $_.RemoteAddress, $_.RemotePort, $_.State })
}

# Option B of the no-provider guarantee: an enabled outbound block rule for exactly this program. Reading the rules needs no admin; making one is Vinh's.
function Test-FirewallBlock([string]$Exe) {
  $full = [System.IO.Path]::GetFullPath($Exe)
  $rules = @(Get-NetFirewallApplicationFilter -ErrorAction SilentlyContinue | Where-Object { $_.Program -and ([Environment]::ExpandEnvironmentVariables($_.Program) -ieq $full) } | Get-NetFirewallRule -ErrorAction SilentlyContinue)
  @($rules | Where-Object { [string]$_.Direction -eq "Outbound" -and [string]$_.Action -eq "Block" -and [string]$_.Enabled -eq "True" }).Count -gt 0
}

# Option A: the build's commit contains the commit that makes the provider guard refuse the releasecheck identifier.
function Test-GateInBuild([string]$Repo, [string]$GateCommit, [string]$BuildCommit) {
  if (-not $GateCommit -or -not $BuildCommit) { return $false }
  & git -C $Repo merge-base --is-ancestor $GateCommit $BuildCommit 2>$null
  $LASTEXITCODE -eq 0
}
