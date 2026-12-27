# ADR-0210: The privacy page is two layers, and every receiver is named in the one that is seen

- **Status:** accepted (Vinh approved the preview of the three languages on 2026-12-26, "Duyệt cả hai", with the choices Q1 (c), Q2 (a), Q3 (a), Q4 (a); passed on by the coordinating session); **built, not published**
- **Date:** 2026-12-26
- **Decided by:** Vinh (author). Words: Voice (C4). Site, checks and facts about the site: Web (C6).

## Context
Vinh found the privacy page long and wordy. It was also wrong or silent in places: it did not name GitHub Pages, listed two of Clarity's cookies, said Clear removes the language hint's state, and did not say that Peak receives the time and date in a chat, that chats are read for things to remember, or that the brain writes some unprompted lines.

## Decision
1. **Two layers on one page.** Each part has a line or two that are seen, and a native `<details>` fold with the rest. No script. The anchors are on the `<section>`, never inside a fold: `promises, keys, ai, memory, stats, senses, files, updates, website, live`.
2. **Every receiver is named in the layer that is seen:** GitHub, the AI provider, Cloudflare, Microsoft (Clarity), the sticker counter, and MET Norway in the Live part. A fold may explain; it may not be the only place where someone learns that data reaches somebody.
3. **This website is a table:** who receives what, and when. It is composed from the build's switches, so it cannot say what the build does not do.
4. **One owner per fact.** The page says what a visitor needs to decide; `docs/privacy.md` (linked at the end) has the long version about the app, and the record of the switches and their reasons stays in the ADRs.
5. **What left the page, and why:**
   - the four promises about character (absence costs nothing, alive without AI, a companion not an assistant, still and quiet) and the links to the charter and to the research: they are not about data. The five promises and the charter link stay on the home page, in all languages. The link to the research was only on the privacy page, so **the site no longer links to `docs/foundation/`**; this changes the last part of ADR-0062;
   - the removed Groq provider: history, in the changelog;
   - the separate key for Paws that an early test build could store: in `docs/privacy.md` only;
   - version markers ("since 0.3.1").
6. **The checks follow.** The home page must carry all five promises; the privacy page the first. Every composed text of the website part must be on the page. `scripts/site/privacy.test.mjs` looks up, in en, vi and ja, each receiver, each default and each way to switch something off.
7. **One name left out:** the list of small log files does not name the third one, which the site does not announce (ADR-0101); the sentence says "such as". `docs/privacy.md` may name it.

## Consequences
- The page a visitor sees first is about a third of the old one; the text in all is longer than what is seen, and search engines read both layers.
- A new receiver, default or switch needs its line in the page and in the test.
- `llms-full.txt` carries both layers.

## Not verified
- **The sentence about the uninstaller** ("Delete the application data" removes the data folder; the API key stays until Remove key) has not been tried on a real uninstall. The page is not to be published until it is confirmed or reworded.
- No native reader for the Japanese. Not looked at on a phone, in Safari or in Firefox; find-in-page inside a closed fold differs between browsers.
- Microsoft's cookie list is theirs; which of those cookies are set on this site was not observed.
- Clarity's "Strict" masking is a setting of the author's dashboard; the code cannot show it.

## Addendum (2026-12-27): after Codex's review of the pair

- **Seen at once** now says what goes with a reply (the name too), that the memory switch is on by default and makes a separate request, that the line after a fall is on by default, that a typed key reaches the provider before Connect, and that updates ask first. To keep the visible layer short, C4 cut as much as it added (about 2,000 Vietnamese characters).
- **Only in [`privacy.md`](../privacy.md):** a separate Paws key from an earlier test build. The page no longer says Paws uses the "same key"; it says the same brain. The warning that ending a visit does not empty the shared chat is back, in the fold.
- **Google's terms** are said as Google's, in its words and with their date (23 March 2026), with no legal conclusion (ADR-0212, C4's branch). The site no longer offers a free Gemini as a reason to choose it. The question-and-answer list carries only the price fact, because its answers are kept short (ADR-0048).
- **The uninstall statement** on the page and in `privacy.md` was checked by reading Tauri's NSIS template at tauri-cli 2.12.4, the version locked for 0.12.0 (C3, 2026-12-26): the box "Delete the application data", unticked, English only; the two folders; nothing removed on update; Credential Manager untouched. No real uninstall has been run (V-274). This replaces the condition above that the sentence be confirmed.
- **The tests** look for each receiver, default and off-switch in its own section and layer, with negative fixtures. Where EU visitors are not counted (not the deployed setting), the Cloudflare row speaks of requests only and the fold says who is counted.
