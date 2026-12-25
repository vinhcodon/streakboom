# Inert test of the Paws real-model trial (paws-trial-lib.ps1): canned replies on a clock of its own. No program, no window, no key, no request, no app data, no lock.
# It runs the real message list through a small model of the trial build's trace, then faults, each of which must end the run as incomplete or be reported. It proves
# the reading, the counting, the stops and the judgements, not the real program; the guard in the program has its own tests (app/src-tauri/src/trial.rs). Exit 0 all pass, 1 a failure.
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $here "paws-trial-lib.ps1")
$file = Join-Path $here "paws-trial-messages.json"
$order = @(([IO.File]::ReadAllText($file, [Text.Encoding]::UTF8) | ConvertFrom-Json).items)
$fails = 0; $n = 0
function T([bool]$ok, [string]$what) { $script:n++; if (-not $ok) { $script:fails++; Write-Host "FAIL  $what" } else { Write-Host "PASS  $what" } }
# a line of the trace; $M.edit may change or drop it
function W([int]$after, [string]$k, $v) {
  $M.now += $after; $M.seq++; $o = [ordered]@{ seq = $M.seq; ms = $M.now; k = $k }; foreach ($x in $v.Keys) { $o[$x] = $v[$x] }
  $s = ($o | ConvertTo-Json -Compress -Depth 8) + "`n"
  if ($M.edit) { $s = & $M.edit $k $o $s }
  [void]$M.log.Append($s)
}
function L([int]$after, [string]$t) { W $after "log" @{ t = $t } }
function Hit([string]$fault, [int]$at = 4) { $M.fault -eq $fault -and $M.sent -eq $at }
function Say([string]$pet, [string]$act, $to, [string]$text) {
  $M.line++; $id = $M.line; W 5 "line" @{ line = $id; pet = $pet; act = $act; to = @($to); text = $text }
  if ($act -eq "say" -and -not (Hit "unshown")) {
    $p = $pet; $w = @($to); if (Hit "rowspeaker") { $p = "peak" }; if (Hit "rowto") { $w = @("peak") }; if (Hit "rowid") { $id = 999 }
    W 500 "presented" @{ line = $id; pet = $p; to = $w }
    if (Hit "rowtwice") { W 5 "presented" @{ line = $id; pet = $p; to = $w } }
  }
}
function Ask([string]$pet, [string]$role, $to, [string]$words) {
  if ($M.fault -ne "uncounted") { $M.chat++ }
  $M.calls++; $id = $order[$M.sent - 1].id
  L 20 "usage chat=$($M.chat) day=2026-12-25 cool=off"; L 5 "call $pet $role"; L 5 "provider request: brain_chat"
  if (Hit "note") { L 5 "provider request: brain_remember"; W 1 "refused" @{ what = "request"; why = "brain_remember is not in the plan" }; return $false }
  W 5 "call" @{ n = $M.calls; id = $id; pet = $pet }
  if (Hit "nokeylater") { L 5 "brain_failed $pet invalid_key"; return $false }
  W 5 "attempt" @{ n = $M.calls; sent = ($M.mode -eq "real" -xor (Hit "sent")) }
  if (Hit "twice") { W 5 "attempt" @{ n = $M.calls + 1; sent = $true } }
  if (Hit "hang") { return $false }
  if ((Hit "fail" 5) -and $role -eq "first") { W 900 "result" @{ n = $M.calls; ok = $false; kind = "Server" }; $M.failedAt = $M.now; return $false }
  $raw = "[curious] $words"; if (Hit "otherwords") { $raw = "something else" }
  if ($M.mode -eq "smoke" -xor (Hit "canned")) { $raw = "[smoke] $words" }
  W 1500 "result" @{ n = $M.calls; ok = $true; text = $raw }
  if ($pet -eq "paws") { L 1 "brain paws provider=gemini model=$(if (Hit 'model') { 'm2' } else { 'm1' }) ok=true err= ms=1500" } else { L 1 "brain peak provider=gemini ok=true ms=1500" }
  if ($M.fault -eq "pass" -and $role -eq "second") { Say $pet "pass" "person" ""; return $true }
  if (Hit "empty") { Say $pet "gesture" "person" ""; return $true }
  if (Hit "wrongto") { $to = @("peak") }
  if (Hit "wrongspeaker") { $pet = "peak" }
  Say $pet "say" $to $words
  $true
}
$long = ("b" * 260) + [char]::ConvertFromUtf32(0x1F431)
$io = @{
  Now = { $M.now }; Exited = { $M.fault -eq "ended" -and $M.sent -ge 4 }
  Sleep = { param($ms) $M.now += $ms; if ($M.after -and $M.now -ge $M.after.at) { $a = $M.after; $M.after = $null; & $a.do } }
  Log = { $M.log.ToString() }; Input = { ($M.fault -eq "input" -and $M.sent -ge 4) }
  Kill = { $M.killed++; if ($M.fault -eq "notstopped") { "process 1 did not end within 10000 ms" } else { "" } }
  Start = { if ($M.fault -eq "nostart") { return }
    $items = @($order); if ($M.fault -eq "otherplan") { $items = @($order | Select-Object -Skip 1) }
    W 300 "start" @{ guard = "streakboom-trial-guard"; run = $(if ($M.fault -eq "otherrun") { "x" } else { "run-1" }); mode = $(if ($M.fault -eq "othermode") { "real" } else { $M.mode }); provider = "gemini"; model = "m1"; most = 20; plan = @{ v = 1; items = $items } }
    if ($M.fault -eq "earlycall") { L 5 "provider request: brain_models" } }
  Send = { param($c)
    if ($M.killed) { throw "sent after the end" }
    [void]$M.commands.Add($c)
    if ($c -eq "pawsinvite") { if ($M.fault -ne "nojoin") { L 900 "paws joined the chat" }; return }
    if ($c -eq "pinbox") { return }
    if ($c -eq "quiet:on") { $M.quiet = $true; if ($M.fault -eq "quietlate") { $M.after = @{ at = $M.now + 8000; do = { L 0 "quiet: the talk is cancelled" } } } elseif ($M.fault -ne "noquiet") { L 10 "quiet: the talk is cancelled" }; return }
    $text = $c.Substring(5); $M.sent++; $i = $order[$M.sent - 1]
    if (Hit "refused") { W 5 "refused" @{ what = "message"; why = "a message that is not M04" }; return }
    if (Hit "untaken") { return }
    W 5 "send" @{ id = $i.id; quiet = ($M.quiet -and $M.fault -ne "quietoff") }
    if ($M.quiet) { if ($M.fault -eq "loud") { [void](Ask "peak" "first" "person" "hi") } elseif ($M.fault -eq "loudline") { Say "peak" "say" "person" "hi" } else { Say "peak" "gesture" "person" ""; Say "paws" "gesture" "person" "" }; return }
    if (Hit "left") { L 5 "visit ended: the talk of the visit is dropped"; return }
    if (Hit "nokey" 1) { L 5 "line paws say to=person (authored, no brain) hm"; return }
    if ($i.relay) {
      $turnTo = if ($M.fault -eq "relayto") { "peak" } else { "paws" }; $by = if ($M.fault -eq "relayby") { "paws" } else { "peak" }
      if ($M.fault -notin @("relaylate", "norelay")) { Say $by "turn" $turnTo "" }; $M.now += 800
      $ok = Ask "paws" "relayed" "person" "one`ntwo"; if ($M.fault -eq "relaylate") { Say "peak" "turn" "paws" "" }
    } else {
      $to = @($i.to)
      if ($to.Count -eq 2) {
        if (-not (Ask "peak" "first" @("person", "paws") "a $($i.id)")) { return }
        if ($M.fault -ne "nobeat") { $M.now += 700 }
        [void](Ask "paws" "second" $(if ($i.id -eq "M05") { "peak" } else { "person" }) $(if ($i.id -eq "M12") { $long } else { "bbbbb" }))
      } else { [void](Ask $to[0] "first" "person" "c $($i.id)") } }
    if (Hit "late") { $M.after = @{ at = $M.now + 1200; do = { W 0 "call" @{ n = 99; id = "M04"; pet = "peak" } } } } }
}
function Run([string]$fault, [scriptblock]$edit = $null, [string]$mode = "real") {
  $script:M = @{ mode = $mode; now = [long]1766600000000; log = New-Object Text.StringBuilder; seq = 0; line = 0; chat = 100; calls = 0; sent = 0; quiet = $false; killed = 0; fault = $fault; edit = $edit; after = $null; failedAt = 0; commands = New-Object Collections.ArrayList }
  $script:TrialIO = $io; $script:TrialResult = $null
  Invoke-Trial $order "run-1" $mode "gemini" "m1" 100
  $script:TrialResult
}
$r = Run ""
T ($r.complete -and $r.bad.Count -eq 0 -and $r.sent -eq 16 -and $r.calls -eq 20 -and $r.attempts -eq 20 -and $M.killed -eq 1) "the whole list: 16 messages, 20 requests, 20 attempts ($($r.sent), $($r.calls), $($r.attempts); $($r.stop) $($r.bad -join '; '))"
T ($r.records.Count -eq 20 -and -not @($r.records | Where-Object { -not $_.text -or -not $_.complete -or $_.cut }).Count) "20 replies with words, all complete"
$said = @($M.commands | Where-Object { $_ -like "type:*" }); T (($said[13] -ceq "type:$($order[13].text)") -and $order[13].text[0] -eq [char]0x3053) "the text is sent as written, Japanese included"
$x = @($r.records | Where-Object { $_.id -eq "M04" })[0]; T ($x.pet -eq "paws" -and $x.role -eq "relayed" -and $x.text -ceq "one`ntwo") "the relay: Paws's line, its line break kept"
$x = @($r.records | Where-Object { $_.id -eq "M12" -and $_.pet -eq "paws" })[0]; T ($x.text -ceq $long) "a long line is whole, its last character included"
$x = @($r.records | Where-Object { $_.id -eq "M06" })[0]
T ($x.earlier.Count -eq 7 -and $x.earlier -contains "person: $($order[4].text)" -and $x.earlier -notcontains "person: $($x.asked)") "what Paws had heard: the last 8 lines, the message itself left out"
T (-not @($r.records | Where-Object { $_.earlier.Count -gt 7 }).Count) "nobody has heard more, the second pet included"
$x = @($r.records | Where-Object { $_.id -eq "M05" -and $_.pet -eq "paws" })[0]; T ($x.earlier[-1] -eq "peak: a M05" -and $x.to[0] -eq "peak") "the second pet has heard the first one's line; an aside keeps its addressee"
$x = @($r.records | Where-Object { $_.id -eq "M12" -and $_.pet -eq "peak" })[0]; T (-not @($x.earlier | Where-Object { $_ -like "*c M07*" }).Count) "Peak has not heard what was said to Paws alone"
$r = Run "" $null "smoke"; T ($r.complete -and $r.bad.Count -eq 0 -and $r.sent -eq 16 -and $r.calls -eq 20 -and $r.records.Count -eq 20 -and -not @($r.records | Where-Object { $_.text -match "smoke" }).Count) "a smoke run: the same list, canned answers ($($r.stop))"
$r = Run "othermode" $null "smoke"; T (-not $r.complete -and $r.stop -match "a real run, wanted a smoke one" -and -not $M.commands.Count -and $M.killed -eq 1) "a program in the real mode when a smoke run was asked: ended before Paws is invited ($($r.stop))"
$r = Run "sent" $null "smoke"; T (-not $r.complete -and $r.stop -match "not of a smoke run" -and $r.sent -eq 4) "an attempt that was sent, in a smoke run: $($r.stop)"
$r = Run "sent"; T (-not $r.complete -and $r.stop -match "not of a real run") "an attempt that was not sent, in a real run: $($r.stop)"
$r = Run "canned"; T (-not $r.complete -and $r.stop -match "not of a real run") "a canned answer in a real run: $($r.stop)"
# a real run needs a smoke run that passed AND whose runner finished; the record is the runner's own text (its real one is checked in paws-trial-dry.ps1)
$tmp = Join-Path ([IO.Path]::GetTempPath()) ("trial-smoke-" + [guid]::NewGuid().ToString("N")); New-Item -ItemType Directory "$tmp\t3b1" | Out-Null
$first = "runner: lease L; build sha256 B; data D (the approved test identifier, checked before backup and start); harness sha256 H"
$last = "run finished (exit 0: 0 every case passed, 1 a FAIL, 2 VOID); program stopped: True; restored: 9 files and folders, every hash matches; lock: released"
function Smoke($change, $record = @($first, $last), $done = "done", [switch]$Backup) {
  $o = @{ mode = "smoke"; outcome = "complete"; exit = 0; build = "B"; messages = "L" }; foreach ($k in $change.Keys) { $o[$k] = $change[$k] }; $o | ConvertTo-Json | Set-Content "$tmp\t3b1\run.json" -Encoding utf8
  Remove-Item "$tmp\runner.txt", "$tmp\done.txt", "$tmp\backup" -Recurse -ErrorAction SilentlyContinue
  if ($record) { $record | Set-Content "$tmp\runner.txt" }; if ($done) { $done | Set-Content "$tmp\done.txt" }; if ($Backup) { New-Item -ItemType Directory "$tmp\backup" | Out-Null }
  try { Assert-SmokeRun "$tmp\t3b1\run.json" "B" "L" "H"; "" } catch { $_.Exception.Message }
}
T ((Smoke @{}) -eq "") "a real run is let through after a smoke run of this build that passed and was cleaned up $(Smoke @{})"
foreach ($c in @{ mode = "real" }, @{ outcome = "incomplete" }, @{ exit = 1 }, @{ exit = $null }, @{ build = "X" }, @{ messages = "X" }) { $m = Smoke $c; T ($m -match "did not pass") "not after a smoke run with another $($c.Keys): $($m.Length) characters of refusal" }
foreach ($c in @(
  @("no done.txt", @($first, $last), "", "did not finish"), @("an empty done.txt", @($first, $last), " ", "did not finish"), @("no runner.txt", $null, "done", "no record of its runner"),
  @("no last line", @($first), "done", "not whole"), @("two last lines", @($first, $last, $last), "done", "not whole"), @("no first line", @($last), "done", "not whole"),
  @("another build in the runner", @(($first -replace "sha256 B", "sha256 X"), $last), "done", "another build"), @("another script", @(($first -replace "sha256 H", "sha256 X"), $last), "done", "another script"),
  @("a runner's exit 1", @($first, ($last -replace "exit 0:", "exit 1:")), "done", "exit 0"), @("no exit code", @($first, ($last -replace "exit 0:", "exit :")), "done", "exit 0"),
  @("a program not stopped", @($first, ($last -replace "stopped: True", "stopped: False")), "done", "not stopped"),
  @("a restore that does not match", @($first, ($last -replace "every hash matches", "RESTORE MISMATCH")), "done", "not put back"), @("no restore", @($first, ($last -replace "; restored: [^;]*", "; not restored: the program is still running")), "done", "not put back"),
  @("a lock that was kept", @($first, ($last -replace "released", "KEPT (report it to the coordinator)")), "done", "not released"))) { $m = Smoke @{} $c[1] $c[2]; T ($m -match $c[3]) "not after $($c[0]): $($m -replace [regex]::Escape($tmp), '...')" }
