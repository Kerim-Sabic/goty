# Private practice return paths

## Baseline on port 8612

The highest-impact failure was an unintended second commitment. In Discovery, two touchscreen taps 43 ms apart at the first Lock position advanced directly from 1/3 to 3/3. The player never chose a second estimate. In the same run Metre Challenge advanced from 1/5 to 2/5 with 46 ms between taps. Discovery guards the current component with a ref. The next panel remounts with a fresh ref and can accept the trailing tap. Carry a short guard into the new panel and release it on deliberate adjustment, as StaffTrial does.

| Endless entry | Focus on entry | Focus after keyboard Back | One more held Enter keydown | Back touch pair at 390 × 844 |
| --- | --- | --- | --- | --- |
| Metre Challenge | Body | Body | Remained on Play | Map, 63 ms |
| Discovery | Body | Discovery | Reopened | Map, 59 ms |
| Precision | First exercise control | Precision | Reopened | Map, 65 ms |
| Workshop | Body | Workshop | Reopened | Map, 81 ms |
| First move | Body | First move | Reopened | Map, 68 ms |

- With Scale selected, Tab to Metre Challenge, press Enter, then Tab to Back and press Enter. The return leaves focus on the document body. Include the Staff entry in the keyboard return mapping in `src/Game.tsx`. Precision already focuses its initial exercise control. The other four entries left the body active on arrival, so Tab was needed before using controls.
- On each of the other four routes, hold Enter on Back through the transition. A second keydown without a keyup activated the restored control. Suppress repeat activation until release, without swallowing the next intentional Space or Enter.
- Back twice at the same screen point reached Map from all five pages. The second contact hit the new Play Back control. Guard the destination briefly against the same gesture crossing the unmount. Do not disable unrelated Play actions.
- Select Four locks, enter First move, return once. The variant read Single lock before the held-key repeat. `src/ArcadeHub.tsx` stores the variant in local component state initialized to false. Keep this choice across the private visit if returning to the player's previous rules is intended.

## What the test actually measured

Set `GAME_URL` to a numeric loopback URL with trailing slash. Run `node tests/practice-return.mjs --observe` to record the above failures. Run `node tests/practice-return.mjs` as the strict regression check. Observe mode still asserts save equality, input readiness and absence of browser errors. The test uses one Chromium guest, English, with the ordinary opening tutorial. It permits only same-origin GET requests, blocks WebSockets and aborts all other requests. The app attempted a startup hello POST, which was blocked before transmission. No practice request was blocked in this run.

Desktop used 1280 × 800. After selecting a game and mode, the script reached entries and Back by actual Tab presses, used Enter and a second keydown before release, then exercised fresh Space activation. The five entries were absent in Daily. Touch used the original screen coordinate twice with two animation frames between contacts. Times in the table are host-side dispatch intervals from one run. They are examples, not estimates of player error rates. A repeat interval above 240 ms invalidates the check.

The serialized journey save matched before and after each route. Empty Workshop Pull and First move Try after the opening were disabled in the DOM, and two taps did not advance their counters. The Chromium accessibility tree exposed named buttons, including Back, on the entry screens. Keyboard steps changed both Scale sliders, and each DOM aria-valuetext matched the displayed measurement. This Chromium build also reported blank CDP valuetext for a standalone slider with an explicit value string, so the test checks DOM text and accessibility-tree focus separately.

Coverage concerns the five Play links in `tests/practice-fit.mjs`, first-screen controls, and return behavior. Precision deals vary. Its first exercise is sampled, not exhaustively enumerated. No assertions cover spoken output, physical devices, native hardware Back, signed-in state, or complete round outcomes.

## Integrated check

On 8615 and 8618, all five Play entries regained focus on keyboard return. A repeat of held Enter kept the player in Play. Fresh Space still worked. Returning from First move preserved Four locks. Two rapid Back contacts stayed in Play on every route. The short guard applies to a touch return's Back action, leaving game selection and launch available. The Discovery guard carries across panels, and moving the estimate immediately enables a new commitment. Two taps 35 ms apart stopped at 2/3. The Metre Challenge control stopped at 2/5. Saves stayed unchanged.

On 8611, eight of 144 large-text control checks lost part of their vertical target. At 1280 × 800 only 36 px remained for some Serbian actions. Reserving 16 px in the stage budget restored 44 px or more in all 144 cases per engine on 8612. Run `node tests/practice-fit.mjs` and the WebKit variant with `GAME_URL` set to the local host. The matrix covers four languages at 320 × 568, 568 × 234, 390 × 844 and 1280 × 800.

## Seven routes

Run `node --no-warnings tests/practice-return.mjs --all` with `GAME_URL` pointing to the integrated local build to include Next flight and Find the gap. Omitting the flag preserves the five original routes for comparison.

On 8687 in Chromium, keyboard focus landed on the action button for Precision and the exit control for the other six practices. Each exit restored focus to the original Play button. Held Enter reopened none of them. Two taps at Back, 63–157 ms apart across the seven visits, always left Play open. The paired Lock inputs stopped at 2/5 in Metre challenge and 2/3 in Discovery. The test observed no practice requests or page errors. These checks cover web focus and touch emulation.
