# Touchdown and Top That offline

Run from the repository root with a fresh output directory.

```sh
node --max-old-space-size=256 creative/playable/build.mjs .cache/quality/nabke/pack06 touchdown top
node --max-old-space-size=256 tests/play-touchdown-top.mjs .cache/quality/nabke/pack06 --shots
```

Each HTML opens independently. The optional `--shots` flag saves PNGs under `.cache/quality/nabke/play-touchdown-top/`. Both pages use English Easy Endless rounds and keep state in memory. Reloading starts the same opening deal.

## Touchdown

Tap or drag anywhere on the map. Zoom about the pin with the buttons or +/−. With the map focused, use arrows to steer, Shift for fine aim and Enter to land. A canceled drag restores the last pin. **Try again** replays that start. **Next city** advances the seed, skipping an immediate repeat.

This untimed version uses the shipped 1024×512 equirectangular overview. It begins at the start returned by `touchdown.generate` for seed 13. The flag and shortest arc appear after commitment. `greatCircleKm` supplies the distance and the core validates and scores the unrounded coordinates. Kilometres are rounded only for display.

## Top That

Choose a pan or its named button, or use Left and Right. A correct pick earns 10 points. The winner stays with its value visible. **Next pair** advances only on request. A miss ends the run, and 100 takes ten correct picks. The core validates and scores completed runs. An early pick is accepted once and revealed after the core’s minimum elapsed time.

Seed 24 opens on US state area. Replays cycle through rounded atomic mass, presidential birth year (earlier wins), English Wikipedia views for 1–28 December 2026, then area again. The shipped panels, scope, value formatting, comparison and beam tilt come from `top.ts` and `topInsight.ts`.

## Verification

Build `.cache/quality/nabke/pack05/` used 357,556 bytes of dedicated WebP art across both pages. The HTML files include embedded assets, data and fonts. The two entry points passed strict TypeScript checking.

One offline Chromium page loaded only the two local HTML files. At 320×568, 390×844 and 568×250 the test measured 59 states, 118 header and heading instances and 252 control instances. It checked horizontal fit, 44 px minimum target boxes, visible centres, keyboard focus, touch cancellation, rapid input, normal and reduced motion, score and replay. Vertical scrolling is allowed.

- Seven landings included a touch drag to Cape Town (0 km displayed) and keyboard landings at Cape Town (3 km) and Auckland across the date line (1 km). All three scored 100. The farthest miss was 11,698 km for 0.
- Five Top That runs made 23 picks and finished at 100, 10, 50, 30 and 0 in seed order. The first correct comparison showed 10.
- The combined pack also passed WebKit opening, result, rotation, replay and reload. The detailed aiming and ladder checks above used Chromium. Physical devices and screen readers remain untested.
