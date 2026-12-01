# ADR-0181: A run of leading mentions that names Paws is never a command

- **Status:** (added to by ADR-0182, 2026-12-01: @everyone and spellings) accepted on 2026-12-01 for the duo experiment. It authorises the change inside T2c; no merge, release, key use or art. Adds to ADR-0179 (decision 3).
- **Date:** 2026-12-01
- **Decided by:** Vinh (author): two multiple-choice questions, each answered with the recommended option. Recorded by Claude (the app session).

## Context
Codex returned T2c a second time (issue #25): a message starting with `＠Ｐａｗｓ` or `@パウズ` followed by a Peak command still ran the command. While testing every combination, the implementer found a further case: "@Peak @パウズ send Peak in" was held by the send queue as an invitation and also sent Peak in, while "@Peak @Paws send Peak in" was only a mention. Found by tests on `claude/t2c-phrases-hint@78f1561` and the local fix; not seen in use.

## Decisions
1. **A run of mentions at the start of a message that includes Paws, in any form ADR-0177 accepts and in any position of the run, is a mention and never a command.** The queue, the send filters and the page give it one meaning.
2. **A leading `@Peak` or `@everyone` without Paws, followed by a Peak command, stays a command** ("@Peak send Peak in"). Peak's commands are unchanged (ADR-0179 decision 4); this is recorded with the "đừng cất Peak" finding.

## Why
One spelling of a name must not change what a message does, and naming Paws first or second should not either.

## Rejected
- The first mention deciding: "@Peak @Paws send Peak in" would send Peak in and no longer invite Paws, changing what the plain spelling does today.
- Treating every leading `@Peak` or `@everyone` message as a mention only: a change to Peak's commands.

## Consequences
- **Not verified:** not built into a tested program or seen in use.
