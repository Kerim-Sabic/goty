# To Scale · sight-1

Local Endless uses this presentation for ordinary positive seeds. A challenge
must include game=scale, mode=endless and scaleRev=sight-1. Unversioned
challenges, seed zero, variants (including step boards), keyed tickets,
visits, archive, duel, Daily and war stay on the original path. Both the
screen and scorer are selected from the original ticket before React can
consume its key. Expedition uses its own ScaleView entry point.

## Control model

Only the displayed unit selects the logarithmic range and step.

| Unit | Low | High | Step |
| --- | ---: | ---: | ---: |
| cm | 5 | 320 | 0.25 |
| m | 1 | 512 | 0.01 |
| km | 100 | 6400 | 1 |

The reset position comes from seedFor('scale-practice-1',seed) in the inner
60% of log space. First contact leaves it alone. Drag a rail width to multiply
by high/low, or by two in Fine. Drag up or right on the scene to grow.
The camera scales both pieces together around a common floor. The Moon has
a separate reference portrait because the tower is smaller than a pixel.
A uniform seven-part audio grid follows the rail. There is no target snap,
sound, color or change of precision at the solution.

Use the minus and plus buttons or arrows for one step, Shift+arrow for ten.
On the focused rail, Page Up/Down move 100 steps, Home/End reach the limits,
F switches Fine, R resets the size and Enter locks. Web blur, visibility
change, lost capture, pointer cancellation or Escape roll back an active drag.

## Boundary and limits

Of 10,000 new starts, 6,703 fell outside the old answer-dependent interval.
Another 2,441 failed its tick spacing. The local adapter therefore checks
the generated comparison pair, mode, elapsed time, finite values and its own
unit lattice. It scores the actual submitted value through scaleScore.
No substituted guess, ranked validation change, server format change or
historical score migration. Never send a sight-1 move to the legacy server.
The current bridge chain and legacy slider retain their original biases.

The displayed unit, named object, eligible reference and art proportions
remain meaningful clues. Repeated objects can be memorized. Kilometres
identify the Moon outright. Public seeds and client data allow lookup.
Very large differences can make one silhouette tiny. The game still allows
an unchanged guess and rounds scores to whole points. 3.48 m for a 3.47 m
car earns 100 while the reveal reports the centimetre difference.

## Paired study

Run `node --test tests/scale-presentation.test.mjs` on Node 24.22.1.
Seeds are seedFor('sight-holdout-v1', i), i = 0 through 9999, easy Endless,
all 22 targets. A and B share each pair. These are control simulations,
with no human success rate implied. Each cell is mean points out of 100.

| Strategy | Original | sight-1 |
| --- | ---: | ---: |
| Leave start unchanged | 63.1649 | 17.1322 |
| Low endpoint | 0 | 2.1377 |
| 25% rail | 55.2510 | 11.6278 |
| 48% rail | 95.5837 | 18.0541 |
| 50% rail | 93.8364 | 19.2532 |
| High endpoint | 31.7328 | 3.6670 |

Fixed positions give the new player the ability to move from Home to the
specified fraction. A stationary tap anywhere in practice keeps the start.
48% yielded 5,428 full scores before and zero after. The best of 101
fixed fractions on this sample was 86% at 25.5676. The arithmetic midpoint
gave 26.6324. A relative +48% drag gave 11.5507 and two +10% drags 18.6743.

Truth-supplied benchmarks use a seeded uniform multiplicative error up to
25% (81.6856) or 5% (96.3949). Exact travel reached 100 on all 10,000.
Adding alternating ±2 px to the final coarse movement at 320 and 430 px
gave 92.1910 and 95.3868 respectively. Applying the same slip in Fine
from the exact estimate yielded 98.9965 and 99.2244.

## Browser reproduction

Serve the pre-change and revised Expo production exports on loopback ports
8350 and 8351 respectively, or set BEFORE and AFTER to loopback root URLs.
Run `node tests/scale-presentation-play.mjs`. Chromium and WebKit exercise
320×568 large Serbian, 390×844 English, 430×932 Bosnian and 1024×768 Croatian.
The test captures A, B and the near miss under .cache/quality/mesa/scale,
checks old links, stationary contact, drag cancellation, coarse and fine
travel, reset, both step buttons, keyboard lock and a clean expedition start.
Physical native gestures and screen readers need device testing.
