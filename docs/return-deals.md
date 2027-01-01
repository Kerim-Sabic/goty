# Return deals: spacing recent concepts in Endless

`packages/game-core/returnDeals.ts` helps returning players avoid meeting the same concepts again in fresh single-player Endless rounds of four editions only:

| Game | Edition | Concept of one round | Rounds remembered | Candidates per pick |
|---|---|---|---|---|
| `perfect` | `instinct-1` | its three trial kinds | 20 | 12 |
| `touchdown` | `atlas-1` | the place (qid) | 20 | 24 |
| `top` | `compare-1` | its five topics | 10 | 6 |
| `lasso` | `links-1` | its four category ids | 12 | 6 |

No other game or edition is spaced. Legacy Lasso and Perfect keep `endlessSpacing.ts`.

## API

```ts
returnHints(game: GameId, locale: Locale, history: unknown): string[] | undefined
pickReturnSeed(game: GameId, seed: number, difficulty: Difficulty, locale: Locale,
               recent: unknown, variant?: string | null): number
```

**`returnHints`** reads `save.history` (newest first):
- It keeps only entries that are completed (numeric `score`) Endless rounds (`mode === 'endless'`) of this game's edition (`edition === RETURN_EDITION[game]`), in this locale (the `locale` saved on edition entries), with a valid seed and difficulty.
- It reads at most 60 entries and returns at most one hint per kept round, up to the table's limit, and never more than 20.
- Each hint is the round's concept ids joined by dots, for example `cards.golf.organs.punctuation`, and is at most 64 characters. Hints are re-dealt from the entry with the real generator; nothing is stored.
- It returns `undefined` for any other game.
- Only plain data properties are read. Getters never run, and a hostile entry counts as nothing.

**`pickReturnSeed`:**
- **Candidates:** the requested seed first, then a fixed number of seeds derived from it. Each candidate is dealt with the requested difficulty and variant: the Atlas region, or `calm` for Instinct and Lasso.
- **Scoring:** the cost counts concepts shared with each recent hint, weighted by recency (newest 20, then 19, …). A deal identical to a recent one costs 1000 × that weight.
- **Choice:** the lowest cost wins, and ties go to the requested seed. A cost of 0 stops the search early.
- **No change when there is nothing to space against:** with no usable hints, an invalid seed, difficulty or locale, or any other game, it returns `seed` unchanged.
- **Hints are untrusted:** only the first 20 are read. Each must be a string of at most 64 characters with at most 5 ids matching `[A-Za-z0-9_-]{1,24}`, joined by dots. Anything else is skipped.
- The result is always a uint32 seed. It is deterministic in its arguments and has no timers, clock or I/O.

A bounded cache (256 deals) keeps repeated history reads from re-dealing. It holds pure values only, so call order and cache state never change a pick (this is tested).

## Integration

The game sends bounded recent concept IDs on fresh Endless requests. The registry selects a seed at issue time. Guest play uses the same functions locally. Scores, exact replay, Duels and Daily draws use the stored seed without personalisation.

## Measured

This is a scripted session: one fixed stream of fresh seeds, 24 rounds, with the real generators (`tests/return-deals.test.mjs`). "Overlap" is the share of a round's concepts that were also in the previous round. "Repeats" counts deals identical to one of the previous 8.

| | Overlap before → after | Repeats before → after |
|---|---|---|
| Instinct (en easy, sr hard) | 0.29 → 0.04 | 3 → 0 |
| Atlas, world deck | 0.00 → 0.00 | 2–3 → 0 |
| Top That | 0.32 → 0.22 | 0 → 0 |
| Lasso links-1 | 0.04–0.05 → 0.01–0.02 | 0–2 → 0 |

- **Small Atlas decks:** hard Oceania has 3 places, so repeats cannot be avoided. The places rotate instead, and none comes twice in a row.
- **World Atlas deck:** 20 rounds give 20 different places.
- **Top That:** 17 topics in 5 families (sizes 3, 3, 2, 3, 6) cannot fully avoid overlap with 6 candidates. The two-topic family alone gives 50 % by chance.

Cost on the build machine, over 30-round runs:
- **Warm picks, hints included:** Instinct 0.1–0.2 ms, Atlas 0.02–0.2 ms, Top 0.1–0.2 ms, Lasso 0.1–0.6 ms on average, with a worst case of about 1 ms.
- **The first call per game:** Top about 7–11 ms and Lasso about 2–3 ms. This is mostly the generators building their own lazy catalogues, which the first ordinary deal pays anyway.
- **Limit:** phones are slower by an unmeasured factor. The candidate counts above are the cap: Lasso and Top make at most 6 deals per pick, plus one deal per history round not already cached.

## Tests

```
node --no-warnings --max-old-space-size=256 --test --test-concurrency=1 tests/return-deals.test.mjs
```

The five tests cover:
- history filtering, order, bounds and hostile input;
- the unchanged seed for other games and for junk hints;
- determinism and the 20-hint bound;
- difficulty, region and calm preserved, with each edition's validator accepting the picked deal;
- the scripted before/after sessions;
- replay stability under cache churn.
