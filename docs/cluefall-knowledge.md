# Cluefall · Pictures and Quiz

Use `<Cluefall seed={seed} locale={locale} onExit={onExit} initialDeck="knowledge" />` from Play. Omitting the optional prop keeps the original 14-picture opening and deal. The two selectors are always available. Each deck holds its own current question, clue, pick and set total while mounted. A new seed, changed launch deck or remount starts over. Nothing is saved or submitted.

Choose one of four options or request another clue. A correct pick earns 100, 70 or 40 points according to the clue showing. A miss earns zero. The explanation and correct option appear immediately. New set clears the three-question total and continues through the same deck. Web shortcuts are 1–4 for choices, H for another clue, Enter to advance after review and Escape to exit. Focused buttons retain Enter activation.

## Editorial scope

The [question catalog](../content/cluefall/questions.json) has 36 answers, each with three progressively more concrete clues and a reveal in English, Bosnian, Croatian and Serbian Cyrillic. The 61 aliases include alternate titles, transliterations and scientific names. They are editorial metadata. Players choose named options, so spelling and alias matching never determine points.

The 54 source links are stored with the individual questions. Public references consulted 2027-01-01 include [NASA planet facts](https://science.nasa.gov/mercury/facts/), [UNESCO on Mostar](https://whc.unesco.org/en/list/946/), [San Diego Zoo](https://animals.sandiegozoo.org/animals/giraffe), [the Philharmonia](https://philharmonia.co.uk/resources/instruments/harp/), [the Egyptian Ministry of Tourism and Antiquities](https://egymonuments.gov.eg/monuments/the-great-pyramid/) and [MoMA](https://www.moma.org/collection/works/79802). Clues and explanations are original writing. Art questions use observations about works in museum collections. No source images, music or passages are bundled. Play requires no network requests for references.

## Deals and limits

Each six-question sweep visits all six subjects in shuffled order. Each subject independently deals its six answers without replacement. Adjacent sweeps avoid the same opening and preceding closing subject. Each set therefore covers three different subjects. The three alternatives come from the same subject, and their selection and display order use separate deterministic shuffles. Locales share the same deal. The catalog order is part of the quiz seed contract.

For seeds 0–255, all 90 possible unordered quartets appeared with each member correct at least once in the first 128 seeds. Remembering the most frequent answer per quartet from those first seeds gave 1,203 correct out of 4,608 on seeds 128–255 (26.1%). Across all 9,216 questions the correct slots occurred 2,274, 2,303, 2,310 and 2,329 times. This probes one shortcut. Players can still learn the clues and infer remaining answers near the end of a pass. A second full pass reuses the same questions.

## Reproduce

`node --max-old-space-size=256 --test --experimental-test-isolation=none tests/clue-cards.test.mjs tests/cluefall.test.mjs tests/cluefall-knowledge.test.mjs tests/cluefall-session.test.mjs`

17 tests passed. The in-memory React host exercises the actual component handlers with the real two decks, including stale callbacks, repeated keys, footer protection, switching mid-question, scoring and continuing across twelve sets per locale. It supplies 320×568 and short landscape dimensions with large text. It does not rasterize fonts, measure touch hit regions, verify device accessibility or exercise the Play route. Source URLs are checked structurally offline. No player difficulty study was conducted.
