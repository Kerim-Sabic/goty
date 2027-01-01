# Fitted realm decks

Play and Results share one 512×512 transparent WebP per realm. The deck number is the world index. The map keeps its existing valley atlases. The top, brass lip and front diamond share the same geometry across all six decks. Trees, towers and coral sit out toward the rear corners to leave the center open.

## Reproduction

Run from the project root with Blender 5.2 and Python with Pillow. Choose an unused staging directory under `.cache/`. The renderer requires an explicit output directory, rejects paths outside the cache and refuses to reuse even an empty directory. It generates only the six decks. Promotion is separate.

```sh
python tests/realm-decks.py
blender -b --factory-startup -t 3 --python-exit-code 1 -P art/realm/decks.py -- --out .cache/deck-review
python tests/realm-decks.py --compare .cache/deck-review
```

The first check pins SHA-256 in world order and checks format, transparent margins, unique masks and opaque coverage behind the props. The comparison also requires pixel-identical alpha and limits the visible mean difference in each RGB channel to less than 1 and the full-image peak to 16 on the 0–255 scale. Fresh Cycles renders can produce slightly different WebP bytes. The three-thread verification render matched all six masks with a maximum channel mean of 0.247 and a peak of 8. The six promoted files matched the approved hashes exactly.

| World | File | Bytes | Bottom clearance in pixels |
| --- | --- | ---: | ---: |
| 0 | deck-0.webp | 41,000 | 12 |
| 1 | deck-1.webp | 43,788 | 19 |
| 2 | deck-2.webp | 48,366 | 21 |
| 3 | deck-3.webp | 42,240 | 11 |
| 4 | deck-4.webp | 34,548 | 17 |
| 5 | deck-5.webp | 37,508 | 17 |

## Placement

Coordinates below are fractions of the full square, measured from its upper left. The top is at Blender z 0.155. Its center front projects to about y 0.672. Keep the square visible beyond the shorter layout parent. The cliff and waterfalls reach as far as y 0.979.

The 8691 vault has a 1170×1260 image fitted inside a 0.604 square centered at (0.5, 0.355). Its bottom is y 0.657. The octagonal top reaches about y 0.6554 at the outer corners before beveling. The corners therefore extend about 0.83 source pixels onto the lip. Avoid additional downward movement at full size. The ball contacts at about (0.29, 0.627) and the nearest paw at (0.647, 0.599). Their images carry some shadow already. The still knight's two boots sit near y 0.62. A centered soft contact works for the knight. The score covers part of the lower cliff.

## Browser study

The study used one Chromium guest at a time on loopback 8691 with GET requests only. It substituted approved decks and study shadows in the rendered page, retaining the original props and Petalreach sky. Each profile shows all six decks under Lockpick, To Scale and a still Top That Results knight after a first miss. These 72 stills cover layout and registration. They do not verify integrated loading, other skies or animated landings.

| Viewport | Lockpick square | To Scale square | Results square |
| --- | ---: | ---: | ---: |
| 320×568 | 188 | 166 | 175 |
| 390×844 | 266 | 266 | 324 |
| 568×234 | 75 | 75 | 110 |
| 1280×800 | 334 | 311 | 380 |

Sizes are CSS pixels. At 320×568, Emberfall's lowest alpha reached about y 239 with the Lockpick title box starting at y 234. The visible letters cleared the rock in the English still. Preserve this space when moving the prop. The contact sheets normalize the crops for review. See `.cache/quality/mesa/stage-study/matrix-{320,390,568,1280}.png`, `check-320-lockpick-full.png` and `matrix.mjs` in the same directory.

## Served-game regression

Run against an existing loopback export. Omit `--before` and point `GAME_URL` at the fitted build for strict checks.

```powershell
$env:GAME_URL='http://127.0.0.1:8692/'
node tests/realm-deck-play.mjs --before
$env:GAME_URL='http://127.0.0.1:8693/'
node tests/realm-deck-play.mjs
```

The probe uses isolated English mobile guests in Chromium then WebKit, device scale 1. It allows only same-origin GETs, including local blobs, and blocks WebSockets and service workers. Each guest finishes the opening Scale puzzle and uses realm arrows from the map. The Play route selects Lockpick, then the other seven games, and plays Top That until Results. A separate guest launches Top That directly from map plot 4. JSON reports, animation-frame traces and screenshots go under `.cache/quality/mesa/realm-deck-play/` by port.

The 8692 reference covered Emberfall at 320×568 via Play and Petalreach at 390×844 via plot 4 in both browsers. The settled Emberfall square changed from 188 to 166 CSS px when the rule wrapped. The full size range including entrance motion was 39.2 px in Chromium and 39.3 px in WebKit. Vertical motion relative to the preview center spanned 9.3 and 9.4 px respectively. Chromium had seven of 182 animation-frame samples without a decoded visible atlas layer. WebKit had zero of 189. These are DOM and image readiness samples. A compositor may retain the preceding frame.

