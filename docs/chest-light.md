# Outfit chest lighting

Run one browser at a time against a packaged local guest host.

```powershell
$env:GAME_URL='http://127.0.0.1:8596/'
node --no-warnings tests/chest-light.mjs --before
$env:GAME_URL='http://127.0.0.1:8599/'
node --no-warnings tests/chest-light.mjs --strict
node --no-warnings tests/chest-light.mjs --strict --webkit
```

Each fresh guest finishes the introduction, visits the locked chest, plays To Scale twice and claims the first outfit. The check verifies three rounds, one opening and a single Emberfall Knight in local storage. No save injection. Browser time zones select night and noon at 320×568 Serbian large, dawn and golden hour at 390×844 English. Dawn requests reduced motion. Night also rotates to 568×234 after opening.

On Chromium 8596 the ready gold heading reached 1.06:1 against the night sky and the held name 1.63:1. The chest moved up 24.5 CSS px when the extra action arrived. On 8598 those readings were 10.58:1, 10.23:1 and zero movement. The portrait light now follows the chest bounds so the moon and clouds stay visible between shaded text regions. Spare space around the note absorbs the extra action.

Evidence goes to `.cache/quality/mesa/chest-light/<port>/<browser>/`. For each of 13 views the test hides only the measured glyphs and their shadows for a second capture and compares computed text color with the brightest backing inside the text ranges. This conservative screen sample excludes font antialiasing. Strict requires 4.5:1 for all four labels, 3:1 for the strongest chevron pixel against adjacent gold and at most one CSS pixel of portrait art displacement between ready and held. The primary action must be enabled, at least 44 px high and reachable at center. Baseline skips contrast and displacement thresholds. These are settled web views of the first outfit, without native device or later outfit coverage.
