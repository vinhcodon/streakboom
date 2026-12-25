# Inert test of the Paws real-model trial (paws-trial-lib.ps1): canned replies on a clock of its own. No program, no window, no key, no request, no app data, no lock.
# It runs the real message list through a small model of the program's log, then faults of the model, each of which must stop the run or be reported. It proves the
# counting, the stops and the judgements, not the real program. Exit 0 all pass, 1 a failure.
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $here "paws-trial-lib.ps1")
$order = @(([IO.File]::ReadAllText((Join-Path $here "paws-trial-messages.json"), [Text.Encoding]::UTF8) | ConvertFrom-Json).items)
$fails = 0; $n = 0
function T([bool]$ok, [string]$what) { $script:n++; if (-not $ok) { $script:fails++; Write-Host "FAIL  $what" } else { Write-Host "PASS  $what" } }
function Log([int]$after, [string]$t) { $M.now += $after; [void]$M.log.Append("$($M.now) $(if ($t.Length -gt 200) { $t.Substring(0, 200) } else { $t })`r`n") }
function Ask([string]$pet, [string]$role, [string]$to, [string]$words) {
  if ($M.fault -ne "uncounted") { $M.chat++ }
  Log 20 "usage chat=$($M.chat) day=2026-12-25 cool=off"; Log 5 "call $pet $role"; Log 5 "provider request: brain_chat"; $M.asked++
  $f = $M.fault -and $M.sent -eq 4
  if ($f -and $M.fault -eq "note") { Log 5 "provider request: brain_remember"; $M.asked++ }
  if ($f -and $M.fault -eq "twice") { Log 5 "provider request: brain_chat"; Log 5 "provider request: brain_chat"; $M.asked += 2 }
  if ($f -and $M.fault -eq "hang") { return $false }
  if (($f -and $M.fault -in @("fail", "failsilent")) -or ($M.fault -eq "failsecond" -and $M.sent -eq 5 -and $role -eq "second")) {
    if ($pet -eq "paws") { Log 900 "brain paws provider=gemini model=m1 ok=false err=Network ms=900" } else { Log 900 "brain peak provider=gemini ok=false ms=900" }
    Log 5 "brain_failed $pet network"; Log 5 "line $pet gesture to=person "
    if ($M.fault -eq "fail") { Log 5 "error line peak network"; Log 5 "line peak say to=person I can't reach the internet right now."; Log 500 "presented peak row with idle (mood neutral)" }
    return $false }
  if ($pet -eq "paws") { Log 1500 "brain paws provider=gemini model=$(if ($f -and $M.fault -eq 'model') { 'm2' } else { 'm1' }) ok=true err= ms=1500" } else { Log 1500 "brain peak provider=gemini ok=true ms=1500" }
  if ($M.fault -eq "pass" -and $role -eq "second") { Log 5 "line $pet pass to=person "; return $true }
  if ($f -and $M.fault -eq "empty") { Log 5 "line $pet gesture to=person "; return $true }
  Log 5 "line $pet say to=$to $words"
  if ($M.fault -ne "unshown" -or -not $f) { Log 500 "presented $pet row" }
  $true
}
$io = @{
  Now = { $M.now }; Sleep = { param($ms) $M.now += $ms }; Log = { $M.log.ToString() }; Kill = { $M.killed = $true }
  Send = { param($c)
    if ($M.killed) { throw "sent after the end" }
    if ($c -eq "quiet:on") { $M.quiet = $true; Log 10 "quiet: the talk is cancelled"; return }
    $text = $c.Substring(5); $M.sent++; $i = $order[$M.sent - 1]; [void]$M.texts.Add($text)
    Log 200 "dispatch: $text"
    if ($M.quiet) { if ($M.fault -eq "loud") { [void](Ask "peak" "first" "person" "hi") } else { Log 5 "line peak gesture to=person "; Log 5 "line paws gesture to=person " }; return }
    if ($M.fault -eq "left" -and $M.sent -eq 4) { Log 5 "visit ended: the talk of the visit is dropped"; return }
    if ($M.fault -eq "nokey") { Log 5 "line paws say to=person (authored, no brain) hm"; return }
    if ($i.relay) { Log 5 "line peak turn to=paws "; Log 800 "peak x"; [void](Ask "paws" "relayed" "person" "one`r`ntwo"); return }
    $to = @($i.to)
    if ($to.Count -eq 2) { [void](Ask "peak" "first" "person+paws" "a $($i.id)"); if ($M.fault -ne "nobeat") { $M.now += 700 } else { $M.now -= 500 }; [void](Ask "paws" "second" $(if ($i.id -eq "M05") { "peak" } else { "person" }) ("b" * $(if ($i.id -eq "M12") { 260 } else { 5 }))) }
    else { [void](Ask $to[0] "first" "person" "c $($i.id)") } }
}
function Run([string]$fault, [int]$ceiling = 20) {
  $script:M = @{ now = [long]1766600000000; log = New-Object Text.StringBuilder; chat = 100; asked = 0; sent = 0; quiet = $false; killed = $false; fault = $fault; texts = New-Object Collections.ArrayList }
  $script:TrialIO = $io
  Invoke-Trial $order "gemini" "m1" 100 $ceiling
}
$r = Run ""
T ($r.stop -eq "" -and $r.bad.Count -eq 0 -and $r.sent -eq 16 -and $r.requests -eq 20 -and $M.asked -eq 20 -and -not $M.killed) "the whole list: 16 messages, 20 requests, nothing wrong ($($r.sent), $($r.requests); $($r.stop) $($r.bad -join '; '))"
T ($r.records.Count -eq 20 -and -not @($r.records | Where-Object { -not $_.text }).Count) "20 replies with words"
T (($M.texts[13] -eq $order[13].text) -and $order[13].text[0] -eq [char]0x3053) "the text is sent as written, Japanese included"
$x = @($r.records | Where-Object { $_.id -eq "M04" })[0]; T ($x.pet -eq "paws" -and $x.role -eq "relayed" -and $x.text -eq "one two") "the relay: Paws's line, a line break read as a space"
T (@($r.records | Where-Object { $_.cut }).Count -eq 1 -and @($r.records | Where-Object { $_.cut })[0].id -eq "M12") "a line cut by the log is marked"
$x = @($r.records | Where-Object { $_.id -eq "M06" })[0]
T ($x.earlier.Count -eq 7 -and $x.earlier -contains "person: $($order[4].text)" -and $x.earlier -notcontains "person: $($x.asked)") "what Paws had heard: the last 8 lines, the message itself left out"
T (-not @($r.records | Where-Object { $_.earlier.Count -gt 7 }).Count) "nobody has heard more, the second pet included"
$x = @($r.records | Where-Object { $_.id -eq "M05" -and $_.pet -eq "paws" })[0]; T ($x.earlier[-1] -eq "peak: a M05" -and $x.to[0] -eq "peak") "the second pet has heard the first one's line; an aside keeps its addressee"
$x = @($r.records | Where-Object { $_.id -eq "M12" -and $_.pet -eq "peak" })[0]; T (-not @($x.earlier | Where-Object { $_ -like "*c M07*" }).Count) "Peak has not heard what was said to Paws alone"
$r = Run "pass"; T ($r.stop -eq "" -and $r.bad.Count -eq 0 -and @($r.records | Where-Object { $_.act -eq "pass" }).Count -eq 5) "a second pet that passes is not a fault"
# each of these must end the run at once, and the program with it
foreach ($c in @(@("note", "not a chat request"), @("twice", "planned to make"), @("model", "changed the model"), @("fail", "a request failed"), @("hang", "did not end within"), @("left", "the visit ended"), @("unshown", "did not end within"))) {
  $r = Run $c[0]; T ($r.stop -match $c[1] -and $M.killed -and $r.sent -eq 4) "stops: $($c[0]): $($r.stop)" }
