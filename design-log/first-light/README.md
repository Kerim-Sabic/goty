# From launch to the first grove

Pip now appears while the game downloads. The lock has a gold face and the ruler has a visible grip even if their textures fail. The island loads during the first puzzle. Navigation, scoring and the gesture remain the same.

| A fresh guest on Chromium | Stable a000455 | Revised build |
| --- | --- | --- |
| One second after opening | ![Blank page](before-one-second.png) | ![Pip and the loading message](after-one-second.png) |
| Objects ready | ![Dark lock label](before-opening.png) | ![Visible grip and raised gold lock](after-opening.png) |
| Entering the map | ![Map without terrain](before-arriving.png) | ![The new grove during the zoom](after-arriving.png) |

The paired captures used 390 × 844 CSS pixels, 8 Mbit/s down and 150 ms of configured latency. First content appeared at 14,000 ms and 184 ms respectively. Both objects and the enabled lock appeared at 14,732 and 5,836 ms. The gap between mounting the map and enabling all 14 plots fell from 1,267 to 125 ms in this run. The arrival screenshots sample a moving camera. Map tab art can finish after the labels.

## Recovery on a narrow screen

| Initial game script unavailable | Images withheld | Map controls with missing images |
| --- | --- | --- |
| ![Serbian retry](compact-retry.png) | ![Serbian ruler](compact-fallback.png) | ![Serbian arrows and map](compact-arrival.png) |

WebKit, 320 × 568 CSS pixels. Enter on the retry button opens the same destination. The lock still waits for both gameplay objects. [Cold launch protocol](../../docs/first-play.md) · [Response and recovery checks](../../tests/startup-play.mjs). Browser timings depend on hardware, cache state and load. These measurements cover the loopback playtest.
