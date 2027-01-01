# Daily exposure

## Stamped Nobody candidate

Run the 44-question candidate from the project root using Node 24. The default remains the unstamped benchmark below.

```sh
node --max-old-space-size=384 --no-warnings tools/daily-exposure.mjs --almanac
node --max-old-space-size=384 --no-warnings tools/daily-exposure.mjs --almanac --json
node --max-old-space-size=384 --no-warnings --test --experimental-test-isolation=none tests/daily-exposure.test.mjs
```

The optional date pair must fall within 2027-01-01 through 2031-12-31 UTC inclusive. The API accepts `{almanac:true}` as the fourth argument to `dailyRound` or fifth to `simulate`. Only Nobody gets the day and `almanac-1` stamp. The runner calls the [registry](../server/registry.ts) with the normal date seed and empty midnight snapshot. It reads [the actual result](../packages/game-core/nobody.ts) for each simulated timeout. This measures an opt-in candidate with a fixed bank, no actual submissions or activation.

The 1,826 registry deals per language gave the same sequence hash **2911837580** using `seedFor(...rows.map(row=>row.items.join(',')))`. No day repeated a family or eligible answer QID. The table counts hits on any of the preceding seven dates, starting with empty history. The legacy and stamped rows share the same counting rules.

| Prompt exposure | 7 days | 30 days | 365 days | 1,826 days |
|---|---:|---:|---:|---:|
| Legacy unique | 21 | 25 | 25 | 25 |
| Candidate unique | 35 | 44 | 44 | 44 |
| Legacy recent | 14/35 | 108/150 | 1,446/1,825 | 7,214/9,130 |
| Candidate recent | 0/35 | 18/150 | 356/1,825 | 1,867/9,130 |

Prompt reuse fell from 79.014% to 20.449%. With a complete prior week the candidate rate was 1,867/9,095 (20.528%). There were zero adjacent repeats, 1,214 days with at least one recent prompt and 20 with all five recent. The 1,796 unordered sets gave 1,825 distinct orders. Of the 1,867 hits, 1,835 occurred in previously unseen sets. Individual prompts appeared 112–314 times, with at most 29 intervening days absent.

**Replenishment priority.** Start with unrelated medium questions, then easy ones. The first 90% appeared by day 10 and all 44 by day 15. All 1,797 rolling 30-day starts covered the entire pool. A player visiting daily over any complete month here would exhaust the prompt inventory. More varied reveals can still teach additional answers. The two easy and two medium slots each consume 16 distinct questions across eight days if no previous-week repeats are allowed. Both pools have exactly 16, leaving no slack for incompatible combinations or rotation. To support 30 consecutive days without any prompt reuse would require at least 60 easy, 60 medium and 30 hard, before family and topic constraints. These are capacity bounds, not forecasts of how a new bank will schedule.

| Tier | Available | Recent / slots | Rate | Full pool reached |
|---|---:|---:|---:|---:|
| Easy | 16 | 787/3,652 | 21.550% | Day 12 |
| Medium | 16 | 982/3,652 | 26.889% | Day 11 |
| Hard | 12 | 98/1,826 | 5.367% | Day 15 |

The edition's 18 families repeated in 7,215/9,130 slots (79.025%). Seven-day overlap in eligible answer memberships was 121,618/557,158 (21.828%), with 2,637 distinct QIDs. This weights longer lists more heavily. `overlap` counts eligibility across the full panels and same-day collisions separately. `layers.shownQid` counts only displayed examples. Catalog topics were geography 2,834, awards 2,277, science 1,096, everyday 753, nature 523, culture 513, language 314, sport 310, games 261 and history 249. The legacy audit groups some topics differently.

### Recall and reveal

The recall bot times out on first encountering each prompt, remembers the first example forever and replays that exact name in three seconds. Each replay passed validation and the registry time floor. All first-week scores were zero because all 35 prompts were new. The timeout-list audit is separate. It asks what five ordered QIDs a timeout would reveal in **every** slot, even when the bot would answer. The legacy list was fixed for each of 25 questions. The candidate's `firstExample` is the lowest estimate among those shown, which can differ from the panel minimum. `showsMinimum` includes ties.

