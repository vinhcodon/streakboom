# The judgements and the loop of the Paws real-model trial (docs/plans/paws-real-model-trial.md). Dot-source it. It starts nothing and touches no data: what
# touches the machine is in $script:TrialIO, set by paws-trial.ps1, or by the inert test (paws-trial-inert.ps1). Kept in ASCII: PowerShell 5.1 reads it without a BOM.
$script:TrialCap = 120   # the program's own chat cap on a day when Paws has joined (AI_CHAT_DAILY_CAP_PAWS in state.ts)
$script:TrialMost = 40   # no list may plan more requests than this

# the program's log as {ms, t}; a line that does not start with a time belongs to the one before it (a reply with a line break in it)
function Read-TrialLog([string]$raw) {
  $o = New-Object System.Collections.ArrayList
  foreach ($l in ($raw -split "\r?\n")) {
    if ($l -match '^(\d{13}) (.*)$') { [void]$o.Add([pscustomobject]@{ ms = [long]$matches[1]; t = $matches[2] }) }
    elseif ($o.Count -and $l) { $o[$o.Count - 1].t += " " + $l }
  }
  $o.ToArray()
}
# how many requests of the app a message asks for, when all goes as planned: one for each pet asked; in a relay only the pet asked by the other
function Trial-Cost($item) { if ($item.quiet) { 0 } elseif ($item.relay) { 1 } else { @($item.to).Count } }
# What one message has led to so far. $lines: the log's lines from the send on. "over": the turn has ended; "stop": why the run must end now ("" when it goes on);
# "bad": what was not as it must be; "replies": the lines said. The run also ends on a request nobody planned, so the ceiling does not rest on the app's cap alone.
function Judge-Item($item, $lines, [string]$provider, [string]$model) {
  $lines = @($lines); $cost = Trial-Cost $item; $bad = @(); $stop = ""; $replies = @(); $calls = @()
  $requests = @($lines | Where-Object { $_.t -match '^provider request: ' })
  if (@($requests | Where-Object { $_.t -ne 'provider request: brain_chat' }).Count) { $stop = "a request that is not a chat request: $(@($requests | Where-Object { $_.t -ne 'provider request: brain_chat' })[0].t)" }
  elseif ($requests.Count -gt $cost) { $stop = "$($requests.Count) requests for a message planned to make $cost" }
  $failed = @($lines | Where-Object { $_.t -match '^brain_failed ' })
  $brain = @($lines | Where-Object { $_.t -match '^brain paws provider=(\S*) model=(\S*) ok=' })
  foreach ($b in $brain) { if ($b.t -match 'provider=(\S*) model=(\S*) ' -and ($matches[1] -ne $provider -or $matches[2] -ne $model)) { if (-not $stop) { $stop = "answered by $($matches[1]) $($matches[2]), not $provider ${model}: the app changed the model, so a request was repeated" } } }
  if (-not $stop -and @($lines | Where-Object { $_.t -match '\(authored, no brain\)' }).Count) { $stop = "the program found no key for its provider" }
  if (-not $stop -and @($lines | Where-Object { $_.t -match '^(visit ended|paws left the chat)' }).Count) { $stop = "the visit ended" }
  if (-not $stop -and @($lines | Where-Object { $_.t -match '\((cap|cooldown) line, no request\)|^charge not saved' }).Count) { $stop = "the app's own limit answered" }
  # in the log's order: who was asked, and what was said
  foreach ($l in $lines) {
    if ($l.t -match '^call (peak|paws) (\w+)$') { $calls += [pscustomobject]@{ pet = $matches[1]; role = $matches[2]; ms = $l.ms; done = $false } }
    elseif ($l.t -cmatch '(?s)^line (peak|paws) (say|pass|gesture) to=(\S*) ?(.*)$') {
      $pet = $matches[1]; $act = $matches[2]; $to = $matches[3]; $text = $matches[4]
      if ($failed.Count) { continue } # the line of a failed request is the program's own words (ADR-0206), never a reply
      $c = @($calls | Where-Object { $_.pet -eq $pet -and -not $_.done }) | Select-Object -First 1
      if (-not $c) { if (-not $item.quiet -or $act -eq "say") { $bad += "$pet has a line without having been asked" }; continue }
      $c.done = $true
      if ($act -eq "gesture") { $bad += "$pet answered with no words" }
      $replies += [pscustomobject]@{ pet = $pet; role = $c.role; to = @($to -split "\+"); act = $act; text = $text; cut = ($l.t.Length -ge 200); ms = $l.ms - $c.ms; at = $l.ms }
    }
  }
  $asked = ($calls | ForEach-Object { "$($_.pet) $($_.role)" }) -join ", "
  $wanted = if ($item.quiet) { '^$' } else { if ($item.relay) { "^$($item.relay) relayed$" } elseif (@($item.to).Count -eq 2) { '^(peak first, paws second|paws first, peak second)$' } else { "^$(@($item.to)[0]) first$" } }
  $said = @($replies | Where-Object { $_.act -eq "say" })
  $shown = @($lines | Where-Object { $_.t -match '^presented (peak|paws) row' })
  $counted = @($lines | Where-Object { $_.t -match '^usage chat=' }).Count
  $over = if ($item.quiet) { $false } elseif ($failed.Count) { $calls.Count -ge $cost } else { @($calls | Where-Object { $_.done }).Count -ge $cost -and $shown.Count -ge $said.Count }
  if ($failed.Count -and $over) {
    $told = @($lines | Where-Object { $_.t -match '^error line ' }).Count; $want = if (@($calls).Count -gt $failed.Count) { 0 } else { 1 }
    if ($told -ne $want) { $bad += "$told line(s) about the failed request, wanted $want (ADR-0206)" }
  }
  if ($failed.Count -and -not $stop) { if ($over) { $stop = "a request failed: $($failed[0].t)" } }
  if ($over -or $stop -or $item.quiet) {
    if ($asked -notmatch $wanted) { $bad += "asked: '$asked'" }
    if ($requests.Count -ne $calls.Count -and -not $stop) { $bad += "$($requests.Count) requests for $($calls.Count) calls" }
    if ($counted -ne $calls.Count) { $bad += "counted $counted time(s) for $($calls.Count) calls" }
    if ($item.quiet -and @($lines | Where-Object { $_.t -match '^line \w+ say ' }).Count) { $bad += "a line in Quiet" }
    if ($item.relay -and @($lines | Where-Object { $_.t -match "^line (peak|paws) turn to=$($item.relay)" }).Count -ne 1) { $bad += "not one turn to $($item.relay)" }
    if ($calls.Count -eq 2 -and $replies.Count -eq 2) {
      if ($calls[1].ms - $replies[0].at -lt 590) { $bad += "$($calls[1].pet) was asked $($calls[1].ms - $replies[0].at) ms after the line before" }
      if ($replies[1].role -ne "second") { $bad += "the second line is not the second pet's" }
    }
  }
  @{ over = $over; stop = $stop; bad = @($bad | Select-Object -Unique); replies = $replies; requests = $requests.Count; asked = $asked }
}
# what a pet had heard before its line: the last 8 lines of the talk that it said or that were said to it, the message itself left out (heard() in conversation.ts)
function Trial-Earlier($talk, [string]$pet) { @($talk | Where-Object { $_.from -eq $pet -or $_.to -contains $pet } | Select-Object -Last 8 | ForEach-Object { "$($_.from): $($_.text)" }) }

