# The test build must be the build of the data folder it is given (2026-12-10: a build made without tauri.duospike.conf.json carries the identifier
# com.streakboom.app, so it ran on the installed Peak's real data while the harness wrote its command file to com.streakboom.duospike).
# The identifier is embedded in the exe as text. Assert-ExeIdentity refuses unless the exe holds the identifier named by the data folder and, for a
# folder other than the real one, does not hold com.streakboom.app. It reads only the exe, never the data.
function Assert-ExeIdentity([string]$Exe, [string]$Data) {
  $id = Split-Path $Data -Leaf
  if ($id -notmatch '^com\.streakboom\.[a-z0-9]+$') { return } # a scratch folder (dry runs) names no identifier
  $text = [System.Text.Encoding]::GetEncoding(28591).GetString([System.IO.File]::ReadAllBytes($Exe))
  if (-not $text.Contains($id)) { throw "the build $Exe does not carry the identifier $id of the data folder $Data (it was not built with the matching tauri config): refused, nothing was started" }
  if ($id -ne "com.streakboom.app" -and $text.Contains("com.streakboom.app")) { throw "the build $Exe carries com.streakboom.app, the identifier of the installed Peak's real data: refused, nothing was started" }
}
