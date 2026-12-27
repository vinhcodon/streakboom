# T2b (ADR-0167 rows 3, 4, 5; ADR-0175): the handoff from Peak's solo reply to a group visit, on a RELEASE duo build, canned replies (STREAKBOOM_DUO_FAKE=1),
# Paws as a chat member (STREAKBOOM_PAWS_CHAT=1), no key. A test-only harness, separate from the product code.
#
# It makes no click and sends no key: every message goes in through the developer command file (`type:...`), the box is shown by `traysingle`, closed by
# `boxclose`, and Quiet is turned on and off by `quiet:on` / `quiet:off` (the page handler only; the saved preference is not touched). So nothing here relies on
# the keyboard staying in the box while a bubble appears (A4). Everything is judged from the program's own log (`duo-log.txt`, Unix milliseconds).
#
# The run's own boundaries (Codex's return on #24): the run starts on the harness's clock, before the program is started, and its judgement starts on the same
# clock just before the first message. Only well-formed lines of this run are read; a malformed line, or a line from before the program started, fails the run
# explicitly. A script error ends the run as VOID (exit 2), never as a quiet "0 PASS, 0 FAIL"; a FAIL exits 1.
#
# Plans (one per run of this script):
#   after   (ADR-0175's live check) solo A; only once A's line has ended its delivery, the invitation B and then C. Judged: A presented, then its read beat,
#           then B's entry commits, then C is dispatched; one call for Peak, Paws called only after the commit.
#   pending (row 3 order and ADR-0176, needs its own go) A, a plain P, B, C sent at once: P goes once A's call settled, without waiting for A's read beat; B
#           is dispatched only after A's and P's deliveries ended; C after B's entry.
#   close   (row 4, needs its own go) A, B, C sent at once, the box closed during A's read beat: B and C given back once, never dispatched; A's line still ends.
#   quiet   (row 5, needs its own go) A, B, C sent at once, Quiet on during A's read beat: B, held only on A's delivery, is kept and enters silently; C is
#           given back once; Quiet off replays nothing. (A plain message is not held (ADR-0176), so it is not part of this plan: it may have gone already.)
param([Parameter(Mandatory = $true)][ValidateSet("after", "pending", "close", "quiet")][string]$Plan,
      [Parameter(Mandatory = $true)][string]$Exe, [Parameter(Mandatory = $true)][string]$Out,
      [string]$Data = "$env:APPDATA\com.streakboom.duospike") # the test build's own data folder (a dry run passes another)
