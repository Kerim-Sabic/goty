# Cohort lab • 31 December 2026

**Every player here is synthetic.** Behaviour (who comes back, how often, how many rounds, who pays) is a set of labelled assumptions in `ASSUMPTIONS` of [the tool](../tools/cohort-lab.mjs). The rules are the shipped code: round XP, the 40 tiers, chests, per-game ranks, mastery weeks, season dates and SKUs, catalog prices and the realm calls. None of this is real player evidence or a revenue forecast.

## Reproduce

```sh
node --no-warnings --test tests/cohort-lab.test.mjs     # 5 tests, about 1.5 s
node --no-warnings tools/cohort-lab.mjs --out .cache/quality/<you>/cohort-lab.json
```

Options: `--sizes 1000,10000,100000 --days 365 --seed 1 --realms 8`. The full lab takes about 13 s on Node 24.22.1. A run of 100k players over 365 days takes 5.4 s. The report is aggregate JSON written outside the repo (`.cache/` is ignored). Seeds are stable: player *i* plays the same rounds in a 1k or a 100k run, and a 28-day report is identical to the first 28 days of a 365-day run (both tested).

## How it works and what is checked

- **Scores** come from `study()` in [skill-lab](skill-lab.md), which replays each plugin's `validate` and `score` on 128 Daily deals. A player's effective practice in a game is `head + learn × rounds played there`. This picks among skill-lab's practice policies at 4, 16, 64 and 512 rounds, interpolated on a log scale. Each policy is a quantile curve through p10, median, p90, the share at 80 or more and the share at 100, shifted so its mean equals the study mean. Measured error is at most 0.8 points (tested below 1.5). These are scripted policies standing in for people. skill-lab assumes perfect recall, so `learn` is below 1 for people.
- **Exact checks against game-core.** 120 traced players over 63 days are replayed round by round through `consumeDaily` and `reward`, with `settleSeason` after each day, plus `collect`, `seasonXP`, `masteryMarks`, `ledger` and `mayWear`. XP, rounds, streak, per-game count, best and rank sums, chests, season XP, tiers, paid tiers and mastery marks are all equal.
- **Shop draws use their own random stream.** With buying probabilities set to zero or tripled, the same rounds and scores happen (tested). Paid amounts are read from `catalog.ts`. Season SKUs equal `seasonSku()` on the purchase day.
- **Crews** run on 8 real small realms through `world.ts`: `createWorld`, `joinCrew`, `advance`, `finishRound`, `scout`, `raid`, `attack`, `build`, `siegePairs` and `nextSeason`. That is 20,469 calls in 0.15 s. Gold is conserved in every realm season (made − spent = held at the end). The test caught captured relics as a source of gold the first draft missed.

## Population, 100,000 installs on launch day (seed 1)

Overall retention was D1 30.0%, D7 11.6%, D28 4.8%, D90 2.2% and D180 1.4%. For context, GameAnalytics' 2026 benchmarks, as summarised by a third party, give a median D1 of about 22% and D7 of about 4%, and about 40% and 12% for the top 10% of games. **This baseline is optimistic on D7.** The ×0.7 retention case below is the cautious one.

| Day | Rounds per install (mean / p90) | Any game Keeper+ | Legend in a game | 12 chests used up | Tier 40 in some season | One content pool 90% seen | Net € per install |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 3.9 / 7 | 0% | 0% | 0% | 0% | 0% | 0.08 |
| 7 | 9.7 / 23 | 1.3% | 0% | 5.4% | 2.1% | 1.1% | 0.40 |
| 28 | 18.1 / 49 | 5.0% | 0% | 12.7% | 4.2% | 5.4% | 0.43 |
| 90 | 29.4 / 60 | 7.6% | 0.9% | 13.9% | 5.7% | 7.6% | 0.51 |
| 180 | 38.7 / 60 | 8.0% | 1.5% | 13.9% | 6.3% | 8.0% | 0.56 |
| 365 | 51.0 / 60 | 8.0% | 2.2% | 13.9% | 6.3% | 8.0% | 0.61 |

The 1k and 10k runs agree within sampling noise. For example, net € per install at day 365 is 0.61, 0.64 and 0.61 for 1k, 10k and 100k. Content pools are the distinct items study() saw in 128 Dailies, which is a lower bound on each pool: Perfect 5 kinds, Scale 22, Nobody 25, Touchdown 31, Lasso 33, Lockpick 43, Line 128, Top 314.

