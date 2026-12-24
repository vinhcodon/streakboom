# The release-identifier check and the upgrade check (ADR-0205, V-255)

The unverified items of this check belong to V-255 (the coordinator, 2026-12-25), which points here at the merge.

ADR-0205 ships Paws on for everyone in Stable 0.12.0. Its point 5 says the duo's test aids never reach a release, and its consequences ask for one build with an identifier that is not the test one to show it (V-255). This plan says how that build is checked, and how the same run checks that the files of 0.10.0 and 0.11.11 still read. Asked by the coordinator on 2026-12-25 (c1-c3-live-67); prepared offline by C3. The live run needs Vinh's go and the coordinator's slot.

## The build
- The build is made from the release source with its own identifier, `com.streakboom.releasecheck`. It has its own data folder and its own single-instance lock, and it is never `com.streakboom.app`. The config is `scripts/windows/release-check/tauri.releasecheck.conf.json`, and the command, from `app/`, is `npm run tauri build -- --no-bundle --config ../scripts/windows/release-check/tauri.releasecheck.conf.json`.
- `--no-bundle` makes no installer and no updater artifact, so no signing key is involved. The exe lands where every build lands (`src-tauri/target/release`), so it is copied to a named file before another build overwrites it.
- `Assert-ExeIdentity -Approved com.streakboom.releasecheck` checks two things before anything starts. The exe must carry that identifier and not `com.streakboom.app`. The data folder must be `%APPDATA%\com.streakboom.releasecheck`, directly under `%APPDATA%`, and not a link.

## No provider request
The key entry is shared by every identifier: the keyring service is `streakboom` (`brain.rs`), the same for the installed Peak, Preview and every test build. A release-identifier build ignores `STREAKBOOM_TEST_NO_BRAIN` and `STREAKBOOM_DUO_FAKE` by design. And the program calls a provider by itself: segment 1's duo-off baseline tried `brain_chat` 80 s in, with no input. A proxy cannot stop it either, because requests go through ureq 2.12, which ignores proxy variables unless the code opts in.

**The guarantee is the provider guard (the coordinator's choice, 2026-12-25).** `provider_is_blocked` also refuses the identifier `com.streakboom.releasecheck`.
- The refusal comes before any key is read, and only from the app's own identifier, by exact match. `com.streakboom.app` and every other identifier are unchanged, with a test for that. C2 writes it.
- **So the checked build differs from the release in that one refusal.** `runner.txt` says so. The run refuses to start unless the build's commit contains the guard's commit (`-GateCommit`, `-BuildCommit`).

**Every provider path goes through one guard** (read at `32c01b1`).
- The four commands that reach a provider call `provider_blocked` first, before the key is read: `brain_connect` (validates a pasted key), `brain_models`, `brain_chat` (Peak and Paws) and `brain_remember`.
- The network calls (`generate_for` and `models_for` in `brain.rs`, `claude.rs` and `openai.rs`, through `run_generate`) are reached only from those four. C2's test in `lib.rs` fails when a command that calls them lacks the guard before the key.
- Some commands read whether a key exists but send nothing: `brain_provider`, `brain_set_provider`, `brain_status`, `brain_paws_has_own_key` and `brain_forget`.
- **The shared entry can also be changed.** `brain_forget`, `brain_paws_store_key` and `brain_paws_forget_key` delete or write it. So the invitation step must never open Settings or the brain card.
- The updater also uses ureq (`updater.rs`) and is not behind the guard. It stays off in every seed (`updates: "off"`), and the watch would see it.

**The connection watch is a second line, not the guarantee.**
- It reads the TCP table with `GetExtendedTcpTable` (IPv4 and IPv6, with the owning process; about 3 ms a read, and it matched `Get-NetTCPConnection` row for row on this laptop). It reads every 50 ms, from the program's start to the moment its tree is closed, and counts any connection of the main process to an address that is not loopback, an attempt (SynSent) included.
- A gap over 500 ms anywhere, the start included, or a program that ended early, makes the case VOID, not passed.
- A connection that opens and closes within one 50 ms gap can be missed. The dry suite records whether its 10 ms connection was caught.

**The real data.** The app's real data folders (`%APPDATA%\com.streakboom.app`, `%LOCALAPPDATA%\com.streakboom.app`, `%APPDATA%\com.streakboom.preview`) are listed by name, size and write time before and after, never opened. Any change fails the run. The run refuses while any Streakboom program runs.

## What the run shows (`scripts/windows/release-check.ps1`)
Four launches, about 90 s each, on synthetic data in the build's own folder. A command file `duo-cmd.txt` with the line `dump` is written before each launch.

| Case | Seed | Shown |
|---|---|---|
| plain | returning user, no `STREAKBOOM_*` variable | the program runs; `duo-cmd.txt` is neither read nor removed (same hash); no `duo-log.txt`, `duo-dump.txt` or `duo-cmd-result.txt`; Ctrl+Alt+P and Ctrl+Alt+Shift+P stay free; no remote connection |
| flags | the same, with `STREAKBOOM_DUO_FAKE=1`, `STREAKBOOM_DUO_NOBRAIN=1`, `STREAKBOOM_TEST_NO_BRAIN=1` | the same: the variables open no developer channel |
| upgrade-0.10.0 | `pet.json` and `memory.json` as 0.10.0 wrote them | the same, and what the program wrote back keeps every field and value of the old files except what a run moves by itself (`scripts/upgrade/compare-data.mjs`) |
| upgrade-0.11.11 | the same for 0.11.11 | the same |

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
- The clean stand-in passes all 25 rows: the four cases and the real data.
- Each fault gives only its own outcome:
  - FAIL for: the command file read; a log, dump or result file written; a shortcut held; the real data touched; a real connection; a field dropped; a value reset;
  - VOID for: both files left unwritten, a program that ends early, and a watch that missed 900 ms.
- Its 10 ms connection is recorded as caught or missed, without a verdict.
- The table reader is compared with `Get-NetTCPConnection`.
- Seven refusals come before anything starts.
- The first version (without the watch and the real data) ran 2026-12-25 with 20 ok, 0 FAIL. This version has not run yet: the desktop was C2's at the time.

## Not shown, and why
- **That the group chat is on with no variable set.** It needs an invitation through the program's own window (the typed route of `runInvitation`), which is written once the release build exists. The script touches no window yet.
- **That FAKE and NOBRAIN do nothing to a message.** No message is sent. The invitation step (with C2's final build) sends one: the guard refuses it, and no canned reply and no connection is the evidence.
- **The cap's rule on a day Paws has joined (60, then 120).** It needs C2's rule; the test has a `todo` for it. In the live run the fixtures' day is past, so today's counters start again.
- **Shortcuts other than the experiment's two defaults.** Windows has no list of who holds what, so only Ctrl+Alt+P and Ctrl+Alt+Shift+P are probed.
- **Whether the release build writes `pet.json` within 90 s.** If it does not, "kept" means untouched, and the row says so.

## Time
About 7 minutes for the four launches, plus the preflight; the lease needs 15. The build takes about 10 to 15 minutes before the slot and should not overlap a measuring run.
