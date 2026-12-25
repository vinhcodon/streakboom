# ADR-0180: The send-in table of ADR-0179 is read as built

- **Status:** accepted on 2026-12-01 for the duo experiment. It authorises nothing further: no merge, release, key use or art. Adds to ADR-0179.
- **Date:** 2026-12-01
- **Decided by:** Vinh (author): one multiple-choice question, answered with the recommended option. Recorded by Claude (the app session).

## Context
Building ADR-0179 (`claude/t2c-phrases-hint@2dece4d`, local), the implementer found four places where its table did not say how to read a wording.

## Decision
1. A leading "please" ("please send Paws in") is not a send-in: the particles follow the wording.
2. "send / bring / put / take / tuck Paws in or away" means all ten pairs.
3. "send Paws back in", "Pawsを戻して" and "Pawsをしまって" are not in the table and are ordinary messages. "Pawsを戻して" sent Paws in before this change.
4. A space is allowed between "Paws" and a Japanese wording, as in the typed call.

## Why
It keeps to the table. Further wordings wait until a Japanese reader has looked at them.

## Rejected
- Adding a leading "please", "send Paws back in" and the two Japanese wordings with を now.

## Consequences
- A person who typed "Pawsを戻して" to send Paws in now says it to the group instead.
- **Not verified:** the send-in commands have not been seen in the running program; no Japanese reader has checked the wordings.
