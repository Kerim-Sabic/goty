# A second plot for a familiar game

FirstMap can call `plotSuggestion(traveller, base) ?? pairSuggestion(traveller, base)` with the original personal tiles. The named export in `src/pairSuggestion.ts` returns `undefined` or the existing display fields `id, game, details, hint` with `kind: 'pair'`. Selection stays with the player. The helper reads only the started flag, locale, permanent game statistics and map tiles. It cannot identify a session or confer eligibility for crew play. Keep the call on FirstMap.

Both Ridge Post and Winter Survey must already be earned, even if the earlier helper has run out of usable tiles. The current personal layout has five games with two ordinary plots each. Match by actual land. Skip the grove and capital (internal IDs 7 and 8), clouds and special tiles. Require an owned partner with a mark strictly above its own goal and at most 100, including owner zero. The destination must be unclaimed and show its original goal. The hint names the partner using its player-facing number and recorded score, then gives the destination goal.

Prefer a goal at or above the earned mark. Within that group prefer a concrete play cue, then the closest score gap and lowest destination ID. Use the same ordering for easier pairs if no stretch remains. This compares two plot scores, not estimated player ability. An unclaimed partner for a perfect result is still useful. When all pairs are empty or complete the suggestion disappears.

| Game | Plot numbers and strict targets | What the player can try |
| --- | --- | --- |
| Top That | 5 above 68, 13 above 80 | 7 or 9 correct in a row. An 80 on Plot 5 yields `>80 · 9 right` on Plot 13. |
| Lockpick | 4 above 48, 14 above 55 | Solve within 5 or 4 attempts on the single lock. Five attempts score exactly 55. |
| Touchdown | 3 above 52, 10 above 56 | Aim for <966 km or <856 km. These are conservative aims. Exactly 966 and 856 km still win respectively. Scoring uses the underlying distance. |
| Lasso and Perfect | 6 and 12, 2 and 11 respectively | Show the target and one of two plots held. A single move count would obscure timing or multiple skills. |

## Verification

Run `node --no-warnings --test --test-concurrency=1 tests/plot-suggestion.test.mjs tests/pair-suggestion.test.mjs`. All 17 tests passed, including the unchanged collection suite. The helper also passed a scoped strict TypeScript check.

The ownership sweep uses all 4,096 masks on 12 ordinary plots with winning marks of 100. Exactly 3,968 masks offered a pair and 128 did not. Reversing tile order preserved the result. These are structural cases, not measured player frequencies. Separate tests cover lower marks, ties, invalid wins and both collection gates.

For each of English, Bosnian, Croatian and Serbian, the suite checks all ten directed pair labels within 17 characters. It validates and scores actual easy Endless moves for seeds 1 through 12 in each paired game. Scripted picks and guesses straddle both win thresholds. Touchdown uses landings just inside, at and one kilometre beyond each aim. Solved Lasso and Perfect rounds exercise claiming the partner and retiring the suggestion. No browser or native layout measurement was performed. No new save fields, reward, replay or server rules are involved.

## Browser verification

Run `node --no-warnings tests/pair-suggestion-play.mjs` for 8689 or append `--before` for 8687. Set `GAME_URL` to override the candidate with a loopback origin ending in a slash. Optional `LOCALES=en,sr` selects a subset. Screenshots go under `.cache/quality/cipher/solo-progress/<port>/`.

Serial touch Chromium used a fresh guest per language. The harness strips the in-memory service marker from the page response, permits only same-origin loopback GET requests and blocks sockets and service workers. Non-English runs set only guest language, large text and reduced motion before the opening. Puzzle answers use the visible prompts and shipped banks. No injected wins, equipment or map marks.

The opening plus three Nobody rounds, three Lasso rounds and Top That scores of 0, 10 and 80 reached both collections. Returning from the win kept Plot 5 selected. Reload returned to the grove. Selecting Plot 13 showed the previous win in its accessible name and the nine-pick goal in the status. A deliberate ninth-pick miss left Plot 13 unclaimed. Retry launched a different deal directly, and nine correct picks followed by a miss won it at 90. Plot 13 stayed selected while the suggestion moved to Plot 6. Winning that Lasso plot at 100 retired the suggestion. Reload preserved history and both pairs of marks.

| Build | Guests | Observed at 80 on Plot 13 |
| --- | --- | --- |
| 8687 | English and Serbian | No paired cue. English read “Target 80 · Great round”. Retry still worked. |
| 8689 | English, Serbian, Bosnian and Croatian | One suggestion. English read “>80 · 9 right” then “Tie · Beat 80”. All four localized verdicts and retry labels matched. |

For each post-opening finish the test checks one history insertion, round count, personal marks against `takeIsland`, and XP, stats, scouts, owned items, opened items, hero skins and daily state against one ordinary `reward` call. Repeating 100 on Plot 12 kept the Perfect summary and ordinary Endless action. English used 390×844. Bosnian and Croatian used 320×568. Serbian checked both map goals at 320×568 and 568×234 and played the tie and retry in landscape. Where the score badge covers the plot center, it is itself the tap target. Layout checks cover the progress text, tie verdict and retry control. Browser evidence does not cover native devices, spoken output or connected modes.
