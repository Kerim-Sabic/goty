# Results → earned outfits

Run `node tests/earned-outfits.mjs --baseline` against the previous Results implementation on port 8409 and `node tests/earned-outfits.mjs` against the integrated app on port 8415. Both commands use fresh browser contexts. For a different local export set `GAME_URL` to a loopback URL ending in a slash. Optional filters are `ENGINE=chromium|webkit`, `PROFILE=sr|en` and `CASE` matching the first column below.

The test strips the local host's multiplayer opt-in meta tag in the test browser response, rejects other origins and blocks service workers, sockets and purchases. It uses the normal Play → To Scale → Endless → Play endless path. It opens Share locally and exits without exporting or sending anything.

## Boundaries

History is a fixture. It uses the production reward function for earlier rounds, including representative scores for other games. Lockpick discovery lists in the card fixtures come from seeded boards. Their validation and scoring run in the game core. Two or three historical Scale entries show the same pair, Pip and Football. The stored list uses legacy specimen IDs plus a second copy of Pip with the newer prefix. That duplicate must count only once.

| Case | Prior progress | Actual local submission | Expected new families |
| --- | --- | --- | --- |
| combined | 11 rounds, two high games, three games with 6/3/2 plays, 23 distinct cards | Abandon once, relaunch and score 70 | Meridian, Emberfall, Frostveil, Sunken Crown |
| harbor | 23 distinct cards, 12 prior rounds | Score 69, see Football again and add one mug | Sunken Crown |
| duplicate | 22 distinct cards, 23 raw entries | Same repeat and new mug | None |
| ridge | Three games played, two high games | Score 69 in the fourth game | Cloudbreak |
| eighth | Seven games played, zero high games | Score 69 in the eighth | Meridian |
| below | Two high games | Score 69 in the third | None |

The clock is fixed at launch, then advanced 1.5 seconds before Lock. The first path uses seed 76163917 after one abandoned session. The other paths use seed 2841883839. Both guesses use the initial ruler value. The script checks the actual stored settlement against the core score and expected progress delta. This is a reproducibility fixture, not a player skill measurement.

Each new control must have a usable centre, fit after scrolling, measure at least 44 × 44 CSS px within rounding tolerance and open the named family. Enter activates the focused award and the wardrobe Back button except for Emberfall, which exercises touch. Keyboard Back must restore focus to the originating award. The test checks the original score, awards, progression and footer boxes after returning. It equips the Ridge or Harbor mage when available. In the combined case it verifies the Harbor mage in the share card and checks that retry records exactly one additional round and no repeated collection.

## Evidence

Chromium and WebKit each ran Serbian at 320 × 568 with large text and reduced motion, plus English at 390 × 844 with normal motion. On 8409 the four baseline runs settled the combined score at 70 with no outfit controls. The initial 8411 implementation restored focus and retained the score, but the Harbor mage became the default knight in Share. At maximum scroll, light text crossed bright scenery. The compact view initially showed two collections without indicating that two more were below.

On 8415 all 24 scenarios passed. Across 28 wardrobe visits, 24 Enter returns restored focus to the originating control. Four touch returns succeeded. All four abandoned rounds left the save unchanged. All four retries added one history record without another award. All four local Share previews showed the correct mage, using a still for reduced motion and the cheer sheet otherwise. Play again retained its baseline box at (17,456) sized 286 × 64 in Serbian and (17,717) sized 356 × 64 in English. Four awards still require scrolling. A new count and arrow signal this, and a dark panel keeps the stats legible. At maximum scroll the medal can move above the viewport.

Inspect local proofs under `.cache/quality/mesa/earned/`.

- `8409/webkit-sr-combined.png` and `8415/webkit-sr-combined.png` show the initial result.
- `8411/chromium-sr-scrolled.png` and `8415/chromium-sr-combined-return-5.png` show the bottom of the award list.
- `8415/chromium-sr-combined-wardrobe-5.png` shows the earned family.
- `8411/chromium-en-share.png` and `8415/chromium-en-share.png` show the identity correction.
- `8415/webkit-sr-retry.png` shows the repeat result.

Only the historical progress is seeded into storage. The final rounds are played through the UI. These checks cover local guest To Scale results, browser keyboard focus and emulated touch. Native devices, external sharing, actual clip encoding, authenticated play and other games' settlement flows remain outside this test.
