# Nobody Said That · content snapshot

Use **prompts.json** alone in the app. This snapshot has 37 questions, 2,712 list memberships and 2,568 distinct Wikidata IDs. Counts include a country again when it belongs to a more specific question. Every question and display name is present in English, Bosnian, Croatian and Serbian Cyrillic.

**The prior measures relative Wikipedia traffic.** Higher means more viewed. There was no survey, so an audience count derived from these priors is a game simulation. Use the same release for everyone playing a given seed. The supporting files belong outside the app bundle.

## Coverage

The UTC window is **1–28 December 2026**, inclusive. The harvest date was **31 December 2026**. The table counts memberships with repeated IDs included.

| Language | All 28 days | 21–27 days | English fallback | Neutral |
|---|---:|---:|---:|---:|
| en | 2,711 | 0 | 0 | 1 |
| bs | 842 | 772 | 1,097 | 1 |
| hr | 1,360 | 760 | 591 | 1 |
| sr | 1,650 | 786 | 275 | 1 |

All 193 UN countries, 118 elements and 50 US states have usable local traffic in every edition. Bosnian has three local observations among 19 flightless birds and four among 64 kitchen answers. Small samples make ranks coarse. For the ice cream scoop (Q104554090) there was no article in any of the four editions, so all four fields are 0.5. A well-known answer can have a quiet page, especially if broader pages, synonyms or redirects attract readers.

**Five low-view picks** are Gabon among UN members, Lomé among capitals, North Dakota among US states, thulium among elements and Slovakia among EU members. Each is in the bottom quarter of its list in all four editions, with 28 observed days in each. See [examples.json](examples.json) for exact views, names, QIDs, priors and spelling fixtures. As a cross-check, Wikimedia's [per-article endpoint](https://doc.wikimedia.org/generated-data-platform/aqs/analytics-api/reference/page-views.html) returned the same four Gabon totals as the batch API on 31 December 2026 (47,460 / 18 / 168 / 191).

## How to read the evidence

