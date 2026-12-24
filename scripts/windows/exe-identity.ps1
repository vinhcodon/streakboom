# The test build must be the build of the data folder it is given, and a live run may touch only the isolated test data (2026-12-10: a build made without
# tauri.duospike.conf.json carries the identifier com.streakboom.app, so it ran on the installed Peak's real data while the harness wrote its command file to
# com.streakboom.duospike; Codex's review of #28, 2026-12-12: the first check accepted any leaf and any path).
# Assert-ExeIdentity is fail-closed and is called only for a live run (a dry run uses scratch folders and never calls it):
#   - the data folder must be directly under %APPDATA% and named by an approved TEST identifier (below); the real app's folder and any unknown name are refused;
#   - the exe must carry that identifier as text and must not carry com.streakboom.app.
# It reads only the exe (never the data). The approved identifier binds the build to the one isolated test-data location.
$script:TestIdentifiers = @("com.streakboom.duospike")
function Assert-ExeIdentity([string]$Exe, [string]$Data, [string]$AppDataRoot = $env:APPDATA, [string[]]$Approved = $script:TestIdentifiers) { # $AppDataRoot is for the inert tests only; $Approved: the release check passes its own identifier
  $full = [System.IO.Path]::GetFullPath($Data).TrimEnd('\', '/')
  $id = Split-Path $full -Leaf
  if ($id -eq "com.streakboom.app") { throw "the data folder $Data is the installed Peak's real data: a live run never touches it. Refused, nothing was started" }
  if ($Approved -notcontains $id) { throw "the data folder name '$id' is not an approved test identifier ($($Approved -join ', ')): refused, nothing was started (scratch folders are for dry runs only)" }
  $parent = (Split-Path $full -Parent).TrimEnd('\', '/')
  $appdata = [System.IO.Path]::GetFullPath($AppDataRoot).TrimEnd('\', '/')
  if ($parent -ne $appdata) { throw "the data folder $Data is not directly under $appdata, where the test identifier's isolated data lives: refused, nothing was started" }
  # the name alone does not bind the location: a junction or symlink named like the test folder would send the backup, the restore and the program elsewhere
  if (Test-Path -LiteralPath $full) {
    $item = Get-Item -LiteralPath $full -Force
    if (($item.Attributes -band [System.IO.FileAttributes]::ReparsePoint) -ne 0 -or $item.LinkType) { throw "the data folder $Data is a link (junction or symlink) to another place: refused, nothing was started" }
  }
  if (-not (Test-Path -LiteralPath $Exe)) { throw "no build at ${Exe}: refused" }
  $text = [System.Text.Encoding]::GetEncoding(28591).GetString([System.IO.File]::ReadAllBytes($Exe))
  if (-not $text.Contains($id)) { throw "the build $Exe does not carry the identifier $id of the data folder $Data (it was not built with the matching tauri config): refused, nothing was started" }
  if ($text.Contains("com.streakboom.app")) { throw "the build $Exe carries com.streakboom.app, the identifier of the installed Peak's real data: refused, nothing was started" }
}
