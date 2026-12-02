# ADR-0177: The hint that Paws can be invited, and what counts as the typed call

- **Status:** (amended by ADR-0185, 2026-12-02: the input hint is removed) (amended by ADR-0179, 2026-12-01: the send-in commands for Paws) (added to by ADR-0178, 2026-12-01: two open cases) accepted on 2026-12-01 for the duo experiment. It authorises the T2c work; no merge, release, key use or art, and it does not start T3a. Adds to ADR-0165 (point 5) and to ADR-0167 (decision 3).
- **Date:** 2026-12-01
- **Decided by:** Vinh (author): "Giao T2c" on the app session's next-step question, then eight multiple-choice questions, each answered with the recommended option. Recorded by Claude (the app session).

## Context
ADR-0165 point 5 asks for one hint in Peak's chat input and in the help, and lets only `@paws` at the start of a message or a short typed command invite. Reading and running the code before T2c (`claude/t2b-held-solo-handoff@f54a856`), the implementer found that any message of up to 40 characters with "paws" and a call-out word invites, including "đừng gọi Paws", "don't call Paws" and "Pawsを呼ばないで". The chat input reached in the current build is the chat box; under the contract of ADR-0164 it is the bubble, which returns with T3b. The program has no help page for features.

## Decisions
1. **The hint in the input** is the empty field's placeholder in the chat box, while Paws is not in the group. It moves to the bubble's chat input with T3b.
2. **The hint in the help** is one line in the Shortcuts card of Settings.
3. **Words** (with the experiment only):

| | Input | Help |
|---|---|---|
| EN | Say something… or @Paws to invite Paws | To bring Paws into the chat, start a message with @Paws or type “call Paws”. |
| VI | Nói gì đó đi… hoặc gõ @Paws để mời Paws | Để rủ Paws vào trò chuyện, bắt đầu tin nhắn bằng @Paws hoặc gõ “gọi Paws”. |
| JA | なにか話しかけてね…@PawsでPawsも呼べるよ | Pawsをチャットに呼ぶには、メッセージを@Pawsで始めるか「Pawsを呼んで」と入力してね。 |

4. **A typed call is the whole message:** "gọi Paws", "call Paws" or "Pawsを呼んで", with small particles at most (such as "ra", "đi", "nhé", "please"). A message with other words is an ordinary message. To say something with the invitation, `@paws` is used.
5. **Vietnamese without diacritics** ("goi Paws") invites.
6. **Japanese input forms:** full-width characters are read as their plain forms, and パウズ is read as Paws, both in a typed call and after `@`.
7. **A typed call while Paws is already in the group** is an ordinary message to Paws, under the usual Quiet and cap rules, as ADR-0167 decision 3 settles for a bare `@paws`. Membership and the join note do not repeat.
8. **"gọi Paws vào đây"**, while Paws is not in the group, is an invitation. Commands that send Paws in, such as "Paws vào đi", are unchanged.

Not asked, because ADR-0165 and the T2c row of ADR-0167 settle it: `@paws` counts only at the start of a message ("@ paws" and a later mention do not); a negative or a sentence that only mentions Paws does not invite and goes as an ordinary message.

## Why
A call that must be the whole message cannot be triggered by talking about Paws. The looser spellings are then safe to accept. The hint in the box is the one a person can meet in the current build, and the Shortcuts card is read on purpose.

## Rejected
- Hint only in the bubble until T3b, or in both inputs now.
- Help in the box's empty state, or as a fifth step of the introduction (ADR-0164 left how a new person learns of Paws to a later time).
- Longer input wording that also names the typed call, or a separate tip line under the field.
- A call at the start of a message with the rest sent into the group, or today's wider rule with negatives removed.
- Refusing the spellings of points 5 and 6; keeping a call while Paws is in the group silent; keeping "gọi Paws vào đây" as it is.

## Consequences
- The wider set of commands that call Paws out today ("mời Paws", "bring Paws", "Paws ơi ra đây" and others) no longer invites unless it is one of the three phrases with small particles. The implementer lists the exact particles and any case left open in the handover.
- With the experiment off nothing changes.
- **Not verified:** nothing is built or run. The Japanese strings and spellings are not checked by a Japanese reader.
