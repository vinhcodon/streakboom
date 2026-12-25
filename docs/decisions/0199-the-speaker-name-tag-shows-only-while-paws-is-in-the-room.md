# ADR-0199: Peak alone is the regular version: the name tag, the talk log and the send queue only while Paws is in the room

- **Status:** accepted on 2026-12-12 for the duo experiment. It stays behind `STREAKBOOM_DUO`; no merge, release, key use or art is authorised. Narrows the display part of ADR-0141 decision 1. **Amended the same day (2026-12-12, after the author's look at the test build):** the rule covers the talk log and the send queue too, not only the tag; the file name keeps the number's first form.
- **Date:** 2026-12-12
- **Decided by:** Vinh (author), as a multiple choice (option a of three) while looking at the T3b1 test build. Recorded by Claude (the duo engineer, C2), the number assigned by the coordinator.

## Context
While looking at the T3b1 test build the author saw the name tag "Peak" above Peak's bubble in solo mode, which the regular version does not have. ADR-0141 gave every line a bubble beside its speaker, with a name tag, so that two animals can be told apart. Nothing decided that the tag also shows when Peak is alone. It showed because every line placed through the shared delivery path (`sayAs` / `placeLine`, used by Peak's solo lines since T2b) passed the speaker into the bubble's tag unconditionally (`bubbleWho = pet`), while the regular lines, which call `showBubble` directly, clear it. So the tag in solo was a side effect of a shared path, not an earlier decision; T3b1 did not change it.

## Amendment (2026-12-12, the author's look at the test build)
The author asked that solo be exactly the regular version: one question and one answer in Peak's bubble, no talk log, no name tags, no queue of waiting messages. The same side effect was behind all three: the duo's shared paths (the talk log in the bubble's chat view, the send queue) also ran for Peak alone.

## Decision
While Paws is in the room (out on the screen) the duo's surfaces apply; Peak alone is the regular version.
1. **The name tag** over a bubble shows only while Paws is in the room; a line of Paws always keeps its tag (`speakerTag(pet, pawsInRoom)`).
2. **The talk log** in Peak's bubble shows only while Paws is in the room (`bubbleLog(pawsOut, log)`); alone the bubble shows the one question and the one answer. The log is still kept in the talk for when Paws comes.
3. **The send queue** is not used for a message typed in Peak's bubble while Paws is not in the room, no entry is in progress and nothing waits (`soloIsStable`): it goes straight to the regular send, as without the flag. The regular version's own behaviour for a second message while Peak is thinking is kept as it is: the bubble does not take it (its field is disabled until the reply), and after the reply a new message replaces the question and answer. Paws's presence is read again just before the decision; if Paws turned out to be in the room, the message takes the queue as before.

## Why
The tag exists to tell two speakers apart; with one speaker it is noise and makes the duo build look different from the regular version in the case that most people see. Choosing by presence keeps the tag where ADR-0141's reasoning applies and nowhere else.

## Rejected
- The tag always (the build as it was): a difference from the regular version with no decision behind it.
- The tag only for Paws' lines: Peak's lines while Paws is in the room would then be ambiguous with Paws' lines read by colour alone.

## Consequences
- Solo bubbles look as in the regular version: no tag, no log, no queue. With Paws in the room both speakers carry their tag and the log shows.
- "In the room" is the page's reading of whether Paws is out (`pawsOutNow`, from the duo state). Paws as a chat member without a body on the screen is not "in the room" for this rule; if the author wants the tag then too, it is a one-word change in the call and a new record.
- The rule is tested in `delivery.test.ts` (the tag, `soloIsStable`, `bubbleLog`, and that the page uses them). In the developer channel's canned-reply mode the solo bubble now shows its own question and answer (it showed them in the log before). The T3b1 harness cases send no message from the bubble (they type a word and press Esc; the invitation is typed through the developer channel with no bubble chat open), so they are not expected to change; this was not rerun.
- Not covered here: Paws joining while a solo reply is in flight (the bubble takes no second message while Peak thinks, so an invitation cannot be typed then; the tray invitation of the next step will have to settle it, ADR-0200).
- Not verified: the visible effect in the running build until the author has looked at a test build; whether Paws' presence read is current at the instant a line is placed (it is refreshed by the page's presence read, not at each line).
