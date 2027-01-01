# Season track

On short wide screens, the game shell supplies the available width and height for Pass. Season keeps the three tabs and five-column grid on the left. The hero, XP and selected prize share the right column above the action. Long details scroll with the prize initially in view. Portrait uses a smaller side-by-side hero and progress header. On short phones the tabs stay above it so changing panels does not move the controls. Crowns, free markers, ownership checks and the UTC reset text keep their original meanings.

## Reproduce

From the repository root in PowerShell, use the local web exports. Only numeric IPv4 loopback is accepted.

```powershell
$env:GAME_URL='http://127.0.0.1:8654/'
node --no-warnings tests/season-track.mjs --before
$env:GAME_URL='http://127.0.0.1:8658/'
node --no-warnings tests/season-track.mjs
```

The baseline records layout problems. Both modes fail incomplete journeys or incorrect actions, XP, dates or statuses. Strict mode also checks geometry, visible tiers, stationary tabs, labels and minimum 44 px targets. Inspect `.cache/quality/mesa/season-track/` for port-specific screenshots and results.json.

- Chromium and WebKit run serially at 320×568 and 568×234 Serbian large with reduced motion, plus 390×844 English. Chromium also covers Bosnian and Croatian large at 568×234.
- A fresh browser guest plays the opening round, opens Hero → Season rewards, selects a pass tier, browses Mastery and Seasons, returns to Track and reloads. The probe dismisses global offline notices before measuring. No nonlocal traffic, sockets, account, purchase, restore or redemption steps.
- Serbian boundary cases replace local history with 40 current-season rounds settled by the existing rules. One score of 81 and 39 scores of 83 yield 2,399 XP. Forty scores of 83 yield 2,400. The test checks tier 40 changing from one XP remaining to wearable and tier 39 still requiring the pass. It never grants a pass or presses the reward action.

## Local browser results

Both builds completed 64 captures. The baseline logged 40 geometry or position findings across those captures. Build 8658 passed with zero findings. Counts below are fully visible fresh tiers and CSS pixel measurements in both engines.

| Guest viewport | 8654 tiers | 8658 tiers | 8658 primary target |
| --- | ---: | ---: | ---: |
| 568×234 SR large | 0 | 10 | 253×52 |
| 320×568 SR large | 10 | 10 | 292×64 |
| 390×844 EN | 10 | 20 | 362×64 |

At 568×234 the primary action moved from y=496 to y=177. The 320-wide tab row stayed at y=59 when switching to Mastery, eliminating the 123 px jump. An offline banner can cover the header until dismissed. On advanced saves the pass offer remains first in the grid, so the selected high tier may require scrolling even though its name and action are visible. These checks cover browser emulation only, with no verified pass or native cutout testing.
