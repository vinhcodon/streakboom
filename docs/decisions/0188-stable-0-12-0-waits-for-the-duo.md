# ADR-0188: Stable 0.12.0 waits for the duo

- **Status:** accepted on 2026-12-06. It sets what 0.12.0 waits for and authorises nothing: no merge, Preview, release, key use or art. The duo stays behind its developer flag until the author decides otherwise (ADR-0139, ADR-0165).
- **Date:** 2026-12-06
- **Decided by:** Vinh (author): "đợi duo", answering the app session's question which way 0.12.0 goes, after an assessment with two options. Recorded by Claude (the app session).

## Context
The author asked when a 0.12.0 can be published. Stable 0.10.0 is the latest, and `main` holds app changes that no Preview has carried. The app session offered 0.12.0 without the duo (recommended) or 0.12.0 with it, and gave rough estimates of the middle of December 2026 and, with low confidence, the middle of January 2027.

## Decision
Stable 0.12.0 is not cut before the duo (the group visit with Paws) is ready to be part of it.

## Rejected
- 0.12.0 from the 0.11 line and `main` alone, with the duo following in a later line.

## Consequences
- The duo tasks of ADR-0165 and ADR-0167 now lie on the way to 0.12.0. No date is set.
- **Not decided:** whether `main` goes out as a further Preview of the 0.11 line meanwhile; the mouse push that a Stable build would lose (the flick is for Preview builds only); the uncommitted scratch speed ceiling (ADR-0138); what happens to 0.12.0 if the trial (T4) says to change or stop.
- **Not verified:** the estimates were judgement, not measured from a plan.
