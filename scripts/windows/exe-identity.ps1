# The test build must be the build of the data folder it is given, and a live run may touch only the isolated test data (2026-12-10: a build made without
# tauri.duospike.conf.json carries the identifier com.streakboom.app, so it ran on the installed Peak's real data while the harness wrote its command file to
# com.streakboom.duospike; Codex's review of #28, 2026-12-12: the first check accepted any leaf and any path).
# Assert-ExeIdentity is fail-closed and is called only for a live run (a dry run uses scratch folders and never calls it):
#   - the data folder must be directly under %APPDATA% and named by an approved TEST identifier (below); the real app's folder and any unknown name are refused;
#   - the exe must not carry com.streakboom.app as text;
#   - the build record beside the exe (<exe>.build.json, written by test-build.ps1) must name the data folder's identifier and its config, and its SHA-256
#     must be the exe's as it is now (Codex on #29, 2026-12-25: since 84091a8 every build carries the text of both test identifiers, so the text cannot
#     tell a releasecheck build from duospike);
#   - a run also passes the SHA-256 it approved (-ApprovedSha256), and the exe's must equal it. Only the old single-test scripts (duo-guard.ps1) go
#     without (-NoPin); they still need the record.
# It reads only the exe and its record (never the data). The approved identifier binds the build to the one isolated test-data location.
$script:TestIdentifiers = @("com.streakboom.duospike")
$script:TestConfigs = @{ "com.streakboom.duospike" = "src-tauri/tauri.duospike.conf.json"; "com.streakboom.releasecheck" = "src-tauri/tauri.releasecheck.conf.json" }
function Assert-ExeIdentity([string]$Exe, [string]$Data, [string]$AppDataRoot = $env:APPDATA, [string[]]$Approved = $script:TestIdentifiers, [string[]]$ApprovedSha256 = @(), [switch]$NoPin) { # $AppDataRoot is for the inert tests only; $Approved: the release check passes its ownes its own identifier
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
  $recPath = "$Exe.build.json"
  if (-not (Test-Path -LiteralPath $recPath)) { throw "no build record $recPath (test-build.ps1 writes it): the exe's text cannot tell the test builds apart. Refused, nothing was started" }
  try { $rec = Get-Content -LiteralPath $recPath -Raw | ConvertFrom-Json } catch { throw "the build record $recPath does not read: refused, nothing was started" }
  if ($rec.identifier -ne $id) { throw "the build record names '$($rec.identifier)', not $id of the data folder: refused, nothing was started" }
  if ($rec.config -ne $script:TestConfigs[$id]) { throw "the build record names the config '$($rec.config)', not $($script:TestConfigs[$id]): refused, nothing was started" }
  $sha = (Get-FileHash -LiteralPath $Exe -Algorithm SHA256).Hash
  if ($rec.sha256 -ne $sha) { throw "the exe's SHA-256 $sha is not its record's $($rec.sha256): the record belongs to another build. Refused, nothing was started" }
  if (-not $NoPin) {
    $pins = @($ApprovedSha256 | Where-Object { $_ } | ForEach-Object { $_.Trim().ToUpperInvariant() })
    if (-not $pins.Count) { throw "no approved SHA-256 was given (-ApprovedSha256): refused, nothing was started" }
    if ($pins -notcontains $sha) { throw "the exe's SHA-256 $sha is not the approved one ($($pins -join ', ')): refused, nothing was started" }
  }
}
