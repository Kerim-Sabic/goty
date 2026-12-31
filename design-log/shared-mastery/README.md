# Where a Saturday flag goes

A victory belongs to the shared crew. Its Mastery mark stays in the player’s season. Opening the personal map should leave the player’s chosen crew, territory and supplies as they were.

## When the map resets first

| After reset, earlier version | After reset, corrected | Next reward season |
| --- | --- | --- |
| ![A qualifying teammate sees zero after the old map was cleared](reset-before.png) | ![The January 23 victory still counts on January 28](reset-after.png) | ![The new season starts with zero flags on February 11](pass-next.png) |

In both January views the teammate reached 2,443 XP with a score of 64 on the Daily. The new map starts with no active flags. The crew's January victory supplies the missing Mastery mark through February 10 UTC. The same zero on February 11 is correct because a new reward season has started. [Replay both calendars](../../docs/season-boundary-play.md).

## Switching maps

| Before · same win | Shared map · Greenfinches | Personal map after reload · Red Foxes |
| --- | --- | --- |
| ![No flag after a win](before.png) | ![One flag on the shared crew, solo goal empty](personal-shared.png) | ![Recorded mark with the different crew’s live count](personal-reload.png) |

The first build read the personal campaign even on the shared screen. The other two captures show the same Serbian player at 320 × 568 with large text. The Greenfinches won 43–25. On the personal map the Red Foxes have no flags. The card identifies the crew above its current count and explains when credit was recorded earlier. The solo alternative remains at zero on both maps.

| A teammate reaches tier 40 | A rival still has the rest of the season |
| --- | --- |
| ![The earlier crew victory credits when XP rises to 2,439](promoted-chromium-credited.png) | ![The losing crew has zero flags, with the seasonal label in Serbian](compact-loser-shared.png) |

The [browser check](../../docs/shared-mastery-play.md) uses two scripted players who consent to eight bot seats in a local match. Six profiles cover both sides of the tier gate, each at three checkpoints. Two more start six XP below the gate and play a Daily in the browser. A [fresh engine on the same database](../../tests/server-siege-queue.test.mjs) checks what all 15 players can read. These are seeded histories and simulated accounts. The capture date inside the game is 2 January 2027.
