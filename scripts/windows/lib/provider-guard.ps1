# No T5 run contacts a provider (C1 and C2, 2026-12-23). The guard is in the build from C2's a1868eb on: with STREAKBOOM_DUO_FAKE=1, or with
# STREAKBOOM_TEST_NO_BRAIN=1 in the duospike build, every command that would reach a provider is refused before the key is read and logged as
# "provider blocked: <command>". A build without the guard (main before a1868eb) ignores the variable, so it is refused before the start.
# Read-only: it reads the exe and the copied log, never the data folder.

# Fail closed: the exe must carry both the variable's name and the refusal's text (the way exe-identity.ps1 looks for the identifier).
function Assert-ProviderGuard([string]$Exe) {
  if (-not (Test-Path -LiteralPath $Exe)) { throw "no build at ${Exe}: refused" }
  $text = [System.Text.Encoding]::GetEncoding(28591).GetString([System.IO.File]::ReadAllBytes($Exe))
  foreach ($needle in @("STREAKBOOM_TEST_NO_BRAIN", "provider blocked: ")) {
    if (-not $text.Contains($needle)) { throw "the build $Exe lacks the provider guard (no '$needle'; it first exists at a1868eb): it could call a provider with the stored key. Refused, nothing was started" }
  }
}

# The run's copied log: a request line ("brain peak provider=..." or "brain paws provider=...") means a provider was contacted; refusals are counted.
function Get-ProviderUse([string[]]$Lines) {
  $Lines = @($Lines)
  [pscustomobject]@{
    requests = @($Lines | Where-Object { $_ -match ' brain (peak|paws) provider=' }).Count
    refused = @($Lines | Where-Object { $_ -match ' provider blocked: brain_' }).Count
  }
}
