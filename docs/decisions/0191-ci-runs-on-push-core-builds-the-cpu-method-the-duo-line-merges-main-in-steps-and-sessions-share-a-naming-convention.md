# ADR-0191: CI runs on push, Core builds the CPU method, the duo line takes main in steps, and sessions share a naming convention

- **Status:** accepted on 2026-12-06. It authorises the work below as local drafts; pushing a workflow change or any branch still needs Vinh's order. No merge, release, key use or art.
- **Date:** 2026-12-06
- **Decided by:** Vinh (author): four multiple-choice questions, each answered with the recommended option. Recorded by Claude (CEO, C1). The proposal is C3's intake (`C3-intake-proposal.md`, read at origin/main@cf39df8, claude/t3a-fade-end@41d5a9b and claude/t3b1-entry-points@2fe5465).

## Decisions
1. **CI.** The Windows job runs on a push to `main` and to `claude/t3*` branches, and on pull requests and by hand. The website steps move to their own job. A commit that touches only `docs/**` runs the audit only. macOS stays manual until its Tauri feature is fixed. The check becomes required before a merge into `main` only after about a week of green runs, by a later order. Every delivery on an issue links the CI run of the exact commit.
2. **The CPU method (#9)** is built by Claude Core (C3): a churn-safe CPU measure, a tested summariser, latency at both ends, a call counter, scenarios for the visit model, an A/B baseline against solo, and a report template. Only a live dry run needs Vinh's go and the live-test lock. It is not handed to Codex Core.
3. **Integration of the duo line.** `main` is merged into the duo line at each task boundary; one pull request follows after T6, gated by ADR-0168 and the findings of C3 (below). No merge into `main` before that.
4. **Session names.** Display names follow `Streakboom · Role (code)` with a middle dot: CEO (C1), Duo (C2), Core (C3), Voice (C4), Art & UX (C5), Web (C6), Social (C7). Codex uses the same convention, e.g. `Streakboom · Lead (X1)`. Names only.

## Consequences
- C3 drafts the CI change and the live-lock preflight (a lease check module, a mandatory lease id on every live harness, module tests in CI, a static guard) as local work; the push of `ci.yml` needs Vinh's order.
- Findings from C3's source reading, **not decided here**: the duo build lets the shared `ai.chat` count run to twice the cap, which a Stable build reading the same file would refuse (a field's meaning); `STREAKBOOM_DUO` and the developer command file work in any build; E1, E2 and E6 are not behind the flag. A separate counter and a compile-time gate are proposed and go to Vinh as their own question.
- **Not verified:** a cold CI run on a duo branch; the macOS fix; that a Job Object keeps WebView2 inside the measure; the 4a refusal (inferred, not run).
