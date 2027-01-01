# Enamel navigation

Run from the project root against loopback exports. The baseline skips only the enamel face geometry and color check.

```powershell
$env:GAME_URL='http://127.0.0.1:8707/'
node tests/dock-finish.mjs --before
$env:GAME_URL='http://127.0.0.1:8709/'
node tests/dock-finish.mjs
```

Each build ran four isolated guests in Chromium and then WebKit at device scale 1. The probe blocks service workers, WebSockets, non-GET requests, other origins and `_play`. English uses normal delivery at 390×844. Serbian large uses 320×568 with the compass sheet held, aborted, or available with Calm enabled in local settings. Each run rotates to 568×234 on entry to Play, visits Crew, Hero and Map, then rotates back and opens Play. The viewport check prevents a tap at stale landscape coordinates.

The fast portrait sequence taps Play, Hero, Crew and Map after each selection registers, without waiting for the slide to finish. Animation-frame samples track selection, icon elements and beacon position. Separate six-shot landscape strips sample actual pixels on the Hero to Map slide and after releasing the held atlas. The strips check for a mint lip, green highlight travel without reversal and bright icon pixels in each seat. Calm should settle immediately. The release strip may begin after decode. Compare the held and loaded full screenshots as well.

## Observations

Both builds passed eight runs each. On 8709, 66 full screenshots covered 264 tab rectangles and 2,376 successful hit tests, nine per rectangle. The selected face tracked its seat. No sampled label overflowed. The 259 rapid samples retained one selection and four populated icon containers. All 60 strip samples retained bright icon pixels in every seat, at least 80 by the test threshold. The delayed sheet was held for 1,876 ms in Chromium and 2,352 ms in WebKit. The aborted runs retained the fallback artwork.

| View | Tab width × height in CSS px | Selected face |
| --- | --- | --- |
| 390×844 EN | 97.5 × 77 | 4 px inset |
| 320×568 SR large | 80 × 68 | 4 px inset |
| 568×234 landscape | 142 × 48 | 5 px sides, 2 px top, flush bottom |

Keep the compact face flush. The active Serbian Hero label had only one clear row beneath bright ink in Chromium and two in WebKit. The icon, label and mint edge remained distinguishable. A bottom rim would compete with the descender.

WebKit had long gaps between animation-frame callbacks while Hero was selected. Across the three runs with motion enabled the largest gap per run ranged from 356–420 ms on 8707 and 334–421 ms on 8709. Profile Hero entry separately. These are browser sampling gaps on this machine, with no attribution to the dock and no guarantee of continuous physical display refresh. This check covers browser resize and touch emulation. Native orientation and screen readers were outside the run.

Evidence lives under `.cache/quality/mesa/dock-finish/{8707,8709}/`. Compare `chromium-delay-wide-Hero.png`, `webkit-delay-wide.png`, `webkit-delay-loaded.png`, `webkit-delay-strip.png` and the matching per-run JSON traces. The strips run top to bottom with uneven sample intervals.
