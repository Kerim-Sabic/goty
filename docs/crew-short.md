# Personal Crew and Lantern Fair in short landscape

Run from the project root against packaged local exports.

```powershell
$env:GAME_URL='http://127.0.0.1:8560/'
node --no-warnings tests/crew-short.mjs --before
# Set GAME_URL to the candidate port for the second run.
node --no-warnings tests/crew-short.mjs --strict
```

Chromium and WebKit each run Serbian large at 568×234 and English at 844×390. The test measures unassisted placement before centering offscreen targets with browser scrolling. It checks clipping parents and hit targets before sending touchscreen taps. This establishes reachability with scroll assistance. It does not test finger scrolling or physical devices.

- Fresh guests complete the introduction on the connected host. Choose both map sizes and Red Foxes. Inspect the disabled Watchtower and Market offers, visit the locked Fair and return to the island. Reopen Crew, join Red Foxes locally and revisit Crew from the territory map. Verify the saved rounds, history length, XP and solo scout. The new crew map has its own scouts.
- The separate personal fixture follows [lantern-personal](../tests/lantern-personal.mjs). The browser omits the local multiplayer marker and loads a fixed-clock save built with world functions. No gameplay requests leave that context. Check the three-building Fair, cancel a review, authorize one local light and verify one decoration and one 50-gold debit. No real transactions.

## 8560 findings

Both browsers opened Crew in a 568 px high field. At 234 px, only 16 px of the map size buttons were visible. At 390 px, the banners fit but Join started at y=377. Both heights hid the dock. Scrolling revealed the Market price of 84 gold. The zero-gold guest could not buy it.

The short Serbian Fair hid the three-building requirement. In the built case the sheet ran from y=−99 to 334. Back and Light were outside the viewport with no scrolling parent. A backdrop tap still closed the sheet. At 390 px, Cancel lost 18 px at the bottom but remained tappable. Cancel preserved all 108 gold. One light left 58.

The script prints a unique evidence directory under `.cache/quality/nabke/crew-short/`. Baseline mode records placement problems and explicitly handles the unreachable Serbian review by checking that no gold moved. Strict mode fails on these observations. Both fail on incomplete cases, unexpected writes or inconsistent saved progress.

## Split layout, 1 January 2027

On 8565, run `--strict` and then `--strict --languages` to add Bosnian and Croatian large text at 550 × 234. Both browsers passed all 16 cases. The left pane keeps the intended crew or building in view while the right pane scrolls. The dock remains outside both. A first pass had still clipped the two-line Join button in Serbian.

All eight new players could see all six banners after opening the larger board, then chose Red Foxes on the smaller board. The Watchtower and Market costs were visible and disabled. All eight personal campaign fixtures kept the same confirmation through rotation to portrait and back. Cancelling kept 108 gold. A separate confirmation left 58 and added one light. No other progress changed.

The Fair uses the actual window height even when the underlying playfield scrolls. The Cancel action occupies the review button’s previous area. Confirmation stays in a different position and remains disabled for the first 380 ms. [Shared Fair checks](lantern-fair-play.md) independently verified seven lights for 350 gold and a single accepted contribution when two seats competed for 52 gold. The small-screen cases above use personal maps.
