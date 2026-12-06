# ADR-0189: The team: roles on the Claude side and the Codex side, and a two-week Codex pilot

- **Status:** (amended by ADR-0190, 2026-12-06: a Codex code lane, a Codex creative lane and the live-test lock) accepted on 2026-12-06. It sets who does what; it gives no session any new authority. Merge, push, publish, release, keys and art stay with Vinh, as in AGENTS.md.
- **Date:** 2026-12-06
- **Decided by:** Vinh (author): "Duyệt cả gói", after the app session proposed a structure built from the status of five sessions and from Codex's reply (`codex-team-structure-reply-20261206-01`, which agreed with amendments). Recorded by Claude (the app session).

## Context
Vinh put every Claude session under the coordinating session and asked for roles that raise four things: the quality of Peak's and Paws's talk, held to their settled characters and the charter; software quality and architecture; art and UI/UX; communications (SEO/GEO and social channels). Codex had one thread, Codex Review. The sessions reported the same slowdowns: one shared checkout behind `origin/main`, ADR/V/W numbers colliding between sessions, and approvals relayed after the work was done.

## Decisions
1. **Principles.** Whoever makes a piece of work never accepts it: Claude builds and drafts, Codex verifies and judges independently, Vinh decides product, merge, publish and release. GitHub issues are the record; the bridge carries messages and grants nothing. One implementation ticket per implementing session, at most two waiting for verification. The coordinator batches decisions for Vinh once a day.
2. **Claude side.**

| Role | Session | Owns |
|---|---|---|
| C1 Coordinator | Streakboom App | plan, daily digest and decision batch, ADRs, the GitHub Project mirror, cross-ticket consistency of ADR/spec/backlog/verification debt, **assigning ADR, V and W numbers** |
| C2 Duo engineer | Streakboom App (fork duo) | T3b to T6 of ADR-0165/0167 |
| C3 Core, architecture and test infrastructure | Streakboom Core (new) | shared regression infrastructure and evidence quality (acceptance examples pinned before code, real handlers with held awaits, failed/void/replacement runs kept apart), Windows CI, the CPU method (#9), the duo-to-main integration plan; plans and dates go to Vinh |
| C4 Voice and character | Streakboom Voice (the former fork solo) | persona and voice drafts, the voice fixture set, the rubric and blind sheets, Vietnamese, English and Japanese |
| C5 Art and UI/UX | Streakboom Art & UX (the former Sticker) | stickers, app art and UI, design intent and visual evidence, the visual and keyboard review checklist; rule 8 holds |
| C6 Web, SEO/GEO, measurement | Streakboom Web | `site/`, `scripts/site/`, the site build and Pages, the Metrics dashboard |
| C7 Social | Streakboom Social (the former Facebook) | channel drafts, the content calendar, release posts; posting only on Vinh's order |

3. **Codex side, a two-week pilot.** X1 Codex Review: intake, verdicts and GitHub acceptance of delivery tickets, the Project mirror for them; inside X1, an architecture and privacy review lane (before high-impact work such as the duo integration and T5, from a written design question) and an on-demand UX and public-content review. X3 Codex Voice Judge (a new thread): blind scoring of Peak's and Paws's lines with the charter rules as pass or fail, then character fidelity, response to context and quality of language; drafted lines kept apart from real model behaviour; where a fluent human is needed is recorded. X3 puts its signed assessment on the owning issue and reports to X1; the new thread talks to the coordinator through X1 during the pilot. If X1 authored a deliverable, its acceptance goes to another reviewer or Vinh.
4. **Pairs.** C2 and C3 with X1 (C3's design questions with X1's architecture lane); C4 with X3; C5, C6 and C7 with X1's UX and content review, or with Vinh.
5. **Working habits.** Each session works in its own git worktree, not the shared checkout. An implementing session pushes its own task branch when it hands over, only when Vinh has allowed it for that ticket. Numbers for ADRs and V/W rows are asked from the coordinator before use.
6. **Review after two weeks** (about 2026-12-20), at the weekly sync, on time waiting for verification, issues returned for weak evidence, and the review load of each lane; a lane is split out only if it delays the others.

## Rejected
- Three new Codex threads at once (architecture, voice, UX and content).
- Leaving the core and architecture lane to the duo engineer after T3.

## Consequences
- The existing owner, reviewer and status labels stay the routing mechanism; roles are named in issues and signed comments, and `role:*` labels are added only if a view needs them.
- **Not verified:** whether a new Codex thread can append to the coordinator's inbox (verified for X1 only); the cost and value of the new lanes, until the review.
