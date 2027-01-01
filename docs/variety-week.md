# One game to try this week

The Play suggestion marks one existing game tile. Keep the current selection, game rule, variant switch, practice entries and launch button intact. A tap on the marked tile has the usual selection behavior. The proposed compact treatment uses a mint dot and a localized accessibility hint. Where the existing rank line fits, use it for the weekly count and game name. Results retains its original replay, return, share and collection actions.

## When to show it

Call `varietyWeek(save,chosen,mode,titles,now)` from `src/varietyWeek.ts` with the Play selection and the existing game titles. Use the returned label and hint verbatim. Re-evaluate on returning to Play, on foreground and at the UTC week change, even if the previous call returned nothing. The helper has no timer or side effects.

- Only Endless selection during the active six-game variety challenge, after one through five distinct recorded games. No suggestion if a completion mark is already stored. No purchase, score, XP, streak or Calm restriction.
- The existing weekly rule counts dated history from all modes, including zero-score finishes. An abandoned round adds no entry. Starting a Daily reserves its slot but does not count until a result enters history. Eligible local history includes confirmed connected results. Account and server state are untouched.
- Keep an unplayed selection as the target. Otherwise scan clockwise after the newest counted game, wrapping at Top That. Skip all titles already counted. The player can keep playing any title.
- During 24–30 December 2026 UTC, the introductory Scale deal with one positive nudge scores 62. The first Play visit then returns **This week 1/6 · Touchdown**, **Ove sedmice 1/6 · Touchdown**, **Ovaj tjedan 1/6 · Touchdown** or **Ове недеље 1/6 · Тачдаун**. No tip on 1 January 2027. The next variety window is 14–20 January inclusive. These are helper outputs from the seeded opening scenario.

## Measurements and limits

Run `node --no-warnings tests/variety-week.test.mjs`. Five tests cover all 8,192 subset, selection and locale combinations (6,976 eligible), eight rotating seasons, UTC boundaries, history truncation with a retained mark, the opening round and two counterexamples to guaranteed progress.

Four scripted 112-round seasons use generated boards and validated moves. Each day begins with a Daily and has three Endless slots. In the switch runs the first Endless slot follows the suggestion until six games count. The five substitutions were Perfect solved, Top That first miss, Nobody timeout, Lockpick repeated first letters and Scale unchanged start. All other slots solve One Line at the stated multiple of par. These controlled inputs illustrate possible outcomes, not player skill distributions.

| Line time | Marks before → after | Prestige rank | Season XP |
|---|---|---|---|
| 1.82 × par | 2 → 3 | 1 → 1 | 4,816 → 4,714 |
| 1.14 × par | 3 → 4 | 1 → 2 | 7,056 → 6,854 |

The earlier study substituted fixed games for specialists. This helper only suggests. A sixth title can complete the weekly objective before the 2,400 XP mastery gate opens. It guarantees neither more XP nor a new prestige rank. The suggestion says nothing about rewards or prices.

Separate eligibility fixtures use four Play visits per active day and zero-score completions. The weekly suggestion appeared on 27 visits for one repeated title, five for a rotating roster, 15 for four days on and four off, and three for a last-day arrival. Three remaining rounds cannot reach six from one. A player using only Results replay after opening a game sees no Play hint. Counts measure opportunities in these fixtures, not adoption. The helper cannot recover unrecorded history or determine how often someone will return.

## Integrated export

`$env:VARIETY_URL='http://127.0.0.1:8595/'; node --no-warnings tests/variety-week.test.mjs` passed all six tests. Chromium guests used the opening Scale adjustment, Lock and Play dock with a controlled UTC clock. At 390 × 844 English and 412 × 915 Serbian the weekly label appeared. At 320 × 568 Croatian and 568 × 234 Bosnian only the marker and accessibility hint appeared. Large text was enabled on the three non-English runs. All four kept Scale selected, marked Touchdown, hid the marker in Daily, allowed selecting Touchdown and switching Lockpick variant, and left completion history unchanged. The English run crossed the deadline by advancing the browser clock 65 seconds without tapping and the marker cleared. The other three refreshed on selection. No native background or screen reader session was tested.
