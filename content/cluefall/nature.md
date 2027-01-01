# Cluefall · Nature

The standalone [question bank](nature.json) adds three groups of six. Suggested topic labels follow the existing locale order.

| ID | English | Bosnian | Croatian | Serbian |
| --- | --- | --- | --- | --- |
| trees | Trees | Drveće | Drveće | Дрвеће |
| minerals | Minerals | Minerali | Minerali | Минерали |
| rivers | Rivers | Rijeke | Rijeke | Реке |

## Editorial checks

Each round stays within one topic. The first detail invites a guess. The three details together distinguish the subject from all five rivals. For example, the two prickly cases open to reveal either a glossy brown seed or triangular nuts. Two evergreen trees differ in how their needles grow. Two rivers pass Belgrade, so the deciding clues pair different cities.

The clues and explanations are original text. The links below record the factual basis of each card. No pictures, maps or source extracts are included.

| Answer | Evidence checked | Source |
| --- | --- | --- |
| Silver birch | Triangular toothed leaves, silver bark and dark diamond cracks. | [Woodland Trust](https://www.woodlandtrust.org.uk/trees-woods-and-wildlife/british-trees/a-z-of-british-trees/silver-birch/) |
| English oak | Clustered buds, lobed leaves and acorns on long stalks. | [Woodland Trust](https://www.woodlandtrust.org.uk/trees-woods-and-wildlife/british-trees/a-z-of-british-trees/english-oak/) |
| Horse chestnut | Sticky buds, divided leaves, glossy seeds and Balkan origins. | [Woodland Trust](https://www.woodlandtrust.org.uk/trees-woods-and-wildlife/british-trees/a-z-of-british-trees/horse-chestnut/) |
| European beech | Silky young leaves, smooth grey bark and three-sided nuts. | [Woodland Trust](https://www.woodlandtrust.org.uk/trees-woods-and-wildlife/british-trees/a-z-of-british-trees/common-beech/) |
| Scots pine | Upper bark, paired twisted needles and changes with age. | [Woodland Trust](https://www.woodlandtrust.org.uk/trees-woods-and-wildlife/british-trees/a-z-of-british-trees/scots-pine/) |
| European yew | Two rows of needles and a red aril around each seed. | [Woodland Trust](https://www.woodlandtrust.org.uk/trees-woods-and-wildlife/british-trees/a-z-of-british-trees/yew/) |
| Halite | Cubic cleavage, winter roads and sodium chloride. | [Geology.com](https://geology.com/minerals/halite.shtml) |
| Quartz | Shell-like fracture, glassmaking, amethyst and hardness 7. | [Geology.com](https://geology.com/minerals/quartz.shtml) |
| Gypsum | Water in the crystal, hardness 2, wallboard and soil use. | [Geology.com](https://geology.com/minerals/gypsum.shtml) |
| Diamond | Four cleavage directions, cutting and jewellery, hardness 10. | [Geology.com](https://geology.com/minerals/diamond.shtml) |
| Graphite | Dry lubrication, black streak and pencil cores. | [Geology.com](https://geology.com/minerals/graphite.shtml) |
| Pyrite | Dark streak, brittle brass-coloured crystals and iron sulfide. | [Geology.com](https://geology.com/minerals/pyrite.shtml) |
| Danube | Black Forest headwaters, four capitals and the Black Sea. | [Hrvatska enciklopedija](https://www.enciklopedija.hr/clanak/dunav) · [ICPDR](https://www.icpdr.org/danube-basin/danube-river-basin/danube-river-basin-overview-map) |
| Sava | Julian Alps, right tributaries and the route from Zagreb to Belgrade. | [Hrvatska enciklopedija](https://www.enciklopedija.hr/clanak/sava) |
| Drina | Upper valley, Foča, Višegrad and the Tara–Piva confluence. | [Hrvatska enciklopedija](https://www.enciklopedija.hr/clanak/drina-rijeka) |
| Neretva | Tributaries, delta, the bridge at Mostar and the coast near Ploče. | [Hrvatska enciklopedija](https://www.enciklopedija.hr/clanak/neretva) · [UNESCO](https://whc.unesco.org/en/list/946/) |
| Nile | Cataracts, the confluence at Khartoum and the delta north of Cairo. | [Hrvatska enciklopedija](https://www.enciklopedija.hr/clanak/nil) |
| Amazon | Rio Negro at Manaus, Atlantic outlet, discharge and tidal reach. | [Hrvatska enciklopedija](https://www.enciklopedija.hr/clanak/amazona) |

## Limits and reproduction

Tree traits describe typical specimens of the species identified by the scientific aliases. The clues are for recognition within these six choices. They give no advice about eating or handling specimens. Mineral hardness refers to scratch resistance. Colours and habits can vary. The river comparisons concern water discharge and geography, with no claims about disputed length records.

Run `node --max-old-space-size=256 tests/clue-nature.test.mjs` from the repository root. The test checks the original schema, names and aliases, scripts, lengths, unique clues and all 720 localized panels (18 × 10 × 4). Its identifying phrases catch swapped or ambiguous final clues within the set. The source review is editorial. The test does not fetch links, evaluate translation fluency or exercise the integrated dealer or layout. The longest clue has 45 characters and the longest explanation has 57.
