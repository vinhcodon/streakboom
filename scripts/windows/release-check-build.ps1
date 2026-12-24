# Builds the release-check build (ADR-0205 point 5, V-255; docs/plans/release-check.md) and writes its build record. Since 84091a8 every build carries the
# text of both test identifiers, so the exe's strings cannot tell this build from duospike: release-check.ps1 trusts the record (config, commit, sha256) and
# what the program does at its start, never the strings alone.
# It starts no Streakboom program and touches no data. It refuses a checkout with changes, because the record's commit would not be the source.
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\windows\release-check-build.ps1 -Out <new folder>
# Result: <Out>\streakboom-releasecheck-<commit7>.exe and <Out>\streakboom-releasecheck-<commit7>.exe.build.json
param([Parameter(Mandatory = $true)][string]$Out)
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$repo = (Resolve-Path (Join-Path $here "..\..")).Path
$config = "src-tauri/tauri.releasecheck.conf.json"
$identifier = "com.streakboom.releasecheck"
if (Test-Path -LiteralPath $Out) { Write-Output "REFUSED: $Out exists: give a new folder"; exit 2 }
$dirty = @(git -C $repo status --porcelain --untracked-files=no)
if ($dirty.Count) { Write-Output "REFUSED: the checkout has changes; the record's commit would not be the source:`n$($dirty -join "`n")"; exit 2 }
$cfg = Get-Content -LiteralPath (Join-Path $repo "app\$config") -Raw | ConvertFrom-Json
if ($cfg.identifier -ne $identifier) { Write-Output "REFUSED: $config does not set $identifier"; exit 2 }
$commit = (git -C $repo rev-parse HEAD).Trim()
Push-Location (Join-Path $repo "app")
try {
  & npm run tauri build -- --no-bundle --config $config
  $code = $LASTEXITCODE
  & git checkout -- src-tauri/Cargo.toml 2>$null # the Tauri CLI rewrites it on Windows (V-178)
} finally { Pop-Location }
if ($code -ne 0) { Write-Output "the build failed (exit $code)"; exit 1 }
if (@(git -C $repo status --porcelain --untracked-files=no).Count) { Write-Output "the build left changes in the checkout: look before using it"; exit 1 }
New-Item -ItemType Directory -Path $Out | Out-Null
$exe = Join-Path $Out ("streakboom-releasecheck-{0}.exe" -f $commit.Substring(0, 7))
Copy-Item (Join-Path $repo "app\src-tauri\target\release\streakboom.exe") $exe
[ordered]@{
  identifier = $identifier; config = $config; commit = $commit
  sha256 = (Get-FileHash -LiteralPath $exe -Algorithm SHA256).Hash; builtUtc = [DateTime]::UtcNow.ToString("o")
} | ConvertTo-Json | Set-Content -LiteralPath "$exe.build.json" -Encoding utf8
Write-Output "built $exe from $commit; record $exe.build.json"
