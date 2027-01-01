# Guest Results in short landscape

Run `node --no-warnings tests/results-short.mjs --before` from the project root with the local guest tools host on 8551. Set `GAME_URL` to the candidate's numeric HTTP 127.0.0.1 origin and run `node --no-warnings tests/results-short.mjs --strict` for regression. Both runs need Playwright Chromium and WebKit and a working guest host. The baseline records clipping and fails on a broken journey. Strict also fails on recorded visibility, hit or label issues.

## Reproduce

1. Open `/?locale=sr&large=1` as a new guest at 568×234. Tap + once and Lock. From the island choose Play again and repeat + and Lock for the six comparisons.
2. Inspect Results before moving the page. Scroll down, tap Play again and complete the connected Endless comparison. Check Results again. Use Back to map and change realm in both directions.
3. In a separate fresh guest context open `/?locale=en&game=top&mode=endless&seed=870&difficulty=medium`. Choose correctly once then miss and advance each reveal. This private challenge yields 10/100, +16 XP and one scout. Return to the island and check the realm controls.

The script repeats both journeys at 568×234, 568×320 and 844×390 in English and Serbian large. It checks the guest handshake, a single successful replay deal and finish, tally against saved history, XP against the points formula and the saved rounds after returning. It never invokes Share. No game state is injected.

## Measurement

Each fresh context writes JSON and viewport captures under the ignored quality scratch directory in `results-short/<port>/<mode>/`. Match a file by engine, locale, width, height and game. Compare `chain`, `again` and `challenge` with their `-summary` views and `reached-*` actions. Earlier captures for a different run can remain in the directory. Use the JSON recovery list for that run.

Bounds are rounded CSS pixels after the saved tally appears. Visibility intersects the viewport and clipping ancestors. The script checks text ranges and centre hits before any Results scrolling. For recovery it sets scroll offsets only on scrollable ancestors and sends touchscreen taps at measured centres. This tests reachability in mobile browser emulation. Physical swipe handling, native safe areas and OS sharing remain untested.

## 8551 baseline

Both engines completed 24 journeys with 36 Results screens. Share, replay and map return were entirely below the fold on all 36. Atlas appeared 33 times and was also below the fold. The heading and back arrow were visible. The footer began at y412, replay at y456 and map return at y520, ending at y564 regardless of viewport height.

* At 568×234 the English tally started at y241. Serbian large showed 6 of 52 px at y228, too little to read the number.
* At 568×320 the tally fit. Only 2 px of English stats or 8 px of Serbian stats appeared.
* At 844×390 the score and stats fit together. Both languages still needed scrolling for the next action.

After scrolling, all 36 Share centres hit their intended controls. Twelve replay taps led to twelve successful connected finishes. All 24 map returns and subsequent realm round trips preserved progress. For a representative pair compare `webkit-sr-568-234-top-challenge.png` with `webkit-sr-568-234-top-reached-result-return.png`. The recovery list records additional tap-specific scrolling after the summary and Share probes.

## Results beside the stage

The player now sees the tally on the island and the progress summary above the actions beside it. At 320 px high or taller, normal rounds also show progress toward the next rank. A separate [reward test](reward-short.md) covers new collections.

On 8554, `--strict` and `--strict --languages` together ran 48 guest journeys and 72 Results screens. The second option adds Bosnian and Croatian large text at 550×234, 640×280 and 704×320. All 24 connected replays and all 48 map returns passed. The tests found 68 Atlas buttons. All available actions had centres that hit the intended controls and targets of at least 44×44 CSS pixels. No recovery scroll was needed. The checks stop at the Share button without opening a share sheet.
