# ADR-0184: The fade and the end of a visit: no cue while held, the tray hides the box, no note, the old paths and the pin unchanged

- **Status:** accepted on 2026-12-01 for the duo experiment. It authorises the T3a work; no merge, release, key use or art, and it does not start T3b. Adds to ADR-0165, ADR-0166 and ADR-0167 (rows 15 to 21, 24, 30b).
- **Date:** 2026-12-01
- **Decided by:** Vinh (author): "Giao T3a" on the app session's next-step question, then six multiple-choice questions, each answered with the recommended option. Recorded by Claude (the app session).

## Context
Reading `claude/t2c-phrases-hint@8b0c01c` before T3a, the implementer found that the box fades after 20 s without counting pending work, that the end does not recheck pending work or the visit's identity, and that a tray click on a click-through box engages it instead of hiding it. This was found by reading; not run.

The contract already settles that the box is held while work is pending (a call, a queued message, a line not yet read) and that the 20 s start again after the last item.

## Decisions
1. **No cue while the fade is held.** The box stays whole; the typing dots show a call in flight as today.
2. **A hold that does not end** relies on the 20 s timeout of a request, which settles the call and releases the hold. No cap is added. Retries were not read and are recorded as such.
3. **A tray click during a visit hides the box**, also when the box lets the mouse through: it fades out in 0.3 s and the visit ends. The tray in solo belongs to T3b.
4. **No line is written to the history when a visit ends.** The join note of the next invitation marks the new visit.
5. **The old paths stay behind the environment flags.** "The new build" of ADR-0165 point 3 is the build started with the chat member flag; the live check shows the old paths are not created there. The older flags remain the reference until the author's trial.
6. **The pin lasts across visits**, until `/unpin` or a restart, as today.

## Why
Nothing new to learn or tune, and no art or motion beyond when the existing fade happens.

## Rejected
- The typing dots for every held case, or a faint waiting mark.
- A two-minute cap on the hold; no bound stated at all.
- Keeping the tray click on a click-through box as engaging it, or hiding only a box that was used once.
- A "Paws left" line, or a divider.
- Making the chat member the default under the experiment flag; removing the older flags now.
- Ending the pin with the visit.

## Consequences
- The part of T3a that changes when the fade happens is not committed until the author has looked at a test build.
- The box can stay up to about 20 s longer after the last line than today.
- **Not verified:** nothing of T3a is built or run.
