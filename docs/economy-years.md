# Economy years · 1 January 2027

Two years of scripted play, earning, claiming, buying, refunding, cancelling and restoring, run one day at a time through the shipped rules. [The tool](../tools/economy-years.mjs) makes no network calls and has no dependencies. It runs on Node 24 under Linux and Windows.

**What is real and what is assumed.**
- **Real:** every rule call.
  - Rounds: `consumeDaily`/`reward`.
  - Chests: `collect`.
  - Pass: `settleSeason`, `ledger`, `mayWear`, `wear`, `kit`.
  - Ownership: `rights`, `planTerms`, `mirrorRights`.
  - Monthly looks: `canClaimMonth`, `chooseMonthly`.
  - Event seals: `evaluateEventsCalendar`, `claimEventDistinction`.
  - Free sets: `earnedCollections`.
  - Solo map: `world.ts` and `practice.ts`, driven the way `src/campaign.ts` drives them.
  - Backups: `restoreBackup`/`publicBackup`.
  - Settlement: the local server, `server/local.ts`.
- **Replica.** The simulation follows `20270101130000_wardrobe_coverage.sql`, which replaces the function in `20270101002000_wardrobe.sql`. With scratch PostgreSQL configured, the parity test verified the returned inventory and every claim row after each call in three recorded histories and six additional overlap histories. These histories cover reassigning a claim, expiration, simultaneous reversals, a second plan refunded first, an outdated notification and a later purchase. The test explicitly skips without the database.
- **Store configuration assumed, not verified:** every SKU (each dated pass, `plus-month`, `plus-year`) has its own entitlement. If production puts several dated passes behind one shared entitlement, `rights()` returns only the one the entitlement names, and every pass, restore and "buying late opens everything" figure below is too high. A test pins this (measured: two passes behind one entitlement give 1 right and 0 of 30 premium tiers for the older season, against 2 rights and 30 when each has its own).
- **Assumed:** the 14 scripts in `SCRIPTS`: who plays when, how many rounds, what scores, what they buy. They are test scripts, not players. Nothing here is an estimate of users, conversion or revenue. "List €" is the sum of `catalog.ts` prices for the purchases a script made, not income.

## Run it

```sh
node --no-warnings --test tests/economy-years.test.mjs             # 20 tests (2 skip without PostgreSQL or ECONOMY_FULL), about 26 s
node --no-warnings tools/economy-years.mjs --days 7                # smoke, about 1 s
node --no-warnings tools/economy-years.mjs --out .cache/quality/<you>/economy-years.json   # 730 days, about 77 s
ECONOMY_FULL=1 node --no-warnings --test tests/economy-years.test.mjs   # adds the full two-year case
```

**Bounds.**
- At most 2 worker threads. Only the main thread may start workers; a worker that tries throws.
- Each worker has a 224 MB V8 heap limit.
- A watchdog stops every worker and the run when process RSS passes 600 MB. `ECONOMY_MAX_RSS_MB` can only lower that limit; the test proves the stop at 60 MB.
- `days` must be 1 to 1095.

**Measured.** The updated 730-day run peaked at 284 MB RSS and took 81.64 seconds on the development machine. A single script peaks at 75–162 MB.

An early draft without these guards reached 38 GB on 1 January 2027. Workers inherit `process.argv`, so each worker re-ran the command-line entry and started more workers.

The outputs are reproducible: the same script gives the same report, which is tested. Horizons are days 1, 7, 30, 90, 180, 365 and 730 from launch on 2026-12-31.

## Proven by the tests

- **Paying buys no gameplay, within what is modelled.** Each of the 10 paid scripts is compared with its free twin (same rounds, same scores). The comparison covers only the fields `gameplay()` lists and only the modelled modes (no Duel, Siege, raids, gifts, Petalreach or other humans), so it says nothing about those. The full 730-day comparison is the `ECONOMY_FULL=1` test and the JSON report, not the default test run. Fields compared at every horizon:
  - XP, rounds, streak, stats, Dailies, scouts and banners are identical;
  - so are crew gold, buildings, visible tiles, held tiles with scores, and history.

  The test also compares them day by day for five scripts. The one difference, the reinstall without a backup, is expected.

  The local server gives the same ticket seed, score 70, stored result and streak to a player who owns everything and to one who owns nothing.
