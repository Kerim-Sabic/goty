# Gameplay audit of the original deals

This is a preserved baseline. The route map below describes the pre-revision build at `800b3c8`. For the new games see [the integrated routes](gameplay-editions.md) and [the Daily simulation](current-runway.md).

An offline benchmark that deals boards through `server/registry.ts` and scores them with the shipped plugins. It issues no tickets and makes no network calls. It writes only to `--out`.

```
node --no-warnings --max-old-space-size=256 tools/gameplay-audit.mjs --boards 1000 --out .cache/quality/baseline
node --no-warnings --max-old-space-size=256 --test --test-concurrency=1 tests/gameplay-audit.test.mjs
```

At 1000 boards the run took 6.7 s at 256 MB.

## Routes and tiers

These are the original launch rules:

| Route | Source |
|---|---|
| endless-easy | `src/Game.tsx` launch, `server/engine.ts` start, map practice |
| daily-medium | `dailySeed` |
| duel-medium | duel default |
| war-medium | `world.ts` issued attack |
| war-hard | local battle with no issued attack |

Tiers, with the method taken from `tools/skill-lab.mjs`:

- **random:** blind input.
- **default:** untouched controls. Only Scale, Touchdown, Perfect and Nobody have a preset value; in the other four games the first action is a choice.
- **fixed:** the same input on every board.
- **approximate:** 16 practice boards of memory, or moderate aim error.
- **expert:** 512 practice boards, or small aim error.
- **supplied:** the solver or truth.

Memory tiers learn only from Endless Easy practice boards.

## Findings (1000 boards per route)

| Claim | Measured | Reproduced |
|---|---|---|
| Nobody Easy Endless has 12 prompts | 1 prompt per board; 12 distinct boards in en and bs. Every Endless launch is Easy, guest and backend | yes |
| Kitchen: air fryer, tablespoon, salt, olive oil rejected | rejected; they are not among the 64 reviewed kitchen answers | yes |
| "plane" taken as Plate, "spook" as Spoon | both accepted with `corrected` through the one-edit fuzzy match in `matchNobody` | yes |
| bs: džezva, dzezva, fildžan; saz, frula, diple | all rejected; not in the bs kitchen or instruments rosters (šargija and gusle are accepted) | yes |
| Perfect repeated gesture >42 on 95.1% of medium war boards | 91.5% with the skill-lab fixed gesture; 89.6–92.2% across 36 fixed gestures; 95% on a 20-board sample | close, not exact |
| Legacy Scale midpoint scores 79–100 | linear midpoint 79–100, mean 93.9 on every route; the midpoint is within ¼ octave of the truth on 100% of boards | yes |
| Compare with sight-1 | sight-1 midpoint 0–86, mean 17.9–19.6; within ¼ octave of the truth on 7–10% of boards; truth reachable on 100% | — |

### Skill table, means (endless-easy / daily-medium / war-medium)

| Game | random | default | fixed | approximate | expert | supplied |
|---|---|---|---|---|---|---|
| nobody | 9.7 / 3.9 / 3.1 | 0 | 0.2 / 0 / 0.2 | **98.5** / 39.6 / 32.3 | 98.5 / 39.6 / 32.3 | 98.5 / 98.3 / 98.3 |
| lockpick | 5.5 / 5.3 / 5.5 | — | 1.4 / 1.7 / 1.6 | 28.5 / 6.7 / 6.5 | 90.3 / 8.0 / 7.7 | 100 |
| scale (legacy) | 55.0 / 54.6 / 55.0 | 63.4 / 56.4 / 56.7 | **93.9 / 93.5 / 93.9** | 83.4 / 80.9 / 80.6 | 100 | 100 |
| touchdown | 2.7 / 3.1 / 2.4 | 18.9 / 7.8 / 7.5 | 1.4 / 4.5 / 3.8 | 39.2 / 7.8 / 7.5 | 97.6 / 7.8 / 7.5 | 100 |
| lasso | 0 | — | 0 | 4.1 / 5.1 / 4.9 | 100 | 100 |
| line | 0 (rejected) | — | 0 (rejected) | 49.8 / 46.6 / 47.2 | 100 | 100 |
| perfect | 36.2 / 31.1 / 31.4 | 15.3 / 14.6 / 15.6 | **72.0 / 68.9 / 69.4** | 72.0 / 68.1 / 68.1 | 96.5 / 96.1 / 96.1 | 100 |
| top | 9.2 / 10.4 / 9.7 | — | 11.5 / 12.3 / 12.3 | 11.7 / 10.8 / 11.3 | 37.6 / 34.7 / 36.1 | 100 |

Gaps this shows:

1. **Nobody Endless:** 16 practice boards cover the whole 12-prompt pool, so memory alone scores 98.5 there.
2. **Lockpick and Touchdown Endless:** 512 practice boards of memory reach 90 and 98 on Endless, but score under 8 on Daily and War. Endless Easy reuses a small pool.
3. **Legacy Scale:** a fixed slider midpoint (93.9) beats approximate knowledge (about 81).
4. **Perfect:** a fixed gesture (about 69–72) equals the approximate tier. The stopwatch target is always 7000 ms, so a fixed 7000 ms press is exact.

## Guest versus backend

- **All 8 games deal through the same generator.** `generateRound` in `src/Arcade.tsx` and the registry `deal` call the same function, with two exceptions:
  - **Scale, plain Endless.** The guest (`usesScalePractice`: no key, kind or challenge) deals `scalePractice`. The piece is the same on 1000 of 1000 boards; the start differs on 997. An untouched guest start scores a mean of 17.1, while the backend legacy start scores a mean of 63.4 (51–74). A keyed backend ticket never uses practice.
  - **Lasso and Perfect, guest Endless.** Seeds are reordered four at a time (`packages/game-core/endlessSpacing.ts`). Over 400 boards, units shared with the previous board: lasso 217 on the backend vs 61 on the guest; perfect 43 vs 5. The backend applies no spacing.
- **Difficulty.** Endless is Easy on both paths. Daily is Medium. Duel defaults to Medium. War is Medium when issued and Hard when it is a local battle.

## Practice screens, by code reading only

| Game | Screen | Where it deals |
|---|---|---|
| scale | `StaffTrial`, `Cluefall` | `scaleTrial`, `cluefall` |
| touchdown | `NextFlight` | `nextFlight` |
| top | `TopGap` | its own gap deal |
| lasso | `LassoWorkshop` | `lasso.generate` Endless, sequential seeds |
| lockpick | `LockpickStudy` | `lockpick.generate` Endless |
| perfect | `PrecisionPractice`, lesson in `src/Perfect.tsx` | `precision` |
| line | `Garden` | `garden` / `canalRoutes` |
| nobody | none found | map practice launches Endless Easy (the 12-prompt pool) |

These screens are not scored by the audit. The mapping comes from imports and the page backgrounds in `src/Game.tsx`.

## Second editions

`audit({registry,edition})` takes a replacement registry and a per-game edition id, which is passed as `Deal.edition`. An edition that the entry does not declare throws `unknown_edition` through `checkEdition`. Strategies that read a round's internal shape need an edition-specific player. Keep the baseline unstamped.

## Limits

- The strategies are scripted models, not players. Aim error is uniform noise.
- The seeds come from `seedFor('gameplay-audit',…)`, not from real tickets. This may explain the 91.5% vs 95.1% gap.
- The Nobody probes use the roster for 2027-01-02.
- Practice screens and guest spacing are only partly measured. No UI, timing or browser check was run.
