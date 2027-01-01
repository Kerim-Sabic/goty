# Eight games on the island

The ground under the selected game keeps its place as players step through Play. Each of the [six decks](realm-decks.md) also carries the hero on Results. The foreground waits for the images shown together. During a slow load, the game has its own small symbol, including the same violet vault as the game picker. Controls respond throughout.

## A cup and a rubber duck

The [balance](../design-log/compass/brass-scale.png) is a 16-pose Cycles render. A descending enamel cup lands on frame 2. The brass beam rocks around its star, the pans hang from moving joints, and the duck rises. The suspension arms bend outward to clear the handle. The brass foot stays fixed. Calm and reduced motion show the settled pose. These are display props with no connection to a live question.

The [five drums](../design-log/compass/vault-play.png) roll to CROWN, KRUNA or КРУНА. [One Line](../design-log/compass/chalk-path.png) traces a path through all nine squares, then lifts the chalk off number three. [Touchdown](../design-log/compass/parachute-pin.png) now has the missing red landing pin. It was absent from the Metro index even though the game itself loaded the original pin directly.

## Rebuilding from the project root

Use fresh staging directories. The first command renders the sculpture from the game's original models with Blender 5.2. The packer uses FFmpeg. It creates only staging files. Compare the output before promoting the WebPs to `assets/games` and the web preview source to `src`.

```sh
blender -b --factory-startup -t 3 --python-exit-code 1 -P art/games/balance.py -- balance .cache/preview-frames
node art/games/preview.mjs .cache/preview-frames .cache/preview-pack
node tools/art-index.mjs
python -B tests/preview-textures.py
```

The approved balance uses 240,372 bytes, loaded when Top That is selected. The inset vault uses 38,486 bytes in Play. Gameplay retains the full 305,620-byte texture. One 47,298-byte sheet serves the seven illustrated game buttons and two Room portraits. The inline 6,518-byte copy gives the browser its first picture without a fetch. A separate contact texture keeps the foot shadows soft.

## Browser evidence

Build 8693 passed all 24 Play profiles and 16 Results cases in Chromium and WebKit. On 8694, the deck remained at one position and size through all eight selections in three additional Chromium guests. The square was 266 CSS pixels in English portrait, 150 in Bosnian large text and 50 in short Serbian landscape. All 24 groups reached full opacity. The full visual controls and offline art checks are in [the picker report](first-play-art.md). These are browser measurements. Display scale and native image decoders can change edge detail.
