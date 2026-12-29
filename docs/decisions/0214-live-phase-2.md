# ADR-0214: Live, phase 2

- **Status:** accepted; the author accepted the look and the privacy words (points 7 and 16). It goes out under the condition of point 14, the page first and the Worker after it; what is not yet checked is V-278
- **Date:** 2026-12-27
- **Decided by:** Vinh (author) ordered phase 2 of `docs/plans/live-spec.md` started ("Làm luôn đợt 2") and chose the true phase and the true place of the moon ("Đúng cả hai"), both passed on by the coordinator (C1). The rest is how C6 (website) built it.

## The moon
1. The phase and the place of the moon over Hanoi come from the moment alone, with no request (`site/live-moon.js`; the series are the artist's).
2. Outside the part of the sky the window shows (about azimuth 239 to 273, altitude 8 to 46 degrees) there is no moon and no moonlight. The painter holds that window and the soft edges of it: the moon fades in from altitude 6.5 and only once the evening is dark.
3. Checked against the US Naval Observatory (aa.usno.navy.mil/api, read 2026-12-27) on twelve dates of 2027: altitude and azimuth within 0.5 degree, lit share within 2 points.

## The weather file
4. `/weather.json` gets further fields from the same answer of MET Norway already read: `cloud`, `speed`, `fog`, `rain` (0 to 3). The direction of the wind is not passed on: nothing draws it. No other address, no other request, no more often. Fog and thunder come from the symbol's name, because MET's own fields for them are only in the longer answer.
5. Fields are added only: the page online goes on reading `t`, `sky` and `wind`, and the new page reads a record of before.
6. Thunder shows as heavy rain and in no other way: the record says `rain` 3. It also says `sky` `rain`, so an hour of light rain with thunder, which was `drizzle` before, is rain for the page online too once the Worker is deployed.

## Before anything goes out
7. The privacy page says the data is "reduced to a few states". With these fields that no longer holds: new words from C4, approved by the author, come with or before the deployment.
   Approved: the author, in the coordinator's chat on 2026-12-29 (passed on by the coordinator), **"Duyệt câu này"**, for: "Dữ liệu từ MET Norway (CC BY 4.0), đã chỉnh sửa: chỉ giữ bầu trời, độ che phủ của mây, gió, sương mù và mưa của giờ hiện tại." The English and Japanese lines say the same. This approves the words only: not a publication and not a deployment of the Worker.
8. The Worker is deployed only after Codex's review, by the coordinator in the browser the author signs in to.

## Wired (2026-12-28)
`live.js` hands the painter the moon (`live-moon.js`) and the values of the record as one object, `more`; the painter and its pictures are the artist's (C5), the moon's face is the artist's picture B (the coordinator's choice: at 28 px the three cannot be told apart). The author keeps the sky light on moonless nights ("Giữ ánh trời", passed on by the coordinator, 2026-12-28): the painter decides it alone (dark, dry, no moon), with no switch and nothing from the page. More puffs at night were not chosen: the puffs stay as online. Of the record the painter uses `cloud` (veils the moon), `speed` (leans the rain), `rain` and `fog`; thunder is not drawn and only counts as the heaviest rain, so the file does not name it; the wind's direction is not used and not in the file.

## The order of going out, and back (2026-12-29)
9. **The page first, the Worker right after, in one sitting** (C6, agreed by the coordinator). In between the record has only `t`, `sky`, `wind`, and the new page reads it: the moon is there (hidden under `cloudy` and rain), rain has one strength per sky, no fog, no cloud passes before the moon. The privacy sentence names the further values a little before the file holds them.
10. The Worker is pasted in the Cloudflare editor (hash compared, *Deployments* looked at). The forecast kept in KV has the same shape as before, so nothing is cleared. The further fields appear with the first run that stores a later hour, within about an hour; then `node scripts/site/livecheck.mjs` must pass.
11. **Not the Worker first:** the page online would ignore the new fields, but its `livecheck.mjs` allows only `t`, `sky`, `wind`, so every deployment and the daily one would end red, and its privacy sentence would no longer fit the file.
12. **Back.** The Worker alone: paste `worker.mjs` of `a088c3a` (the further fields stay in the stored record until the next hour is stored). The page alone: revert the merge but **keep both the widened `scripts/site/livecheck.mjs` and the new privacy sentence** for as long as the Worker or a stored record can serve the further fields. Both: the Worker first; then see three fields at the public address `/weather.json` (the record changes only with the next KV write, and an answer may be cached for ten minutes); only then the page.
13. Not tried: a deployment or a rollback of this Worker, and a browser still holding one older script (Pages lets it keep a file for ten minutes).

## Cost of phase 2
14. **The condition and the rule.** The author, in the coordinator's chat on 2026-12-29 (passed on by the coordinator): **"Đăng khi đo đạt"** (page, then Worker, once phase 2 is shown not heavier than the room online). C5's rule, fixed before the first figure: work = share of a core × clock; the mean of two rounds of phase 2 against the mean of two online; up to 10 % more is "not heavier, as far as four rounds can tell", 10 to 20 % undecided (four more rounds), above 20 % heavier, and then nothing goes out. One single round being higher does not stop it.
15. **First pair: failed** (C5, 2026-12-29; whole rounds, undisturbed, a scene with moon, fog and rain).

| | share × clock = work | share × clock = work | mean |
|---|---|---|---|
| phase 2 | 40.7 % × 0.55 = 22.4 | 36.4 % × 0.72 = 26.2 | 24.3 |
| online | 27.0 % × 0.75 = 20.3 | 29.6 % × 0.62 = 18.4 | 19.4 |

    Phase 2 is **26 % heavier**; with the two disturbed rounds counted also +26 % (as the coordinator passed it on). Nothing was published. The artist is to make the painter lighter without changing the look, then measure again.
16. **Accepted by the author** (same day, passed on by the coordinator): the whole look of phase 2, fog, clouds before the moon and rain in wind included (**"Được rồi"**); and that moving drizzle costs more than the still picture online (**"Cho mưa rơi"**): 29.3 % of a core at clock 50 %, whole computer 163 of 400, one round on 28 December, against about 2 % online.
17. **Second pair, with a lighter painter: passed** (C5, 2026-12-29, the same rule; `live-light.js` sha256 `22d868795db4…`). Work: phase 2 18.3 and 16.2, mean 17.3; online 16.9 and 18.9, mean 17.9. **Not heavier, as far as four rounds can tell.** The shares and clocks behind these four were not passed on. It goes out only after the author has seen the leaves and drops of the lighter painter and Codex has read it.
18. **How far both pairs go** (as the coordinator passed them on): undisturbed rounds of 29 December, the second pair from 19:06 to 19:17 and read as equal; the artist's test page around both painters, not the site's `live.js`; headless Edge, one computer, two rounds each. A measuring round changes the weather within 12 seconds, the site over about two minutes. Moving drizzle is outside the rule by the author's word (point 16).
19. **The order** (2026-12-29, passed on by the coordinator): after looking at the lighter painter the author said **"Ổn, đăng đi"**. Codex read the changes up to `ff56636` and passed them on the condition of a green suite, build and audit, a shipped tree equal to the accepted one and the author's look (as the coordinator passed it on).
