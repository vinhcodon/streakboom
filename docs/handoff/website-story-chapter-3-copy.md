# Story Chapter 3, "Peak, xê ra" / "Peak, scoot over": the copy on the website (draft, not published)

From the website session (C6), 2026-12-06, for Vinh, Codex Creative (Dot), Codex Review (X1), the coordinator and Voice (C4). The first text is Codex Creative's `web-story3-handoff.md` (a starting draft); C4 (Voice) edited it for voice, charter and privacy wording under Vinh's standing instruction, and X1 accepted the three edits below. The page is built in `site/strings.mjs` (`sb3_*` keys) on the branch `web-story-ch3`. **Nothing here is pushed or published; Vinh decides the merge and the publication.** Vinh approved the Vietnamese of the second revision below, with his own edits (relayed by C4); he has not seen the built page yet.

Premise and sequence are unchanged: Peak moves to a free spot before Vinh says anything, the command comes only because the edge of the resized window catches up, the window and the name field are the joke, and there is no AI and no bug-fixing.

## Material changes (old → new, gate, reason)
| # | Where | Old (handoff draft) | New (on the page) | Gate and reason |
|---|---|---|---|---|
| 1 | Peak's spoken lines, VI | "— Anh bảo tôi hay bảo nó?" / "— Tôi hỏi cho chắc. Nó cũng đang ở đây." | "— Bạn bảo mình hay bảo nó?" / "— Mình hỏi cho chắc. Nó cũng đang ở đây." | G11, ADR-0148: Peak's spoken lines use mình/bạn, as in the app and in Chapter 1's quoted line; narration stays tôi/anh ấy; Vinh's "— Bảo mày." stays |
| 2 | Peak, VI | "Tôi nhích lại gần xem anh ấy định điền cái gì mà cần nhiều chỗ thế." | "Tôi nhích lại gần. Cửa sổ to thế này, chắc phải điền cái gì dài lắm." | G8, shapes not meaning: Peak wanting to see the text reads as screen-reading; the joke now rests on the window's size |
| 3 | Peak, last line, VI | "Tôi không nói gì. Mới biết làm thì đừng chê." | "Tôi không nói gì. Cửa sổ mới tập xê. Mới tập thì đừng chê." | G4, the person is never the target: the beginner is now the window; the xê/chê rhyme stays |

## Second revision, at Vinh's request ("humor and sharp teasing, always"; teasing aimed at the window, never at Vinh), against the copy above
The copy of the first table was the first revision. Vinh then asked for more humor and teasing, and gave two edits of his own. C4 wrote the revision, Vinh approved the Vietnamese; the premise and sequence are unchanged and the title stays.
| # | Where | Change | Reason |
|---|---|---|---|
| 4 | Vinh Codon, section 1 (VI, EN) | "điền tên" → "điền tên tài khoản" / "a name" → "an account name" | Vinh's own edit |
| 5 | Vinh Codon, section 2 | "Vinh" → "vinhcodon", plus "Chín chữ cái." / "Nine letters."; "Tôi thu cửa sổ hẹp lại một chút" → "Tôi lặng lẽ thu cửa sổ hẹp lại" / "I quietly made the window narrower" | Vinh's own edit (a public handle, not a secret, G5; it is Vinh's narration, not something Peak reads, G8); the second is Vinh's self-irony in his own voice |
| 6 | Peak, section 1 | added "Cửa sổ thời nay không biết điều." / "Windows these days have no manners."; "Nó cũng đang ở đây." → "Nó mới là đứa lấn chỗ." / "It’s the one taking up space."; added "cho có lệ" / "for form’s sake" and "Cái cửa sổ được đằng chân lân đằng đầu." / "Give a window an inch and it takes a mile."; "chắc phải điền cái gì dài lắm" → "chắc phải điền tên cả họ nội họ ngoại" / "for a name with the whole family tree in it" | teasing aimed at the window (G4 holds); Peak still reasons only from the window's size (G8) |
| 7 | Peak, section 2 | added "Tôi về chỗ cũ, vẫn còn ấm." / "I went back to my spot. Still warm." | Peak wins its spot back |

## Privacy fix on top of the second revision (G8, privacy contract; Vinh's observation, relayed by C1 and C4)
Peak cannot read the letters typed, so no line may let Peak know or react to what was typed or to its length. Vinh noticed it; C4 wrote the fix.
| # | Where | Old | New | Reason |
|---|---|---|---|---|
| 8 | Peak, section 1 | VI "Cửa sổ to thế này, chắc phải điền tên cả họ nội họ ngoại." / EN "A window this big must be for a name with the whole family tree in it." | VI "Cửa sổ to thế này, chắc định mời cả họ nội họ ngoại vào ngồi." / EN "A window this big must be meant to seat the whole extended family." | Peak guessed the window was for a name (the field's meaning); now it reads the window as a place to sit, a shape and cat logic |
| 9 | Vinh Codon, section 2 | VI "Tôi gõ “vinhcodon”. Chín chữ cái." / "Peak nhìn tôi. Tôi lặng lẽ thu cửa sổ hẹp lại." / EN "I typed “vinhcodon”. Nine letters." / "Peak looked at me. I quietly made the window narrower." | VI "Tôi gõ “vinhcodon”. Chín chữ cái, trong một cái cửa sổ đủ chỗ cho chín mươi." / "Tôi lặng lẽ thu nó hẹp lại." / EN "I typed “vinhcodon”. Nine letters, in a window wide enough for ninety." / "I quietly made it narrower." | Peak's look right after the typed letters was a reaction to the typed text; now Vinh notices the mismatch himself and Peak only sees the window shrink in the next section |

## English (adapted by C4 from the edited Vietnamese; the rhyme cannot carry over)
- All English lines on the page are C4's final adaptation, applied as sent. The website session only chose where each line goes. The title is "Peak, scoot over" (C4's recommendation, so that "scooted over" and "still learning to scoot" echo it).
- Lines that carry the first-revision changes: "“Do you mean me, or it?” / “You.” / “Just checking. It’s here too.”", "I edged closer. A window this big must be for something long.", "I said nothing. The window is still learning to scoot. Beginners get a pass."
- My earlier draft of 3b19af2 (title "Peak, move over", "You don't tease someone who has only just learned how.", "to see what he was going to type that needed so much room") is replaced.

## Scope
- **No note under the subtitle:** the note of Chapter 2 says it is a story about an experiment; Chapter 3 is not about the experiment.
- **Japanese:** Vinh said yes to a Japanese Chapter 3, to be done after Voice finishes its calibration, with the three languages brought in step; not built yet.
- **Links:** Chapter 2 ends with its link back to Chapter 1 and then a link to Chapter 3; Chapter 3 links back to Chapter 2. hreflang only en, vi and x-default; the sitemap and llms.txt list it.
- **The chapter list of ADR-0193 (wait for a third chapter):** Chapter 3 reaches its trigger; the list is **not** built here, Vinh decides.
