# Compact Daily recovery and collection rewards

Run `node --no-warnings tests/reward-short.mjs` with the tools host on 8553. Override `GAME_URL` with an HTTP 127.0.0.1 origin including port and trailing slash. Add `--strict` to fail on first-view clipping as well as failed taps or incorrect settlement. JSON and screenshots go in ignored quality scratch under `reward-short/<port>/`. Each browser and language gets a disposable guest context.

## Reproduction

Seed only local progress and preferences using the same approach as earned-connected. Five Perfect, four One Line and two Scale entries built with core reward give 11 rounds and no collections. Match personal map scouts to the save. The next Scale round crosses the Kiln and Winter Survey thresholds together. No host result, queue, identity or award is seeded.

1. From Play choose Scale Daily, increase once and Lock. Let the real local host settle. Drop delivery of its successful response.
2. Reload. The host reports the Daily done while the device has one pending entry and unchanged rewards. Choose Later, Check last round, then Retry. Check the same guest, ticket, moves, host repeat flag and score against core replay.
3. Open each collection and return. Confirm the correct wardrobe family and unchanged progress. Return to the map, reload and revisit Play. Check that the queue stays empty and history, XP and both scout counts have advanced once.

## 8553 findings

Chromium and WebKit agreed. All four runs completed with one new entry, 49 XP and one scout each on this Daily. The test derives XP from the actual score on reruns.

* Serbian large at 568×234 showed neither Retry nor Later after reload. They started at y359 and y430. English at 844×390 showed 53 of 64 px of Retry and none of Later. The illustration and explanation used a tall layout.
* Play exposed a 48 px high resume button in both sizes. The primary launch and map tab stayed reachable.
* Serbian Results exposed 6 of 22 px of the two-collection cue and neither 268×53 button. The summary scroll area ended at y88. Both buttons worked after scrolling. English showed both 398×50 buttons immediately. Score, Share, replay and map return fit in both layouts.

Compare `webkit-sr-recover.png`, `webkit-sr-play.png`, `webkit-sr-results.png`, `webkit-sr-scroll-outfit-earned-4.png` and `webkit-en-results.png`. The test measures clipping ancestors before scrolling, then adjusts scroll offsets and taps measured centres with Playwright. It does not test physical swipes, native screens or OS sharing.

## Recovery on 8556

The game puts Retry and Later beside the unchanged answer reminder. On a short screen a horizontal row below Results holds the collection count, the names, their companions and the actions to see the new outfits. The two sets open independently. A larger simultaneous award can scroll horizontally and has not been exercised in this check.

`node tests/reward-short.mjs --strict` passed all four journeys against 8556. Both first-view actions, the resume button, stats and both collection buttons fit. Each lost reply was recovered with the original key and moves. The 11-round fixture became a 12-round save with the same 49 XP and one scout increase in each run. Reopening each collection, returning and reloading preserved the credit.
