# Builds a test build, duospike or releasecheck, and writes its build record (ADR-0205, V-255; Codex on #29, 2026-12-25). Since 84091a8 every build
# carries the text of both test identifiers, so the exe's strings cannot tell one test build from the other: Assert-ExeIdentity (exe-identity.ps1) trusts
# the record (identifier, config, commit, SHA-256) and the SHA-256 the caller approved, never the strings alone.
# It starts no Streakboom program and touches no data. It refuses a checkout with changes, because the record's commit would not be the source.
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\windows\test-build.ps1 -Identifier duospike -Out <new folder>
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\windows\test-build.ps1 -Identifier releasecheck -Out <new folder>
# Result: <Out>\streakboom-<identifier>-<commit7>.exe and the record <Out>\streakboom-<identifier>-<commit7>.exe.build.json
param([Parameter(Mandatory = $true)][ValidateSet("duospike", "releasecheck")][string]$Identifier, [Parameter(Mandatory = $true)][string]$Out)
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$repo = (Resolve-Path (Join-Path $here "..\..")).Path
$config = "src-tauri/tauri.$Identifier.conf.json"
$identifier = "com.streakboom.$Identifier"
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
$exe = Join-Path $Out ("streakboom-{0}-{1}.exe" -f $Identifier, $commit.Substring(0, 7))
Copy-Item (Join-Path $repo "app\src-tauri\target\release\streakboom.exe") $exe
[ordered]@{
  identifier = $identifier; config = $config; commit = $commit
  sha256 = (Get-FileHash -LiteralPath $exe -Algorithm SHA256).Hash; builtUtc = [DateTime]::UtcNow.ToString("o")
} | ConvertTo-Json | Set-Content -LiteralPath "$exe.build.json" -Encoding utf8
Write-Output "built $exe from $commit; record $exe.build.json"
