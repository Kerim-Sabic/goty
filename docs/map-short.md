# The guest’s first island in landscape

From the checkout root run `node tests/map-short.mjs --before` against the local 8545 tools host. For a candidate set `GAME_URL` to its HTTP origin on numeric 127.0.0.1 and use `node tests/map-short.mjs --strict`. Baseline records findings and fails on a broken journey. Strict also fails on measured issues. Each engine runs English and Serbian large in fresh mobile contexts. Only the local host can serve assets or guest play calls. No preloaded save, simulated replies or account flow.

## Reproduce on 8545

Open `/?locale=sr&large=1` at 568×234. Tap + once on the opening Scale, then Lock. After the capture ripple the first island shows 62. Compare with `/?locale=en`. Both WebKit and Chromium reproduced three separate problems.

* The first Petalreach action row runs off the right edge even at 568×320. War map spans x542–627 in Serbian and x493–611 in English. The Serbian centre misses, leaving only 26 px of the button. The neighbouring realm and later return have a shorter action row.
* At 234 high the final three plot badges and tabs are below the viewport. Play again spans y187–251 in English and y187–277 in Serbian. Scrolling the playfield 86 px reveals all plots and the full action.
* Serbian tabs span y282–350 inside a 320 px panel. At 234 high even maximum scroll leaves only 38 px of icons. At 320 high there is no vertical scroll. Labels stay hidden in both cases. After Results the tabs start at y284. Returning through Play or resizing to 320×568 and back did not resolve clipping.

Check the split minimum in `src/Game.tsx`, the first map’s four-action row, and the combined height of status, wrapped primary and tabs in `src/Chrome.tsx`. Budget for large text in both axes. At 844×390 neither locale showed these failures.

## Evidence and limits

All 12 runs had successful guest hello, next and previous realm navigation, 14 correct plot selections, both plot arrows, Play again, six additional Scale locks, seven saved Scale entries and a return via Results and Play. These are local island rounds in an online guest session. No ranked submission is implied.

Each run writes JSON and viewport PNGs under the ignored quality scratch directory in `map-short/<port>/<mode>/`. Compare `webkit-sr-568-234-arrival.png`, `-bottom.png`, `-return.png` and `-resized.png`. Rectangles are rounded CSS pixels. The script measures before scrolling and tests centre hits at the original coordinates. It explicitly scrolls for recovery and taps via Playwright touchscreen. A badge can select its own plot. Partial buttons can still respond. War map was measured without entering it. Programmatic scrolling does not establish physical swipe usability. Strict checks viewport bounds and hit targets, not glyph recognition.

## Short map on 8551

Both `--strict` and `--strict --languages` passed. The latter uses Croatian and Bosnian large text at 550×234, 640×280 and 704×320. Across the two runs Chromium and WebKit completed 24 new guest journeys. All 336 plot selections matched their intended building. Every journey switched islands and returned, reached seven saved comparisons, and showed zero vertical travel on the opening map. At 568×234 in Serbian large, the main action occupied x297–515 and y133–185. The War map shortcut and labelled dock remained visible.

This isolates the island itself. The 8551 Results and Play screens still needed vertical travel to reach their return buttons. See [Results](results-short.md) and [Play](play-short.md) for the separate checks. No physical device was involved.

The later regression also rejects any assisted scroll to Results or Play. This passed on 8553 in English and Serbian, then on 8554 with `--languages` for Bosnian and Croatian.
