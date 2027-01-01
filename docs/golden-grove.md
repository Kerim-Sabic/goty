# Golden Grove

After the twelfth outfit chest, open Hero and choose Golden Grove. The closest game comes first. Completing 12, 24 or 48 rounds in one game turns a pink petal gold and adds a jade inset. Five petals fill the flower on Petalreach. Progress already earned counts, even for a player who has finished enough rounds before opening that chest.

A specialist can grow three petals from one game. The other two can come from any of the seven remaining games. The [two-year economy study](economy-years.md) found that the last outfit chest could be the end of the collection after just 36 rounds. This adds a finite goal after it. Player enjoyment and return rates still need observation.

[Choose the nearest game](../design-log/golden-grove/en-choice.png) · [Earn a petal in short landscape](../design-log/golden-grove/bs-earned.png) · [Full flower](../design-log/golden-grove/sr-full.png) · [Bridge after reload](../design-log/golden-grove/hr-after-reload.png)

## What changes

- The twelfth outfit keeps its opening animation and Wear action. On the next visit, the flower replaces the empty chest. Each row launches a normal Endless game.
- A result links to the flower when that single newly recorded round earns a petal. Acknowledging the same receipt again cannot advance the count. Rounds that return directly to the map show their progress on Petalreach.
- The count comes from permanent per-game totals. The score can be zero. Practice without a recorded round, watching a reveal, visiting another player and replaying an archive have no effect. There is no new save field, fee, timer or inventory item.
- A completed bridge keeps its ornament on its chosen bank. The flower sits opposite the gift. The number, diamond insets and accessible labels convey progress independently of colour. Calm or reduced motion skips the entry movement.

## Checks

Run `node --test tests/grove.test.mjs` and `node tests/grove-play.mjs 8735` with a loopback export on the specified port. The Node checks use the existing round, chest and restore code. A fixed rotation of two, three, five or eight games first filled the flower on rounds 95, 71, 60 and 93 respectively. The same results held with zero and perfect scores. Restoring after 573 rounds kept progress from a game no longer in recent history.

The browser harness makes the first estimate, prepares the other 70 rounds and 11 opened chests with real reward functions, then reloads a local save. It taps through the last chest, wears the outfit, finds the closest game at 11/12, completes Top That and returns to the flower from the score or Hero. It checks the fifth petal after another reload. The harness fails if the first game sits under the map button, the award wraps out of its row or the flower intersects an installed koi. These fixtures accelerate play. They are not player telemetry.

Eight isolated Chromium and WebKit guests passed on export 8735. The four profiles were English 390 × 844, Serbian 320 × 568, Bosnian 568 × 234 and Croatian 640 × 320. Serbian and Bosnian used large text. The screenshots above are unedited Chromium captures. Native rendering, assistive technology and multi-device play remain unverified.
