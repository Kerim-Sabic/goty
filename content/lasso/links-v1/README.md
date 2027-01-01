# Lasso links-1 word groups

The categories that the Lasso edition `links-1` deals from. `build.mjs` holds the hand-written lists, and `packages/game-core/linkEdition.ts` imports the `groups.json` it writes. The legacy bank in `../groups.json` is separate and untouched.

| Language | Categories | Words | Declared lures | Smallest category | Stored as |
|---|---|---|---|---|---|
| English (`en`) | 95 | 808 | 81 | 6 | Latin |
| Bosnian (`bs`) | 94 | 787 | 64 | 6 | Latin |
| Croatian (`hr`) | 94 | 784 | 58 | 6 | Latin |
| Serbian (`sr`) | 94 | 787 | 64 | 6 | Cyrillic |

This is version `2027-01-01.1`.
- Rebuild with `node content/lasso/links-v1/build.mjs`.
- Check that the file is current with `node content/lasso/links-v1/build.mjs --check`.

## What is in it

There are fourteen domains:
- sky
- myth
- earth (geography)
- science
- body
- food
- home
- things
- wear
- play
- arts
- animals
- people
- words (language, time)

The categories are plain, everyday semantic sets: Greek and Roman gods, star signs, European capitals, islands, countries, non-metals, units, parts of a circle, organs, pasta, coffee drinks, cocktails, school supplies, card games, dog breeds, composers, greetings from around the world, months and so on. There are no wordplay categories, no letter patterns and no generated labels.

Each language side also has regional sets:
- **English:** US states, US cities, dishes of the world.
- **Bosnian, Croatian and Serbian:** rivers of the region, cities of the region, home cooking (ćevapi, sarma, klepe / štrukli / pasulj), writers (Andrić, Krleža, Njegoš…), folk instruments (šargija, gusle, tambura), oriental sweets.

Where a word differs between the three languages, the lists give each language's own form:
- Croatian month names (siječanj…);
- ekavian Serbian (mleko, vek);
- Croatian kruh, kava, ljekarna and znanstvenici.

Serbian is written in Latin in `build.mjs` and stored in Cyrillic.

## Lures

A word has exactly one home category per language. `also` lists words from other categories that genuinely fit this one too. Some examples:

| Word | Home | Also fits |
|---|---|---|
| Mars, Venus, Jupiter | Planets | Roman gods |
| Boxer | Dog breeds | Athletes |
| Bow | Parts of a ship | Old weapons |
| Heart, Club, Spade, Diamond | Organs, Golf, Garden tools, Gemstones | In a pack of cards |
| Jordan, Congo | Countries | Great rivers |
| Rak | Star signs | Sea creatures, Illnesses |
| Vulkan | Roman gods | Landforms |
| Kapa | Hats | Greek letters |

Medium and hard boards deal these on purpose. The incidence solver in `linkEdition.ts`, checked again by an independent solver in `tests/link-edition.test.mjs`, keeps a board only if exactly one split into four groups exists.

`clash` keeps apart categories that blur too much to share a board:
- cheeses and dairy;
- rooms and parts of a house;
- dances and music genres;
- Greek creatures and creatures of the night;
- flightless birds and poultry;
- capitals and regional cities;
- great rivers and regional rivers.

Undeclared overlaps are the one thing the solver cannot see. When you add a word, check it against every category name in its language, and declare the overlap in `also` or leave the word out.

## What the build enforces

- Every word is lower-case NFC, uses only letters of the language's alphabet, and has at most 8 letters, the same tile limit as legacy Lasso.
- A category name is at most 24 characters (the one-line tag on the rope).
- Every category has at least 6 words, and every domain has at least 3 categories.
- Each word has one home per language, and every `also` word is a word of another category.
- Names are unique, and clashes are recorded in both categories.
