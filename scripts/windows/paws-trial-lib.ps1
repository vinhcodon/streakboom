# The judgements and the loop of the Paws real-model trial (docs/plans/paws-real-model-trial.md). Dot-source it. It starts nothing and touches no data: what
# touches the machine is in $script:TrialIO, set by paws-trial.ps1, or by the inert test (paws-trial-inert.ps1). Kept in ASCII: PowerShell 5.1 reads it without a BOM.
# The program itself refuses what is not in the plan (app/src-tauri/src/trial.rs). Here one reader follows its trace from the first line to the confirmed end of the
# program, with nothing left out in between, and the run ends at the first thing that is not as planned.
$script:TrialCap = 120   # the program's own chat cap on a day when Paws has joined (AI_CHAT_DAILY_CAP_PAWS in state.ts)
$script:TrialMost = 20   # requests of the app, and attempts at the provider, in one run
$script:TrialGuard = "streakboom-trial-guard"
$script:TrialFields = @{ start = "guard run mode provider model most plan"; send = "id quiet"; call = "n id pet"; attempt = "n sent"; result = "n ok"; line = "line pet act to text"; presented = "line pet to"; log = "t"; refused = "what why" }

# SHA-256 of a text file with its line ends as LF, so that a checkout with CRLF gives the same
function Get-TrialHash([string]$file) {
  $sha = [System.Security.Cryptography.SHA256]::Create()
  try { [BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes([IO.File]::ReadAllText($file, [Text.Encoding]::UTF8).Replace("`r`n", "`n")))) -replace "-", "" } finally { $sha.Dispose() }
}
# Throws unless $file is the run.json of a smoke run of this build, this list and this script in which everything was as it must be, and unless the runner around it
# finished too: the program stopped, the test data back to the byte, the lease released. run.json alone is written before that. $harness: SHA-256 of paws-trial.ps1.
function Assert-SmokeRun([string]$file, [string]$build, [string]$list, [string]$harness) {
  if (-not $file -or -not (Test-Path -LiteralPath $file)) { throw "a real run needs the run.json of the smoke run of this build (-SmokeRun)" }
  $full = [IO.Path]::GetFullPath($file); $out = Split-Path -Parent $full; $root = Split-Path -Parent $out
  if ((Split-Path -Leaf $full) -ne "run.json" -or (Split-Path -Leaf $out) -ne "t3b1") { throw "$file is not where the runner puts it (<run folder>\t3b1\run.json)" }
  try { $s = Get-Content -LiteralPath $full -Raw -Encoding UTF8 | ConvertFrom-Json } catch { throw "$file does not read" }
  if (-not $build -or $s.mode -cne "smoke" -or $s.outcome -cne "complete" -or $s.exit -isnot [int] -or $s.exit -ne 0 -or $s.build -ne $build -or $s.messages -ne $list) { throw "the smoke run in $file did not pass, or was of another build or list" }
  $done = Join-Path $root "done.txt"; $rec = Join-Path $root "runner.txt"
  if (-not (Test-Path -LiteralPath $done) -or ([IO.File]::ReadAllText($done)).Trim() -cne "done") { throw "the runner of the smoke run did not finish (no done.txt in $root)" }
  if (-not (Test-Path -LiteralPath $rec)) { throw "the smoke run has no record of its runner ($rec)" }
  $lines = @([IO.File]::ReadAllLines($rec) | Where-Object { $_.Trim() })
  $start = @($lines | Where-Object { $_ -clike "runner: lease *" }); $end = @($lines | Where-Object { $_ -clike "run finished *" })
  if ($start.Count -ne 1 -or $end.Count -ne 1) { throw "the record of the smoke run's runner is not whole ($rec)" }
  if (-not $harness -or $start[0] -notmatch "; build sha256 $([regex]::Escape($build)); " -or $start[0] -notmatch "; harness sha256 $([regex]::Escape($harness))($|;)") { throw "the runner of the smoke run ran another build or another script" }
  if ($end[0] -cnotmatch '^run finished \(exit 0: ') { throw "the runner of the smoke run did not end with exit 0" }
  if ($end[0] -cnotmatch '; program stopped: True; ') { throw "the program of the smoke run was not stopped" }
  if ($end[0] -cnotmatch '; restored: \d+ files and folders, every hash matches; ' -or (Test-Path -LiteralPath (Join-Path $root "backup"))) { throw "the test data was not put back exactly after the smoke run" }
  if ($end[0] -cnotmatch '; lock: released$') { throw "the lease of the smoke run was not released" }
}
function Trial-Asks($item) { if ($item.quiet) { @() } elseif ($item.relay) { @([string]$item.relay) } else { @($item.to) } }
function Trial-PlanText($items) { (@($items) | ForEach-Object { "$($_.id)|$($_.text)|$(@($_.to) -join '+')|$($_.relay)|$([bool]$_.quiet)" }) -join "`n" }

