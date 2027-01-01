# Island resources

The three counters and Settings share one inset strip. A folded pennant and a coin carry the same diamond. The telescope has a brass collar and a teal lens. Each guide reuses the illustration from its counter. Web uses inline SVG image URLs. Native uses the existing Skia CPU surface to rasterize each symbol once per session and falls back to its bundled mark if encoding fails.

Run with a loopback playtest export, for example in PowerShell.

```powershell
$env:GAME_URL='http://127.0.0.1:8638/'
node --no-warnings tests/resource-strip.mjs
node --no-warnings --test tests/resource-guide.test.mjs
```

The Chromium and WebKit probe finishes the introduction in isolated guests. It exercises the personal map in all four languages and the local 169-plot crew map in English and Serbian. After the normal crew pass it sets 999999 scouts and 1234567 gold in that disposable browser save, reloads and verifies the figures. The probe allows only same-origin loopback GETs. An offline notice can appear over the realm title.

On 8638, 22 map views and 66 guide opens passed. The probe checks 44 px minimum control boxes, center hits, labels, counter fit, matching decoded illustrations, translated descriptions, Escape and touch dismissal, focus return and Settings. Viewports are 390 × 844 English, 320 × 568 large Serbian, Bosnian and Croatian, and 568 × 234 large Serbian. These are browser checks. Verify native rendering and spoken feedback on devices separately.
