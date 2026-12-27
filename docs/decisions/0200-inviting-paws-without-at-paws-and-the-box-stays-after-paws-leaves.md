# ADR-0200: Inviting Paws without `@paws`, and the box stays after Paws leaves

- **Status:** (added to on 2026-12-23 by Vinh: the copy's four choices, see "Update 2026-12-23") accepted on 2026-12-12 **as the direction** for the duo experiment. **Nothing is built from it.** It stays behind `STREAKBOOM_DUO`; no merge, release, key use or art is authorised. The sequence and timings below are proposals that need the author's look at a test build. Amends ADR-0164 points 3, 4, 5, 6 and 9, ADR-0165 point 2 and point 5, and ADR-0167 (the contract text: the automatic fade and the end of a visit; decision 3 is kept).
- **Date:** 2026-12-12
- **Decided by:** Vinh (author), as multiple choices on 2026-12-12 while looking at the T3b1 test build: the invite package (below) and, for the way from the duo back to solo, **option C**. Recorded by Claude (the duo engineer, C2); the number was assigned by the coordinator.

## Context
In the T3b1 test build the author looked at Peak's bubble in solo and at how Paws is invited. Peak's bubble should be the regular version (ADR-0199), and typing `@paws` into it to invite Paws reads as a chat-application feature, not as Peak's own bubble. ADR-0164 point 3 made `@paws` and a typed call ("gọi Paws") the invitation; ADR-0164 point 4 ends the visit when the person hides the box or it fades away, and the tray, the bubble and the shortcut are routed on the idea that **a visit is the box being visible** (ADR-0164 points 4 to 9, ADR-0166, ADR-0167, T3b1's 47 live checks of 2026-12-12). Today Paws' presence and the box are two states in the data (`pets.paws.out`, the membership) but one thing in the code: closing or fading the box tucks Paws in (`hide_box_soft` calls `portrait_dismiss`, `duo.rs`), and the 20 s fade of the box ends the visit.

## Decisions
1. **One invite path.** Paws is invited in exactly one way internally (the entry of ADR-0165, with its generation and states); every way of inviting below calls it. `@paws` is **no longer an invitation** in Peak's bubble (nor a way to call Paws out from solo).
2. **The invite package, three ways to the one path:**
   a. **The tray menu (right click)** has one item, "Mời Paws vào" when Paws is not in and "Tiễn Paws về" when Paws is in (the same words in English and Japanese from C4's copy; the first words are the author's). It works without AI.
   b. **A typed phrase without `@`** as the whole message ("gọi Paws", "call Paws", "Pawsを呼んで" and the send-in phrases of ADR-0177 and ADR-0179), read by the typed-command table of `lib/duo-command.ts`; it works without AI. This part exists today; what changes is that `@paws` is removed from `isInvitation` and from the bubble.
   c. **One introduction line, once** (the first time Paws joins), said by Peak, words by C4; remembered in a field that is only added to the saved data (a default when it is missing; the channel-data test of ADR-0090).
   Inside the box `@` stays as the way to **address** a pet (ADR-0157, ADR-0182): two grammars, on purpose, one for inviting (none with `@`) and one for addressing in the group.
