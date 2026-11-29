# ADR-0176: Only an invitation, and what waits behind it, waits for Peak's solo line to be read

- **Status:** accepted on 2026-11-29 for the duo experiment. It authorises the change inside T2b; no merge, release, key use or art. Adds to ADR-0167 (row 3) and corrects a statement of context in ADR-0175.
- **Date:** 2026-11-29
- **Decided by:** Vinh (author): one multiple-choice question, answered with the recommended option. Recorded by Claude (the app session).

## Context
The first T2b build (`claude/t2b-held-solo-handoff@cc6202d`, local) made every waiting message wait until Peak's solo line had been presented and its read beat had passed (`min(9000, 1500 + 55 x characters)` ms). ADR-0167 gives the read beat to the hold of the automatic fade and to Peak's solo reply **at a handoff**, and its row 1 keeps an ordinary solo message as in the build with the experiment off. The wider wait was found by the app session reading the change, before any live run; it was not seen in use.

**Correction of ADR-0175's context.** That record says Peak's solo reply is shown above Peak in a passive bubble while the person can be typing in the box. In the current build, with the box showing, no bubble appears and the reply is the box's row; the bubble appears when the box is hidden (read in `sayAs`, also before T2b). The overlap with A4 is therefore narrower than stated, by reading. A bubble that is still showing when the box is opened was not examined. The decisions of ADR-0175 are unchanged.

## Decision
1. **Only an invitation, and the messages queued behind it, wait for the end of delivery** of Peak's earlier solo lines (answer, error, cap line or offline line). This also holds for an invitation sent after the call has settled and while the line is still being read.
2. **A plain message with no invitation ahead of it** does not wait for the read beat: it goes as it did before T2b.

## Why
Row 3 needs the earlier answer to be read before the group opens. Holding plain messages too would add up to 9 seconds between a person's own messages, which the contract does not ask for.

## Rejected
- **Every message waits:** the same pacing as the group's lines, so no new line arrives while one is being read; a person sending messages in a row would see the delay, and the contract would need amending.

## Consequences
- The T2b build changes and is rebuilt before its live check; the checks made on `cc6202d` do not cover the changed behaviour.
- A new solo reply can replace an earlier one that is still being read, as before T2b.
