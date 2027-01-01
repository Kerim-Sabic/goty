# Nobody Said That · Regional answers

Try **Play → Nobody Said That → Endless**. Fresh guest play and hosts advertising `hello.discoveryLocal` use `field-3` of `discovery-1`. Earlier hosts offering `hello.discoveryInstruments` use `field-2`. Hosts advertising only `hello.discoveryField` still use `field-1`. The same choice is kept through the reveal, Find three, replay and settlement. This does not change a past result, the shared Daily, duels, War, raids or older tickets.

## A round with Pip

Try the kitchen question in English with an empty player sample. **Spoon** gets 32. Ask Pip for a clue, then try **air fryer** for 54 and **džezva** for 84. The reveal names it *cezve* in English. Another spelling of the same vessel cannot take a second slot. Salt is an ingredient, while a salt shaker is equipment.

Each of the 66 questions has two clues in each language. A timed try lasts 20 seconds. In Calm you can take your time. Keep the best answer whenever you like. If the next answer scores lower or time runs out, you keep the higher score. **Finish & compare** closes the attempts and shows five alternatives. **Find three** then offers unscored practice with that same question.

The server checks the distinct identities, order and timing of each try. It recomputes the highest score and keeps the earliest answer on a tie. Only the first accepted identity contributes to later popularity estimates. Daily and competitive play retain one answer per prompt.

The [recall ratings](../packages/game-core/recallRatings.ts) cover 2,137 entries across 44 prompts. Editors rated how readily each answer might come to mind for its question. Where regional recall differs, there are separate English and shared Bosnian, Croatian and Serbian ratings. These are estimates. With no player sample, all 37 Easy prompts now offer at least six different scores in each language. The earlier version gave 19 of those prompts three scores or fewer.

## What a player can say

| Prompt | Example | What happens |
|---|---|---|
| Kitchen equipment | kuvalo, кувало, hvataljka, slow cooker | The game recognises the item directly. Food belongs on an ingredient question. |
| Cake ingredients | mak, квасац, pomorandža | Regional names and inflections count once for the ingredient. |
| Mountains in Bosnia and Herzegovina | Konjuh, Majevica, Javor | A mountain can share its name with a tree. The prompt determines which entity fits. |
| Balkan rivers | Ibar, Ибар, Timok, Zeta | The river has its own identity. The geographical limits are in the [selection notes](../content/nobody/discovery/basins.md). |
| Measuring occupations | pharmacist | The inventory includes jobs that use measuring instruments in routine work. |
| Musical instruments | bisernica | The game asks whether to count this as a tamburica. The player may decline and keep trying. |
| Workshop | multimeter, multimetrom, мултиметар | The same meter scores once in all four languages. |
| Physics laureates | Смит, Шмит | The first names Smith. The second names Schmidt. |
| Chemistry laureates | Smith, Smit, Смит | Choose George or Michael. Only the chosen full name is sent. |
| Elements | no, No | The lowercase word needs confirmation. The standard symbol counts directly for nobelium. |

A registered spelling, regional synonym or inflected form points to the same answer identity. The matcher retains the current prompt throughout resolution. It checks narrower terms against a reviewed parent relationship. The screen offers that parent explicitly. Only the confirmed name can earn its score. A related concept cannot claim a separate rarity bonus. For example, a saxophone subtype cannot qualify as a string instrument. Drum kit and drum set are excluded from the folk instrument prompt.

The [phrases](../content/nobody/discovery/phrases.md) supplement adds 140 prompt-specific readings. The [mountain and river](../content/nobody/discovery/basins.md) and [culinary and occupational](../content/nobody/discovery/trades.md) lists add 87 memberships. This first set has 3,732 answer memberships across 66 prompts. The [instrument supplement](../content/nobody/discovery/instrumentarium.md) adds 13 instruments in 25 eligible combinations, giving 3,757 memberships. The current instrument prompt accepts 85 answers. Strings accepts 39 and Balkan folk instruments accepts 35. The prompt can accept a qanun or lyre by name. A player who means a mountain dulcimer can give the qualified name. The original edition keeps 3,645. Those counts include an answer in each category where it is eligible.

