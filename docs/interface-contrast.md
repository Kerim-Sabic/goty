# Mobile contrast and state cues · 1 January 2027

Run `node --no-warnings tests/interface-contrast.mjs 8599` from the project root. Use another numeric loopback port for a comparison. Open `index.html` in the printed directory. Select any ratio to see the corresponding screenshot. `text.tsv` lists sampled label positions. `review.json` includes RGB pairs, bounds and control states.

## Remaining observations

- **Two gold actions.** [Season](../src/Season.tsx) and the [guest shop](../src/StorefrontStage.tsx) both use gold for a selected category and the bottom action. The measured Season fills differ by just 1.01–1.04. Keep the primary action gold and use the outlined Crew selection treatment for categories. Compare `en-rewards.png`, `sr-mastery.png` and `sr-shop-achromatopsia.png`.
- **Scroll boundaries.** At 320 px, Solo campaign begins behind the Crew dock. It was fully reachable after scrolling (`sr-crew.png` → `sr-crew-more.png`). The horizontal game strip also shows partial artwork. No measured text line exceeded its horizontal bounds on 8599.
- **Disabled reminder.** The dashed outline and dim thumb now distinguish it from Reduced motion in `sr-calm-achromatopsia.png`. The label still gives no explicit reason for the disabled state. A short localized “Off in Calm” could make that dependency clearer.

## Changes measured in play

Start fresh, complete the introduction and two Endless To Scale rounds, then open Hero → Outfit chest. In 8594 the role crossed the moon. In 8599 [the name block](../src/Lodge.tsx) has shade extending to the artwork. The following values compare actual text against the background under it.

| Capture | Heading 8594 → 8599 | Name 8594 → 8599 |
| --- | ---: | ---: |
| `sr-chest.png` | 1.82 → 10.89 | 1.73 → 11.86 |
| `sr-prize.png` | 3.00 → 10.84 | 2.79 → 11.86 |
| `en-chest.png` | 1.53 → 8.83 | 2.24 → 9.42 |
| `en-prize.png` | 1.67 → 8.93 | 1.80 → 9.42 |

- In `sr-hero.png` the ready chest chevron switched to dark ink. Arrow against adjacent gold measured 1.05 at (285, 390) and (293, 390) on 8594, then 11.56 at (284, 379) and (276, 379) on 8599.
- In `sr-intro.png`, Лопта and Пип improved from 3.30 and 3.15 to 8.39 and 8.81 on 8597. [The footer fade](../src/ScaleView.tsx) retained those ratios in 8599 and softened the seam above the names. At x=289 the luminance jump from y=377 to 378 fell from 0.220 to 0.006.
- In `sr-play.png` the selected mode fill differs from the unused segment by only 1.54. On 8597 and 8599 the new [underline](../src/ArcadeHub.tsx) measured 11.73 against the unused segment and 7.61 against its own fill. It moved with Daily and remained visible in grayscale.
- In [Settings](../src/Shop.tsx), enable Calm. Comparing the disabled reminder thumb with the ordinary off thumb below it gave 2.03 on 8594 and 4.04 on 8599. The 8598 journey stopped on a render error toggling Calm. Both 8599 guests completed it.

On 8599, resource names across all six realms measured at least 9.77 and values at least 13.91. Enabled primary labels measured at least 11.56. The unavailable guest market action showed the 84-gold cost at 6.13 in Serbian and 6.28 in English. The dock marker remained above 10 in all four simulations.

## Method and limits

The original and intermediate runs on 8594 and 8597 covered 44 states each. The final 8599 run covered 46 states with 678 visible text runs, 668 fully visible and measured. Each run used Chromium taps at 320 × 568 Serbian large and 390 × 844 English, dark and light system preferences respectively. Each guest completed three rounds, opened one free chest and visited all six realms. The final run also inspected the initial guest shop screen. No injected saves, offer actions, transactions or external traffic.

Capture original, protanopia, deuteranopia, tritanopia and achromatopsia (grayscale) views through Chromium. Linearize sRGB and compute luminance with weights 0.2126, 0.7152 and 0.0722. Divide lighter luminance plus 0.05 by darker luminance plus 0.05. Values are ratios to 1. Control measurements use local pixel pairs.

For text, diagnostic black and white fills locate glyph cores. Keep pixels at least 93% of the strongest coverage in a label and compare painted pixels with the underlying scene captured with transparent text fill, retaining shadows. Report the lower tenth percentile from at least five samples. Exclude partial scroll rows from summaries. Art motion, rasterization, time of day and item selection can change results. This is a visual review, with no compliance claim, physical display testing or player study.

## Compact season progress · January 1

On the revised Season page, the Serbian large-text label “Ниво 2 од 40” fell across a pale patch of the sky. The 320 × 568 screenshot measured 3.77 to 1, or 3.36 with the protanopia emulation. A dark inset under the level and dates raised the measurements to 7.58 and 6.66. Both samples have the same text box from (133, 118) to (306, 144). The two guests earned different XP.

Compare [before](../design-log/compass/season-label-before.png) and [after](../design-log/compass/season-label-after.png). The newer mint tab appears in both. Runs on ports 8691 and 8692 used `node tests/interface-contrast.mjs PORT` and the sampling method above. The latter recorded 709 text runs in 46 views. Among the 701 fully visible runs with enough sample pixels, none fell below 4.5 in standard colour. The separate Season checks covered 64 screens in Chromium and WebKit.
