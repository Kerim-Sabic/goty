# The first screenful in landscape

At 568 × 234 CSS pixels an opening guess originally required scrolling past both objects. The island filled a taller canvas, and only four of sixteen words fitted in Lasso. Each pair below shows the full viewport with Serbian large text, captured directly from the local game. The Play pair uses WebKit and the other landscape pairs use Chromium. Each comparison uses the same guest action or challenge seed.

| Earlier | Revised |
| --- | --- |
| ![Only the tops of Pip and the football are visible](compare-before.png) | ![Pip, football, estimate and ruler with Lock](compare-after.png) |
| ![Partly cropped War map and no bottom navigation](island-before.png) | ![All fourteen score badges and four bottom tabs visible](island-after.png) |
| ![Only one complete row of words fits](lasso-before.png) | ![Four rows, rope supply and both actions together](lasso-after.png) |
| ![Only the preview fits before scrolling](play-before.png) | ![All eight games, the selected rule, mode controls and dock in view](play-after.png) |
| ![The score and choices are below the screen](result-before.png) | ![Score, progress, replay, share and the route home together](result-after.png) |
| ![Only the round badge fits](recover-before.png) | ![Daily recovery with Retry and Later](recover-after.png) |
| ![Neither collection is visible](unlocks-before.png) | ![Kiln Workshop and Winter Survey can both open below the score](unlocks-after.png) |

The last two comparisons use a local 11-round progression fixture and a real loopback Daily reply dropped after acceptance. Both captures show the same award. The game records one additional round on recovery.

## Keyboard focus in portrait

At 320 × 568 the game strip is wider than the screen. The player has moved focus to the final game using Tab. The selected game stays To Scale until activation.

| Chromium before | Chromium after |
| --- | --- |
| ![Only 12 pixels of the focused game button are visible](tab-before.png) | ![The complete Top That button is in view with focus](tab-after.png) |

## Reproduce the frames

- [First move](../../docs/scale-short.md) uses ports 8542 and 8548. Both subjects share a calibrated projection. [Wide-range practice](../../docs/sight-short.md) also checks decimal inputs, reset and zoom.
- [Island](../../docs/map-short.md) uses ports 8545 and 8551. Adjust once and lock, then let the capture ripple settle.
- [Lasso](../../docs/lasso-touch.md) uses ports 8542 and 8544. The opening arrangement is seed 194 in easy Endless.
- [Play](../../docs/play-short.md) uses ports 8551 and 8553. Open Play from the first island.
- [Results](../../docs/results-short.md) uses ports 8551 and 8554. In Top That seed 870, answer the first comparison correctly and the second incorrectly.
- [Recovery and wardrobe](../../docs/reward-short.md) uses ports 8553 and 8556. Lose the first successful Daily reply, reload, defer it and resume from Play.
- [Keyboard](../../docs/keyboard-journey.md) uses ports 8553 and 8555. The controller sequences use no programmatic focusing.

These comparisons concern browser layout. Native safe areas and hardware touch remain open.
