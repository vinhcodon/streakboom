# ADR-0185: The chat box's empty field says only the plain line; the invitation hint leaves the input

- **Status:** accepted on 2026-12-02 for the duo experiment. It authorises the change on the T3a branch; no merge, release, key use or art. Amends ADR-0177 (points 1 and 3, the input hint) and ADR-0165 point 5 as far as the input goes.
- **Date:** 2026-12-02
- **Decided by:** Vinh (author), after looking at the test build of T3a: "text ở place holder chỉ cần Nói gì đó đi ... thôi, bỏ đoạn sau đi, kiểm tra ở mọi chỗ". Recorded by Claude (the app session).

## Context
ADR-0177 put the line "Nói gì đó đi… hoặc gõ @Paws để mời Paws" (EN "Say something… or @Paws to invite Paws", JA "なにか話しかけてね…@PawsでPawsも呼べるよ") in the chat box's empty field while Paws is not in the group. In the running box the line was too long for the field and wrapped onto a second line.

## Decisions
1. **The empty field of the chat box says only the plain line**, in every language, whether Paws is in the group or not: "Nói gì đó đi…", "Say something…", "なにか話しかけてね…". The invitation hint is removed from the field everywhere it appears, in the code, the strings and the tests.
2. **The help line in the Shortcuts card of Settings stays** as ADR-0177 point 3 gives it.
3. The other states of the field (no brain, both pets resting) keep their own texts.

## Why
The field is the place for the person's own words; a long line wraps in it and competes with what the person types.

## Rejected
- A shorter version of the hint; the hint as a separate line under the field.

## Consequences
- ADR-0165 point 5 asks for a hint "in Peak's chat input and in the help"; the input part is dropped by this decision, the help part stays.
- **Not verified:** not built or looked at yet.
