# Cluefall · Pictures and Quiz

Open Play → Options → Cluefall to enter Quiz. Select Pics to play the 14 illustrated riddles. Each deck remembers the question, clues and three-question score while this account stays in the app. Returning to a completed answer advances it once. Changing languages keeps a separate place. A reload clears the bookmarks. Direct seeded links still start at the requested picture deal and leave those bookmarks alone.

Choose one of four options or request another clue. A correct pick earns 100, 70 or 40 points according to the clue showing. A miss earns zero. The explanation and correct option appear immediately. After a second clue, the Clues button lets you read the clues already requested at no further cost. After a pick it reveals all three, the explanation and the source websites. New set clears the three-question total and continues through the same deck. Web shortcuts are 1–4 for choices, H for another clue, Enter to advance after review and Escape to exit. Focused buttons retain Enter activation.

## Editorial scope

The [original 36](../content/cluefall/questions.json), [food, sport and inventions](../content/cluefall/traditions.md), and [trees, minerals and rivers](../content/cluefall/nature.md) together give 72 answers, each with three progressively more concrete clues and a reveal in English, Bosnian, Croatian and Serbian Cyrillic. The 98 aliases include alternate titles, transliterations and scientific names. They are editorial metadata. Players choose named options, so spelling and alias matching never determine points.

The 101 source links (100 unique) are stored with the individual questions. Public references consulted 2027-01-01 include [NASA planet facts](https://science.nasa.gov/mercury/facts/), [UNESCO on Mostar](https://whc.unesco.org/en/list/946/), [San Diego Zoo](https://animals.sandiegozoo.org/animals/giraffe), [the Philharmonia](https://philharmonia.co.uk/resources/instruments/harp/), [the Egyptian Ministry of Tourism and Antiquities](https://egymonuments.gov.eg/monuments/the-great-pyramid/) and [MoMA](https://www.moma.org/collection/works/79802). Clues and explanations are original writing. Art questions use observations about works in museum collections. No source images, music or passages are bundled. Play requires no network requests for references.

## Deals and limits

Each twelve-question sweep visits all twelve subjects in shuffled order. Each subject independently deals its six answers without replacement. Adjacent sweeps avoid the same opening and preceding closing subject. Each set therefore covers three different subjects. The three alternatives come from the same subject, and their selection and display order use separate deterministic shuffles. Locales share the same deal. Twenty-four complete sets exhaust the first pass. The expanded quiz uses a new order. The picture deck is unchanged.

For seeds 0–255, all 180 possible unordered quartets appeared with each member correct at least once in the first 128 seeds. Remembering the most frequent answer per quartet from those first seeds gave 2,371 correct out of 9,216 on seeds 128–255 (25.7%). Across all 18,432 questions the correct slots occurred 4,586, 4,659, 4,585 and 4,602 times. This probes one shortcut. Players can still learn the clues and infer remaining answers near the end of a pass. A second full pass reuses the same questions.

## Reproduce

`node --max-old-space-size=256 --test --test-concurrency=1 tests/clue*.test.mjs`

24 tests passed. The in-memory React host exercises the actual component handlers with the real two decks, including stale callbacks, repeated keys, footer protection, switching mid-question, scoring and continuing across twenty-four sets per locale. It supplies 320×568 and short landscape dimensions with large text. It does not rasterize fonts, measure touch hit regions, verify device accessibility or exercise the Play route. Source URLs are checked structurally offline. No player difficulty study was conducted.

## Returning through Play

Run `node tests/arcade-choices.mjs 8751 all quiz chromium` and `node tests/arcade-choices.mjs 8751 all quiz webkit` against the private host, substituting its port. Both passed in all four languages at 320×568, 568×250, 390×844 and 640×320 respectively for SR, BS, EN and HR. The journey returns to the first clue, asks for the second, verifies that review hides the third and sources, reopens with 70 points available, answers, checks all three clues and the source, then returns at the next question with 70/300. Browser checks use isolated local guests. They do not establish hardware accessibility or difficulty.
