# ADR-0214: On macOS Peak shows over full-screen programs, and steps out of sight while one keeps the display awake

- **Status:** accepted on 2026-12-12 as a decision; built on `macos-spike`. The number is provisional until the coordinator confirms it. Written on the branch as ADR-0200; renumbered on 2026-12-28, when `main` had given 0200 to another decision (the commits of 2026-12-12 keep the old number). **Replaces point 5 of ADR-0197** for full screen; the rest of point 5 (no Dock icon, every Space) stays.
- **Date:** 2026-12-12
- **Decided by:** Vinh (author), by multiple choice in the macOS session's chat on 2026-12-12. Asked whether to keep "Không hiện" (ADR-0197 point 5), he chose to show Peak "trừ khi trình chiếu, xem phim fullscreen và các loại app cần tránh khác", and then, of three rules, "Hiện, trừ khi màn hình được giữ sáng" (against also hiding under a window over the whole display, or always showing as on Windows).

## Context
Since ADR-0197 point 5 Peak was absent from the Space of a full-screen program on the Mac. In use the author saw that as Peak being hidden. On Windows Peak stays over a full-screen program, still and quiet. The author wants the same, except over films, presentations and the like. A program's name or title must not be read to tell them apart (the privacy contract, ADR-0031).

## Decision
1. **Peak and its bubble show in a full-screen program's Space** (`NSWindowCollectionBehaviorFullScreenAuxiliary`, added to the main window and to the bubble). There Peak is busy (the macOS busy rule, which since 2026-12-12 also sees full screen under a notch), so it stays still and quiet as on Windows.
2. **Peak steps out of sight while a full-screen program keeps the display awake.** "Keeps the display awake" is the system-wide count of `PreventUserIdleDisplaySleep` power assertions (`IOPMCopyAssertionsStatus`) above zero: films, presentations, calls and games usually hold one. **One number is read; no program is named.** "Full screen" is the busy rule's (`full_screen`), which since the same day also counts a presentation in a window of its own above the ordinary layer (Keynote's slideshow: layer 9, nearly the whole display under the notch).
3. **Out of sight is an opacity of 0** on the main window and the bubble, and the hit-test keeps Peak click-through meanwhile. Nothing else changes (its place, its state, the menu's Show / Hide). It comes back when either condition ends; the check runs with the busy reading, once a second.
4. **Windows is unchanged:** the three new platform functions do nothing there.
5. **The chat box follows Peak (added 2026-12-28, for 0.12.0).** It shows in a full-screen program's Space and goes out of sight with Peak. Decided by Vinh as a multiple choice: "Theo Peak", against a box that never hides and against leaving it out of full-screen Spaces (its lines were then lost there). One limit set while building it, for safety: a box that has the keyboard stays in sight, as the keys would otherwise go to a box nobody sees; opening the box always shows it.

## Alternatives considered
- **Keep point 5 of ADR-0197 (absent in every full-screen Space):** what the author found wrong in use.
- **Also hide when a window covers the whole display, notch included:** stricter, but a presentation that does not hold the display awake is rare, and an ordinary program on a display without a notch also covers it.
- **Always show, as on Windows:** a cat in films and presentations.
- **Read which program is in front (bundle id, name):** reads meaning; refused by the privacy contract.

## Consequences
- **Privacy contract:** a new sense, a count of power assertions with no program named; nothing is stored or sent. It reads activity ("something keeps the display awake"), not meaning.
- **Known limits:** a program that keeps the display awake for its own reasons (a keep-awake utility, `caffeinate -d`, a download tool) also hides Peak in full screen; a film player that does not hold the assertion shows Peak, still and quiet. A video playing in an ordinary window does not hide Peak (no full screen).
- **Open:** M-8 in `docs/plans/verification-debt.md` (a real film, a Keynote presentation, a video call, a game; the bubble while out of sight; Peak's place on returning; a second monitor).
