# Lockpick words-1

`words-1` is the Lockpick edition reserved in `packages/game-core/playEdition.ts`. It is the same game as legacy Lockpick: the rounds, moves, view, feedback, ladder and scores are all unchanged. What changes is the answers, which come from larger hand-curated banks. Legacy dealing, study, practice, campaign and art are untouched (see `tests/word-edition.test.mjs`, last test).

## Files

| Path | What |
|---|---|
| `content/lockpick/words-v1/{en,bs,hr,sr}.txt` | Curated sources, one section per class |
| `content/lockpick/words-v1/build.mjs` | Lints the sources, tiers the answers, writes `words.json` (`--check`, `--lint <locale>`) |
| `content/lockpick/words-v1/words.json` | The built bank. Do not edit it by hand |
| `packages/game-core/wordEdition.ts` | `wordEdition` plugin, pools, classification, marks, solver |
| `tests/word-edition.test.mjs` | 12 serial tests |

```
node content/lockpick/words-v1/build.mjs            # after editing a source; bump VERSION
node content/lockpick/words-v1/build.mjs --check
node --max-old-space-size=256 --test --test-concurrency=1 tests/word-edition.test.mjs
```

## API

- `wordEdition`: the same `Plugin<LockpickRound,LockpickMoves>` as `lockpick`.
  - `generate(seed, difficulty, locale, mode, variant?, day?)`: variant `'four'` gives 4 locks and 9 tries.
  - `day` (`YYYY-MM-DD`, 2027-01-01 to 2031-12-31) applies only to a single-lock `'daily'`. It is ignored in every other mode and for four locks, where the round is exactly the dayless round. A malformed or out-of-range day on a Daily throws `RangeError('day')`.
  - A Daily with a day deals `dailyWord(day, difficulty, locale)` and carries `day` on the round. That is the one key a dayless round does not have; `src/Lockpick.tsx` does not read it.
  - Validate and score rebuild from the stamped fields. A stamped day is refused unless the mode is `'daily'`, the lock is single, the day is in range and `seed === dailySeed('lockpick', day)`. So a forged day, a blanked day or another day's seed never replays.
- `dailyWord(day, difficulty, locale)`: the spread. Each cycle is a per-cycle shuffle of the tier, with every word once. The first 30 slots of a cycle avoid the previous cycle's last 30 words, so no word returns within 30 days. It throws for a pool under 61 words.
- `spacedWord(seed, difficulty, locale, recent)`: advisory spacing for returning single-lock practice.
  - `recent` is up to the last 20 completed single-lock secrets in that locale, newest last. Anything else in it is ignored.
  - It returns `{seed, word, skipped}`: the first of 64 derived seeds, starting with `seed` itself, whose dayless round avoids `recent`. If none does, it picks the least recently seen word.
  - Deal the practice round from the returned seed, so replay stays seed-only. The server never trusts `recent`.
  - The round has exactly the legacy keys. `version` is `'words-1.' + bank version`.
  - A words-1 round never validates under legacy, and a legacy round never validates under words-1.
- `wordEditionPool(locale, difficulty, length=5)`: the answers of one tier. Length 4 is curated data only, because the vault has five dials (`LOCKPICK_DIALS`).
- `wordEditionClass(locale, word | dials)`: returns `'answer'`, `'guess'`, `'proper'`, `'offensive'`, `'inflected'`, `'regional'`, `'challenging'` or `null`. It describes a guess and never refuses one: any five letters are still playable, as in legacy.
- `wordEditionMarks(secret, guess, locked?)`: the same feedback as `lockpickView`, including duplicate letters and dials already locked under four locks.
- `solveWordEdition(round, lexicon?)`: a deterministic player.
  - It knows every answer and extra guess, reads only feedback, and always tries a word still consistent with it, so locked dials are kept.
  - It picks the word with the smallest worst-case remaining group, then the most groups, then code order.
- `measureWordEdition(locale, difficulty, scope)`: solves every answer of a tier.

## Banks (words.json version 2027-01-01.1)

