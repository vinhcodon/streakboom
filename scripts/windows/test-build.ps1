# Builds a test build, duospike or releasecheck, and writes its build record (ADR-0205, V-255; Codex on #29, 2026-12-25). Since 84091a8 every build
# carries the text of both test identifiers, so the exe's strings cannot tell one test build from the other: Assert-ExeIdentity (exe-identity.ps1) trusts
# the record (identifier, config, commit, SHA-256) and the SHA-256 the caller approved, never the strings alone.
# It starts no Streakboom program and touches no data. It refuses a checkout with changes, because the record's commit would not be the source.
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\windows\test-build.ps1 -Identifier duospike -Out <new folder>
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\windows\test-build.ps1 -Identifier releasecheck -Out <new folder>
# -Trial (duospike only): the build of the Paws real-model trial, with its guard (app/src-tauri/src/trial.rs), named and recorded as such. Every build is looked at
# afterwards (scripts/trial-build-check.mjs): the guard must be in a trial build and in no other.
# Result: <Out>\streakboom-<identifier>-<commit7>.exe and the record <Out>\streakboom-<identifier>-<commit7>.exe.build.json
param([Parameter(Mandatory = $true)][ValidateSet("duospike", "releasecheck")][string]$Identifier, [Parameter(Mandatory = $true)][string]$Out, [switch]$Trial)
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$repo = (Resolve-Path (Join-Path $here "..\..")).Path
$config = "src-tauri/tauri.$Identifier.conf.json"
$appId = "com.streakboom.$Identifier"
if ($Trial -and $Identifier -ne "duospike") { Write-Output "REFUSED: the trial build is a duospike build"; exit 2 }
if (Test-Path -LiteralPath $Out) { Write-Output "REFUSED: $Out exists: give a new folder"; exit 2 }
$dirty = @(git -C $repo status --porcelain --untracked-files=no)
if ($dirty.Count) { Write-Output "REFUSED: the checkout has changes; the record's commit would not be the source:`n$($dirty -join "`n")"; exit 2 }
$cfg = Get-Content -LiteralPath (Join-Path $repo "app\$config") -Raw | ConvertFrom-Json
if ($cfg.identifier -ne $appId) { Write-Output "REFUSED: $config does not set $appId"; exit 2 }
$commit = (git -C $repo rev-parse HEAD).Trim()
# A target folder of this checkout's own: this machine's cargo configuration points every checkout at one shared folder, where another session's build
# could replace the exe between this build and its copy.
$target = Join-Path $repo "app\src-tauri\target"
$built = Join-Path $target "release\streakboom.exe"
if (Test-Path -LiteralPath $built) { Remove-Item -LiteralPath $built } # so that the exe copied below can only be this build's
$started = [DateTime]::UtcNow
$savedTarget = $env:CARGO_TARGET_DIR; $savedTrial = $env:STREAKBOOM_TRIAL_BUILD
Push-Location (Join-Path $repo "app")
try {
  $env:CARGO_TARGET_DIR = $target
  $env:STREAKBOOM_TRIAL_BUILD = $(if ($Trial) { "1" } else { $null })
  & npm run tauri build -- --no-bundle --config $config
  $code = $LASTEXITCODE
  & git checkout -- src-tauri/Cargo.toml 2>$null # the Tauri CLI rewrites it on Windows (V-178)
} finally { Pop-Location; $env:CARGO_TARGET_DIR = $savedTarget; $env:STREAKBOOM_TRIAL_BUILD = $savedTrial }
if ($code -ne 0) { Write-Output "the build failed (exit $code)"; exit 1 }
if (@(git -C $repo status --porcelain --untracked-files=no).Count) { Write-Output "the build left changes in the checkout: look before using it"; exit 1 }
if (-not (Test-Path -LiteralPath $built) -or (Get-Item -LiteralPath $built).LastWriteTimeUtc -lt $started.AddSeconds(-2)) { Write-Output "no exe from this build at $built"; exit 1 }
& node (Join-Path $repo "scripts\trial-build-check.mjs") $(if ($Trial) { "trial" } else { "ordinary" }) $built (Join-Path $repo "app\build")
if ($LASTEXITCODE -ne 0) { Write-Output "the build holds the trial's guard where it must not, or lacks it"; exit 1 }
New-Item -ItemType Directory -Path $Out | Out-Null
$exe = Join-Path $Out ("streakboom-{0}{1}-{2}.exe" -f $Identifier, $(if ($Trial) { "-trial" }), $commit.Substring(0, 7))
Copy-Item -LiteralPath $built $exe
[ordered]@{
  identifier = $appId; config = $config; commit = $commit; trial = [bool]$Trial
  sha256 = (Get-FileHash -LiteralPath $exe -Algorithm SHA256).Hash; builtUtc = [DateTime]::UtcNow.ToString("o")
} | ConvertTo-Json | Set-Content -LiteralPath "$exe.build.json" -Encoding utf8
Write-Output "built $exe from $commit; record $exe.build.json"
