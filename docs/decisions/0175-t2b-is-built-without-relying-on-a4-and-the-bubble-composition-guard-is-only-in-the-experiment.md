# ADR-0175: T2b is built without relying on A4, and its composition guard in the bubble input is only in the experiment

- **Status:** (context corrected by ADR-0176, 2026-11-29) accepted on 2026-11-29 for the duo experiment. It authorises the T2b work; no merge, release, key use or art, and it does not start T2c. Amends the T2b row of ADR-0167 and what T2b may rely on under the A4 gate of ADR-0168.
- **Date:** 2026-11-29
- **Decided by:** Vinh (author): "Giao T2b" on the app session's next-step question, then two multiple-choice questions, each answered with the recommended option. Recorded by Claude (the app session).

## Context
Codex accepted the B1 fix and its re-verification (issue #13) and left A4 open: a typed letter went missing while a passive bubble showed, the cause is unknown, and keyboard retention while a bubble appears during typing in the program's own input was not verified. The later live runs tested another window after it had the keyboard again, not typing.

Before writing code, the T2b implementer found by reading the contract and the source:
- Row 3 of the contract is an invitation while Peak's solo reply is pending **or showing**. With the experiment on, that reply is shown above Peak in a passive bubble while the person can be typing the next messages in the box. That is the unverified case of A4. The ordering, the read beat, the draft rules and the settlement parts do not depend on it; the live handoff check of row 3 does.
- T2b asks for a composition guard in the bubble input. The bubble inputs send on Enter with no guard, also on `main`. The current experiment build does not reach them (a double click opens the box and the name question is not asked). Under the target contract of ADR-0164, solo chat is in the bubble again once the entry points change (T3b).

## Decisions
1. **T2b is built without relying on A4.** The unit parts are done in full. The live handoff check types the invitation only after Peak's earlier reply has finished its delivery, and is recorded as **not** covering row 3 while that reply is showing. That case stays open on A4 with the T3b gate.
2. **The composition guard in the bubble input is added only for the experiment** and checked by unit tests. It is recorded as not reachable in the current experiment build, so not checked live. With the experiment off nothing changes.

## Why
A failure in a live check that typed during the bubble could not be told apart from A4. The guard is part of the surface the contract returns to, and adding it for the experiment only keeps solo Peak as it is today.

## Rejected
- **Investigate A4 first,** then T2b in full: a bounded live check of about half a day on the author's machine before any T2b work.
- **T2b in full with A4 open:** the live handoff types while the bubble shows, and a failure could not be read.
- **The guard also with the experiment off:** it would fix the same behaviour on `main`, as a new difference under ADR-0168 with a gate before merge.
- **Drop the guard from T2b:** it would still be needed when solo chat returns to the bubble.

## Consequences
- **Not covered by T2b:** row 3 while Peak's reply is showing (A4), the guard in a running program, and composition with a real input method (T3c, row 32).
- **Known and unchanged:** with the experiment off, and on `main`, the bubble inputs send on Enter during composition as far as the source shows; not observed in use.
- A4 is neither investigated nor cleared by this record.
