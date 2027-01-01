# Daily deck: spacing for atlas-1 and links-1 Dailies

Before the first edition release, the atlas-1 and links-1 Dailies picked their place or categories from the seed alone. With no spacing:
- a Touchdown place returned the next day 30 times in five years, and 12.8% of Dailies repeated a place from the previous week.
- a Lasso category repeated the previous day's in 5.2–5.6% of slots.

`packages/game-core/dailyDeck.ts` adds Daily spacing that needs only the seed. The plugins keep their signatures, tiers, moves and replay.

## How it works

**Seed to day.** A Daily is dealt with `dailySeed(game, day)`. `dailyOrdinal(game, seed)` turns that seed back into its day index, 0–1825, for 2027-01-01..2031-12-31. It uses an index built lazily, once per game: 1826 seeds, and it throws on a collision. Any other seed gets `undefined`, and the plugin deals exactly as before. That covers a seed outside the window, another game's Daily seed, and an Endless, duel or war round, even one with an in-window Daily seed.

**atlas-1.** `deckAt()` is a spaced deck: one shuffle of the medium tier's 52 places per cycle. The first `ATLAS_DAILY_GAP` = 25 slots of a cycle avoid the last 25 places of the cycle before. So every place is shown once every 52 days and never again within 25 days. Where the bank allows, the region also differs from the day before. The opening position is still the seed's. Region variants, other tiers' seed decks and non-Daily modes are untouched.

**links-1.** `paletteAt()` gives each day a palette of `LINK_DAILY_PALETTE` = 40 categories. The palette never contains one of yesterday's 40, and it prefers the categories left out longest. The board's four categories come from the palette, so no category is dealt two days running.

The level rules, lures, decoys and the one-solution audit are unchanged, and they are still checked against the whole bank. A palette that cannot make a board of its level falls back to the whole bank. At medium in 2027–2031 this never happens in any locale, and the test asserts it.

40 is the smallest palette without a fallback. Measured over five years × 4 locales, the fallbacks were:

| palette | fallbacks (en, bs, hr, sr) |
|---|---|
| 15 | 85, 182, 124, 155 in 400 days |
| 31 | 1, 18, 1, 7 in 400 days |
| 37 | 0, 1, 2, 2 |
| 38 | 0, 1, 0, 3 |
| 39 | 0, 1, 3, 0 |
| 40 | 0, 0, 0, 0 |

Smaller palettes cut 2-day overlap further but fall back occasionally, and a fallback loses the guarantee. Medium boards need linked categories to set their lures, so small palettes often cannot make one.

**Cost.** Neither deck ever deals a board to learn history: they are shuffles of index lists, keyed by name and cycle or day. A cold load that asks for 2031-12-31 first takes 29 ms, covering the index, the last palette and the last Atlas slot. A separate module instance that asks for the last day first returns what a warm one does (tested). Five years of medium links-1 Dailies deal in about 130 ms per locale. The full `tests/current-runway.test.mjs` ran in 12.3 s; it had taken 11.8 s before this change.

## Measured, 2027–2031 medium Dailies

The "before" figures come from pre-change copies of the two plugins, rebuilt in scratch by reverting exactly these edits. The "after" figures come from the current plugins. Percentages are the share of slots whose place or category was shown within the previous N days.

| | before | after |
|---|---|---|
| atlas-1 next day / 7 days / 30 days | 1.64 / 12.76 / 44.80% | 0 / 0 / 2.08% |
| atlas-1 shortest / longest absence | 0 / 383 days | 25 / 100 days between showings |
| atlas-1 region same as yesterday | 349 days | 10 days |
| links-1 next day (en, bs, hr, sr) | 5.33, 5.59, 5.30, 5.20% | 0 everywhere |
| links-1 2 days | 9.84, 9.89, 9.54, 10.19% | 7.72, 8.63, 8.41, 8.48% |
| links-1 3 days | 14.12, 14.54, 14.09, 14.58% | 11.95, 12.40, 12.46, 12.90% |
| links-1 7 days | 28.8–30.7% | 26.8–29.2% |
| links-1 fallbacks to the whole bank | – | 0 of 7304 |
| links-1 unique solution, medium lures 1–2, no phantom | all boards | all boards (1698–1719 one lure, 107–128 two) |

Everything else is byte-identical to before: 25,650 deals across Endless, duel, war, calm and region variants, and Daily with out-of-window or other games' seeds. 1786 of the 1826 atlas-1 Daily places change, and every links-1 Daily board changes. Both editions are pre-release.

## Limits

- **Links spacing beyond one day is modest.** Keeping a category away for a week would need disjoint palettes of about 12 categories, and medium boards cannot be made from so few. Spacing by the boards actually dealt would need the previous days' boards, which is a replay of history. So the 7-day return stays near what random choice gives, about 27–29%.
- **Atlas regions still repeat within a week** (73.6% of days): there are 6 regions, one a day.
- **Outside 2027–2031, Dailies deal as before**, unspaced. A new window needs a new index range.
- See [the complete schedule](current-runway.md) for the recomputed results. No hosted activation is implied.

Run:

```
node --no-warnings --max-old-space-size=256 --max-semi-space-size=2 --test --test-concurrency=1 tests/daily-deck.test.mjs
```
