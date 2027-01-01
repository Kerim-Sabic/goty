# Touchdown map recovery

A player can aim as soon as either texture is usable. Both WebPs describe the same view of Earth. The globe shader reads the actual size of each input so a missing overview never changes the geography. The 1024 × 512 map (152,760 bytes) gives a softer image when zoomed in. The 4096 × 2048 relief (2,221,154 bytes) can look grainier when zoomed out without the overview. Scoring and the 1.1 second steering interval are unchanged.

If neither file works, the player sees the parachute and Try again. Back remains available. On web a request that hangs is aborted at ten seconds. A browser reconnect after both failures also retries. The game cancels pending web work when leaving, drops late results and retains each complete image for twelve seconds after the last flight closes. A rematch can reuse that image. Native uses the packaged asset resolver and Skia decoder. The network checks below cover the web export.

## Reproduce

Run the [package](../store/PLAY.md) on a free numeric loopback port. The before flag records observations on the earlier build. Strict mode checks recovery on the revised build.

```powershell
$env:GAME_URL='http://127.0.0.1:8523/'
node tests/touchdown-loading.mjs --before
$env:GAME_URL='http://127.0.0.1:8530/'
node tests/touchdown-loading.mjs --strict
node tests/touchdown-touch.mjs --strict
```

Evidence goes to `.cache/quality/amrudin/globe-loading/<port>-<mode>/`. The test runs real Skia on loopback at 320 × 568 in Chromium and WebKit. It holds or fails individual image transfers, checks button state, compares the projected disk against each engine’s normal capture and compares the revealed distance and points with the core. The image comparison excludes controls and the marker. It cannot detect all visual defects.

## 1 January 2027

On be531b0 either missing request left the empty sky, enabled Zoom and an uncaught error. Two invalid responses offered Back alone. On the revised export all 18 scenarios passed. The 16 landings matched the initial position, 3,114 km and 13 points. Both exits while waiting left history unchanged. With relief held open the player could pan from 71.3° W to 60.1° W. Releasing the response during the drag kept that location, then dragging back returned to 71.3° W.

Both failed and unreadable responses recovered through the first retry. Offline then online recovered without a tap. Stalled requests exposed retry 9,956 and 10,547 ms after the test saw the city. These are single observations on a local server. The [separate gesture run](touchdown-touch.md) passed all four profiles and 16 verdicts. Physical devices and OS background behavior remain open.
