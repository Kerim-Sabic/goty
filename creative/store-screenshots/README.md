# Private store review

The gallery holds 116 images from a single running guest build. The first ten phone pictures form a sequence from the unresolved gap to the completed bridge. The final two try an island or Pip as the opening. Keep the original answer, costs, current score and game controls visible in every version. The wardrobe is a preview. The prize in the chest comes from three played rounds.

## Choose a set

| Set | Pixels | Per language | First review |
| --- | --- | --- | --- |
| Tall phone | 1320 × 2868 | 10 + 2 alternatives | 1–10 with Survey first |
| Compact phone | 1080 × 1920 | 10 + 2 alternatives | Character, 2, 3, 4, 5, 7, 9, 10 |
| Large tablet | 2064 × 2752 | 5 | Pip, Survey, crossing, island, wardrobe |

These private web captures use the [Apple screenshot sizes](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/) and the [Apple product page limit](https://developer.apple.com/app-store/product-page/). For [Google Play](https://support.google.com/googleplay/android-developer/answer/9866151?hl=en), select at most eight phone pictures, lead with gameplay and pair the set with the separate 1024 × 500 feature graphic. Keep the other options for comparisons. Verify the final signed app, supported devices, commercial rights, prices and store listing before submitting anything.

## Rebuild

Use the same running guest export for both passes. Choose fresh directories for a new take. On Windows, from the repository root with Playwright Chromium installed, replace 8724 with the loopback port in use.

```powershell
$env:CAPTURE_OUT='.cache/store-test/capture'
node creative/store-screenshots/capture.mjs 8724
node creative/store-screenshots/journey.mjs 8724 .cache/store-test/journey
node creative/store-screenshots/export.mjs .cache/store-test/gallery --journey=.cache/store-test/journey --captures=.cache/store-test/capture
node tests/store-campaign.mjs .cache/store-test/gallery .cache/store-test/review
```

[Capture details](capture.md) · [Composition and copy](layout.md)

The two passes record 64 challenge and 60 journey frames. Each language and phone size uses 12 distinct sources. The gallery keeps the complete 96 phone inputs, 96 composed images and 20 unaltered tablet images. The manifest records pixel dimensions and SHA-256. The gallery verification reads every file, checks links and headings, compares originals to the recorded hashes and makes twelve contact sheets.

The first proof showed an offline notice on the map. The guest now dismisses the notice in the game and checks it remains hidden at capture. The second proof used rotated letters as a guess. The selected take enters normal words. No retouching of the captured game or edits to the saved outcome.

Review the sheets at phone size, then open each candidate at its full resolution. These are English, Bosnian, Croatian and Serbian Cyrillic web layouts. A translated title alone does not count as a localized game. There are no live player, conversion or native hardware measurements in this export.
