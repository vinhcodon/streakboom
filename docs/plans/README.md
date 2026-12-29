# Plans

What we **will do**, in order, and how we will check it. A plan is not a decision and not a hypothesis: it says how a decision will be carried out. It goes out of date when the work is done; then it is marked done and the result goes to `../engineering-log.md`.

The files are grouped here, not in folders (decided at gate 2 of the foundation review, 2026-11-11: other sessions and the website build use the present paths).

### Now (the work in hand)

| File | What | Status |
|---|---|---|
| [`github-delivery.md`](github-delivery.md) | GitHub Project, weekly Kanban, native sub-issues/dependencies, independent acceptance and initial delivery plan | configured 2026-11-24 at Vinh's request; labels canonical, Project Status manually mirrored |
| [`github-workflow-proposal.md`](github-workflow-proposal.md) | Claude's proposal for several agents on one GitHub project (traces today, closing comment per session, draft PR per issue, CI referee, evidence, claim expiry); for Vinh and Codex to review | proposed 2026-11-24; decides nothing |
| [`duo-mentions-review.md`](duo-mentions-review.md) | The @ mention in the duo chat: findings (presence and window disagree, `@Peak` goes to the single-pet chat, a silent failed call), the scenario matrix, the plan DU-12 and six decisions for the author | written 2026-11-24 after ADR-0157 was tried; nothing built |
| [`paws-call-window-idea.md`](paws-call-window-idea.md) | Idea: Paws only in a round window, as on a call (charter conflicts, what would change, questions for Codex) | written 2026-11-24; prototype chosen, waits for the author's go |
| [`foundation-review.md`](foundation-review.md) | The review of the code, the texts, the decisions, the hypotheses and the earlier plans against the foundation (the eleven rules, the mission, 18+, banned claims): each row of `foundation/charter-alignment.md` verified, where the foundation may be wrong, eight decisions proposed | written 2026-11-11; **done** (gates 1 to 3 passed; its decisions are ADR-0059 and the work is released in 0.4.0) |
| [`backlog.md`](backlog.md) | Epics and user stories from the five qualities of the pet, with sizes, dependencies, progress and the standing rule to compare with the plan after each story | proposed 2026-11-08; being carried out story by story (progress as of 0.2.5) |
| [`t3c-ime-trial.md`](t3c-ime-trial.md) | One Windows IME slot for T3c, #30 and #12 | trial pending integrated build and author go |
| [`verification-debt.md`](verification-debt.md) | Everything built or released but not yet checked, in one list (what, how to check, who, since when); updated after every task and at every release | live; started 2026-11-09 |

### Product (how a part will be built)

| File | What | Status |
|---|---|---|
| [`roadmap.md`](roadmap.md) | **Version 2:** from 0.4.1 to a closed alpha and the gates to going public (R0 to R6): the signed installer, the checks, the alpha, the decisions after it | written 2026-11-12 (ADR-0071); **reordered 2026-11-13 (ADR-0088): R0 mostly done, R1's CI part done; the alpha (R4) and the SignPath application are the last items, no date** |
| [`signpath-ci-plan.md`](signpath-ci-plan.md) | Free code signing from SignPath Foundation and releases built in CI: our repository against each condition, the hybrid release flow (the updater key stays local), the steps, the reputation risk and the free plan B | written 2026-11-12 (ADR-0072); the CI side is built (0.4.2 was built by CI); **nothing applied for, and the application is the last item (ADR-0088)** |
| [`code-signing.md`](code-signing.md) | The paid code-signing options for an individual in Vietnam and what signing does about SmartScreen | written 2026-11-12; **set aside** (the author chose SignPath, ADR-0072); kept for the record |
| [`roadmap-v1.md`](roadmap-v1.md) | The first roadmap, from 0.1.14 and 0.2.0 to a closed alpha: phases 0 to 6 and its decisions R1 to R6 | superseded 2026-11-12 by `roadmap.md`; kept for the record |
| [`pet-qualities-assessment.md`](pet-qualities-assessment.md) | Dated assessment of the five qualities (presence, continuity, personality, care loop, proactive but frugal) against what exists, the gaps and how the north star is measured | snapshot 2026-11-08, version 0.2.2 |
| [`terrain-and-attention.md`](terrain-and-attention.md) | The desktop as terrain: a cost field of fixed relief and the user's attention; levels L1 to L4, steps, risks, tests | proposed 2026-11-09; direction agreed; monitors, hops and the typing lane built (0.2.5) |
| [`character-and-movement.md`](character-and-movement.md) | Character bible, favorite places and focus-safety: ordered steps, files, risks, test plan; the CPU baseline comes first | spec 06 approved 2026-11-08; step 0 (CPU) first |

