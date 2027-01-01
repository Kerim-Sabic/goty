# Nobody Said That · reading the reveal

The upper-right value is the round score, announced as the average. The mint badge is the current answer’s award. A thin bar relates two numbers out of 100. Mint holds the award while gold follows the estimated hands on the existing reveal clock. The unfilled space closes as hands rise. Both numbers remain in text. A pass or timeout has no bar.

Compact screens give the crowd the space previously occupied by the miniature sign. The full stadium keeps its marquee. Both venues reuse their existing seat overlays. The rules hint stays with the input until feedback needs that space. A hidden fallback answer no longer displaces it on narrow Serbian screens.

## Compare

Run one browser at a time at the repository root.

```powershell
$env:GAME_URL='http://127.0.0.1:8594/'
node --no-warnings tests/crowd-stage.mjs --before
$env:GAME_URL='http://127.0.0.1:8596/'
node --no-warnings tests/crowd-stage.mjs --strict
node --no-warnings tests/crowd-stage.mjs --strict --webkit
```

The test uses nine private Endless cases at seed 11, medium difficulty. It types canonical answers from the actual panel, checks the reveal against the core and opens the estimate explanation before finishing. The saved score and seed must agree. Strict mode checks the localized score label, visible hint and bar widths. The initial prompt must contain no reveal, examples or raised hands.

Screens and summaries go to `.cache/quality/mesa/crowd-stage/<port>/`. Compare `chromium-sr-320-hands-ask.png`, `chromium-sr-320-hands-reveal.png` and `chromium-en-390-hands-reveal.png`. The rise capture follows a separate DOM sample, so the visible count may have advanced.

8596 passed nine cases per engine across English, Serbian, Croatian and Bosnian. The 73-hand answer earned 27 points. The extremes earned 100 and 0. Reduced motion showed final proportions at the first sample. These are browser checks of individual private prompts. They do not measure physical device rendering, ranked sessions or multi-prompt averaging.