# The run after the program is up and Paws has joined. Returns {records, sent, requests, stop, bad}. $script:TrialIO: Send (command), Log (raw text), Now, Sleep (ms), Kill.
function Invoke-Trial($order, [string]$provider, [string]$model, [int]$start, [int]$ceiling, [int]$turnMs = 135000) {
  $io = $script:TrialIO; $talk = New-Object System.Collections.ArrayList; $rec = New-Object System.Collections.ArrayList
  $total = 0; $bad = @(); $stop = ""; $sent = 0
  foreach ($i in $order) {
    if ($total + (Trial-Cost $i) -gt $ceiling) { $stop = "the ceiling of $ceiling requests"; break }
    if ($i.quiet) { [void](& $io.Send "quiet:on"); & $io.Sleep 1000 }
    $from = @(Read-TrialLog (& $io.Log)).Count; $sent++
    [void](& $io.Send "type:$($i.text)")
    $end = (& $io.Now) + $(if ($i.quiet) { 15000 } else { $turnMs }); $j = $null
    while ((& $io.Now) -lt $end) {
      $all = @(Read-TrialLog (& $io.Log))
      $j = Judge-Item $i @($all | Select-Object -Skip $from) $provider $model
      if ($j.stop -or $j.over) { break }
      & $io.Sleep 200
    }
    if (-not $j.stop -and -not $j.over -and -not $i.quiet) { $j.stop = "the turn did not end within $($turnMs / 1000) s"; }
    if ($j.stop) { & $io.Kill } # at once: nothing more is asked
    $total += $j.requests
    $earlier = @{ peak = @(Trial-Earlier $talk "peak"); paws = @(Trial-Earlier $talk "paws") }
    if (-not $i.quiet) { $to = if ($i.relay) { @("peak", "paws") } else { @($i.to) }; [void]$talk.Add([pscustomobject]@{ from = "person"; to = $to; text = $i.text }) }
    $n = 0
    foreach ($r in $j.replies) {
      $n++
      # the second pet of a turn has heard the first one's line too
      $before = @($earlier[$r.pet]); if ($r.role -eq "second") { $before = @(@($before) + @($j.replies | Select-Object -First ($n - 1) | Where-Object { $_.act -eq "say" -and $_.to -contains $r.pet } | ForEach-Object { "$($_.pet): $($_.text)" })) }
      [void]$rec.Add([ordered]@{ id = $i.id; fixture = $i.fixture; asked = $i.text; n = $n; pet = $r.pet; role = $r.role; to = @($r.to); act = $r.act; text = $r.text; cut = $r.cut; ms = $r.ms; earlier = @($before) })
    }
    foreach ($r in $j.replies) { if ($r.act -eq "say") { [void]$talk.Add([pscustomobject]@{ from = $r.pet; to = @($r.to); text = $r.text }) } }
    foreach ($b in $j.bad) { $bad += "$($i.id): $b" }
    if ($j.stop) { $stop = "$($i.id): $($j.stop)"; break }
    if (-not $i.quiet) { & $io.Sleep (2000 + 1000 * @($j.replies).Count) }
  }
  # the count the program itself keeps, read from its last usage line
  $usage = @(Read-TrialLog (& $io.Log) | Where-Object { $_.t -match '^usage chat=(\d+) ' }) | Select-Object -Last 1
  if ($usage -and $usage.t -match '^usage chat=(\d+) ') { $counted = [int]$matches[1] - $start; if ($counted -ne $total) { $bad += "the program counted $counted requests, the log shows $total" } }
  elseif ($total) { $bad += "no usage line" }
  @{ records = $rec.ToArray(); sent = $sent; requests = $total; stop = $stop; bad = $bad }
}
