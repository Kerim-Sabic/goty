# Play controls

The Lockpick picker uses an original violet vault with five blank brass-framed drums. It contains no puzzle data. The icon shares the resource marks’ lazy in-memory cache and keeps the parent’s localized button name. Web uses an inline SVG. Native encodes a 180 px Skia raster on demand and falls back to the bundled games/locked picture if encoding fails.

## Local comparison

Run against an existing guest playtest host. GAME_URL accepts only HTTP at 127.0.0.1 with a numeric port. Each invocation uses Chromium and then WebKit.

```
node --no-warnings tests/play-controls.mjs --before
node --no-warnings tests/play-controls.mjs
```

The defaults are 8643 and 8648 respectively. Baseline mode logs layout findings and still fails incomplete runs. The strict check requires the inline vault, localized controls, 44 px targets, clear centerline samples near the top, middle and bottom, and at most 1 CSS px of vertical variation in the picker and launch positions. Screenshots, control bounds, event samples and timing files go under `.cache/quality/mesa/play-controls/<port>/`.

Each fresh guest finishes the introductory adjustment and enters Play. Only local GETs and the guest hello are allowed. This retains the room button without entering a room or sending a score. Blocked status reads cause an interruption warning. The probe dismisses it by touch to measure the unobstructed layout.

Chromium covers English standard and Serbian large at 320×568, 375×667, 390×844, 568×234, 1280×720, 1280×800 and 375 wide at 670, 740 and 810 high, plus Bosnian and Croatian large at 320×568. WebKit repeats both Serbian compact layouts and English 390×844 and 1280×800. Each profile checks eight selections by touch and samples after a browser frame and again after a delay. The fast sequence switches to four locks and enters First move once per browser and language at 320×568. Its intervals measure automated contacts, not perceived latency.

## Results

On 8643 the picker shifted up to 21 CSS px across game choices. On the English 1280×800 Chromium layout both To Scale practice links began at y610.8 below the fixed launch edge at y600. First move began at y589.8 and its center missed.

On 8648 all 24 profiles passed. In 432 snapshots the picker and launch positions stayed fixed within each profile. All 3,456 sampled controls passed. First move occupied y551–595 at English 1280×800 in both engines. Six fast sequences reached the opening choices with successive contacts 19–88 ms apart. See `8643/before/` and `8648/checked/` under the evidence directory.

On 8648 an undismissed connection notice could still obstruct the landscape picker and mode buttons. [The warning](play-interruption.md) now appears in the preview. On 8651 the 24 profiles passed again. An independent check sampled all 44 vertical pixels in the practice links and Launch in 288 cases across the two engines. The notice also passed with no dismissal in portrait and landscape. The probe checks launch and other practice targets by hit testing, enters only First move, and does not verify native raster output, screen readers or live modes.

## Two more practice entries

Set `GAME_URL` to the local build and run `node --no-warnings tests/play-controls.mjs --all`. The full matrix adds the localized practice labels and hit testing for Touchdown and Top That. Build 8687 passed all 24 Chromium and WebKit profiles with no vertical shift in the picker or launch action. [Keyboard return](practice-return.md), [Next flight](next-flight.md) and [Find the gap](top-gap.md) cover real entry, play and exit.
