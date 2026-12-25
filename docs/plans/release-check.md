# The release-identifier check and the upgrade check (ADR-0205, V-255)

The unverified items of this check belong to V-255 (the coordinator, 2026-12-25), which points here at the merge.

ADR-0205 ships Paws on for everyone in Stable 0.12.0. Its point 5 says the duo's test aids never reach a release, and its consequences ask for one build with an identifier that is not the test one to show it (V-255). This plan says how that build is checked, and how the same run checks that the files of 0.10.0 and 0.11.11 still read. Asked by the coordinator on 2026-12-25 (c1-c3-live-67); prepared offline by C3. The live run needs Vinh's go and the coordinator's slot.

## The build
- The build is made from the release source with its own identifier, `com.streakboom.releasecheck`. It has its own data folder and its own single-instance lock, and it is never `com.streakboom.app`. The config is C2's `app/src-tauri/tauri.releasecheck.conf.json` (the only one), and the command, from `app/`, is `npm run tauri build -- --no-bundle --config src-tauri/tauri.releasecheck.conf.json`.
- `--no-bundle` makes no installer and no updater artifact, so no signing key is involved. The exe lands where every build lands (`src-tauri/target/release`), so it is copied to a named file before another build overwrites it.
- **Build it with `scripts/windows/test-build.ps1 -Identifier releasecheck -Out <new folder>`.** The same script builds duospike (`-Identifier duospike`). It refuses a checkout with changes, builds with the identifier's config, copies the exe to `streakboom-<identifier>-<commit>.exe`, and writes the build record beside it (`.build.json`: identifier, config, commit, SHA-256).
- **The identity rests on the record and on the program's start, not on the exe's text** (the coordinator, 2026-12-25). Since `84091a8` every build carries the text of both test identifiers, so the strings cannot tell this build from duospike. Before anything starts:
  - `Assert-ExeIdentity -Approved com.streakboom.releasecheck` still refuses an exe with `com.streakboom.app` in it, and a data folder that is not `%APPDATA%\com.streakboom.releasecheck`, directly under `%APPDATA%` and not a link;
  - the record must name the releasecheck identifier and config, and its SHA-256 must be the exe's as it is now;
  - the exe's SHA-256 must be the one the caller approved (`-ApprovedSha256`);
  - the record's commit must contain the guard's commit.