$m = Smoke @{} -Backup; T ($m -match "not put back") "not while its backup is still there"
$m = ""; try { Assert-SmokeRun "" "B" "L" "H" } catch { $m = $_.Exception.Message }; T ($m -match "needs the run.json") "nor without one"
Copy-Item "$tmp\t3b1\run.json" "$tmp\run.json"; $m = ""; try { Assert-SmokeRun "$tmp\run.json" "B" "L" "H" } catch { $m = $_.Exception.Message }; T ($m -match "not where the runner puts it") "nor with a run.json that was moved"
Remove-Item -LiteralPath $tmp -Recurse
$r = Run "pass"; T ($r.complete -and $r.bad.Count -eq 0 -and @($r.records | Where-Object { $_.act -eq "pass" }).Count -eq 5) "a second pet that passes is not a fault ($($r.stop))"
# each of these ends the run at once, the program with it, as incomplete: fault, reason, messages sent
foreach ($c in @(
  @("nostart", "wrote no plan", 0), @("otherplan", "another list", 0), @("otherrun", "another run", 0), @("earlycall", "not a chat request", 0), @("nojoin", "did not join", 0), @("nokey", "no key", 1),
  @("refused", "the guard refused", 4), @("untaken", "did not enter the talk", 4), @("note", "not a chat request", 4), @("twice", "without its own request", 4), @("model", "answered by", 4), @("nokeylater", "a request failed", 4),
  @("hang", "did not end within", 4), @("left", "the visit ended", 4), @("unshown", "did not end within", 4), @("late", "late request", 4), @("input", "keyboard or the mouse", 4), @("ended", "ended by itself", 4),
  @("rowspeaker", "the row of line", 4), @("rowto", "the row of line", 4), @("rowid", "without its line", 4), @("rowtwice", "(late row|without its line)", 4), @("wrongto", "goes to peak", 4), @("wrongspeaker", "not the answer to its own", 4), @("otherwords", "not in its reply", 4),
  @("relayto", "not as planned", 4), @("relayby", "not as planned", 4), @("relaylate", "before the other turned", 4), @("norelay", "before the other turned", 4),
  @("noquiet", "Quiet was not acknowledged", 15), @("quietlate", "Quiet was not acknowledged", 15), @("quietoff", "Quiet off", 16), @("loud", "", 16), @("loudline", "spoke in Quiet", 16))) {
  $r = Run $c[0]; T (-not $r.complete -and $r.stop -match $c[1] -and $M.killed -eq 1 -and @($M.commands | Where-Object { $_ -like "type:*" }).Count -eq $c[2]) "ends: $($c[0]): $($r.stop)" }
