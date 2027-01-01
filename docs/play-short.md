# Play dock in short landscape

From a packaged local host, set `GAME_URL` to numeric loopback and run the two modes against the appropriate exports.

```powershell
$env:GAME_URL='http://127.0.0.1:8551/'
node --no-warnings tests/play-short.mjs --before
# Set GAME_URL to the candidate port before running the next command.
node --no-warnings tests/play-short.mjs --strict
```

Each profile starts with a new browser context and completes the real introduction. Open Play from the island, choose all eight games in strip order, switch to Daily without launching, scroll, turn to 320×568 and back with Top That selected, choose Endless and To Scale, start, exit without answering and tap Map. Check the active game, mode, action label, dock position, hit surfaces and progress. Only an Endless To Scale start is permitted. Network traffic stays on loopback. No saved game or response data is injected.

English uses desktop mouse input. Serbian large uses mobile emulation and touch taps. Chromium mobile also gets an upward swipe. Desktop and Chromium use wheel input. Mobile WebKit lacks a Playwright wheel, so the harness uses pixel scrolling on the playfield there. Checks measure before any scroll assistance and tap screen coordinates. No locator action brings a tap into view.

## Baseline 8551

Chromium and WebKit each ran English and Serbian large at 568×234, 568×320 and 844×390. All 12 Play screens opened with the dock and launch button below the viewport. The map itself fit. The Play field was 568 px high with outer scroll ranges of 334, 248 and 178 CSS px respectively. Its dock began at y=504 in English and y=500 in Serbian large.

At 568×234 the game strip was entirely offscreen. At 568×320 the strip was partial. At 844×390 the English mode buttons were clipped. Scrolling to the bottom exposed the dock. Turning back from portrait and leaving an Endless session both reset the outer scroll position to zero and hid the dock again. Daily and the last game stayed selected through rotation.

After scrolling, all 96 game selections registered. All 12 guests started one Endless session each and returned to the island with unchanged round count, history length, XP and scouts.

The baseline mode permits these layout findings. Strict also requires the dock to stay fixed, game strip and actions to fit, and the outer field to need no scrolling. Both reject incomplete journeys or unexpected operations. Evidence is stored under `.cache/quality/nabke/play-short/<port>-<mode>/` as screenshots and control geometry. No guest identifiers or ticket contents are recorded. No physical device, native rotation or ranked submission was tested.

## Browser checks on 8553

Play now shares its width between the selected game's stage and the launch controls. The preview uses the measured space between the title and the rule. Game selection, all four modes and the active dock keep their positions. A pending round takes the stage's place until the player chooses whether to retry.

Both `--strict` and `--strict --languages` passed. The second option runs Bosnian and Croatian large text at 550×234, 640×280 and 704×320. Across the two runs all 192 game selections registered. The 24 guests each chose Daily, rotated to portrait and back with their selection intact, started Endless and left before submitting. No scroll assistance was used. The [keyboard journey](keyboard-journey.md) covers the narrower portrait strip.
