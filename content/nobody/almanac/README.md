# Nobody Said That • first almanac roster

Checked 2027-01-01 UTC. Seven proposed cards, four easy and three medium. The 69 distinct answers share no Wikidata item with the frozen 37 prompts. Tier labels are editorial estimates. This file contains no priors and activates no content.

## Evidence and boundaries

The sources on each card establish membership. Each answer's `qid` identifies the object at `https://www.wikidata.org/wiki/{qid}`. Checked all 69 item records via Wikidata Special:EntityData against names, descriptions and context. Display names and prompts are editorial choices. Tests pin the ID-to-name mapping offline.

| Card | Source and decision |
| --- | --- |
| planets | [NASA](https://science.nasa.gov/solar-system/planets/) gives eight planets in solar order. Exclude dwarf planets. Shares astronomy with constellations. |
| weekdays | [Unicode CLDR 47](https://github.com/unicode-org/cldr/tree/release-47/common/main) Gregorian format wide names in en, bs, hr and sr. Includes both weekend days. Shares calendar with months. |
| chess_pieces | [FIDE Laws 2.2](https://handbook.fide.com/chapter/E012023) gives six kinds including pawns. Collapse colour and quantity. Allow familiar local names such as konj and pijun. Omit single-letter notation that varies by language. |
| rainbow_colours | [Met Office](https://weather.metoffice.gov.uk/learn-about/weather/optical-effects/rainbows) gives the traditional seven names. The question specifies that convention because real spectra are continuous. Keep indigo separate from blue and violet. |
| greek_letters | [Unicode 16](https://www.unicode.org/Public/16.0.0/ucd/UnicodeData.txt) U+03B1–03C9 checked against the [alphabet's 24 members](https://www.wikidata.org/wiki/Q8216). Both lowercase sigmas count once. Accept Greek glyphs and spoken names, including lamda and lambda. |
| si_base_units | [BIPM base unit table](https://www.bipm.org/en/measurement-units/si-base-units) gives seven units. Accept symbols under the game's case folding. This tests unit recognition, not notation case. Kilogram is the mass unit. |
| decathlon | [World Athletics](https://worldathletics.org/disciplines/combined-events/decathlon) gives ten events in order. Men's outdoor scope matters. Use [110 m hurdles](https://www.wikidata.org/wiki/Q170004) in place of generic hurdling listed by [the parent item](https://www.wikidata.org/wiki/Q184654). |

The easy cards offer familiar starting points. The medium cards reward remembering less obvious units, letters or field events. Roman numerals lean heavily on one-key answers. NATO code words introduce unrelated word senses into item-based traffic estimates. Western zodiac signs would add another sibling to an existing family. Those alternatives were deferred.

## Offline checks

Run `node --test tests/almanac-roster.test.mjs` with Node 24. The test checks the production matcher against this independent roster. It checks exact resolution in each locale, uppercase and folded forms, published item mappings, scope exclusions and a separate 44-card calendar. No server, traffic queries or scores are involved.

On 2027-01-01 all four tests passed. The longest question, canonical name and alias measured 54, 17 and 26 characters respectively. All 276 localized names and 173 alias entries matched exactly across four locales. For 2027 through 2031 inclusive, 1,826 UTC dates had five cards each with no same-day family or answer collision. Observed appearances were planets 241, weekdays 246, chess 261, rainbow 256, Greek 314, SI 309 and decathlon 310. These are candidate schedule counts only.

The legacy spelling heuristic treated 100 m hurdles as 110 m hurdles, 150 m, 500 m and 1000 m as 1500 m, and stigma as sigma. The seven new groups use reviewed aliases with case folding, punctuation checks for distances and transliteration. A different event or obsolete Greek symbol receives no credit.

## Estimates and independent checks

[Aggregate page counts](observations.json) cover 28 days ending 28 December 2026. They measure reading traffic. They do not measure a public vote. The existing rank calculation in [build.py](../build.py) produces the initial estimates in [cards.json](cards.json), including tied ranks and the English fallback when a locale has no observations. All 69 English pages have 28 days. Complete, partial and fallback counts were 26, 19, 24 in Bosnian, 59, 8, 2 in Croatian and 65, 3, 1 in Serbian. Native-language editorial review remains open.

From the game root, run `python -B content/nobody/almanac/measure.py` to rebuild the ranks in memory and compare with the frozen file. The optional `--cache DIRECTORY` checks the original series. The explicit `--fetch` uses [Wikimedia pageviews](https://doc.wikimedia.org/generated-data-platform/aqs/analytics-api/reference/page-views.html) and Wikidata with the serial collector. The optional `--create` can only write missing outputs. Use `--next` for the dormant second packet. The outputs stay separate.

The server uses the original lists for every unstamped ticket. Only a supported [Daily revision](../../../docs/daily-revision.md) can select these cards.
