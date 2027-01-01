# Discovery practice board

Open Play, To Scale, Endless, Discovery. Three comparisons share a local deal. Each starts with the right subject matching the left reference. Drag the stage up or right to grow, scrub the logarithmic rail, or nudge with the two buttons. The focused slider accepts arrows, Shift plus arrows for fine adjustments, Page Up and Page Down for double and half, Home and End for limits, and R for the midpoint. Escape cancels a drag.

The board fits both silhouettes to one scale. Width represents length and diameter, height represents height. The art uses the same 768 square plane and 46 pixel foot as the Metre Challenge. Display units change below one metre. Guesses keep full precision. Locked estimates stay in component memory. The first two locks reveal no marks or answers.

The third lock opens review. The top number is the three-mark average. Each pair displays its real relative size, the original estimate and the signed percentage error relative to truth. The ratio reads left to right, rounded to two decimals. Next pair cycles the three. New three increments the local seed and clears all guesses. No ticket, wallet, history, sound loop or reward code is called by the board.

## Browser reproduction

Set GAME_URL to a loopback export ending in a slash. Run `node --no-warnings tests/discovery-play.mjs` with ENGINE set to chromium, then webkit. LOCALE optionally narrows a run. The test creates fresh browser profiles, changes only their local preferences, blocks service requests and dismisses the resulting network notice. It uses the real guest opening, Play entry and randomly selected seed. It reconstructs each deal from that seed and the project dimensions.

Port 8588 passed in both engines. Each run checked loaded art, populated captions, reference readout, geometry within 0.3 CSS pixels using both image planes in one frame, stage drag, rail and buttons, keyboard boundaries, hidden answers, committed score, signed errors, replay, exit and unchanged guest save.

| Profile | Chromium seed / score | WebKit seed / score |
| --- | --- | --- |
| sr 320 by 568, large, Calm, reduced | 1527930814 / 60 | 597553523 / 3 |
| hr 568 by 234, large | 1882263783 / 30 | 1154863952 / 30 |
| bs 390 by 844, large | 1093445933 / 13 | 618894057 / 21 |
| en 1280 by 800 | 1132043731 / 23 | 480472548 / 0 |

Captures are under `.cache/quality/cipher/discovery/8588/<engine>/`. The Croatian Chromium pair2 and review2 show a whale beside the shuttle stack. The Serbian Chromium review1 shows the puck diameter. Playwright WebKit is a browser engine check. Physical devices, Safari on Apple hardware and assistive technology remain unchecked.
