# Story Chapter 3, "Peak, xê ra" / "Peak, scoot over": the copy on the website (draft, not published)

From the website session (C6), 2026-12-06, for Vinh, Codex Creative (Dot), Codex Review (X1), the coordinator and Voice (C4). The first text is Codex Creative's `web-story3-handoff.md` (a starting draft); C4 (Voice) edited it for voice, charter and privacy wording under Vinh's standing instruction, and X1 accepted the three edits below. The page is built in `site/strings.mjs` (`sb3_*` keys) on the branch `web-story-ch3`. **Nothing here is pushed or published; Vinh decides the merge and the publication.** Vinh's own read of the revised Vietnamese is **pending**.

Premise and sequence are unchanged: Peak moves to a free spot before Vinh says anything, the command comes only because the edge of the resized window catches up, the window and the name field are the joke, and there is no AI and no bug-fixing.

## Material changes (old → new, gate, reason)
| # | Where | Old (handoff draft) | New (on the page) | Gate and reason |
|---|---|---|---|---|
| 1 | Peak's spoken lines, VI | "— Anh bảo tôi hay bảo nó?" / "— Tôi hỏi cho chắc. Nó cũng đang ở đây." | "— Bạn bảo mình hay bảo nó?" / "— Mình hỏi cho chắc. Nó cũng đang ở đây." | G11, ADR-0148: Peak's spoken lines use mình/bạn, as in the app and in Chapter 1's quoted line; narration stays tôi/anh ấy; Vinh's "— Bảo mày." stays |
| 2 | Peak, VI | "Tôi nhích lại gần xem anh ấy định điền cái gì mà cần nhiều chỗ thế." | "Tôi nhích lại gần. Cửa sổ to thế này, chắc phải điền cái gì dài lắm." | G8, shapes not meaning: Peak wanting to see the text reads as screen-reading; the joke now rests on the window's size |
| 3 | Peak, last line, VI | "Tôi không nói gì. Mới biết làm thì đừng chê." | "Tôi không nói gì. Cửa sổ mới tập xê. Mới tập thì đừng chê." | G4, the person is never the target: the beginner is now the window; the xê/chê rhyme stays |

## English (adapted by C4 from the edited Vietnamese; the rhyme cannot carry over)
- All English lines on the page are C4's final adaptation, applied as sent. The website session only chose where each line goes. The title is "Peak, scoot over" (C4's recommendation, so that "scooted over" and "still learning to scoot" echo it).
- Lines that carry the changes above: "“Do you mean me, or it?” / “You.” / “Just checking. It’s here too.”", "I edged closer. A window this big must be for something long.", "I said nothing. The window is still learning to scoot. Beginners get a pass."
- My earlier draft of 3b19af2 (title "Peak, move over", "You don't tease someone who has only just learned how.", "to see what he was going to type that needed so much room") is replaced.

## Scope
- **No note under the subtitle:** the note of Chapter 2 says it is a story about an experiment; Chapter 3 is not about the experiment.
- **Japanese:** Vinh said yes to a Japanese Chapter 3, to be done after Voice finishes its calibration, with the three languages brought in step; not built yet.
- **Links:** Chapter 2 ends with its link back to Chapter 1 and then a link to Chapter 3; Chapter 3 links back to Chapter 2. hreflang only en, vi and x-default; the sitemap and llms.txt list it.
- **The chapter list of ADR-0193 (wait for a third chapter):** Chapter 3 reaches its trigger; the list is **not** built here, Vinh decides.