. (Join-Path $PSScriptRoot "duo-guard.ps1") $Exe
$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force $Out | Out-Null
# $data below is the parameter $Data (PowerShell names ignore case)
$logFile = Join-Path $Out "duo-handoff-log.txt"
"" | Set-Content -Encoding utf8 $logFile
$script:fails = 0; $script:passes = 0; $script:err = $null
function NowMs { [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() } # the same clock as the program's log lines
function Note([string]$kind, [string]$text) { $l = "{0} {1,-4} {2}" -f (Get-Date -Format "HH:mm:ss.fff"), $kind, $text; if ($kind -eq "FAIL") { $script:fails++ } elseif ($kind -eq "PASS") { $script:passes++ }; Write-Host $l; Add-Content -Encoding utf8 $logFile $l }
function Check([bool]$ok, [string]$text) { if ($ok) { Note "PASS" $text } else { Note "FAIL" $text } }
# one command, then wait until the program has read it (it removes the file), so that a second command never overwrites one not yet read
function Cmd([string]$command) {
  $f = Join-Path $data "duo-cmd.txt"
  Set-Content -Path $f -Value $command -Encoding ascii # no BOM: the program matches "type:" at the start of the line
  $end = (Get-Date).AddMilliseconds(3000); while ((Test-Path $f) -and (Get-Date) -lt $end) { Start-Sleep -Milliseconds 30 }
  if (Test-Path $f) { throw "the program did not read the command '$command' within 3 s" }
  Start-Sleep -Milliseconds 100
}
# the log: every line as written, and the well-formed lines of this run as (ms, text) pairs; nothing else is ever judged
function RawLines { @(Get-Content (Join-Path $data "duo-log.txt") -Encoding utf8 -ErrorAction SilentlyContinue) }
function Lines { @(RawLines | ForEach-Object { if ($_ -match '^(\d{13}) (.*)$') { $ms = [long]$matches[1]; if ($ms -ge $runStart) { [pscustomobject]@{ ms = $ms; t = $matches[2] } } } }) }
# how far the log can be trusted: lines that are not "<13-digit ms> <text>", and lines older than this run's start
function LogHealth { $raw = RawLines; $bad = @($raw | Where-Object { $_ -notmatch '^\d{13} ' }).Count; $old = @($raw | Where-Object { ($_ -match '^(\d{13}) ') -and ([long]$matches[1] -lt $runStart) }).Count; [pscustomobject]@{ total = $raw.Count; malformed = $bad; stale = $old } }
function First($pattern, [long]$after = $t0) { Lines | Where-Object { $_.ms -ge $after -and $_.t -match $pattern } | Select-Object -First 1 }
function Count($pattern) { @(Lines | Where-Object { $_.ms -ge $t0 -and $_.t -match $pattern }).Count }
function WaitLine($pattern, [int]$ms, [long]$after = $t0) { $end = (Get-Date).AddMilliseconds($ms); while ((Get-Date) -lt $end) { $l = First $pattern $after; if ($l) { return $l }; Start-Sleep -Milliseconds 100 }; return $null }
function Rel($l, $t0) { if ($l) { "+$($l.ms - $t0) ms" } else { "absent" } }

if (Get-Process streakboom* -ErrorAction SilentlyContinue) { throw "a streakboom program is running: not touching it (this script stops only what it starts)" }
if (-not (Test-Path (Join-Path $data "pet.json"))) { throw "no test data in $data" }
Remove-Item (Join-Path $data "duo-log.txt"), (Join-Path $data "duo.json"), (Join-Path $data "duo-cmd.txt") -ErrorAction SilentlyContinue
$env:STREAKBOOM_DUO = "1"; $env:STREAKBOOM_DUO_FAKE = "1"; $env:STREAKBOOM_PAWS_CHAT = "1"
Note "INFO" ("plan {0}; exe {1}; sha256 {2}" -f $Plan, $Exe, (Get-FileHash $Exe -Algorithm SHA256).Hash)
$runStart = NowMs; $t0 = $runStart # the run's start on the harness's own clock; $t0 moves to just before the first message
$p = Start-Process $Exe -PassThru
Note "INFO" "started pid $($p.Id)"
try {
  Start-Sleep 9
  Cmd "traysingle"; Start-Sleep -Milliseconds 1500 # the box is shown: a solo line is then the box's row (no bubble above Peak)
  $t0 = NowMs
  $A = "how are you today"; $B = "@paws come and see"; $C = "and the ball too"; $Plain = "and one more thing"
  if ($Plan -eq "after") {
    Cmd "type:$A"
    $del = WaitLine '^solo line (delivered|not shown|cut)' 20000 $t0
    Check ($null -ne $del -and $del.t -match 'delivered') "A's solo line ended its delivery ($(if ($del) { $del.t } else { 'none in 20 s' }))"
    Cmd "type:$B"; Cmd "type:$C"
  } elseif ($Plan -eq "quiet") {
    Cmd "type:$A"; Cmd "type:$B"; Cmd "type:$C"
    $pres = WaitLine '^box shows: no bubble for peak|^shown peak' 8000 $t0
    Cmd "quiet:on"
  } elseif ($Plan -eq "pending") {
    Cmd "type:$A"; Cmd "type:$Plain"; Cmd "type:$B"; Cmd "type:$C"
  } else {
    Cmd "type:$A"; Cmd "type:$B"; Cmd "type:$C"
    if ($Plan -eq "close") { $pres = WaitLine '^box shows: no bubble for peak|^shown peak' 8000 $t0; Cmd "boxclose" }
  }
  Start-Sleep 14 # every step settles: A's beat (at most 9 s), the entry (deadline 5 s), C's call
  if ($Plan -eq "quiet") { Cmd "quiet:off"; Start-Sleep 4 }
  $health = LogHealth
  Check ($health.malformed -eq 0 -and $health.stale -eq 0) "the program's log holds only this run's lines, all well formed ($($health.total) lines, $($health.malformed) malformed, $($health.stale) from before this run)"
  $runLines = Lines | Where-Object { $_.ms -ge $t0 }
  $runLines | ForEach-Object { Add-Content -Encoding utf8 (Join-Path $Out "duo-log-run.txt") ("{0} {1}" -f ($_.ms - $t0), $_.t) }
  $dA = First "^dispatch: $([regex]::Escape($A))" $t0
  $presA = First '^(box shows: no bubble for peak|shown peak)' $t0
  $delA = First '^solo line (delivered|not shown|cut)' $t0
  $dB = First "^dispatch: $([regex]::Escape($B))" $t0
  $dP = First "^dispatch: $([regex]::Escape($Plain))" $t0
  $lastDel = Lines | Where-Object { $_.ms -ge $t0 -and $_.t -match '^solo line (delivered|not shown|cut)' -and (-not $dB -or $_.ms -le $dB.ms) } | Select-Object -Last 1
  $com = First '^entry g=\d+: committed' $t0
  $dC = First "^dispatch: $([regex]::Escape($C))" $t0
  Note "INFO" "A dispatched $(Rel $dA $t0); presented $(Rel $presA $t0); delivery $(if ($delA) { $delA.t } else { 'absent' }) $(Rel $delA $t0); B dispatched $(Rel $dB $t0); commit $(Rel $com $t0) $(if ($com) { $com.t }); C dispatched $(Rel $dC $t0)"
  $beat = [Math]::Min(9000, 1500 + 55 * "Fine, as usual.".Length)
  switch ($Plan) {
    { $_ -in "after", "pending" } {
      Check ($presA -and $delA -and $delA.t -match 'delivered' -and ($delA.ms - $presA.ms) -ge ($beat - 50)) "A's line was presented and held for its read beat ($beat ms expected; $(if ($presA -and $delA) { $delA.ms - $presA.ms } else { '?' }) ms seen)"
      Check ($dB -and $delA -and $dB.ms -ge $delA.ms) "B was dispatched only after A's delivery ended"
      if ($Plan -eq "pending") {
        Check ($dP -and $delA -and $dP.ms -lt $delA.ms) "the plain P was not held for A's read beat (dispatched $(Rel $dP $t0), A's delivery ended $(Rel $delA $t0))"
        Check ((Count '^solo line delivered') -ge 2 -and $dB -and $lastDel -and $dB.ms -ge $lastDel.ms -and (Count '^solo line (delivered|not shown|cut)') -ge 2) "B waited for every solo delivery before it (the last ended $(Rel $lastDel $t0))"
      }
      Check ($com -and $com.t -notmatch 'Quiet') "B's entry committed"
      Check ($dC -and $com -and $dC.ms -ge $com.ms) "C was dispatched after B's entry"
      $solo = if ($Plan -eq "pending") { 2 } else { 1 }
      Check ((Count '^call peak solo') -eq $solo) "$solo solo call(s) for Peak (A$(if ($Plan -eq 'pending') { ' and P' }))"
      $paws = First '^call paws' $t0
      Check ($paws -and $com -and $paws.ms -ge $com.ms) "Paws was called only after the commit"
    }
    "close" {
      $back = First '^box closed: a queued invitation and \d+ message\(s\) behind it given back' $t0
      Check ($null -ne $back -and $back.t -match 'and 1 message') "B and C were given back on the close ($(if ($back) { $back.t } else { 'no line' }))"
      Check ($null -eq $dB -and $null -eq $dC -and $null -eq $com) "neither B nor C was dispatched, no entry"
      Check ($null -ne (First '^return r\d+ acknowledged by the box' $t0)) "the return was acknowledged by the box"
      Check ($delA -and $delA.t -match 'delivered') "A's line still ended its delivery"
    }
    "quiet" {
      $back = First '^quiet: an invitation stays queued, \d+ other message\(s\) given back' $t0
      Check ($null -ne $back -and $back.t -match ', 1 other') "C was given back on Quiet ($(if ($back) { $back.t } else { 'no line' }))"
      Check ($null -ne $dB -and $null -eq $dC) "B stayed and was dispatched; C was not"
      Check ($com -and $com.t -match 'Quiet') "B's entry committed silently ($(if ($com) { $com.t } else { 'none' }))"
      Check ((Count '^call paws') -eq 0) "no call for Paws in Quiet"
    }
  }
} catch {
  $script:err = $_
  Note "VOID" ("a script error ends the run, which is void: {0} (line {1})" -f $_.Exception.Message, $_.InvocationInfo.ScriptLineNumber)
} finally {
  Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
  Remove-Item Env:STREAKBOOM_DUO, Env:STREAKBOOM_DUO_FAKE, Env:STREAKBOOM_PAWS_CHAT -ErrorAction SilentlyContinue
  Copy-Item (Join-Path $data "duo-log.txt") (Join-Path $Out "duo-log.txt") -ErrorAction SilentlyContinue
  if ($script:err) { Note "INFO" "done: VOID, a script error ($($script:passes) PASS, $($script:fails) FAIL before it)" }
  elseif ($script:fails -gt 0) { Note "INFO" "done: FAILED, $($script:passes) PASS, $($script:fails) FAIL" }
  else { Note "INFO" "done: $($script:passes) PASS, $($script:fails) FAIL" }
}
if ($script:err) { exit 2 } elseif ($script:fails -gt 0) { exit 1 } else { exit 0 }
