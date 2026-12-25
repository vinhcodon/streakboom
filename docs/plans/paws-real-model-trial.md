# The trial of Paws with a real model: the method

**Status:** prepared 2026-12-25 (Claude, C2) at the coordinator's request, after Vinh asked for the trial. **Nothing has been run:** no program was started, no request was sent and nobody opened the key store. The run needs Vinh's own go and a booked slot. The messages and the judging belong to Voice (C4): `docs/plans/paws-real-model-trial-voice.md` on branch `claude/paws-real-trial-voice` (section 2.4 is the list, section 4 the judging). All statements about the code are from reading the source at f08f93e.

In short: 16 prepared messages, **20 requests of the app at most**, about 10 minutes with hands off the machine, on the test program. Vinh does not type a key if one is already stored for the chosen provider.

## 1. Which build, and the key

**The test program** (`com.streakboom.duospike`), built from the accepted T6 commit; not the released one. The released program writes no log of the talk, so its answers would have to be copied by hand from the chat box, and it would run on Vinh's own data. The persona files, the situation text and the talk's rules are the same in f08f93e as in the tag `v0.12.0`.

**The key.** The program asks the Windows credential store for the service `streakboom` and the name of the provider (`KEY_SERVICE` and `load_key` in `brain.rs`). Neither depends on which build is running, so **the test program finds the same key as the installed Peak**. Paws uses its own key if one is stored, else the shared one.
- Vinh types nothing if the installed Peak already talks through the provider chosen for the trial.
- What the test program does **not** share is the choice of provider and model: that is in the data folder (`state.json`). In a fresh folder it is Gemini with the automatic model. So Vinh says which provider, and a model if not the automatic one, and the script writes the two names into the test folder.
- If no key is stored for that provider, the first message shows it, with no request made, and the run ends. Vinh would then add the key in the installed Peak's own Settings, not in the test program and not through a script.
- The scripts contain no code that reads the store. The program itself reads it, as it always does.

## 2. How the talk is captured, and what of a person could reach a request

The test program logs each line said in a visit: who was asked, who spoke, to whom, and the words (`duo-log.txt`; the released build writes none). From that log the script makes `replies.jsonl`, one line per answer, word for word, and `run.json` with the provider, the model, the build and the counts.
- Peak's real answers **outside** a visit are not logged with their words, so every message is sent in a visit.
- The program takes the leading tags off before the log and cuts a line at 40 words. The log cuts a line at 200 characters; such an answer is marked `cut`. It is already longer than the 140 characters the rubric allows.
- Peak's log line has no model name; Paws's has.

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

**The hard ceiling is the app's own daily limit.** The limit is 120 on a day when Paws has joined, and the test folder's counter starts at 100. The app therefore lets exactly 20 through and refuses the next one before it is sent. The check script shows this with the app's own gate. The limit itself is not changed. The installed Peak has its own count and does not see these 20, though the provider counts them on the same key.

The script also ends the program, through the process it started, as soon as it sees one of these:
- more requests than that message plans, or any request that is not a chat request;
- a failed request;
- an answer from another model than the one the run started with;
- the end of the visit, or a turn that is not over within 135 s.

**One request of the app can be more than one call to the provider.** When the model is unknown, overloaded or too slow, the app asks for the list of models and tries one other model (`run_generate` in `lib.rs`). So 20 requests are at most **40 calls that generate text**, plus at most 20 that only list models. Normally they are 20 and 0. A changed model shows at Paws's next answer, and the run then ends.

The longer set of C4 (17 messages with second samples) would be 31 requests, and up to 62 calls in the worst case. It is not proposed for this run. With one sample of each message **the trial can show a fault in Paws; it cannot show that Paws is right.**

## 4. What is looked at besides the words

| What | How it is judged |
|---|---|
| Order of the speakers | in a message to both: one is asked and answers, then after at least 590 ms the other is asked; nobody speaks unasked, nobody twice |
| One relay | Peak turns once, only Paws is asked, as the relayed pet |
| Quiet | M16 is sent with Quiet on: no request and no line for 15 s. Quiet is switched through the developer channel, as the page hears it, not through the tray |
| Counting | each request is counted once by the app, and its last count agrees with the log |
| The line of a failed request (ADR-0206) | **not provoked.** If a request fails by itself, there must be exactly one line when nobody answered and none when the other pet did; then the run ends. If none fails, V-256 stays open |

An answer without words, or a second pet that chooses to say nothing (a pass), is recorded. The first is reported as a fault, the second is allowed.

## 5. The run, the time and the T6 slot

What it needs first:
1. The T6 commit accepted, and the test program built from it, with its SHA-256. The trial uses the same file as T6, so there is no extra build.
2. Vinh's go for this run, naming the provider (and a model, if not the automatic one).
3. A lease of its own from the coordinator, 30 minutes. No `streakboom` program may be running, so the installed Peak is closed for the run.

The command, for the coordinator, with the lease, the build and the hash filled in:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\windows\run-t3b1.ps1 -Lease <lease> -Exe <test program> -ApprovedSha256 <hash> -Root <new folder> -Harness scripts\windows\paws-trial.ps1 -HarnessArgs "-Provider,gemini,-Ceiling,20,-VinhSaidGo" -NeedMinutes 25
```

| Part | Time (an estimate, nothing was timed) |
|---|---|
| Nobody touches the machine, so that the chat box may take the keyboard | 3 min 30 s |
| Start, Paws joins | 30 s |
| 16 messages | 2 to 5 min |
| Restore and check | under 1 min |
| **Together** | **7 to 10 min** |

**It fits in the T6 slot** if it comes last: after the dry cases and after the T6 runs, because it is the only part that spends requests, and a fault of the test scripts would show earlier and for free. It does not run in the last hour before midnight, when the app's daily count starts again.

Afterwards the coordinator makes the blind sheets and the key from `replies.jsonl` with C4's `scripts/voice-trial/blind-sheet.mjs`. C2 judges only section 4, never the words.

## 6. What was checked, and what was not

Checked, without a window and without a request:
- `scripts/windows/paws-trial-inert.ps1`: the real list through a model of the program's log with canned replies, and 15 kinds of fault (the ceiling among them), each stopped or reported as it must be: 26 checks pass.
- `scripts/paws-trial-check.mjs`: all 16 messages go where the list says; 20 requests; the app's own gate stops at 20.
- `paws-trial.ps1` refuses to start without `-VinhSaidGo`, and without a lease.

Not checked:
- `paws-trial.ps1` with the real program: the start with a fresh folder, the messages in Vietnamese and Japanese through the command file, the entry of Paws. The first real run is also the first run of this part.
- Whether a key is stored for any provider, and which one the installed Peak uses. Nobody looked.
- The real log of a real answer; the judgements rest on the source.
- Whether the lines of the log always come in the order in which the page sent them.