$r = Run "nokey"; T ($r.stop -match "no key" -and $r.sent -eq 1 -and $r.requests -eq 0) "stops: no key for the provider: $($r.stop)"
$r = Run "fail"; T ($r.bad.Count -eq 0 -and @($r.records | Where-Object { $_.id -eq "M04" }).Count -eq 0) "a failed request: its one line is seen and is not taken for a reply ($($r.bad -join '; '))"
$r = Run "failsilent"; T (($r.bad -join ";") -match "ADR-0206" -and $r.stop) "a failed request without its line is reported"
$r = Run "failsecond"; T ($r.stop -match "a request failed" -and $r.bad.Count -eq 0) "one pet failed and the other answered: no line about it, and the run ends ($($r.bad -join '; '))"
$r = Run "loud"; T ($r.stop -match "planned to make 0" -and $M.killed) "a request in Quiet ends the run"
$r = Run "empty"; T (($r.bad -join ";") -match "no words") "an answer without words is reported"
$r = Run "uncounted"; T (($r.bad -join ";") -match "the program counted") "a request the app did not count is reported"
$r = Run "nobeat"; T (($r.bad -join ";") -match "after the line before") "a second pet asked too early is reported"
$r = Run "" 11; T ($r.stop -match "ceiling" -and $r.requests -le 11 -and $M.asked -le 11) "the ceiling: $($r.requests) of 11, and the next message is not sent"
Write-Host "$($n - $fails) of $n pass"; exit $(if ($fails) { 1 } else { 0 })
