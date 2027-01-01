# Lasso edition links-1

`links-1` is a new Lasso plugin. It keeps the same game as legacy Lasso:
- the same round shape and moves;
- the same ropes, scoring and board receipt;
- the same UI.

What changes is the content. It deals from a new hand-curated bank of semantic categories (`content/lasso/links-v1/`), and on medium and hard boards it adds deliberate misdirection, proven to leave exactly one solution.

## API

`packages/game-core/linkEdition.ts`

```ts
export const LINK_EDITION = 'links-1'
export const LINK_EDITION_VERSION = 'links-1.2027-01-01.1'   // round.version of every links-1 board
export const linkEdition: Plugin<LassoRound, LassoMoves>      // {generate, validate, score}
  // generate(seed, difficulty, locale = 'en', mode = 'endless', variant?: string): LassoRound
export function linkAudit(round: LassoRound): LinkAudit       // recomputed from the bank
export type LinkAudit = {solutions, lures, decoys, phantoms, domains}
```

- `generate` returns the legacy `LassoRound` type with exactly the same keys: `seed`, `difficulty`, `mode`, `locale`, `version`, `timed`, `words`, `groups`.
  - The board depends on `seed`, `difficulty` and `locale` only; `mode` changes only the `mode` field.
  - `variant === 'calm'` with mode `endless` gives `timed: false`, as in legacy. Any other variant is ignored.
  - Unknown locales or difficulties throw `RangeError('Unknown Lasso board')`.
- `validate` and `score`:
  - They re-deal the board from the seed and refuse any round whose words, groups, version or timing differ.
  - They accept only a finished board, with at most 7 pulls.
  - They score with legacy `lassoScore`: 20 per group, −5 per snapped rope, and up to 20 speed points.
- The two versions never cross. A links-1 round has version `links-1.…`, so legacy `lasso.validate` refuses it. A legacy round (`r1.…`) is likewise refused by `linkEdition`.
- The receipt is unchanged: `lassoBoard(round)` and `matchesLassoBoard` in `lassoReceipt.ts` work on links-1 rounds as they are.

## One solution, by incidence

Each word has one home category. `also` declares words from other categories that genuinely fit (Mars is a planet and a Roman god).
- For a board, every set of four of its words that fits any category of the bank is a candidate.
- The board is kept only if exactly one choice of four disjoint candidates covers all sixteen words.
- The four groups dealt must be that choice.

The plugin runs this check for every board before returning it. The test suite checks it again with a separate solver that shares no code with the plugin.

## Difficulty

| | Easy | Medium | Hard |
|---|---|---|---|
| Lures: words that also fit another group on the board | 0 | 1–2 | 3–4, or 2 plus a phantom category |
| Decoy sets: four words that fit a category but are not a group | 0 | some | many |
| Categories | four different domains, no shared words | one pair that shares words or a domain | a linked cluster, closer domains |

Measured over 600 boards per level and locale:
- **Lures:** easy 0.00, medium 1.04–1.06, hard 3.07–3.16 on average.
- **Decoy sets:** easy 0.00, medium 4.4–4.6, hard 20.9–21.9.
- **Domains:** easy 4.00, hard 2.8–3.0.
- **Categories used:** easy and medium used every category; hard used 84–88 of 94–95.
- **Reliability:** no failures, no ambiguous board, about 0.1 ms per board.

A decoy is a fair trap. Its four words really do fit the named category, but pulling them snaps a rope, because one of them is needed elsewhere. The test suite checks this on 240 hard boards.

## Integration

The registry and client switch on `links-1` before computing the board receipt. A fresh Endless draw can consider the recent concept sets in `returnDeals.ts`. Exact replay and scoring use only the issued deal. Calm uses the same semantic bank.

## Tests

```
node content/lasso/links-v1/build.mjs --check
node --no-warnings --max-old-space-size=256 --test --test-concurrency=1 tests/link-edition.test.mjs
```

The 11 tests cover:
- the bank rules, regional sets, and ids that don't collide with legacy ids;
- one solution on 4,800 boards, by the independent solver, with matching lure and decoy counts;
- board shape;
- the difficulty guarantees and their ordering;
- that decoys are real traps;
- variety, including 60 Daily boards in a row;
- determinism and `calm`;
- scoring, the same as `lassoScore`, with tampering refused;
- that legacy and links-1 never cross;
- the receipt.

Limit: the check proves one solution given the declared overlaps. An overlap nobody declared is invisible to it, so the bank was reviewed by hand, word against category names, in all four languages, by its author. It has not had a review by a native BCS speaker.
