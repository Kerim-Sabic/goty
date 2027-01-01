# Future Nobody questions

Dormant editorial packet checked 2027-01-01 UTC. Six new families, four medium prompts, one easy and one hard. The [roster](roster.json) contains names and identities only. Its traffic aggregate and proposed estimates live separately beside this file. This packet has no activation date and leaves the frozen 44-question edition intact.

## Membership and scope

Each source establishes a closed list. All 46 answer IDs were checked against individual Wikidata records via Special:EntityData, including the English sitelink and description. The ID on each row identifies the actual language, structure, deity, mechanism or person. No answer ID overlaps the active 44. Spelling variants share one identity within a question.

| ID | Tier | Answers | Five-year appearances | Editorial boundary |
|---|---|---:|---:|---|
| un_languages | Easy | 6 | 236 | [UN language training](https://languages.un.org/en/six-official-un-languages) lists the six official languages. Mandarin is accepted for Chinese here. Agency working languages can differ. |
| ancient_wonders | Medium | 7 | 214 | [World History Encyclopedia](https://www.worldhistory.org/The_Seven_Wonders/) and [Wikidata membership](https://www.wikidata.org/wiki/Q489772) give the conventional list including the lighthouse. Other ancient lists include Babylon’s walls. The question concerns the traditional names and makes no claim about the gardens’ location or survival. City names alone do not identify a structure. |
| hesiod_muses | Hard | 9 | 189 | [Hesiod, Theogony](https://www.theoi.com/Text/HesiodTheogony.html), lines 75–79, and [the nine Muses](https://www.wikidata.org/wiki/Q66016). Accept Cleio and Thaleia alongside Clio and Thalia. Naming the poet distinguishes other traditions. |
| simple_machines | Medium | 6 | 212 | [NASA classroom list](https://www.nasa.gov/wp-content/uploads/2022/06/simple_machines_classroom_connection_508.pdf), page 1. Wheel and axle count as one. Use the [screw mechanism](https://www.wikidata.org/wiki/Q764323). The prompt names the source because [other classifications](https://www.enciklopedija.hr/clanak/kosina) differ. |
| apollo_walkers | Medium | 12 | 212 | [NASA’s Moon Walkers](https://science.nasa.gov/moon/moon-walkers/) includes two walkers on each of Apollo 11, 12, 14, 15, 16 and 17. Orbit alone does not qualify. Accept distinctive surnames, including Serbian transcriptions. |
| henry_wives | Medium | 6 | 214 | [Historic Royal Palaces](https://www.hrp.org.uk/hampton-court-palace/history-and-stories/henry-viii-s-wives-six-queens-six-women/) in marriage order, cross-checked against [Henry VIII’s spouses](https://www.wikidata.org/wiki/Q38370). Require a distinctive name. Anne and Catherine each identify multiple people. |

## Reproduce offline

From the project root with Node 24 run

```sh
node --max-old-space-size=320 --test --experimental-test-isolation=none tests/almanac-next.test.mjs
```

The [regression](../../../../tests/almanac-next.test.mjs) pins the reviewed ID and name lists. A separate in-memory module instance exercises the actual exact-card matcher without inventing estimates. It checks 184 localized names and 230 aliases in each locale, including uppercase and folded input. Longest question, name and alias measured 61, 28 and 35 characters. These lengths do not prove layout fit.

The test independently schedules both catalogs with `createAlmanac` across 1,826 UTC dates from 2027-01-01 through 2031-12-31. The actual stamped sequence retains hash 2911837580. The hypothetical 50-card sequence gives 2728761470. Each day in both has five distinct questions, five distinct families and no repeated answer QID. Each current slot counts once if present on any of the prior seven dates. Eligible QID membership counts all alternatives, including those never shown.

| Seven-day exposure | Active 44 | Candidate 50 |
|---|---:|---:|
| Prompts | 1,867/9,130 (20.45%) | 753/9,130 (8.25%) |
| Medium prompts | 982/3,652 (26.89%) | 218/3,652 (5.97%) |
| Easy prompts | 787/3,652 | 452/3,652 |
| Hard prompts | 98/1,826 | 83/1,826 |
| Families | 7,215/9,130 (79.03%) | 5,771/9,130 (63.21%) |
| Eligible QIDs | 121,618/557,158 (21.83%) | 70,524/491,508 (14.35%) |

First full coverage moves from day 15 to day 17. All 1,797 rolling 30-day windows still exhaust both catalogs. The six-answer prompts necessarily show every remaining answer after a hit. Favor larger easy families next. Difficulty is editorial. The [aggregate check](../measure.py) ran with `--next` for the same 28-day window as the first packet. Complete, partial and fallback counts were EN 46/0/0, BS 15/20/11, HR 30/7/9, SR 37/7/2. Proposed estimates use reading traffic. Native-language and rendered review and a separate edition are still needed.
