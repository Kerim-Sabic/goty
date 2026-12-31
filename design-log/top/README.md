# Top That

Tap a medallion or the matching enamel card. The winner stays on the same side with its value exposed. Each challenger makes the absolute difference smaller. Every correct choice earns 10. A miss or the tenth choice ends the round. Review the facts for as long as you like, then advance.

## Production captures

| Capture | Viewport | Seed | Mode and language |
| --- | --- | --- | --- |
| [Pick](pick.png) and [reveal](reveal.png) | 390 × 844 | 25 | Endless, easy, English |
| [Long name](tiny.png) | 320 × 568 | 6695 | Endless, easy, Serbian Cyrillic, large type, calm |
| [Area](area.png) | 360 × 740 | 260 | War, hard, Bosnian, large type, reduced motion |
| [Birth year](birth.png) | 430 × 932 | 26 | Daily, medium, Croatian |

These are Chromium screenshots of the Expo web export. [Live local seed 25](http://localhost:8137/?game=top&seed=25&locale=en&mode=endless) opens with copper against helium. Pick copper, advance and check that the left pan retains copper at ≈64 Da. The shared shell handles direct links as challenges.

## Replay and collection

The named `top` plugin and `topCards(round,moves)` live in [top.ts](../../packages/game-core/top.ts). The server should regenerate a round from the issued seed, difficulty, locale and mode. Submit `{picks:[0,1,...]}` with 0 for left and 1 for right. Validation checks the frozen catalog version, sequence and terminal move. Elapsed time must be finite and at least 60 ms per choice in aggregate. There is no deadline or speed bonus. Atlas records only the revealed prefix, including both sides on a miss.

Generation works backwards from a close finish, rejects ties in the displayed values, keeps the language-independent pairing and limits consecutive wins to four. Birth years favor the earlier date. Other categories favor the larger quantity. The seed modulo four selects area, mass, birth or views. The catalog holds 370 candidates. A separate sample of 20,000 Endless runs encountered 364 of them. The constraints can exclude extreme outliers, so the catalog size is unsuitable as a collection target.

## Data checked 31 December 2026

[panels.json](../../content/top/panels.json) contains the game records. [sources.json](../../content/top/sources.json) maps each QID to its Wikidata revision and supporting values. For example, [copper, revision 2589931994](https://www.wikidata.org/w/index.php?title=Q753&oldid=2589931994) has the value 63.546. [Wikidata structured data](https://www.wikidata.org/wiki/Wikidata:Licensing) is CC0. Label provenance and editorial translations follow the [multilingual snapshot](../../content/nobody/README.md). Full native-speaker review remains open.

- **49 US states.** The answer uses the [2010 Census total area](https://www.census.gov/geographies/reference-files/2010/geo/state-area.html) in km², including water. The evidence retains [P2046](https://www.wikidata.org/wiki/Property:P2046) as a cross-check within 1%. Rhode Island did not pass the filter.
- **84 elements.** Evidence retains average atom masses from [P2067](https://www.wikidata.org/wiki/Property:P2067) in daltons and the corresponding [CIAAW abridged standard atomic weight](https://ciaaw.org/abridged-atomic-weights.htm). Require agreement within 0.08 and matching nearest integers, rounding half up. Differences use the displayed integers.
- **45 US presidents.** [P569](https://www.wikidata.org/wiki/Property:P569) dates checked by year and surname against [PresidentsUSA](https://www.presidentsusa.net/birth.html). No pair shares a birth year or matching monograms in any supported language.
- **192 country pages.** Every locale uses English Wikipedia article views for 1–28 December 2026 UTC. Evidence contains the article title. Sum and 28 observed daily counts are checked against [the dated snapshot](../../content/nobody/evidence.json) from [Wikimedia pageviews](https://www.mediawiki.org/wiki/Extension:PageViewInfo). No estimates or search volumes enter the comparisons. The Netherlands lacked an eligible code in the batch.

## Reproduction

Run from the project root. The [collector](../../content/top/collect.py) reuses cached read-only responses when present. Fresh [Wikidata query service](https://www.wikidata.org/wiki/Wikidata:SPARQL_query_service) responses can change. Check differences and bump the round version before shipping a modified panel.

```powershell
py -3.12 -B content/top/collect.py
node --test tests/top.test.mjs
npm.cmd run check
npm.cmd run build -- --output-dir .cache/top-play-qa/web-3 --max-workers 2
```

The collector reproduced both JSON files byte for byte from its dated cache. Five tests passed, including 10,000 solved boards across every locale, mode, difficulty and family. Playwright exercised the exported app in Chromium and WebKit with light and dark preferences. It checked the info dialog, card bounds, held values, scores, saved Atlas counts, first misses, perfect finishes and replay. Seed 299 also exercises a narrow Serbian line break.

[forge.py](../../art/top/forge.py) renders the original scales in four registered 768 × 768 passes using Blender Cycles. Run `blender --background --factory-startup --threads 4 --python-exit-code 1 --python art/top/forge.py -- top`. The beam turns about its central pin. Each chain counter-rotates at its own hinge. A Chromium sample of seed 25 reached −13.24° around 270 ms and settled at −11° with zero measured pan drift. Calm and reduced motion went straight to the settled angle.

Development and production Metro requests for the iOS and Android app bundles returned HTTP 200 and included Top. Physical devices, native haptics, live server replay and reward settlement were outside this verification.
