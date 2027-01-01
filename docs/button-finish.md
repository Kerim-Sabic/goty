# Button finish

Run from the game root with an existing local export. The baseline accepts the previous primary face structure. The candidate also checks the moving crown, gradient bounds, height of the exposed edge and return.

```powershell
$env:GAME_URL='http://127.0.0.1:8689/'
node --no-warnings tests/button-finish.mjs --before
$env:GAME_URL='http://127.0.0.1:8690/'
node --no-warnings tests/button-finish.mjs
```

Chromium runs first, then WebKit. Each starts isolated mobile guests at 390×844 English, 320×568 and 568×234 Serbian large, then 390×844 English Calm. The Calm guest reloads with the local preference set and the probe checks its switch in Settings. Only same-origin loopback GETs are allowed. Service workers and WebSockets are blocked.

Each pass samples the plus key and first Lock size, map action, gold balance, selected language, return to map, disabled outfit, Season mastery action and Endless launch. Hold with mouse down for at least 190 ms, move away, release and sample again after 14 animation frames. Touchscreen taps separately navigate the app, open the gold guide and launch Lockpick. This checks settled states and drag-off release. It does not measure short-tap latency, audio or native hardware.

## Evidence

Each run writes full viewport PNGs and per-profile JSON to `.cache/quality/mesa/button-finish/<port>[-before]/`. Compare `chromium-390-drop-held.png`, `webkit-568-launch-held.png`, `webkit-390-calm-language-held.png` and `webkit-320-choose-hero-rest.png` with the matching rest and released frames.

The probe checks target centers, 44 px minimum bounds, clipping ancestors, visible text ranges and label intersections. Primary gradients must cover their moving faces. Text contrast uses the closest rendered ink pixel to the styled foreground and the median of seven backing pixels at 88% of button width, level with the label center. The plus key uses central ink and a nearby blue sample. These are representative sRGB measurements at device scale 1. They cannot establish minimum contrast everywhere on a gradient.

| Sample | 8689 minimum | 8690 minimum |
| --- | ---: | ---: |
| Amber primary | 6.67 | 6.61 |
| Selected language | 4.77 | 4.78 |
| Gold balance | 5.65 | 5.37 |
| Disabled outfit | 5.93 | 6.35 |
| Plus glyph | 7.85 | 6.68 |

Both builds reached Lockpick in eight of eight profiles. The final 8690 run checked 72 holds and 216 states. All target widths and heights matched 8689. The smallest was 44×44. Simultaneous adjustment-to-Lock gaps measured 6 px at 320, 16 px at 390 and 1 px at 568 in both engines.

Ordinary primary label travel changed from 2 px on 8689 to 2 px at 44–46 high, 3 px at 52 and 4 px at 64 on 8690. Blue language, plus and gold balance moved 1 px. Calm and disabled controls stayed still. Measured label and crown positions returned on release. No clipping or label intersection checks failed. Baseline plus contrast was computed separately from its saved frames with the same pixel offsets.

The closest text sample was the selected language held in Calm. Preserve its current contrast when adjusting pressed opacity. The plus glyph lost contrast but stayed above the 3:1 probe threshold.

At 568×234 in Chromium the adjustment keys ended at y184 and Lock size began at y185. A separate scroll-into-view call moved both to 182 and 183 with document height 234, window scroll and visual viewport offset both zero. Comparing coordinates across those two scroll positions suggested a false overlap. The probe reads both bounds together and leaves the opening controls at their initial position.

## What a short press feels like

[Quick tap comparison](../design-log/compass/touch-snap.mp4) · [Hold, move away and lock](../design-log/compass/touch-tour.mp4)

The upper image is the 8687 guest and the lower image is 8690. White squares show actual touch positions. Each clip uses the lower build's recorded sound. The quick tap appears at 0.800 s. The longer clip shows the press at 3.38 s, the move away at 3.81 s and the accepted Lock at 5.83 s. Both use mobile Chromium at 390 × 844.

The earlier 16 and 119 ms presses showed no visible travel. On 8690, a 23 ms tap had a depressed frame. A separate 99 ms press lowered the face 2.2 px by 16 ms and 4 px by 82 ms. The two accepted contacts sounded 5–13 ms after lift. Four cancellations and a repeated active Play tab produced zero effect samples.

Settings also responds immediately. On 8691 the Music switch returned 33.5 ms after drag cancellation, before the finger lifted. Explicit cancellation and mouse departure took 17.4 and 16.1 ms. None wrote a setting or played a sound. A short tap and a hold changed the setting once each. The [action check](../tests/action-feedback.mjs) observed 39 actions without deviation. System touch and speaker latency remain unmeasured.
