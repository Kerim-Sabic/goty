# Play after a lost connection

Run from the project root against the existing loopback exports.

```powershell
$env:GAME_URL='http://127.0.0.1:8648/'
node --no-warnings tests/play-interruption.mjs --before
$env:GAME_URL='http://127.0.0.1:8651/'
node --no-warnings tests/play-interruption.mjs
```

Each viewport gets a fresh Chromium guest with Serbian large text. Only same-origin loopback GETs and local hello pass. The test requires a successful hello and blocked daily.status, completes the opening puzzle and opens Play. This reproduces interruption during bootstrap. It does not simulate a timed outage after a fully synced session.

| Viewport | 8648 before dismissal | 8651 with notice open |
| --- | --- | --- |
| 568 × 234 | Seven picker rectangles and two mode rectangles overlapped. Scale, Touchdown, Lasso, Line and Perfect lost their centers. | All clear. Tap dismissed. |
| 320 × 568 | Events lost its center. | All clear. Enter dismissed. |
| 390 × 844 | Events partially covered despite a usable center. | All clear. Launched with notice open. |

The baseline flag requires those defects on 8648, then dismisses before exercising controls. Strict mode keeps the warning in the preview while checking the picker. It checks the localized dismiss label, text bounds, target sizes, hit centers and notice overlap. Tab reveals all eight choices without changing selection, Enter selects the last and the preview arrows wrap. Touch selects all games and modes. The test checks access to navigation, room, variants and available practice controls without starting online activities. Only local Endless To Scale launches. Its commit button must be exposed and no round.start attempted.

This request policy creates no pending submission. The [lost receipt test](pending-interruption.md) covers the landscape rule slot beside Check last round, keyboard dismissal, re-entry and a single credit after a dropped reply. Native screen readers remain unverified.
