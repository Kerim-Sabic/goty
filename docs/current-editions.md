# Current editions: settlement from issued tickets

`tests/current-editions.test.mjs` proves that each current edition settles, on every route, to the score that a local replay of the issued ticket gives. It drives the real engine (`server/engine.ts`) through the real `server/registry.ts`, with no fake plugins, on the in-memory store from `server/testkit.mjs`.

Run it:

```
node --no-warnings --max-old-space-size=256 --test --test-concurrency=1 tests/current-editions.test.mjs
```

The January 1 suite includes thirteen checks. The last three cover the advertised Instinct range and regional Nobody catalog on freshly issued tickets.

## What it covers

**Editions.** discovery-1 (Nobody), words-1 (Lockpick), atlas-1 (Touchdown), instinct-1 (Perfect), links-1 (Lasso), compare-1 (Top), and To Scale sight-1 via `scaleSchedule`. Legacy boards are covered for each of them. The first test pins three lists to each other: the registry's offered editions, `readyEditions` and `CLIENT_EDITIONS`.

**Routes.**
- Endless: every game, in the en/bs/hr/sr locales, for both current and old clients.
- Endless variants: Lockpick four, Perfect calm, Lasso calm, Touchdown europe/oceania, Instinct `range-1` and `range-2` with their Calm options, Nobody `field-1` and `field-2`.
- Shared Daily on `localSchedule`: two players get one seed and the words-1 `dailyWord`, and a second ask answers `daily_used`.
- Daily without a schedule stays legacy.
- Duels: both seats get the creator's stamp and seed.
- War attacks: the ticket is medium and stamped, and `captured` equals `score > target`.
- Raids: the ticket is hard with target 65, and `cleared` equals `score > 65`.

**Each settlement, in order:**
1. `too_fast` is answered inside the floor.
2. Lasso tickets carrying a board: finishing without the receipt answers `upgrade lasso:positions-1`.
3. Junk moves answer `invalid_moves`.
4. Perfect moves settle. `elapsedMs` is the server's own clock, and the score equals the local replay.
5. A retry with the same moves, and a retry with junk, both answer `repeat` with the stored score. A retry never rescores.

**Refusals.** Old clients are refused `upgrade edition:X` or `upgrade scale:sight-1` on Daily, on joining a duel, and on war and raid. For war and raid the test also checks that no banner is spent, so the refusal comes before anything is written.

**Instant finishes.** 12 boards per game, for current and old clients, with perfect moves sent 0 ms after the deal. None may settle.

**Nobody counts.** discovery-1 answers are stored under `d1.` and legacy answers under plain keys. Neither set appears in the other's later snapshots. Snapshots list every dealt prompt, including ones with no answers yet (`{}`), so the test compares only prompts that have answers.

**Queue recovery** (`src/finishQueue.ts`), for 14 game/route/variant cases:
- A finish whose reply was lost is journaled, round-tripped through JSON, read back with `readQueue` and `nextFinish`, and retried. The retry answers `repeat` with the same score.
- A queued finish that never reached the host settles on its first delivery, with the local-replay score.
- A different account never sees the entry.

## Findings

1. **Defect, now fixed: instinct-1 had no time floor on 1608 of 4000 Endless/duel boards.** On those boards, perfect moves settled 100 at 0 ms, while legacy Perfect has a floor of at least 900 ms. Reported to the integrator. The fix applies in core too: the floor is now `tests.length*300` plus the measured ms, with 5 ms total rounding tolerance. The instant-finish test passes on the fixed code.
2. **Not a defect: a timed Lasso round pays its speed bonus by elapsed time.** The bonus is full at 30 s and zero at 120 s. A perfect timed finish at the test's 60 s is therefore 4×20 + round(20·60/90) = 93, and a calm round is always 100. The test asserts the exact value from `lassoSpeed`.
3. **By design: Lasso board receipts are stamped only for clients that declare `lasso:positions-1`.** An old client's Endless or duel ticket carries no board and settles on pulls alone. The test asserts that only casual tickets can lack a board.

## Limits

- The client deal is mirrored through the registry's `deal` from the ticket fields. `generateRound` in `src/Arcade.tsx` is React Native code and cannot be imported in Node.
- Only the memory store is exercised. The SQL backend is not.
- The clock is fixed at 2027-02-01 10:00 UTC, with a 60 s play time and one Nobody answer time (4 s). Other durations are covered only through the floor probe.
- Nobody's "perfect" is the cheapest accepted pick, so the test asserts 0 < score ≤ 100 there rather than an exact maximum.
- Independent verification against a deployed backend remains open.
