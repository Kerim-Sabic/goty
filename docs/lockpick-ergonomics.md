# Lockpick typing and correction

Run from the game root in PowerShell. The historical switch requires the known missed second-thumb actions to reproduce. Strict requires both actions to work without another tap. Set `$env:OVERLAP='1'` for only the two Chromium mobile profiles.

```powershell
$env:GAME_URL='http://127.0.0.1:8494/'
node --no-warnings tests/lockpick-ergonomics.mjs --before
$env:GAME_URL='http://127.0.0.1:8509/'
node --no-warnings tests/lockpick-ergonomics.mjs --strict
node --no-warnings tests/lockpick-ergonomics.mjs --short
```

Use the port of your export in place of 8509. The default is 8150. The test accepts only a numeric port at HTTP loopback on 127.0.0.1.

## Retest on 31 December 2026

[Compare the key states and short layouts](../design-log/lockpick-input/README.md). In the 8509 export all eight standard profiles reached Results with the expected 95 points. All four touchscreen profiles received the five-letter burst in order (119–138 ms for the whole burst). In the two Chromium touch profiles, Erase cleared the intended letter, even when already enabled or when the letter was released first. Cancelling or sliding away kept it intact. Try accepted exactly one attempt while the fifth letter was held. WebKit covered sequential taps only.

The web buttons track the overlapping contact through release, suppress its compatibility click and check the release position. Ordinary taps, mouse and keyboard use the existing press path. The split layout previously inherited the island's 320 px minimum height. The new keypad fits 568 × 234 with a two-line hint, three 44 px rows and a 48 px action row ending at y=233. Narrower heights can still scroll. The 16 further `--short` cases solved the one- and four-lock modes in all four locales in Chromium and WebKit at large type. The checks covered all 5 or 20 dials, key centres, action heights, feedback bounds, results and zero scroll. A draft had two pixels of font overflow in Chromium. The final hint has two 22 px lines.

Native simultaneous touches, rotation during active contact and physical devices are outstanding. [The pinned Hermes source](https://github.com/facebook/hermes/blob/hermes-v260318099.0.5/lib/VM/JSLib/Array.cpp#L152-L190) registers the immutable array update used for Erase. The local CLI is compiler-only. The source check does not exercise native touch delivery.

The test opens an ordinary private Endless challenge with `?game=lockpick&mode=endless&difficulty=easy&seed=25&locale=sr&large=1` or the English equivalent without large type. Fresh contexts permit only static loopback reads. There is no host scoring or account. Every run finishes a wrong first guess with exactly one locked dial, erases an unfixed letter, completes the answer and checks the second-try score against the core before continuing to Results.

## Reproducing the two losses on 8494

- Hold Љ or Q. With a second finger tap and release Erase, then lift the first. The letter remains. Repeat after typing Ж or P so Erase is already enabled before the overlap. Both letters remain.
- Enter КЉЉЉ or RZZZ. Hold the fifth letter (Љ or Z) and tap Try with the other thumb once enabled. Release Try, then lift the first thumb. Attempt one stays open. A fresh tap submits it.
- Both targets received trusted touch starts with two active contacts and ends with one remaining. The letter keys handle their own touch alongside the responder in `src/Lockpick.tsx`. Check the action buttons' handling of a second contact, including cancellation and deduplication of the ordinary press.

On Chromium, the browser input protocol maintains contact IDs for overlapping thumbs. It also sends touchCancel on Erase and Try. Cancellation should leave the word intact. No DOM events are dispatched by the harness. WebKit exercises sequential touchscreen taps. Both desktop engines use repeated keyboard down before up for letters, Backspace and Enter, plus Latin digraph input in Serbian.

## Scope and evidence

The two mobile sizes are 320 × 568 Serbian large and 390 × 844 English. The resize check rotates with a partial entry to 568 × 320 then reduces height to 234. The web keypad has no editable field. This is a viewport stress case. The short screenshot records initial visibility before Playwright scrolls Erase into view. The native device checks in `NEEDED.md` remain open, including overlapping thumbs, actual software keyboards and safe areas.

Per-profile JSON and screenshots are under `.cache/quality/mesa/lockpick/<port>/`. Compare `chromium-sr-320-overlap.png`, `chromium-sr-320-overlap-try.png`, `chromium-sr-320.json` and `webkit-sr-320-solved.png`. Each JSON records the measured bounds, tap burst duration, dial mismatches and score. Chromium mobile also records contact targets, active counts and timestamps.

On 8494 the historical checks passed in eight profiles. All four mobile profiles registered the five consecutive taps in order (104–306 ms per burst) and finished on attempt two with 95 points. The minimum portrait letter measured 29 × 44 CSS pixels in Serbian and 35.09 × 50 in English. Every portrait and settled landscape key centre hit its intended button. At 234 pixels high, the bottom action row ended at y=298 in Serbian and y=285 in English. Erase required scrolling and worked after scrolling. WebKit can report the new viewport before the keypad has moved. Rotation checks wait for the rendered keypad to enter its new position. Input during that transition remains unverified.