| Locale | Distinct timeout lists | Recent shown QIDs / 45,650 | Mean first 30 | Mean first 365 | Mean days 31–1,826 |
|---|---:|---:|---:|---:|---:|
| EN | 6,935 | 3,367 | 62.500 | 86.989 | 89.197 |
| BS | 6,955 | 3,370 | 63.433 | 88.101 | 90.305 |
| HR | 6,945 | 3,372 | 63.367 | 88.033 | 90.234 |
| SR | 6,965 | 3,381 | 62.967 | 87.718 | 89.938 |

BS and HR still trigger `recall-90`. All four trigger `majority-family-recent` (at least half) and `full-bank-within-month` (first complete coverage within 30 days). Any repeated family or QID on a single day triggers `same-day-collision`. The [separate reveal experiment](almanac-examples.md) allows a bot to improve its remembered answer, so its scores answer a different question. Neither simulation measures player learning.

## Legacy baseline at 6888fc9

**Prioritize Nobody Said That.** All 25 eligible prompts appeared by January 23. Across 1,797 possible 30-day starts, 1,756 covered all 25 and the remaining 41 covered 24. A new order or topic mix can still reward the same memorized answer. Lasso shows why a repeated family alone is weaker evidence of exhaustion.

## Reproduce

Node 24.22.1, one process, no services. From the project root run

```sh
node --max-old-space-size=300 --no-warnings tools/daily-exposure.mjs
node --max-old-space-size=300 --no-warnings tools/daily-exposure.mjs --json
node --max-old-space-size=300 --no-warnings tools/daily-exposure.mjs 2022-01-01 2026-12-31 --json
node --max-old-space-size=300 --no-warnings --test --test-concurrency=1 tests/daily-exposure.test.mjs
```

The tool writes aggregate results to stdout only. Run at the stated revision with the audit files present. The tool imports the checkout, so future changes to the generator or content can change the result. The tests pin the baseline. No scheduler, score, ticket or content changes.

[Daily issuance](../server/engine.ts) and [local launch](../src/Game.tsx) both use `dailySeed(game, UTC date)`, medium difficulty and no variant. [The runner](../tools/daily-exposure.mjs) calls [the actual registry](../server/registry.ts) for every date, game and locale, 58,432 deals per five-year window. It uses the unstamped To Scale rules shared with offline Daily, excluding optional server revisions and Endless spacing. Nobody uses a dated midnight snapshot with empty counts to apply the shipped roster and priors without real crowd data. The prompt schedule is independent of those counts. The simulations hold this build fixed and assume every Daily is played. Neither window represents observed traffic.

## What repeats

A slot repeats if its item appeared on **any of the previous seven UTC dates**, regardless of position or partners. Count a hit once even if the item appeared on several dates. Update history only after the entire day. The first seven days use available history, starting empty. A whole round signature is a sorted multiset of its items, with ordered sequences counted separately. Versions, seed numbers, clocks and translated spelling do not create new items.

Each cell gives **distinct items · recent slots / total slots (percent)**. Columns are consecutive prefixes from 2027-01-01 UTC through 2031-12-31 inclusive, including 2028-02-29. Single rows apply separately to each of EN, BS, HR and SR. Percentages rounded.

