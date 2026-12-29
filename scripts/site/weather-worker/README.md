# The weather Worker of the Live page (ADR-0209)

`worker.mjs` reads MET Norway's forecast for Hanoi, keeps one record in Cloudflare KV and serves it at `https://streakboom.com/weather.json`:

```json
{"t":1798269300,"sky":"clear","wind":false}
```

`t` is the hour the forecast entry is for (seconds since 1970, UTC), `sky` is `clear`, `cloudy`, `drizzle` or `rain`, `wind` is true or false.

The file in this folder also writes `cloud` (per cent), `speed` (wind, m/s), `fog` (true or false) and `rain` (0 dry, 1 to 3; thunder counts as 3), all from the same answer of MET Norway (ADR-0214). **The Worker that is deployed can be an earlier file than this one:** a change is deployed only after its review, and after the words on the privacy page say what the file holds; the live code is then compared with the file by hash. No key, no secret, no `npm` package, nothing about a visitor. It is deployed and in use: the Live page asks for this file because `scripts/site/catalog/weather.json` says on, with the privacy words and the credit beside it. With the file off, the page asks for nothing.

## Who does what

The author signs in to Cloudflare. The steps below are done in the dashboard, by the author or by the coordinating session in the browser the author is signed in to. Nobody makes or reads an API token, no `wrangler login`, no password is typed by an assistant (ADR-0092 stays). Leave the Worker `streakboom-sticker-count` and every other site of the account alone.

## Set-up in the dashboard

The order matters: nothing may reach MET Norway before (a), and the route comes last. Menu names are as the coordinator saw them in the dashboard on 2026-12-26: *Compute* > *Workers & Pages* > the Worker, with the tabs *Domains* and *Settings* (*Bindings*, *Observability* > *Logs*, *Trigger events*); each change needs *Deploy* or *Save*. KV is under *Storage & databases*.

### a. MET Norway's terms

