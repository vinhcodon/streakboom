# ADR-0203: The closed chat box's window is destroyed after 45 s hidden (group chat only)

- **Status:** accepted on 2026-12-24 for 0.12.0, inside the duo experiment (`STREAKBOOM_DUO`, group chat). Built on `claude/t4-integration`; **not verified in a live run**.
- **Date:** 2026-12-24
- **Decided by:** Vinh (author), choosing between this and keeping the memory as a known limit.

## Context
The T5 measurement on build `76039f7` (private MB of the whole process tree, three launches) found that after a visit is over and the box is closed, the program keeps about 45 to 50 MB more than in solo (about 110 before, 160 to 165 after). ADR-0005's target is about 120 MB. Codex confirmed the retention from the raw data, not its cause. The reading of the code and of the per-process samples: closing the box only hides it, so its renderer process stays (about 40 MB of the 50; which process is the box is an inference until the proof run). Paws has no window of its own in the group chat.

## Decision
1. **The hidden box's window is destroyed after 45 s hidden with nothing showing it since** (the bubble's idle time), only in the group chat, and only when nothing speaks for keeping it: no box session, Paws not in, no entry in progress, no composition and no close waiting for one, an empty field, not pinned, and nothing pending on the pet page (an entry, a queued or dispatched message, a reply being asked for or presented, a returned text not acknowledged). Nothing is taken from an earlier look: under the lock, at the moment of the destroy, the program asks the pet page about this window (at most 1 s, never on the main thread). The page says yes only with nothing pending, no invitation from its first moment (before any entry exists), no return waiting, and an empty field reported by that window's own page; a missing, late or other answer (another question's or window's) keeps the box; a kept box is looked at again 5 s later, and a page that does not answer is asked again after 2 s, then 10 s, then every 45 s; a new hide starts the 45 s again. After a yes the program says "kept" or the window's end arrives; with neither within 8 s the page takes the box to be there and sends what waited. The program's own conditions are read after the answer (`boxlife.rs`, `may_destroy`). After a yes the page sends no return to that window; work that begins then waits for the lock and gets a new window.
2. **One lock** covers every showing and building of the box and the destroy. A showing asked while the window is being destroyed waits and then builds a new one. The main thread never waits for it. The pointer resting on the box and the box losing the keyboard go through the same fence: they act only on the window they were meant for, and are handed to a worker when the lock is held.
3. **The program's own destroy is not a loss.** It does not run the lost path of ADR-0186 decision 4 (no visit end, no draft handed to Peak's bubble); the page only forgets the old box page. A real loss still runs it. **Every box window has a number**, carried through ready, retirement and loss: the end of an older window, also one that arrives after the 5 s wait, clears neither the new page nor the new window's figures.
4. The next showing builds the window again. It costs about 150 ms more than a kept window (one sample in the T5 log), and the talk's rows appear as at the first opening of the box.

## Alternatives considered
- **Keep it** and record 160 to 165 MB as a known limit: no new risk, above ADR-0005.
- **Destroy at once on close:** the same guards, but every reopening pays the build, and a race with the 320 ms fade is likelier.
- **Keep the window and ask WebView2 for less** (memory target Low or suspend): the saving is not measured and may be small, and a suspended page delays events.

## Consequences
- A draft in the field keeps the box, and its memory, until the field is empty.
- A page-only state of the box is lost with the window: the scroll position. A pinned box is kept (a new page would clear the pin).
- If a destroy is not finished within 5 s, a showing asked then is dropped with a log line and never lands on the dying window; an invitation then fails by its own deadline and gives its words back. The log, the draft (never destroyed with one) and the returns are held outside the page.
- **The longest waits, accepted.** Normally a showing that lands on a destroy waits for the page's answer and the destroy (not measured live). With a stuck pet page or a destroy that does not end: about 6 s for the box lock (1 s for the answer, 5 s for the destroy), and about 11 s for the entry gate (an entry worker then waits 5 s more for the window). The person sees an invitation or a press that does nothing for that long, and then that showing is dropped with a log line; a failed invitation gives its words back. The main thread waits for neither, and the page answers through a command that takes neither.
- **After a reload of the pet page**, known and accepted: the box is not let go until a new box page is ready, so the memory saving is lost until then.
- To verify live: the five T3b1 runs on the new build, the `reopen` case, then the T5 memory segment. The case of a composition that keeps the box has only the unit test.
