# ADR-0179: A command that sends Paws in is the whole message, and a leading @paws is never a command

- **Status:** (added to by ADR-0181, 2026-12-01: several leading mentions) (added to by ADR-0180, 2026-12-01: how the table is read) accepted on 2026-12-01 for the duo experiment. It authorises the change inside T2c; no merge, release, key use or art. Amends ADR-0177 (point 8) and ADR-0178 on the send-in commands for Paws as a chat member.
- **Date:** 2026-12-01
- **Decided by:** Vinh (author): three multiple-choice questions, each answered with the recommended option. Recorded by Claude (the app session).

## Context
Codex returned T2c (`claude/t2c-phrases-hint@f659444`, issue #25): negatives, mentions and questions such as "đừng gọi Paws vào đây" did not invite but were still read as the older command that sends Paws in. The implementer then ran 50 wordings: with Paws as a chat member, any message of up to 40 characters that names Paws and not Peak and holds a send-in word sends Paws in, also "đừng cho Paws vào", "should Paws go in?", "sao Paws vào rồi" and every message that starts with `@paws` and holds such a word. This was found by running the phrase functions, not seen in use. ADR-0177 and ADR-0178 had kept the send-in commands unchanged.

## Decisions
For Paws as a chat member, with the experiment:
1. **A send-in command is the whole message:** Paws's name without `@` and one send-in wording, with small particles at most.

   | | Wordings | Particles |
   |---|---|---|
   | VI | "Paws vào", "cất Paws", "Paws nghỉ", "Paws về", "Paws về nhà", "Paws đi ngủ" | đi, nhé, nha, nhe, nào (also without diacritics) |
   | EN | "Paws go in", "Paws go back in", "send / bring / put / take / tuck Paws in or away", "tuck Paws", "Paws go away" | please, now |
   | JA | "Paws戻って", "Pawsしまって", "Paws引っ込んで", "Paws入って", "Pawsお休み" | ね, よ |

   The written forms are those of the typed call (capitals, no diacritics, full-width, パウズ). "đây" is not a particle of a send-in, since "vào đây" means come here; "Paws vào đây" is an ordinary message.
2. **A negative, a question or a longer sentence is an ordinary message.** This is a result of point 1; no list of negating words is kept.
3. **A message that starts with `@paws` is a mention, never a command.** With Paws not in the group it is an invitation and the words go into the group; with Paws in it is an ordinary message to Paws. The send queue and the page give it the same meaning.
4. **Peak's commands are not changed in T2c.** The same fall-through exists for Peak ("đừng cất Peak" sends Peak in) and is recorded as a finding to take up on its own.

## Why
A person who talks about sending Paws away, or says not to, should not see Paws leave and the message disappear. One shape for the call and the send-in is easy to say and to test.

## Rejected
- Keeping the broad rule and only blocking it when the text holds a call wording or starts with `@paws`: "đừng cho Paws vào" would still send Paws away.
- `@paws` with an exact send-in wording as the send-in.
- Applying the rule to Peak now.

## Consequences
- Some longer wordings that send Paws in today stop doing so and are said to the group. "Paws đi ngủ đi" and "Paws về nhà đi", which never worked, work.
- The older Paws modes (not a chat member) are unchanged.
- **Not verified:** nothing of this is built or run; the Japanese wordings are not checked by a Japanese reader.