The author has read and accepted [their terms](https://api.met.no/doc/TermsOfService); their rule is that a person in authority does so before use. **Done: read and accepted by the author on 2026-12-26** (“Đã đọc, đồng ý”, passed on by the coordinator; their revision of 5 November 2026). One test request was sent earlier that day, before the acceptance. The requests name the site by its public address; that address leads to a public way to reach the project (GitHub issues, the Facebook page).

### b. The Worker, without any address

Check each step on screen before the next.

1. **KV namespace:** *Storage & databases* > KV > *Create a KV namespace*, name `streakboom-weather`.
2. **Worker:** *Compute* > *Workers & Pages* > *Create application* > *Start with Hello World!* > *Get started*, name `streakboom-weather`, *Deploy*.
3. **Other addresses off**, at once, while the Worker is still Hello World: in the *Domains* tab, disable workers.dev and the version (preview) URLs, if the dashboard allows it here.
4. **Logs off:** new Workers have observability on by default. Turn them off under *Settings* > *Observability* > *Logs*.
5. **Code:** open the Worker > *Edit Code*, replace everything with the whole of `worker.mjs`, then *Deploy*. The editor may say the deployment did not complete when it did: look at the *Deployments* tab before deploying again. Compare the live code's hash with the file's.
6. **Binding:** the Worker > *Settings* > *Bindings* > *Add binding* > *KV namespace*; variable name exactly `WEATHER`; namespace `streakboom-weather`; *Add binding*.

### c. What is there now

7. In the DNS of `streakboom.com`, the record of the site is *proxied* (orange cloud); a route does nothing without that. Write down what `https://streakboom.com/weather.json` answers now (status and body), and look at the routes the zone already has. If anything already answers or covers that address, **stop** and ask.

### d. The schedule

8. Check again that workers.dev and the version URLs are off. Then the Worker > *Settings* > *Trigger events* > add a cron trigger `7,37 * * * *` (not on the hour, as MET Norway asks). The free plan has 5 cron triggers for the account.
9. Wait up to about 45 minutes. In the KV namespace there must be three keys, `met-wait`, `met` and `hanoi`. If not, look at the cron events and stop.

### e. The route, last

10. Before the route: workers.dev and the version URLs are still off, and the values are fresh, not only there: in `hanoi`, `t` is within the hour; in `met`, `confirmed` is today (seconds since 1970). Then the Worker > *Domains* > add a *Route*; zone `streakboom.com`; route `https://streakboom.com/weather.json` exactly (no `*`). For the request limit choose **fail open**: when the day's request allowance is used up, the request goes on as if there were no Worker; this covers that allowance only, not an error in the code or a used-up KV allowance.
11. Write down what `/weather.json` answers now, beside what it answered before.

## Checks

- `https://streakboom.com/weather.json` shows a record; `t` is less than an hour old.
- The Worker's cron events show successful runs. A failed run means MET Norway answered badly or not at all, or KV could not be read.
- KV, keys `met-wait` and `met`: MET is asked again at the later of their `after` (three hours ahead or more). `met-wait` is written before a request, `met` after the answer, so that neither is written twice in the second KV allows. In `met`, `deprecated: true` means MET answered 203 and the address needs updating within about a month.
- `https://streakboom.com/`, `/vi/live/` and `/privacy/` look as before. `https://streakboom.com/weather.json?x=1` should not reach the Worker (a route without `*` does not match an address with a query; read from the documentation, not tried).

## How to undo all of it

1. Worker > *Domains*: remove the route. `/weather.json` should then answer as it did before step 10; a cached answer can outlive the removal by its cache time (10 minutes). The page shows the plain day.
2. Worker > *Settings* > *Trigger events*: delete the cron trigger.
3. Delete the Worker `streakboom-weather`, then the KV namespace `streakboom-weather`.

## The free plan (Cloudflare's pages, read 2026-12-26)

| What | Limit | We use | Page |
|---|---|---|---|
| Worker requests | 100,000 a day **for the whole account**, reset at midnight UTC; over it: error 1027, or with *fail open* the request passes by the Worker | about two an hour for each Live page left visible, one on arrival; a browser keeps the answer 10 minutes | [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) |
| CPU time | 10 ms a request or cron run | a few comparisons | same |
| Cron triggers | 5 an account | 1 | same |
| KV reads | 100,000 a day | one per request, three per cron run | [KV limits](https://developers.cloudflare.com/kv/platform/limits/) |
| KV writes | 1,000 a day, one a second to the same key | at most 40: `met-wait` 8, `met` 8, `hanoi` 24 | same |
| KV storage | 1 GB | a few KB | same |

**When an allowance is used up, the visitor sees the plain day and no error:** the page treats every answer but a fresh record as no news. The browser's console would show one failed request.

A `cache-control` header spares visits of the same browser, not the count for different people: the documentation does not say that an answer from Cloudflare's cache leaves the daily count alone, so this is not counted on.

## MET Norway

- **Why not Open-Meteo:** its free service counts promotional activities as commercial use, and this site promotes the app.
- **Licence and credit:** data under NLOD 2.0 and CC BY 4.0; before the weather is shown there is a visible neutral link under the picture to the Live part of the privacy page in the same language, which names and links MET Norway, links CC BY 4.0 and says that the forecast is adapted into states of a scene, with no hint that they endorse it (ADR-0209, point 9). No limit on commercial use on their licence page.
- **Their rules, as the code keeps them** ([terms](https://api.met.no/doc/TermsOfService)): the User-Agent is `streakboom.com https://streakboom.com/` (the author allowed the site's name and public address, nothing else); coordinates with four decimals; no request before `Expires`, and after every request, failed or not, none for at least three hours (so at most 8 a day), as they ask outside the Nordic area; `If-Modified-Since` sent back; a minute that is not on the hour; 203 marked; after 403 or 429 at least six hours, and longer when the server says so (`Retry-After`).
- **What it is:** a forecast by the hour, updated about every 6 hours outside the Nordic area, not an observation. It will sometimes be wrong. Wind is the 10-minute mean speed; no gust is read.
- **Reading it:** the entry of the present hour; rain or light rain from the symbol name or the amount of that hour; snow claims nothing. The sky is that of the hour, with no smoothing: it changes at most once an hour. A forecast MET has not confirmed for 12 hours makes no new record; the last one can still be shown until it is 3 hours old.
- **Known limit:** KV is eventually consistent (a write can take 60 seconds or more to be seen everywhere). With one run every 30 minutes this has no effect expected; two runs close together could read an old state.

## Not verified

Set up on 2026-12-26 by the coordinator: the live code matched this file by hash, logs, workers.dev and preview URLs off, binding `WEATHER`, cron saved; before that `/weather.json` answered 404 (from GitHub Pages) and the zone had no routes. First scheduled run 2026-12-26 16:07:22 Hanoi time: keys `hanoi` (`{"t":1798275600,"sky":"clear","wind":false}`), `met` (confirmed 1798276042, after exactly 3 h later, Last-Modified 09:02:49 GMT) and `met-wait`. Route `https://streakboom.com/weather.json` added about 16:11, fail open. Seen after: 200, `application/json`, 43 bytes, `cache-control: public, max-age=600, no-transform` (Cloudflare adds the last word), no cookie; `?x=1` goes to the origin (404); http redirects to https; POST 405; workers.dev 404; the other pages as before. Not seen yet: a 304, a failure, KV at night. One real request to MET Norway (from a home connection, 2026-12-26, before the author had accepted their terms) answered 200 in the shape the code expects, with `Expires` 28 minutes ahead and `Last-Modified`. A 304, 203, 403 and 429 have only been imitated. Calls from Workers share outgoing addresses with other people's Workers, so MET could throttle them; the record would then age and the page would go back to the plain day.
