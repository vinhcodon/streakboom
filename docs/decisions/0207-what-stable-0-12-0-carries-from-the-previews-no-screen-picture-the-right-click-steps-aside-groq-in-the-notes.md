# ADR-0207: What Stable 0.12.0 carries from the Previews: no screen picture, the right click steps aside, Groq's end is in the notes

- **Status:** accepted on 2026-12-25 for 0.12.0; point 1 built on `claude/rel012-version` covered by tests, and looked at by the author in the release-identifier build (V-258); released in 0.12.0 on 2026-12-25 on the author's order. It amends ADR-0128 (points 1 to 3: the person's switch worked in any build) and settles for this release what ADR-0123 and ADR-0136 left open. It authorises no merge, no tag and no release.
- **Date:** 2026-12-25
- **Decided by:** Vinh (author), as three multiple choices, each the option recommended by the coordinator.

## Context
Stable goes from 0.10.0 straight to 0.12.0, so what only Previews had so far reaches everyone. A reading of the code (C3, at e7c41c1) found that the checkbox for the screen picture would be shown in Stable, although ADR-0123 keeps its use as a Preview experiment and ADR-0128 sends it to Stable only on the author's order. Its text also says Peak's own windows are left out of the picture, while the chat box is not (`screen_grid` leaves out `main`, `bubble` and `overlay`). It also found that Stable loses the push, and that a stored Groq key is removed with no word in the app.

## Decision
1. **The screen picture is not in Stable 0.12.0.** A Stable build shows no checkbox and takes no picture, also when `pet.json` holds `screenPicture: true` from a Preview. The field keeps its value and meaning, so the same person going back to a Preview finds it as they left it.
2. **The mouse stays as built:** a right click asks Peak to step aside, a double right click sends it to its usual place, and Stable has no push, since the flick is in Previews only (ADR-0136 point 5). The release notes say that the push is gone.
3. **Groq's end is told in the release notes:** it is no longer offered, its stored key is removed, and another brain must be chosen. Nothing is said in the app.

## Rejected
- The checkbox in Stable with the chat box left out of the picture: one more sense for everyone, with more to change and check.
- The buttons of 0.10.0 in Stable, or the flick in Stable (it reads the pointer every 8 ms near Peak).
- A line in the app for people who used Groq.

## Consequences
The app changes after af09432, so the live results at af09432 are evidence for that build and not for the release build. The rewritten texts must not mention the screen picture as something Stable has. Before the picture is used further in a Preview, the chat box must be left out of it or its text corrected (V-257). A person who does not read the notes and used only Groq finds Peak without a brain and is not told why.

## Charter check
Article 1 (trust first: a text that is not true does not ship), article 4 (no new sense without the author's order), manners 1.
