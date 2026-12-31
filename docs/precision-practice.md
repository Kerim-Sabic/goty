# Precision practice

From **Play → Perfect → Endless**, open **Precision practice**. The usual Endless button remains in place. Three different tasks use a single practice difficulty. A ring moves and changes radius, the watch sets a time between 2 and 12 seconds, and slice, pigment and angle use the same controls as the main game. Calm leaves the watch out and lets you study the swatch until you are ready.

The score is the rounded sum of the three marks plus the lowest one divided by four. If two tasks tie for last, the earlier one gets the retry button. Repeating it keeps its original target. The recap shows the latest attempt next to the first mark. New tasks clear the recap. Leaving practice discards the session. Practice has no ticket, XP or inventory record. [Method and simulated results](perfect-study.md) explain why this remains separate from competition.

## What changed in ordinary Perfect

- The colour controls use the visible track width on the first touch. Reference angles keep the same space for the readout before and after reveal. Arrow keys and the 44 px nudge controls retain their step sizes. Home and End select the endpoints.
- The stopwatch feedback works at any target. Slice percentages follow the player's decimal separator. Neither change alters the moves sent to the server.
- The review uses one set of coordinates for the strokes, drawn as inline vectors on web and with Skia on native. The dashed gold line marks an even split at the angle of the player's actual cut.

## Checks

Run the exported playtest locally, then run the commands below. Set `GAME_URL` to a numeric loopback URL with a port and trailing slash if using a port other than 8150. Set `DAY=1` for the daylight comparison. Set `BEFORE` and `AFTER` for the [ordinary control comparison](perfect-controls.md).

```sh
node --no-warnings --test tests/precision.test.mjs
node --no-warnings tests/precision-play.mjs
node --no-warnings tests/precision-keys.mjs
node --no-warnings tests/precision-clock.mjs
node --no-warnings tests/perfect-controls.mjs
```

| Check | Result on local exports |
| --- | --- |
| Play through review, retry and new board | All eight browser and language combinations passed. Widths were 320, 390, 430 and 820 px. Saves compared equal. No scoring request. |
| Keyboard | Chromium and WebKit reached all five task types. Escape and leaving the pad cancelled incomplete lines. Enter and Space worked. A zero improved to 100 on retry while the original marks stayed 49, 0 and 0. The review drew the gold guide and focus returned to the practice button. |
| Controlled stopwatch | Both browsers and all four languages passed 21 exact targets, one early and one late stop and the automatic 15-second finish. All 192 cases exercised the same display and score code. |
| Ordinary controls | All 16 candidate scenarios passed the first touch and reveal checks. |

The real-time run fixes the deal seed with the calendar clock and uses the browser's running animation timer. The separate stopwatch check advances a controlled clock. It waits for visible changes when starting, revealing the first second and hiding the hand. This avoids reading the previous rendered frame. [Visual comparisons](../design-log/precision/README.md) include a WebKit retry that exposed unpainted canvases. The keyboard check now inspects pixels in the displayed slice.

These are local browser checks. They do not measure real players, native finger latency, VoiceOver or TalkBack. Feedback wording in Bosnian, Croatian and Serbian still needs native-speaker review.