$r = Run "fail"; T (-not $r.complete -and $r.stop -match "provider failed \(Server\)" -and $r.calls -eq 6 -and $M.calls -eq 6 -and $M.now - $M.failedAt -le 400) "the first pet's request fails: ended before the second is asked ($($r.stop))"
$r = Run "unshown"; $x = @($r.records | Where-Object { $_.id -eq "M04" })[0]; T ($x -and -not $x.complete -and $x.cut) "a line whose row never came is kept as not complete"
$r = Run "notstopped"; T (-not $r.complete -and $r.stop -match "end of the program is not confirmed" -and $r.sent -eq 16) "a program whose end is not confirmed: $($r.stop)"
# the trace itself
$gap = { param($k, $o, $s) if ($o.seq -eq 40) { "" } else { $s } }; $r = Run "" $gap; T (-not $r.complete -and $r.stop -match "from line 39 to line 41") "a missing line: $($r.stop)"
$twice = { param($k, $o, $s) if ($o.seq -eq 40) { $s + $s } else { $s } }; $r = Run "" $twice; T (-not $r.complete -and $r.stop -match "to line 40") "a line twice: $($r.stop)"
$broken = { param($k, $o, $s) if ($o.seq -eq 40) { "{broken`n" } else { $s } }; $r = Run "" $broken; T (-not $r.complete -and $r.stop -match "does not read") "a malformed line: $($r.stop)"
$short = { param($k, $o, $s) if ($k -eq "presented" -and $M.sent -eq 4) { $s -replace '"to":[^\]]*\],?', '' -replace ',}', '}' } else { $s } }; $r = Run "" $short; T (-not $r.complete -and $r.stop -match "does not read") "a line without one of its fields: $($r.stop)"
$back = { param($k, $o, $s) if ($o.seq -eq 40) { $s -replace '"ms":\d+', '"ms":5' } else { $s } }; $r = Run "" $back; T (-not $r.complete -and $r.stop -match "back in time") "a line from before: $($r.stop)"
$io.Kill = { $M.killed++; [void]$M.log.Append('{"seq":'); "" }; $r = Run ""; T (-not $r.complete -and $r.stop -match "not whole") "the last line cut off at the end: $($r.stop)"
$io.Kill = { $M.killed++; W 0 "call" @{ n = 21; id = "M16"; pet = "peak" }; "" }; $r = Run ""; T (-not $r.complete -and $r.calls -eq 21 -and $r.stop) "a request written just before the end is still seen: $($r.stop)"
$io.Kill = { $M.killed++; "" }
$r = Run "empty"; T ($r.complete -and ($r.bad -join ";") -match "no words") "an answer without words is reported"
$r = Run "uncounted"; T ($r.complete -and ($r.bad -join ";") -match "the program counted") "a request the app did not count is reported"
$r = Run "nobeat"; T ($r.complete -and ($r.bad -join ";") -match "after the line before") "a second pet asked too early is reported"
Write-Host "$($n - $fails) of $n pass"; exit $(if ($fails) { 1 } else { 0 })
