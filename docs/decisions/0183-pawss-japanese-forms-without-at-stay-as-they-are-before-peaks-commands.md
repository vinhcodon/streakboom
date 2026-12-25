# ADR-0183: Paws's name in full-width or katakana without @ is not changed before Peak's commands are read

- **Status:** accepted on 2026-12-01 for the duo experiment. It authorises nothing further: no merge, release, key use or art. Adds to ADR-0182.
- **Date:** 2026-12-01
- **Decided by:** Vinh (author): one multiple-choice question, answered with the recommended option. Recorded by Claude (the app session).

## Context
After ADR-0182, a message gives the same result in every spelling of Paws's name after `@`. Without `@`, Peak's command reader still sees only plain letters: "send Peak in パウズ", "send Peak in Ｐａｗｓ" or "Peak và パウズ vào đi" run Peak's command, while their plain spellings name both pets and are said. None of these is an invitation, so the send queue and the page agree. Found by the implementer by running the phrase functions on `claude/t2c-phrases-hint@058e96b`; not seen in use.

## Decision
**It stays.** Without `@`, the full-width and katakana forms are read as Paws only in the typed call and the send-in command (ADR-0177, ADR-0179). The difference is recorded with the finding about Peak's commands, to be taken up with it.

## Why
ADR-0177 accepts those forms in the typed call and after `@` only. The case is unlikely and does not affect what the queue does.

## Rejected
- Reading those forms as Paws everywhere before Peak's commands are read.

## Consequences
- **Not verified:** not seen in the running program.
