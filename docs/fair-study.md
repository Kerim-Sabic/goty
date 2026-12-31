# Lighting a realm over 28 days

The [crew economy](crew-investment.md) leaves a completed capital with nothing to buy. Lantern Fair gives crews a choice after construction. The only effect is a decoration that every crew on the map can see. Anyone can decline, and nobody earns XP, map strength or equipment. This feature has no store product or real-money payment.

## Rule in the local playtest

Each member can confirm one light per UTC day for exactly 50 shared gold after their crew owns three buildings. No partial payments. Every crew sees the stage and each player sees their own daily turn. The host withholds the total, individual turns belonging to others, and rival balances. Teammates can still see changes in their own treasury.

On shared maps, let n be joined players and c be total seats (20 or 72). The final target in lights is the greater of 5 and `2n + ceil(11n² / c)`. The target uses the public roster, so it needs no attendance tracking. Thresholds are 2%, 20%, 45%, 70% and 100%. Each stage requires at least its number in lights. The host evaluates progress on each accepted light and keeps every unlocked stage as new members arrive. Completion stops further spending. The realm reset clears the decorations.

The personal campaign has one human contributor and a target of five. Simulated opponents cannot charge the player. A personal map and the shared map keep their own progress.

## What we measured

Run these commands at the repository root.

```sh
node --no-warnings tools/fair-study.mjs --lanterns
node --no-warnings tools/fair-study.mjs 40
node --no-warnings --test tests/fair-study.test.mjs tests/lanterns.test.mjs
```

The first command runs the real [lantern rules](../packages/game-core/lanterns.ts) with synthetic attendance and play from [crew investment](../tools/crew-investment.mjs). For each active player-day, one visit can lead to a light with a 60% assumed probability after the third building. Each crew acts on the map through [world.ts](../packages/game-core/world.ts). The study assumes one visit per day at most. The [two-player check](lantern-fair-play.md) covers repeated actions and competition over the balance.

We compared roster formulas on 40 training seasons for each scenario. The rule above was selected for similar completion times across map sizes. These are results on 80 fresh seeds per scenario. Each median is among realms reaching that stage.

| Realm | Members | Lights at final roster | Median days to stages 1 through 5 | Finished |
|---|---:|---:|---|---:|
| Quiet small | 5 | 24 | 3.5, 7.7, 13.0, 17.6, 23.1 | 68/80 |
| Partial large | 23 | 127 | 1.2, 3.6, 6.6, 9.5, 23.1 | 80/80 |
| Busy small | 18 | 215 | 1.6, 5.5, 11.3, 16.9, 23.9 | 80/80 |
| Busy large | 67 | 820 | 1.3, 5.5, 11.3, 17.0, 24.0 | 80/80 |

Quiet realms include a one-person crew and an empty seat group. In partially occupied realms, two crews join on days 10 and 18. This can stretch the wait after the arch appears. Busy realms include one active crew and three or five busy crews. Outputs are written to `.cache/quality/fair-lanterns.json`.

## Earlier comparison

The second command compares nine participation and amount policies against three targets, with separate calibration seeds and 40 held-out seeds per scenario. The initial policy called `fixed50` permitted spending the entire balance below 50. Those results describe an **up to 50** policy. The playable rule requires all 50.

With participation at 60%, a fixed target by map size left all 40 quiet realms unfinished. A target of 309 gold per member finished in only 13 of 40 quiet realms and around day 12 or 13 on busy maps. Raising the roster to the power 1.25 made later joiners too costly in partial realms. These runs motivated the occupancy adjustment and exact fixed debit above.

These are simulated crews. Nobody measured real attendance, contribution rates or enjoyment. No churn, duels or Siege are modeled. Late arrivals, seasonal participation and the length of the final wait warrant a playtest. Revisit the spending decision if another use for spare gold is introduced.
