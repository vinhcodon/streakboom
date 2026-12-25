# One check for the old duo scripts: they write the developer command file or count on canned replies, and both exist in the test build only (ADR-0205). Run
# against any other build they would type into a program that answers with the person's own key. Call it before anything is started:
#   . (Join-Path $PSScriptRoot "duo-guard.ps1") $Exe
param([string]$GuardExe)
# Since 84091a8 every build carries the duospike text, so the text alone cannot tell (Codex on #29): the build record beside the exe and the SHA-256 the
# coordinator approved decide (exe-identity.ps1). The approved SHA-256 comes from the environment variable SBTEST_APPROVED_SHA256; without it every old
# script refuses (they are not migrated). The name has no STREAKBOOM_ prefix, so it is not one of the program's own variables.
if (-not $GuardExe -or -not (Test-Path -LiteralPath $GuardExe)) { throw "no build at '$GuardExe': refused, nothing was started" }
. (Join-Path $PSScriptRoot "exe-identity.ps1")
if (-not $env:SBTEST_APPROVED_SHA256) { throw "no approved SHA-256 (the coordinator sets SBTEST_APPROVED_SHA256): refused, nothing was started" }
try { Assert-ExeIdentity -Exe $GuardExe -Data "$env:APPDATA\com.streakboom.duospike" -ApprovedSha256 @($env:SBTEST_APPROVED_SHA256 -split ',') }
catch { throw "$GuardExe is not shown to be the duospike test build (tauri.duospike.conf.json): $($_.Exception.Message)" }
