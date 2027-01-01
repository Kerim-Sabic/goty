# Touchdown · atlas-1

## Deal and replay

Use `atlasEdition.generate(seed,difficulty,locale,mode,variant?)` from [atlasEdition.ts](../packages/game-core/atlasEdition.ts) for this stamp. Omit the variant for worldwide play. The optional region must be preserved when regenerating a regional deal. Other strings select worldwide. Keep server competition worldwide unless the issued region can be replayed by every participant.

Use `isAtlasRound` to dispatch stamped rounds to `atlasPlace(round)` for the actual flag and `atlasCards(round,moves)` for collection. The guard checks the stamp only. Validate the regenerated ticket before scoring. Existing city card IDs remain shared by QID. Unstamped rounds continue through the original Touchdown plugin. Moves remain exactly `{lat,lon}`.

Each aligned block of consecutive seeds shuffles the selected deck once. Arbitrary random seeds can repeat. Locale and mode do not affect the result. The independent opening stream uses only the seed with longitude across 360° and latitude from −40° through 40°. It permits close starts and hidden targets. It offers no protection against inspecting client data.

| Variant | Easy | Medium | Hard |
| --- | ---: | ---: | ---: |
| africa | 10 | 10 | 10 |
| asia | 12 | 12 | 12 |
| europe | 13 | 13 | 13 |
| north-america | 6 | 6 | 7 |
| south-america | 7 | 7 | 7 |
| oceania | 4 | 4 | 3 |
| Worldwide | 52 | 52 | 52 |

Geographic groupings are editorial. Easter Island goes with Oceania and Istanbul uses the city point in Europe. Preserve record order, coordinates, tier and region for replay. Changes to those fields require a new edition.

## What the player sees

A tap recentres the globe. At zoom 4 and above, short drags use quarter gain and accessibility steps become finer. Shift plus an arrow nudges by 0.1° divided by zoom. On landing, the initial compass course from pin to flag appears in `atlas-bearing` alongside the localized target label. The arrow is omitted for coincident points, antipodes, a polar departure or distance rounding to zero. The course can change as the great circle bends. The fact in `atlas-discovery` appears only after the route completes.

An eligible Endless miss offers one practice drop from the original blind view. The first pin follows the globe. Continue sends the original coordinates even after improvement. Challenges, visits and archive views skip practice. Keep Calm and reduced-motion behavior inherited from Touchdown.

The score uses unrounded great-circle distance on a sphere of radius 6,371 km. The original exponential curve rounds to 100 near the pin, 51 at 1,000 km, 37 at 1,500 km and 0 beyond roughly 7,948 km. It rewards precise approaches and leaves distant misses tied. The distance and bearing still show how to improve. Large lakes and islands use a single representative point.

## Sources and checks

The [156 records](../content/touchdown/atlas/places.json) include 96 cities, 15 landmarks, 13 mountains, 11 lakes, 11 cultural sites and 10 islands. The cities retain the original [coordinates and Natural Earth comparison](../content/touchdown/LICENSE.md). Made with Natural Earth, [public domain](https://www.naturalearthdata.com/about/terms-of-use/).

[Wikidata structured data is CC0](https://www.wikidata.org/wiki/Wikidata:Licensing). Each source links to [P625](https://www.wikidata.org/wiki/Property:P625) on the named item. The 57 additional machine-read Earth claims match the recorded statement within 0.00000051° per axis. Three manually converted coordinates use property links in the statement field for [Sydney Opera House](https://www.wikidata.org/wiki/Q45178#P625), [Tasmania](https://www.wikidata.org/wiki/Q3593416#P625) and [Bora Bora](https://www.wikidata.org/wiki/Q183113#P625). Extra records have null comparisonKm because they lack a second dataset check. Decimal precision describes storage. Some source coordinates are approximate.

The four language versions use original short labels and fact templates. In factSource, P2044 means elevation, P2048 height, P2046 area, P2043 length, P4511 maximum depth and P1619 opening year on the indicated item. Measurements are rounded. The lat and lon references compare signed coordinates within one degree of another named point. Equator distances use the same spherical radius. No new artwork or network lookup is needed.

Run from the repository root.

```sh
node --max-old-space-size=256 --test --test-isolation=none --test-concurrency=1 tests/atlas-edition.test.mjs tests/touchdown.test.mjs tests/landing-lesson.test.mjs
```

Across seeds 0–5199, easy, medium and hard had 2,613, 2,610 and 2,616 hidden starts respectively. Every destination appeared on both sides. Tests pin the ordered geometry and sample openings, check localized comparisons, five landmark positions, scoring, replay and practice. The [integration checks](gameplay-editions.md) cover browser launches and local server results. Native gesture tests remain open.
