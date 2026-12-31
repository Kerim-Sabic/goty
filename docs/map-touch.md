# Picking a private island plot

The 320×568 large-text map has staggered rows 28.75 CSS pixels apart. Adjacent centers are roughly 31 px apart horizontally. Giving every plot a 44 px rectangle would overlap neighboring centers' approach paths. The direct geometry stays aligned with the art. Each visible score remains an alias of its plot and has no separate keyboard or screen reader stop.

Two 46×46 controls beside the selected title cycle in displayed row order with wraparound. They call the private map's selection callback. The existing primary action launches the selection. This also works with scores hidden. A localized number distinguishes plots that share a game. The controls mount after the island reports its first committed picture. War and read-only islands have no such controls.

Returning sweeps that move over ten layout points cancel the plot or score press. This threshold is a design choice to permit small finger motion. The footer leaves the last visible score's lower edge reachable.

## Local checks

Use loopback Expo exports in separate browser contexts.

```powershell
$env:GAME_URL='http://127.0.0.1:8365/'
$env:BASELINE='1'
node tests/map-touch.mjs
$env:GAME_URL='http://127.0.0.1:8351/'
$env:BASELINE='0'
node tests/map-touch.mjs
$env:AFTER=$env:GAME_URL
$env:ONLY_AFTER='1'
node tests/island-loading.mjs
```

Both browsers played a bridge step before opening the map. At 320×568 Serbian large and 390×844 English, the original and revised maps each passed 56 center taps. Plot and score origins matched exactly. All four baseline profiles changed selection after a mouse drag returned to the original plot. The candidate retained selection after all eight plot and score drags, plus four Chromium touch drags.

Across 56 selected states, nine points per badge and nine per direction control yielded 7,056 and 1,008 successful hit probes respectively. The script also checks score taps, keyboard activation, retained focus, localized status and action names, loading with held artwork, launching Nobody Said That, returning, and reaching the 91-plot War overview. Loading and failure recovery passed six scenarios. The existing 8 and 14 MiB texture budgets held.

Screenshots and coordinates are private scratch under `.cache/quality/mesa/map-touch/{8365,8351}/`. Compare `chromium-320-scores.png` and inspect `webkit-320-pick13.png` for the bottom badge. WebKit drag checks use mouse input. Browser semantics do not verify native screen readers, physical touch or OS cancellation.