| | en | bs | hr | sr |
|---|---|---|---|---|
| 5-dial answers (legacy) | 299 (150) | 281 (205) | 285 (199) | 286 (203) |
| 4-dial answers | 127 | 118 | 117 | 121 |
| Extra guesses 5 + 4 | 1050 + 577 | 83 + 70 | 73 + 63 | 69 + 65 |
| Proper / offensive / inflected / regional / challenging | 251 / 133 / 474 / 167 / 870 | 21 / 17 / 44 / 11 / 8 | 22 / 19 / 39 / 42 / 6 | 13 / 20 / 39 / 25 / 4 |
| 5-dial answers with a repeated letter | 86 | 89 | 86 | 86 |
| 5-dial answers with lj, nj, dž (љ, њ, џ) | — | 19 | 22 | 21 |

Each word sits in exactly one class per locale; the build fails otherwise. It also fails on anything outside lower-case NFC, on a letter outside the alphabet, or on a wrong dial count.

- **bs and hr** are Latin, with lj, nj and dž as one dial each. Words where those letters are two sounds (injekcija, nadživjeti) are excluded.
- **sr** is stored in Cyrillic. The test types every bs/hr/sr answer through the shipped `lockpickKey` and `lockpickJoin`, with Serbian typed in Latin, and gets the right dials.
- **Tiers** are thirds by a score built from letter rarity, repeated letters and the number of known words one dial away.

**Provenance.** The lists are original curation for this game, not copied from any word list or word game:
- English was checked for repeated feedback and potential meanings. `kitty` was excluded and `watch` moved to exploratory guesses.
- The three regional catalogs were curated separately with multigraph input and script checks.

No external dictionary was consulted or bundled. **Native review is still required before release** for all four languages.

## Measurements

The solver and tier checks are in `tests/word-edition.test.mjs`.

- **Single lock:** the solver opens 100% of answers in every locale and tier within 6 tries, without knowing the pool. Mean tries:

| | easy | medium | hard |
|---|---|---|---|
| en | 3.41 | 3.39 | 3.52 |
| bs | 2.96 | 3.17 | 3.04 |
| hr | 2.83 | 2.88 | 3.11 |
| sr | 2.81 | 3.06 | 3.06 |

  The worst case is 6 tries, once, in en hard; everywhere else it is 5 or fewer.
- **`watch` was removed** because the solver failed it. It is one of seven `-atch` words, and locked dials must be kept, so six tries cannot separate them.
- **Four locks:** opened on 195/200 boards in en (mean 7.3 of 9 tries) and 200/200 in bs/hr/sr (mean 6.3–6.5).
- **Five years of stamped Dailies (2027-01-01 to 2031-12-31), every locale and tier:** no repeat within 30 days. The shortest gap is 31–33 days in all 12 locale-and-tier pairs, and every pool word is used.
- **Without a day**, as before, about 460–499 repeats fall within 30 days (medium), and the shortest gap is 1 day. Legacy gives 639–849.
- **Practice spacing:** over 1000 sequential sessions per locale and tier, `spacedWord` avoided the last 20 words in 12,000 of 12,000 sessions. Mean skipped seeds were 0.23–0.30, with a maximum of 6.

## Integration

The registry and device deal the stamped seed, tier, locale and mode. A single Daily lock receives the day in both places. Home practice spacing uses the returned seed for a fresh single lock and leaves replays alone. The four-lock option consists of four simultaneous five-letter locks.

## Limits

- **Native review:** not done for any language. The bs/hr/sr extra-guess lists are small (about 70–85 per length).
- A second linguistic review is outstanding.
- **Tiers:** easy and hard differ by only 0.1–0.3 mean solver tries, so the tiers separate letters and repeats more than solving effort.
- **Real-word guesses:** still free, as in legacy (`wordEditionClass` only describes a guess). Any recommendation to enforce real words is a separate decision.
- **Solver:** a model player with full vocabulary and perfect play. Humans will need more tries.
- **4-letter banks:** curated but not dealt, and not exercised by any UI.
