# The stand-in of a release-identifier build for release-check-dry.ps1: it behaves as ADR-0205 point 5 requires (reads no developer file, writes none, holds no
# shortcut, connects nowhere, leaves the real data alone) unless -Fault makes it break one rule, so the dry suite can show that the check catches each. It
# writes pet.json and memory.json back as the app would, with a field added (allowed). Never started by a live run.
#   -Fault connect: a real TCP connection to this machine's own non-loopback address (a listener in this process), held for a second. Nothing leaves the machine.
#   -Fault blip: the same connection, opened and closed within about 10 ms (the watch may miss it: that is the stated limit).
#   At its start it writes into its own local folder (-Local), as WebView2 does in the real build; -Fault wrongfolder writes into another identifier's folder
#   (-Real) instead, as a duospike build would; -Fault silent writes nowhere; late and latewrong write there only after the check's identity limit (10 s in a dry run).
param([string]$Data, [double]$Sec = 6, [string]$Fault = "none", [string]$Real = "", [string]$Local = "")
$ErrorActionPreference = "Stop"
Start-Sleep -Milliseconds 300
if ($Fault -in @("late", "latewrong")) { Start-Sleep -Seconds 12 }
$startDir = switch ($Fault) { { $_ -in @("wrongfolder", "latewrong") } { $Real } "silent" { "" } default { $Local } }
if ($startDir) { New-Item -ItemType Directory -Path (Join-Path $startDir "EBWebView") -Force | Out-Null; Set-Content -LiteralPath (Join-Path $startDir "EBWebView\standin-start.txt") "start" }
switch ($Fault) {
  "readcmd" { Remove-Item -LiteralPath (Join-Path $Data "duo-cmd.txt") -ErrorAction SilentlyContinue } # a test build: runs the line and removes the file
  "log" { Add-Content -LiteralPath (Join-Path $Data "duo-log.txt") "1 provider request: brain_chat" }
  "dump" { Set-Content -LiteralPath (Join-Path $Data "duo-dump.txt") "state" }
  "result" { Set-Content -LiteralPath (Join-Path $Data "duo-cmd-result.txt") "dump ok=true" }
  "touchreal" { Start-Sleep -Milliseconds 1500; if ($Real) { New-Item -ItemType Directory -Path $Real -Force | Out-Null; Set-Content -LiteralPath (Join-Path $Real "pet.json") "{}" } }
  "hotkey" {
    Add-Type -Namespace StandIn -Name Hk -MemberDefinition '[DllImport("user32.dll")] public static extern bool RegisterHotKey(IntPtr h, int id, uint m, uint vk);'
    [void][StandIn.Hk]::RegisterHotKey([IntPtr]::Zero, 7, 0x4003, 0x50) # Ctrl+Alt+P, held until the process ends
  }
}
# a saved shortcut is registered as the app does (duo_keys.rs), unless -Fault dropkey forgets it
$kp = Join-Path $Data "duo-keys.json"
if (Test-Path -LiteralPath $kp) {
  if ($Fault -eq "dropkey") { [IO.File]::WriteAllText($kp, '{"box":""}') }
  elseif ((Get-Content -LiteralPath $kp -Raw | ConvertFrom-Json).box -eq "Ctrl+Alt+P") {
    Add-Type -Namespace StandIn -Name Hk2 -MemberDefinition '[DllImport("user32.dll")] public static extern bool RegisterHotKey(IntPtr h, int id, uint m, uint vk);'
    [void][StandIn.Hk2]::RegisterHotKey([IntPtr]::Zero, 8, 0x4003, 0x50)
  }
}
if ($Fault -in @("connect", "blip")) {
  $ip = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.IPAddress -notmatch '^(127\.|169\.254\.)' -and $_.AddressState -eq "Preferred" } | Select-Object -First 1
  if ($ip) {
    $l = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Parse($ip.IPAddress), 0); $l.Start()
    $c = New-Object System.Net.Sockets.TcpClient; $c.Connect($ip.IPAddress, ($l.LocalEndpoint).Port); $s = $l.AcceptTcpClient()
    Start-Sleep -Milliseconds $(if ($Fault -eq "blip") { 10 } else { 1000 })
    $c.Close(); $s.Close(); $l.Stop()
  } else { Set-Content -LiteralPath (Join-Path $Data "standin-no-address.txt") "no non-loopback IPv4 address" }
}
if ($Fault -eq "exit") { exit 0 } # the program ends early
if ($Fault -eq "silent") { Start-Sleep -Seconds 60 } # longer than the check looks for a late write; its job ends it
if ($Fault -notin @("nowrite", "silent")) {
  foreach ($k in @("pet", "memory")) {
    $p = Join-Path $Data "$k.json"
    if (-not (Test-Path -LiteralPath $p)) { continue }
    $o = Get-Content -LiteralPath $p -Raw | ConvertFrom-Json
    if ($k -eq "pet" -and $Fault -eq "lose") { $o.PSObject.Properties.Remove("closeness") } # a build that drops a field the old one stored
    if ($k -eq "pet" -and $Fault -eq "reset" -and $o.settings) { $o.settings.lang = "auto" } # a build that resets a kept value
    if ($k -eq "pet" -and $Fault -eq "clearpicture") { $o.settings.screenPicture = $false } # a Stable build that clears the choice made in a Preview (ADR-0207)
    $o | Add-Member -NotePropertyName standinAdded -NotePropertyValue 1 -Force
    if ($k -eq "pet" -and $o.PSObject.Properties["lastSeen"]) { $o.lastSeen = [long]$o.lastSeen + 1000 }
    [IO.File]::WriteAllText($p, ($o | ConvertTo-Json -Depth 20))
  }
}
Start-Sleep -Milliseconds ([int]($Sec * 1000))
