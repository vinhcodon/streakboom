# The Live page, checks on the live site after publishing (C1 live-56)

Run only after Vinh orders publishing and the Pages workflow has finished. Write beside each line what was seen; a line that was not tried says so.

## The files
1. Note the commit that was deployed. Build the same commit on this machine (`node scripts/build-site.mjs`).
2. Line endings differ between a Windows build and the Linux one: compare with CRLF turned into LF. Fetch `live.js`, `live-day.js`, `live-light.js`, `live-air.js`, `live-weather.js`, `style.css`, the three Live pages and every file under `/assets/live/`, and compare SHA-256 with `_site/`. Expected differences: the `?v=` marks and the download counter if the workflow fills it. Anything else is a failure.
3. `node scripts/site/livecheck.mjs` is clean, with no page "not checked".

## The three pages: `/live/`, `/vi/live/`, `/ja/live/`
4. Each answers 200, in its own language; the language links lead to the same page.
5. No Clarity: no loader, no notice, no request to `clarity.ms`, no new cookie (start from a clean profile).
6. Nothing injected: the only third-party script is Cloudflare's visit count; no challenge script, no `nel` or `report-to` header, no cookie.
7. The menu: even spacing, the dot counted with Live, one row at 320 px and up.

## The line under the picture
8. Under the picture: "Nguồn" / "Credits" / 「出典」 and the download, nothing else.
9. The credit goes to the Live part of the privacy page in the same language; the words are the approved ones; the MET Norway and CC BY 4.0 links open.
10. The Live page itself names no city, hour or weather, also not in its title, description or alt text.

## The weather
11. `/weather.json`: 200, only `t`, `sky`, `wind`; `t` within the last hour; `cache-control` public, max-age=600; no cookie; `?x=1` is a 404; POST is 405.
12. Network of a running page over ten minutes: pictures once, `/weather.json` once (again after half an hour), no request to any weather service, no referrer or cookie with the record.
13. With the browser's request blocking or rewriting, not on the server: no record (404), a record older than 3 hours, a broken one: each gives the plain day with no error shown.
14. The picture agrees with the record's sky (clear, cloudy, drizzle, rain), noted with the time.

## The loading and the old addresses
15. A slow load shows the wall’s blue, then the running picture comes up softly; the still painting appears only after 10 seconds of waiting, or at once without script or WebGL.
16. `/live/still/`, `/vi/live/still/` and `/ja/live/still/` answer 404.

## The air between the gusts
17. Watched for three minutes on a dry day: the hem sways a little, one gust comes, nothing blinks or jumps.
18. In rain or drizzle the curtain hangs still within seconds, also when the record changes while the page is open.
19. With reduced motion nothing moves; a hidden tab paints nothing (`data-paints` on `#live-canvas` stands still).

## Not covered here
A phone and Safari in the hand, the long memory run, and Worker behaviour that has not happened yet (304, a failure, KV at night).
