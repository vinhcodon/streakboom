# The website

streakboom.com belongs to the website session: the app session does not edit `site/` or `scripts/site/` and tells it what changed through [`handoff/website-release-prompt.md`](handoff/website-release-prompt.md). This file is rewritten when the site changes (last checked 2026-12-27).

## What it is
Static pages with no framework, no bundler and no npm dependency, built by `node scripts/build-site.mjs` (Node 24) into `_site/`, served by **GitHub Pages** (ADR-0034) **behind Cloudflare's proxy** (a Transform Rule sets `cache-control: public, max-age=600, no-transform`, so Cloudflare adds no script of its own). Every fact is in the HTML. The only third-party scripts are the two approved measurement tools (ADR-0096, ADR-0118; switches in `scripts/site/catalog/measurement.json`):

- **Cloudflare Web Analytics**, mode `manual`: the build puts the tag in the page; it runs for every visitor.
- **Microsoft Clarity**: at once for visitors in Vietnam and Japan, for others after Accept, never with Do Not Track or Global Privacy Control, never on the Live pages. Known gap: no consent signal is sent for EEA, UK and Swiss visitors, so by [Microsoft's page](https://learn.microsoft.com/en-us/clarity/setup-and-installation/consent-mode) (updated 2025-12-05, enforced from 2025-10-31) Clarity sets no cookies for them; not tested by us.

| Pages (EN at the root, `/vi/`, `/ja/`) | Address |
|---|---|
| Home (install, promises, features, code signing policy, FAQ, newest update) | `/` |
| How it works | `/how-it-works/` |
| Live: a painted room with Peak, moving by Hanoi's hour and weather (ADR-0209) | `/live/` |
| Story of Peak in text, three chapters (ADR-0110; the Japanese is an AI translation) | `/story/`, `/story/chapter-2/`, `/story/chapter-3/` |
| Story as a comic, **Vietnamese only**, with a full-screen reader; the pictures are AI-made (ADR-0198) | `/vi/story/comic/`, `/vi/story/chapter-2/comic/`, `/vi/story/chapter-3/comic/` |
| Stickers: tap to copy, search, recent ones | `/stickers/` |
| Privacy | `/privacy/` |
| Changelog (English only) and its Atom feed | `/changelog/`, `/changelog.xml` |
| For crawlers | `404.html`, `sitemap.xml`, `robots.txt`, `llms.txt`, `llms-full.txt`, `downloads.json` |

The header menu is Live, Story, Stickers, Privacy; How it works and Install are reached from the home page and the footer. The Vietnamese and Japanese texts were written by an AI and have no native reader.

## Build and deploy
- `.github/workflows/pages.yml` runs on a push to `main` that touches the site's sources, **daily at 03:17 UTC** (the download counter) and by hand (`gh workflow run pages.yml --repo vinhcodon/streakboom`). It builds and checks first: **if one check fails nothing is deployed.** After the deploy a live check reads the pages as served.
- **A release redeploys the site** if `CHANGELOG.md` has its entry. The GitHub release must be published first, with the installer: the Download button is that file (ADR-0065). If the push came first, run the workflow again.
- **Download counter** (ADR-0052, ADR-0099): GitHub downloads of the installer, never installs or people; the previous ledger comes from the last run's artifact, else from the live site.
- **The checks** (`scripts/site/checks.mjs` and the tests `scripts/site/*.test.mjs`) hold the version, links, structured data, the privacy words against the switches, banned claims, the size budgets and the numbers of the README (265 hand-written lines and others). **If you change a sentence of the README that the build checks, tell the website session.**

## The two Workers
| Worker | What it does | Set-up and undo |
|---|---|---|
| `streakboom-weather`, at `/weather.json` | MET Norway's forecast for Hanoi, reduced to a few states, for the Live page. Switch: `catalog/weather.json` | [`weather-worker/README.md`](../scripts/site/weather-worker/README.md) |
| `streakboom-sticker-count`, on workers.dev | Counts sticker copies (ADR-0092), **on**. Switch: the address in `catalog/counting.json` | [`worker/README.md`](../scripts/site/worker/README.md) |

## Where to edit
- Words of the three languages: `site/strings.mjs` (the build fails on a missing or unused key); the comic's: `site/comic.mjs`; taglines: `scripts/site/taglines.mjs` (ADR-0104).
- Pages, crawler files and checks: `scripts/site/`; style: `site/style.css`; scripts: `site/*.js`.
- **Stickers** (ADR-0053, ADR-0073, ADR-0129): from `docs/plans/assets/stickers/set-v2/` and `docs/plans/assets/paws/set-duo-4/` with their manifests. Tags and search: `scripts/site/catalog/`; Peak's picks: `catalog/popular.json` (ADR-0084).
- **Peak on the pages** is the app's rig, turned into JavaScript in `site/peak/` at each build: the rig files may only use TypeScript that can be erased (`app/src/lib/rig.test.ts` checks it). The Live page has its own painter.

## Preview
- `node scripts/site-dev.mjs`, then `http://localhost:4173`: builds like the deploy, without the download counter or the release check.
- Live page at any hour or weather: `node scripts/site/live-preview.mjs`.
- Icons and share image: `http://localhost:4173/__gen`, Save all.

## Domain and search engines
- `streakboom.com`, registered at name.com; the records point to GitHub Pages and are proxied by Cloudflare. `www`, `http` and the old `vinhcodon.github.io/streakboom` redirect to it.
- After changing a share image or a title, Scrape Again in the Facebook Sharing Debugger.
- **IndexNow** (ADR-0124): a public key in `catalog/indexnow.json`; the workflow sends the sitemap's addresses after a push; a failure never fails the deploy. Cloudflare Crawler Hints is also on.
- The footer links the Facebook Page (ADR-0134); nothing of Facebook runs on the site.

## Numbers and plans
- A private dashboard (ADR-0120) reads CSV files from `node scripts/site/metrics.mjs`; how to fill them: [`metrics/README.md`](metrics/README.md).
- [`plans/website-seo-geo.md`](plans/website-seo-geo.md), [`plans/sticker-page-plan.md`](plans/sticker-page-plan.md); what is unchecked: [`plans/verification-debt.md`](plans/verification-debt.md).
