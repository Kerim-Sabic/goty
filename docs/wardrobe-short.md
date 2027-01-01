# Island wardrobe in short landscape

Run `node --no-warnings tests/wardrobe-short.mjs --before` against the local guest tools host on 8560. To test a candidate, set `GAME_URL` to its numeric HTTP 127.0.0.1 origin including port and trailing slash and run `node --no-warnings tests/wardrobe-short.mjs --strict`. Both modes fail incomplete journeys. Baseline records layout findings. Strict also fails on clipping, undersized targets and page exceptions. A horizontal strip may extend sideways when its row is fully visible and scrollable. The test still requires the selected item to receive a real tap.

## Reproduce

* Fresh profile, no save fixture. Open `/?locale=sr&large=1` at 568×234 or `/?locale=en` at 844×390. Tap + once on opening Scale, then Lock. From the map open Hero and Island wardrobe. Select Frostveil, slot 2, then preview slot 7 and close. Slots are zero-based.
* Separate profile with the local 11-round history from the compact recovery test. Core rewards seed five Perfect, four One Line and two Scale entries. The host deals Daily Scale. Drop delivery of its first successful finish, reload, defer, resume and retry. Verify the repeated key, moves and verdict and a single grant. Enter both collection awards from Results. Preview slot 7, then select Emberfall 2 or Frostveil 1 and cheer. Rotate Emberfall to portrait, preview again and restore the selection before returning to landscape. Equip each and return via Done or Back. Verify the same settlement, tally, character and award buttons. Reload after visiting the map and reopen Hero to verify the last outfit.

## 8560 baseline

All eight Chromium and WebKit journeys completed. The two browsers agreed on these CSS pixel measurements.

* The fresh Hero wardrobe entry started at y497 in Serbian and y474 in English. On entering an earned collection, Wear outfit spanned y510–564 in both. All six family tabs fit across. The obstruction was vertical.
* Serbian showed 106 of 135 px of the initial earned pose. After revealing slot 7 and selecting Emberfall 2, the full-size preview was entirely above the viewport. Centring Cheer exposed only 75 px. English showed 85 px after selection. All eight cheers advanced through twelve frame offsets despite the clipping.
* The 320×568 and 390×844 portraits preserved the selection and showed the art, tools, both rows and action. Slot 7 never offered equip. Both outfits appeared on Results and the saved Frostveil selection survived reload.

## Candidate 8568, 1 January 2027

Hero keeps the character and outfit details on the left with a scrollable menu on the right. The wardrobe has a fixed stage beside the family tabs, two rows of looks and a separate action. The shortest layout puts the collection requirement next to Close. The portrait layout keeps the original order.

All eight `--strict` journeys passed. The 140 taps required no scrolling. Each of eight cheers showed twelve distinct frame offsets. Each of the four recovered replies gave 49 XP, one scout and both collections once. The final Frostveil choice survived reload. The separate portrait checks in `tests/earned-outfits.mjs` completed 24 cases. The `reload-daily` case of `tests/earned-connected.mjs` also passed in both engines.

Set `GAME_URL=http://127.0.0.1:8568/` and run `node tests/wardrobe-short.mjs --gallery` for the smallest split at 550 × 234. Each fresh guest sees all 48 outfits, 48 individual companions and six comparisons, with large text. The longest Serbian companion heading first pushed the controls five pixels below the window. The revised line spacing leaves all of them visible.

The gallery passed 816 states and 1,384 touchscreen taps across English, Bosnian, Croatian and Serbian in Chromium and WebKit. The narrowest measured model container was 77 CSS pixels wide. Running two WebKit galleries alongside other browser suites previously crashed both pages at map arrival. The harness now runs one profile at a time, with a nonzero exit for a page crash. This does not establish the cause of the earlier crashes.

[Unedited captures](../design-log/compact-collections/README.md) include locked and earned looks, the long heading and the return to portrait.

The ignored quality scratch folder under `wardrobe-short/<port>/<mode>/` contains JSON bounds, scroll ranges and actual tap points. Compare `chromium-sr-earned-offer-4.png`, `chromium-sr-earned-cheer-3.png`, `webkit-sr-earned-portrait.png` and `webkit-en-earned-return-4.png`. Scroll recovery centres controls programmatically inside scrollable ancestors. Touchscreen taps use measured coordinates without retries. Physical swipes, native devices and purchases are outside this check.
