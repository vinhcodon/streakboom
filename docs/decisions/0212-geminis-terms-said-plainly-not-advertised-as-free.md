# ADR-0212: Gemini's terms are said plainly, and Gemini is not advertised as free

- **Status:** accepted on 2026-12-27
- **Date:** 2026-12-27
- **Decided by:** Vinh (author), "Duyệt cả ba" in a chat with the coordinator (C1), 2026-12-27; recorded by Claude (C4, voice and character) on `claude/docs-true`.
- **Source:** Google's Gemini API Additional Terms of Service, https://aistudio.google.com/docs/terms, "Effective March 23, 2026", read on 2026-12-26 and 2026-12-27.

## Context
Streakboom offers three brains, Gemini first. Each person brings their own API key. The README, `docs/features.md`, the website and the app's own texts presented Gemini's unpaid tier as a reason to start ("It's free and takes about 2 minutes", "Get a free brain", "Gemini has a free tier"). Google's terms say more than "free":
- "Use of Google AI Studio and Gemini API is for developers building with Google AI models for professional or business purposes, not for consumer use."
- "You must be 18 years of age or older to use the APIs."
- "You may use only Paid Services when making API Clients available to users in the European Economic Area, Switzerland, or the United Kingdom."
- On unpaid services, Google uses submitted content and responses to improve its products, and human reviewers may read them.

The terms do not say how these sentences apply when each person brings their own key to an app such as Streakboom. The review of the privacy page (Codex, codex-docs-true-pair-verdict-02) asked for Google's wording to be kept as it is, not broadened.

## Decision
1. **Keep Gemini** as a brain, offered as today.
2. **Say Google's terms plainly, as Google's:** the API is for developers building for professional or business purposes, not for consumer use; users must be 18 or older; only paid services may be used when an app is made available to users in the EEA, Switzerland and the UK. Give the date of the terms and a link.
3. **Add that the terms do not say how this applies when each person brings their own key, and that the person should read them before using a key.** Streakboom draws no legal conclusion.
4. **Stop recommending "free Gemini" as a selling point**: in the README, `docs/features.md`, `docs/privacy.md`, the website's texts and the app's own texts (from the next version). Naming a price fact where a person compares providers (for example "Gemini has an unpaid tier; Claude and OpenAI are paid") is allowed. Streakboom itself stays free; this is about the provider, not the app.
5. **On the privacy page,** at most one short visible sentence; the rest goes in the fold.

## Why
A person who reads "free brain" may start with a key whose terms say it is not meant for them, without being told. Saying Google's own sentences, with the date and the link, lets the person decide; claiming a meaning for them would be a legal conclusion the project cannot make.

## Rejected
- **Drop Gemini:** removes the only brain checked with a real key, and the terms do not say it is forbidden for this use.
- **Keep "free" and add a footnote:** the selling point would still lead.
- **Say what the terms mean for a person bringing their own key:** that is a legal conclusion.

## Consequences
- Documents changed on `claude/docs-true`; the website's texts are listed for the web session (C6); the app's texts go to the core session (C3) for the next version.
- The terms can change; the date in the texts says which version was read.
- **Not verified:** whether Google's terms apply to a person's own key used in Streakboom (open, not ours to decide); the wording in Japanese by a native reader.
