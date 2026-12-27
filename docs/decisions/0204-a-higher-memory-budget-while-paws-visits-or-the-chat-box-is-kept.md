# ADR-0204: A higher memory budget while Paws visits or the chat box is kept

- **Status:** accepted on 2026-12-25 for 0.12.0; amends ADR-0005 for the duo only. It is a budget, not a feature: nothing in the program enforces it.
- **Date:** 2026-12-25
- **Decided by:** Vinh (author), as a multiple choice, on #10.

## Context
ADR-0005 targets about 120 MB for all processes. It was set for Peak alone. T5 measured the duo on build `77a17b8` in two live segments (277 intervals, all valid; #9, both accepted by Codex). All figures are private memory of the whole process tree, 1 MB = 1,048,576 bytes, one laptop on mains power, canned replies.

| State | Measured, interval means |
|---|---|
| Duo off, idle | 104 to 141 MB: up to 141 in the first minute, then 104 to 113 but for one interval at 135 |
| Peak alone, duo on, before a visit | 105 to 141 MB |
| Paws visiting, idle | 145 to 179 MB |
| Paws visiting, talking | 152 to 209 MB, medians about 168 to 176; highest single sample 216 |
| Box open or closed but kept, Paws gone | 152 to 200 MB; about 170 after many visits |
| At the end, at least 60 s after the last close, box destroyed (ADR-0203) | 115 to 126 MB |

The highest readings of the second segment came with a third renderer of about 28 MB, very probably Peak's speech bubble window, open for its accept line and destroyed 45 s after it is hidden.

## Decision
1. **Peak alone keeps ADR-0005's target:** about 120 MB once settled. The first minute after a start may be above it.
2. **While Paws visits, or while the chat box is open or kept:** about 180 MB in ordinary use, with short peaks up to about 215 MB.
3. **After the box is destroyed the program returns to the solo range.** Memory that stays at the visit's level is a defect, not part of this budget.
4. CPU is not part of this decision. The open CPU item of A1 stays open.

## Alternatives considered
- **Reduce the memory first:** 0.12.0 waits for the work and a new measurement, and the possible saving is not known.
- **Keep 120 MB for every state:** the duo does not fit, so it stays out of Stable.

## Consequences and when to revisit
- What was seen of a kept box: about 170 MB with the box closed but not yet destroyed, late in a run of twenty visits (15 s windows, segment 2); 152 to 200 MB with the box open and Paws gone (15 to 60 s windows, both segments). Nobody measured a box left open for longer, so that case is not verified.
- Not known: a ceiling for long sessions (in one of two launches memory still rose by about 0.5 MB per visit between visits 11 and 20), hours of use, other machines, battery, real replies.
- One launch of three was still at about 155 MB just after the destroy; it was back in the solo range by the end, and the cause is not known.
- The README, `docs/features.md` and the website say "about 100 to 120 MB". That stays true for Peak alone; the release that brings Paws must add the figure with Paws.
- Revisit if a measurement goes above point 2, if memory does not come back after the destroy, or when a second machine is measured.

## Sources
#10 (the choice), #9 (comments 8044919318, 8045036302, 8047900276, 8047970626; Codex 8044958452, 8047929236), `docs/plans/cpu-method.md` on `claude/t5-scenario-t4`, ADR-0005, ADR-0203.
