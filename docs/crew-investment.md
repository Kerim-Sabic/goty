# Crew gold over a 28-day season

```
node tools/crew-investment.mjs 60      # writes .cache/quality/crew-investment.json
node --no-warnings --test tests/crew-investment.test.mjs   # about 3 s
```

## What exists today (audited)

**The only gold sink** is `build` (`world.ts:288`). It is reached from the server (`engine.ts` `'war.build'`) and the UI (`Game.tsx` construct, `Crew.tsx` preview).
- A crew may hold 3 distinct buildings, never more.
- Prices are 36–96 gold. The most a crew can spend in a season is 96 + 84 + 72 = **252**.

**Income:**
- 1 gold per owned tile per hour, ×1.2 with a market (`income`). A festival-twist landmark tile pays 4.
- Relics found by scouting or capture pay 20 (40 in relic-rush). A ruin cleared above 65 pays 50 (100 in rich-ruins).

**Season reset:** `nextSeason` calls `createWorld`, so every crew restarts at 0 gold. Nothing carries over.

## Model
Every move uses the same functions as the server, including `createWorld`, `joinCrew`, `advance`, `finishRound`, `scout`, `raid`, `targets`, `attack` and `build`. The command above uses 30 training realms per map size and a separate 60 held-out realms per size. Small maps have four crews and large maps have six.

The crews are **synthetic**. Attendance and scores are assumed, not observed:

| Profile | Members (share of limit) | Chance a member plays daily | Rounds | Attacks | Score |
|---|---|---|---|---|---|
| sparse | 30% | 35% | 1 | 2 | N(50, 15) |
| active | 60% | 70% | 3 | 4 | N(58, 14) |
| busy | 100% | 90% | 5 | 5 | N(62, 12) |

- Each crew follows one build order: economy (market, beacon, wall), reach (watchtower, road, harbor) or defence (wall, beacon, watchtower).
- It builds as soon as an online member can afford the next building.
- Gold is conserved exactly per crew in the test: made = spent + retired + given + unspent.

## Live rules (held-out)

| Map, crew | Day of 1st / 2nd / 3rd building (p50) | 3rd building p90 | Gold made p50 | Unspent at season end |
|---|---|---|---|---|
| small sparse | 1.3 / 2.7 / 4.1 | 6.8 | 5,800 | 96.6% |
| small active | 0.7 / 1.3 / 1.7 | 2.7 | 10,512 | 98.1% |
| small busy | 0.5 / 0.9 / 1.1 | 1.5 | 31,324 | 99.4% |
| large sparse | 1.0 / 1.7 / 2.5 | 4.0 | 5,654 | 96.7% |
| large active | 0.5 / 0.9 / 1.1 | 1.5 | 13,694 | 98.5% |
| large busy | 0.4 / 0.6 / 0.8 | 0.9 | 35,420 | 99.5% |

- **The 99% expiry observation reproduces** for busy crews. Active crews leave 98–98.5% and sparse crews about 96.6% unused.
- Every crew affords all three buildings. Affordability is never the constraint; the cap is.
- **Shared strategic spending lasts about 1–4 days** (p50 for the third building); the sparse-crew p90 is 6.8 days. Gold is meaningless for the remaining 3+ weeks on both map sizes.
- **Dominance:** active crews end with a median 16 (economy), 15 (reach) or 17 (defence) tiles. No build order clearly dominates. This comparison is coarse, because start positions differ between crews.

## Prototype alternatives (labelled; never activated)

| Prototype | Days to 3 buildings (p50) | Unspent | Effect on battles |
|---|---|---|---|
| **A. Scaled prices ×12** (same buildings, 432–1,152 gold) | active 5.3–6.5, sparse 9.4–9.8, busy 3.2–4.4 | 59–93% | Buildings arrive later |
| **B. Shared cosmetic festival** | unchanged | 0.4–3.8% | None: territory identical to live in the test |

### A. Scaled prices ×12
- It stretches decisions into the second week for active and sparse crews, but leaves most gold idle.
- Busy crews still finish by day 4.
- It changes battle timing, because buildings arrive later. It needs balance review.

### B. Shared cosmetic festival
How it works:
- Once a crew's three buildings stand, its gold goes into a realm-wide landmark festival with five tiers of decorations.
- The festival has no income, battle, defence or paid effect.
- Tier totals are 10/25/45/70/100% of 0.8 × the median live idle gold on the training seeds: 45,525 gold on small maps and 87,369 on large maps.

Held-out results:
- Tiers land on days 4.3 / 7.6 / 11.6 / 16.9 / 23.2 (small) and 3.6 / 6.9 / 11.1 / 16.4 / 22.8 (large), p50.
- All tiers were reached in all 60 realms. The p10–p90 spread of the final tier is about ±1 day.
- Credit follows gold made: busy crews give 61.5% of the pot (60.8% of gold made), active 28.6%, sparse 10.0%.

## Recommendation
Prototype **B** first:
- It keeps every rule, price and battle outcome.
- It gives gold a visible shared purpose for the whole season on both map sizes.
- It ends with the season.

Keep the three-building rule as the strategic choice. Consider a mild version of A only after real data on when buildings are bought.

## Risks
- **Synthetic numbers:** crews and tier sizes come from assumed attendance. Calibrate tiers on real realm income before use. Otherwise a quiet realm may never see the last tier, or a busy one finishes it in week 1.
- **Uneven credit:** busy crews dominate festival credit. Show the realm's progress as shared, not as a crew leaderboard.
- **Paid creep:** if festival items become purchasable or boost anything, they stop being cosmetic.

## Limits
- Raids and twists are included only as `world.ts` applies them.
- Siege, duels, chat, the Golden Hex economy and player churn within the season are not modelled.
- Nothing was run against the server, the UI or real player data.