### Stickers (the sticker session's files; `assets/stickers/` is also read by the website build, so it stays where it is)

| File | What | Status |
|---|---|---|
| [`sticker-pack-2-office.md`](sticker-pack-2-office.md) | A second pack of 20 stickers for office chats in a cheeky cat's voice: assessment, risks, the list of 20 quotes with descriptions, the check against pack 1, the way of working | proposal 2026-11-12; the list waits for the author's approval, nothing drawn |
| [`sticker-test.md`](sticker-test.md) | An off-app test: a sticker set of the cat on Zalo to bring new users; steps, facts to verify first, how installs and Bond Days are read without new tracking, stop rules | proposal 2026-11-10; waiting for Vinh's answers to the open questions (spec/06 section 7.5) |
| [`sticker-set-v0.md`](sticker-set-v0.md) | The list of the sticker set (ST-3): the texts, the poses, the counts; updated by ADR-0050 | the sticker session's file; its row was added by the app session at the 0.3.2 release |
| [`sticker-set-v1-direction.md`](sticker-set-v1-direction.md) | The direction for the second pass of the sticker set (about 29% sarcasm, the lounging and the curled cat) | the sticker session's file; decided in ADR-0050 |
| [`sticker-expression-audit.md`](sticker-expression-audit.md) | The audit of how different the emotions of the sticker set are, and the choices that followed | the sticker session's file, 2026-11-11 |
| [`sticker-packs-three-categories.md`](sticker-packs-three-categories.md) | The sticker packs in three categories of 20 (Cute, Friends, Office): the lists, the voice of each, and the first pass of the ten new Cute stickers | the sticker session's file; approved by the author on 2026-11-12 (its row was added by the app session during the documents audit) |
| [`sticker-list.md`](sticker-list.md) | The author's list of 34 stickers in one list (the three-category split was dropped on 2026-11-12) | the sticker session's file; its row was added by the app session during the roadmap work |

### Website (the website session's file)

| File | What | Status |
|---|---|---|
| [`website-seo-geo.md`](website-seo-geo.md) | A site structure friendly to search engines and AI answer engines: static facts, per-language URLs, a crawlable changelog, structured data, `llms.txt`, `robots.txt`, a way to measure; seven decisions as multiple choice | proposal 2026-11-09; the author chose D1 to D7 (ADR-0034); **built and deployed 2026-11-09**; the baseline, validators and Search Console are still open |
| [`website-measurement-review.md`](website-measurement-review.md) | The website and measurement, reviewed 2026-11-14: what Cloudflare adds to the live site, what the documents promise about the app and about the site, an evaluation and a proposal (the author decides; no ADR yet) |

### Releases

| File | What | Status |
|---|---|---|
| [`vi-lines-0.4.0.md`](vi-lines-0.4.0.md) | The Vietnamese lines changed for 0.4.0, before and after, for the author to read (V-103, V-105) | written 2026-11-12; **read by the author, no change asked** (V-103, V-105) |
| [`macos-release-proposal.md`](macos-release-proposal.md) | The first macOS release: Developer ID and notarization, the package, one version with two installers, what a signed update keeps, the checks before a public build, costs, seven decisions and a staged plan | proposed 2026-12-28; the author has not joined the Apple Developer Program yet (D1), so signing waits; D2 to D7 open |
| [`release-0.4.0.md`](release-0.4.0.md) | The alignment release: stories FA-1 to FA-11 from spec 12, their order, tests, risks, what waits for 0.4.1 | **published 2026-11-12**; carried out as planned (the first run of the release script failed on quotes in the notes, nothing was published) |
| [`release-0.3.2.md`](release-0.3.2.md) | The draft of release 0.3.2: what is in it, the changelog entry, the README change, the version files, what the website is told, the checks | prepared 2026-11-11; the CHANGELOG, README and version files were filled the same day and the release waits for the author's order |

### Done (kept for the record)

