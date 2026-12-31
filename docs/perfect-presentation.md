# Perfect practice • moving the tile

Keep the new presentation for ordinary Endless play, including Calm. A successful cut should depend on looking at the tile. Daily, War, Duel, rooms using Duel, archives, island visits and target challenges keep the original position. Old Endless links render the revised practice position for the same seed. Recorded moves still replay in canonical coordinates.

## How the control works

[The presentation helper](../packages/game-core/slicePresentation.ts) takes one repeatable offset per seed from `perfect-slate-v1`. For each axis, it computes the legal translation interval with 8% board padding, chooses a side of the interval and uses 25–100% of that half's travel. No resizing, rotation, drifting target or solution data. [Perfect](../src/Perfect.tsx) applies the same shift to the tile, material, halves, area labels and ideal line. A small shadow lifts the practice tile off the slate. Reduced motion keeps the pieces in place.

The pencil stays under the pointer. The client subtracts the offset only at release. If necessary it trims the segment along its line to the safe interior of the existing wire limits. This removes only empty margin. Clamping endpoint coordinates separately would rotate slanted cuts. No coordinate rounding is applied before [the existing evaluator](../packages/game-core/perfect.ts). Uncrossed, cancelled and very short strokes return to drawing. Tab focuses the slate. Arrows move, Shift reduces the step from 5% to 1%, Space starts or ends, Escape cancels.

## Paired evidence

Node 24.22.1 on 31 December 2026. The original 90.05 figure is a mean in points across the 628 slices in the first 1,024 medium Daily seeds starting 2026-12-31. That baseline still reproduces. The following comparison separately forces Slice first on 10,000 medium Endless seeds, integers 0–9,999. Every pair shares its exact shape and score function.

| Horizontal policy | Original mean | Practice mean |
|---|---:|---:|
| Board midpoint, committed cuts | 90.29 | 19.70 |
| Visible bounding-box midpoint | 74.323 | 74.323 |
| Visible polygon centroid | 94.325 | 94.325 |

The revised midpoint required 407 redraws. Counting those as zero for single-attempt analysis gives 18.899. The count at 80 or higher fell from 9,043 to 432. Vertical and diagonal blind cuts averaged 19.85 and 30.87 among committed cuts. Redraws cost nothing in the actual UI.

For centroid aiming, mean points by vertical distance from centre were 94.697 below 8% (3,474 boards), 94.413 at 8–16% (4,904), and 93.264 farther out (1,622). A simulated downward 3 px miss averaged 79.055 at 165 px and 87.779 at 295 px. These are geometry probes. Real finger accuracy is unknown. The supplied ideal line scored 100 on every board. All 5,794 clipped oblique strokes matched direct on-screen scoring. Minimum clearance was 8.00008% before separation.

## Reproduce

```sh
node --test tests/perfect.test.mjs tests/perfect-presentation.test.mjs
node tests/perfect-presentation-play.mjs
```

The browser script needs two isolated Expo web exports served locally. Set BEFORE and AFTER to loopback URLs ending in /, default ports 8350 and 8351. Captures go to `.cache/quality/mesa/slice/`. A and B show the same uncut seed, A-result and B-midpoint use identical screen input, B-result aims at the visible tile, and duel-result checks compatibility.

Chromium and WebKit passed 320×568 large Serbian with reduced motion, 390×844 English, 430×932 Bosnian and 1280×800 Croatian. The eight aimed cuts scored 88–98. Duel scores matched the respective original midpoint in every profile. Browser pointer rounding can change a score by a few points. The runs exercised fast taps, blur mid-stroke, retry, keyboard cancellation, fine stepping, percentage badge bounds and separation, and advancing to the next craft. Inspected comparisons showed the whole tile and both guides on the slate. A grazing cut on seed 4 can round to 100.0% and 0.0% in the existing one-decimal readout.

No server, ticket, scoring or serialization changes. Moving a picture does not prevent someone supplying known canonical coordinates. Native devices, assistive technology and human testing remain open.
