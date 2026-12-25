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
  # a build that does not log the requests it lets through could not show one in the log scan below (Codex on #9)
  if (-not $text.Contains("provider request: ")) { throw "the build $Exe does not log a provider request it lets through (no 'provider request: '): the log scan could not see one. Refused, nothing was started" }
}

# The run's copied log. An attempt admitted past the guard is "provider request: <command>" (the duospike build from 76039f7 writes it before the key is
# read, Codex on #9) or the older "brain peak|paws provider=..." after a reply; either fails the run. It is a request let through, not proof that the
# network was reached. A refusal is "provider blocked: <command>".
function Get-ProviderUse([string[]]$Lines) {
  $Lines = @($Lines)
  [pscustomobject]@{
    admitted = @($Lines | Where-Object { $_ -match '^\d{13} (provider request: \S|brain (peak|paws) provider=)' }).Count
    refused = @($Lines | Where-Object { $_ -match '^\d{13} provider blocked: \S' }).Count
  }
}
