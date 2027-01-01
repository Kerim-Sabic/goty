# First Play with missing artwork

Run `node tests/first-play.mjs 8692 noFace` for the original preview or substitute the integrated candidate port. The isolated case writes screenshots and a JSON report under `.cache/quality/cipher/first-play/<port>-<timestamp>/noFace/`. It uses a cold Chromium guest at 390×844, blocks sockets and permits loopback GETs only. The page and ordinary assets still load. This tests loss of specific artwork, not an offline cold boot.

## What failed on 8692

The old case timed out after 16 seconds looking for a pending `games/locked` image inside `pick-lockpick`. The icon there is the inline vault. The preview's two dial images still used the blocked resource. Counting requests alone could mistake those failures for evidence about the picker.

The repaired 8692 run passed. Both dial images used their drawn lock fallback. The selected 40×40 picker showed 1,140 of 1,140 sampled opaque vault pixels within tolerance. All seven other pickers showed their full art. On Hero, the Atlas control hid its failed map image and displayed the drawn map. Returning to Map retained one completed round and the grove selection. Plot 6 remained selectable. In a separate negative control, making just the picker image transparent in the test page produced zero matches and failed the assertion.

## What the case requires

- Keep the original opening, adjustment, drawn primary face, drop, reveal, map, round count and selection checks. Mobile performance limits and other profiles are unchanged.
- Select Lockpick by touch. The image must use the same inline SVG as the map vault. Rasterize that SVG at the screenshot dimensions and compare opaque pixels against the visible crop. Require over 30% opaque coverage and over 85% agreement within 30 levels per RGB channel to allow for antialiasing. This checks actual paint without pinning the asset to a particular palette or file hash.
- Only 8692 uses the old dial check. On candidate ports the test holds both requests until the sheet appears under each of the seven picker controls and the full vault is in the preview. The dial files can load normally. The test then requires actual 503 responses for both `games/miniatures` and `games/display-vault`. The preview must show the inline vault. Each of the other seven picker controls must contain its decoded full-size asset with a visible image or React Native Web background. A request or an offscreen preload alone cannot pass. Tapping One Line must change the selected control and title.
- Force a real `icons/map` failure. Inspect the Atlas control for a failed decoder, hidden broken image and visible SVG background. Preserve the scan for failed control, icon and lock images lacking pending fallback markers.


## Candidate 8693

Run `node tests/first-play.mjs 8693 noFace`. The serial Chromium run passed on a fresh guest. Evidence is under `.cache/quality/cipher/first-play/8693-1798800804601/noFace/`.

- While the requests were held, tapping One Line selected it and changed the title. Tapping Lockpick selected it and showed the vault. The strip vault matched 1,140 of 1,140 opaque reference pixels. After both 503s, the larger preview matched 6,998 of 8,055. The unfinished preview pieces stayed at zero opacity. All seven sheet-backed pickers displayed their respective full assets and One Line remained selectable.
- The Atlas image failed with its drawn fallback visible. The original primary face, changed size, lock, reveal, one round, return selection and Plot 6 tap passed. This run measured 11 ms from lock click to reveal and 181 ms from map to plot controls. No other performance profile was run.

**Remaining issue during a stall.** Seven picker icons were blank while the sheet was pending. In a separate diagnostic run with an extra three-second hold, `sheet-pending.png` still showed a blank selected One Line tile 3,124 ms after the sheet request began. The title and hit area worked. See `.cache/quality/cipher/first-play/8693-1798800822133/noFace/`. An error handler alone cannot cover an indefinitely pending request. Consider a delayed visual substitute while the sheet is pending. The test records that state without requiring blank icons.

## 8694 stalled sheet and recovery

Run `node tests/first-play.mjs 8694 noFace`. The test holds the two image requests until it explicitly sends 503 responses. It samples the visible strip with One Line and then Lockpick selected before releasing the requests. It samples again after recovery and checks One Line can still be selected. The hold has no automatic release timer.

Each pending picker must contain a decoded inline 108×108 WebP. The test crops the expected 36×36 frame by game and compares it with the corresponding area of a viewport screenshot at 24×24 resolution. Each crop needs at least 30 samples with alpha at least 220 and over 65% agreement within 60 levels per RGB channel. After failure the inline sheet must be gone, the correct full game asset decoded and visible, and the screenshot must match that full asset. The separate inline vault, primary control and map checks remain.

- On 8693 the stronger check failed at the missing Nobody backup. On 8694 all seven frames passed twice with 96.1–100% agreement before release and 82.9–100% after recovery. The 8692 legacy dial path also passed. See `.cache/quality/cipher/first-play/8694-1798801084564/noFace/`.
- In a separate prolonged hold, the sheet request started at 4,664 ms and ended at 8,254 ms. The backup was visible at 7,869 ms and the full icons appeared after the failures. See `.cache/quality/cipher/first-play/8694-1798801031116/noFace/`. This demonstrates a sustained stall at the sampled times, not a claim about every intermediate frame.

### Read-only strip alignment

In English Chromium, Find the gap, Next flight, Night stadium and Workshop each had matching text-box and arrow centers. Both sat 11.5 px above the center of the 44 px button at 390×844 and 12 px high at 320×568 and 568×234. No measured title overflowed. These are bounding boxes, not font baselines. The unshaped Tap stretches its inner wrapper, leaving the title row at the top. Center the inner row vertically within the existing height, for example by giving that row a 44 px minimum height. Screenshots are in the prolonged hold folder and `.cache/quality/cipher/first-play/8694-1798801062058/noFace/`. No layout code changed.

## Practice row centers on 8694 and 8696

Run the dedicated offline check from the project root in PowerShell.

```powershell
$env:GAME_URL='http://127.0.0.1:8694/'
node tests/play-controls.mjs --centers --before
$env:GAME_URL='http://127.0.0.1:8696/'
node tests/play-controls.mjs --centers
```

The new mode permits only same-origin loopback GETs. Each build ran serial Chromium and WebKit at 390×844, 320×568 and 568×234 in English, Serbian, Bosnian and Croatian. Non-English guests requested large text. Each profile exercised Top That, Touchdown, Lasso, Nobody and Perfect. The test retains the existing control-size, hit and clipping checks. It compares unrounded vertical centers of the title box, transformed arrow box and button with a 0.5 CSS px tolerance for each pair. For Perfect the measured title excludes the pencil and ×3. Each raw center tap must reach the corresponding practice exit and return, or change Night stadium to Day stadium. The ordinary Play profiles and their thresholds are unchanged.

| Build | Title and arrow relative to button | Center taps |
| --- | --- | --- |
| 8694 | All five rows high in all 24 profiles. Perfect about 7 px high, others 9.5–12 px high | 120/120 |
| 8696 | Both offsets measured 0 in all 120 rows | 120/120 |

Title and arrow already aligned with one another on 8694, within 0.001 px. Comparing only those two elements would miss the problem. On 8696, a separate visual check of the 30 Serbian screenshots found the combined bright artwork bounds centered 0.5–2 px below the row midpoint. This estimate used the first and last scanlines with green channel above 145, excluding 18 px at each side. It includes glyph shapes, the arrow and any pencil. It is not a typography baseline measurement or a reason to shift all five controls again.

Reports and Serbian screenshots are under `.cache/quality/cipher/play-centers/<port>/`. These measurements cover browser rendering and touch emulation only.
