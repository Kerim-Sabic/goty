# Lockpick answer pools

The words a Lockpick vault can hide. `build.mjs` holds the hand-picked lists and
writes `words.json`, which `packages/game-core/lockpick.ts` imports.

| Language | Answers | Easy | Medium | Hard | Stored as |
|---|---|---|---|---|---|
| English (`en`) | 150 | 50 | 50 | 50 | Latin |
| Bosnian (`bs`) | 205 | 68 | 69 | 68 | Latin |
| Croatian (`hr`) | 199 | 66 | 67 | 66 | Latin |
| Serbian (`sr`) | 203 | 67 | 69 | 67 | Cyrillic |

## Where the words come from

Every list was written by hand for this game: everyday nouns and a few plain
adjectives a ten-year-old knows (food, animals, weather, home, places). Nothing
was copied from another word game or from a downloaded word list. Bosnian and
Croatian are ijekavian, each with its own everyday words (`dućan`, `džezva`,
`sahat` in Bosnian; `žlica`, `tanjur`, `vrhnje` in Croatian). Serbian is ekavian
(`mleko`, `sreda`, `gusle`), authored in Latin in `build.mjs` and stored in
Cyrillic.

No word here is checked against a dictionary at play time. A guess is any five
letters of the language's alphabet, so the pools only decide the answers.

## Five dials, not five characters

An answer fills exactly five dials. In Bosnian, Croatian and Serbian the letters
`lj`, `nj` and `dž` are one letter and one dial each: `šljiva` is `š-lj-i-v-a`,
`knjiga` is `k-nj-i-g-a`. In Serbian Cyrillic these are single characters anyway
(`љ`, `њ`, `џ`). The build fails on a word that does not fill five dials, uses a
letter outside the alphabet, is not plain lower-case NFC, or is listed twice,
and on a language with fewer than 90 answers.

## Tiers

Each pool is split into thirds. Letters are ranked by how often the pool itself
uses them. A word costs the sum of its letters' ranks, plus 20 for every
repeated letter, so easy words use common letters and repeat none. Ties sort by
code unit. The arithmetic is whole numbers only and never uses `localeCompare`,
so every JavaScript engine produces the same file.

## Changing the pools

1. Edit the lists in `build.mjs` and bump `VERSION`. The version is part of
   every round, so rounds made from older pools stop validating instead of
   scoring against the wrong word.
2. `node content/lockpick/build.mjs` writes `words.json`.
3. `node content/lockpick/build.mjs --check` confirms the file matches.
4. `node --test tests/lockpick.test.mjs` re-checks the pools and solves 10,000
   boards from feedback alone.

Do not edit `words.json` by hand: the test compares it with a fresh build.
