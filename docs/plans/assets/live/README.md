# What the Live page's art is made from (ADR-0209)

`node docs/plans/assets/live/make-live-art.mjs` rebuilds `site/assets/live/` and `site/live-light.js` from these files (Windows, headless Edge, no packages).

- `cloth/shot.html`: C5's accepted curtain: the layers and curves, and the still painting.
- `day/`: the day's paintings and masks (C5, day-11).
- `room.js`: C5's painter (day-15, with the air), copied as it is into `site/live-light.js`. Its first line still names the working folder it came from, `sketches-live/`, which is not in the repository; change the painter here.