- **One settlement per key.** A second and third `round.finish` with different moves return the stored 70 with `repeat:true`. Starting again after settlement answers `daily_used`.

  Repeating `consumeDaily` or a Daily `reward` throws. `collect` at 12 chests, `settleSeason` and `mirrorRights` are idempotent.

  Two store rows for one pass yield one right. With one of two rows refunded the pass stays; with both refunded it closes (day 9 of the `duplicate` script: owned `[]`, 0 premium tiers, €11.98 list refunded).
  A stale webhook: on day index 9 a snapshot from day 7, which still lists the pass, arrives after both refunds. The stored inventory stays `[]` (counted only because the snapshot differs from the stored one). The same content as a newer snapshot does grant it, so the guard is what decides. A snapshot in the same millisecond as the refund also changes nothing (replica).
  Checkout reconciling before charging (`src/checkout.ts`) is **not exercised here**.
- **Refunds close exactly what they paid for.**
  - Starter refunded on day 2: it is gone on day 3.
  - Season-2 pass refunded: its premium tiers close (paid tiers open → 0) and free tiers stay.
  - A paid charm worn before the refund stays in `keepsakes.kit` but is no longer worn.
  - A refunded monthly term removes only its own claims (October and November 2027). The seven looks from the first plan stay. A new plan claims the current month again.
  - The annual plan refunded on day 100 removed its **4** claims (3 at day 90, April added before the refund) and reset the worn look once (`skinResets` 1). Tested on the first 182 days.
  - Both Plus terms at one claim (replica, tested): the claim stores the other term's start. Refunding the first term rebinds the look to the other term and keeps the claim time; it is removed only when the other term is refunded, or for legacy rows when no other term is verified. Nothing is granted by a refund.
- **Cancellation.** A plan cancelled on day 181 still runs to the end of its paid term and keeps all 7 claims afterwards.
- **Buying late opens everything.** A pass bought on the last day opens the same tiers as one bought on the first, on days 14, 42 and 70.
- **Restore** (day 400 reinstall, tested exactly). With a backup: XP 277,359 → 277,359, 450 premium tiers, 15 passes. Without: XP 277,359 → 0, 0 premium tiers, the same 15 passes. By day 403 they differ by 450 to 25 premium tiers and 279,450 to 1,982 XP. A crafted backup listing a pass or item the store does not list restores to exactly the verified list. A worn look and capital survive a restore when the store still lists them and are dropped when it does not (this needed `backup.ts` to keep the choice; it does now).
- **Settling once a day equals settling after every round.** That shortcut is used for speed.

## Two years, selected scripts (day 730)

| Script | Rounds | Legend games | Tier-40 seasons | Premium open | Wearable tiers | Monthly looks | Seals | Unlocks in last 30 days | Scouts unspent | Gold expired | List € |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| free-casual | 939 | 1 | 0 / 27 | 0 | 6 | 0 | 1 | 2 | 684 | 137,482 | 0 |
| free-regular | 9,441 | 8 (from day 94) | 27 / 27 | 0 | 10 | 0 | 11 | 7 | 8,295 | 382,131 | 0 |
| free-grinder | 38,676 | 8 | 27 / 27 | 0 | 10 | 0 | 11 | 7 | 37,272 | 770,352 | 0 |
| pass-first-day | 9,441 | 8 | 27 / 27 | 810 | 40 | 0 | 11 | 38 | 8,295 | 382,131 | 161.73 |
| plus-monthly | 9,441 | 8 | 27 / 27 | 0 | 10 | 12 | 11 | 7 | 8,295 | 382,131 | 109.78 |
| reinstall-fresh | 4,270 | 8 | 13 / 27 | 390 | 40 | 0 | 0 | 38 | 3,734 | 367,642 | 161.73 |

All rows, every horizon and the event logs are in the JSON report.

`pass-last-day` shows 780 premium tiers against 810. The 27th season's last day falls after day 730, so that pass had not been bought yet.

## Weaknesses to address, by evidence

