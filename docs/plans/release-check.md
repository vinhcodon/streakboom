# The release-identifier check and the upgrade check (ADR-0205, V-255)

ADR-0205 ships Paws on for everyone in Stable 0.12.0. Its point 5 says the duo's test aids never reach a release, and its consequences ask for one build with an identifier that is not the test one to show it (V-255). This plan says how that build is checked, and how the same run checks that the files of 0.10.0 and 0.11.11 still read. Asked by the coordinator on 2026-12-25 (c1-c3-live-67); prepared offline by C3. The live run needs Vinh's go and the coordinator's slot.

## The build
- The build is made from the release source with its own identifier, `com.streakboom.releasecheck`. It has its own data folder and its own single-instance lock, and it is never `com.streakboom.app`. The config is `scripts/windows/release-check/tauri.releasecheck.conf.json`, and the command, from `app/`, is `npm run tauri build -- --no-bundle --config ../scripts/windows/release-check/tauri.releasecheck.conf.json`.
- `--no-bundle` makes no installer and no updater artifact, so no signing key is involved. The exe lands where every build lands (`src-tauri/target/release`), so it is copied to a named file before another build overwrites it.
- `Assert-ExeIdentity -Approved com.streakboom.releasecheck` checks two things before anything starts. The exe must carry that identifier and not `com.streakboom.app`. The data folder must be `%APPDATA%\com.streakboom.releasecheck`, directly under `%APPDATA%`, and not a link.

## No provider request
The key entry is shared by every identifier: the keyring service is `streakboom` (`brain.rs`), the same for the installed Peak, Preview and every test build. A release-identifier build ignores `STREAKBOOM_TEST_NO_BRAIN` and `STREAKBOOM_DUO_FAKE` by design. And the program calls a provider by itself: segment 1's duo-off baseline tried `brain_chat` 80 s in, with no input. A proxy cannot stop it either, because requests go through ureq 2.12, which ignores proxy variables unless the code opts in.

So the check itself cannot keep a request from leaving. `release-check.ps1` refuses to start without one of these guarantees (`-NoProviderBy`), a choice the coordinator put to Vinh on 2026-12-25:
- **Gate**: the provider guard also refuses the identifier `com.streakboom.releasecheck`. The refusal is decided from the app's own identifier, like the test-build gates, never from the environment, so `com.streakboom.app` is unchanged. C2 would add it with a unit test. The run checks that the build's commit contains that commit. Its cost: the checked build differs from the release on the provider path, which this check does not check.
- **Firewall**: an enabled outbound block rule for exactly this exe. Vinh adds it and removes it, as admin; the run only reads the rules. DNS lookups still leave the machine.

Either way the run watches the main process's TCP connections every 250 ms, and any connection to another machine fails the run. WebView2 runs in its own processes and is not counted. The script never reads the key store and never prints or stores a key.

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
- **The result**: `results.csv` has one row per case and check. `runner.txt` gives the exe's SHA-256, the guarantee, each case's variables, and the release of the lock.
- **Exit codes**: 0 means every check passed, 1 a check failed, 2 refused before anything was shown.

**The synthetic files.**
- `scripts/upgrade/make-old-data.mjs` makes them with each version's own `state.ts` and `memory.ts`, taken from the tag. The fixtures are in `app/src/lib/fixtures/upgrade/<version>/`, with `source.json` naming the tag's commit.
- Every value is set away from its default where possible: 59 chats today, the consent asked twice, mood, closeness, language, gentle, updates off, a pet name, six sessions.
- They are never a person's files.
- `app/src/lib/upgrade-data.test.ts` reads them with this build's own `parse` and `parseMemory`: nothing lost or changed, the write-back reads the same, and today's 60th chat is allowed but not the 61st. Neither file stores a shortcut.

## Dry suite (`scripts/windows/release-check-dry.ps1`)
It runs on `release-standin.ps1` in scratch folders with a scratch lock: no Streakboom program, no window touched, no network.
- The clean stand-in passes all 24 checks of the four cases.
- Each fault fails only its own check: the command file read, a log, a dump or a result file written, a shortcut held, a field dropped, or a value reset in the upgraded file.
- The connection probe counts only the given processes, and neither loopback nor listening sockets.
- Six refusals come before anything starts: no guarantee, a shortcut already held, a folder the check did not make, the wrong lease, the installed Peak's folder, and no build.
- 2026-12-25: 20 ok, 0 FAIL.

## Not shown, and why
- **That the group chat is on with no variable set.** It needs an invitation through the program's own window (the typed route of `runInvitation`), which is written once the release build exists. The script touches no window yet.
- **That FAKE and NOBRAIN do nothing to a message.** No message is sent. With the Gate a send would be refused, and without a canned reply that refusal is the evidence. With the Firewall the evidence would be a blocked connection attempt.
- **The cap's rule on a day Paws has joined (60, then 120).** It needs C2's rule; the test has a `todo` for it. In the live run the fixtures' day is past, so today's counters start again.
- **Shortcuts other than the experiment's two defaults.** Windows has no list of who holds what, so only Ctrl+Alt+P and Ctrl+Alt+Shift+P are probed.
- **Whether the release build writes `pet.json` within 90 s.** If it does not, "kept" means untouched, and the row says so.

## Time
About 7 minutes for the four launches, plus the preflight; the lease needs 15. The build takes about 10 to 15 minutes before the slot and should not overlap a measuring run.
