# ADR-0195: The Japanese story pages say that they are AI translations no native speaker has read

- **Status:** accepted on 2026-12-07; published the same day (PR #35) by Vinh's order after he was shown the built pages.
- **Date:** 2026-12-07
- **Decided by:** Vinh (author), by multiple choice in the website session's chat ("Thêm cho cả 3 chương"), and through the coordinator ("Đăng, ghi rõ AI dịch").

## Context
The Japanese of the story is translated by AI and no native speaker has read it. Only code comments and the verification debt said so. The visible note of that kind was on the sticker page only, so a reader of Japanese Chapter 1, which is live, could not know.

## Decision
1. **Every Japanese story chapter (1, 2 and 3) shows one line under its subtitle** saying the Japanese was translated by AI, has not been read by a native speaker, and may sound unnatural. The line is Voice's (`STORY_AI_NOTE` in `site/strings.mjs`).
2. **The Japanese chapters may be published without a native read**, with that line.
3. The line comes off a chapter only after a native speaker has read it.
4. The build fails if a Japanese chapter lacks the line.

## Alternatives considered
- **No note, as Chapter 1 was:** the reader is not told.
- **Wait for a native reader before publishing:** no reader is available yet.

## Consequences
- Chapter 1 in Japanese gains the line when this branch is published.
- V-239 stays open for the native read; the note itself has not had one either.
