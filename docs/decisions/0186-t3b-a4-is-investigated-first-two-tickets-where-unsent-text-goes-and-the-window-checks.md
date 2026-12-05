# ADR-0186: T3b: A4 is investigated first, two tickets, where unsent text goes, and how the window rows are checked

- **Status:** (amended by ADR-0187, 2026-12-06: the own-input case of the A4 investigation) accepted on 2026-12-05 for the duo experiment. It authorises the A4 investigation and then the T3b work; no merge, release, key use or art, and it does not start T3c. Adds to ADR-0166, ADR-0167 (the T3b task row, rows 26, 28b, 30a, 31) and ADR-0168 (the A4 gate).
- **Date:** 2026-12-05
- **Decided by:** Vinh (author): "Giao T3b" on the app session's next-step question, then seven multiple-choice questions, each answered with the recommended option. Recorded by Claude (the app session).

## Context
Reading `claude/t3a-fade-end@41d5a9b` before T3b, the implementer found that with the experiment on the chat box is still the chat surface in solo (the double click, the shortcut and the tray reach it), so most of T3b moves solo chat back to Peak's bubble. A4 (a typed letter missing while a passive bubble showed, cause unknown) is open with T3b as its gate; as measured, the loss was also seen with no pet running, so the harness itself is suspect. Also found by reading, not run: a second start shows Peak with the library's `show()` while the tray hides it with the system call; and a shortcut or double click during the box's 0.3 s hide-out shows the box again after the visit has ended.

## Decisions
1. **A4 is investigated first, at most half a day.** The typing harness is first made trustworthy against an edit field of the test's own window with no pet running; then typing with a passive bubble appearing is compared with typing without one, in another program's field (the test's own) and in the program's own input. A key is sent only after the harness has read that the window in front belongs to the test or to the program under test; no click. If the harness never becomes stable, A4 stays open with that reason. A fix, if A4 is the program's, is its own question.
2. **T3b is two tickets.** T3b1, the entry points: rows 26, 27, 28b, the tray in solo, the second start, hidden and sleeping Peak, the bubble as the solo input, focus, and a live check of the passive bubble (E3, E4). T3b2, the windows: rows 29, 30a, 30c, 31.
3. **Unsent text when the box window is lost (row 30a)** becomes the draft of Peak's bubble input the next time that input opens. No focus is taken and nothing is sent.
4. **Row 30a is seen live with test aids** that destroy and reload the box (`boxdestroy`, `boxreload`), in the developer command file and the experiment only.
5. **Row 31** is a unit test of the placement on fake monitor lists and scales, then one step in which the author changes the display scale by hand while the box shows; the harness reads only the box's rectangle. No agent changes a system setting.
6. **The second start uses the same system pair as the tray**, behind the experiment. With the experiment off it stays as it is; bringing it to `main` stays with the disposition of #14.
7. **A press during the box's hide-out after a visit has ended goes to Peak's solo input** (row 26) and does not call off the hide.

## Why
T3b makes the bubble the usual typing surface again, so typing near a passive bubble becomes the common case and the typing checks must be readable. Two tickets can each be checked on their own.

## Rejected
- Building T3b without relying on A4, or investigating it after the build.
- One ticket, or three.
- Keeping the text in a box made again hidden, or giving it to whichever input opens next.
- Unit tests only for the lost window; only a unit test for the display change, or leaving row 31 open.
- Keeping the library's `show()` in the second start; letting a late press reopen the ended box.

## Consequences
- Peak's solo input gains a returned draft, with the experiment only.
- A4 stays a merge gate until it is shown cleared or fixed.
- **Not verified:** nothing of T3b is built or run; the two findings are from reading.
