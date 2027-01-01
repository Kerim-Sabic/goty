# From first comparison to replay by keyboard

Set `GAME_URL` to an HTTP loopback origin such as `http://127.0.0.1:8556/` and run `node --no-warnings tests/keyboard-journey.mjs`. The test uses the real local host. It blocks outside requests, starts with an empty browser context and uses Tab, Shift+Tab, arrows, Enter and Space. It never moves focus through script. The console identifies the ignored screenshot and geometry directory for that run.

## Where focus went

In Chromium at 320×568, Serbian large, on 8553 the final game sat at x308–352. Its centre was outside the viewport after 34 more frames. Selecting it and tabbing back left the first game at x−32–12. WebKit exposed both ends. The selection itself was correct. The runner treats the missing 32 pixels and failed centre hit test as defects, even if the round finishes.

Keyboard focus on an overflowing strip now brings the focused pick fully into view. Selection waits for activation. On 8555 the endpoints were x276–320 and x0–44 in both engines. The compact and 1366×768 English profiles each recorded 86 focus observations and 23 accessible-name snapshots. Both engines finished the intro and one connected Endless round with exactly one start and finish request per guest for Endless. The same four journeys passed again on 8556.

The map required 26 forward Tab presses to reach Play on these fresh profiles, including 14 plots. Traversal is still long. A browser outline, focus location and accessibility-tree name are useful checks. Native keyboard navigation and screen-reader announcements need device review.
