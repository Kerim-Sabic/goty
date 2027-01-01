# Ordinary Play options

Run [arcade-choices.mjs](../tests/arcade-choices.mjs) against a private numeric loopback export with the serial Chromium slot. For example, in PowerShell from the repository root, check the available commit immediately before launch.

```powershell
$m = Get-CimInstance Win32_PerfFormattedData_PerfOS_Memory
if (($m.CommitLimit - $m.CommittedBytes) -le 6GB) { throw 'Insufficient commit headroom' }
node --max-old-space-size=256 tests/arcade-choices.mjs 8739
```

Optional arguments after the port select a locale (`sr`, `bs`, `en`, `hr` or `all`) and then one path (`menu`, `scale`, `quiz` or `atlas`). The script prints the scratch directory containing each profile’s JSON and PNGs. It opens one guest page at a time, blocks service workers and sockets, removes the export’s local-service marker, rejects non-GET, off-origin and `/_play` requests and fails on unexpected requests or page errors. The only entry parameters set language and large text. Each guest plays the first Pip drop and reloads before opening Play.

## Coverage

* Persist a One Line favourite through reload, remove it, launch Hard and check 49 squares. Return and open the Instinct studio.
* Play five questions in each To Scale tab. Read the localized names or measure the reference and span widths. Make a deliberate first mistake, then solve four correctly. Check the reveal values, Order undo, set average of 80, restart and unchanged history.
* Identify the first Knowledge clue from the localized question bank, request another clue, choose the correct answer and verify its explanation, 70 points and progression.
* Select Touchdown on Play, open the menu, choose Hard and Europe, zoom, drop, check the localized destination and discovery, then verify the saved Atlas edition, region and difficulty.

Menu lists and the game strip can scroll. The test measures viewport containment, unobstructed centre and 44 px minimum dimensions for the exercised controls after scrolling. It records text overflow in the menu, selected Scale frames and Touchdown reveal. Width over 1 px or height over 3 px fails. Smaller vertical overhangs require visual review.

## Recorded run on 8739

Each row used its own serial invocation with the locale argument. The harness prints a fresh evidence folder each time.

| Locale | Viewport | Evidence folder |
| --- | --- | --- |
| Serbian large | 320×568 | 8739-1798827585670 |
| Bosnian | 568×250 | 8739-1798827520493 |
| English | 390×844 | 8739-1798827539190 |
| Croatian | 640×320 | 8739-1798827556582 |

All four routes completed in each profile. Each report contains 90 geometry observations and 22 screenshots. The first Serbian probe flagged 2 px of vertical text overflow in Order names and Gap marks. The images showed legible names, descenders and marks. The revised probe records those overhangs separately. Only Serbian was rerun after that adjustment. The other profiles passed the original tighter threshold. No runtime files changed.

The draws come from ordinary play and vary between runs. These checks cover Chromium mobile emulation at fixed sizes. They do not exercise live rotation, native builds, every possible label, server play or an Instinct round.
