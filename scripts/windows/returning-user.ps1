# A test run that is not about first-install cards starts as a returning user: the tour is done and the consent card has been asked its two times, unanswered. The quiet update check is off
# (no network call and no update card in a run).
# Written into the test data folder after the runner's backup (the runner restores it). Shared by the duo harnesses (dot-source it).
function Set-ReturningUser([string]$Data) {
  [IO.File]::WriteAllText((Join-Path $Data "pet.json"), '{"v":1,"tour":{"done":true},"telemetry":{"consent":"unset","asks":2},"settings":{"updates":"off"}}') # UTF-8 without a BOM
}
