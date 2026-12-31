# Daily reminders at the point of choice

| Previous placement | At the switch |
| --- | --- |
| ![Serbian settings after a web guest asks for a reminder. No explanation is visible.](before.png) | ![An explanation directly beneath the reminder switch in Serbian.](after.png) |

A guest opens Settings on a 320 × 568 screen, uses large text and asks for a daily reminder. The browser cannot schedule it. The old screen turned the switch back off and left the reason 646 CSS pixels below it. The current screen announces the reason in a live region immediately below the switch.

The previous gap varied from 587 to 646 CSS pixels in the four languages. Chromium and WebKit each passed all four revised cases. The test also changes Calm, sound, large text and reduced motion, then reloads to compare saved choices.

Run `node tests/reminder-play.mjs` with `GAME_URL` set to a loopback game root. Use `--before` with the earlier export. [Generated iOS project and device checks](../../docs/ios-project.md) cover the separate native path. Screen reader speech and notification delivery remain device checks.
