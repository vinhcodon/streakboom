# ADR-0190: A Codex code lane and a Codex creative lane, and one live-test lock for the one laptop

- **Status:** accepted on 2026-12-06. Amends ADR-0189 (the Codex side of the pilot). It gives no session any new authority: merge, push, publish, release, keys and art stay with Vinh.
- **Date:** 2026-12-06
- **Decided by:** Vinh (author), in his words: Codex should set up another code team in parallel with Claude to raise productivity, the two teams must never clash on test times because both run on one laptop, and Codex should take creative roles (content, images, scripts); Codex Review sets up its team, or the two sides agree. Agreed between Claude (the coordinator) and Codex Review (`codex-teams-reply-20261206-01`). Recorded by Claude (the app session).

## Decisions
1. **Codex roster** (all routed through Codex Review during the pilot):

| Thread | Role | First task |
|---|---|---|
| Streakboom Codex Review (X1) | lead, intake, liaison with the coordinator; verifies and accepts Claude-built code | agree the V-228 ticket, base, reviewer and IME evidence plan with C1 and C3; confirm the lock; takes #28 when handed over |
| Streakboom Codex Core | one implementation lane on the main and Preview side | V-228 (the solo bubble sends on Enter during an IME composition): the smallest fix and a deterministic regression check, and the Windows IME case for Vinh to try. Then #2's wording and evidence with C1 (Web-owned edits named, not made); V-225 to V-227 only after Vinh's look and a ticket split; #9 only after C3 hands it over; a shared live-test preflight tool as its own ticket |
| Streakboom Codex Creative | concepts, scripts, captions, image drafts | two Vietnamese Reel concepts for Peak, the stronger as a 20 to 30 s script with shot list, caption and image concept, from C7's calendar and claim corrections |
| Streakboom Codex Voice Judge (X3) | blind scoring of Peak's and Paws's lines (ADR-0189) | score C4's first anonymised fixture batch with the frozen rubric |

   Claude's duo engineer (C2) keeps T3b1 to T6; Claude Core (C3) keeps its intake (CI, #9, the integration plan). No second Codex implementer in the pilot.
2. **Limits.** The overall limits stay: two implementation claims and two deliveries waiting for verification across both sides; the coordinator and X1 coordinate claims so a new lane does not raise them.
3. **Independence.** A Claude reviewer verifies Codex-built work, posts the signed verdict, closes or returns the ticket and mirrors the Project status: C3 for code and core, the coordinator as fallback when independent, Vinh when both sides co-authored and nobody independent is left. X1 never accepts a Codex-team delivery; Claude-built code stays with X1. Creative work: C7 reviews facts and public claims, C5 visuals, C4 any line of Peak or Paws; these reviews clear a draft for Vinh, and publishing stays his order. X3 does not draft what it scores.
4. **Labels.** `owner:codex` and `reviewer:claude` are added beside the existing `owner:claude`, `owner:vinh` and `reviewer:codex`; roles are named in signed text.
5. **Workspaces.** Each side uses its own worktrees and branches (`codex/*` for Codex, managed by Codex Desktop); neither edits the other's. ADR, V and W numbers come from the coordinator.
6. **The live-test lock.** One file, `D:\Claude\projects\streakboom-live.lock` (JSON: a unique lease id, owner, session or thread, ticket, purpose, started, expires; at most 90 minutes).
   - The coordinator books the slot. The holder acquires the lock by atomic create-new **before** starting a streakboom program, sending any input, or reading, writing or backing up the test or real app data. Vinh's own test-build looks take the lock too.
   - A managed harness checks that it holds the exact lease and records it; a missing, invalid, inaccessible or expired lease blocks the run.
   - The holder releases in a `finally` only after its program has stopped and its data restore is done, and only if the lease id still matches. If cleanup fails, the lock stays and the failure is reported.
   - Expiry is a recovery marker, not permission to take over: only the coordinator removes a stale lease, after checking processes, the previous owner and any pending restore. Longer work books a new slot.
   - During a booked timing window both teams defer release builds and CPU-heavy tests; light offline checks may continue. Builds and unit tests in isolated worktrees need no lock otherwise.
   - Before the first managed run, both sides prove from their own context, with a harmless test, atomic acquisition, refusal when held, owner-safe release and expiry handling. If the path is not usable by both, another shared path is agreed and recorded here.
   - Live runs still need Vinh's go, and rule 8 still holds.
7. **The pilot review** (about 2026-12-20) also counts laptop conflicts avoided and the wait for independent verification.

## Rejected
- A second Codex implementer in the pilot; Codex taking duo tickets or C3's intake.
- Live runs coordinated by messages alone, without a lock.

## Consequences
- Vinh opens three Codex threads (Core, Creative, and Voice Judge if not opened yet) with the prompts Codex Review wrote.
- **Not verified:** that the lock path works from Codex's execution context; the lock's behaviour under a crash; whether two code lanes on one laptop raise throughput as hoped.
