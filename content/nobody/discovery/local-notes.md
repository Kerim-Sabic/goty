# Discoveries for local field answers

[local-notes.json](local-notes.json) adds 18 answer notes in English, Bosnian, Croatian and Serbian Cyrillic. Eight IDs come from [streets.json](streets.json) and ten from [waters.json](waters.json). The same sturgeon ID works for both egg layers and freshwater fish. Its note describes feeding, so it fits either question.

Each row uses the [highlights.json](highlights.json) structure. Look up the accepted pick’s `qid` and the round locale. A suggestion or pass has no accepted pick. No existing highlight ID recurs. [Question notes](windows.json) remain separate. The active roster excludes the historical dinosaur entry.

## Sources and scope

Checked the linked text on 2027-01-01. The table omits the common `wl:` prefix. Names of species in individual notes narrow a broad answer to one documented example. A spelling or alias alone cannot identify a species or product model.

| Answer | Evidence for the detail |
| --- | --- |
| `multimeter` | [Fluke 283 FC manual](https://media.fluke.com/f5644b72-0536-4766-9f46-b2c90167da8e_original%20file.pdf#page=27), July 2024, continuity test, figure 5. In this mode the meter can signal a closed circuit by sound. |
| `putty_knife` | [RS, blade types](https://uk.rs-online.com/web/c/hand-tools/knives-scissors-saws/putty-knives/). Flexibility suits spreading filler. A rigid edge can lift dried paint. |
| `chainsaw` | [Husqvarna Chainsaw Academy](https://chainsawacademy.husqvarna.com/wp-content/uploads/2019/08/FILING_THE_CHAIN.pdf#page=3), 2019, printed page 17. The difference in height between the gauge and the tooth tip limits the bite. |
| `rim_tape` | [Schwalbe, rim tape FAQ](https://www.schwalbetires.com/technology-faq/rim-tape/), first two answers. The tape shields an inner tube where spoke holes interrupt the rim. |
| `derailleur_hanger` | [Cannondale, hanger damage](https://support.cannondale.com/hc/en-150/articles/51666036290067-My-derailleur-hanger-is-bent-or-broken-What-now), updated 2026-05-29. A hanger can yield on impact to protect the frame. Protection varies by design and impact. |
| `steep_descent` | [UK Department for Transport, downhill warning](https://www.gov.uk/government/publications/know-your-traffic-signs/warning-signs), updated 2023-12-05. The 10 percent example is a fall of 1 metre per 10 horizontal metres. [Auto Klub, slope geometry](https://www.jutarnji.hr/autoklub/aktualno/jeste-li-znali-sto-znace-postoci-na-znaku-za-nagib-ceste-i-kako-ih-razumjeti-15502563), 2024-09-15, explains the horizontal distance. |
| `penalty_arc` | [IFAB Law 1](https://www.theifab.com/laws/latest/the-field-of-play/), sections 1.2 and 1.6. Both radii measure 9.15 metres. The penalty mark and the centre mark are the two centres. |
| `corner_arc` | [IFAB Law 17](https://www.theifab.com/laws/latest/the-corner-kick/), section 17.1. A corner kick puts the ball in play when it clearly moves, even inside the quarter circle. Recheck both football links when IFAB changes seasons. |
| `newt` | [Froglife, smooth newt](https://www.froglife.org/info-advice/amphibians-and-reptiles/smooth-newt/), spring breeding account. [Ozren amphibian survey, p. 4](https://npn.ba/wp-content/uploads/2024/12/Ozren_Herpetofauna.pdf#page=4) gives mali triton and vodenjak for the same species. The Bosnian fact follows the displayed Triton. [Zoo Zagreb, mali vodenjak](https://zoo.hr/mali-vodenjak-lissotriton-vulgaris/) confirms that the female wraps eggs individually in leaves. |
| `shark` | [Natural History Museum, shark reproduction](https://www.nhm.ac.uk/discover/do-sharks-lay-eggs.html), opening and live birth sections. Some species lay eggs, including the small-spotted catshark. Most species bear live young. |
| `chameleon` | [San Diego Zoo, eyesight](https://animals.sandiegozoo.org/animals/chameleon). The eyes can scan separately and then converge on one prey item. |
| `komodo_dragon` | [Smithsonian’s National Zoo, feeding](https://nationalzoo.si.edu/animals/komodo-dragon). Comparing scent samples at the two tongue tips helps locate food. |
| `pinca` | [HRT, Easter baking](https://glashrvatske.hrt.hr/hr/cro-gastro-kutak/uskrsno-blagovanje-uz-pincu-1895034), 2021-04-03. One custom left space for a decorated egg in the middle of the loaf. |
| `english_muffin` | [King Arthur Baking, splitting muffins](https://www.kingarthurbaking.com/blog/2013/01/23/english-muffins-splitting-image), 2013-01-23, final comparison of the fork and knife. Tearing opens up the uneven crumb. |
| `kaiser_roll` | [King Arthur Baking, shaping rolls](https://www.kingarthurbaking.com/recipes/kaiser-rolls-recipe), updated 2022-07-01, steps 4–5. This method lets stamped rolls rise with the patterned side underneath. |
| `sturgeon` | [NOAA Fisheries, SCUTES](https://www.fisheries.noaa.gov/new-england-mid-atlantic/endangered-species-conservation/scutes-student-resources), updated 2022-04-26, mouth and barbels. Atlantic sturgeon use four sensory barbels to find food. |
| `bitterling` | [Genetica, European bitterling](https://link.springer.com/article/10.1007/s10709-014-9761-x), 2014-03-28, introduction. The [University of Split overview](https://repozitorij.more.unist.hr/islandora/object/morest%3A108/datastream/PDF/view#page=4) also describes egg placement in a mussel’s gills under the local name gavčica. |
| `tilapia` | [FAO, Nile tilapia](https://www.fao.org/fishery/docs/CDrom/aquaculture/I1129m/file/en/en_niletilapia.htm), reproductive behaviour. After release, young fish can return to the female’s mouth when threatened. |

## Offline checks

The data check used the shipped matcher and scoring functions in [rare.ts](../../../packages/game-core/rare.ts). In Endless mode with `variant: 'field-3'`, pass each seed to `dealDiscovery` for each locale. For each selected answer in that prompt, use its localized display name with `discoveryResult` at index 0. Verify the returned pick ID and validate the same single answer at 4,000 ms with `discovery.validate` and `discovery.score`.

| Prompt | Easy seed | Hard seed | Selected answers |
| --- | ---: | ---: | ---: |
| workshop | 17 | 218 | 3 |
| bicycle | 53 | 12 | 2 |
| traffic_signs | 119 | 126 | 1 |
| stadium | 92 | 30 | 2 |
| egg_layers | 29 | 8 | 5 |
| breads | 23 | 83 | 3 |
| freshwater_fish | 24 | 143 | 3 |

All 152 submissions returned the expected pick and scored 100 minus the pick’s hands. A separate pass through `discoveryMatch` checked 840 combinations of prompt, locale and spelling, including aliases and inflected forms. The 72 sentences are NFC, distinct within each language and within the 76-character limit. The longest lines were 71 characters in English, 73 in Bosnian, 74 in Croatian and 71 in Serbian. These checks cover content and recognition only. UI integration and rendering remain separate.
