# Everyday answers for three existing prompts

[trades.json](trades.json) contains additive memberships only. The original catalogue, its question order and scoring remain untouched. Import into a separate edition before using these in play. Familiarity is an editorial estimate from 1 (specialist) to 3 (widely familiar), with no survey or popularity claims.

## Evidence and boundaries

Each answer carries its own public source links. The entries use factual names, original translations and independently selected forms. No instructions, task descriptions, images or database extracts are reproduced. References support a specific use or occupation, not every regional spelling. Some pages belong to commercial publishers. Their products and marks are not required answers.

**Cake.** Count an ingredient of a documented cake, base or filling. Examples include [poppy seeds and vanilla sugar](https://www.oetker.hr/recepti/r/torta-od-maka-s-jogurtom), [yeast in a savarin](https://www.kingarthurbaking.com/recipes/yeasted-lemon-cake-recipe), [margarine in cream](https://www.oetker.hr/recepti/r/veganska-uskrsnja-torta), [biscuit crumbs and semolina](https://www.oetker.rs/recepti/r/kapri-torta-bez-pecenja) and [filo and rose water](https://www.bbcgoodfood.com/recipes/baklava-cake). Sprinkles go into the [batter](https://www.kingarthurbaking.com/recipes/white-velvet-cake-recipe). Generic cheese covers fresh curds, with separate matches for cream cheese, mascarpone and quark. Bare cherry means the fruit distinct from sour cherry. The wild cherry tree and the garden poppy are botanical answers, distinct from edible fruit and baking seeds. No matching food identity was found in the frozen roster. Unqualified cream and crust terms remain out, as do brand-specific guesses.

**Measuring jobs.** The profession needs a routine task using an instrument, measuring tool or dimensioned software. A profession may qualify through a common specialty. Engineer includes civil engineer as one answer. Painter means a building painter. The pharmacist case concerns compounding. These do not imply every practitioner performs the task daily. The welder has a distinct identity from the workshop welding machine. Mechanic belongs with the existing car mechanic. Broad descriptions such as scientist or technician remain unresolved.

| Occupation and evidence | Measurement in scope |
| --- | --- |
| [Architect](https://www.onetonline.org/link/summary/17-1011.00) | Scaled design drawings and CAD dimensions |
| [Engineer](https://www.onetonline.org/link/summary/17-2051.00) | Site levels and setting out in civil engineering |
| [Pharmacist](https://www.onetonline.org/link/summary/29-1051.00) · [Additional evidence](https://www.onetonline.org/search/task/compare/29-1051.00?d=1816) | Weighing and measuring ingredients in compounding |
| [Butcher](https://www.onetonline.org/link/summary/51-3021.00) | Weighing cuts |
| [Jeweler](https://www.onetonline.org/link/summary/51-9071.00) | Checking finished dimensions with precision instruments |
| [Dentist](https://www.onetonline.org/link/summary/29-1021.00) · [Additional evidence](https://www.nidcr.nih.gov/sites/default/files/2020-11/Periodontal-Gum-Disease.pdf#page=7) | Measuring gum pockets with a probe |
| [Astronomer](https://www.onetonline.org/link/summary/19-2011.00) | Telescope observations |
| [Physicist](https://www.onetonline.org/link/summary/19-2012.00) | Instrument readings in experimental physics |
| [Cartographer](https://www.onetonline.org/link/summary/17-1021.00) | Spatial measurements and map scale |
| [Upholsterer](https://www.onetonline.org/link/summary/51-6093.00) | Cover dimensions before cutting |
| [Watchmaker](https://www.onetonline.org/link/summary/49-9064.00) | Meter checks of timekeeping accuracy |
| [Welder](https://www.onetonline.org/link/summary/51-4121.00) | Checking workpiece dimensions |
| [Sheet metal worker](https://www.onetonline.org/link/summary/47-2211.00) | Panel layout and dimensions |
| [House painter](https://www.onetonline.org/link/summary/47-2141.00) · [Additional evidence](https://www.nidirect.gov.uk/articles/occupational-profile-painting-and-decorating) | Wall areas for material estimates |
| [Plasterer](https://occupational-maps.skillsengland.education.gov.uk/maps/occupation/OCC0096B) | Board measurements before trimming |
| [Pilot](https://www.onetonline.org/link/summary/53-2011.00) | Cockpit gauge readings |
| [Audiologist](https://www.onetonline.org/link/summary/29-1181.00) | Instrumented hearing tests |
| [Photographer](https://www.onetonline.org/link/summary/27-4021.00) | Light and distance measurements |
| [Carpet installer](https://www.onetonline.org/link/summary/47-2041.00) | Floor area and cutting lengths |
| [Quantity surveyor](https://www.rics.org/content/dam/ricsglobal/documents/standards/bim_for_cost_managers_1st_edition_rics.pdf#page=13) | Quantities taken from construction models |
| [Wood floor installer](https://skillsengland.education.gov.uk/apprenticeship-standards/st0504-v1-2?view=standard) · [Additional evidence](https://skillsengland.education.gov.uk/apprenticeships/st1498-v1-1?view=standard) | Setting out timber floor coverings |

**Kitchen.** Accept the [slow cooker](https://ask.fsis.usda.gov/article/What-ingredients-can-you-cook-in-a-slow-cooker), [insulated vessel](https://www.uaex.uada.edu/media-resources/news/2025/july/07-15-2025-BTS-packing-safe-lunches.aspx), [casserole dish](https://www.ndsu.edu/agriculture/extension/recipes/unstuffed-cabbage-casserole) and three [kitchen instruments](https://d54-h.tamu.edu/files/2023/11/2024-Food-Challenge-Rules-of-Play-Final-1.pdf#page=4). The typed term “thermos” maps to the generic vacuum flask. A measuring spoon is a calibrated portion tool. No knife subtypes, Dutch oven, whisk or new aliases for old entries are added.

## Verification

Run `node --max-old-space-size=256 tests/discovery-trades.test.mjs` against the frozen discovery bank. The test merges only in memory and checks the production recognizer in all four locales. It checks both the new spellings and the preservation of verified original answers. The English examples and inflections are finite. This is not a general grammar or a source-availability test.

A separate replay of the spoken review’s false-reject rows counted the following newly verified inputs. Repeated inputs across locales count separately. These are examples from a targeted list of misses, not a population estimate.

| Prompt | Additions | Recovered rows | Rows checked |
| --- | ---: | ---: | ---: |
| cake | 23 | 40 | 48 |
| measuring_jobs | 21 | 35 | 46 |
| kitchen | 6 | 6 | 21 |
