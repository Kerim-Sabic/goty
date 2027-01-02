# Quick play

Extract `Witlands-playables.zip` and open `index.html`. Choose Oddsea, Angle or Landing. Use the browser’s Back button to return to the gallery. Each game also opens as a standalone offline HTML file without an account or installation.

## Oddsea

Open `discovery.html` for an untimed dive. **Five questions, one accepted answer each.** Aim for a Legendary on every question to reach 500 m. Each find adds its full reward to your depth.

| Find | Stars | Metres | Example in the opening kitchen |
| --- | ---: | ---: | --- |
| Common | 1 | 30 | Plate |
| Uncommon | 2 | 50 | Air fryer |
| Rare | 3 | 70 | Garlic press |
| Epic | 4 | 85 | Cezve |
| Legendary | 5 | 100 | Sahan |

In English, type **air fryer** and press **Check** or Enter. Your answer locks and the turtle takes you to 50 m. Select **Descend** for the next question. On the instrument prompt, try **bisernica**. Confirm Tamburica or edit your entry. Unlisted words and declined suggestions leave the question open.

Watch the reef fade into twilight near 90 m and the temple emerge around 240 m. After the fifth answer, select any of the five creatures to revisit your finds. Your grade is the rounded average of the five rewards. One of each rank earns 335 m and 67/100. **New dive** starts the next set at 0 m. Reloading returns to the first dive. Switching between English, Bosnian, Croatian and Serbian Cyrillic clears unsubmitted text and translates past finds while keeping their ranks and rewards.

The preview uses `dive-2` with the [field-3 vocabulary and estimates](../../docs/discovery-field.md). Each question uses estimated recall to assign ranks. There is no live audience or survey. The eight fixed seeds are 557, 1, 13, 30, 36, 360, 2857 and 3244, in order. The first 37 questions cover every Easy prompt once. Three repeats finish the eighth dive before the cycle restarts.

### Build and test all three

Use fresh output paths, the project dependencies, Chromium, WebKit and Python. Run from the repository root.

```sh
node creative/playable/build.mjs .cache/three angle landing discovery
node tests/play-discovery.mjs .cache/three
node tests/play-angle.mjs .cache/three
node tests/play-landing.mjs .cache/three
node tests/playable-pack.mjs .cache/three .cache/three-states
py -3.12 -B creative/playable/package.py .cache/three .cache/three-states .cache/three-delivery
node tests/playable-gallery.mjs .cache/three-delivery/gallery
```

The `dive-2` layout sweep matched **800 scores** on 2 January 2027 with no overflow or external requests in Chromium and WebKit. The walkthrough covers all five rewards, the 500 m maximum, answer locking, corrections, language changes and recap. The sweep exercises 40 answers across ten language and viewport combinations in each of Chromium and WebKit. All four languages cover 320 × 568 and 568 × 250, with additional checks at 390 × 844 in Croatian and 640 × 320 in Serbian.

The standalone sweep covers the game page. For a fresh delivery, run the shared pack test in both engines on the exact build. The packager needs the five states per game and engine in `report.json` and each WebKit opening screenshot for the gallery. The gallery test checks the generated directory against its sibling `sizes.json`, including the Oddsea card and a 100 m Legendary opening answer. To check an extracted ZIP, place its contents in a directory beside the matching `sizes.json` and pass that directory to the gallery test. Hardware input, screen readers and public distribution remain unverified.

## Instinct challenges

The two English previews run offline, including their typography, controls, explanations and scoring. Both work with touch and keyboard input. Open the HTML files directly in a browser.

- **Angle** starts at 137° and reveals the shortest correction only after submission. Each replay draws a new target from a complete shuffled circle.
- **Landing** begins with a disappearing flight. An optional still trail supports reduced motion. Check the guess against the complete path and move straight to another flight.

```sh
node creative/playable/build.mjs .cache/instinct angle landing
node tests/play-angle.mjs .cache/instinct --shots
node tests/play-landing.mjs .cache/instinct --shots
```

The two previews use the game’s own trials. Both passed Chromium and WebKit at 320 × 568 and 568 × 250. The published files for internal review match the checked HTML byte for byte. Store links, tracking and paid distribution are outside these previews.

## Original six-game campaign

The archived `nobody.html` is **Nobody Said That**, the English flightless-bird preview. Its rules, sizes and checks below belong to that campaign. Use `discovery.html` for Oddsea.

Open `index.html` after extracting the full archive. Each individual ZIP contains one offline `index.html` including the fonts, licenses, art and game code it needs. The previews use the English rules of the corresponding game. Reload starts over. They never read or write a Witlands save, send analytics, take payment or redirect a player.

| Game | What the player does | HTML bytes | ZIP bytes |
| --- | --- | ---: | ---: |
| One Line | Draw a path, rewind a mistake, solve the next calm board | 300,640 | 140,928 |
| To Scale | Size Pip beside a 22 cm football, then check the error | 456,781 | 269,469 |
| Touchdown | Drag or tap the map, refine a pin, measure a landing | 629,708 | 385,512 |
| Top That | Compare up to ten pairs in a single ladder | 502,698 | 273,549 |
| Nobody Said That | Type or choose one answer, see the estimate and alternatives | 1,065,575 | 327,757 |
| Perfect | Copy one angle and see the error in degrees | 409,906 | 216,890 |

The embedded portrait and landscape declaration follows [Google's HTML5 asset guidance](https://support.google.com/google-ads/answer/9948381?hl=en). These are private interactive samples. Network adapters, destination URLs, platform validators and device checks remain open. No exit button or store listing is simulated.

### Rebuild and verify the six originals

Run at the repository root with installed project dependencies, Chromium and WebKit. Each output path must be fresh. The last step checks the gallery against the exact samples the two engines played.

```sh
node creative/playable/build.mjs .cache/sample
node tests/playable-pack.mjs .cache/sample .cache/states
node tests/play-line-scale.mjs .cache/sample
node tests/play-nobody-perfect.mjs .cache/sample
node tests/play-touchdown-top.mjs .cache/sample
py -3.12 -B creative/playable/package.py .cache/sample .cache/states .cache/delivery
node tests/playable-gallery.mjs .cache/delivery/gallery .cache/sample
```

In the combined run, Chromium and WebKit each opened all six pages at 320×568, played one turn, rotated the result to 568×250, replayed, and reloaded at 390×844. All 60 states passed. The gallery test then checked six round trips in each engine. The separate Chromium suites exercised [drawing and sizing](../../docs/play-line-scale.md), [landings and ladders](../../docs/play-touchdown-top.md), and [answer and angle scoring](../../docs/play-nobody-perfect.md). These tests check mechanics and layout. They cannot measure audience enjoyment. The sample angle is visual and still needs a nonvisual equivalent for screen-reader play.
