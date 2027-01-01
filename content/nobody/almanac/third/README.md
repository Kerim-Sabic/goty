# Third Nobody packet

Dormant editorial candidate checked 2027-01-01 UTC. [Six cards](roster.json) add 42 distinct answers to the 50-card comparison pool. No estimates, dates or runtime imports. Tiers are editorial judgments.

## Membership and spelling

Membership comes from the sources below. For each answer, Wikidata’s public wbgetentities lookup returned the English sitelink and description. A separate English pageprops query on those article titles returned the same 42 Wikibase IDs and no disambiguation flags. No pageview collection. Article coverage outside English remains unmeasured.

| Card | Scope and acceptance |
|---|---|
| opera_voices | [Opera Philadelphia’s seven categories](https://www.operaphila.org/your-visit/opera-101/) include countertenor. The question specifies seven because some introductions group voices differently. Accept [alt](https://enciklopedija.hr/clanak/alt) for contralto and mezzo for mezzo-soprano. Hybrid ranges and techniques do not identify a single category. |
| living_bears | [International Association for Bear Research and Management](https://www.bearbiology.org/the-eight-bear-species/) lists all eight living species. Include scientific names. Grizzly and Kodiak bear identify brown bear. Black bear alone could mean either continent’s species. |
| china_tea | [UNESCO’s six Chinese processing categories](https://ich.unesco.org/RL/traditional-tea-processing-techniques-and-associated-social-practices-in-china-01884) distinguish black tea from microbially fermented dark tea. Accept hong cha for black and hei cha for dark. Avoid ambiguous red tea, scented blends and individual cultivars. |
| capital_sins | [Catechism §1866](https://www.vatican.va/content/catechism/en/part_three/section_one/chapter_one/article_8/v_the_proliferation_of_sin.html) fixes the seven Catholic terms. Use [Hubris](https://www.wikidata.org/wiki/Q735766) for excessive pride, [Greed](https://www.wikidata.org/wiki/Q12819497) for avarice and [Anger](https://www.wikidata.org/wiki/Q79871) for wrath. The English Haughtiness and Avarice pages redirect. Positive self-esteem is a different concept. |
| sea_turtles | [WWF’s seven living species](https://www.worldwildlife.org/resources/facts/infographic-sea-turtles/) with scientific names and [regional](https://www.enciklopedija.hr/clanak/karetna-zelva) [spellings](https://www.prva.rs/zivot/zanimljivosti/19628/samo-jedna-od-1000-dozivi-odraslo-doba-10-fascinantnih-cinjenica-o-morskim-kornjacama/vest). Require a species name. Ridley alone could mean either Kemp’s or olive ridley. Green turtle qualifies, a color alone does not. |
| osi_layers | [IBM’s OSI model](https://www.ibm.com/think/topics/osi-model) defines seven named layers. Accept layer names with or without the English suffix. A protocol, number or TCP/IP layer alone is insufficient. |

## Offline evidence

```sh
node --max-old-space-size=256 --test --experimental-test-isolation=none tests/almanac-third.test.mjs
```

The [test](../../../../tests/almanac-third.test.mjs) loads the exact matcher with an isolated bank. It checks 168 names and 188 aliases in each of EN, BS, HR and Cyrillic SR, uppercase and folded forms, negative examples, cross-question matches and identity collisions. Maximum lengths are 61 for prompts, 26 for names and 28 for aliases. Layout and native editorial sign-off remain open.

The simulation uses createAlmanac for 1,826 UTC dates from 2027-01-01 through 2031-12-31. Count each current slot once if its ID or family appeared on any of the preceding seven dates within the window. Apply the same rule to eligible answer memberships, regardless of reveal. Each day has two easy, two medium and one hard question, five distinct families and no shared answer ID. Only the first column is live logic.

| Metric | Stamped 44 | Candidate 50 | Candidate 56 |
|---|---:|---:|---:|
| Ordered sequence hash | 2911837580 | 2728761470 | 3124068338 |
| Repeated prompts / 9,130 | 1,867 (20.45%) | 753 (8.25%) | 468 (5.13%) |
| Easy / medium / hard repeats | 787 / 982 / 98 | 452 / 218 / 83 | 213 / 186 / 69 |
| Repeated families / 9,130 | 7,215 (79.03%) | 5,771 (63.21%) | 4,994 (54.70%) |
| Repeated eligible QIDs | 121,618 / 557,158 | 70,524 / 491,508 | 41,667 / 433,632 |
| First day with full coverage | 15 | 17 | 16 |
| Full rolling months of 30 days / 1,797 | 1,797 | 1,797 | 1,779 |

Each delta compares adding just that card to 50. The selector reshuffles the entire schedule, so effects do not add.

| Card | Tier | Uses in 56 | Prompt delta | Family delta |
|---|---|---:|---:|---:|
| opera_voices | Easy | 188 | −161 | −189 |
| living_bears | Easy | 189 | −136 | −173 |
| china_tea | Easy | 189 | −145 | −189 |
| capital_sins | Easy | 187 | −152 | −195 |
| sea_turtles | Medium | 201 | −24 | −136 |
| osi_layers | Hard | 163 | +4 | −105 |

OSI trades a small increase in exact repetition alone for a new hard subject. Tea exposes all five remaining answers after a hit. Larger independent families remain useful because almost every rolling month still exhausts the pool. No inference about human recall or scoring.
