# Progression study · 1 January 2027

Run `node --max-old-space-size=384 --no-warnings tests/progression-study.mjs` from the project root. Two runs produced 15,584 valid inputs each, identical output excluding memory usage, peak RSS below 160 MiB. Counts include repeated controls. Every accepted input passed its actual validator and elapsed floor and was scored twice. All results are scripted scenarios. No browser, human timing, live service or production distribution was sampled.

## Decisions in priority order

1. **Offer one missing game during variety week.** On results, make one optional next-game action name an unplayed title and show progress toward six. Keep replay available. Five substitutions in 112 rounds moved 28 of 32 solo specialists from prestige 1 to 2, versus none without the substitutions. Mean XP moved from 6,140 to 6,167. Four Line specialists still lacked a fourth mark. Use the active challenge dates, since weekly order rotates. Show earned progress before the 2,400 XP gate opens.
2. **Space fresh local Endless rounds.** Try up to four seeds and prefer the fewest units shared with the last three boards of that game, keeping the first on ties. Choose before play, retain the chosen seed and avoid logging hidden answers. Prioritize Lasso and Perfect. Keep explicit retries, issued tickets, challenges, Daily, archives and all historical scoring unchanged. For connected Endless the dealer would need to own selection. Do not let clients discard tickets.
3. **Protect honest misses.** Keep scores and earned ranks. Excess scouts have finite utility on small maps. A score gate also punishes ordinary play in the simulation. Before changing rewards, measure repeated unchanged starts, passes and actual round durations by game separately from first mistakes. Keep private Precision, Discovery and Staff Trial outside the paid loop. For Lockpick clues, Perfect practice and Lasso recall keep one settlement for the parent game and none for reviewing or rehearsing. These boundaries are design recommendations, not browser verification.

## Solo season

17 Dec 2026 through 13 Jan 2027 UTC. Four saves per profile (en, bs, hr, sr), 32 per specialist arm (eight favorites × four languages). Each active day has one medium Daily then three easy Endless games rotating through the roster. Specialists play their favorite throughout. The tour replaces just the first Endless slot on each of days 8–12 with another distinct game. Returning plays four days on, four off. Auto-collect chests, no crew objectives or purchases. Season XP rollover checked. Scouts below are gross grants.

| Profile | Rounds / scouts | Mean score | XP | Round reaching 2,400 | Marks at weekly closes | Final streak |
|---|---:|---:|---:|---:|---|---:|
| Newcomer |112|45.39|4202|64.25|0 / 0 / 3.25 / 4.50|28|
| Fast |112|61.90|5304|51|0 / 3 / 4.25 / 5.25|28|
| Advanced |112|94.19|7473|36.75|0 / 5 / 6 / 7|28|
| Specialist |112|74.17|6140|45|0 / 1.69 / 1.88 / 2.88|28|
| Calm |112|68.80|5765|47|0 / 4.5 / 6 / 7|0|
| Returning |64|64.53|3133|49.25|0 / 0 / 1.75 / 4.75|4|
| Steady |112|64.11|5454|49.75|0 / 3 / 3.75 / 4.75|28|

Weekly goals were four Dailies, six games, 85+ in three games, four active dates. The solo alternatives require 80+ across all eight, 70+ on 12 dates, 100 in three different games. Every baseline profile cleared the Daily and active-date goals. The peak goal split newcomer 2/4, steady 3/4 and specialist 0/32. Only advanced and Calm cleared all seven in every run. Calm disables local streaks. Its solved Endless Line path earns 100 versus 55 for the modeled steady pace. Do not infer an accessibility setting's value or player skill from these results.

The target-aware models use accuracy parameters .45 newcomer, .62 fast, .95 advanced, .77 specialist and .68 otherwise. They vary recognition, correct picks, letter matches, near misses, geometric error and time. One Line always uses a solved path for completed games. Nobody uses dated empty crowd counts. No private lesson improvement is assumed. Locale runs share seeds, so these are paired scenarios.

## Fresh play and repetition

112 English easy Endless deals per game plus 112 consecutive medium Dailies from season start. Each triple gives cumulative distinct units after 7, 28 and 112 boards. Adjacent counts measure any overlap out of 111 transitions. Last column compares the four-seed option with ordinary fresh Endless. No chooser for Line.

