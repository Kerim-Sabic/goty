# Last Volley

A private 5v5 rehearsal. Take seat 0 at a real bot handoff and decide how to use the remaining seconds. Replay from the same moment with a different plan. The drill uses local state and never invokes the regular Siege finish callback.

## Which move makes sense?

Enter through Crew → Siege → Last volley. The two walls and their remaining health are shown above the battlefield. Each card lists the simulated time and effect of an accurate answer. The clock pauses while the player chooses or solves. The rehearsal never submits a score.

The opening clue plays the same nine bots to the horn with no input from the player's seat. The first scenario shows the projected 30–32 loss. In the second a four-point hit arrives 2.72 seconds after the cut. In the third the rival's shield covers 2.51–4.22 seconds if left alone. These are observed events within these particular drills. An actual choice can change them. The review shows the player's resolved shots, incoming block if any, and the result of the previous attempt on that scenario.

## Integration

- Call `startVolley(index)` with 0, 1 or 2. Use the returned SiegeState for both the battlefield and the normal Flash UI. Initial observations can use HP, shields, streak and `60000 - state.at`. Hide pre-handoff animation by recording the last existing event ID.
- Whenever `state.ended` is true, show the review first. Otherwise offer the three choices when seat 0 has no round, or its actual round prompt when present. Send the existing SiegeMove with seat 0's current seq to `playVolley(state, move)`. Malformed, stale or wrong-phase moves return the original object. Reset input and animation state on replay so old callbacks never cross attempts.
- No frame ticks. Players can think and solve without a countdown. A choice advances the simulation 400 ms. Submitting a valid answer advances by 1600 ms for Light, 2100 for Shield or 3000 for Heavy. `volleyCost(action)` includes setup. Show these as drill timings. Siege itself grades the submitted value, applies damage and reloads for 920 ms. If even Light cannot finish after reload, bots play to the horn. A chosen shot arriving at or beyond the horn produces no graded prompt or damage. Its unresolved round can remain in the final state.
- `volleyReview(state)` is null until completion. Keep one completed review in component state, restart the same index and compare final HP, outcomes and actual events. The bots retain their seats and deterministic schedule. The player's action changes flash difficulty and content. A correct answer on one attempt implies nothing about another.
- `events` covers both sides since handoff. `shots` filters those events to seat 0. `blocks` contains incoming shots absorbed by a shield first raised by the player while unguarded. Refreshing an active shield adds no layer. A blocked shot deals zero. Describe the incoming action without claiming a hypothetical damage amount. `late` identifies an unresolved choice at the horn.
- Animate only newly arrived events, in event order. Existing Siege resolves at answer receipt. Use the battlefield's release and impact offsets for presentation alone. Do not apply a second delay to scoring. For reduced motion, report the changes directly. Use the app's existing locale strings for prompts, actions and outcomes.

## Verified forks

The following are developer checks. Do not reveal the planned moves before play.

| Index | Seed | Handoff ms | HP at entry | Example correct plan | Final HP |
| --- | --- | ---: | --- | --- | --- |
| 0 | 357 | 54907 | 41–37 | Heavy | 30–29 |
| 1 | 418 | 54148 | 29–25 | Shield then Light | 19–15 |
| 2 | 1771 | 52500 | 31–43 | Light then Heavy | 29–28 |

In the second case the shield goes up at 56648 and absorbs a Heavy at 56869. The player's follow-up Light is itself blocked. In the third case two Heavies require 7720 ms including reload, exceeding the available 7500. The first case needs only one Heavy. Remaining time after it cannot fit another shot.

Run `node --no-warnings --test tests/last-volley.test.mjs tests/siege.test.mjs`. Tests compare the drill with direct bot and Siege calls for all nine ordered action pairs per cut, including legal misses, malformed inputs, shield credit, event retention and replay. A plan can finish before its second choice. The winning opening remains distinct at 300, 400 and 500 ms setup in these scripted runs. These timings are rehearsal conventions. Real players, latency, bots and actual solving speed can change outcomes. The selected cuts avoid stopwatch grading and fit the existing 24-event window. Recheck both assumptions if replacing the cuts.

## Browser QA

Run `node --no-warnings tests/last-volley-play.mjs` with GAME_URL set to an existing loopback export, including the trailing slash. Chromium runs first, then WebKit, with one fresh context per language. The harness removes the local multiplayer marker from the HTML response and allows only same-origin GETs. Guests complete the opening puzzle and navigate through Crew and Siege. The test reads the journey from local storage without writing fixtures or changing progress.

| Guest | Initial viewport | Text | Browser motion preference |
| --- | --- | --- | --- |
| English | 390 × 844 | Standard | Default |
| Serbian | 568 × 234 | Large | Reduced |
| Croatian | 320 × 568 | Large | Default |
| Bosnian | 360 × 740 | Standard | Reduced |

The test checks a repeated Enter across the first prompt, rotation, exit mid-question and restart. Each scenario is then completed twice. The expected review is computed with the local model, while the browser enters measurements, identifies the unique animal, adjusts the landing position and finishes the line through real controls. The saved journey is compared against its pre-drill value after each review and exit. The model predicts these HP pairs in order.

| Scenario | First finish | Retry |
| --- | --- | --- |
| 1 | Heavy 30–29 | Light then Light 30–31 |
| 2 | Shield then Light 19–15 | Heavy 15–15 |
| 3 | Heavy then late Heavy 29–32 | Light then Heavy 29–28 |

This checks web behavior only. It does not test a live realm or native assistive technology.

On loopback build 8667, Chromium and WebKit each passed en, sr, hr and bs serially. All 48 reviews matched the table, including the shield and late shot, and all 24 retries showed the previous plan and wall totals. The saved journey stayed unchanged for all eight guests. Held keys, rotation during a prompt, numeric shortcuts and Escape back to the lobby passed. After rotation the test waits for the practice screen to match the viewport before measuring controls.

The 8671 rerun checked all three opening clues against their simulated event times on both engines, including the localized decimal separator. It passed all eight journeys after updating the accessibility assertion to normalize a nonbreaking space before the seconds unit. The core suite passed 23 checks including the three no-input bot projections.
