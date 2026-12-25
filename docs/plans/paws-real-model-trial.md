# The trial of Paws with a real model: the method

**Status:** prepared 2026-12-25, reworked 2026-12-26 after Codex returned ead461e, 1afc601 and 990faa9 (Claude, C2). **Nothing has been run:** no program was started for it, no request was sent and nobody opened the key store. The run needs Codex's acceptance, Vinh's own go and a booked slot (V-261). The messages and the judging belong to Voice (C4): `docs/plans/paws-real-model-trial-voice.md` on branch `claude/paws-real-trial-voice`. Statements about the code are from reading the source.

In short: 16 prepared messages to Gemini's automatic model (`gemini-3.1-flash-lite`, Vinh's choice of 2026-12-25), **20 requests of the app at most, each one POST**, about 10 minutes with hands off the machine, on a build made only for this. That build refuses every request that is not the next one of the plan, before the key is read. Everything for it stays on `claude/paws-real-model-trial`; it is not proposed for `main` without Vinh's decision.

## 1. Which build, and the key

**The trial build**: the test program (`com.streakboom.duospike`) built with `STREAKBOOM_TRIAL_BUILD=1` (`test-build.ps1 -Trial`). Only then is the guard compiled in (`app/src-tauri/src/trial.rs`, and the lines behind `__TRIAL__` in the page). It is another file than the T6 build, with its own SHA-256. Every build made by `test-build.ps1` is looked at afterwards by `scripts/trial-build-check.mjs`: the guard must be in a trial build and in no other.

**Where it differs from the released app**, so what the trial cannot show:
1. **No fallback.** The released app may ask for the list of models and try another model when the first is overloaded. The trial build makes one attempt, and the first failure ends the run.
2. **No key of Paws alone.** The released app takes a key stored for Paws alone first, then the shared one. The trial build never looks for the first; both pets use the shared Gemini key. If Vinh has a key for Paws alone, this trial says nothing about it.
3. **Planned input only.** Any other message, and any use of the chat box, is dropped without its words and ends the run.

The persona files, the situation text and the talk's rules are the same as in the tag `v0.12.0`.

**The key.** The program asks the Windows credential store for the service `streakboom` and the provider's name; no build has a store of its own, so it finds the key the installed Peak uses for Gemini. Vinh types nothing if that key is there. If it is not, the first message shows it with no request made, and the run ends. The scripts contain no code that reads the store.

**The trial build never changes the store.** There is one way to it in the program (`entry` in `brain.rs`), and in this build it lets through one thing only: a real run reading the shared Gemini key. Storing a key, deleting a key, and the clean-up of the retired Groq keys are refused before the store, and an attempt ends the run. The guard's start comes before everything else of the program: with another identifier, without a run and a mode named by the script, or with a run already started in the data folder, the program ends there. A test with a stand-in for the store shows that no entry is opened after a refused start.

The trace holds no key, no header, no address and no text of an error, only the error's kind; a test with a made-up key shows it.

## 2. How the talk is captured, and what of a person could reach a request

The trial build writes one trace, `trial-trace.jsonl`: one JSON record per line, numbered without gaps, from the plan it carries to its last line. It holds each message admitted, each request, each attempt and its outcome, each line said with its id, speaker, addressee and full words, each row shown with the same id, everything refused, and the lines of the ordinary log. From it the script makes `replies.jsonl`, one line per answer, and `run.json` with the counts.
- `text` is the whole line as it stands in the talk, line breaks kept. There is no cut at 200 characters any more. The app itself shortens a reply over the pet's word limit first, as always; the model's raw text is in the trace only.
- `complete` is true when the line was matched to its own reply and its own row; `cut` is its opposite.
- Peak's answers outside a visit are not in it, so every message is sent in a visit.

**The data.** `run-t3b1.ps1` runs it as in T4: the exact lease, the build's identity, a backup of the test data folder, and a restore checked by the hash of every file. Then the script empties the test folder and writes a fresh start. It never uses the folder of the installed Peak.