| Game and unit | Endless | Daily | Adjacent Endless / Daily | Adjacent after choice |
|---|---|---|---|---:|
| Nobody prompt |7/12/12|20/25/25|2 / 74|0|
| Lockpick secret |7/23/46|5/22/42|0 / 7|0|
| Scale piece |6/16/22|6/17/22|8 / 8|0|
| Touchdown city |7/21/31|7/20/30|4 / 6|0|
| Lasso category |19/31/33|20/32/33|41 / 53|20|
| Line walls and waypoints |7/28/112|7/28/112|0 / 0|—|
| Perfect unordered craft set |4/10/10|6/10/10|13 / 10|0|
| Top opening pair members |13/39/100|12/44/112|4 / 2|2|

All 112 Perfect test boards differed despite ten craft sets. Nobody Daily had 112 different sequences yet 74 overlaps. Spacing does not expand the 12 observed easy prompts. Lasso last-three overlaps fell from 83 to 57, with modeled score moving 80.29 to 82.54. A seed changes the modeled errors too. Treat this as a variety experiment, not evidence of comparable difficulty.

## Participation stress

Same 112 fresh seeds. Low effort means timeout, repeated first letter, unchanged start, unchanged pin, fixed rows, incomplete path, rough/default gestures or fixed side respectively. XP/min and scouts/min pair steady then low, with **assumed** four seconds per results/menu transition. Inputs test core acceptance, not UI throughput.

| Game | Mean scores | XP/min | Scouts/min |
|---|---|---|---|
| Nobody |53.38 / 0|175 / 24|4.13 / 2.42|
| Lockpick |63.13 / 3.48|113 / 50|2.36 / 4.14|
| Scale |75.75 / 19.37|279 / 259|5 / 11.88|
| Touchdown |73.38 / 18.88|233 / 258|4.29 / 11.88|
| Lasso |80.29 / 0|69 / 63|1.18 / 6.25|
| Line |55 / invalid|70 / 0|1.64 / 0|
| Perfect |78.24 / 10.62|101 / 69|1.76 / 4.14|
| Top |38.48 / 11.61|147 / 185|4.46 / 10.88|

At ten seconds overhead the apparent low-effort XP advantage reverses for Top (102 / 88) and Touchdown (163 / 118). In 36 fresh Top rounds the newcomer missed the first pick nine times and fixed-side missed 20 times.

- Verified losses still earn 10 base XP plus rounded-up 60% of score, one scout and one completion. Every modeled season collected all 12 chests. A separate 540-round Lasso run scored zero throughout, finishing chests by 36, opening mastery at 240 with zero marks and retaining 5,400 season XP after history trimmed to 512. Game XP stayed zero.
- Counterfactual only. Grant participation on the first three sub-20 Endless results per game per UTC day, then every fourth such result. Leave score XP intact. No change in the four-slot seasons by construction. Across 36 same-day Lasso losses this gives 110 XP and 11 scouts instead of 360 and 36. It also removes 12 grants each from newcomer Top and Nobody, six from newcomer Lasso. Reject as a general rule.
- On static seed 713 with no teammates, captures or bots, spending at each opportunity exhausted 83 hidden small-map tiles with 29 scouts left over. The large map still had 49 hidden after 112 spends. Map state matters.

## Local and connected boundaries

The in-memory engine accepted one unjoined Top Daily, refused another start after settlement and granted no retroactive scout at join. Eight fresh joined Endless finishes produced eight realm scouts total despite duplicate submissions. A partial Line path was refused. Positive time floors rejected immediate submissions. An all-pass Nobody result had a zero floor, though the simulation used full timeout. Profile rewards are applied by the client. Realm scouts depend on membership and verified settlement. Keep duplicate protection on both sides.

For the same 112 Scale seeds, choosing the geometric midpoint scored 75.15 under unstamped legacy ticket rules versus 20.58 in local practice. Stamped sight-1 matched local scores on every seed. Check rollout configuration independently. Never rescore old tickets.

Sources in this tree include `packages/game-core/{progress,mastery,achievements,world,scalePresentation}.ts`, the eight plugins via `server/registry.ts`, `server/{local,engine}.ts` and routing in `src/{Arcade,Game}.tsx`. No runtime edits.
