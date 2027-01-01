# Lasso counters

On 8621 the red medal marked both the best score still available and the result. A fast win showed the same medal and number twice. The first study put four dashes under the game name. Beside four coils they looked like another set of lives. The second used a mint fraction for earned groups and a separate number labelled Max. The implementation keeps that fraction beside the title in landscape and below it in portrait.

The maximum uses the existing projected finish time and includes the speed bonus. A mistake spends one rope and reduces the maximum by five. At the end, the right column switches to earned groups and the action area shows the score once. Exposing the answers on a loss earns no more groups. Workshop uses only groups and ropes. In a timed round with Calm enabled, the existing written speed rule stays and projected points remain hidden. Untimed Endless still shows its maximum.

## Reproduce

Set `GAME_URL` to a numeric HTTP loopback origin with trailing slash. Run `node --no-warnings tests/lasso-counter.mjs --before` on 8621 or replace the flag with `--strict` on the candidate. Append `--webkit` for WebKit. Optional `CASE=sr-timed` selects both Serbian timed sizes.

Fresh mobile contexts use large text and real center taps. Only local GETs pass. Ordinary and untimed deals use seeds 194 (Serbian) and 109 (other languages). The test deliberately misses once, then solves the four groups, expecting 95 within the full bonus window. The loss case spends four ropes with no solves. Workshop opens from Play and reads its own seed. Strict checks include the translated captions, count, target size, header bounds, one score at completion, Workshop review and replay against the locally saved time for ordinary rounds. Calm variants and Serbian Workshop request reduced motion.

## Observations

On 8625 the nine Chromium profiles and four WebKit Serbian profiles passed (64 inspected states). Scored wins replayed at 95, the Croatian loss showed 0/4 and replayed at zero, and each Workshop reached 4/4 and opened Review. Chromium Pull remained 200×64 at 320×568, 270×64 at 390×844 and 130×54 at 568×234. The intermediate 8624 build overflowed its large score line box by 2–3 px. Reducing the numeral size cleared the check. These are browser measurements. Native font rendering, assistive technology speech, ranked play and the later speed decay were not exercised.

Compare the browser studies `sr-timed-320-A.png` and `sr-timed-320-B.png` under `.cache/quality/mesa/lasso-counter/`. Matched captures are under `{8621,8625}/chromium/sr-timed-320-{first,final}.png`. Also see `8625/webkit/sr-workshop-568-start.png` and `8625/chromium/hr-loss-568-final.png`. Workshop words vary by deal.
