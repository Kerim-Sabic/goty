# One suggestion on the personal island

Call `plotSuggestion(traveller, tiles)` in FirstMap with the 14 rendered plots. The result is undefined or `{id, game, kind, details, hint}`. Use the returned ID for a single optional marker. Keep the user's selection, normal target rules and existing launch action. Show details only when that plot is selected. Render both strings verbatim.

| Locale | Ridge Post example | Winter Survey example |
| --- | --- | --- |
| English | >61 · Games 1/4 | >61 · Rounds 2/3 |
| Bosnian | >61 · Igre 1/4 | >61 · Runde 2/3 |
| Croatian | >61 · Igre 1/4 | >61 · Runde 2/3 |
| Serbian | >61 · Игре 1/4 | >61 · Рунде 2/3 |

The left part is the strict score threshold. The right part counts distinct games or completed rounds in the selected game. The localized spoken hint spells out Beat, names the collection and includes the current count of games with three rounds for Winter Survey. A loss can increase the round count without taking the plot. Counts come from permanent stats. The helper does not write saves, check a timer or award anything.

Only started personal maps qualify. Exclude the grove, capital, hidden, owned and unbeatable plots. Read the game from land. When only To Scale has been played, Previous from the grove reaches plot 6, the first choice if it offers a new game. Otherwise prefer an unplayed game until four different games have been played. For Winter Survey, prefer a game played twice, then one played once with two fresh plots, then a single remaining plot for a game played once. Ties use lower target then plot ID. If a second round wins the only available plot, a third round may still require ordinary Play. Stop each suggestion path once its collection is earned.

## Comparison

Run `node --no-warnings tests/plot-suggestion.test.mjs`. Start with the grove and one finish in each of three different other games. Each finish was modeled as ordinary Play or a win on one eligible personal plot. This yields 570 histories on the current layout. Apply up to two recommended wins at one point above target using reward and takeIsland.

| Policy | Histories reaching a third round in one game | Mean first target |
| --- | ---: | ---: |
| Lowest target | 86 | 51.48 |
| Prefer two prior finishes | 225 | 51.48 |
| Also preserve a second fresh plot | 350 | 53.33 |

These are synthetic progression cases with equal weight per history. The comparison measures opportunities under assumed wins. It cannot establish player success rates, difficulty across games or engagement. The first choice costs 1.85 more target points on average. No changes to prices or scoring. The four-language tests check the 17-character budget and spoken copy. Pixel fit belongs to the UI integration.

## Serial browser journey

Set GAME_URL to a loopback static export and run `node --no-warnings tests/plot-suggestion-play.mjs`. Use `--before` only on port 8636 to reproduce the missing standalone marker. Set CAPTURE=1 for Serbian screenshots. Chromium permits only same-origin GETs and blocks sockets.

**Fresh guests.** English uses keyboard activation. Croatian, Bosnian and Serbian use compact touch controls with large text and reduced motion preferences. No progress is injected for this phase. The grove stayed selected until Previous selected One Line at 61 with 1/4 games. Quitting left progress intact. The test matches the rendered waypoints to the observed launch seed, solves via keyboard and checks the saved seed. On 8638 each guest scored 100 and reached two games. Back kept One Line selected. Plot 3 offered Lockpick at 48 with 2/4 after reload. On 8636 the bead disappeared on return unless Scores was enabled. On 8638 one standalone dot remained beside the two plaques. Its center hit plot 3 and aligned with that plot’s score in Scores view.

**Seeded saves.** Starting from the guest snapshot, the test folds ordinary rewards into a separate fixture with Ridge earned, two games completed three times and One Line played twice. All four locales displayed the correct game, threshold, progress and spoken label at 320×568 and 568×234. An actual third One Line finish showed the Winter Survey award and retired the tip through reload. A separate synthetic all-held map with neither collection earned also showed no suggestion. The seeded histories and all-held records test eligibility only. They do not represent full playthroughs.

The English activation checks use focused controls and Enter. The other languages use touch for map controls. No native screen reader, human comprehension or connected gameplay was tested. The compact dot is easier to identify in Scores view. Keep the target and progress together and consider explaining the mint marker in the existing Scores accessibility hint.

## One Line deal identification on 8691

The 8690 log ended at 3/25 with waypoint 2 next on the second Bosnian board. It lacked the launch seed and key trace, so the original cause cannot be proved retrospectively. The former probe accepted the first matching set of six discs in the launch interval. That can select a different board.

The regression generates Bosnian easy Endless seeds 442149354 and 2007562369 from plot ID 6 eight milliseconds apart. Both have waypoints 16, 10, 22, 24, 0, 8. One blocks 16–17 where the other blocks 21–22. Feeding all 24 directions of the first solution to the second board through `stepDirection` leaves exactly [16, 17, 18] with waypoint 2 next. Its own solution finishes. In a diagnostic sweep of 30,000 consecutive milliseconds starting at 1798761600000, 649 deals matched the most recent identical waypoint list within 120 ms. Of those, 329 had different walls, 46 failed to finish with the earlier solution and six ended at the reported progress. This synthetic comparison does not measure failure frequency in the browser.

The browser test now observes the exact millisecond input to `seedFor(Date.now(),6)`. A temporary pass-through observer on the guest page’s array join records only the timestamp and plot format used by the seed function. It returns the original value and is restored in a finally block before solving. The full launch interval remains a bound. Missing or multiple observations fail the test. Changes to seed formatting will require revisiting this probe. The game clock and ticket are untouched.

With `GAME_URL=http://127.0.0.1:8691/`, the final Chromium run passed two boards per language in English, Serbian, Bosnian and Croatian. The Bosnian seeds were 1443126015 and 1904250189. Each board matched the six rendered discs, received exactly 24 trusted arrow keydowns in order and saved the observed seed with a winning plot mark. The second finish in each locale earned Winter Survey and passed the retained selection and reload checks. There were no repeated inputs, added waits or timeout changes. The recorder checks delivery at the window. Successful completion and saved progress check the outcome separately.

The same eight-board check passed again on the 8692 build with the Season contrast change.
