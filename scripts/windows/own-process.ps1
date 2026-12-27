# Which processes a live run may end: only the ones it started (Codex on T6, codex-ship65-t6-verdict-01). Dot-source this file.
# Windows gives a process id out again once its process has ended, and a second copy of a build has the same path, so neither the id alone nor the path names "ours".
#   Add-OwnProcess      right after a start: holds the process by its handle (Windows does not reuse an id while a handle is open) and writes id and start time down
#   Stop-OwnProcess     ends a process through the object held; one that has already ended is left alone. "" when it is over, else why not
#   Stop-RecordedOwn    for the runner, a process of its own: ends what the record names, only where the id AND the start time are those of the record.
#                       Returns what could not be ended, or could not be told, as texts; nothing is ended on a guess
function Add-OwnProcess([string]$record, $process, [string]$what) {
  try {
    $null = $process.Handle # opened now and kept by the object
    $line = [ordered]@{ id = $process.Id; started = $process.StartTime.ToUniversalTime().Ticks; what = $what } | ConvertTo-Json -Compress
  } catch { if ($process.HasExited) { return }; throw } # over before it could be read: nothing to end later
  [System.IO.File]::AppendAllText($record, $line + "`r`n", [System.Text.Encoding]::ASCII)
}
function Stop-OwnProcess($process, [int]$ms = 10000) {
  if (-not $process) { return "" }
  if ($process.HasExited) { return "" }
  try { $process.Kill() } catch { if (-not $process.HasExited) { return "process $($process.Id) could not be ended: $($_.Exception.Message)" } } # it ended by itself in between
  if ($process.WaitForExit($ms)) { "" } else { "process $($process.Id) did not end within $ms ms" }
}
function Stop-RecordedOwn([string]$record) {
  if (-not (Test-Path -LiteralPath $record)) { return }
  foreach ($line in @([System.IO.File]::ReadAllLines($record) | Where-Object { $_.Trim() })) {
    try { $e = $line | ConvertFrom-Json; $id = [int]$e.id; $started = [long]$e.started; if ($id -le 0 -or $started -le 0) { throw "no id or start time" } } catch { "a line of the start record cannot be read"; continue }
    $p = Get-Process -Id $id -ErrorAction SilentlyContinue
    if (-not $p) { continue }
    try { $null = $p.Handle; $ticks = $p.StartTime.ToUniversalTime().Ticks } catch { if (-not $p.HasExited) { "process $id cannot be told from the recorded one" }; continue }
    if ($ticks -ne $started) { continue } # the id was given to another process: ours is over, this one is not ours
    $why = Stop-OwnProcess $p; if ($why) { $why }
  }
}