| File | What | Status |
|---|---|---|
| [`sticker-tags-proposed.md`](sticker-tags-proposed.md) | The tags the rules give each sticker of set-v2 (emotions, situations, cheekiness, and why) for Vinh to skim; **generated** by `node scripts/site/tags-report.mjs`, never edited by hand; the build fails when it is out of date | generated 2026-11-13 by the website session (plan v0.1, ADR-0077) |
| [`sticker-page-plan.md`](sticker-page-plan.md) | The sticker page as a picker: phase 0 (the chat table, the answers, Search Console), v0 (tags, search, favourites, permalinks, moderated tests) and v1 (counting if approved, HOT, tag pages, scale, Peak, PWA), each with its done criteria and how it is measured | proposed 2026-11-13 by the website session; **waiting for Vinh's approval**; spec 13 |
| [`adaptive-peak-feasibility.md`](adaptive-peak-feasibility.md) | The ten items of section 11 of the adaptive-peak handoff answered against the code at 0.4.2: states, intent table, tag against native function calling, hotkey, recording, counters, suggestions, meetings, the cheapest order, and 13 places where the handoff disagrees with the code or the documents | written 2026-11-13; **documents only** |
| [`adaptive-peak-plan.md`](adaptive-peak-plan.md) | The order of work, cheapest first, to settle H18 (the phrase table) and H19 ("Lượn đi"): the survey, the offline matcher, the smallest build for the author, the alpha reading, then the model tag | proposed 2026-11-13; **waiting for Vinh**; S0 and S1 change nothing in the app |
| [`adaptive-peak-survey.md`](adaptive-peak-survey.md) | Step S0 of the adaptive-peak plan: the phrase survey (the Vietnamese form, the sheet, and how the answers are read, fixed before any answer is seen) | drafted 2026-11-13; **ready for Vinh to send**; nothing sent |
| [`customization-plan.md`](customization-plan.md) | The order of work, cheapest first, to settle H23 (demand for a skin) and H24 (a palette is cheap): the code reading (done), the colour question in the alpha form, the palette proof, sticker variants, then accessories and the dryness dial | proposed 2026-11-13; **waiting for Vinh**; C0 done, C1 changes no code |
| [`lun-di-checklist.md`](lun-di-checklist.md) | What the author still has to see before "Lượn đi" goes to Stable: the return, the tray call back, a second start, the full-screen retry, a touch in the goodbye, Quiet, two monitors, the wordings, the three languages, the laptop lid, the model test (H20); with a test aid to shorten the waiting | written 2026-11-14; **waiting for the author's results** |
| [`screen-picture-plan.md`](screen-picture-plan.md) | Terrain from the picture of the screen: blocks and borders from the brightness of a small grey grid, six stages from a view on the overlay to a switch in Settings (PS-1 to PS-10, epic E27) | written 2026-11-15; stage 1 (the view) approved and built, the rest waits for the author |
| [`screen-picture-evidence.md`](screen-picture-evidence.md) | Synthetic, reproducible evidence of what text of known pixel sizes looks like in the screen picture's grid (issue #8); replaces "too small to read" |
| [`loop-engineering.md`](loop-engineering.md) | Loop engineering (E29): Peak watched from outside in short rounds, the numbers, the gates, the ideas and their charter check |
| [`brand-inventory.md`](brand-inventory.md) | The inventory of what makes up the identity of Peak and under which licence it stands, and the check of the SignPath conditions (R1, R2; not legal advice) |
| [`peak-origin-and-lawyer-questions.md`](peak-origin-and-lawyer-questions.md) | How Peak was made (a statement of facts) and the questions for a lawyer (R6) |
| [`duo-charter-impact.md`](duo-charter-impact.md) | What a second character (a dog) would touch in the charter and the documents; where "one Peak" is really written (E31) |
| [`duo-name-candidates.md`](duo-name-candidates.md) | Five candidate names for the dog and what a web search found (not a trademark search) |
| [`paws-reference-sheet.md`](paws-reference-sheet.md) | The reference sheet of Paws, the dog (front and side view, the check at 256, 64 and 32 px on light and dark grounds), drawn by the sticker session for ADR-0127; the author looks at it before any dog sticker | superseded by the look of ADR-0131 (option A) |
| [`paws-options.md`](paws-options.md) | Three cuter options for Paws (A Mochi, B Big head, C Sitting), after the author said the first sheet was not as cute as Peak | drawn 2026-11-15; author picked A (ADR-0131) |
| [`paws-duo-stickers.md`](paws-duo-stickers.md) | The eight duo-test stickers of spec 19 (D1-D3, P1-P2, S1, C1-C2), drafts in vi/en/ja | drawn 2026-11-15; waiting for the author's look |
| [`duo-paws-svg-check.md`](duo-paws-svg-check.md) | The name Paws (a web search, the weak points) and a render check of the reference SVG at 256 and 32 px on light and dark grounds |
| [`repo-structure-proposal.md`](repo-structure-proposal.md) | The proposed structure of the repository for Windows, macOS and the landing page: the zones, four options, the git and version model, the stages (a proposal, nothing moved) |
| [`chat-box-issues-and-overlay-proposal.md`](chat-box-issues-and-overlay-proposal.md) | The Vietnamese text that looks wrong in the chat box (looked into, not reproduced), the replies cut at 240 characters, and a live-chat style overlay for the chat box (an assessment, the conditions and the choices) |
| [`persona-voice-proposal.md`](persona-voice-proposal.md) | A new voice layer for Peak and Paws (v5), tested on Gemini over 10, 20, 50 and 8 messages; not adopted (V-194) |
| [`duo-full-product-measurement.md`](duo-full-product-measurement.md) | The cost of the complete duo against Peak alone (issue 3): memory, processor, calls; a measurement, not a recommendation (V-192) |
| [`cpu-method.md`](cpu-method.md) | The resource measurement method of issue #9 and T5's run list: job-accounted and per-process CPU, the app's receipt of commands, segments of at most 85 minutes, the report template; dry-run offline, not yet run live (ADR-0191, ADR-0192, V-237) |
| [`release-check.md`](release-check.md) | The release-identifier check and the upgrade check of ADR-0205: a `com.streakboom.releasecheck` build on synthetic data, with the developer files untouched, no shortcut held, no remote connection, and the files of 0.10.0 and 0.11.11 kept; dry-run offline, not yet run live (V-255) |
| [`duo-render-spike.md`](duo-render-spike.md) | The measurement of two ways to show two pets (one window or two): memory, processor, processes, and what each means for the hit test; a finding about the full-screen state (a measurement, not a recommendation) |
| [`duo-reconciliation.md`](duo-reconciliation.md) | The grid size of the screen picture (192 wide, up to 216 tall), every absolute privacy sentence with a proposed exact wording, and the check of the references of spec v0.2 section 14 (proposals only) |
| [`duo-appearance-and-scenes.md`](duo-appearance-and-scenes.md) | Who appears (ADR-0139) and the scenarios the rule still lacks; open points | design |
| [`duo-prototype-notes.md`](duo-prototype-notes.md) | What the duo prototype built, what was checked by running it, what was seen and not solved | experiment |
| [`duo-conversation-design.md`](duo-conversation-design.md) | Who talks to whom among the person, Peak and Paws; how the talk is shown and typed; the layers (character, capabilities, protocol, presentation) | proposal |
| [`../platform/macos.md`](../platform/macos.md) | The working document of the macOS spike (the milestones, what is known to differ, what the Mac session found) |
| [`input-map-revision.md`](input-map-revision.md) | A revision of what the mouse does to Peak (right click = step aside, double right click = its place, a flick = a shove that staggers the way it was flicked), with the assessment and what to add (a proposal, nothing built) |
| [`facebook-launch-posts.md`](facebook-launch-posts.md) | The first five posts for the Facebook Page (Vietnamese and English), the defaults chosen for the missing answers and what to check before posting (E34, ADR-0137) | written 2026-11-17; **not posted, not read by the author** |
| [`preview-channel-plan.md`](preview-channel-plan.md) | The steps for two release channels, Stable (even middle number) and Preview (odd), with in-app updates for both and shared data (PV-0 to PV-8) | proposed 2026-11-13 (ADR-0090); **waiting for Vinh**; nothing built |
| [`requirements-v0.5.md`](requirements-v0.5.md) | The statement of requirements after the handoffs of 2026-11-13: the spec numbers, each handoff against what exists, the v0.4 draft item by item, the new decisions, the cross-check of contradictions and what to measure first, the order of work | written 2026-11-13; replaces the v0.4 draft as the working statement |
| [`bond-days.md`](bond-days.md) | Implementing the north star counters: steps, files, risks, test plan, what could not be verified | built and released in 0.1.15; some checks not verified |
| [`invite-paws-copy.md`](invite-paws-copy.md) | The copy for inviting Paws and seeing Paws out (ADR-0200) in Vietnamese, English and Japanese: tray items, typed phrases and what must not match, Peak's and Paws's lines, system rows, the one-time introduction and the help line; "Paws về" settled against "Paws ra"; four choices for Vinh | written 2026-12-23 (C4); nothing built; the Japanese not read by a native speaker |
| [`copy-0.12.0-paws.md`](copy-0.12.0-paws.md) | Drafts for 0.12.0 with Paws on for everyone (ADR-0205, ADR-0204): the in-app lines for the cap and the shortcut, the privacy bullet checked against the code, the changelog entry and the README memory lines | written 2026-12-25 (C4); applied in 0.12.0, where the released texts were corrected further; the Japanese not read by a native speaker |
| [`live-weather.md`](live-weather.md) | The study for the Live page’s weather: sources and their terms, the Worker and its schedule, sunrise and sunset (ADR-0209) | written 2026-12-26; MET Norway chosen, the Worker runs; the page’s switch waits for the order to publish |
| [`assets/live/after-publish.md`](assets/live/after-publish.md) | The checks to run on the live site after the Live page is published (ADR-0209) | written 2026-12-26 |

Rules: each plan lists its steps in order, the files affected, the risks, the tests (automatic and by hand) and what could not be verified. No code for a plan starts before Vinh has approved it.
