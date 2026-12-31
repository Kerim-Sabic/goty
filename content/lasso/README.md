# Lasso word groups

The categories a Lasso board is dealt from. `build.mjs` holds the hand-written
lists and writes `groups.json`, which `packages/game-core/lasso.ts` imports.

| Language | Categories | Words | Smallest category | Stored as |
|---|---|---|---|---|
| English (`en`) | 33 | 335 | 6 | Latin |
| Bosnian (`bs`) | 33 | 378 | 6 | Latin |
| Croatian (`hr`) | 33 | 378 | 6 | Latin |
| Serbian (`sr`) | 33 | 377 | 6 | Cyrillic |

Version `2026-12-31.1`. Rebuild with `node content/lasso/build.mjs`; check that
the file is current with `node content/lasso/build.mjs --check`.

## Where the words come from

Every list was written by hand for this game: plain kinds of things a
ten-year-old can name (birds, fruit, tools, chess pieces, family). Nothing was
copied from another grouping game or from a downloaded list, and there are no
wordplay categories. Bosnian and Croatian are ijekavian with their own everyday
words, Serbian is ekavian, written in Latin in `build.mjs` and stored in
Cyrillic. In a `bcs` list `a|b|c` gives the Bosnian, Croatian and Serbian form
of one word and `-` leaves a language out.

Six domains hold the 33 categories: animals (birds, fish, insects, reptiles,
farm, forest), food (fruit, vegetables, spices, sweets, drinks, nuts), nature
(trees, flowers, weather, planets, metals, gems), things (furniture, kitchen,
tools, clothes, vehicles, boats), culture (instruments, sports, chess, colours,
shapes, dances) and people (body, family, jobs).

## One answer per board

A board must have exactly one way to split its sixteen words into four groups.

- A word belongs to one category only, in each language. The build fails on a
  word listed twice.
- A word with a second meaning that fits another category is declared in that
  category's `also` list (English `rook` under birds, `bishop` under jobs,
  `gold` and `ruby` under colours, Bosnian `konj` under chess). The generator
  never deals such a word together with that category.
- Two categories that blur into each other are a `clash` and never share a
  board (trees with fruit and with nuts).
- The generator also rejects any board on which four words fit a category that
  is not on the board, and any board that starts with a finished row or column.

`tests/lasso.test.mjs` checks 10,000 generated boards against the whole bank:
of the 1,820 ways to pick four of sixteen words, exactly four are one category.

## What the build enforces

Lower-case NFC, only letters of the language's alphabet, at most 8 letters (a
word must fit a tile at 15 px on a 360 px phone), at least 6 words in a
category, at least 3 categories in a domain, every `also` word present in
another category.

## Difficulty

Difficulty is how close the four categories are, not how rare the words are:
easy takes one category from each of four domains, medium takes two from one
domain, hard takes three and one, two and two, or all four from one domain.
