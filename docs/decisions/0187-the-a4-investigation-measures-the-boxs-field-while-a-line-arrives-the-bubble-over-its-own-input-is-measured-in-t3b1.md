# ADR-0187: The A4 investigation measures the box's field while a line arrives; a bubble over Peak's own input is measured in T3b1

- **Status:** accepted on 2026-12-06 for the duo experiment. It authorises nothing further: no merge, release, key use or art. Amends ADR-0186 decision 1.
- **Date:** 2026-12-06
- **Decided by:** Vinh (author): one multiple-choice question, answered with the recommended option. Recorded by Claude (the app session).

## Context
ADR-0186 asks to compare typing with and without a passive bubble appearing, in another program's field and in the program's own input. While building the harness the implementer found, by reading `41d5a9b`, that while the box shows, a line of Peak goes into the box as a row and not into a passive bubble. Peak's own bubble input is not the solo input until T3b1.

## Decision
The investigation now measures the program's own input as **typing into the box's field while a line arrives**. **A passive bubble appearing over Peak's own bubble input** is measured as a live check of T3b1, once that input exists. The other-program case is unchanged.

## Why
The investigation was ordered before T3b, and the missing case cannot be produced without T3b's own change.

## Rejected
- Waiting with the whole investigation until T3b1 has built the bubble input.

## Consequences
- A4 cannot be cleared for Peak's own bubble input by the investigation alone; it stays open for that case until T3b1.
- **Not verified:** nothing is run yet at the time of this record.
