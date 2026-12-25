# The live-test lock of ADR-0190 decision 6, for the managed scripts of the duo line (dot-source this file). One file, D:\Claude\projects\streakboom-live.lock, JSON:
# a unique lease id, owner, session or thread, ticket, purpose, started, expires (at most 90 minutes after started). The coordinator books the slot and the holder
# creates the file (create-new, atomic) before starting a streakboom program, sending any input, or reading, writing or backing up the test or real app data.
# A managed script holds the exact lease: it is given the lease id, checks it here, records it, and refuses when the lock is missing, unreadable, invalid, expired,
# longer than 90 minutes, or held by another lease. It releases only after its program has stopped and its data restore is done, and only if the lease id still
# matches; a stale lock is never taken over (only the coordinator removes one). Dry runs use a scratch lock file and the same code.
#
# The field names are read as the ADR lists them; the lease id is read from the first of `lease`, `leaseId`, `lease_id`, `id` that is present (the ADR does not fix
# the spelling; the dry run's lock files use `lease`). `started` and `expires` are ISO 8601 times.
$script:LiveLockDefault = "D:\Claude\projects\streakboom-live.lock"
$script:LiveLockMaxMinutes = 90

function Get-LiveLock([string]$Path) {
  if (-not (Test-Path -LiteralPath $Path)) { throw "VOID: the live-test lock is missing ($Path): no slot booked, nothing started" }
  try { $j = Get-Content -LiteralPath $Path -Raw -Encoding utf8 | ConvertFrom-Json } catch { throw "VOID: the live-test lock cannot be read or is not valid JSON: nothing started" }
  if (-not $j) { throw "VOID: the live-test lock is empty: nothing started" }
  $id = $null; foreach ($n in @("lease", "leaseId", "lease_id", "id")) { if ($j.PSObject.Properties[$n] -and $j.$n) { $id = [string]$j.$n; break } }
  if (-not $id) { throw "VOID: the live-test lock has no lease id: nothing started" }
  try { $started = [DateTimeOffset]::Parse([string]$j.started); $expires = [DateTimeOffset]::Parse([string]$j.expires) } catch { throw "VOID: the live-test lock has no valid started and expires times: nothing started" }
  [pscustomobject]@{ id = $id; owner = [string]$j.owner; ticket = [string]$j.ticket; purpose = [string]$j.purpose; started = $started; expires = $expires }
}

# Returns the lease record when the file holds exactly `$Lease` and it is in force, else throws a VOID. `$NeedMinutes`: the run needs at least this long.
function Assert-LiveLease([string]$Path, [string]$Lease, [int]$NeedMinutes = 0) {
  if (-not $Lease) { throw "VOID: no lease id was given: the run holds no live-test lock, nothing started" }
  $l = Get-LiveLock $Path
  if ($l.id -ne $Lease) { throw "VOID: the live-test lock is held by another lease: nothing started" }
  $now = [DateTimeOffset]::UtcNow
  if ($l.expires -le $now) { throw "VOID: the live-test lease has expired: nothing started (only the coordinator removes a stale lock)" }
  if (($l.expires - $l.started).TotalMinutes -gt $script:LiveLockMaxMinutes) { throw "VOID: the live-test lease is longer than $script:LiveLockMaxMinutes minutes: not a booked slot" }
  if ($NeedMinutes -gt 0 -and ($l.expires - $now).TotalMinutes -lt $NeedMinutes) { throw ("VOID: the live-test lease has {0:N0} min left and the run needs {1}: book a new slot" -f ($l.expires - $now).TotalMinutes, $NeedMinutes) }
  $l
}

# Release: only if the file still holds exactly this lease. Returns $true when released, $false when it did not (the lock stays, the caller reports it).
function Remove-LiveLease([string]$Path, [string]$Lease) {
  try { $l = Get-LiveLock $Path } catch { return $false }
  if ($l.id -ne $Lease) { return $false }
  try { Remove-Item -LiteralPath $Path -Force -ErrorAction Stop; return $true } catch { return $false }
}

# For the dry run's proof only (and as the example of the atomic create-new): the coordinator or the holder creates the real file. FileMode CreateNew fails if the
# file exists, so two creators never both succeed. Returns the lease id, or $null when the lock is already held.
function New-LiveLease([string]$Path, [string]$Owner, [string]$Ticket, [string]$Purpose, [int]$Minutes = 60) {
  if ($Minutes -gt $script:LiveLockMaxMinutes) { throw "a lease is at most $script:LiveLockMaxMinutes minutes" }
  $id = [guid]::NewGuid().ToString()
  $now = [DateTimeOffset]::UtcNow
  $json = ([ordered]@{ lease = $id; owner = $Owner; ticket = $Ticket; purpose = $Purpose; started = $now.ToString("o"); expires = $now.AddMinutes($Minutes).ToString("o") } | ConvertTo-Json)
  try { $fs = [System.IO.File]::Open($Path, [System.IO.FileMode]::CreateNew, [System.IO.FileAccess]::Write, [System.IO.FileShare]::None) } catch [System.IO.IOException] { return $null }
  try { $b = (New-Object System.Text.UTF8Encoding($false)).GetBytes($json); $fs.Write($b, 0, $b.Length) } finally { $fs.Dispose() }
  $id
}
