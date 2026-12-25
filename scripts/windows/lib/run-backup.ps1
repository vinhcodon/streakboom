# The record of a run's own backup: run-t3b1.ps1 writes it after the backup was compared with the data folder; a harness that empties the data folder checks it first,
# so that any folder called "backup" is not taken for this run's. Read-only except for the record itself. Dot-source it, after path-guard.ps1.
# every file and folder below $dir, hidden ones included: names and contents
function Get-FolderHash([string]$dir) {
  $full = Get-FullDir $dir
  $lines = @(Get-ChildItem -LiteralPath $full -Recurse -Force -ErrorAction Stop | ForEach-Object { "{0} {1}" -f $_.FullName.Substring($full.Length).TrimStart('\').ToLowerInvariant(), $(if ($_.PSIsContainer) { "folder" } else { (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256 -ErrorAction Stop).Hash }) } | Sort-Object)
  $sha = [System.Security.Cryptography.SHA256]::Create()
  try { ([BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($lines -join "`n"))) -replace "-", "") + ":" + $lines.Count } finally { $sha.Dispose() }
}
# Throws if the folder a run writes into is already there or redirected: an existing one could be a junction to another place, or hold an earlier run
function Assert-FreshLeaf([string]$dir) {
  $r = Get-RedirectOnPath $dir; if ($r) { throw "$dir is redirected at $r (a junction or a symbolic link). Refused, nothing was written" }
  if ((Test-Path -LiteralPath $dir) -or (Get-Item -LiteralPath $dir -Force -ErrorAction SilentlyContinue)) { throw "$dir is already there: a run never writes over an earlier one. Refused, nothing was written" }
}
function Write-BackupRecord([string]$Root, [string]$Data, [string]$Lease) {
  $d = Get-FolderHash $Data; $b = Get-FolderHash (Join-Path $Root "backup")
  if ($d -ne $b) { throw "the backup does not match the data folder" }
  [ordered]@{ lease = $Lease; data = (Get-FullDir $Data); backup = (Get-FullDir (Join-Path $Root "backup")); hash = $b; utc = [DateTime]::UtcNow.ToString("o") } | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $Root "backup.json") -Encoding ascii
}
# Throws unless $Root holds the record of a backup of exactly this data folder, made under this lease, and backup, data and record still agree.
function Assert-BackupRecord([string]$Root, [string]$Data, [string]$Lease) {
  $bak = Join-Path $Root "backup"; $file = Join-Path $Root "backup.json"
  if (-not (Test-Path -LiteralPath $bak) -or -not (Test-Path -LiteralPath $file)) { throw "no backup of this run in ${Root}: start this through run-t3b1.ps1 -Harness" }
  try { $r = Get-Content -LiteralPath $file -Raw | ConvertFrom-Json } catch { throw "the record of the backup does not read ($file)" }
  if (-not $Lease -or $r.lease -cne $Lease) { throw "the backup in $Root belongs to another lease" }
  if ($r.data -ne (Get-FullDir $Data) -or $r.backup -ne (Get-FullDir $bak)) { throw "the backup in $Root is of another folder ($($r.data))" }
  if ((Get-FolderHash $bak) -ne $r.hash) { throw "the backup in $Root is not as it was recorded" }
  if ((Get-FolderHash $Data) -ne $r.hash) { throw "the data folder has changed since its backup" }
}