# ---------------------------------------------------------------- the reader: every line once, in order, none missing
function New-TrialReader { @{ used = 0; next = 1; ms = [long]0; bad = "" } }
function Read-Trial($R, [string]$raw, [switch]$End) {
  if ($R.bad) { return }
  if ($raw.Length -lt $R.used) { $R.bad = "the trace became shorter"; return }
  while (-not $R.bad -and ($n = $raw.IndexOf([char]10, $R.used)) -ge 0) {
    $l = $raw.Substring($R.used, $n - $R.used); $R.used = $n + 1
    try { $e = $l | ConvertFrom-Json } catch { $e = $null }
    $have = @(); if ($e -is [pscustomobject]) { $have = @($e.PSObject.Properties.Name) }
    $k = if ($have -contains "k") { [string]$e.k } else { "" }
    if (-not $script:TrialFields.ContainsKey($k) -or @(("seq ms " + $script:TrialFields[$k]) -split " " | Where-Object { $have -notcontains $_ }).Count) { $R.bad = "the trace has a line that does not read, after line $($R.next - 1)"; return }
    if ($e.seq -ne $R.next) { $R.bad = "the trace goes from line $($R.next - 1) to line $($e.seq)"; return }
    if ($e.ms -lt $R.ms) { $R.bad = "the trace goes back in time at line $($e.seq)"; return }
    $R.next++; $R.ms = [long]$e.ms
    $e
  }
  if ($End -and $raw.Length -gt $R.used) { $R.bad = "the last line of the trace is not whole" }
}

