# One check for the old duo scripts: they write the developer command file or count on canned replies, and both exist in the test build only (ADR-0205). Run
# against any other build they would type into a program that answers with the person's own key. Call it before anything is started:
#   . (Join-Path $PSScriptRoot "duo-guard.ps1") $Exe
param([string]$GuardExe)
if (-not $GuardExe -or -not (Test-Path -LiteralPath $GuardExe)) { throw "no build at '$GuardExe': refused, nothing was started" }
$guardText = [System.Text.Encoding]::GetEncoding(28591).GetString([System.IO.File]::ReadAllBytes($GuardExe))
if (-not $guardText.Contains("com.streakboom.duospike") -or $guardText.Contains("com.streakboom.app")) {
  throw "$GuardExe is not the duospike test build (tauri.duospike.conf.json): canned replies and the command file do not work there. Refused, nothing was started"
}