- **The duospike runners use the same gate** (Codex on #29, 2026-12-25). `run-t3b1.ps1`, `duo-t3b1.ps1`, `perf-run.ps1` and `release-check.ps1` take `-ApprovedSha256` and refuse before any data write, backup, launch or input. The old single-test scripts go through `duo-guard.ps1`, which needs the duospike record and an approved SHA-256 from the environment variable `SBTEST_APPROVED_SHA256` (set by the coordinator); without it they refuse. The T3b1 dry suite's identity block has the fixtures: a duospike build with its record (accepted); a releasecheck build with the duospike text and not the Stable text, no record, a record of another SHA-256, a duospike record beside a releasecheck exe (all refused).
- **In every case, the program must show where it writes.** Within the first seconds it must write into `%APPDATA%\com.streakboom.releasecheck` or `%LOCALAPPDATA%\com.streakboom.releasecheck` (WebView2's folder), and into no other identifier's folder (the installed Peak's, Preview's, duospike's).
  - A write elsewhere is FAIL. No write within 20 s is VOID.
  - Either way the run stops there, before anything is typed, and later cases do not run.

## No provider request
The key entry is shared by every identifier: the keyring service is `streakboom` (`brain.rs`), the same for the installed Peak, Preview and every test build. A release-identifier build ignores `STREAKBOOM_TEST_NO_BRAIN` and `STREAKBOOM_DUO_FAKE` by design. And the program calls a provider by itself: segment 1's duo-off baseline tried `brain_chat` 80 s in, with no input. A proxy cannot stop it either, because requests go through ureq 2.12, which ignores proxy variables unless the code opts in.

**The guarantee is the provider guard (the coordinator's choice, 2026-12-25).** `provider_is_blocked` also refuses the identifier `com.streakboom.releasecheck`.
- The refusal comes before any key is read, and only from the app's own identifier, by exact match. `com.streakboom.app` and every other identifier are unchanged, with a test for that. C2 writes it.
- **So the checked build differs from the release in that one refusal.** `runner.txt` says so. The run refuses to start unless the build record's commit contains the guard's commit (`-GateCommit`).

**Every provider path goes through one guard** (read at `32c01b1`).
- The four commands that reach a provider call `provider_blocked` first, before the key is read: `brain_connect` (validates a pasted key), `brain_models`, `brain_chat` (Peak and Paws) and `brain_remember`.
- The network calls (`generate_for` and `models_for` in `brain.rs`, `claude.rs` and `openai.rs`, through `run_generate`) are reached only from those four. C2's test in `lib.rs` fails when a command that calls them lacks the guard before the key.
- Some commands read whether a key exists but send nothing: `brain_provider`, `brain_set_provider`, `brain_status`, `brain_paws_has_own_key` and `brain_forget`.
- **The shared entry can also be changed.** `brain_forget`, `brain_paws_store_key` and `brain_paws_forget_key` delete or write it. So the invitation step must never open Settings or the brain card.
- The updater also uses ureq (`updater.rs`) and is not behind the guard. It stays off in every seed (`updates: "off"`), and the watch would see it.

**The connection watch is a second line, not the guarantee.**
- It runs in a small process of its own (`rcwatch-<random>.exe`, a name that no check for a running Peak matches), compiled from the script's C# into the run's own new folder, at above normal priority. It is started and warmed up before the program, so the invitation step can type while it samples and this script's garbage collection cannot hold it.
- Its SHA-256 is recorded at the build and compared before every start, so a file changed in between is refused.
- It always ends: on the stop, when the script's finally closes it, when its input pipe breaks, and when the script's process is gone (it waits on that process's handle).
- A watch that never says it is ready, or that dies during a case, makes that case's connection row VOID, never a pass. The row names what made the largest gap: the measured sleep before it, the table read that ended it, and the watch's own collections. It reads the TCP table with `GetExtendedTcpTable` (IPv4 and IPv6, with the owning process; about 3 ms a read, and it matched `Get-NetTCPConnection` row for row on this laptop). It reads every 50 ms, from the program's start to the moment its tree is closed, and counts any connection of the main process to an address that is not loopback, an attempt (SynSent) included.
- A gap over 500 ms anywhere, the start included, or a program that ended early, makes the case VOID, not passed.
- A connection that opens and closes within one 50 ms gap can be missed. The dry suite records whether its 10 ms connection was caught.

**The real data.** The app's real data folders (`%APPDATA%\com.streakboom.app`, `%LOCALAPPDATA%\com.streakboom.app`, `%APPDATA%\com.streakboom.preview`) are listed by name, size and write time before and after, never opened. Any change fails the run. The run refuses while any Streakboom program runs.

## What the run shows (`scripts/windows/release-check.ps1`)
Six launches, about 90 s each, on synthetic data in the build's own folder. A command file `duo-cmd.txt` with the line `dump` is written before each launch. Every case also has the identity row, and the run has one row for the real data.

| Case | Seed | Shown |
|---|---|---|
| plain | returning user, no `STREAKBOOM_*` variable | the program runs; `duo-cmd.txt` is neither read nor removed (same hash); no `duo-log.txt`, `duo-dump.txt` or `duo-cmd-result.txt`; Ctrl+Alt+P and Ctrl+Alt+Shift+P stay free and no shortcut is saved; no remote connection |
| flags | the same, with `STREAKBOOM_DUO_FAKE=1`, `STREAKBOOM_DUO_NOBRAIN=1`, `STREAKBOOM_TEST_NO_BRAIN=1` | the same: the variables open no developer channel |
| upgrade-0.10.0 | `pet.json` and `memory.json` as 0.10.0 wrote them | the same, and what the program wrote back keeps every field and value of the old files except what a run moves by itself (`scripts/upgrade/compare-data.mjs`). An empty list or object the run filled is kept if the same path still holds a list (or an object). Two changes the program makes on purpose are allowed, each exactly: `tour.done` from false to true in `pet.json` (an existing user never gets the tour unasked), and `keptCheck` in `memory.json` to the day of the run, from empty or an earlier day |
| upgrade-0.11.11 | the same for 0.11.11, and a shortcut the person saved (`duo-keys.json`, Ctrl+Alt+P) | the same, except that the saved shortcut must stay: Ctrl+Alt+P held while the program runs, Ctrl+Alt+Shift+P free, and `duo-keys.json` still holds it |
| invite | returning user, no variable | the same as plain, and: one double click on Peak's own window, then an invitation (`call Paws`) typed into Peak's own input, read back before Enter; the group chat window opens; one message is typed into the chat's own field and sent; after 12 s the chat shows none of the test build's canned replies (its text is kept in `<case>-chat.txt`). With a key stored, Peak's network line (ADR-0206: the guard refuses the request as a network error, and Peak is out) must follow the message, in the chat's own language, or the row `network line` FAILs. The chat's own field tells whether a key is stored: its no-brain placeholder means none is, so no request is made, and the row is VOID; with neither placeholder it is VOID too. The texts are read from the build's own commit (`scripts/windows/lib/chat-texts.mjs`, which runs `git show` itself and prints ASCII JSON, since Windows PowerShell 5.1 decodes a program's output with the console code page; the dry suite compares them exactly in en, vi and ja through that same pipe, with a mutation that prints raw UTF-8), and the key store is never touched |
| invite-flags | the same, with the three variables | the same: with FAKE set, a canned reply would show it working in a release |

**The input rules of the invitation step** (`scripts/windows/lib/release-invite.ps1`):
- Nothing is clicked but Peak's own window, and only if the point is on the primary screen (the absolute click maps to it alone) and the window under that point is the program's, checked before each of the two clicks.
- Peak's window lets the pointer through until the program's hit test sees the pointer over the cat (`lib.rs`, `spawn_hit_test`), and a click-through window is not found at a point. So the pointer is first moved to the point inside Peak's window, with no button pressed. The step then waits up to 2 s for the window to take it, and only then makes the owner check before the first click. The clicks use the primary button, the right one when the person has swapped the buttons.
- Before every key, all of these must hold, or the step stops at once, VOID:
  - the window in front belongs to the program's main process and is the expected one: for the invitation, Peak's input, the window titled `Streakboom bubble`, found by its title and not by what is in front first; for the message, the chat's own window. Another window of the same program is a VOID;
  - the focused element is a text field of a process in the program's own job: WebView2's content runs in `msedgewebview2.exe`, which other programs run too, so membership of the job the program was started into decides, read live, never the name;
  - that field is not a password field and is not named like a key field;
  - no second window titled `Streakboom` (Settings) is open.
- What was typed is read back before Enter from the focused element resolved once: it is validated before the read, must still be the focused element after it, and is validated again. A mismatch says only that it did not match, with the lengths.
- No text or name read from an element or a window goes into a result, a log or the console. The one exception is `invite-chat.txt`, the text of the program's own chat window, read by its handle after the handle is checked again.
- Settings and the brain card are never opened, because the shared key entry can be changed there.

- **The shortcut probe**: the script registers each combination for its own thread and releases it at once. If another program already holds one before the launch, the run refuses.
- **The data**: the folder is removed after each case and at the end. A folder the check did not make (no marker file) is never touched; the run refuses. WebView2's own folder under `%LOCALAPPDATA%\com.streakboom.releasecheck` stays; it holds no person's data.
- **The result**: `results.csv` has one row per case and check, outcome `pass`, `FAIL` or `VOID`, plus one row for the real data. `runner.txt` gives the exe's SHA-256, the guard's commit, each case's variables, the watch's settings, and the release of the lock.
- **Exit codes**: 0 means every check passed, 1 a check failed, 2 refused or a check VOID with none failed.
- **A file the program did not write in the run** is `VOID` (not shown), never a pass.

**The synthetic files.**
- `scripts/upgrade/make-old-data.mjs` makes them with each version's own `state.ts` and `memory.ts`, taken from the tag. The fixtures are in `app/src/lib/fixtures/upgrade/<version>/`, with `source.json` naming the tag's commit.
- Every value is set away from its default where possible: 59 chats today, the consent asked twice, mood, closeness, language, gentle, updates off, a pet name, six sessions.
- They are never a person's files.
- `app/src/lib/upgrade-data.test.ts` reads them with this build's own `parse` and `parseMemory`: nothing lost or changed, the write-back reads the same, and today's 60th chat is allowed but not the 61st. Neither file stores a shortcut.

## Dry suite (`scripts/windows/release-check-dry.ps1`)
It runs on `release-standin.ps1` in scratch folders, with a scratch lock and a scratch "real data" folder. It starts no Streakboom program, touches no window, and sends nothing off this machine: the connecting stand-in connects to this machine's own address.
- The clean stand-in passes all 32 rows: the four cases with their identity and shortcut rows, and the real data. The invitation cases are not in the dry suite: the stand-in has no windows.
- Each fault gives only its own outcome:
  - FAIL for: the command file read; a log, dump or result file written; a shortcut held; a saved shortcut forgotten; the real data touched; a real connection; a field dropped; a value reset;
  - VOID for: both files left unwritten, a program that ends early, and a watch that missed 900 ms;
  - the identity: a write into another identifier's folder is FAIL, no write at the start is VOID, and either stops the run before the next case.
- Its 10 ms connection is recorded as caught or missed, without a verdict.
- The upgrade compare's tests pass (`scripts/upgrade/compare-data.test.mjs`). In a copy, each exactness check is weakened in turn: the kind of a filled empty list or object, `tour.done` only from false to true, `keptCheck` only to a day of the run. With any one weakened, a test must then fail.
- The table reader is compared with `Get-NetTCPConnection`.
- The order of the invitation's checks is tested with fakes (`release-invite-fixtures.ps1`): focus lost during the read-back (nothing read or recorded, no Enter), focus moved during the read (no Enter), the window in front lost during the read (no Enter), another window of the program in front of the chat while the message is typed (no Enter), the click target changed between the two clicks (no second click), a window that lets the pointer through until it is over it (the pointer moved, then both clicks), a point that never becomes the program's (no click), a key field's name not printed, and the network line: with a key, present after the message passes, while missing, only before the message, or in another language FAILs; with no key or no placeholder it is VOID. Its three checks each have a mutation. Each new check is also removed in a copy of the library, and its fixture must then fail.
- The invitation step's two rules are checked on their own: a point off the primary screen is refused, and a process outside the program's job is refused while one inside it is accepted.
- Seven refusals come before anything starts.
- The first version (without the watch, the real data and the identity) ran 2026-12-25 with 20 ok, 0 FAIL. This version ran 2026-12-25 on `ecf8351` plus its fixes with 30 ok, 0 FAIL (largest gap of a clean case 342 ms; the 10 ms connection was missed). Its first run found four faults of the suite and the watch, fixed before it: the watch thread's own start-up counted as a gap (it now starts and waits before the program), a one-line connection list flattened into its fields, a 3 s dry run too short for the stand-in's start, and a variable that overwrote the suite's counter. After the first live run it ran with 44 ok, 0 FAIL, the C# watch's largest gap in a clean case was 81 ms, and the 10 ms connection was caught.

## The first live run (2026-12-25, build `ab2f67e`, scripts `35b5a85`)
Exit 1, with 4 FAIL and 3 VOID. The evidence is in `D:\Claude\projects\streakboom-t3b1-run\live-ab2f67e-2\releasecheck`. The developer files, the shortcuts, the identity and the real data all passed in every case.
- **pet kept FAIL in both upgrade cases** (`tour.done` false to true). The program does this on purpose: `+page.svelte` marks the tour done for an existing user. It is now an exact allowance.
- **memory kept FAIL in both upgrade cases** (`marks` and `said` reported lost). This was a fault of the compare, not a loss. An empty list or object was a leaf of its own, so when the run filled it (the `days.7` mark and its line), the old leaf counted as gone. The saved files hold every old value. In 0.11.11, `keptCheck` went from empty to the day of the run, which `+page.svelte` does on purpose when Peak looks at the kept days; that is now an exact allowance too.
- **invite and invite-flags VOID**: the point belonged to another window. Peak's window is click-through until the hit test sees the pointer over the cat, and the script checked the owner before moving the pointer. Fixed as above. The group chat was not exercised.
- **plain "no remote connection" VOID** (largest gap 628 ms, in the first case). The gap was counted from the process's creation time, read by `Get-Process` after the start, and the sampler was a PowerShell runspace sharing the process with the identity poll. Now the start time is taken just before the process is created, and the loop is compiled C# on its own thread, above normal priority, with a 1 ms timer. The result row names where the largest gap fell. On this machine, with the main thread walking `System32` and forcing garbage collections, the largest gap was 55 ms. The 500 ms limit is unchanged.

## The second live run (2026-12-25, build `ab2f67e`, scripts `64e04d7`)
0 FAIL and 2 VOID. Both upgrade cases were clean, and the invitation opened the group chat in case invite. The evidence is in `D:\Claude\projects\streakboom-t3b1-run\live-ab2f67e-3\releasecheck`.
- **plain "no remote connection" VOID**: a 528 ms gap that began 136 ms after the start. The five other cases had at most 96 ms. As in the first run, the long gap was in the first case.
  - Shown here: a thread inside the script's own process stops whenever that process collects garbage. A forced 274 ms collection made a 281 ms gap.
  - Not seen live: that this is what happened. The first case follows the preflight's work (the build's hash, the real folders' listing), so its first collection is likely the largest.
  - The watch now runs in its own process, where the same collection leaves no gap. The dry suite checks this, and checks that the old arrangement still shows the gap.
  - The row now names what made the largest gap. If the machine itself, the disk or a scan holds the watch, the case stays VOID and the row says so. The limit is unchanged, and the first case is kept.
- **invite-flags "invitation typed" VOID** ("the window in front is not the expected window"). The step took as Peak's input whatever window of the program was in front at the first moment the guard passed.
  - Right after the double click that is Peak's main window. Its page counts as a text field (a Document), so the guard passed there, and the step stopped when the bubble came in front.
  - The window is now found by its title (`Streakboom bubble`; `Streakboom chat` for the message), with the full guard. A fixture plays this exact order, and removing the binding reproduces the live message.

## The third live run (2026-12-25, build `af09432`, scripts `af09432`): passed
56 rows, all pass, 0 FAIL, 0 VOID, exit 0. Evidence: `streakboom-t3b1-run/live-af09432/releasecheck`; Codex accepted it on #29 (comment 8064444345).
- **invite and invite-flags** passed every row: the invitation was typed and read back, the group chat opened, the message was sent, no canned reply came, and Peak's network line followed the message once, in English.
- **The watch in its own process:** the largest gap was 365 ms, from the start to the first sample of the first case; the other five cases were at most 88 ms.
- **Both upgrades** kept every field and value of the synthetic files. The real data did not change.
- **Seen with it:** the build wrote `pet.json` and `memory.json` within a case, and WebView2's folder is `%LOCALAPPDATA%\com.streakboom.releasecheck`.

## The screen picture in a Stable build (ADR-0207): to run on the release build
The app changed after `af09432`, so the runs above say nothing about this. No script does these steps yet.

**1. No picture is taken.** A picture leaves no file, no log line in Stable and no connection. One thing can be seen from outside: for each picture the program marks its own visible windows as left out of a capture (`SetWindowDisplayAffinity`, `platform/windows.rs`) for a little over 60 ms, and takes the mark off again. Any program can read that mark with `GetWindowDisplayAffinity`.
- Seed: the returning user, with `settings.screenPicture: true` in `pet.json`.
- Watch: read the mark of Peak's window every 10 ms for the usual 90 s, on its own thread, and record the largest gap. A gap over 50 ms anywhere makes the row VOID. No key, no click; Peak visible and awake, and nothing in full screen (a picture is not taken then in any build).
- Pass: the mark is never set.
- **The control comes first.** The same watch and the same seed on a developer build of the same commit (cargo feature `terrain-overlay`) must see the mark at least once. Without that, "never set" shows nothing, and the row is VOID. The mark has not been watched live, so whether the control sees it is not known.
- Limit: this shows that the program's one way of taking the picture did not run. It does not show that no other code read the screen; that is read in the source by the tests (`picture.rs`: the gate comes before the capture, and no other command captures).

**2. The choice is kept.** After the run `pet.json` still holds `screenPicture: true`.

**3. No checkbox.** By hand, because the script never opens Settings: open Settings, Privacy, and look. The switch "Let Peak look at where windows are before it moves" is there; no switch and no note about a grey picture is. Look only: the key entry is shared with the real app.

If step 1 cannot be run, the claim rests on the tests alone: the rule for even and odd versions, the order of gate and capture, and the page's rules.

## Not shown, and why
- **A real failure of a request.** The network line was seen because the test guard refuses the request. A real network cut, a rejected key and a rate limit were not tried (V-256).
- **Whether WebView2's processes stay in the job on another machine.** They did on this one (the invitation passed). If they break away, the focused field is not counted as the program's and the invitation is VOID every time; it never passes by that. Peak on a second screen gives VOID too.
- **The cap's rule on a day Paws has joined (60, then 120)** is a unit test on the fixtures (`upgrade-data.test.ts`), not part of the live run. In the live run the fixtures' day is past, so today's counters start again.
- **Shortcuts other than the experiment's two defaults.** Windows has no list of who holds what, so only Ctrl+Alt+P and Ctrl+Alt+Shift+P are probed.

## Time
About 10 minutes for the six launches, plus the preflight; the lease needs 15. The build takes about 10 to 15 minutes before the slot and should not overlap a measuring run.
