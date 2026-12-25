# One check for the old duo scripts: they write the developer command file or count on canned replies, and both exist in the test build only (ADR-0205). Run
# against any other build they would type into a program that answers with the person's own key. Call it before anything is started:
#   . (Join-Path $PSScriptRoot "duo-guard.ps1") $Exe
param([string]$GuardExe)
# Since 84091a8 every build carries the duospike text, so the text alone cannot tell (Codex on #29): the build record beside the exe decides (exe-identity.ps1).
if (-not $GuardExe -or -not (Test-Path -LiteralPath $GuardExe)) { throw "no build at '$GuardExe': refused, nothing was started" }
. (Join-Path $PSScriptRoot "exe-identity.ps1")
try { Assert-ExeIdentity -Exe $GuardExe -Data "$env:APPDATA\com.streakboom.duospike" -NoPin }
catch { throw "$GuardExe is not shown to be the duospike test build (tauri.duospike.conf.json): $($_.Exception.Message)" }
