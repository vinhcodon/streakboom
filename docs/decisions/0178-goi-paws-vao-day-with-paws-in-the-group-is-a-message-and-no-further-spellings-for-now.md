# ADR-0178: "gọi Paws vào đây" with Paws in the group is a message to Paws, and no further spellings for now

- **Status:** (amended by ADR-0179, 2026-12-01: the send-in commands for Paws) accepted on 2026-12-01 for the duo experiment. It authorises the change inside T2c; no merge, release, key use or art. Adds to ADR-0177.
- **Date:** 2026-12-01
- **Decided by:** Vinh (author): two multiple-choice questions, each answered with the recommended option. Recorded by Claude (the app session).

## Context
The first T2c build (`claude/t2c-phrases-hint@47574e3`, local) left five cases open. With Paws already in the group, "gọi Paws vào đây" is both a typed call, which ADR-0177 point 7 makes a message to Paws, and an older command that sends a pet in, which point 8 leaves unchanged; the build kept the older effect and sent Paws away. Four written forms are not read as a call: "Pawsをよんで" in kana, "Paws呼んで" without を, a call that ends with "?", and "＠Ｐｅａｋ" or "ピーク" for Peak. Found by the implementer by reading and by tests; not seen in use.

## Decisions
1. **With Paws in the group, "gọi Paws vào đây" is an ordinary message to Paws**, under the usual Quiet and cap rules; Paws stays. Commands that send a pet in, such as "Paws vào đi", are unchanged.
2. **The four forms stay not calls.** ADR-0177 reads Paws's Japanese input forms only; Peak's mentions are as before.

## Why
A person who calls Paws should not see Paws leave. Further spellings wait until a Japanese reader has looked at them.

## Rejected
- Keeping "gọi Paws vào đây" as a command that sends Paws away.
- Reading "Pawsをよんで" and "Paws呼んで" as calls now.

## Consequences
- The T2c build changes and is rebuilt before its live check.
- **Not verified:** the change is not built; the Japanese forms are not checked by a Japanese reader.
