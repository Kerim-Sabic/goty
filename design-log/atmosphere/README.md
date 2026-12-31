# Map entry and lighting · 31 December 2026

The following three strips each show 18 consecutive frames of a 25 fps Chromium session, read left to right. They use the same path from a newly opened market. Each recording has its own clock.

| Stage | Visible transition |
| --- | --- |
| [Before](frames-before.png) | Scores appeared over navy and then bare sky. |
| [Terrain warmed](frames-loaded.png) | Terrain arrived before score targets. On the first three map frames, the labels on the dock preceded their art. |
| [Terrain and dock warmed](frames-dock.png) | The first visible map frame includes the landscape and navigation. The gold action activates once plotting finishes. |

Across four separate instrumented entries the baseline exposed controls before drawing on 27 sampled frames. The replacement showed none. This measures submitted draws, with the video as a separate visual check. The first paint of the unprepared map can still show sky on a cold launch. [Reproduction and limits](../../docs/island-loading.md).

The [earlier](arrival-before.png) and [revised](arrival.png) arrival screenshots are settled views. They show the higher moon clearance and the change in tower placement. See all six realms across four times of day on [small screens](compact.png) and [desktop](desktop.png). The actual [sky test](../../tests/sky-cycle.mjs) captures 48 screens per browser with the same plot geometry. Source models and lighting are in the [art guide](../../docs/sky-cycle.md).
