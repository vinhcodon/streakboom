# The resource measurement method (issue #9) and the report template

**Status:** built by Claude Core (C3) on 2026-12-06 as ADR-0191 decision 2 ordered. It was brought to T5 on 2026-12-23 (`claude/t5-measure`, from `claude/t3b1-entry-points@8d4216c`), with the guards of `run-t3b1.ps1` and segments of at most 85 minutes (ADR-0192). Its arithmetic, its plan and its Windows job were tested offline, and the whole runner was dry-run on the T3b1 stand-in program. **It has not been run against a Streakboom program.** The first live segment needs the coordinator's booked slot, the lease and Vinh's go (ADR-0190).

## What was wrong before, and what replaces it
| #3 method (Codex, 2026-11-23) | This method |
|---|---|
| CPU = the sum of the live processes' lifetime CPU at two moments, subtracted. A process that exits in between loses its CPU. | Three figures side by side, per interval. **Job:** the Windows job's own counter, which keeps the CPU of exited processes; the harness starts the program suspended inside a new job. **Stable:** per-process deltas of processes alive at both ends. An interval with any start or exit is marked *churn* and gives no stable figure. **lastSeen:** every process from its value at the start (or zero if it started inside) to its last sample, with the most it can have lost stated (exits × sample period × logical cores). |
| A reused process id could be added to the wrong process. | Every process is keyed by its id **and** its creation time. |
| Latency from the script writing its command to a `line` log row. | **Per-message reply latency is not measured in segment 1** (Codex on #9, 2026-12-24). A reply carries no id tying it to its message, so with messages a few seconds apart any window can give a late line of one message to the next as a short reply. `latency.csv` keeps only the command channel per message: write to the app's receipt (`channel_ms`, the receipt noted when the app has taken and deleted the file; each write paired with its own receipt in order). The `line` and `call` rows are given as **totals** per interval and phase (`lines_total`, `calls_total` in `intervals.csv` and `phases.csv`) and per launch (`launches.csv`, from its start to its stop), beside the scripted messages planned and written (`intended_msgs`, `issued_msgs`; `talk_intended`, `talk_issued`; `msgs_intended`, `msgs_issued`), since an interval can end with lines still queued. They are not replies to a given message. The raw events and the log stay in the run folder. |
| `line` rows counted as model calls. | The app's own `call` row, written when a request is issued after its charge is saved (`+page.svelte`, duo line). |
| Three consecutive intervals in one launch, called runs; a nominal interval length. | **Launches** (independent starts of the program) and **intervals** (consecutive within a launch) are kept apart. Every interval's wall time is measured. |
| A debug build of another session was running during the measurement. | The machine's other load is measured: all cores' busy time minus the app's, in % of one core, per interval. A run with a high `machine_other_pct` is reported as such or redone. It is given only where the job covers every process (`machine_other_pct`, basis `job`); otherwise an estimate is kept apart (`machine_other_incomplete_pct`, basis `job+outside` or `lastseen`). |
| Memory counter not named against ADR-0005. | Private committed bytes (`PrivatePageCount` of `Win32_Process`, the same counter as `PrivateMemorySize64`) and working set, summed over the tree per sample, never mixed. |

## The pieces
- `scripts/windows/lib/proc-sample.ps1` provides two things:
  - The job. It creates the job, starts the program suspended, assigns it to the job, resumes it, and reads the job's counter. The job is kill-on-close, so a crashed harness leaves no program running.
  - One `Win32_Process` query per sample for the program's tree. Membership is sticky: a process stays followed after its parent exits. Each process is marked in or out of the job.

  It reads only the process counters of the program's own tree.
  - **The kind of each process** (C1 on #9, so that segment 1 can say where the memory sits, per process): `samples.csv` has `kind` and `ppid` (the parent pid). The root is `main`; a WebView2 process is `browser` (no `--type`), `renderer`, `gpu`, `utility`, `crashpad` or `other`, from the value of `--type`; any other member is `other`; a process whose command line cannot be read, or that ended before the read, or whose pid was reused, is `unknown`, counted and never put in another kind.
    - **Privacy:** the command line is read only for msedgewebview2 processes that are already members of the measured tree, into a local variable; only the mapped kind is kept. The command line is never stored, logged or put in an error text (a failed read keeps no error text). No other program's command line is read.
    - **Cost:** one extra `Win32_Process` query per new process, cached for its life (pid and creation time), never per sample. The query runs in the runner's PowerShell process and in the WMI provider host, neither of which is in the measured tree or the job, so it is outside the program's CPU figures and inside `machine_other`. How much it adds to `machine_other` at a process's start is not measured (a renderer starts at most a few times per launch).
  - **Per kind in the summary:** each interval has `private_mb_<kind>` for every kind, the mean over its samples of that kind's sum, so the kinds plus `unknown` add up to `private_mb_mean` (tested); `renderers` (renderers seen) and `renderer_max_mb` (the largest renderer's own mean). `phases.csv` has their medians.
  - **The box's renderer in `destroy.csv`:** `ended_in_gap` names every process seen at the last 5a sample and gone at the first 5b sample (`pid:kind:MB`). When exactly one of them is a renderer and the destroy in the gap is clean, it is a **candidate** for the box's (`box_renderer_pid`, `box_renderer_mb`, `box_renderer` candidate), never identified: the sampler reads kinds and lifetimes, not which window a renderer drew, so it may have ended for another reason (Codex on #9, `814bc2b`). With more than one, all are named and none is chosen (never by size). Without a clean destroy in the gap, none is named; without sample rows at both ends of the gap, it says unknown. The whole tree's figures before and after stay the result.
    - How likely another renderer ends in the same gap: the other window with an idle destroy is Peak's bubble (45 s hidden). In 4 and 5a the talk goes to the box, so the bubble was last shown in the solo phases, minutes earlier, and should be gone by then; only a line of Peak's own in the bubble between about 45 s and 65 s before the gap would put its end there. I think that unlikely, but it is not proven, and whether the bubble has a renderer of its own is not known either; `ended_in_gap` shows it when it happens.
  - **The destroy tied to its window** (C1 on #9): the builds end their box lines with `(window N)`. `destroy.csv` has `destroyed_window`, `built_window` and `window_step` (the rebuild's number minus the destroyed one: greater is enough, since a failed build may use a number up), `hidden_ms` (the last `box hidden (window N)` of the destroyed window before the destroy) and `hidden_to_destroy_ms`. The note flags a destroy less than 45 s after that line (45 s times the time scale in a dry run, from `meta.json`), a late one (more than 45 s plus 2 s, the first retry after an unanswered ask, at least 500 ms at a small time scale: the box was held), a missing hidden line, and a rebuild whose number is not greater. The rebuild is looked for only up to the launch's own `stopped` event, never in the next launch. A log without window numbers (builds before 79d01b4) gives empty figures and a flag, since nothing can be checked.
- `scripts/windows/test-proc-kind.ps1` tests the kind mapping on made-up command lines, and the real read on one hidden PowerShell process of its own posing as a WebView2 renderer by name (no window, no Streakboom).
- `scripts/windows/test-proc-sample.ps1` tests the job offline on a harmless tree of PowerShell processes. It starts no Streakboom program and needs no lock.
- `scripts/perf/plan.mjs` turns scenario files into one segment's flat steps and minutes. It is pure and tested by `plan.test.mjs`.
  - It checks each scenario. A command that moves Paws must name the program's own log line that confirms it (`expect`). It may not sit in the scripted talk, because a tray press outside a visit hides Peak.
  - It expands the repeated visits.
  - It pads the estimate and refuses a segment over 85 minutes (ADR-0192).
- `scripts/windows/perf-run.ps1` is the runner, one segment per call. It is **live** and uses the guards of `run-t3b1.ps1`:
  - The exact lease (`-Lease`, through `live-lock.ps1`) is checked before the process check, the backup and any data use, with the minutes the plan needs.
  - The lease is checked again before every interval. Under 3 minutes left, the segment stops early and still restores.
  - The build must match the data folder (`exe-identity.ps1`): only `%APPDATA%\com.streakboom.duospike`, never `com.streakboom.app`.
  - The data folder is backed up and restored, checked by a SHA-256 of every file. Nothing of the data is touched while a program of the run is alive.
  - It ends only the job's processes and each launch's program, through the handle held since its start. A process that was only sampled in the tree, or any other streakboom process, the same build included, is left running and named; the data is then not touched, and the backup and the lock stay. A start record (`started.txt`) that is already in the run's folder refuses the run before any write.
  - It releases the lease only after a matching restore, and only if the lease id still matches. Otherwise the lock stays and is reported.
  - A command not taken within 3 s, or a missing `expect` line, makes the segment VOID (exit 2). So does a gap between two samples more than 60 s beyond the planned waits since the last one ("the machine slept or stalled for N s", event `stall`): on 2026-12-24 a dry run went on 29 min after the laptop slept. It writes `samples.csv`, `events.csv`, `duo-log.txt` (the program's lines of the run), `meta.json` and `runner.txt`.
- `scripts/windows/perf-run-dry.ps1` is the dry suite: 62 checks on the stand-in program (30 on 2026-12-23, 44 on `ebcb2e1`, 53 on `ffc3b85`; the power checks after segment 1 added the rest) `t3b1-fakeprogram.ps1`, in a scratch folder with a scratch lock (deleted after a pass unless `-KeepScratch` is given, which keeps its `destroy.csv` and logs). It covers:
  - a full pass;
  - two VOIDs: a tray press outside a visit, and a program that never reads its command file;
  - seven refusals before anything is created: another lease, an expired lease, too few minutes left, a segment over 85 minutes, a dry run on the test data, a dry run on the live lock, and a live run on scratch data.
- `scripts/perf/summarise.mjs` does the arithmetic and writes `intervals.csv`, `phases.csv`, `trend.csv` (memory from the first to the last of the repeated visits, per launch), `latency.csv` (the command channel per message only) and `launches.csv` (planned and written messages, line and call totals per launch) and `destroy.csv` (ADR-0203: whether 5b is after the destroy, per launch). It is pure and tested by `summarise.test.mjs`.
- `scripts/perf/scenarios/`:
  - `baseline-solo.json`: Peak alone, idle, no duo flag.
  - `t5-duo.json`: T5's scenario (below).
  - `t5-repeats.json`: the optional second segment.

## T5: the run list (ADR-0165 T5, #9)
Each segment is one booked slot with its own lease, at most 85 minutes (ADR-0192). The figures are given per segment. "Minutes" is the planner's padded estimate; the lease must have that plus 3 minutes left when the segment starts.

| # | Segment | Command (`-Plan`) | Minutes | Lease | Needed? |
|---|---|---|---|---|---|
| 1 | A/B: baseline x3, T5 x3, baseline x3 | `baseline-solo.json=3,t5-duo.json=3,baseline-solo.json=3` | 65 | 68 of 90 | **yes**: this is T5 |
| 2 | Twenty visits in a row x2 | `t5-repeats.json=2` | 66 | 69 of 90 | only if segment 1's `trend.csv` shows private memory rising over its five visits in at least two of the three launches by more than the spread of `7_teardown` (segment 1 on `77a17b8` met this in `6c_repeat_after_close`, 3 of 3 launches; run 2026-12-25 with a duo-off launch before and after, see below) |

How a segment is run:
1. The coordinator books the slot and the holder creates the lease. No release builds or heavy tests run on the laptop meanwhile (ADR-0190).
2. Check that the machine is quiet: no other Streakboom program, other sessions' builds paused, on AC. The runner refuses to start on battery (or an unknown source) before the lease is used and before it writes anything, unless `-AllowBattery` says battery is what is measured (C1 on #9: segment 1 at `ffc3b85` started on battery and changed to AC 10 s into its sixth launch). Every sample records the power source and the active plan's GUID (`samples.csv` `power`, `plan`; the start's in `meta.json`); an interval with a change inside is invalid (`power` or `power_plan` "mixed"), and `phases.csv` gives each phase one row per power state, never pooled. `trend.csv` says `mixed` when its first and last intervals differ. An interval whose source or plan was `unknown` (or empty) in any sample is invalid too, as is one with a sample time missing or not increasing, or a process row without its CPU or memory (C3's pass on #9); without the program's log every interval is rejected, since an open card cannot be ruled out. `intervals.csv` and the other files carry every column any row has. with its raw figures kept and a note giving the count (Codex on #9, `00146c3`); an older `samples.csv` without the power columns stays readable, its power `unverified`. The power of the session as a whole (Codex on #9) is in `session-power.csv`: the runner records the source and plan at each launch (an `events.csv` row `power`) and, once at the end, reads the System log's power events over the session (Kernel-Power 105, 42, 107, 131 and Power-Troubleshooter 1; `power-events.csv`, `power-log.json`). The verdict is "continuous AC" only on complete evidence (Codex on #9, `814bc2b`): every launch that has samples has its own readable check, every sample says AC with one plan, `power-log.json` says the log was read, and `power-events.csv` exists with exactly the number of rows the log counted, which must be none; a source other than AC, a plan change or any event row is "not continuous AC", also when other parts are missing; anything missing, unreadable or malformed (a launch without its check, an absent events file, a count that disagrees, an unparsable `power-log.json`) is "unverified". `runner.txt` states it. A dry run reads a file of events instead (`-DryPowerEvents`), or none, which makes it "unverified".
3. Prepare the exact T3 build (duospike identifier) and, if available, main's duospike build. Their SHA-256s go into `runner.txt` and `events.csv`.
4. Run `powershell -NoProfile -ExecutionPolicy Bypass -File scripts\windows\perf-run.ps1 -Lease <id> -Exe <T3 build> [-BaselineExe <main build>] -ApprovedSha256 <the build's SHA-256>[,<the baseline's>] -Root <new folder> -Plan <as in the table>`. Each build needs its build record from `test-build.ps1` (Codex on #29, 2026-12-25). A live run takes only the live lock `D:\Claude\projects\streakboom-live.lock`, and refuses a `-Root` that overlaps `-Data` or any redirected path (a junction or a symbolic link, also inside `-Data`), before it writes anything (`lib/path-guard.ps1`, Codex on #9). Hands off the machine for the segment.
5. Read the last line of `runner.txt`: programs stopped, the data restored with every hash matching, the lock released. Then read `phases.csv`, `trend.csv`, `latency.csv` and `launches.csv`, and fill in the template below.

One T5 launch (`t5-duo.json`) has these phases, in order. Sampling is every 1 s, in intervals of 15 s.
- 30 s warm-up, so the start is not measured. The build's `panel log on` line must come in it, checked once at its end; a live run is exactly that. A dry run sleeps the scaled warm-up and then keeps looking for the line up to 10 s after the launch (`lib/warmup.ps1`, checked by `test-warmup.ps1`): the stand-in's PowerShell cold start took more than 3 s three times and voided the run at time scale 0.1. A line that never comes is still a VOID, at the floor, which the dry suite checks. The launch starts as a returning user (below), so no first-launch card opens in it.
- `1_solo_idle`: 4 intervals.
- `2_visit_idle`: Paws invited by the tray's path (`pawsinvite`, expect `paws joined the chat`), then 10 s and 4 intervals.
- `3_visit_talk`: 4 intervals, with three canned messages in each.
- `4_box_open_paws_gone`: Paws sent home by the tray's path (`pawsleave`, expect `paws left the chat`); the box stays open as Peak's chat (ADR-0200), a state of its own. 10 s, then 4 intervals.
- `5a_closed_kept`: the person's close (`boxclose`, expect `box session ends`), then 5 s and 2 intervals of solo idle with the closed box still kept.
- `5b_after_destroy`: 20 s, then 2 intervals. ADR-0203 destroys the closed box's window 45 s after it was hidden; at the planner's costs the gap between 5a and 5b runs from about 36 s to 57 s after the close, so the destroy falls in it with margin on both sides (`plan.test.mjs` checks 5 s each side). The build logs `box destroyed after 45 s hidden` and `box built`; `summarise.mjs` writes `destroy.csv` per launch (the gap, the destroy's time, whether it fell in the gap, the next build), and a 5b interval is called after-destroy (`after_destroy` yes, its own row in `phases.csv`) only when it did and the destroy has no flag. A destroy in the gap with a flag makes 5b `unverified` and rejects its intervals (out of the after-destroy side, raw rows and notes kept); a missing destroy or one outside the gap makes 5b `no`. A 5b interval that ends at or after the launch's next `box built` is `rebuilt` and rejected: the box is back, so it is no longer the no-box side (Codex on #9, `fb429a6`); earlier clean intervals stay. A 5a interval is a kept box (`kept_box` yes) only when the box is shown to be there and hidden for the whole interval: the destroyed window's last `box hidden` came at or before its start, the destroy is clean and after its end, and no `box built`, `box lost` or `box hidden` line falls inside. The build logs no line when a hidden box is shown again, so a show is seen only through a later hide or a destroy that is late or missing. `kept_box` is `no` on evidence against it and `unverified` without a clean destroy to prove it; both are rejected. Every lookup of the destroy reads only the launch's own part of the log (its `launched` to `stopped` events), since window numbers start again in every launch. The other lookups (cards, remarks, lines and calls) need no such bound: they take only lines inside an interval's own time span, launches never overlap in time, and a card left open is cut at the next launch's start. The stand-in's destroy is C2's (`t3b1-fakeprogram.ps1` on `claude/t4-integration`, its delay from `-BoxSec`, 2f88ab5 on); a dry run gives such a stand-in `-BoxSec` 45 s × the time scale, so the destroy falls in the gap as in a live run (an older stand-in without the parameter is started as before). The dry suite checks that `destroy.csv` and 5b agree.
- `6_repeated_visits`: five whole cycles. Each is an invitation (8 s, 1 interval with one message), Paws home with the box open (5 s, 1 interval), then the close (10 s, 1 interval). Cycle 1 comes after the destroy and re-creates the box (`box built`); cycles 2 to 5 come less than 45 s after a close and reuse the kept box, so `trend.csv` from cycle 1 to 5 compares a re-created box with kept ones, and the report says so.
- `7_teardown`: 60 s more after the last visit, then 4 intervals: all after the last close's destroy.

The developer commands and their log lines are C2's, read in `duo.rs` and the pet page on `claude/t4-integration@c342179`: `pawsinvite` and `pawsleave` are what the tray's two items call, and `boxclose` is the box's own close. The stand-in program logs `box session ends` on `boxclose` as the app does. Recheck all three on the final T4 pin before a live segment.

A launch is about 15.2 minutes and a baseline launch about 1.8 (segment 1: 66 min, lease 69). Why these numbers:
- **Launches.** Three launches per block are the fewest that give a spread. Independent starts differ more than intervals within one start.
- **Intervals.** Four intervals per phase give a median and a range per launch, and twelve values per phase over the block.
- **Baseline blocks.** The two baseline blocks show drift. If they differ by more than T5's difference from them, the run is reported as not conclusive rather than redone longer.
- **Not longer.** A longer segment would not show a trend of hours: ADR-0192 says such a trend is not claimed.

**The baseline build.** Every build of a live run must carry the provider guard (below), or the run is refused before anything starts. Two baselines qualify:
- **Recommended: the T5 build with the duo flags off** (no `-BaselineExe`; `runner.txt` says so). From 0.12.0 the duo is on without any variable (ADR-0205), so `baseline-solo.json` sets `STREAKBOOM_DUO=0`, and `plan.mjs` refuses a baseline scenario without it. For the older builds `0` is the same as unset. One binary for both arms, so the comparison isolates what the experiment costs while it runs; build differences cannot leak in. Its cost: the baseline includes whatever the duo code costs while switched off (its idle listeners and timers, the larger binary), so the difference understates the full change against main. That is the question T5 asks (#9: what a visit costs), so this is the default.
- **Main plus the guard commit** (`-BaselineExe`, main with C2's `a1868eb` and built with the duospike identifier). It answers "against what ships today". Its cost: one more build to make and keep, and the guard commit may not apply cleanly to main. Two binaries also differ in more than the experiment (other commits, build settings), so a difference is the whole branch, not the visit. Use it only if Vinh or the coordinator asks for that number.

**No provider is contacted.** Every launch, in both arms and also with `STREAKBOOM_DUO_FAKE=1` (which blocks only with the experiment on), runs with `STREAKBOOM_TEST_NO_BRAIN=1`. Only a duospike build with C2's guard (`a1868eb` on) honours it; a build without it, main included, would ignore the variable and could call a provider with the stored key. So before a live start, `lib/provider-guard.ps1` reads each build and refuses one that does not carry `STREAKBOOM_TEST_NO_BRAIN`, `provider blocked: ` and `provider request: ` (a build that does not log the requests it lets through could not show one). After the run, the copied `duo-log.txt` is scanned: an attempt admitted past the guard (`provider request: <command>`, written by the duospike build from `76039f7`, or the older `brain peak|paws provider=`) makes the run an error (exit 3), and `runner.txt` gives the attempts admitted past the guard and the refusals. An admitted attempt is a request let through, not proof that the network was reached (Codex on #9). Each launch's `STREAKBOOM_*` variables are written to `events.csv` as an `env` event.

**The T4 build.** T5 runs on the T4 build (ADR-0200: `@paws` no longer invites, and the box stays after Paws leaves), so the scenario uses the tray's paths above rather than a typed invitation and a tray press.

**Each launch starts as a returning user; a first launch is not measured** (C1's choice (a), 2026-12-24). The test data folder is empty on the laptop, so a launch from it would be a first install: the tour opens at 4 s and ends itself at about 94 s, and the consent card retries from 12 s every 20 s and opens at about 112 s. The consent card has no timer of its own, so it would stay open through every baseline interval, while the T5 arm's first `pawsinvite` closes it: the arms would differ. Before every launch the runner therefore puts the folder back as it was backed up and writes `pet.json` with the duo harnesses' shared helper `scripts/windows/returning-user.ps1` (`Set-ReturningUser`): the tour done, the consent asked twice (the most it is ever asked, so it is not asked again, and it stays unanswered: nobody says yes or no for the person), and updates off. Everything else is the app's own default. `scripts/perf/seed.test.mjs` reads the helper's JSON with the app's own load function. The runner writes it only into the checked test folder, after the backup; the folder is restored by hash at the end as before. A launch also no longer sees what the launch before it wrote.

The timed cards and lines, read in the pet page at `claude/t4-integration@29d735d` and rechecked at `21e026a`, and what each does in a segment:

| At | What | In a segment |
|---|---|---|
| 1.5 s | the greeting (a line) | in the warm-up |
| 4 s | the tour (a card) | never: the seed says it is done |
| 12 s on | the consent card | never: the seed says it was asked twice |
| 25 s | a shared milestone (a line) | none is reached: the memory is fresh each launch (`chat.1` can be reached after the talk, see the next row) |
| 40 s on | the per-day consent card | never: only after a yes |
| 60 s, then every 6 h | the update check, and its card | never: the seed turns updates off, so there is no network call either |
| 10-15 min, then every 2 min while blocked | the pet's own remark (a line), the "call me" card (the solo pet only, after 3 days), start-with-Windows (a card, after 2 days of use) | the cards never (a fresh memory and a new install); a line can come in a T5 launch (about 15 min) and not in a baseline launch (under 2 min), so the arms differ there: such intervals are marked (below) |
| on a menu open or a typed chat without a key | the brain card | not expected (the scenario opens no menu), but possible; the log check below catches it |

**An interval with a card open is invalid.** The program logs `panel open <name>` and `panel closed` (`scripts/perf/summarise.mjs`, `cardSpans`). Any interval during which a card was open, even for a moment, is marked invalid in `intervals.csv` with the card's name, and `phases.csv` counts them (`card_intervals`). A program that does not log its cards would make this check prove nothing, so each scenario requires the line `panel log on` during the warm-up (`startLine`); without it the run is VOID before the first interval. The lines come through `test_log`, which writes only in the duospike build, with the flags on or off (`ed31882`, `21e026a`), so Stable and Preview write nothing new; a build without them stops at the first warm-up.

**An interval with an unprompted remark is marked.** The program logs `proactive <trigger>` when the pet speaks by itself (through `test_log`, which writes only in the duospike build, with the flags on or off, from `21e026a`). The interval is kept, marked in `intervals.csv` (`remark`), counted in `phases.csv` (`remark_intervals`), and `phases-no-remark.csv` gives the same summary without those intervals. The report gives each phase with and without them.

**Timing.** In the dry run at full speed (no time scale, the stand-in program), one baseline launch and one T5 launch took 14.2 minutes (849 s, exit 0, 34 of 34 intervals valid). The planner gave 16.1 minutes unpadded and 19 padded, so it overestimates on the stand-in. The real program, with WebView2 and a heavier sampling query, has not been timed.

## What stays unknown until the first live segment
- **WebView2 and the job.** Whether WebView2's processes stay inside the job or break away (Chromium makes its own nested jobs). `samples.csv` marks `in_job` per process (1, 0, or -1 unknown). An interval's `job_coverage` is complete only if every process seen was in the job in every sample; partial (one outside) and unknown (membership -1 or empty) give no `cpu_job_pct`, only `cpu_job_incomplete_pct`, kept apart. `phases.csv` carries `job_complete`, `job_partial`, `job_unknown` and `job_none` over the valid intervals, and each figure's `_n` is its own denominator (Codex on #9).
- **The command file under the job start.** Whether the real build reads its command file when started by `CreateProcess` (suspended, no inherited handles) instead of `Start-Process`. The 2026-12-10 run of T3b1 showed that the start path matters (`duo-t3b1.ps1`, `StartProgram`). If it does not, the first command is not taken within 3 s and the segment is VOID within its first minute. Nothing is measured wrong.
- **Five visits in a row.** Whether the real program accepts them about 40 s apart (an entry cooldown or the dispatch quota of T2d). A refused entry is a VOID at its `expect`. The quota might only shorten the talk, which the line totals of `phases.csv` and `launches.csv` show as fewer lines.
- **The planner's costs** (`COST` in `plan.mjs`) against the real program: the time per command and per interval of sampling on this laptop with WebView2's processes. The lease check before every interval stops a slow segment early instead of running past its lease.
- **Reply latency.** Not measured in segment 1, per message or on screen: only the command channel and the line and call totals.
- **Not covered.** Other machines, monitors, DPI, battery, Windows 11, real providers (they need keys), and trends of hours (ADR-0192).

## Segment 1 on the T4 build (2026-12-25, live)
Run by the coordinator on Vinh's go, on this laptop, from 02:13:24 to 03:05:24 (52 minutes against the planner's 66). Build `77a17b8` (duospike, sha256 `eb5b13d8…1928`), scripts `df01d1c`, the baseline the same build with the duo flags off. Records: `D:\Claude\projects\streakboom-t3b1-run\t5-seg1-77a17b8`. Exit 0, the data restored with every hash matching, the lock released. The provider guard refused one request (`brain_chat`, in the first baseline launch) and let none through.

**What the run settled about the method.**
- The real build took its commands under the job start: no VOID, every `expect` met.
- WebView2's processes stayed in the job. 140 of 141 intervals have complete job coverage; one has a single renderer sample of unknown membership (b3.2, interval 2), so that interval has no job figure.
- The process kinds came out as planned: main, browser, gpu, two utilities, crashpad, renderers, and none unknown.
- In each T5 launch exactly one renderer ended in the 5a to 5b gap. It is reported as a candidate for the box's, not linked to the window.
- The power record was complete: AC in every sample, the nine launch checks, the System log read with 0 events. The session is "continuous AC".
- No card was open and no unprompted remark came in any interval. 141 of 141 intervals are valid.

**Figures.** Private memory of the whole tree, MB, the median of each launch's intervals:

| Phase | b2.1 | b2.2 | b2.3 |
|---|---|---|---|
| `1_solo_idle` | 119.8 | 120.7 | 114.9 |
| `2_visit_idle` | 145.1 | 171.4 | 167.9 |
| `3_visit_talk` | 159.9 | 168.9 | 177.9 |
| `4_box_open_paws_gone` | 159.6 | 170.1 | 192.5 |
| `5a_closed_kept` | 162.5 | 173.8 | 198.7 |
| `5b_after_destroy` | 118.9 | 122.2 | 155.0 |
| `6a_repeat_visit` | 173.3 | 170.4 | 167.4 |
| `7_teardown` | 120.6 | 125.9 | 117.1 |

- The destroy came 45,047 to 45,123 ms after the hide, in the gap, with no flag.
- From 5a to 5b the tree fell by 43.6, 51.6 and 43.7 MB. The candidate renderers held 41.7, 47.9 and 46.5 MB when last seen.
- At teardown each launch was 0.8, 5.2 and 2.3 MB above its own solo median.
- CPU, % of one core, the median of all the block's intervals (`cpu_job_pct`): solo 8.4, visit idle 13.7, talk 36.2 (canned replies), Paws gone with the box open 11.7, closed and kept 8.2, after the destroy 7.8, teardown 6.7.

**Launch b2.3 after the destroy.**
- Facts:
  - In 5b the tree was still 40 MB above its solo median. Nearly all of it was the renderer that had been there since solo (pid 7404, the only renderer present from solo to teardown). Its median was 34.1 MB in solo. It rose through the visit (42 to 45) and the talk (48 to 65 by interval). It kept rising with nothing said: 72 to 74 with Paws gone, 76 closed, and 77 to 85 after the destroy. It peaked at 93.1 in the first repeated visit.
  - Between two samples 1 s apart (02:53:05.8 and 02:53:06.8) it fell to 52.7, and then to 40.5. It stayed at 40 to 46 to the end; the teardown median was 42.2.
  - The fall came 0.8 to 1.8 s after the last reply of that visit's exchange was shown (`presented paws row`). No line of the program's log falls at the fall itself. The next line, `box hold false`, came 0.9 s after the first low sample.
  - In b2.1 and b2.2 the same renderer stayed between 40 and 59 MB throughout.
  - Compared with b2.1 and b2.2, b2.3's log has one fewer `bubble peak` line (none before the second box was built) and one more `box hidden`, at 1 ms after `box session begins` on the fifth repeat's invitation, outside every interval. The rest of the log is the same, line kind by line kind.
- Inference, not measured: memory the page had not yet collected, freed by a garbage collection after the exchange, would fit. The growth was in the pet's own renderer and was freed without a destroy, so it is not the box's window.
- So: b2.3's 5b figure is not the box's cost and not a leak that stays. The 5b median over the three launches is pulled up by it.

**Limits.**
- The baseline (the same build, duo off) was 8.65 % of a core in the first block and 4.3 % in the last. So the machine alone moved by about 4 points, and differences in CPU of that size say nothing about the duo. Memory moved less: the baseline medians were 114.0 to 131.8 MB before and 112.9 to 119.7 MB after.
- One machine, one night, canned replies.
- `latency.csv` is the test channel's delay, not a person's wait.
- "Box kept" in 5a is inferred from the program's log (the last hide before the interval, a clean destroy after it, no box line inside), not seen on screen.
- Figures are rounded half up to 0.1 (the coordinator's comment on #9 rounded seven of them down, by 0.05).

**Segment 2's condition.** The closed box's memory (`6c_repeat_after_close`) rose from cycle 1 to cycle 5 by 8.7, 10.3 and 11.0 MB. The spread of `7_teardown` within a launch is at most 3.6 MB. The visit phases (`6a`, `6b`) fell instead, because their cycle 1 has the box just rebuilt.

## Segment 2 on the T4 build (2026-12-25, live)
Run by the coordinator on Vinh's order, on this laptop, from 04:18:57 to 05:13:41. Plan: `baseline-solo.json=1,t5-repeats.json=2,baseline-solo.json=1`, with a duo-off launch before and after as C3 suggested; the planner said 70 minutes. Build `77a17b8`, scripts `df01d1c`. Records: `D:\Claude\projects\streakboom-t3b1-run\t5-seg2-77a17b8`.
- Exit 0, the data restored with every hash matching, the lock released.
- No provider request was let through or refused.
- The session is "continuous AC" (four launch checks, the System log with 0 events).
- 136 of 136 intervals valid, 4 with churn. 135 have complete job coverage; the other is a solo interval in b2.1. All 40 visits completed.
- Codex accepted the segment on #9 (comment 8047929236), after the coordinator's correction (comment 8047970626).
- No card, no remark, and no error line in the program's log.

**The closed, kept box over twenty visits** (`6c_repeat_after_close`, private memory of the tree, MB, the mean of each five visits):

| Launch | 1-5 | 6-10 | 11-15 | 16-20 | visit 1 → 20 | slope over 11-20 |
|---|---|---|---|---|---|---|
| b2.1 | 162.8 | 168.8 | 172.1 | 172.7 | 153.3 → 171.7 | 0.11 MB per visit |
| b2.2 | 160.6 | 165.6 | 170.3 | 172.5 | 153.7 → 173.7 | 0.53 MB per visit |

- Most of the rise is in the first ten visits. b2.1 is nearly flat after visit 10, while b2.2 still rose slowly at visit 20. The rise slows; a ceiling is not shown.
- The open box with Paws gone (`6b`, visits 16 to 20, without the bubble below) is at the same level, 168 to 173 MB.
- After the last close, its destroy and the 60 s teardown, the tree was at 122.6 and 120.8 MB (b2.1), and 118.7 and 115.1 MB (b2.2). The duo-off launches were 130.2 to 108.3 MB before and 141.4 to 112.9 MB after, falling over their first minute. Solo in the T5 launches was 135.3, 128.4 and 127.9, 120.0, measured only in the first 30 s after the warm-up.
- A visit with talk (`6a`): interval means 151.8 to 208.7 MB, median 175.8, highest sample 213.8. CPU, the median of `cpu_job_pct`: 23.2 % of a core with talk, 11.7 with Paws gone, 7.9 closed. The machine's other load was 44 to 194 %, so no finer CPU conclusion is drawn.

**The third renderer: Peak's bubble window, identified by timing and the log.**
- In 8 of the 40 visits (b2.1 visits 4, 7, 8, 10 and 19; b2.2 visits 7, 10 and 13), a third renderer of 22.8 to 29.8 MB was in the `6a` and `6b` intervals and gone by `6c`. These are the eight highest `6a` readings.
- In exactly those 8 visits and in none of the other 32, the log has `bubble peak anchor=main` and `shown peak <N>` (31 to 39 characters), at the invitation, before Paws joined. The bubble window is made when used and destroyed 45 s after it is hidden (`BUBBLE_IDLE_DESTROY`, `lib.rs`).
- The renderer was in the first `6a` sample, about 9 s after the bubble showed. It was still in the last `6b` sample (44 s after) and gone by the first `6c` sample (55 s after). That is where a 45 s idle destroy falls after a few seconds of showing, all 8 times.
- The line is the designed accept line: Peak's `pawsAccept` (`app/src/lib/ui.ts:171`), one of three, of 31, 37 and 39 characters in English, which are the lengths logged.
- Not known: why it showed at only 8 of 40 invitations. The page says it only when Peak is not in Quiet, not away, on the screen and not dozing (`runInvitation`, `+page.svelte`, around line 2582), and the log records none of those states. So which condition held back the other 32 is not shown.
- Not shown: the bubble's hide and destroy times (not in the record) and a link from the process to the window.
- In segment 1 the same lines came before the second box was built in b2.1 and b2.2.

**The main process.**
- It rose in steps over the visits: by `6c` from 8.7 to 9.8 MB in b2.1 (most of it by visit 10) and from 7.5 to 9.4 in b2.2 (steps at visits 8 and 14). The box's destroy lowered it by 1.1 MB in both, to 8.7 and 8.3.
- Segment 1 ended at 8.1 to 8.5 after five visits and the talk, in all three launches. A settled duo-off main is 5.4 to 6.7.
- So the main process ends about 2 to 2.5 MB above a settled solo after five visits or twenty. That reads as a one-time step after the duo's first use rather than a growth per visit. Its cause is not known; duo state or allocator pages kept after first use would fit, unmeasured.

**Limits.** Twenty visits in a row at most, about 70 s apart, in two launches. One machine, canned replies, no hours of use, no battery. The solo reference in these launches is their first 30 s only.

## Offline evidence so far (2026-12-06, this laptop, no Streakboom program)
- `test-proc-sample.ps1`: a parent PowerShell process started two children that each burnt about 1.5 s of CPU and exited.
  - The job reported 4.59 s of CPU, 5 processes, 4 exited.
  - The per-process samples (taken every 0.3 s) had last seen 2.88 s for the children.
  - So the job keeps CPU that sampling loses at exits. That is why the job figure is primary and lastSeen is a lower bound. Its `lastseen_loss_est_pct` is an estimate, not a bound: it assumes each exit was observed and may have used every core for the actual gap after its last sample, and it cannot count a process that started and ended between two samples.
  - Closing the job ended the tree.
- **Not yet known:** whether WebView2's processes stay inside the job. Chromium makes its own nested jobs and could break away. `perf-run.ps1` records `in_job` per process, and the summary gives each interval's `job_coverage`. A partial or unknown interval has no complete job figure, and the report says so (lastSeen and stable remain).

- **Dry run of the T5 runner (2026-12-23, this laptop, no Streakboom program).** `perf-run-dry.ps1` passed all 30 checks it then had at time scale 0.1 on the stand-in program (on `ebcb2e1`, 2026-12-24, the suite has 44 checks and passed 3 runs of 3):
  - every phase had valid intervals;
  - the 12 Paws moves were confirmed by the stand-in's own lines;
  - the data folder came back with every hash the same, and the lease was released;
  - the two VOIDs and the seven refusals behaved as built.

## Report template
Copy this into the report of a run. Leave nothing blank: write "not measured" where needed.

```
# <what was measured> (<ticket>)
Status: measured <date> by <who>, lease <id>; a measurement, not a recommendation (budget decisions are the author's, #10).

## Setup
- Build(s): <branch@sha>, <tauri config>, exe SHA-256 <hash>; flags <env>; canned replies (no key).
- Baseline: <branch@sha> solo build, exe SHA-256 <hash>.
- Machine: <CPU, cores/threads, RAM>, <OS build>, <monitors, resolution, DPI>, power plan <GUID and name>, <AC/battery from meta.json, and whether any interval or phase row says otherwise>.
- Machine's other load (median machine_other_pct per phase): <...>; anything else running: <...>.
- Method: cpu-method.md at <revision>; sample period <s>; <n> launches x <m> intervals of <s> per phase; warm-up <s>.
- Counters: private committed bytes and working set (summed over the tree); CPU in % of ONE logical core over measured wall time.

## Results (median of valid intervals; [min-max]; n)
| Phase | Launches | Intervals (valid / churn) | Job coverage (complete / partial / unknown) | CPU job % (complete only) | CPU job % (partial or unknown) | CPU stable % | CPU lastSeen % (loss estimate) | Private MB | Working set MB |
|---|---|---|---|---|---|---|---|---|---|

## Command channel and totals (canned provider)
Per-message reply latency is not measured in segment 1: no row below is a reply time.

| Phase or launch | Messages planned / written | Line rows (total) | Call rows (total) | Command channel ms (median [min-max], n) |
|---|---|---|---|---|

## Baseline drift
Baseline block 1 vs block 2: <difference per figure>.

## Measured / inferred / not measured
- Measured: ...
- Inferred (hypotheses, marked): ...
- Not measured: other machines, monitors, DPI, battery, Windows 11, real providers (needs keys), on-screen latency, long runs, ...

## Decision needed (if any)
<options for the author; none chosen here>
```