Strict mode checks downloaded WebP bodies against the local active deck, records the request phase, samples geometry on every animation frame during switches and allows at most 1 CSS px of movement or resizing. It measures the rendered layer inside `terrace`, including the sibling background painted by React Native Web. The settled `preview-pieces` group must align with the square's origin and width and span 91.4% of its height. Individual props can still animate inside that group. It also holds a real request until the waiting state is captured and aborts deck requests for a separate fallback guest. The fallback check includes the 4×2 sheet's position relative to its clipping cell. Playwright routing disables HTTP caching, so repeated GETs of one deck in this run do not measure ordinary transfer costs. Emberfall clearance compares the last deck alpha row with the first bright title pixels in the 320 px screenshot.

### Integrated 8693

All 18 runs reached Results. Each engine exercised the six ordinary profiles below, a direct Petalreach launch at 390, delayed Petalreach at 320 and failed Emberfall at 320. Both engines reported the same square sizes in CSS pixels.

| Realm | Viewport | Play | Results |
| --- | --- | ---: | ---: |
| Cloudbreak | 568×234 | 75 | 110 |
| Petalreach | 390×844 | 266 | 324 |
| Meridian | 1280×800 | 310 | 380 |
| Emberfall | 320×568 | 167 | 175 |
| Frostveil | 390×844 | 266 | 324 |
| Sunken Crown | 320×568 | 167 | 175 |

- No deck requests occurred during the opening or fresh map phase. Only the active world's deck was requested thereafter. All 29 Chromium and 8 WebKit deck response bodies matched the corresponding promoted WebP by SHA-256.
- Across the seven switches per Play run, 1,609 Chromium and 1,518 WebKit samples showed the expected layer with no loss, resize or displacement at 0.1 px reporting precision. This includes the fallback runs. Prop group bounds aligned at each captured selection. The dials and other individual parts can be mid-animation.
- On 320 Emberfall Lockpick the deck bottom rounded up to y 219 exclusive. Bright title pixels started at y 221 in Chromium and y 222 in WebKit. Keep the resulting 2–3 px margin. The smaller square gives up some scale compared with the 188 px 8692 Lockpick pose.
- Chromium held the Petalreach request for 658 ms and WebKit for 731 ms. The first visible atlas sample came 233 and 361 ms respectively after the first sampled terrace. These intervals include loading and frame scheduling beyond the 220 ms timer. The fitted deck replaced the atlas in the same rectangle. With Emberfall deck requests aborted, the correct second row of valley-1 supported all eight games and Results.
- At device scale 1, small prop edges looked rougher in WebKit, particularly the 75 px Cloudbreak stopwatch. Native displays and higher pixel ratios were outside this run.

Representative captures under `.cache/quality/mesa/realm-deck-play/8693/` include `chromium-3-320-normal-lockpick.png`, `webkit-0-568-normal-perfect.png`, `chromium-1-320-delay-waiting.png`, `chromium-1-320-delay-lockpick.png` and `webkit-3-320-fail-results.png`.

## Play while both terrain requests are pending

Run the isolated matrix from the project root in PowerShell. Use port 8706 to reproduce the failure and 8707 to check the fix. The switch runs only the waiting cases.

```powershell
$env:GAME_URL='http://127.0.0.1:8707/'
node tests/realm-deck-play.mjs --waiting
```

Each fresh guest completes the opening placement and taps Play as soon as the tab is available. The map also requests valley-0, so waiting for the fully loaded map would block the test. Only same-origin loopback GETs are allowed. The probe blocks _play, sockets and service workers.

Hold deck-1 and valley-0 through the 220 ms fallback threshold. With the hidden sheet mounted, sample Lockpick's symbol, plate, rule, title and controls. Check the oval against the terrace, measure its transformed disks and count brass pixels on both exposed sides. The below-terrace count uses the old rim color specifically. Tap the last game in the scrolling picker, reselect Lockpick and choose Endless. In recovery runs release the atlas first, then the deck. In failure runs abort both and check that the stand supports the loaded pieces. Launch Lockpick in both cases.

Serial Chromium and WebKit, device scale 1. Each row covers recovery and total failure. Positions are rounded CSS pixels. Pixel counts are from pending screenshots.

| Profile | Terrace side | Plate top 8706 → 8707 | Old rim pixels below 8706 → 8707 | 8707 brass left / right |
| --- | ---: | ---: | ---: | ---: |
| Chromium 390×844 EN | 266 | 512 → 246 | 406 → 0 | 237 / 237 |
| WebKit 390×844 EN | 266 | 512 → 246 | 449 → 0 | 238 / 234 |
| Chromium 320×568 SR large | 150 | 280 → 130 | 255 → 0 | 61 / 78 |
| WebKit 320×568 SR large | 150 | 280 → 130 | 280 → 0 | 61 / 78 |

On 8706 the hidden atlas consumed one full terrace height in layout. All eight pending captures failed geometry and paint checks, although taps still worked. On 8707 all eight passed. The initial Play deck request was held 766–1,302 ms and the Play atlas request 522–689 ms. The terrace stayed within one pixel of its pending bounds in the sampled states. All sixteen runs reached the Lockpick board. These are discrete browser samples.

See `.cache/quality/mesa/realm-deck-play/{8706,8707}/` for JSON and PNG evidence. Compare `chromium-390-waiting-recover-pending.png` and `webkit-320-waiting-failure-settled.png` across ports.
