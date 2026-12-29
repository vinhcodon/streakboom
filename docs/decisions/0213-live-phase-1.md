# ADR-0213: Live, phase 1

- **Status:** accepted (2026-12-27, the author: "Nhận, đẩy và đăng"); V-276 and V-277 are open
- **Date:** 2026-12-27
- **Decided by:** Vinh (author) approved the direction and phase 1 of `docs/plans/live-spec.md` in a chat with the coordinator (C1), 2026-12-27 ("Duyệt, làm đợt 1"). The part below is how C6 (website) built it; he accepted it on the preview the same day.

## Context
The page showed an empty field of the wall's blue until every picture of the room, the painter and the weather had come: 4 to 6 s on an empty cache in the first measurement, 5 to 8 s in the artist's. ADR-0209 point 21 had removed the still painting from the start because he saw a painting of another hour and then a leap to the real scene.

## Part 1: the room at once (replaces ADR-0209 point 21, and the ten seconds of points 26 and 29)
1. The still painting of the Hanoi hour is asked for on opening, and the running picture fades in over it in two seconds. Frame, crop and pose are the same.
2. The weather is asked at the very start, beside the page's script. The painting and the running picture wait up to 1 s for it, so that a page does not open dry and then turn to rain. Under cloud, drizzle or rain the painting is a cloudy one. An answer that comes later than that swaps the painting with the same fade, or comes over the running picture gently, as any change of weather does.
3. Eight paintings are added, rendered by the artist's own painter (`live-light.js`) from the same room: cloudy day, cloudy late afternoon, cloudy nap, cloudy dawn, cloudy dusk, a clear dusk (the twilight painting is a dawn and was too light for the evening), and the light of the late sun coming up and going down (set-84 to set-55, set-12 to set-5). Night and dark have one painting for any weather. A visitor still fetches one.
4. A small script in the page's head asks for the weather, the painter and its pictures from the first moment. It does nothing when the page is hidden, when motion is reduced, or without WebGL. The painting is asked at high priority and the room's pictures at low.
5. A picture of the room that does not arrive is asked once more, unless the page is hidden.
6. The running picture is built only after the painting has reached the screen (waited for at most 2 s), because building it holds the page for a moment.
7. The painter's two canvases fade in as one group: faded separately, a box showed round the curtain for a second (seen by C2; the published page has it too).
8. Unchanged: nothing is fetched or painted while the page is hidden; reduced motion and no WebGL get the one painting and no weather is asked; a script that never loads gets the day painting after ten seconds by style alone.

A consequence: with reduced motion the painting is the dry, clear one of the hour, as before (ADR-0209 point 30).

## Not in this part
- The painter still needs every picture before its first frame. The artist (C5) can let it take some later (about half of the pictures are used only in late sun); that is built with Part 2.
- The fade over the painting stays two seconds: the painting already shows the room, so a shorter fade would only make the change more visible.

## Part 2: the wind
The author chose the third of the artist's three test rooms on 2026-12-27 (hem 1.2 %, gusts in three shapes). The artist's (C5) `live-light.js` and `live-air.js` carry it: a puff is .27 to .36 of a gust by day and by night alike (night has half as many), the curtain no longer stops around a gust, and no gust has the shape of the one before. The painter's source in `docs/plans/assets/live` is brought in step with the next part; until then `make-live-art.mjs` must not be run for the painter.

Clouds, light, dust and stars are not built here.

## Known leftover
Under a clear sky, from 5 to 3.3 minutes before sunset, the running room keeps a very faint patch of sun that the dusk painting does not have (mean difference 9.1 of 255). Accepted by the coordinator and the artist; listed with V-277.

## After publication (Codex's review, codex-live-phase1-postdeploy-verdict-41)
No rollback; three changes for the next publication.
1. A painting that is only put on the page does not stand on it: the running picture waits until it has faded in (at most 2 s), and the style's net stays underneath until the running picture covers the frame.
2. A picture of the room that never answers is given up after 20 s and asked once more; a retry is made only while the page is seen and the picture still wanted.
3. The early weather question of the page's head is limited to 2 s and is the one the watcher reads; it is not asked a second time.

## The new room (accepted by the author on the artist's test page, 2026-12-27: "Đạt, làm tiếp")
Clouds move faster, the light changes, dust shows in the late sun, stars at night, a second curtain. `live-light.js` and `live-air.js` are the artist's (C5); `docs/plans/assets/live/room.js` is the source again, so `make-live-art.mjs` may be run. This is acceptance of the look, not an order to publish.

**Left out:** "The shadow of leaves in the late patch of sun was tried in two forms and left out: with nothing in the room or outside the window to cast it, a viewer who did not know of it took it for a stain. It may come with the branch outside the window in phase 3."

**Cost (C5, provisional):** page plus GPU over a whole round of 151 s, mean of noon, late sun and night: about 29.5 % of one core for the page online when measured, about 23 % for the new room, plus or minus 4, with other programs using 0.4 to 1.7 cores. The limit of 20 % is not shown as met; it is measured again on a quiet machine.

The still paintings of night and dark have no stars; the difference from the running room is small (mean 1.3 and 1.4 of 255) and the artist decides whether they are painted again.

## After Codex's verdict on this branch (held, 2026-12-27)
1. The style's net (the day painting after ten seconds) is let go only once a painting or the running picture covers it, and comes back when the running picture goes with no painting landed. A script that comes in time no longer takes the net away at the start: a painting slower than ten seconds has the day painting under it until it arrives.
2. The early weather read and the reads of the room's data have their own two and twenty seconds, also where `AbortSignal.timeout` is missing.

## Cost, measured again, and the ceiling changed (2026-12-28)
The author, in the coordinator's chat: **"Chấp nhận, đăng"**. The ceiling of the new room is no longer 20 % of one core but **"not heavier than what is online"**, and phase 1b goes out once the tests and Codex's review pass.

**Correction (2026-12-28).** The figures written here before were called those of a quiet machine. They were not shown to be: the load of other programs was looked at only before each round. They are replaced by the ones below (C5).

Whole rounds of 151 s, per cent of one core; in brackets the clock and the whole computer's load (of 400), as C5 gives them. Builds were watched every 9 s and none was seen.

| | before (a42754f) | the new room, online (a088c3a) |
|---|---|---|
| late sun | 40.4 (49 / 161) and 31.8 (75 / 258) | 28.0 (51 / 87) |
| night | 30.7 (59 / 183) | 24.0 (56 / 93) and 17.1 (80 / 245) |

The new room was lower in each of these pairs (loads and clocks differed); "at most 20 % of a core" does not hold. **How far that goes:** taken on 28 December, 01:46 to 01:54 and 10:10 to 10:18; other programs were not quiet, and the older version had more load beside it in the nearest pairs; headless Edge on one computer; both painters ran in the same test page, not in the site's `live.js`; no phone, no battery. The author ordered publication before these figures, on the earlier ones.
