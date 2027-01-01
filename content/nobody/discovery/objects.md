# Everyday and regional answers

[objects.json](objects.json) adds eight open questions with English, Bosnian, Croatian and Serbian Cyrillic labels. The lists are deliberately non-exhaustive. An unlisted reply may be valid.

## Coverage and provenance

Public references accessed 2027-01-01. The links below are starting points. Each question’s `source` array gives the fuller reading list. Sources establish examples and usage at family level. Translations, case forms and synonyms are editorial choices.

| Prompt | File rows | Answers after merge | Distinct folded keys | References |
| --- | ---: | ---: | ---: | --- |
| kitchen | 45 | 85 | 628 | [NDSU equipment guide](https://www.ndsu.edu/agriculture/extension/publications/kitchen-equipment-and-recipes), [Illinois Extension on air frying](https://extension.illinois.edu/blogs/simply-nutritious-quick-and-delicious/2019-03-15-new-way-fry) |
| instruments | 46 | 69 | 307 | [Philharmonia percussion](https://philharmonia.co.uk/resources/instruments/percussion/), [Philharmonia keyboards](https://philharmonia.co.uk/resources/instruments/keyboards/) |
| bosnian_kitchen | 27 | 27 | 272 | [Bošnjački institut vessels](https://www.bosnjackiinstitut.com/etnoloska-posudje), [Sarajevo coffee service](https://www.sarajevonavigator.ba/en/news/bosnian-coffee-is-a-backbone-of-social-life-230) |
| balkan_music | 30 | 30 | 170 | [Traditional wind instruments](https://ba.izzi.digital/DOS/38146/40092.html), [BHRT on saz](https://www.bhrt.ba/nusret-lipjanki%C4%87-%C4%8Duvar-tradicije-bosanskih-sazlija), [Hrvatska enciklopedija](https://enciklopedija.hr/clanak/glazbala) |
| workshop | 42 | 42 | 325 | [Utah workshop tools](https://schools.utah.gov/cte/_cte/manufacturing/CommonTools.pdf#page=1), [CCOHS wrenches](https://www.ccohs.ca/oshanswers/safety_haz/hand_tools/wrenches.html) |
| bicycle | 42 | 42 | 329 | [Trek owner manual](https://media.trekbikes.com/image/upload/TK_OwnersManual_EN_WEB_April2023.pdf#page=60), [Park Tool crank guide](https://www.parktool.com/en-us/blog/repair-help/how-to-remove-and-install-a-crank) |
| cake | 48 | 48 | 387 | [Chocolate cake](https://www.kingarthurbaking.com/recipes/chocolate-cake-recipe), [Banana cake](https://www.kingarthurbaking.com/recipes/rich-and-tender-banana-cake-recipe) |
| desserts | 43 | 43 | 252 | [Traditional Bosnian food](https://bastina.ba/wp-content/uploads/2016/03/sadrzaj_2017_20170316_2tradicija_Edina-Halilovi%C4%87-%C5%A0ari%C4%87-Tradicionalna-bosanska-hrana.pdf#page=9), [Croatian sweets](https://visitkastela.croatia.hr/hr-hr/hrana-i-pice/top-slastice-u-hrvatskoj), [Vojvodina gastronomy](https://vojvodina.travel/wp-content/uploads/2026/02/Gastronomska-Vojvodina-srpski.pdf#page=24) |

## Reading the catalog

Only kitchen and instruments inherit [the existing bank](../prompts.json). Start with all 64 and 45 answers respectively. Merge on question and qid, retaining all inherited names and aliases. The file extends 24 and 22 existing entries respectively and adds 21 and 24. Regional lists stand alone. Shared objects keep the same identity, so a frula works in both music questions. The bicycle fork and dining fork have different identities despite matching words.

Existing Q numbers come from the bank. `wl:` keys are local identifiers. Familiarity is a prompt-relative editorial estimate from 1 (unusual) through 2 (ordinary) to 3 (familiar). There are no traffic counts or scoring priors here.

Kitchen additions cover implements, appliances and vessels. A tablespoon means the utensil. Food belongs elsewhere. The inherited bank also includes peripheral items such as cabinets and napkins. Keep those historic responses separate from any decision to narrow the question. Regional prompts ask about use, without claiming exclusive origin. Cake includes fillings. Dessert examples span Bosnia and Herzegovina, Croatia and Serbia.

## Verification

Run `node --max-old-space-size=256 --test --experimental-test-isolation=none tests/discovery-objects.test.mjs` from the project root.

The test uses the shipped `foldNobody` and answer length limit with an additive reference index. It checks all labels, aliases and explicit forms, inherited identities, cross-list consistency, script, case, representative plurals and wrong-family examples. The 386 answer memberships include regional repeats. All 2,670 prompt-local keys have a single owner within their prompt. Accent folding can collapse distinct words, so the bowl uses qualified “bakrena ćasa” while “čaša” denotes a glass. Exact lookup cannot establish full dialect coverage, typo handling or runtime acceptance.