**By cohort at day 365.** Each line gives the share of installs, then rounds per install, the 12 chests used up, Legend in a game, payers and € per install.
- Casual 45%: 9 rounds, 3.6%, 0.01%, 0.9% payers, €0.03.
- Free 25%: 30 rounds, 11.7%, 1.4%, 3.9% payers, €0.21.
- Invited 18%: 47 rounds, 17.5%, 2.5%, 6.4% payers, €0.36.
- Skilled 8%: 249 rounds, 50.5%, 10.5%, 17.8% payers, €1.28.
- Subscriber 4%: 280 rounds, 55.3%, 13.7%, 82.3% payers, €15.99.

## Findings that rest on the rules, not on the assumptions

1. **The launch season has 14 days.** The pass season live at launch is `season-2026-12-17`. Only 3.7% of its players reach tier 40, against 27% in the first full season (`season-2027-01-14`). A pass bought on launch day sells half a season.
2. **Realm and pass calendars differ.** The server creates a realm on its first join day, giving 2026-12-31 to 2027-01-28 (`server/engine.ts`, `createWorld`). The pass season ends on 2027-01-14. Crew mastery challenges read pass-season dates against the live realm.
3. **Chests run out first.** `earned()` caps at 12, which is 36 rounds. Half of skilled and subscriber players use them all up within 28 days, and nothing replaces them.
4. **Gold has no sink.** In first realm seasons the crews made 399,223 gold and spent 5,412 on 96 buildings. That is the 3-building cap at 36–96 each. About 99% expires at season end. Banners: 53% of those on offer were used. Win rate was 49% of 5,147 attacks.
5. **Solo prestige originally stopped at rank 2.** At 6b3a2bd, four weekly marks could never reach the six needed for rank 3. [Solo mastery](solo-prestige.md) now gives a second path to the same three crew marks. The replay counts each mark once. The simulated population still excludes crew-earned marks.
6. **Premium tiers are waiting unpaid.** In the launch season, 70,893 players reached a premium tier without a pass. These tiers open if the pass is bought while the season runs.

## Commercial sensitivity, 10k players over 90 days (bookings only)

Net = price ÷ (1 + 20% VAT) × (1 − 15% store fee). Price changes would be linear because no price-elasticity evidence exists.

| Case | Net € | € per install | Payers |
|---|---:|---:|---:|
| Base | 5,373 | 0.537 | 7.2% |
| Conversion ×0.5 | 2,648 | 0.265 | 4.3% |
| Conversion ×2 | 7,526 | 0.753 | 10.8% |
| Retention ×0.7 | 4,873 | 0.487 | 6.7% |
| Retention ×1.3 | 5,709 | 0.571 | 7.5% |
| Store fee 30% | 4,425 | 0.442 | 7.2% |

Revenue depends mostly on the conversion assumptions and hardly on retention, because the subscriber cohort carries 4% of installs and most of the money. The subscription cohort's conversion is capped at 100%, so ×2 is less than double.

## Peak load (assumed request mix)

Assumed mix: 2 requests per round, 3 per active player, 6 more per active crew member. The peak hour holds 10% of a day, and minute bursts run at ×3.
- **100k installs on one day:** 1.32 M requests that day, 37 req/s in the peak hour, about 110 req/s in bursts, about 820 concurrent players.
- **100k installs spread over 28 days:** the peak falls on day 27, with 12,941 DAU, 5.7 req/s and 17 req/s in bursts.

These are sizing estimates, not measurements of the server.

## Not modelled or unverified

- Members leave realms and are never replaced. Every realm season after the first is underfilled, which is why crew results above are first-season only.
- No Duel, Siege match play, gifts, events, Petalreach or Nobody crowd drift.
- Scouting uses one scout a day, so the 15% scout use is policy, not rule.
- Subscription renewal uses 30-day steps and an assumed 85% renewal. Google Play's newer 2026 fee model for EEA, UK and US installs is not modelled.
- Cohort shares, activity, rounds and every shop probability are guesses.

Sources, read 2026-12-31:
- [GameAnalytics 2026 summary](https://gamedevreports.substack.com/p/gameanalytics-mobile-and-pc-game) (secondary)
- [Apple Small Business Program](https://developer.apple.com/app-store/small-business-program/)
- [Google Play service fees](https://support.google.com/googleplay/android-developer/answer/112622)
