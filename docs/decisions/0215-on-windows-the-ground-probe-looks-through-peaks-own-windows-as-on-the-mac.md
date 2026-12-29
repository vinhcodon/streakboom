# ADR-0215: On Windows the ground probe looks through Peak's own windows, as on the Mac

- **Status:** accepted on 2026-12-12 as a decision; built on the branch `windows-look-through-own`, **not yet seen on Windows**. Written as ADR-0199 (commit f149b64); renumbered on 2026-12-28 because `main` had given 0199 to the speaker's name tag. The number 0215 is provisional until the coordinator confirms it (AGENTS.md, the team).
- **Date:** 2026-12-12
- **Decided by:** Vinh (author), by multiple choice in the macOS session's chat on 2026-12-12 ("A: nhìn xuyên Peak", against a page-only fix or recording it as debt).

## Context
The coordinator's Windows run of PR #37 (2026-12-10, revision b4004bf, Windows 10, 1920 by 1080 at 125 percent) logged `edge at 417 (the cell said 458)` for a window whose top was at 375. The numbers fit one cause: the ground probe on Windows (`hit_window`) answers `own` where Peak's window is, and does not see the window under it. When the ground map was taken, Peak covered the sample point of the cell that held the real edge (about y 401), so that cell was `own` and the edge went to the next cell down (458). The refinement then looked only half a cell around 458 (401 to 515), all below the real edge, and its first points were Peak's own window again, so it stopped at 417. The Mac's probe already leaves Peak's windows out of the list of windows (the macOS spike, PR #37), so the Mac does not have this fault. The cause was found by reading the code against the logged numbers, not by a run.

## Decision
1. **On Windows, `ground_of_point` and `window_id_at` look through Peak's own windows**: when the topmost window at a point belongs to Peak's process, the probe follows the stacking order down to the next window that holds the point (shown, enabled, not click-through, its rectangle around the point). The ground map, `ground_at`, the ground under the cat's feet and the region numbers therefore describe what lies under Peak, as on the Mac.
2. **A cloaked window is skipped the same way**: the old loop took the next window in the stacking order without asking whether it holds the point; now it does.
3. **`cover_at` keeps the old probe**: the question there is what is in front of Peak, and it already refuses Peak's own windows itself. It shares point 2: after a cloaked window it too asks for the next window that holds the point.
4. The page is not changed: with a true map the real edge lies between the centres of two cells, inside the half cell the refinement asks.

## Alternatives considered
- **Only widen the page's probe upward when it starts inside the window:** does not help when Peak itself covers the edge, which is the observed case.
- **Record it as debt and leave it:** Peak can sit up to a cell (about 115 px) below a window's real top when it was over that top as the map was taken.

## Consequences
- **Privacy contract:** unchanged. The probe reads the same things as before (whether a window is shown, enabled, click-through, its rectangle, its process number compared with Peak's own); nothing about a window's content or title.
- **Behaviour:** Peak's other windows (Settings, a bubble) no longer hide the ground from Peak; the ground under them is the window or desktop behind, as on the Mac. The kind `own` is no longer given by `ground_of_point` on Windows; `standing_on` still handles it.
- **Cost:** a skipped window costs a walk down the stacking order, at most 512 steps, a few cheap calls each; it happens only at points Peak covers.
- **Open:** V-244 (not seen on Windows: the edge with Peak over it, Settings over a window, a cloaked window, the cost of a map with many windows, the chat box over a window).

## Read again against `main` (2026-12-28, by reading the code, not by a run)
`main` has since brought Paws's window and the chat box (`duo.rs`, `boxlife.rs`). They belong to Peak's process, so the decision covers them and the code needed no change.
- **The chat box, not engaged:** it is click-through, so the system's answer already left it out, before and after this decision.
- **The chat box, engaged (it takes clicks and the keyboard):** the old probe answered `own` under it, and the map then drew a ledge that is not there, along the box's lower edge on the window behind (`groundmap.ts`: any other region above a window cell is an edge). Looked through, the map shows the window behind it.
- **The price:** a ledge the engaged box hides can be chosen, and Peak may hop to a place under the box. `peak_yield_to_box` moves Peak aside only when the box appears. The old map did not rule out places overlapping the box either. Unseen, in V-244.
- **The kind `foreground`:** while the box has the keyboard no other window is the one in front, so the window behind it answers `app`. The page treats both as a window.
- **A hidden box destroyed after 45 s (ADR-0203):** a hidden window is never the answer at a point.
- **`cover_at`:** the box over Peak is ours and is not a cover; the Start menu over both is still the topmost answer and still counts.
