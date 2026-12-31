# Witlands store layout review

**Internal web captures only.** These are unedited Chromium viewport screenshots of local guest play. Signed native builds still need a separate capture and review on each platform. The browser profiles do not reproduce native fonts, device cutouts, safe areas or operating-system UI.

## Reproduce

From the game root with the local web export already running and Playwright Chromium available, run

```powershell
node tools/store-scenes.mjs 8400
```

The command prints a new directory under `.cache/quality/amrudin/store-scenes/`. Open its `index.html` for all languages or `proof-en.png`, `proof-bs.png`, `proof-hr.png` and `proof-sr.png` for separate contact sheets. Each thumbnail in the HTML links to the raw PNG. Titles and labels belong to the review page only. Keep these local.

The optional second and third arguments select a device and language. For example, `node tools/store-scenes.mjs 8400 android sr` captures one Serbian journey. Both default to `all`. Only a numeric loopback port is accepted. The browser blocks other origins, WebSockets and service workers.

For a **complete** run, use its printed folder name in place of `run-XXXXXX` to verify all 80 originals against the manifest.

```powershell
$env:STORE_SCENES_RUN = 'run-XXXXXX'
node --test tests/store-scenes.test.mjs
```

Without that variable the tests check selection, network guards and the device matrix only.

## What the guest does

Each device and language gets fresh browser storage and a clock starting at noon UTC on 2026-12-31. No injected progress, inventory, account, or purchases. Animations keep playing, so repeat runs can show different ambient poses. SHA-256 checks identify the exact captures of a given run.

1. **01-pip** — Tap plus six times in To Scale. Capture the 28 cm estimate, then submit.
2. **02-survey** — Open Pip’s bridge from the map and inspect the uncovered gap.
3. **03-crossing** — Focus the ruler, press Page Up twice and Left once. Lock 4.9 m and wait for the crossing to finish. The guest receives 97/100 against 5.0 m.
4. **04-island** — Return through the expedition screen to Petalreach with the completed bridge.
5. **05-meridian** — Open the hero wardrobe and select Minute Reader with Brass cricket. This is the in-game preview, with the earned progress and availability text visible. The route finds Meridian by its family ID regardless of tab order.

## Portrait references

Checked 2026-12-31. Logical sizes are [Playwright emulation](https://playwright.dev/docs/emulation) choices. [Device-scale screenshots](https://playwright.dev/docs/api/class-page#page-screenshot) supply the pixel dimensions directly.

| Profile | CSS width × height | Integer scale | PNG pixels |
| --- | --- | --- | --- |
| `iphone-69` | 440 × 956 | 3 | 1320 × 2868 |
| `iphone-medium` | 402 × 874 | 3 | 1206 × 2622 |
| `ipad-13` | 1032 × 1376 | 2 | 2064 × 2752 |
| `android` | 360 × 640 | 3 | 1080 × 1920 |

[App Store Connect screenshot specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/) list 1–10 PNG or JPEG images per device size, without transparency or an alpha channel. The medium Dynamic Island profile covers the listed iPhone minimum in addition to the [6.9-inch reference](https://support.apple.com/en-us/121032). The 13-inch set applies when supporting iPad. [App Review Guideline 2.3.3](https://developer.apple.com/app-store/review/guidelines/#accurate-metadata) calls for showing the app in use.

[Google Play preview requirements](https://support.google.com/googleplay/android-developer/answer/9866151?hl=en) specify 2–8 phone images, up to 8 MB each, JPEG or opaque 24-bit PNG. Both sides must be 320–3840 pixels with the long side at most 2.3 times the short side. The phone profile targets the recommendation format for games with at least three gameplay screenshots at 9:16 and 1080 × 1920 or higher. No captions, rankings, pricing, or promotional overlays were added.

## Local evidence

Build 8400 produced 80 RGB PNGs across 16 guest journeys on 2026-12-31. The originals totaled 206,820,002 bytes and ranged from 1,270,085 to 4,921,373 bytes. All five selected states fit the checked controls within their viewports. The survey and crossing leave a visible navy gap under the canal, particularly on the tablet. The tablet also shows the game's own side scenery. These areas were retained for review. The live build had three wardrobe families.

Build 8403, corresponding to the gameplay in 90ac1fe, produced another 80 RGB PNGs in 16 journeys. The [canal surround](../design-log/canal-frame/README.md) continues the scene into that area. The four-family wardrobe now includes Emberfall. All 80 source images matched the manifest and their exported copies, totaling 206,044,347 bytes. Keep this internal set separate from native submission assets.