# ---------------------------------------------------------------- the judge: one line at a time
function New-TrialState($items, [string]$run, [string]$mode, [string]$provider, [string]$model) {
  @{ items = @($items); run = $run; mode = $mode; provider = $provider; model = $model; started = $false; expect = ""; joined = $false; quietAsked = $false; quietAck = $false; turn = $null; sent = 0
     calls = 0; attempts = 0; results = 0; usage = $null; lines = @{}; waiting = (New-Object Collections.ArrayList); talk = (New-Object Collections.ArrayList); records = (New-Object Collections.ArrayList); stop = ""; bad = (New-Object Collections.ArrayList) }
}
function Stop-Trial($S, [string]$why) { if (-not $S.stop) { $S.stop = $(if ($S.turn -and -not $S.turn.over) { "$($S.turn.item.id): $why" } else { $why }) } }
function Same-List($a, $b) { ((@($a) | Sort-Object) -join "+") -ceq ((@($b) | Sort-Object) -join "+") }
# the words without the model's tags, blanks as one
function Trial-Words([string]$t) { (($t -replace '(?i)\s*\[[a-z:]+\]', '') -replace '\s+', ' ').Trim() }
# What a pet had heard when it was asked: the last 8 lines of the talk that it said or that were said to it (heard() in conversation.ts); the message being answered
# is one of the 8 and is left out here, because the record carries it as "asked".
function Trial-Earlier($talk, [string]$pet, $message) { @(@($talk) | Where-Object { $_.from -eq $pet -or $_.to -contains $pet } | Select-Object -Last 8 | Where-Object { -not [object]::ReferenceEquals($_, $message) } | ForEach-Object { "$($_.from): $($_.text)" }) }
function Add-TrialRecord($S, $l, [bool]$whole) {
  $l.recorded = $true; $i = $l.item; $l.turn.n++
  [void]$S.records.Add([ordered]@{ id = $i.id; fixture = $i.fixture; asked = $i.text; n = $l.turn.n; pet = $l.pet; role = $l.role; to = @($l.to); act = $l.act; text = $l.text; complete = $whole; cut = (-not $whole); ms = $l.ms; earlier = @($l.earlier) })
}
function Step-Trial($S, $e) {
  $t = $S.turn; $live = $t -and -not $t.over
  if ($e.k -ne "start" -and -not $S.started) { Stop-Trial $S "the trace does not begin with the plan"; return }
  switch -CaseSensitive ($e.k) {
    "start" {
      if ($S.started) { Stop-Trial $S "a second start"; return }
      $S.started = $true
      if ($e.guard -cne $script:TrialGuard -or $e.run -cne $S.run -or $e.provider -cne $S.provider -or $e.model -cne $S.model -or $e.most -ne $script:TrialMost) { Stop-Trial $S "the program carries another run, provider, model or limit" }
      elseif ($e.mode -cne $S.mode) { Stop-Trial $S "a $($e.mode) run, wanted a $($S.mode) one" } # before Paws is invited, so before any request
      elseif ((Trial-PlanText $e.plan.items) -cne (Trial-PlanText $S.items)) { Stop-Trial $S "the program carries another list of messages" }
    }
    "refused" { Stop-Trial $S "the guard refused: $($e.what), $($e.why)" }
    "send" {
      if ($live) { Stop-Trial $S "a message before the one before was over"; return }
      if (-not $S.expect -or $e.id -cne $S.expect) { Stop-Trial $S "a message that was not sent by the script ($($e.id))"; return }
      $S.expect = ""; $i = @($S.items | Where-Object { $_.id -ceq $e.id })[0]
      $to = if ($i.relay) { @("peak", "paws") } else { @($i.to) }
      $m = [pscustomobject]@{ from = "person"; to = $to; text = $i.text }
      if (-not $i.quiet) { [void]$S.talk.Add($m) }
      $S.sent++; $S.turn = @{ item = $i; message = $m; asks = @(Trial-Asks $i); calls = @(); turns = 0; quiet = @(); over = $false; n = 0 }
      if ([bool]$i.quiet -ne [bool]$e.quiet) { Stop-Trial $S "sent with Quiet $(if ($e.quiet) { 'on' } else { 'off' })" }
      elseif ($i.quiet -and -not $S.quietAck) { Stop-Trial $S "sent before Quiet was acknowledged" }
    }
    "call" {
      $S.calls++
      if (-not $live) { Stop-Trial $S "a late request of $($e.pet)"; return }
      $last = @($t.calls)[-1]; $role = if ($t.item.relay) { "relayed" } elseif ($t.calls.Count) { "second" } else { "first" }
      if ($e.n -ne $S.calls -or $S.calls -gt $script:TrialMost) { Stop-Trial $S "request $($e.n), counted $($S.calls) of at most $($script:TrialMost)"; return }
      if ($e.id -cne $t.item.id -or $t.asks -cnotcontains $e.pet -or @($t.calls | Where-Object { $_.pet -eq $e.pet }).Count) { Stop-Trial $S "a request of $($e.pet) that is not planned"; return }
      if ($last -and -not $last.line) { Stop-Trial $S "$($e.pet) was asked before the answer of $($last.pet)"; return }
      if ($t.item.relay -and $t.turns -ne 1) { Stop-Trial $S "$($e.pet) was asked before the other turned to it"; return }
      if ($last -and $last.line.act -eq "say" -and $e.ms - $last.line.at -lt 590) { [void]$S.bad.Add("$($t.item.id): $($e.pet) was asked $($e.ms - $last.line.at) ms after the line before") }
      $t.calls += @{ pet = [string]$e.pet; role = $role; ms = [long]$e.ms; attempt = 0; reply = $null; line = $null; earlier = @(Trial-Earlier $S.talk $e.pet $t.message) }
    }
    "attempt" {
      $S.attempts++; $c = if ($live) { @($t.calls)[-1] }
      if (-not $c -or $c.attempt -or $e.n -ne $S.attempts -or $S.attempts -ne $S.calls) { Stop-Trial $S "an attempt without its own request"; return }
      if ([bool]$e.sent -ne ($S.mode -ceq "real")) { Stop-Trial $S "an attempt that is not of a $($S.mode) run"; return }
      $c.attempt = $e.n
    }
    "result" {
      $S.results++; $c = if ($live) { @($t.calls)[-1] }
      if (-not $e.ok) { Stop-Trial $S "the provider failed ($($e.kind))"; return } # at the first one: nothing more is asked
      if (-not $c -or $c.attempt -ne $e.n -or $null -ne $c.reply) { Stop-Trial $S "an answer without its own request"; return }
      if (([string]$e.text).StartsWith("[smoke] ") -ne ($S.mode -ceq "smoke")) { Stop-Trial $S "an answer that is not of a $($S.mode) run"; return }
      $c.reply = [string]$e.text
    }
    "line" {
      if (-not $live) { Stop-Trial $S "a late line of $($e.pet)"; return }
      if ($S.lines.ContainsKey([string]$e.line)) { Stop-Trial $S "line $($e.line) came twice"; return }
      $to = @($e.to); $l = @{ id = [string]$e.line; pet = [string]$e.pet; act = [string]$e.act; to = $to; text = [string]$e.text; item = $t.item; turn = $t; at = [long]$e.ms; role = ""; earlier = @(); ms = 0; recorded = $false; presented = $false }
      $S.lines[$l.id] = $l
      if ($t.item.quiet) {
        if ($l.act -cne "gesture" -or $t.quiet -ccontains $l.pet) { Stop-Trial $S "$($l.pet) spoke in Quiet" }
        $t.quiet += $l.pet; return
      }
      if ($l.act -ceq "turn") {
        if (-not $t.item.relay -or $t.turns -or $t.calls.Count -or $l.pet -ceq $t.item.relay -or -not (Same-List $to @($t.item.relay))) { Stop-Trial $S "$($l.pet) turned to $($to -join '+'), not as planned" }
        $t.turns++; return
      }
      $c = @($t.calls)[-1]
      if (-not $c -or $c.pet -cne $l.pet -or $c.line -or $null -eq $c.reply) { Stop-Trial $S "a line of $($l.pet) that is not the answer to its own request"; return }
      $c.line = $l; $l.role = $c.role; $l.earlier = $c.earlier; $l.ms = $l.at - $c.ms
      if ($l.act -ceq "say") {
        $other = if ($l.pet -eq "peak") { "paws" } else { "peak" }
        $right = if ($t.asks.Count -eq 2 -and $c.role -eq "first") { Same-List $to @("person", $other) } elseif ($c.role -eq "second") { (Same-List $to @("person")) -or (Same-List $to @($other)) } else { Same-List $to @("person") }
        if (-not $right) { Stop-Trial $S "the line of $($l.pet) goes to $($to -join '+')"; return }
        if (-not $l.text -or -not (Trial-Words $c.reply).Contains((Trial-Words $l.text))) { Stop-Trial $S "the line of $($l.pet) is not in its reply"; return }
        [void]$S.talk.Add([pscustomobject]@{ from = $l.pet; to = $to; text = $l.text }); [void]$S.waiting.Add($l)
      } elseif ($l.act -ceq "pass" -and $c.role -eq "second") { Add-TrialRecord $S $l $true }
      elseif ($l.act -ceq "gesture") { [void]$S.bad.Add("$($t.item.id): $($l.pet) answered with no words"); Add-TrialRecord $S $l $true }
      else { Stop-Trial $S "$($l.pet): $($l.act), not as planned" }
    }
    "presented" {
      $l = $S.lines[[string]$e.line]
      if (-not $live) { Stop-Trial $S "a late row of $($e.pet)"; return }
      if (-not $l -or $l.presented -or $l.act -cne "say") { Stop-Trial $S "a row without its line ($($e.line))"; return }
      if ($l.pet -cne $e.pet -or -not (Same-List $l.to $e.to)) { Stop-Trial $S "the row of line $($e.line) shows $($e.pet) to $(@($e.to) -join '+'), the line is of $($l.pet) to $($l.to -join '+')"; return }
      if (-not [object]::ReferenceEquals($S.waiting[0], $l)) { Stop-Trial $S "the rows are not in the order of the lines"; return }
      $l.presented = $true; $S.waiting.RemoveAt(0); Add-TrialRecord $S $l $true
    }
    "log" {
      switch -Regex -CaseSensitive ($e.t) {
        '^provider request: (?!brain_chat$)' { Stop-Trial $S "a request that is not a chat request: $($e.t)" }
        '^brain paws provider=(\S*) model=(\S*) ' { if ($matches[1] -cne $S.provider -or $matches[2] -cne $S.model) { Stop-Trial $S "answered by $($matches[1]) $($matches[2])" } }
        '^brain peak provider=(\S*) ' { if ($matches[1] -cne $S.provider) { Stop-Trial $S "answered by $($matches[1])" } }
        '^brain_failed ' { Stop-Trial $S "a request failed: $($e.t)" }
        '\(authored, no brain\)' { Stop-Trial $S "the program found no key for its provider" }
        '\((cap|cooldown) line, no request\)|^charge not saved' { Stop-Trial $S "the app's own limit answered" }
        '^(visit ended|paws left the chat)' { Stop-Trial $S "the visit ended" }
        '^paws joined the chat$' { $S.joined = $true }
        '^quiet: the talk is cancelled' { if (-not $S.quietAsked -or $S.quietAck) { Stop-Trial $S "Quiet was turned on by something else" }; $S.quietAck = $true }
        '^usage chat=(\d+) ' { $S.usage = [int]$matches[1] }
      }
    }
  }
  $t = $S.turn
  if ($t -and -not $t.item.quiet -and -not $t.over -and $t.calls.Count -eq $t.asks.Count -and -not @($t.calls | Where-Object { -not $_.line }).Count -and -not $S.waiting.Count) { $t.over = $true }
}