1. **The pass track is used up in days.**
   - The median regular player reaches tier 40 on day 4 of a 28-day season; the grinder on day 1.
   - The casual script never reaches it (best 6 of 10 free tiers).
   - So a regular pass holder has 24 days a season with nothing left on the track.
   - *Proposal:* scale tier XP with the season, or add repeatable post-40 rewards that are cosmetic only. Keep the 2,400 XP mastery gate, or re-measure it.
2. **Long-term unlock drought for free players.**
   - From day 180, free-regular gets 6–7 new unlocks per 30 days and has 23–24 days with nothing new.
   - Free-casual gets 0–2 per 30 days.
   - A pass holder gets 37–38, mostly premium tiers.
   - Chests end for good after 36 rounds: day 2 for regular, day 25 for casual.
   - Legend in all 8 games comes by day 94 for regular; after that games give only XP.
3. **Scouts inflate with no sink.** One scout per round and about one spendable per day.
   - Free-regular holds 8,295 unspent after 2 years (12% spent). The grinder holds 37,272.
   - `nextSeason` carries them forward.
   - *Proposal:* cap or convert them, for example into map reveals in the next season. Tell players the cap.
4. **Crew gold is 96–97% waste.**
   - Free-regular made about 395,000 gold, spent 13,232 and lost 382,131 at 26 realm resets.
   - Spending is capped at 502 a season: 252 for 3 buildings plus 250 for 5 lanterns.
5. **Live events end on 2027-04-08.**
   - After day 98 no seal can be earned. Regular players stop at 11 seals and casual at 1.
   - The schedule must be extended before then, or event cadence becomes a retention cliff.
6. **Plus's monthly looks run out after 12 claims.** The key is the calendar month, so a second year of Plus brings no new look. Plan a second cycle of looks or another monthly reward before month 13.
7. **Reinstalling without a backup destroys paid value.**
   - Passes restore, but the XP that opens their tiers lives only on the device.
   - Also lost: 11 event seals that can no longer be earned, and 420 opened premium tiers.
   - *Proposal:* prompt for a backup at purchase, or keep per-season XP with the account.
8. **`save.daily` grows without limit**, 8 keys a day: 5,840 keys, 96 KB, after 2 years. The whole save is 182 KB.
   - `consumeDaily`+`reward` copy the record on every Daily round. On this desktop Node, one round costs 0.007 ms with an empty record and 3.65 ms at 5,840 keys.
   - This also slows the simulation.
   - Only the current streak, the archive and Scale revisions need old days. Consider pruning, or an index by month.
9. **A refund of an earlier monthly term cannot revoke its look.** (This is the single-plan renewal case, a tested limit; the two-plan overlap is covered in the replica above.) `planTerms` sees only the latest subscription row. This is a tested limit, and it is by design in `receipts.ts`, so after a renewal "refund last month" keeps that month's look. Decide whether that is acceptable. Fixing it needs per-transaction history from the provider.
10. **Hero level is unbounded** (2,026 for regular, 9,963 for grinder). It stops meaning anything after a few months.

## Keeping a covered claim

[The migration](../supabase/migrations/20270101130000_wardrobe_coverage.sql) records the start of the other plan only when both terms are independently verified in the same environment at claim time. After an exact refund, an unrefunded recorded second term keeps the look, even after expiry. For an older row without that information, the fallback needs a currently verified alternate that started by the original claim. A later purchase cannot recreate it. An old refund that the provider no longer returns remains an evidence gap. No production migration ran.

See the [account backup checks](backup-selections.md) and [store mapping check](store-coverage.md). A correct local simulation gives no evidence about a particular app store configuration.

## Not modelled

- Duel, Siege and raids.
- Gifts and Petalreach.
- Atlas cards, so Harbor, the 24-card set, is unreachable and "sets" tops out at 4 of 5.
- Other humans' crews.
- Billing retry and grace. A monthly term is 30 days.
- Store-side refund windows.
- The store's entitlement configuration (see above), and RevenueCat behaviour generally: modelled from the repo's rules, not checked against a sandbox.
- Real devices: all timings are desktop Node 24.22.1.