| Item | 7 days | 30 days | 365 days | 1,826 days |
|---|---|---|---|---|
| Nobody prompt | 21 · 14/35 (40%) | 25 · 108/150 (72%) | 25 · 1446/1825 (79.23%) | 25 · 7214/9130 (79.01%) |
| Lockpick target EN | 7 · 0/7 (0%) | 21 · 4/30 (13.33%) | 50 · 42/365 (11.51%) | 50 · 243/1826 (13.31%) |
| Lockpick BS | 7 · 0/7 (0%) | 22 · 4/30 (13.33%) | 69 · 35/365 (9.59%) | 69 · 184/1826 (10.08%) |
| Lockpick HR | 6 · 1/7 (14.29%) | 23 · 3/30 (10%) | 67 · 45/365 (12.33%) | 67 · 200/1826 (10.95%) |
| Lockpick SR | 6 · 1/7 (14.29%) | 26 · 3/30 (10%) | 68 · 36/365 (9.86%) | 69 · 188/1826 (10.30%) |
| Scale object | 6 · 1/7 (14.29%) | 17 · 6/30 (20%) | 22 · 95/365 (26.03%) | 22 · 513/1826 (28.09%) |
| Touchdown city | 7 · 0/7 (0%) | 23 · 3/30 (10%) | 32 · 83/365 (22.74%) | 32 · 392/1826 (21.47%) |
| Lasso group EN | 22 · 6/28 (21.43%) | 32 · 62/120 (51.67%) | 33 · 878/1460 (60.14%) | 33 · 4450/7304 (60.93%) |
| Lasso BS | 19 · 9/28 (32.14%) | 32 · 66/120 (55%) | 33 · 869/1460 (59.52%) | 33 · 4443/7304 (60.83%) |
| Lasso HR | 19 · 9/28 (32.14%) | 32 · 62/120 (51.67%) | 33 · 884/1460 (60.55%) | 33 · 4407/7304 (60.34%) |
| Lasso SR | 17 · 11/28 (39.29%) | 32 · 66/120 (55%) | 33 · 887/1460 (60.75%) | 33 · 4441/7304 (60.80%) |
| One Line equivalent board | 7 · 0/7 (0%) | 30 · 0/30 (0%) | 364 · 1/365 (0.27%) | 1792 · 2/1826 (0.11%) |
| Perfect test kind | 5 · 16/21 (76.19%) | 5 · 85/90 (94.44%) | 5 · 1089/1095 (99.45%) | 5 · 5464/5478 (99.74%) |
| Top That comparison | 70 · 0/70 (0%) | 270 · 12/300 (4%) | 1964 · 145/3650 (3.97%) | 4716 · 650/18260 (3.56%) |

All six supplied snapshot figures reproduce to their stated precision. No original snapshot script was supplied or found. [Calendar](../tools/calendar.mjs) checks 90 days including adjacent Nobody overlap. [Progression study](../tests/progression-study.mjs) checks 112 English days and counts days with adjacent overlap. [Skill lab](../tools/skill-lab.mjs) defaults to 1,024 days from 2026-12-31, with similar slot definitions, empty snapshots and a reveal-memory experiment. [Content seasons](../tests/content-seasons.mjs) concerns Endless and Weekly. None establishes the original window or denominator.

**Sensitivity.** With a complete prior week, Nobody has 7200/9095 (79.16%). Only 1807 slots match yesterday. Across the five years there are 1,825 ordered sequences and 1,791 unordered sets. Yet 1,824 days have at least one recent question and 542 have five. Of 7,214 hits, 7,077 occur on the first appearance of a set. Excluding all new sets leaves 137/175 recent slots (78.29%). That filter asks a different question and discards most encounters. A strict seven-day exclusion at five slots a day would require at least 40 prompts in eight consecutive days.

**Independent earlier window.** Applying the same fixed rules to 2022-01-01 through 2026-12-31, including 2024-02-29, gives Nobody 7229/9130 (79.18%), Lockpick 226/188/175/173 hits per 1826, Lasso 4427/4469/4459/4424 per 7304 (EN/BS/HR/SR), Scale 527/1826, Touchdown 374/1826, One Line 0/1826, Perfect 5465/5478 and Top That 520/18260. Distinct counts match the later window except One Line (1,803) and Top That (4,771). Nobody first covers all 25 on day 13 in this window.

## Concentration and exhaustion

Days to reach 90% and 100% of the finite primary bank count January 1 as day one. Rolling ranges count unique items over every complete 30-day window. Frequency is appearances per observed item. Drought is the longest run of absent dates strictly between two occurrences of the same item. One-time items have no completed gap. No extrapolation from short windows to unknown generator capacities.

| Game | Days 90% / 100% | Rolling 30 min–max | Frequency min–max | Max drought |
|---|---|---|---|---|
| Nobody | 15 / 23 | 24–25 | 280–451 | 45 |
| Lockpick EN | 140 / 218 | 16–29 | 23–52 | 390 |
| Lockpick BS | 150 / 338 | 18–29 | 15–35 | 498 |
| Lockpick HR | 139 / 312 | 18–30 | 15–42 | 491 |
| Lockpick SR | 163 / 458 | 18–29 | 18–39 | 475 |
| Scale | 43 / 71 | 12–21 | 66–108 | 150 |
| Touchdown | 67 / 154 | 14–26 | 37–71 | 298 |
| Lasso EN | 14 / 32 | 28–33 | 177–395 | 99 |
| Lasso BS | 19 / 52 | 29–33 | 172–427 | 74 |
| Lasso HR | 20 / 31 | 28–33 | 161–417 | 79 |
| Lasso SR | 19 / 63 | 29–33 | 156–427 | 71 |
| One Line | unknown | — | 1–2 | 1657 |
| Perfect kinds | 2 / 2 | 5–5 | 1070–1123 | 9 |
| Top That | unknown | — | 1–51 | 1729 |