# ---------------------------------------------------------------- the run
# $script:TrialIO: Start, Send (command), Log (raw trace), Now, Sleep (ms), Input ($true when somebody touched the keyboard or the mouse), Exited, Kill ("" when the
# program is over for certain, else why not).
function Pump-Trial($S, $R, [switch]$End) {
  foreach ($e in @(Read-Trial $R (& $script:TrialIO.Log) -End:$End)) { if ($null -ne $e) { Step-Trial $S $e } }
  if ($R.bad) { Stop-Trial $S $R.bad }
}
# Follows the trace for so long, or until the condition holds ($true); every wait of the run is this one, so no moment is unwatched
function Wait-Trial($S, $R, [int]$ms, [scriptblock]$until = $null) {
  $io = $script:TrialIO; $end = (& $io.Now) + $ms
  while ($true) {
    $last = (& $io.Now) -ge $end
    Pump-Trial $S $R
    if (& $io.Input) { Stop-Trial $S "somebody used the keyboard or the mouse" }
    if (& $io.Exited) { Stop-Trial $S "the program ended by itself" }
    if ($S.stop) { return $false }
    if ($until -and (& $until)) { return $true }
    if ($last) { return (-not $until) }
    & $io.Sleep 200
  }
}
# $mode: "smoke" (canned answers in the program, nothing sent, no key read) or "real"; the program must say the same. Returns {complete, records, sent, calls, attempts, stop, bad}. complete: every message was sent and everything seen to the confirmed end.
function Invoke-Trial($items, [string]$run, [string]$mode, [string]$provider, [string]$model, [int]$start, [int]$turnMs = 135000, [int]$quietMs = 15000) {
  $io = $script:TrialIO; $S = New-TrialState $items $run $mode $provider $model; $R = New-TrialReader
  try {
    & $io.Start
    if (-not (Wait-Trial $S $R 30000 { $S.started })) { Stop-Trial $S "the program wrote no plan: not the trial build, or it refused to start"; return }
    if (-not (Wait-Trial $S $R 12000)) { return }
    [void](& $io.Send "pawsinvite")
    if (-not (Wait-Trial $S $R 15000 { $S.joined })) { Stop-Trial $S "Paws did not join"; return }
    [void](& $io.Send "pinbox")
    if (-not (Wait-Trial $S $R 5000)) { return }
    foreach ($i in $items) {
      if ($i.quiet) {
        $S.quietAsked = $true; [void](& $io.Send "quiet:on")
        if (-not (Wait-Trial $S $R 5000 { $S.quietAck })) { Stop-Trial $S "Quiet was not acknowledged"; return }
        if (-not (Wait-Trial $S $R 1000)) { return }
      }
      $S.expect = [string]$i.id; [void](& $io.Send "type:$($i.text)")
      if (-not (Wait-Trial $S $R 10000 { -not $S.expect })) { Stop-Trial $S "$($i.id) did not enter the talk"; return }
      if ($i.quiet) { if (-not (Wait-Trial $S $R $quietMs)) { return }; $S.turn.over = $true }
      elseif (-not (Wait-Trial $S $R $turnMs { $S.turn.over })) { Stop-Trial $S "the turn did not end within $($turnMs / 1000) s"; return }
      if (-not (Wait-Trial $S $R (2000 + 1000 * $S.turn.n))) { return }
    }
  } catch { Stop-Trial $S $_.Exception.Message }
  finally {
    $why = & $io.Kill
    if ($why) { $S.stop = "$(if ($S.stop) { "$($S.stop); " })the end of the program is not confirmed: $why" }
    try { Pump-Trial $S $R -End } catch { Stop-Trial $S "the trace could not be read to its end: $($_.Exception.Message)" }
    if (-not $S.stop) {
      if ($S.sent -ne @($items).Count) { Stop-Trial $S "$($S.sent) of $(@($items).Count) messages" }
      elseif ($S.calls -ne $S.attempts -or $S.calls -ne $S.results) { Stop-Trial $S "$($S.calls) requests, $($S.attempts) attempts, $($S.results) answers" }
      elseif ($null -eq $S.usage -or $S.usage - $start -ne $S.calls) { [void]$S.bad.Add("the program counted $(if ($null -ne $S.usage) { $S.usage - $start } else { 'no' }) requests, the trace shows $($S.calls)") }
    }
    foreach ($l in @($S.waiting)) { if (-not $l.recorded) { Add-TrialRecord $S $l $false } } # said, but never seen as a row
    $script:TrialResult = @{ complete = (-not $S.stop); records = $S.records.ToArray(); sent = $S.sent; calls = $S.calls; attempts = $S.attempts; stop = $S.stop; bad = @($S.bad) }
  }
}
