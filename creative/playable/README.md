# Quick play

Open `index.html` after extracting `Witlands-playables.zip`. Choose an angle, a kitchen question or a flight. Use the browser’s Back button to return. Each game also works as a standalone HTML file with no installation, login, game save or network connection.

## Nobody Said That

Pip opens with a kitchen question. Try **spoon**, **air fryer**, then **dzezva** in English. Their estimated rarity scores are 32, 54 and 84. The last answer gives 100 − 16 = 84. The deduction reflects estimated recall, with no live audience or survey. The teal and gold bar shows the latest answer. Your best score stays visible even after a lower score. The invitation to beat it disappears at the highest available score.

The language selector offers English, Bosnian, Croatian and Serbian Cyrillic. Changing language resets the estimate and attempts on the current question. Try *dzezva* followed by *džezva*. They count as the same discovery. On the next question try *bisernica*. Accept or decline the proposed parent instrument.

Try as many different answers as you like before moving on. This untimed exercise uses the `field-3` edition of [the game’s matcher and scores](../../docs/discovery-field.md) with no player sample. All 37 Easy prompts appear once before the kitchen comes back. The prompt order is fixed for the preview. The full game also offers timed play and field notes. Scores here last only for the current question.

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

The four-language walkthrough checks Pip’s three poses, the score bar, recognition, rejected guesses, aliases, corrections, keeping a better score and the replay cue. The layout sweep submits the longest recognized display name by character count for each prompt at 320 × 568 and 568 × 250 in all four languages, plus 390 × 844 in Croatian and 640 × 320 in Serbian. It advances the local clock between submissions to exercise the entire loop. Pip’s preview matched all 740 expected scores in Chromium and WebKit. No screen overflowed and no request left the device.

The shared test exercises opening, scoring, landscape rotation, replay and reload for all three previews. All 30 preview states passed. Both browsers opened each game in the extracted ZIP and returned to the gallery, for six round trips. Two packages from the same evidence were byte-identical. This checks the offline builds. Hardware input, screen readers, advertising platform validation and public distribution remain open.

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
