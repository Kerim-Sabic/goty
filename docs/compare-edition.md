# Top That · compare-1

Five topics per run, two picks each. On pick two the winner stays on its side with its value visible. The new challenger is closer in the displayed units. Both a defence and an upset must be possible before dealing the opening. Then both cards change and neither value carries over.

Calendar questions reward the earlier year. The reveal orders the events, including the previous card after the rematch. Arrows show order only. Measurements reward the larger value. Both bars start at zero and use a common maximum, either the larger value or 100 g for moisture. The label compares the two observations as a multiple or percentage increase over the smaller one. The gap below gives the absolute difference. Tap the question's information button for the basis and publisher.

## Replay

Use `compareEdition.generate(seed,difficulty,locale,mode)` for the `compare-1` stamp. No separate variant. The generated `TopRound` also has `edition`, `version` and five `groups`. Each consecutive triple in `sequence` is left, right, then challenger. Use `compareTurns` for the ten pairs. The legacy `kind` is only a compatibility field. Keep unstamped tickets on `top`, `topTurns` and `topCards`.

`validate` and `score` rebuild the round. Moves are `{picks:[0,1,...]}` with left 0 and right 1. Each hit earns 10. Finish on the first miss or the tenth hit. Core minimum is 60 ms per pick. The server's existing 120 ms per pick floor is separate. `compareCards` awards unique revealed observations through the last played pair, including a miss.

Difficulty lowers the opening gap percentile within each topic. Later topics use progressively tighter overlapping bands. Years use absolute distance and quantities use gap divided by the larger value. The tighter second pair is guaranteed within each topic. These are numerical margins, not measured human success rates. Topics are shared across difficulty levels for a given seed and mode. A separate difficulty-seeded draw sets the winning side and whether the returning winner survives. Locales change labels only.

## Evidence and maintenance

The [source index](../content/top/compare-v1/sources.ts) gives each publisher, table, field and review rule. The [catalogue](../content/top/compare-v1/catalog.ts) holds prompts, definitions, group membership and minimum usable gaps. No live requests or wall clock enter replay.

| File | Scope | Observations |
| --- | --- | ---: |
| [Calendar](../content/top/compare-v1/calendar.ts) | [Film releases](https://www.loc.gov/programs/national-film-preservation-board/film-registry/complete-national-film-registry-listing), [tech debuts](https://www.computerhistory.org/timeline/graphics-games/) and [first Olympic hosts](https://www.olympedia.org/editions/results) | 112 |
| [Facts](../content/top/compare-v1/facts.ts) | [UN entry](https://www.un.org/en/about-us/growth-in-un-membership), [2020 US state populations](https://www2.census.gov/programs-surveys/decennial/2020/data/apportionment/apportionment-2020-table02.pdf), [atomic numbers](https://www.ciaaw.org/atomic-weights.htm), [gestation](https://agri.najah.edu/sites/default/files/Physiology%20of%20Reproduction%20%20and%20%20Artificial%20Insemination.pdf#page=46), [energy and water](https://www.fao.org/4/w0078e/w0078e11.htm) | 382 |
| [Measurements](../content/top/compare-v1/measures.ts) | [Planets](https://ssd.jpl.nasa.gov/planets/phys_par.html), [moons](https://ssd.jpl.nasa.gov/sats/phys_par/sep.html) and [architectural height](https://www.skyscrapercenter.com/buildings) | 55 |
| [Distances](../content/top/compare-v1/travel.ts) | 64 [city points](../content/touchdown/places.json), equator and five city origins. Great-circle km rounded to tens, excluding self | 379 |

The film-versus-tech panel reuses observations. The 928 total counts different measures of an entity separately. Food values describe equal edible portions in FAO annex 4. Animal ranges use rounded midpoints. Both are estimates. The dealer rejects ties and uses separation margins to avoid fragile calls.

Before reusing material in another edition, call `reviewsDue('YYYY-MM-DD')` with the proposed UTC publication day. Recheck each due source first. Building review starts 2027-07-01, astronomy and coordinates 2028-01-01, census 2031-01-01. Keep the 2020 census explicitly dated. Never expire a ticket, refresh a table in place or reorder a shipped bank. Publish corrected or newer facts under a new stamp.

## Reproduce

```sh
node --max-old-space-size=256 --no-warnings tests/compare-edition.test.mjs
```

Endless seeds 0–11999 on three difficulties produced 36,000 distinct sequences, 25,345 distinct unordered observation pairs and 89,991 upsets in 180,000 rematches. All 928 observations appeared. Across the same seeds, matching sides for easy/medium, medium/hard and hard/easy were 60,128, 60,110 and 59,908 of 120,000 respectively. Complete ten-side agreement occurred 15, 16 and 11 times out of 12,000.

For a manual check use medium Endless seed 137. Game Boy faces Xbox One, then Atari VCS. Seed 6 reaches Memento against iPad then Doom at picks seven and eight. Verify the date row adds the third event on rematch and both values disappear on a topic change.

The suite mounts the actual Top component with in-memory host views, including 48 complete paths over EN, BS, HR and Cyrillic SR, rapid input and a same-seed legacy swap. Browser layout, native rendering, screen reader output and player difficulty remain integration checks.
