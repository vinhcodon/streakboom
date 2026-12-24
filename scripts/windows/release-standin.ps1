# The stand-in of a release-identifier build for release-check-dry.ps1: it behaves as ADR-0205 point 5 requires (reads no developer file, writes none, holds no
# shortcut) unless -Fault makes it break one rule, so the dry suite can show that the check catches each. It writes pet.json back as the app would, with a
# field added (allowed). Never started by a live run.
param([string]$Data, [double]$Sec = 6, [string]$Fault = "none")
$ErrorActionPreference = "Stop"
$pet = Join-Path $Data "pet.json"
Start-Sleep -Milliseconds 300
switch ($Fault) {
  "readcmd" { Remove-Item -LiteralPath (Join-Path $Data "duo-cmd.txt") -ErrorAction SilentlyContinue } # a test build: runs the line and removes the file
  "log" { Add-Content -LiteralPath (Join-Path $Data "duo-log.txt") "1 provider request: brain_chat" }
  "dump" { Set-Content -LiteralPath (Join-Path $Data "duo-dump.txt") "state" }
  "result" { Set-Content -LiteralPath (Join-Path $Data "duo-cmd-result.txt") "dump ok=true" }
  "hotkey" {
    Add-Type -Namespace StandIn -Name Hk -MemberDefinition '[DllImport("user32.dll")] public static extern bool RegisterHotKey(IntPtr h, int id, uint m, uint vk);'
    [void][StandIn.Hk]::RegisterHotKey([IntPtr]::Zero, 7, 0x4003, 0x50) # Ctrl+Alt+P, held until the process ends
  }
}
if (Test-Path -LiteralPath $pet) {
  $o = Get-Content -LiteralPath $pet -Raw | ConvertFrom-Json
  if ($Fault -eq "lose") { $o.PSObject.Properties.Remove("closeness") } # a build that drops a field the old one stored
  if ($Fault -eq "reset" -and $o.settings) { $o.settings.lang = "auto" } # a build that resets a kept value
  $o | Add-Member -NotePropertyName standinAdded -NotePropertyValue 1 -Force
  if ($o.PSObject.Properties["lastSeen"]) { $o.lastSeen = [long]$o.lastSeen + 1000 }
  [IO.File]::WriteAllText($pet, ($o | ConvertTo-Json -Depth 20))
}
Start-Sleep -Milliseconds ([int]($Sec * 1000))
