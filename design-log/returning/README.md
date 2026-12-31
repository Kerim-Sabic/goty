# Returning to Witlands

These captures compare the local archives at `07e7cce` and `0eccaa3`. Each browser started with a fresh guest. The test held the connection open while the game waited for the missing terrain.

| Earlier map | Retry after ten seconds | Same save after retry |
| --- | --- | --- |
| ![No action after twenty seconds](previous-island.png) | ![Reload island](retry-island.png) | ![All 14 plots and the original 62](returned-island.png) |

On Chromium at 390 × 844 the earlier map still showed empty sky after 20.30 seconds. The new loading message appeared after 515 ms. **Reload island** appeared 10.015 seconds after the map opened. The primary action stayed disabled until all 14 plots were ready. The original one-round history and 62-point score returned.

## Daily result in Serbian

| Earlier expired attempt | Expired before scoring | Scored before the reply was lost |
| --- | --- | --- |
| ![Misleading connection warning](previous-expiry.png) | ![Round expired with Back](after-expiry.png) | ![Restored result, 10 XP and one scout](returned-result.png) |

On WebKit at 320 × 568 with large text, the player made one wrong choice in Top That. An isolated host clock advanced past expiry. A first submission after expiry earns nothing and the player can go back. If the host already scored the choice at 300 ms, retry returns that original result once, including the zero score and participation reward.

[Map and download measurements](../../docs/return-play.md) · [Timing and expiry checks](../../docs/quick-turns.md) · [First launch](../first-light/README.md)
