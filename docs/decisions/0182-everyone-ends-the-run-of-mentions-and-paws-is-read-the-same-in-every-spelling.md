# ADR-0182: @everyone, @all and @both are not part of the run of mentions, and Paws is read the same in every spelling

- **Status:** (added to by ADR-0183, 2026-12-01: forms without @) accepted on 2026-12-01 for the duo experiment. It authorises the change inside T2c; no merge, release, key use or art. Adds to ADR-0181.
- **Date:** 2026-12-01
- **Decided by:** Vinh (author): one multiple-choice question, answered with the recommended option. Recorded by Claude (the app session).

## Context
While building ADR-0181 the implementer found that "@everyone @パウズ send Peak in" and "send Peak in @パウズ" (also with `＠Ｐａｗｓ`) send Peak in, while the same messages with `@Paws` are only said. The queue and the page agreed; the spellings did not. The older reader of Peak's commands sees the word "Peak" but not the Japanese input forms of Paws's name. Found by running the phrase functions; not seen in use.

## Decisions
1. **`@everyone`, `@all` and `@both` are not part of the run of leading mentions.** They end it, as today, so "@everyone @Paws hi" goes to the pets that are out and invites nobody (ADR-0157 unchanged).
2. **With Paws as a chat member, Paws's name after `@`, in every form ADR-0177 accepts, is read as `@Paws` before the reader of Peak's commands runs.** A message then gives the same result in each spelling.
3. Messages without Paws that command Peak are unchanged (ADR-0181 point 2).

## Why
One spelling of a name must not change what a message does, without changing how `@everyone` calls the pets.

## Rejected
- Counting `@everyone`, `@all` and `@both` into the run: "@everyone @Paws hi" would invite Paws, a change to how a mention calls a pet.

## Consequences
- **Not verified:** not built into a tested program or seen in use.
