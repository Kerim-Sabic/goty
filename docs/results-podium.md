# Results podium regression

Use a local web export already running on loopback. From the project root in PowerShell run

```powershell
$env:GAME_URL='http://127.0.0.1:8677/'
node --no-warnings tests/results-podium.mjs --before
$env:GAME_URL='http://127.0.0.1:8682/'
node --no-warnings tests/results-podium.mjs
```

The probe uses isolated mobile guests in Chromium then WebKit. Only same-origin GET requests are allowed. Service workers and WebSockets are blocked. Share is measured and never activated.

- Play Top That challenge seed 870 by touch. A first wrong choice gives 0. Ten correct choices give 100. These are fresh first rounds.
- For unlocks only, seed the guest’s pre-round progression with the core reward function. Ten earlier rounds across three games give Cloudbreak on the fourth game. Eleven earlier rounds give Cloudbreak and Emberfall together on round twelve. The browser plays eight correct answers then a miss for 80. The test does not inject a result or grant a collection.
- Cover English at 390×844 and large Serbian at 320×568 and 568×234. Check localized verdict, best, saved score and rounds, reward identities, clipping, 44 px minimum actions and center hits. Open the first award by touch and the second via focus and Enter. Verify the selected family and the unchanged save on return. Launch another Top That game by keyboard after perfect and touch otherwise.
- Both modes retain the settled result and navigation checks. Strict mode additionally requires the final score from the first sampled Results frame, a consistent best, no generic medal, a cheer and return on active wins, matching companion artwork, visible descent and separate resting positions. Calm and reduced motion must keep the character pose and companion placement still.

## Reading the evidence

Each run writes per-case JSON and verdict, entry, landing and settled PNGs in `.cache/quality/mesa/results-podium/<port>/` or `<port>-before/`. The observer starts before the last Next tap. Delay runs from pointer release to the first animation frame with Results mounted. Trace times then start at zero and only changes are stored for two seconds. The entry screenshot can lag the first sample.

React Native Web paints these pets on backgrounds beside transparent image elements. The probe uses the image for URL and decode and the painted sibling for transformed bounds and ancestor visibility. Landing is the first sampled top edge reaching the final rounded CSS pixel row. It approximates contact and includes scheduling and layout delay. Read the pictures alongside the measurements. DOM sampling cannot prove every composited frame, audio timing or native behavior.

## Observations on 8677 and 8680

The original six profiles per engine passed baseline checks on 8677. Both perfect rounds opened on 0 with Best 100. The score reached 100 at 514 ms in Chromium and 552 ms in WebKit. Both portrait zeroes displayed the medal. The integrated run added the regular tall unlock and the single unlock to each engine.

On 8680 all 16 strict cases passed, including 86 measured action rectangles with minimum dimension 44 CSS px. Scores 0, 80 and 100 matched the saved result from the first sampled frame onward. No generic medal was detected. All 22 reward visits opened the correct family and returned with the same save. All 16 replays reached a fresh board without incrementing rounds. No title clipping, obstructed action centers or mismatched credits were found.

| Two awards | Chromium arrival times (ms) | WebKit arrival times (ms) |
|---|---:|---:|
| 320×568 SR large | 843 / 976 | 853 / 992 |
| 390×844 EN | 847 / 981 | 901 / 1027 |
| 568×234 SR large | 850 / 983 | 872 / 995 |

All active cheers sampled the twelve poses and idle. The two 27 px companions on the shortest screen remained separate and clear of the score in the reviewed pictures. Calm and reduced kept fixed positions. Cold image loading is still visible on some entries. WebKit reported the quiet pair loaded at 123 ms in Calm and 208 ms under reduced motion. On 8680 the shadows could appear before the pets.

Inspect `chromium-390-win-entry.png`, `webkit-320-award-landing.png`, `chromium-568-award-landing.png` and `webkit-390-award-reduced.json` under the 8680 evidence directory.

## Shipping treatment

[Perfect on entry](../design-log/compass/score-perfect.png) · [Two awards](../design-log/compass/score-awards.png) · [Short landscape](../design-log/compass/score-short.png)

The score stays fixed while a reflection passes across the enamel. Up to two companions join the hero, using the same mascot as each new collection. All reward cards remain available. A companion's shadow appears only after its picture loads.

The 8682 rerun passed 16 cases. On Calm and reduced-motion entries the probe delayed pet requests by 335 ms and rejected any frame containing a shadow without the associated image. Neither the result nor the replay controls wait for that artwork. The earlier 8680 export also passed 32 game finishes, eight wardrobe layouts and the four craft mix checks. A separate fast-exit recording flagged a drawing tail in Perfect.
