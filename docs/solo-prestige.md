# Solo prestige and season-bound crew goals • 31 December 2026

The [cohort lab](cohort-lab.md) found two problems with the season rules:
- Prestige 3 asks for 6 marks, and the 4 weekly goals are all a player without a crew could earn.
- Crew ground was read from the live realm, which outlives a pass season, so the same captures could count in two seasons.

Both are fixed in [mastery.ts](../packages/game-core/mastery.ts).

## Rules

- **Each crew goal has a solo twin under the same id.** Either path completes it. It is still one mark, so a season still has 7 marks at most, and the ranks stay at 2, 4 and 6 marks. The twins count the player's own rounds dated inside the season, the way the weekly goals do:

| Crew goal | Solo twin |
|---|---|
| Hold 12 hexes (18 on a large map) | 80 or more in all 8 games |
| Golden hex on 3 days | 70 or more on 12 different days |
| A Siege flag | 100 in 3 different games |

- **Held ground counts only the permanent home ring plus tiles whose `capturedAt` falls inside the challenge dates** (start inclusive, end exclusive). A tile captured 1 ms before a season turns counts for the old season only. An unprotected tile without a finite capture time never counts. Golden days and flags were already dated.
- **Unchanged:** challenge ids, targets, prestige thresholds, XP, tickets, SKUs, pass dates, realm reset dates, ranked play and kits. Recorded marks stay recorded with or without a crew. A refund closes paid tiers and touches no mark. Finished seasons are never recomputed.

## How the Mastery tab labels credit

Each done crew-or-solo goal says who earned it. The tab reads the goal again with the real `standing()` and no recorded marks. That shows what each path proves today.

| What is in view now | Label (en) |
|---|---|
| The realm meets the crew target | Earned by your crew |
| The player's own rounds meet the twin | Earned on your own |
| Both | Earned by your crew and on your own |
| Neither, but the mark is recorded | Recorded earlier · by crew or on your own |

A saved mark contains no route history. The UI names the route only when current evidence supports it. The crew bar appears with a live crew. All four languages explain that ground counts the home ring and this season’s captures.

| Crew in English | Solo in Serbian | Both in Bosnian | Recorded in Croatian |
| --- | --- | --- | --- |
| ![Crew](../design-log/mastery/route-crew-small-en.png) | ![Solo](../design-log/mastery/route-solo-small-sr.png) | ![Both](../design-log/mastery/route-both-small-bs.png) | ![Recorded](../design-log/mastery/route-recorded-small-hr.png) |

## Checks

```sh
node --no-warnings --test tests/solo-prestige.test.mjs tests/seasons.test.mjs
GAME_URL=http://127.0.0.1:<port>/ node tests/season-rewards.mjs .cache/quality/<you>/shots   # unminified web export
```

- The node tests pass 23 of 23. They use real `reward`, `settleSeason`, `mastery`, `ledger` and `world.ts`, and include a capture 60 s before the turn on a real realm that outlives the pass season.
- The extended browser journey passed 375 checks, including the solo, crew, combined and previously recorded paths. A player with no crew reaches prestige 3 at 320×568 with large text in en, bs, hr and sr. Each solo card fits within the width.

In cohort-lab's synthetic players (20,000 players, 365 days, launch season excluded), prestige 3 went from 0 to 1,924 of 4,780 tier-40 seasons: 77% for skilled players and 5% for free players. This is synthetic, not player evidence.

## Limits

- The world does not record when a player joined a crew. A member who joins mid-season shares ground and flags won before they joined. Golden days already use the roster of that day.
- skill-lab found weak spots that make some 80s easy, such as Scale's 48% habit. Those affect the "80 or more in all 8 games" twin as much as any other score goal.
