# Lasso release

When the hand lifts, the drawn line fades over 170 ms. On 8615 each new loop started at 130% inside a clipped frame, briefly leaving the four yellow faces with little rope of their own. On 8617 each starts at 106%, draws snug by 109 ms and settles at 210 ms. Three mint turns slide along the top strand with that same animated value. Individual bindings mark scattered words as clearly as neighbors. A study connecting adjacent words looked like a clue about which words belong together.

The binding is decorative, inside the existing noninteractive layer. The game still decides which tiles are caught. No additional timer, audio event, input handler or frame-driven React state. Calm and reduced motion show the binding at rest.

## Reproduce on local web builds

```powershell
$env:GAME_URL='http://127.0.0.1:8615/'
node --no-warnings tests/lasso-motion.mjs --before
node --no-warnings tests/lasso-motion.mjs --before --webkit
$env:GAME_URL='http://127.0.0.1:8617/'
node --no-warnings tests/lasso-motion.mjs --strict
node --no-warnings tests/lasso-motion.mjs --strict --webkit
```

Serbian large 320×568 seed 194 and English 390×844 seed 109 enclose tiles 0, 1, 4, 5. Drop, substitute 15 for 5, pull a near miss, recall it, remove 15 by keyboard and complete the original group. Workshop runs through Play with its own deal, checks the same enclosure, drops it and submits one actual group. Serbian Workshop requests reduced motion. Chromium uses CDP touch for drawing, WebKit uses mouse for drawing. Both use touch taps. Only local GETs are allowed.

All eight cases on each build passed. In 8617 the first wrap traveled 17.2–21.9 CSS px across the six animated samples and stayed fixed in both reduced samples. The first sampled frame showing four selected tiles came 14–17 ms after release in normal-motion Chromium and 19–58 ms in WebKit (8615 ranges 6–14 and 16–91 ms). Screenshots affect scheduling, especially on WebKit. These are DOM observations, not physical latency measurements. The original Recall browser journey also replayed to 95 in all four languages on 8617 with its output redirected to scratch.

## Evidence

Under `.cache/quality/mesa/lasso-motion/`, compare `sr-whip.png` and `sr-link.png` (browser studies), then `{8615,8617}/chromium/sr-{held,release,cinch,caught,recall,bundle}.png` (actual builds). Screenshots are ordered, not frame-locked. JSON rows record milliseconds from pointer up, selected count, strand count and first binding x. See `8617/webkit/sr-workshop-caught.png` for static selection and `recall/8617/hr-swap.png` for 550×234. No physical device testing.
