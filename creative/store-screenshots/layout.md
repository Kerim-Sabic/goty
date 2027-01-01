# Witlands store compositions

Internal art review of web gameplay. Signed-device captures and platform review remain separate. Each composition keeps one entire game frame on a brass mount. Only the outer setting and headline change. Keep the same export size and language within a comparison.

## Export contract

From this directory, in the exporter's Node module, with an existing offline Chromium page and a fresh temporary HTML filename owned by the exporter

```js
import {render, describe, pages, sizes, locales} from './layout.mjs'
import {writeFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'

const options = {page: 1, locale: 'sr', size: 'compact'}
const source = describe(options)
await writeFile(htmlFile, render(options), {flag:'wx'})
await page.setViewportSize(sizes[options.size])
await page.goto(pathToFileURL(htmlFile).href)
const geometry = await page.evaluate(() => window.ready)
```

Use device scale 1 at 100% zoom. Capture #slide once ready resolves. The returned CSS rectangles are in output pixels. Save source.source with the export to identify the original. Reject missing captures or a failed readiness promise. No web server, runtime or network is required. HTML refers directly to local image files. The renderer reads assets/fonts/Black.ttf into the page so Cyrillic and Latin share the shipped face without browser font permissions.

## Selection

| Page | Focus | Source stem |
|---|---|---|
| 1 | Judge a gap before committing to the bridge | 02-survey |
| 2 | Choose a landing spot | 05-globe |
| 3 | Find the captured Grove on the map | 01-bloom |
| 4 | Choose between an attack and a shield | 03-siege |
| 5 | Compare an answer with rarer ones | 04-arena |
| 6 | Read the TV as a height reference | 02-fridge |
| 7 | Consider the first five letters | 08-lock |
| 8 | See the actual outfit reveal | 06-treasure |
| 9 | Spot the companion in the wardrobe preview | 05-meridian |
| 10 | Return to the gap with Pip across the bridge | 03-crossing |
| world | Open on the developed island | 04-island |
| character | Open on Pip and the ball | 07-pip (archive 01-pip) |

Swap page 1 for world or character for opener tests. World and 3 both use Petalreach. Avoid placing them next to each other. The wardrobe is a preview. The chest alone shows the actual award.

## Inputs

Sizes tall (1320 × 2868) and compact (1080 × 1920). Locales en, bs, hr and sr. copy.json uses a single vertical bar as the authored line break.

The optional extraRoot selects a directory containing size/locale/stem.png. Its default is .cache/quality/claude/campaign01 from the game root. The matching file takes precedence. Otherwise the multilingual scenes come from ../../outputs/Witlands-layout-90ac1fe/{iphone-69,android}/locale and English game scenes from ../../outputs/Witlands-store-previews/{tall,compact}. No other locale substitutes for missing artwork. Validate the capture's meaning against the table when changing builds. Source dimensions and names alone cannot verify game state.