3. **Option C: Paws leaves, the box stays.** When Paws leaves (the tray item, the typed send-in, or the box's own command), the box does **not** close. It stays until the person closes it (Esc, its button, the tray as today), and only then does the chat go back to Peak's bubble, as the regular version. While the box stays after Paws left it is Peak's chat surface.
4. **The 20 s automatic fade does not run once a visit has started.** A visit ends only by an explicit close (or a restart). Losing focus alone still does not end it (as ADR-0164 point 4). `/pin` stays (it keeps the box as before).
5. **A pending reply when Paws leaves still finishes in the box.** ADR-0164 point 9 dropped a reply still pending when the visit ended; now the visit does not end when Paws leaves, so a reply of Peak's that is pending is presented in the box as usual. A reply **of Paws** that is pending when Paws leaves is dropped (Paws is gone; nothing of it appears later). When the box is closed by the person, the rule of ADR-0164 point 9 applies as before (a reply pending then is dropped).
6. **The sequence and its timings are proposals**, designed by C5 (UX, one page) and written in words by C4; they are tried on a test build by the author before they are fixed: how Paws appears and leaves, what the box shows meanwhile, how long Peak waits before its introduction line. Nothing in this record fixes a duration.
7. **The copy** comes from C4 (Vietnamese now, English and Japanese later); the tray strings go through `ui.ts` in the three languages and `set_tray_labels`.

## Proposals for the author's look (not decided; C5's UX note and C4's copy of 2026-12-12)
**Principle (C5):** the eyes stay on Peak; the box arrives after the bubble says why; nothing moves while the person types.

**Solo to duo, about 1.5 s:** 0.0 to 0.4 Peak's bubble shows one plain line; 0.4 to 0.9 the last question and answer fade out of the bubble and the same two lines fade in as history in the box; 0.9 to 1.3 the box fades in (opacity only) and the bubble fades out; 1.3 a quiet system row "Paws vào"; Paws' first line not before 2 s. Reduced motion: an instant swap. Text already typed in the bubble is kept and its cursor lands in the box's input; no focus is taken if the person is not typing.
**Hidden, asleep, away:** the invitation is accepted, Peak is not shown or woken, the box opens alone with the row and no bubble line (ADR-0164 point 11). **Quiet:** the box opens silently and the row appears. **Mid-reply:** the answer finishes in the bubble first; if it takes more than about 8 s, the partial answer moves into the box and continues there.
**Option C, details:** a row "Paws ra"; the box stays as a plain chat with Peak; no 20 s fade once Paws is in or after he left; the box closes only by the person (its close, the tray, the shortcut) or at quit; the next chat is the bubble.
**Twelve surprise cases, as one-liners:** a double click or Ctrl+Alt+P never starts an invitation (it acts by state); a tray click hides the box first, then Peak; the tray item is the only tray route that changes presence, and it works while Peak is hidden, asleep or in Quiet; pin changes nothing under option C; second monitor: the box opens where Peak is, where the cursor is if Peak is hidden, and inside the work area; an invitation while Paws is in: one line "already here"; an invitation twice: the second is ignored; quit or restart: nothing is kept; typing during the swap: the text is kept; a full-screen app: no animation; the existing do-not-disturb rules apply.
**For the author's eyes (rule 8):** the 1.5 s swap, line-then-box against box-then-line, the fade lengths, the weight of the row, two monitors, reduced motion, the box with one speaker.

**Copy (C4, Vietnamese; proposals, the final lines come from C4; English and Japanese later):** accepted phrases "gọi Paws", "rủ Paws vào", "mời Paws", "cho Paws vào", with or without accents, any case, an optional "Peak ơi," in front and a trailing "đi", "nhé", "nha", "với", "giúp mình" or "giúp tôi"; not accepted: questions, negations, sentences that merely mention Paws, longer text, and "Paws ơi" while Paws is in. Peak's accepting lines: "Được. Mình nhích sang một tí.", "Ừ. Chỗ này rộng, chia được.", "Gọi rồi. Nó sắp lạch bạch tới." System rows "Paws vào" and "Paws về"; the failure text "Lúc này không mời Paws vào được."; the tray items "Mời Paws vào" and "Tiễn Paws về"; the introduction, once: a Peak line "Mình có một con chó, tên Paws. Nó chỉ ghé khi được mời." and a system hint "Gõ “gọi Paws” hoặc chọn “Mời Paws vào” trong menu khay.". C4 checked these against the charter and the character canon.

**Open point for the author (a persona wording, not part of this decision):** `paws-voice.md` says Paws "lives in the corner of the user's screen", while ADR-0164 and the website have Paws only visiting; the copy above follows the visit model.

## Update 2026-12-23 (Vinh)

Vinh approved C4's copy and all four of its choices ("Duyệt cả bốn", 2026-12-23, relayed by the coordinator). The copy is `docs/plans/invite-paws-copy.md`.

- **The leaving row is "Paws về"** (EN "Paws went home", JA 「Pawsが帰ったよ」), never "Paws ra": in Vietnamese "ra" also means coming out, as in "gọi Paws ra". This replaces "Paws ra" in the option C details above. The arriving row is "Paws vào".
- **A. The persona:** the first sentence of `persona/paws-voice.md` now says Paws "drops by the user's screen when invited, to visit a cat named Peak", not that it "lives in the corner of the user's screen". This settles the open point above: the persona follows the visit model. No model line written with the new sentence has been read.
- **B. The send-in wordings:** a wording that reads as coming in no longer sends Paws home, in all three languages ("Paws vào", "send Paws in", "Paws go in", "Paws入って", "Paws戻って" and the others in the copy's section 1a). It amends ADR-0179 point 1; the note is in ADR-0179 on `main`.
- **C. "Paws ơi" is not an invitation:** a greeting is too easy to type by chance. The accepted phrases are those of the copy's section 3.
- **D. Paws's Japanese goodbye** uses 「またね」 (ordinary, no plea to come back).

Not verified: nothing is built; no native speaker has read the Japanese or the English.

## Amends
- **ADR-0164 point 3** (how to invite): `@paws` removed; the typed call stays; the tray item is added. **Point 4** (a visit ends when the person hides the box, it fades away, or at a restart): it ends only by an explicit close or a restart; no fade. **Point 5** (the tray in solo and with the box): a tray click still hides or shows Peak in solo; with the box open it hides the box (an explicit close) as today; the new menu item is a different thing from the click. **Point 6** (while a visit is open Peak's bubble stays quiet and its words go to the box): kept while Paws is in; after Paws left and the box stays, Peak's words go to the box (it is its surface) and the bubble stays quiet until the box is closed. **Point 9**: see decision 5.
- **ADR-0165 point 2** (the automatic fade, held while work is pending): there is no automatic fade once a visit has started; the hold of pending work (lib/fade.ts, ADR-0167's P) stays for the end of an explicit close. **Point 5** (discovery: one hint, `@paws` or the typed command invites): `@paws` is no longer an invitation; the hint is rewritten (copy: C4).
- **ADR-0167:** the contract's automatic fade (states Xr) is retired for a started visit; "ended" (Xe) is only an explicit close or a restart. Decision 3 (a repeated bare invitation while Paws is in is an ordinary message) stays: it reads the typed call, not `@paws`.
- **ADR-0199** is unchanged: with Paws not in the room Peak alone is the regular version.

## Why
The invitation should not look like a chat application's mention in Peak's own bubble; a menu item and a plain phrase are Peak's own ways, work without AI, and lead to one tested path. Letting the box stay when Paws leaves removes the case where the person is writing in the box and it vanishes with Paws; the person decides when the box goes. Ending a visit only by a close makes the lifetime simple to state and to test (no timer of the visit itself).

## Rejected
- Keeping `@paws` as a third way to invite: a second grammar to explain in Peak's bubble.
- The box closing with Paws (the build as it is): the person's draft or a pending answer of Peak's vanish with Paws.
- A second, shorter fade after Paws left: a timer that decides for the person.
- Dropping a pending reply of Peak's when Paws leaves: the answer to a question already asked is lost for no reason.

## Costs and risks
- **T3b1's 47 live checks of 2026-12-12 assume that a visit is the box being visible** (the tray ends the visit; the shortcut and the double click go to the box during a visit; the box is hidden a second after the visit ends). They must be rerun, and new rows are needed for "Paws left, the box stays".
- **Two grammars** (no `@` to invite; `@` to address inside the box): tests of ADR-0157, ADR-0177, ADR-0179 and ADR-0182 change where they read an invitation from `@`.
- **Separating Paws' presence from the box** is a change in three places: `hide_box_soft` and `portrait_dismiss` (the native close), the fade answer (`chatbox_end`, the page's `chatbox-fade-done`), and the page's `chatbox-closed` handler. The routing of presses (`press.rs`) reads "a visit" and must read "Paws in the room" or "the box open", per case.
- **The tray menu is built once** (`build_tray`, `lib.rs`) with a label that changes with the state: the menu item must follow Paws' presence, including when it changes from the box or at start.
- **A new state ("the box is open, Paws is out")** on top of the visit states of ADR-0167: its entries and exits, the send queue (the box's), the send gate and the pending-work hold must be stated; a message typed in the box then goes to Peak alone.
- **The introduction line's field** is a new field in the saved data: add only, with a default (ADR-0090).
- **Quiet:** inviting still works and says nothing (ADR-0164 point 10); the introduction line waits for the end of Quiet or is not said (to be decided in the UX note).

## Order of work
1. ADR-0199's solo change (the bubble as the regular version): done, awaiting the author's look.
2. **The invite package** (decisions 1 and 2): the tray item, the typed phrase, one path, the introduction line, `@paws` removed; a test build and the author's look.
3. **Separating Paws' presence from the box** (decisions 3 to 5), as its own build and its own live checks, after the UX note and the copy; then the rerun of T3b1's live checks with the new rows.

## Not verified
Nothing is built. All the costs above are from reading the code (ADR-0164 to ADR-0167, `duo.rs`, `lib.rs`, `+page.svelte`), not from a run.

## Implementation notes (coordinator defaults, 2026-12-23; not the author's decisions)

- Messages waiting when Paws leaves stay queued and Peak answers them. A waiting message addressed only to Paws goes back to the box's field, unsent.
- The box's slash item for sending Paws home carries the tray's words. Neither pin item is listed while nothing fades (chat-member mode). Removing `/pin` for good is the author's choice, after T4.
- The fade is retired for chat-member visits; the portrait and walking modes keep it. T3a's live fade cases therefore do not apply to a chat-member visit.
- The shortcut never hides the box (ADR-0159). The optional Peak line after Paws leaves is not built.
- A draft in the box stays in the box when it is closed. For the author to notice in T4: the next chat opens in the bubble, where that draft is not seen.