## What a repeat teaches

- **Nobody.** The first question always comes from 13 medium prompts. The other four draw without replacement from the remaining easy and medium pool. Total 5,493 medium and 3,637 easy, no hard. The audit groups 4,405 geography slots (including subdivisions and capitals), 2,130 awards, 1,228 everyday and culture, 1,065 science and nature, 302 presidential history. These are explicit analyst labels. Eligible roster size ranges from 12 to 199, median 50. Each language yields only 25 distinct ordered lists of the five lowest-hand answers after a timeout. Time out on each new question, remember just the first example, then reuse it in three seconds. All generated replays validated against the game and registry time floor. Mean Daily scores over the first week were 38.86–39.00, through day 30 were 81.67–81.83, and on days 31–1826 were 98.32/98.17/98.29/98.12 (EN/BS/HR/SR). Perfect memory and empty crowd counts are deliberate stress assumptions. Real submissions and later rulings can change the examples.
- **Lasso.** Each medium board draws two groups from one domain and one each from two others. The six English domains appeared 1,149–1,246 times each. Actual four-word answers repeated within a week only 61/32/33/38 times per 7,304 slots. Individual words repeated 9051/8018/7894/7923 times per 29,216. Recurring groups frequently ask for a new combination.
- **Lockpick.** One five-dial target daily. Dial equality patterns number 5/6/7/7, respecting digraphs. Repeated letters occur on 14.6/34.4/31.1/28.6% of deals. Uniformly trying each medium bank word as a first probe against the medium bank leaves a mean 4.03/6.61/6.27/6.40 candidates including the truth, weighting targets by actual dates. This uses real feedback vectors, not a human solve rate or optimal opener.
- **To Scale.** The 22 targets have 169 observed directed target/reference pairs. Only 119 pairs repeat within a week, yet the target truth is unchanged. Height/length/diameter split 1255/411/160. Scoring the supplied starting value yields 42–70, median 57.
- **Touchdown.** The same 32 city IDs occur from 128 city/quadrant combinations (latitude sign and wrapped longitude relative to destination). Those combinations repeat 114 times within a week. Initial great-circle distance ranges 2,670–5,558 km, median 4,054 km. A new approach can still reward known coordinates.
- **One Line.** There are 1,822 distinct raw wall and waypoint layouts. Canonicalize the eight square symmetries and reversal of clue order to get 1,792. The shipped solver, capped at 15,000 nodes as in generation, returns 1,725 canonical paths, 10–29 turns with median 19. This samples one solution per board and does not prove uniqueness.
- **Perfect.** All ten trios and 60 orders occur. Under full generated test parameters only 260/5478 slots repeat within a week, with 4,419 unique tasks. Stopwatch appears on 58.6% of days with the same seven-second goal. Parameter changes can leave the motor task familiar.
- **Top That.** Count unordered pairs within category along the full ten-turn winning path. Early exits shorten exposure. The opening alone has 802 distinct pairs and 33 recent repeats. There are 364 category-specific facts with 5164/20086 recent slots. Area/mass/birth/views appear 456/457/458/455 days. The winning side sequence has 445 patterns, with 2–8 left wins per run. A few pairs dominate despite the large pool.

## Reading the output

`calendar`, `dailyRound`, `describe`, `measure`, `summarize` and `simulate` are importable without running the CLI. Pass inclusive UTC dates and optional game and locale arrays to `simulate`. In JSON, `primary` is the item above, `layers` repeats the calculation on finer or broader keys, `mix` contains topic counts and `signals` contains structural proxies. `known` uses all earlier days, `fullPct` excludes the warm-up week, `longest` includes censored edges, and `effective` is inverse concentration (squared total divided by sum of squared frequencies). Empty denominators return null. The CLI's drought column uses `longest`.

Warnings flag at least half the slots recent, at least half the days entirely recent, peak frequency above twice the mean, an internal gap of at least 90 days in a bank smaller than half the day count, or memory replay averaging at least 90 after day 30. These are diagnostic thresholds. Review mechanism and answer reuse together before treating any warning as an editorial priority.
