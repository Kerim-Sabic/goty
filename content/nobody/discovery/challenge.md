# Discovery challenge questions

Six independent cards for a future build. Each card has an embedded `field` with a member QID, four localized sentences and its own source. Use the card ID as its family. All 140 IDs are local concepts. No existing English answer or ID matched these concepts in the checked catalog. Familiarity is an editorial estimate on the existing three-step scale. No traffic counts, measured player difficulty or schedule changes are included.

## Scope and evidence

Public references checked 2027-01-01. [The data](challenge.json) includes the detailed source links by question. The questions, selection, regional variants and notes are original editorial work. No source prose or images are bundled.

| Family | Tier | Answers | Boundary and references |
| --- | --- | ---: | --- |
| SI derived units | Hard | 22 | Complete special names under [NIST SI definitions](https://www.nist.gov/pml/special-publication-330/sp-330-section-2) and [regional metrology terminology](https://files.met.gov.ba/public/00a698f7-b13a-4393-8764-202f82baf975.pdf#page=62). Names only because symbols depend on case. Kelvin is a base unit. The Celsius note compares intervals. |
| Amino acids | Hard | 20 | Conventional protein set in [NCBI Bookshelf](https://www.ncbi.nlm.nih.gov/books/NBK21121/) and [EMBL-EBI](https://www.ebi.ac.uk/training/online/courses/foundations-protein-structure/fundamentals-of-protein-composition/the-building-blocks-amino-acids/). Includes three-letter codes, aspartate and glutamate. Excludes single-letter guesses and special recoding cases. |
| Folk and social dances | Medium | 21 | [UNESCO regional dance records](https://ich.unesco.org/en/RL/nijemo-kolo-silent-circle-dance-of-the-dalmatian-hinterland-00359), [DanceSport](https://www.worlddancesport.org/Standard-Latin-10Dance) and historical dance manuals. Serbian kolo and Dalmatian nijemo kolo have separate entries. |
| Jewellery gems | Medium | 28 | [GIA gem guide](https://www.gia.edu/gem-encyclopedia) and [corundum varieties](https://www.gia.edu/sapphire-quality-factor). Includes pearl and amber. Natural zircon and cubic zirconia are distinct. |
| Chess openings | Hard | 25 | [Opening reference](https://www.chess.com/openings) and [Queen’s Gambit](https://www.chess.com/openings/Queens-Gambit). Includes regional names for the Spanish Game and British defence spellings. Bare Indian or gambit cannot select one line. |
| Painting movements | Medium | 24 | European painting from the Renaissance onward, including movements shared with other regions. See [art timeline](https://www.theartstory.org/section-movements-timeline.htm) and [Met Cubism collection](https://www.metmuseum.org/press-releases/cubism-the-leonard-lauder-collection-2014-exhibitions). Techniques and painters alone fall outside the question. |

The last four are bounded selections. Other valid names can still be absent. Keep the missing-answer review available. A close spelling alone never establishes membership.

## Offline check

```sh
node --max-old-space-size=256 --test --experimental-test-isolation=none tests/discovery-challenge.test.mjs
```

Four tests passed against the current matcher. The check combines the catalog and proposed cards for the known-word guard, then exercises 560 labels, 214 aliases and 143 forms in all locales, including distinct folded inputs. All 6,468 positive calls returned exactly the intended verified ID. The 42 negative fixtures across four locales produced no verified matches. Tests also check source shape, note membership, scripts and closed-set membership. Source interpretation, translation quality and player difficulty require editorial judgement. No live dealing or UI tested.