[evidence.json](evidence.json) uses `[en, bs, hr, sr]` for every four-element array and every four-character prior status. A QID points to `https://www.wikidata.org/wiki/QID`. For example, [Q17592](https://www.wikidata.org/wiki/Q17592) is the common ostrich. Inspect the exact evidence revision at `https://www.wikidata.org/w/index.php?title=QID&oldid=REV`.

- `items[qid].rev` is the Wikidata revision from the entity batch. `page` holds the requested sitelink titles in each edition. A null title means no matching sitelink.
- `field` records the source of each display form. `wd` is the Wikidata label, `title` the sitelink title, `name:xx` a retained proper name from language xx and `editorial` an explicit local choice. An `:adapted` suffix records trimming a qualifier or converting Serbian Latin to Cyrillic. Editorial translations and transcriptions are game wording. They have not all had native-speaker review.
- `sum` is the sum of reported daily views. `days` is the corresponding count of numeric days. Null daily observations are excluded, while a measured zero is counted. A null sum means no observed day. Only results whose article page properties match the intended QID are usable.
- `lists[id][qid][0]` gives the prior status. **L** uses 28 local days, **P** uses 21–27 local days, **E** copies the same answer's English percentile within this list, **N** uses neutral 0.5. At least two eligible local items are needed. English also falls back to neutral if its own evidence is missing.
- `lists[id][qid][1]` has one code per alias, in order. **w** is a Wikidata alias, **l** a label, **p** a sitelink form, **e** editorial wording, **s** an element symbol (P246), **t** a Serbian Latin rendering and **d** a derived name form such as a surname. Label and title variants can omit disambiguators. Of 7,021 alias occurrences, 1,517 use the Wikidata alias field. Unfiltered aliases may be ambiguous or unrelated and are never copied wholesale.

For each list and language, compute a daily rate on the observed days for each eligible answer. Compare rates as exact fractions. Divide the number of strictly lower rates plus half the number of tied rates (including this item) by the eligible count. Round to six decimal places. Tied items get the same midpoint, and the least-viewed answer has a positive prior. Fallbacks do not alter the measured distribution. [check.py](check.py) separately recomputes all 10,848 priors by pairwise comparison.

## Answer scope and spelling

- `flightless` covers 19 living bird groups and species. Common and Somali ostriches are separate. “Ostrich” and “noj” select the common ostrich. Named penguins count under penguin, and kiwi species under kiwi. Extinct birds are outside the question. The kitchen and instrument sets also use curated vocabulary. These three sets have open-ended concepts, so valid real-world answers beyond this release can exist.
- `countries` uses the UN member roster. `capitals` accepts the seats associated via P36, including multiple seats or de facto seats where recorded. This is a dated collection of capital names. It makes no assertion on sovereignty or recognition of disputed boundaries. `croatia` covers the 20 counties and excludes the separately administered City of Zagreb. `brazil` asks for states and excludes the Federal District. `peace` asks for people only. The economics prompt explicitly names the memorial award.
- Match all four canonical strings and the optional aliases within the current list. The audit folds case, punctuation, Latin diacritics and Serbian Cyrillic. Examples include kašika, žlica and кашика for spoon. Normalized aliases that would identify two QIDs are discarded. Surnames can still be unhelpful outside their own category.
- Spelling fixtures distinguish stripping accents, transposition, insertion, deletion and substitution from an exact answer. A typed `Iran` must win over a near match for `Iraq`. A bare `Ira`, `Bush` or `Congo` should remain unresolved. Keep symbols and short words exact. If forgiving errors in longer answers, require a unique owner. The compiler stores no intentional misspellings as accepted answers.

## Sources and corrections

All links below were used for this **31 December 2026** snapshot. The machine-readable source identifiers and selection rules live in [catalog.py](catalog.py), [themes.py](themes.py) and [harvest.py](harvest.py). The question wording is original. No competitor question sets or Wikipedia prose are included.

- Wikidata [structured data licensing](https://www.wikidata.org/wiki/Wikidata:Licensing) (CC0), [query service](https://query.wikidata.org/) and [Wikibase API](https://www.mediawiki.org/wiki/Wikibase/API). Membership uses P297/P36 for states and seats, P31 for administrative types and IAU constellations, P1086/P246 for elements, P39 for US presidents and P166 plus human status for prizes. English title resolution for hand-selected concepts uses [page properties](https://www.mediawiki.org/wiki/API:Pageprops). Direct QIDs avoid broad redirects for rooster, drinking glass, coffee grinder and ice cream scoop.
- [UN member states](https://www.un.org/en/about-us/member-states), [UN geographic regions](https://unstats.un.org/unsd/methodology/m49/), [EU country profiles](https://european-union.europa.eu/principles-countries-history/eu-countries_en) and [Croatia's local administration register](https://mpudt.gov.hr/korisne-informacije/iz-djelokruga/lokalna-i-podrucna-regionalna-samouprava-24398/popis-zupanija-gradova-i-opcina-24402/24402?lang=hr). P463 alone omitted Denmark. The ISO roster excludes the island item for Cyprus. For playable names and articles, NL uses Q55 in place of the constitutional kingdom Q29999, Managua uses Q3274 for Q131546626 and the Balearics use Q5765 for Q107356467.
- [IAU constellations](https://iau.org/IAU/IAU/Astronomy-FAQs/Constellations.aspx) and [IUPAC periodic table](https://iupac.org/what-we-do/periodic-table-of-elements/). The IAU type query returned 87 items. [Aries](https://www.wikidata.org/wiki/Q10584) completes the 88.
- The [Nobel organization API](https://api.nobelprize.org/2.1/laureates?limit=1100) is a verification source for all six rosters. The compiler checks human recipients, includes [Peter Handke](https://www.nobelprize.org/prizes/literature/2019/summary/) and reconciles two differing QID references for Pierre Agostini and Mary Brunkow. The [API terms](https://www.nobelprize.org/about/terms-of-use-for-api-nobelprize-org-and-data-nobelprize-org/) apply to the locally cached input. No biographies or prize motivations are bundled.
- [Academy Awards Database](https://awardsdatabase.oscars.org/) and [98th ceremony](https://www.oscars.org/oscars/ceremonies/2026). The Academy's direct bulk page was unavailable to the collector. For the separate cross-check, David V. Lu's [compiled roster](https://github.com/DLu/oscar_data) supplies winner identifiers through ceremony 98, matched to P345. The audit excludes Q116730545 and Q136309992 and includes [Haing S. Ngor at ceremony 57](https://www.oscars.org/oscars/ceremonies/1985). The source TSV stays in the local cache.
- Flightlessness checks include [Cornell's ostrich taxonomy](https://www.birds.cornell.edu/clementschecklist/introduction/updateindex/overview-august-2015/2015-updates-corrections/), New Zealand Department of Conservation accounts for [weka](https://www.doc.govt.nz/nature/native-animals/birds/birds-a-z/weka/), [takahē](https://www.doc.govt.nz/nature/native-animals/birds/birds-a-z/takahe/), [kākāpō](https://www.doc.govt.nz/nature/native-animals/birds/birds-a-z/kakapo/) and [subantarctic teal](https://www.doc.govt.nz/nature/native-animals/birds/birds-a-z/subantarctic-teal/), [Galápagos Conservancy on cormorants](https://www.galapagos.org/newsroom/the-worlds-only-flightless-cormorant-is-endemic-to-the-galapagos/) and the [steamer duck study](https://pmc.ncbi.nlm.nih.gov/articles/PMC3350674/). See the [Smithsonian zodiac reference](https://postalmuseum.si.edu/exhibition/lunar-new-year-postage-stamps) for the lunar animal cycle.
- [PageViewInfo](https://www.mediawiki.org/wiki/Extension:PageViewInfo) on each Wikipedia and [Wikimedia's pageview definition](https://doc.wikimedia.org/generated-data-platform/aqs/analytics-api/concepts/page-views.html). These are title-level observations, subject to moves, gaps, editorial differences and news spikes.

## Check or refresh

From the repository root with Python 3.12, standard library only, no tokens or account needed. The first command works with just the checked-in source and output. The second additionally requires the original local cache.

```powershell
py -3.12 -B content/nobody/check.py
py -3.12 -B content/nobody/build.py --check
```

For a fresh collection, set `$end` to a recent complete UTC date. PageViewInfo exposes a rolling 60-day window. An old snapshot needs its retained cache. The following changes the generated content files only after the sources have been collected.

```powershell
$end = [DateTime]::UtcNow.AddDays(-3).ToString('yyyy-MM-dd')
py -3.12 -B content/nobody/harvest.py all --end $end
py -3.12 -B content/nobody/build.py --end $end
py -3.12 -B content/nobody/check.py --examples
py -3.12 -B content/nobody/check.py
```

Stop on errors. Inspect changed rosters, article mappings, corrections, sample picks and coverage before adopting a release. Set the default snapshot date in [harvest.py](harvest.py) and update these dated counts together. Edit [questions.tsv](questions.tsv) for prompts, [themes.py](themes.py) for curated entries, [serbian.py](serbian.py) for editorial transcriptions and [build.py](build.py) for name corrections or aliases. Rebuild after edits. Never hand-edit generated JSON.

The collector keeps inputs in `.cache/nobody/<end>/`. The request cache stores URL, retrieval timestamp and response. The two independent roster checks have separate compressed inputs. Reuse the same date to resume or add missing titles. Use a new end date to collect a new window. Follow [MediaWiki API etiquette](https://www.mediawiki.org/wiki/API:Etiquette). The collector uses a descriptive user agent, one in-flight request, up to 50 titles per batch, maxlag and backoff. The development cache contains 1,542 Wikimedia responses, including 1,283 server-requested continuations. Avoid unattended repeated refreshes. Verification does not use the network.