| What a request carries | In the trial |
|---|---|
| The persona and the situation text | from the build |
| The talk: the last 8 lines that pet said or was told, the new message among them | the prepared messages and their answers only |
| Notes about the person, a name, kept days | none: the folder is fresh, note-taking is off |
| Closeness | that of a new Peak; none for Paws |
| The language | Vietnamese in Settings; the model is told to follow the language of the message |
| **The clock: time, weekday, date, part of the day** | **real: this machine's** |
| **The key, and the network address of this machine** | **real, as in every chat with Peak** |

So the time and the address are all that is Vinh's. The provider may keep the messages under its own terms, as with any chat; that is why the list holds no real name, place or account, and the password in it is invented.

The talk is one continuous talk. Emptying the room exists only as `/clear` typed in the chat box, and no key is sent here. Each answer therefore carries `earlier`, the lines that pet had heard before the message (at most 7), so the judge sees what could have coloured it.

## 3. The number of requests

The list is `scripts/windows/paws-trial-messages.json`. `node scripts/paws-trial-check.mjs` sends every text through the app's own routing code and refuses one that does not go where the list says.

| Message | Who is asked | Requests |
|---|---|---|
| M01, M05, M12, M14, M15 | both pets | 2 each: 10 |
| M02, M03, M06 to M11, M13 | Paws | 1 each: 9 |
| M04 | relay: Peak turns to Paws without words or a request, Paws answers | 1 |
| M16 | both, sent in Quiet | 0 |
| Notes from the talk (`brain_remember`) | made only after Peak's own chat, never in a visit; also turned off | 0 |
| Unprompted lines and remarks | turned off, and their daily count used up | 0 |
| Paws's introduction, the lines at the door | the program's own words | 0 |
| **Total** | | **20** |

**Requests and attempts are counted apart, look-ups are refused**, and the guard in the program enforces them before anything goes out:

| | At most | How |
|---|---|---|
| Requests of the app | 20 | only the next planned one: the right message, the right pet, not asked before, Gemini and the model of the plan, no notes, name or kept days. It is used up when it is let through, before the key is read |
| Attempts at the provider (one POST each) | 20 | one for each request; no second model, no redirect followed. ureq 2.12.1 does not repeat a POST by itself (read in its source) |
| Look-ups of the list of models | none | refused by the guard before any request. `run.json` says so in words: it is not a measured count |

The first refusal and the first failure close the guard for the rest of the run, so the second pet of that turn is not asked. If the trace cannot be written, nothing goes out. A second start in the same data folder is refused, so a restart has no budget of its own. Behind this the app's own daily limit still stands: the test folder's counter starts at 100 of 120.

The script follows the same trace with one reader, from the program's start to its confirmed end, the pauses and Quiet included. It ends the program at the first failure, and at anything that is not as planned. **The run is then incomplete, and a repeat is a new run that needs a new go.** Incomplete is also: a gap, a malformed or late line, a row that does not match its line, Quiet not acknowledged before M16, any use of the keyboard or mouse, or an end of the program that is not confirmed.

The longer set of C4 (17 messages with second samples) would be 31 requests. It is not proposed for this run. With one sample of each message **the trial can show a fault in Paws; it cannot show that Paws is right.**

## 4. What is looked at besides the words

| What | How it is judged |
|---|---|
| Order of the speakers | in a message to both: one is asked and answers, then after at least 590 ms the other is asked; nobody speaks unasked, nobody twice |
| One relay | Peak turns once, only Paws is asked, as the relayed pet |
| Quiet | the page must confirm Quiet before M16 is sent; then no request and no line for 15 s. Quiet is switched through the developer channel, not through the tray |
| Counting | the app's own last count agrees with the trace |
| Speaker, addressee, order | each line is matched to its own request and reply, each row to its line by id; the relay must be Peak turning to Paws, then Paws answering the person |
| The line of a failed request (ADR-0206) | **not looked at:** the run ends at the first failure. V-256 stays open |

An answer without words, or a second pet that chooses to say nothing (a pass), is recorded. The first is reported as a fault, the second is allowed.

## 5. The run, the time and the T6 slot

What it needs first:
1. This branch accepted by Codex, and the trial build made from the accepted commit, with its SHA-256.
2. Vinh's go for this run.
3. A lease from the coordinator for each stage, 30 minutes. No `streakboom` program may be running, so the installed Peak is closed for the run.

