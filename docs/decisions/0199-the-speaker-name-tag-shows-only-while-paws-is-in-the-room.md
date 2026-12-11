# ADR-0199: The speaker's name tag over a bubble shows only while Paws is in the room

- **Status:** accepted on 2026-12-12 for the duo experiment. It stays behind `STREAKBOOM_DUO`; no merge, release, key use or art is authorised. Narrows the display part of ADR-0141 decision 1.
- **Date:** 2026-12-12
- **Decided by:** Vinh (author), as a multiple choice (option a of three) while looking at the T3b1 test build. Recorded by Claude (the duo engineer, C2), the number assigned by the coordinator.

## Context
While looking at the T3b1 test build the author saw the name tag "Peak" above Peak's bubble in solo mode, which the regular version does not have. ADR-0141 gave every line a bubble beside its speaker, with a name tag, so that two animals can be told apart. Nothing decided that the tag also shows when Peak is alone. It showed because every line placed through the shared delivery path (`sayAs` / `placeLine`, used by Peak's solo lines since T2b) passed the speaker into the bubble's tag unconditionally (`bubbleWho = pet`), while the regular lines, which call `showBubble` directly, clear it. So the tag in solo was a side effect of a shared path, not an earlier decision; T3b1 did not change it.

## Decision
The name tag shows over a bubble only while Paws is in the room (out on the screen). Peak alone has no tag, as in the regular version. A line of Paws always keeps its tag. The rule is one pure function, `speakerTag(pet, pawsInRoom)` in `app/src/lib/delivery.ts`, which the page's placement uses.

## Why
The tag exists to tell two speakers apart; with one speaker it is noise and makes the duo build look different from the regular version in the case that most people see. Choosing by presence keeps the tag where ADR-0141's reasoning applies and nowhere else.

## Rejected
- The tag always (the build as it was): a difference from the regular version with no decision behind it.
- The tag only for Paws' lines: Peak's lines while Paws is in the room would then be ambiguous with Paws' lines read by colour alone.

## Consequences
- Solo bubbles look as in the regular version. With Paws in the room both speakers carry their tag.
- "In the room" is the page's reading of whether Paws is out (`pawsOutNow`, from the duo state). Paws as a chat member without a body on the screen is not "in the room" for this rule; if the author wants the tag then too, it is a one-word change in the call and a new record.
- The rule is tested in `delivery.test.ts` (solo Peak none; Peak with Paws present has one; Paws keeps hers; the page uses the helper).
- Not verified: the visible effect in the running build until the author has looked at a test build; whether Paws' presence read is current at the instant a line is placed (it is refreshed by the page's presence read, not at each line).