Field 3 adds 101 memberships across eleven prompts, giving 3,858 total. [Kitchen tools](../content/nobody/discovery/cookware.json) include salt shakers, tea infusers, springform pans and cherry pitters. See [streets and workshops](../content/nobody/discovery/streets.md), [waters and bread](../content/nobody/discovery/waters.md) and [garden and trees](../content/nobody/discovery/herbarium.md). An animal must be capable of laying eggs today. The draft dinosaur row stays out. Shark qualifies because some species lay eggs. See [the Natural History Museum](https://www.nhm.ac.uk/discover/do-sharks-lay-eggs.html).

The [name check](../packages/game-core/awardNames.ts) preserves the difference between С and Ш in reviewed names. For a shared surname the player chooses a full name or edits the entry. An inferred name ending can prompt confirmation or block a misleading correction. Only a verified answer scores. Historical scoring stays fixed. A current client can ask which full name to send on an older ticket when both are valid under that ticket. See [the Nobel Prize record for Michael Smith](https://data.nobelprize.org/resource/laureate/279) and [the 2018 chemistry announcement](https://www.nobelprize.org/uploads/2018/09/SpeakersManuscript_Chemistry_2018.pdf).

[Eighteen short discoveries](../content/nobody/discovery/local-notes.md) follow specific answers in all four languages. A player who names a shark gets a note about which sharks actually lay eggs. There are 27 more sourced notes for [kitchen tools and instruments](../content/nobody/discovery/spotlight.json) and [regional answers](../content/nobody/discovery/local-spotlight.json). [Field relationships](../packages/game-core/fieldLexicon.ts) cite their evidence alongside the terms, including the [school's tambura classes](https://www.usbm.hr/index.php/programi/glazbeno-obrazovanje/tambure), [Yamaha's saxophones](https://www.yamaha.com/en/musical_instrument_guide/saxophone/structure/structure002.html) and [cookware guide](https://learn.surlatable.com/chefs-oven-vs-dutch-oven-whats-the-difference/). Ordinary recognition makes no network calls.

## Evidence and limits

The first regional regression suite checks 86,008 combinations of prompt, spelling and locale, plus 392 parent confirmations. The supplement verifies 1,080 further spelling and locale cases. It rebuilds old rounds separately. The server redeals using the issued variant and keeps existing identities in the same answer-count channel. Only identities in the selected roster contribute to its frozen estimate. The game never labels these estimates as survey percentages.

An exploratory set of spoken-answer examples compared the four recognisers on the same 6,234 inputs. Three desserts were relabelled as valid in both samples before counting. These are editorial judgments with deliberate edge cases, not a sample of players.

| Outcome | Original Discovery | Field 1 | Field 2 | Field 3 |
|---|---:|---:|---:|---:|
| Intended answers recognised directly | 1,487 | 1,609 | 1,627 | 1,734 |
| Intended answers offered for confirmation | 11 | 21 | 21 | 15 |
| Intended answers left unlisted | 417 | 285 | 267 | 166 |
| Other inputs accepted directly | 28 | 0 | 0 | 0 |
| Other inputs offered for confirmation | 9 | 28 | 28 | 28 |

All 28 remaining offers in the last row are lowercase chemical symbols across four locales. The [synthetic list](../tests/discovery-probes.json) and [comparison](../tools/discovery-probes.mjs) preserve those rows in the `original` counts. Labels describe the author’s intent. Editorial review is still needed to decide which guesses fit a prompt. An unlisted answer can be retried or flagged through the [review path](review-discovery.md). A timed question can still expire. No automatic credit, retroactive award or claim of exhaustive coverage follows from a flag.

### Removing repeated and conflicting examples

The comparison holds out a duplicated Bosnian *semafor* entry, two entries that disagree about *Velebit* as a mountain in Bosnia and Herzegovina and two that disagree about *tiramisu* in a regional dessert question. The clean set contains 1,912 proposed answers and 4,317 controls. Of the controls, 3,900 are short inputs tried on the same 25 prompts in all four languages.

| Vocabulary | Recognized | Confirmation | Unlisted | Controls accepted directly | Controls offered |
|---|---:|---:|---:|---:|---:|
| Original Discovery | 1,486 | 11 | 415 | 28 | 9 |
| Field 1 | 1,608 | 21 | 283 | 0 | 28 |
| Field 2 | 1,626 | 21 | 265 | 0 | 28 |
| Field 3 | 1,733 | 15 | 164 | 0 | 28 |

| Field 3 | Recognized | Confirmation | Unlisted |
|---|---:|---:|---:|
| English | 511 | 3 | 32 |
| Bosnian | 792 | 11 | 116 |
| Croatian | 200 | 0 | 7 |
| Serbian | 230 | 1 | 9 |

The inputs and topics differ across languages. A comparison of language quality would need matched sets and native review. These totals measure whether an input reached a match or an offer. The separate recognition tests verify identity for reviewed spellings. A control offer always needs confirmation. Before Field 3, the largest gaps by count were workshop tools (25), road signs (22) and stadium objects (22). Some are ambiguous or out of scope. The test corpus supplies no new scoring rules.

## Verify

```sh
node tools/discovery-probes.mjs
node tools/discovery-probes.mjs --gaps
node --test tests/discovery-probes.test.mjs tests/field-local.test.mjs tests/discovery-reports.test.mjs tests/review-discovery.test.mjs
node --max-old-space-size=256 --test --test-concurrency=1 tests/discovery-field.test.mjs tests/discovery-instrumentarium.test.mjs tests/current-editions.test.mjs
node --test tests/showtime.test.mjs tests/discovery-tries.test.mjs
node tests/three-shots-play.mjs 8764 both
node tests/rare-play.mjs 8764 both
node tests/find-three-play.mjs 8764 both
```

The browser checks expect the current web export on the given loopback port. They cover English, Bosnian, Croatian and Serbian in Chromium and WebKit.
