# The Live page, checks on the live site after publishing (C1 live-56)

Run only after Vinh orders publishing and the Pages workflow has finished. Write beside each line what was seen; a line that was not tried says so.

## The files
1. Note the commit that was deployed. Build the same commit on this machine (`node scripts/build-site.mjs`).
2. Line endings differ between a Windows build and the Linux one: compare with CRLF turned into LF. Fetch `live.js`, `live-day.js`, `live-light.js`, `live-weather.js`, `style.css`, the six Live pages and every file under `/assets/live/`, and compare SHA-256 with `_site/`. Expected differences: the `?v=` marks and the download counter if the workflow fills it. Anything else is a failure.
3. `node scripts/site/livecheck.mjs` is clean, with no page "not checked".

## The six pages: `/live/`, `/vi/live/`, `/ja/live/` and the `/still/` of each
4. Each answers 200, in its own language; the language links lead to the same kind of page.
5. No Clarity: no loader, no notice, no request to `clarity.ms`, no new cookie (start from a clean profile).
6. Nothing injected: the only third-party script is Cloudflare's visit count; no challenge script, no `nel` or `report-to` header, no cookie.
7. Still pages: that count is the only script that runs; nothing in local storage; `noindex`; not in `sitemap.xml`.

## The line under the picture
8. Running pages: the still link, "Nguồn" / "Credits" / 「出典」, the download. Still pages: the way back and the download, no credit.
9. The credit goes to the Live part of the privacy page in the same language; the words are the approved ones; the MET Norway and CC BY 4.0 links open.
10. The Live page itself names no city, hour or weather, also not in its title, description or alt text.

## The weather
11. `/weather.json`: 200, only `t`, `sky`, `wind`; `t` within the last hour; `cache-control` public, max-age=600; no cookie; `?x=1` is a 404; POST is 405.
12. Network of a running page over ten minutes: pictures once, `/weather.json` once (again after half an hour), no request to any weather service, no referrer or cookie with the record.
13. With the browser's request blocking or rewriting, not on the server: no record (404), a record older than 3 hours, a broken one: each gives the plain day with no error shown.
14. The picture agrees with the record's sky (clear, cloudy, drizzle, rain), noted with the time.

## The still picture
15. From the keyboard: Tab to the link, Enter, and back.
16. On a narrow screen (about 375 wide) the still picture is framed as the running one; nothing moves or changes over two minutes.

## Not covered here
A phone and Safari in the hand, the long memory run, and Worker behaviour that has not happened yet (304, a failure, KV at night).
