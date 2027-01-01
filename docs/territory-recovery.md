# Territory sheet recovery

## Fixed camera placement · 1 January 2027

On integrated export 8577 the eight Chromium and WebKit journeys reached Retry at its original size on all 24 interrupted downloads. All 24 first centre taps recovered. The historical 8571 run needed six Overview workarounds. Loading and Retry now sit outside the transformed board. The private 14-plot surface retains its original placement.

From the project root, run against a hosted, connected local export.

```powershell
$env:GAME_URL='http://127.0.0.1:8571/'
node tests/territory-recovery.mjs --before
# Change GAME_URL to the candidate first.
node tests/territory-recovery.mjs --strict
```

Each run writes PNGs and measured JSON to `.cache/quality/nabke/territory-recovery/<port>-<mode>-<time>/`. Both modes require all eight journeys and 24 recoveries to finish. Strict also fails on clipping, wrong text, small type (under 14 effective CSS px), small touch targets (under 44×44), disabled or missed Retry centres, or a live action during loading. These size checks are local regression thresholds. Inspect the screenshots for contrast and occlusion.

## Reproduction

Chromium and WebKit, each at 568×234 Serbian large and 390×844 English. Finish the opening round. Open War map (91) or Crew → 169 → Join in separate fresh guests. Hold the real mist sheet until the loading label appears, abort it, restore access and tap Reload island. If the centre is unreachable, record that defect before switching to Overview for another attempt.

Pan down and right, then switch to Meridian. Repeat with `256-7`. Switch to Emberfall in Overview and repeat with `256-3`. All taps use the touchscreen. Drag uses Chromium touch or WebKit mouse. Check the replacement fetch, plot count, selection, re-enabled action, saved progress and inventory after each recovery. Return Home to all 14 plots. Realm choice and map mode are expected to change.

## 8571 baseline

In both browsers, 169 Serbian opened with Retry at (−24, −48). On 91 after panning, Serbian placed it below the screen and English put its centre behind the lower status area. Six of 24 centres missed. All eight Overview retries shrank to 12–17 px high with approximately 4–6 px lettering. The loading label moved and shrank with them. Both controls in `src/Island.tsx` sit inside the camera transform in `src/Territory.tsx`.

All 24 retries worked after six Overview workarounds. All eight guests retained their progress and inventory. This exercises local browser request failures, not the full timeout, physical touch precision, shared campaigns or native rendering.
