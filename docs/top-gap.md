# Find the gap

A private Top That exercise asks where one new fact belongs relative to two published values. All panels run from low to high. For presidents this means earlier to later birth year, regardless of which side won a comparison. Always show the supplied scope. Areas include land and water in 2010, masses use rounded Da, and views refer only to English Wikipedia for 1–28 December 2026.

## Integration

Import from `packages/game-core/topGap.ts`. Keep the frozen objects in memory. The uncommitted JSON contains only the leg number, kind, scope, origin, visible anchors and target name and mark. Symbol-keyed closures implement local actions and disappear on serialization. This protects against accidental display, not inspection of a local fact bank.

- `startGap(seed, locale, prior?)` takes a fresh safe integer practice seed. Supply `{round,picks}` only for a completed ordinary local Endless round. The caller owns ticket eligibility, including excluding linked, timed, online and targeted games. The model checks the published replay using `topCards` without awarding cards. It cannot infer ticket origin from round data. Invalid, incomplete or non-Endless priors fall back to standalone. A valid prior from another locale uses the current language.
- `leg.origin` is `last` for the final pair, `earlier` for the most recent playable earlier pair, or `reference` for one last fact with a new reference. A `fresh` pair uses two new references. A `carry` includes the preceding target. Use `leg.anchors` in order. Only anchors have a numeric value and formatted display.
- `reviewGap(leg, choice)` accepts 0 below, 1 between or 2 above. The answer is `correct`, the target's zero-based index in `ordered`. The numeric `gaps` are adjacent differences, low to middle and middle to high. For an outside selection the distance to the farther anchor is their sum. Use `topValue` for the original display units, with a localized years suffix for birth differences. Mass gaps describe the rounded inputs only.
- `retryGap(review)` returns the same prompt. `nextGap(review)` carries the target regardless of the choice, trying each previous anchor then a new reference. It returns null when no such balanced trio remains or after three placements. Use `hasNext` rather than promising three. No clock, storage, grant, score or network action is involved.

## Fairness and checks

Exclude all values from the played prefix and every displayed card when drawing new facts. Require distinct marks in all four languages within each trio. Every usable range has an unseen candidate in each slot. Draw the slot first, then draw within it. Never discard a terminal card to force another turn. Across trips rare anchors can still produce familiar candidates.

Run `node --no-warnings --test --test-concurrency=1 tests/top-gap.test.mjs tests/top.test.mjs tests/top-insight.test.mjs`. All 11 checks passed. Scoped TypeScript compilation also passed.

| First placement | Standalone | After a loss |
| --- | ---: | ---: |
| Sample size | 6,000 | 12,000 |
| Below / between / above | 1,936 / 2,035 / 2,029 | 3,991 / 3,978 / 4,031 |
| Distinct targets | 368 | 370 |
| Distinct ordered anchor pairs with target | 5,858 | 10,031 |
| One / two / three placements | 475 / 493 / 5,032 | 910 / 1,044 / 10,046 |
| Largest eligible slot if drawing facts uniformly | 60.49% | 63.54% |
| Largest eligible slot with this model | 33.53% | 33.56% |
| Seed modulo three | 33.57% | 33.00% |

Standalone seeds run from 0 through 5,999. Prior cases use Easy Endless seeds 0 through 2,399 with a first miss on turn 1, 2, 5, 9 or 10, each with a separate sequential practice seed. Of those, 9,224 kept the final pair, 1,339 kept an earlier pair and 1,437 used a reference. The shortcut comparison uses the same anchors and available facts, breaking count ties toward the lower slot. Results are deterministic simulation evidence. Human learning and rendered controls were outside this check.

## Browser verification

Set GAME_URL to the local HTTP root with a numeric 127.0.0.1 address, port and trailing slash. Run `node --no-warnings tests/top-gap-play.mjs`. The test uses serial Chromium and WebKit with fresh guests. It strips the local service advertisement and accepts only GET requests to the build origin. It never supplies a game seed, a ticket or a save.

Each guest wins the tutorial, selects Top That and checks the entry is absent under Daily, Duel and War. They play a standalone set, exit, lose an ordinary Endless comparison and play again from the two revealed facts. The test looks up visible labels in the published bank and reconstructs the legal slots and possible continuations. It checks both retained anchors when eligible, a replacement when necessary, absence of the hidden value in text and accessibility output, ascending cards, formatted gaps and the full review announcement. It compares the stored journey after every review and exit with the snapshot from immediately before that practice.

The entry and the source of a prior are separate decisions. Source review of `src/ArcadeHub.tsx`, `src/Game.tsx` and `src/Arcade.tsx` found the entry under Top That Endless only. The app retains the exact local ticket created for Top That Endless through Play or a fresh game from Results. A completed loss must match that object with no active plot or pending attack. A link, visit, archive, Daily, duel, server-issued round or crew battle cannot supply that object. Crew map practice also lacks the Play launch flag. A new ordinary Endless game launched from another result can qualify on its own. A disconnected user may play locally. Changing user clears the retained pair, as does a perfect eligible finish. Unrelated results leave the previous eligible pair intact. These exclusions were traced in source. No online account, shared game or targeted round was launched.

On build 8686 all eight guests passed both sets. The final run covered 42 cards and 100 reviews including retries, with all four fact categories represented. English 1000×800 used 1/2/3, Enter and Escape. Focus moved to Back on entry, Next on review, the first slot after retry or continuation and the practice entry on return. Serbian large text rotated 568×234 to 320×568 and back. Croatian large text used 320×568. Bosnian large text used 390×844 with motion enabled and checked that the verdict and both distances finished fading in. Other guests requested reduced motion. All 16 set logs ended in `unchanged`. Counts vary with fresh deals. Browser labels and focus do not establish native speech or device behavior.

## Fitting the shortest screen

On a 568 × 234 Serbian large-text board, the target could run under the controls as the answer appeared. The board now reserves separate lines for the card number and dated source. The full height of each slot has a visible fill. The paper travels above the other cards, clears the caption and reaches its destination as the verdict and controls appear. Calm and reduced motion show the settled position immediately.

On 8687, 32 Chromium and WebKit layouts covered 280 button observations at 44 px or more, 96 ordered facts and 64 margins. The last change on 8688 synchronized the split layout footer with the verdict. Both browsers repeated all four short Serbian cases, including the two longest moving labels in the study and a reduced-motion review. All 16 guest sets in the gameplay test ran again on 8688 with unchanged saves. See [the reveal](../design-log/compass/README.md#placing-one-more-fact).
