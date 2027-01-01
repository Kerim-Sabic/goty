# Lasso Workshop

Open Play → Lasso → Endless → Workshop for a local, untimed board. The three tables deliberately stay separate. A title, tile or explanation from this editorial guide would spoil an unopened board.

## Private integration

- `src/LassoWorkshop.tsx` passes `generateLassoWorkshop(seed, locale, true)` directly to local Lasso play. Every player has time to read the catch. Calm also suppresses rope motion. Next advances the seed by one to visit all three tables before repeating. Retry preserves the board and clears all pulls. Medium is a compatibility field, with no measured difficulty claim.
- Keep the session out of shared links, tickets, targeted games, saves, progression and result submission. Finish and exit locally. The private version is `workshop.2`. The new schedule changes private prototype deals only.
- `src/Lasso.tsx` shows the catch count and calls `workshopExplanation(round, pulls, groupIndex)` when the accepted pull lands. The explanation occupies the existing status area until the next selection. A miss, an invalid history or an unbundled group gives undefined. The client holds the answers, so this is a presentation guard only.
- Review pages follow catch order. Each shows the four actual tiles and their connection. A loss keeps unresolved rows closed. The question mark revisits the latest three-of-four miss still playable, or the last miss if none came close. It gives a swap strategy without identifying the odd word.

## Repeat practice

Next advances by one seed. After three advances the same table returns. For each family the generator leaves out one pair of six words, then leaves out a disjoint pair on the next visit. Both formerly absent words must appear. Four words out of six must share at least two with the previous selection, so eight shared tiles across four families is the minimum.

Each aligned 15-visit cycle uses every omitted pair once. Within each of its five aligned triples every word appears twice. The generator reshuffles the six slots for each family, locale and cycle. At a boundary it compares the new first pair with the previous last pair. Any conflicts swap with spare slots outside both endpoint pairs. Two spare slots suffice because every previous word in the first pair removes one possible conflict from the spares. The last pair never changes, so a standalone seed needs only two shuffles per family and no session history.

The triple guarantee applies to aligned triples only. Reopening with an unrelated seed or changing language starts a different sequence. Retry intentionally keeps all 16 words. Players will still recognize the same four connections when a table returns. Whole word pools can recur across cycles. Sorting the 16 words and counting distinct pools over seeds 0–1499 gave 1,491 in en, 1,490 in bs, 1,489 in hr and 1,491 in sr.

## Editorial review

| Table | Connection design | Independent review before release |
| --- | --- | --- |
| 0 | Teeth on objects, reversible spellings, reels and paper pages. A physical feature, a reading trick and two different ways to store something. | Check whether the short fastener word evokes a zipper in bs, hr and sr. Check English fork teeth versus tines and whether a reel of yarn feels natural. |
| 1 | Tails across animals and objects, a hidden numeral, removable skins or shells and punctuation. In English the letters spell ONE. In bs and hr they spell TRI, in sr ТРИ. | Check the toy sense of zmaj and змај and regional punctuation terms. Serbian uses орах instead of киви to avoid a competing bird reading. |
| 2 | Things worn in pairs, hinges, animal handiwork and inflatable versions. A pearl and an earring are tempting together, but have different roles. | Check inflatable mattress, boat and ring readings. Test the web or net and beaver dam senses in all locales. |

Bosnian prototype seed 1753603851 offered Oko, Kuk, Crijevo and Kapak. The legacy body vocabulary omitted the last two. Croatian Vilica adds a jaw reading. The regional palindrome pools now use kajak and neven (кајак and невен), and katalog (каталог) replaces atlas to avoid a possible vertebra reading. The regression check combines the body list with editorial secondary meanings across each complete table. The maximum is three in Croatian. The test also screens for extra animals outside the tail group. A second reading such as kite as a bird can still lead to the same four tiles within that family.

Keep the tables separate. For example, putting the balloon with the kite, plane and peacock invites a fourth flying object. No human speaker or player review is claimed.

## Evidence

Run `node --no-warnings --test tests/lasso.test.mjs tests/lasso-workshop.test.mjs tests/lasso-learn.test.mjs`. The combined run passed 31 tests, including the existing 10,000-board study.

For each seed 0–1499, compare its visible words with seed +3. Before the change the mean overlap was 10.646 in en, 10.678 in bs, 10.727 in hr and 10.666 in sr, with a range of 8–15 across the four locales. All 6,000 comparisons now share exactly eight tiles and cover the entire 24-word pool between them. Separate cold-start checks cover negative seeds, cycle boundaries and a large positive cycle.

The workshop suite dealt seeds 0 through 1499 in each locale. All 6,000 boards solved through lassoView, with identical Calm layouts, no full rows, columns or main diagonals, and all 15 four-word selections observed for every family. The production validator rejected both variants and returned zero through lasso.score. The existing English medium seed 241 still scored 100 on a clean 25-second solve.

Each full 24-word table was compared against every published category including its alternate words. The largest intersection was two. Checking the full pool covers every sampled subset for that property. Spelling predicates also matched precisely their six intended tiles per locale. These checks cannot rule out unlisted semantic connections or establish how difficult a board feels.

Set `GAME_URL` to the integrated numeric loopback URL including its trailing slash and run `node --no-warnings tests/lasso-workshop-play.mjs`. Chromium uses one disposable guest per locale and blocks nonlocal requests and writes. The test changes only guest preferences before onboarding. It derives expected catches from the observed seed, checks the actual tile labels, explanations and review words, and compares the saved journey before and after practice. Ordinary Endless uses the known seed 109 as a separate check.

Port 8606 passed in serial Chromium for sr 265967809 (320×568 rotated to 568×234, Calm), en 1608000154 (1280×800, keyboard), bs 967041337 (390×844) and hr 2082548918 (360×640). Review selection showed the mint underline and changed the displayed words on every page. The Serbian catch and review captured the new Орах tile. The sampled screens showed no clipped explanations or missed review taps. This run did not exercise native devices.