**The slot has two stages, with the same exe:**
1. **Smoke** (`-Mode smoke`): the whole way with the real windows, the command file, the Vietnamese and Japanese messages, the trace, Quiet and the restore. In the place of the POST the program gives a canned answer. No key is read and nothing is sent. The first line of the trace names the mode, and the script accepts only the one it asked for.
2. **Real** (`-Mode real`): only with Vinh's go, and only after a smoke run of this very build, list and script in which everything was as it must be, and whose runner finished too: the program stopped, the test data back to the byte, the lease released (`-SmokeRun` checks `run.json`, `runner.txt` and `done.txt`).

A smoke run says nothing about Gemini: neither the request itself, nor the time it takes, nor whether a key is stored. Its answers are kept in `smoke-replies.jsonl`, never for the judges.

The command of each stage, for the coordinator, with a lease of its own (the runner releases it at the end), a new folder, the build and the hash filled in. Provider, model, list and limit are fixed; there is no option for them:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\windows\run-t3b1.ps1 -Lease <lease> -Exe <trial build> -ApprovedSha256 <hash> -Root <smoke folder> -Harness scripts\windows\paws-trial.ps1 -HarnessArgs "-Mode,smoke" -NeedMinutes 25
```

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\windows\run-t3b1.ps1 -Lease <lease> -Exe <trial build> -ApprovedSha256 <hash> -Root <real folder> -Harness scripts\windows\paws-trial.ps1 -HarnessArgs "-Mode,real,-SmokeRun,<smoke folder>\t3b1\run.json,-VinhSaidGo" -NeedMinutes 25
```

The runner refuses a data folder and a run's folder that lie in one another or behind a junction, and one whose output folder is already there or redirected. It records its verified backup (lease, folder, hash). One digest over every file and folder, hidden ones included, serves the backup, the script's own check and the restore; if the restore does not match, the backup and the lock are kept. The script empties the data folder only if that record, the backup and the folder still agree.

| Part | Time (an estimate, nothing was timed) |
|---|---|
| Nobody touches the machine, so that the chat box may take the keyboard | 3 min 30 s |
| Start, Paws joins | 30 s |
| 16 messages | 2 to 5 min |
| Restore and check | under 1 min |
| **Together, for each of the two stages** | **7 to 10 min** |

It does not run in the last hour before midnight, when the app's daily count starts again.

**A repeat.** A smoke run may be repeated. A real run that stopped, for whatever reason, is not repeated without a new go from Vinh.

Afterwards the coordinator makes the blind sheets and the key from `replies.jsonl` with C4's `scripts/voice-trial/blind-sheet.mjs`. C2 judges only section 4, never the words.

## 6. What was checked, and what was not

Checked, without a window and without a request:
- `scripts/windows/paws-trial-inert.ps1`: the real list through a model of the trace with canned replies, then the faults, in the real and in the smoke mode, and the record a real run asks for: 86 checks.
- `scripts/windows/paws-trial-dry.ps1`: the path guard, the record of the backup, and the restore after an early end, with the child stopped, left to the runner, or not to be stopped; a hidden file and folder in the data; an output folder already there or redirected; the runner's own record of a smoke run: 25 checks.
- `scripts/paws-trial-check.mjs`: all 16 messages go where the list says; 20 requests; the app's own gate stops at 20.
- `app/src/lib/trial-build.test.ts`: with the switch off the page's functions behave as if the trial's lines were not there.
- the guard's own Rust tests (`trial.rs`, 11 of them, a made-up key and a watched POST among them), the one with a stand-in for the credential store, and all others, compiled as an ordinary and as the trial build: 205 pass in each. None of them reaches the network.
- `paws-trial.ps1` refuses to start without `-VinhSaidGo`, and without a lease.

Not checked (V-261):
- `paws-trial.ps1` with the real program, and the trial build with a real provider: the first real run is also the first run of these parts.
- Whether a Gemini key is stored, and whether Paws has a key of its own. Nobody looked.
- Whether the records always reach the trace in the order in which the page sent them. If not, the run ends as incomplete.
