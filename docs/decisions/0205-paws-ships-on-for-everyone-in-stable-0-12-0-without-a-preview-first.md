# ADR-0205: Paws ships on for everyone in Stable 0.12.0, without a Preview first

- **Status:** accepted on 2026-12-25 for 0.12.0; built on `claude/t4-integration` (af09432), released in 0.12.0 on 2026-12-25 on the author's order. It amends ADR-0139 and ADR-0188 (the duo no longer stays behind its developer flag), ADR-0165 decision 1 (the cap), ADR-0159 (the shortcut) and, for this one release, ADR-0093 point 4 and spec 16 (a Stable is cut from the last Preview, and new behaviour goes to a Preview first). It authorises no merge, no tag and no release: each still waits for the author's order.
- **Date:** 2026-12-25
- **Decided by:** Vinh (author), as multiple choices. The coordinator recommended a Preview first, and keeping Show / Hide in the tray; the author chose otherwise on both.

## Context
The group visit (ADR-0164, ADR-0165, ADR-0167, ADR-0200) works only with two environment variables set, so a person who installs a release would never meet Paws. No released build has this code. The automated live runs and the resource measurement passed on one laptop with canned replies; the hand checks (V-252, V-253) are open.

## Decision
1. **0.12.0 has the group visit on for everyone.** There is no setting for it (ADR-0164). It goes straight to Stable; this is an exception for this release, and the rule of spec 16 stays for the next ones. Setting `STREAKBOOM_DUO=0` switches it off, for baselines and tests.
2. **The daily cap is 60 chats, and 120 on a day when Paws has joined the chat.** There is still one counter for Peak and Paws together. A person who never invites Paws keeps the most they could spend today.
3. **The global shortcut (Ctrl+Alt+P in the experiment) is off until the person sets one in Settings.** A shortcut the person already saved is kept.
4. **The tray menu has the item that invites Paws and no Show / Hide item.** With the chat box closed, a click on the tray icon shows and hides Peak, as before; with the box open the click hides the box first (ADR-0164 point 5).
5. **Test aids never reach a release.** The duo's log, its command file and the canned replies work only in the test build (`com.streakboom.duospike`).

## Alternatives considered
- **A Preview of the 0.11 line first (recommended):** faults meet a few testers before everyone, and 0.12.0 waits for that time.
- **The cap at 120 for everyone:** doubles the most a person can spend on their own key without ever meeting Paws. **At 60 for everyone:** about 30 messages to both pets a day.
- **The shortcut on by default:** takes a combination that another program may use.
- **Keeping Show / Hide in the tray menu (recommended):** nobody loses an item they know; the menu is longer.

## Consequences
- The first people to use Paws with real replies, on other machines, are the users of Stable. The release notes name what was not checked.
- The accepted build `77a17b8` is replaced. The full checks, the live chain and the hand checks run on the new build, and one build with an identifier that is not the test one must show that point 5 holds (V-255).
- The help texts that say "60 chats", the privacy page, the README, the changelog and the website need the new facts before the release. The tray change goes in the release notes.
- The removal of the old walk, portrait and scene paths (T6, ADR-0165) comes after 0.12.0; they are not reachable by a person. (Built on 2026-12-25 on `claude/t6-cleanup`, story DU-13; the branches that run before the page knows its mode are left for DU-14.)

## Sources
The author's answers of 2026-12-25; C2's list of what shipping without flags needs, read on `34a2f76`; spec 16; ADR-0204 for the memory budget.
