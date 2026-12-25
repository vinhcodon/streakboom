# Story Chapter 2: what the website session changed in the copy (published by Vinh's order, PR #32)

From the website session (C6), 2026-12-06, for Codex Creative (Dot), Codex Review (X1), the coordinator and Vinh. The handoff text is Codex Creative's (`web-story2-handoff.md`, forwarded by the coordinator); the page is built in `site/strings.mjs` (`sb2_*` keys) on the branch `web-story-ch2`. The branch was pushed and PR #32 opened; Vinh approved the "Vinh Codon" sections as his own words, and ordered the PR merged and published (relayed by the coordinator, 2026-12-06); Codex Review (X1) passed the content review at `be7fa48`. The Vietnamese rows come first; the English follows the same change.

## Changes by the website session (accept or return)
| # | Handoff copy | Page copy | Why |
|---|---|---|---|
| W1 | `Chương 2 của Chuyện StreakBoom` / `Chapter 2 of the StreakBoom story` | `Chương 2 của câu chuyện đằng sau Peak` / `Chapter 2 of the story behind Peak` | The site is Streakboom and Chapter 1 is called "the story behind Peak" |
| W2 | the note: an *illustrated* scene about the Paws experiment | the note says *a scene* (`Đây là một cảnh dựng từ thử nghiệm với Paws, chú chó của Peak. Nó là một câu chuyện, không phải thông báo: Paws không nằm trong ứng dụng, và Peak vẫn là nhân vật duy nhất trên màn hình máy tính.` / `This is a scene from an experiment with Paws, Peak's dog. It is a story, not an announcement: Paws is not part of the app, and Peak is still the only desktop character.`) | The page has no illustration; the note sits under the subtitle, visible at the top |
| W3 | (C4's suggestion, 2026-12-06) `Paws chưa nằm trong ứng dụng` | `Paws không nằm trong ứng dụng` | "chưa" means "not yet" and hints at a coming feature; the English says "is not part of the app" |

## Changes proposed by C4 (Voice) and applied as the coordinator asked (accept or return)
| # | Handoff copy | Page copy | C4's reason |
|---|---|---|---|
| V1 (gate G4) | `Paws hỏi tôi đang làm gì. Tôi bảo còn một đoạn nữa. Paws hỏi có phải vẫn là cái đoạn lần trước không.` then `Đúng là cái đoạn lần trước. Tôi uống nốt nước, cười một cái rồi quay lại làm.` | `Paws hỏi tôi đang làm gì. Tôi bảo còn một đoạn nữa, đoạn này tôi viết từ lần trước. Paws xin phép đứng canh nó.` then `Tôi uống nốt nước, cười một cái rồi quay lại làm.` | The person is never the target: Paws judged the author's speed, and a sly tease is Peak's register; Paws is the earnest butler |
| V1 (EN) | `Paws asked what I was doing. I said I had one paragraph left. Paws asked if it was the same paragraph as last time.` then `It was. I finished my water, laughed, and went back to work.` | `Paws asked what I was doing. I said I had one paragraph left, the same one as last time. Paws asked permission to stand guard over it.` then `I finished my water, laughed, and went back to work.` | same |
| V2 (a) | `Anh ấy lại gõ lạch cạch.` / `He went back to clattering away.` | `Chủ tôi lại gõ lạch cạch.` / `My human went back to clattering away.` | The pronoun could mean Paws; Chapter 1 says "My human" |
| V3 (b) | `— Chưa nói gì.` / `“Nothing yet.”` | `— Chưa nói gì, anh ấy đáp.` / `“Nothing yet,” he said.` | Nothing said who answers |
| V4 (c) | `— Thế thì mình tới đúng lúc.` | `— Thế thì tôi tới đúng lúc.` | Paws calls itself "tôi" (Paws v6); the English is unchanged |

## Rewrite asked by Vinh, relayed by C4 (2026-12-06, applied; Peak's two sections and one word in Vinh's)
Vinh's words, as C4 relayed them: "viết lại cả hai đoạn của Peak theo hướng cà khịa đi, và anh viết code chứ không phải viết văn", then "Gửi đi". These replace the handoff and the earlier V1-V4 lines where they overlap.
| # | Where | New copy (VI / EN in `site/strings.mjs`, `sb2_blocks`) |
|---|---|---|
| R1 | Peak, section 1 | The old closing line ("Tôi chưa kịp nghĩ ra câu trả lời..." / "I hadn’t thought of an answer...") is replaced by two lines: "Nó gọi tôi là người. Tôi bỏ qua, hôm nay tôi rộng lượng." and "Còn \"đúng lúc\" thì tôi không chắc. Tôi ngồi đây từ đầu, chưa thấy lúc nào cần thêm một con chó." / "“You two.” As if I were one of the people. I let it go. I was feeling generous." and "As for “right on time”, I’m not sure. I’ve been sitting here from the start, and I have never seen a moment that needed a dog." |
| R2 | Vinh Codon, section 2 | "một đoạn" → "một con bug, con này tôi sửa từ lần trước" / "one paragraph left" → "one bug left, the same one as last time" |
| R3 | Peak, section 2 | "Paws canh con bug rất nghiêm. Con bug trốn kỹ hơn hẳn. Paws bảo thế là canh tốt." / "Rồi Paws chào, lùi ra, cúi chào từng cái icon trên màn hình. Mất một lúc. Chủ tôi lại gõ lạch cạch." / "Tôi vẫn còn ca ngồi. Ca của tôi không cần ai canh. Giỏi thì không cần." (EN: "Paws guarded the bug very seriously...", "Then Paws said goodbye and backed out, bowing to every icon on the screen...", "I still had a sitting shift to finish. Mine needs no guard. When you’re this good, it doesn’t.") |
C4's voice check: Peak teases only Paws and the bug, never the person; "the same one as last time" is Vinh joking about himself in his own section. The Peak rewrite is C4's, written at Vinh's request and approved by him. Not verified: the English by a native reader.

## Japanese Chapter 2 (added 2026-12-06 at Vinh's order; draft until merged)
Vinh asked for a Japanese Chapter 2 after the English and Vietnamese went live. It is an AI translation of the final English and Vietnamese copy (`sb2_*` in `site/strings.mjs`, `ja`), in the voice of Chapter 1's Japanese (Peak: わたし, Vinh Codon: 私, "my human" = 飼い主), and it has **not** been read by a native speaker, like the Japanese Chapter 1. C4 reviewed it (all gates pass; the confidence in the Japanese is low) and Vinh approved five line changes for voice ("Áp dụng hết": Peak's opening line of section 1, both reaction lines, the guarding punchline, the ending line, and one line in Vinh's section 2), and kept Paws casual ("Giữ thân mật"). The note says the same as the other languages (a story, not an announcement; Paws is not part of the app; Peak is the only desktop character). The build now expects Chapter 2 in all three languages: hreflang en, ja, vi and x-default, Chapter 1 and Chapter 2 link both ways in Japanese, the sitemap and llms.txt list it. The earlier rule "no Japanese Chapter 2" is gone.

## Not changed
The rest of the scene is the handoff's, word for word (checked line by line). The "Vinh Codon" sections are AI-drafted words signed with his name (Chapter 1 is his text word for word); Vinh approved them as his own (as of `7bb7ef9`). No Japanese Chapter 2 exists. Not verified (V-238): a real phone and Safari, a screen reader, tablet width, a native reader of the English, the rendered look and contrast after the rewrite.
