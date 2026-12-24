# The live isolation checks of perf-run.ps1 (Codex on #9), run before any write: the runner backs up -Data into -Root and later clears -Data's
# children, so the two must never overlap, and no path on the way may be redirected (a junction or a symbolic link could send the backup, or the
# clearing, somewhere else). Read-only: it only looks at the paths and their attributes.

function Get-FullDir([string]$Path) { [System.IO.Path]::GetFullPath($Path).TrimEnd('\') }

# true if $Inner is $Outer or lies inside it (case-insensitive, whole path components only)
function Test-PathWithin([string]$Inner, [string]$Outer) {
  $i = (Get-FullDir $Inner).ToLowerInvariant(); $o = (Get-FullDir $Outer).ToLowerInvariant()
  $i -eq $o -or $i.StartsWith($o + '\')
}

# the first existing component of $Path, from the drive down, that is a reparse point (a junction or a symbolic link), or "" if none
function Get-RedirectOnPath([string]$Path) {
  $full = Get-FullDir $Path
  $parts = $full -split '\\'
  $cur = $parts[0]
  for ($k = 1; $k -lt $parts.Count; $k++) {
    $cur = $cur + '\' + $parts[$k]
    if (-not (Test-Path -LiteralPath $cur)) { break }
    if ((Get-Item -LiteralPath $cur -Force).Attributes -band [System.IO.FileAttributes]::ReparsePoint) { return $cur }
  }
  ""
}

function Assert-RunPaths([string]$Data, [string]$Root) {
  if (Test-PathWithin $Root $Data) { throw "-Root $Root is inside -Data $Data (or the same): the backup would sit in the folder the runner clears. Refused, nothing was written" }
  if (Test-PathWithin $Data $Root) { throw "-Data $Data is inside -Root ${Root}: the run's files and the data would mix. Refused, nothing was written" }
  foreach ($p in @(@("-Data", $Data), @("-Root", $Root))) {
    $r = Get-RedirectOnPath $p[1]
    if ($r) { throw "$($p[0]) $($p[1]) is redirected at $r (a junction or a symbolic link). Refused, nothing was written" }
  }
  # inside -Data too: clearing a folder that holds a junction could reach what it points to
  if (Test-Path -LiteralPath $Data) {
    $inner = @(Get-ChildItem -LiteralPath $Data -Recurse -Force -ErrorAction Stop | Where-Object { $_.Attributes -band [System.IO.FileAttributes]::ReparsePoint } | Select-Object -First 1)
    if ($inner.Count) { throw "-Data $Data holds a redirected entry ($($inner[0].FullName)). Refused, nothing was written" }
  }
}
