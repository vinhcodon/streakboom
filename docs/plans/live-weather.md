# Live: Hanoi's time and weather (study, C6, 2026-12-26)

**Now (2026-12-26):** the Worker (`scripts/site/weather-worker/`) was set up the same day and runs; the page’s switch is off until publishing is ordered (ADR-0209). The study below is as written before that: the Worker was then not deployed and no account had been used. MET Norway was asked once, with the site's name as the author allowed; the author accepted their terms later that day (2026-12-26), after that request. The quotes of other sources below came through a summarising fetch.

## Recommendation
- **Source:** MET Norway alone (changed 2026-12-26 from Open-Meteo, whose free service counts promotional activities as commercial use; C1 read the terms). The price: an hourly forecast, updated a few times a day, sometimes wrong. Before that: The airport report would be truer, but its terms are not confirmed on its own pages (C1’s condition, c1-c6-live-19): the API page states no licence; weather.gov’s disclaimer calls NWS information public domain but does not name aviationweather.gov.
- **Schedule:** a Cloudflare Worker on a 30-minute cron writes one small file to KV and serves it as `/weather.json` on our own domain. Cost 0 on the free plan. It needs the author to set it up in the Cloudflare account; no key goes into the repository.
- **Not the Pages workflow:** our daily run set for 03:17 UTC actually started between 09:16 and 23:13 UTC in the last 12 runs. An hourly run would be late or dropped.

## Schedulers
| Way | Delay | If it fails | Cost and limits |
|---|---|---|---|
| Worker cron + KV (recommended) | at most the 30-minute step plus the report's age | the old file stays, the page drops it after 3 h | free: 100,000 requests a day, 5 cron triggers, 1,000 KV writes a day (we use 48) |
| Worker, fetch on request, cached | same, first visitor waits | same | free; each Cloudflare location fetches for itself |
| Pages workflow hourly | hours (measured above); GitHub says runs can be delayed or dropped, and are switched off after 60 quiet days | stale file | free for a public repository; redeploys the whole site every hour |

The Worker asks for itself, so the visitor's browser never contacts a weather service and nobody is asked where they are.

## Sources
| Source | What it is | Terms for us | Credit | Limits |
|---|---|---|---|---|
| METAR (aviationweather.gov) | observed at the airport, about 25 km north of the centre, roughly every 30 minutes (not verified for VVNB) | the API page states no licence; public domain **not confirmed** (its disclaimer page was not read) | none stated; we would name it | 100 requests a minute |
| Open-Meteo | model values in 15-minute steps, **not observations** | free service is for non-commercial use; "private or non-profit websites or apps that do not have subscriptions or advertising". We fit: free, MIT, no ads, no payments | CC BY 4.0, a link next to the data: "Weather data by Open-Meteo.com" | under 10,000 calls a day; no uptime promise |
| MET Norway | forecast, updated every 6 h outside the Nordic area; ask at most every 3 h | CC BY 4.0 / NLOD; needs an identifying User-Agent | "Data from MET Norway" | 20 requests a second |

MET Norway is too coarse for "it is raining now"; it is taken all the same, for the terms. The Open-Meteo row is kept as the study found it, and its "we fit" was wrong.

## The file
As built: `{"t":1798272000,"sky":"clear|cloudy|drizzle|rain","wind":false}`, see the Worker's README. The study's first idea, not built:

`{"t":"2026-12-26T05:00Z","cloud":0-4,"rain":0-3,"fog":0|1,"wind":m/s}`: cloud in eighths-groups (clear, few, scattered, broken, overcast), rain as none, light, medium, heavy. Missing or `t` older than 3 hours: a clear sky, and nothing on the page speaks of Hanoi's weather. No temperature, no place of the visitor.

## Sunrise and sunset
The NOAA approximation for 21.03 N, 105.85 E, from the date, no request: 14 lines, about 380 bytes gzipped. It gives 06:31 / 17:23 for 26 December and 05:16 / 18:40 for 21 June; checked on 2026-12-26 against gaisma.com (and sunrise-sunset.org for 26 December): four dates of the year (26 Dec, 26 Mar, 26 Jun, 26 Sep) agree within 1 minute (the three later dates are my reading of its rows "+3 months", "+6 months", "-3 months"; the page prints no dates on them). timeanddate.com refused the automated read.

## Order (C1, c1-c6-live-19; the author may change it)
1. Hanoi’s time first, no request. 2. Weather in the preview by hand only (`?weather=rain`). No Worker, account or weather call until the author orders it.

## Open for the author
1. Set up a Worker on the Cloudflare account (or keep the weather for later and ship the time first: the sun needs nothing).
2. The credit (the author decided nothing under the picture names the weather): proposed, a neutral link “Nguồn” under the picture to the privacy page’s Live part, which names and links MET Norway, links CC BY 4.0 and says the forecast is adapted into states of a scene; CC BY 4.0, section 3(a)(2), allows “any reasonable manner”, for example a link to a resource with the information.
