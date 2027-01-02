# Oddsea · Five finds

Each find swims left to meet the sub. Fit the whole landscape cutout with `contain` in both the stop trail and the large reveal. The silhouette carries the tier alongside its colour. Keep the luminous tips inside the frame, especially the ray’s tail and the whale’s sun. Use the tier supplied by gameplay.

| Asset | Native px | Bytes | Board | First read |
| --- | ---: | ---: | ---: | --- |
| `assets/dive/common.webp` | 512 × 349 | 160,172 | 1 | Silver fish with a white forked tail |
| `assets/dive/uncommon.webp` | 598 × 333 | 193,640 | 1 | Jade turtle with a high shell and broad paddles |
| `assets/dive/rare.webp` | 660 × 345 | 146,718 | 1 | Sapphire manta with two swept peaks edged in cyan |
| `assets/dive/epic.webp` | 607 × 365 | 214,128 | 3 | Violet jellyfish with a luminous bell and curled ribbons |
| `assets/dive/legendary.webp` | 656 × 358 | 227,668 | 3 | Gold whale with a solar aureole, pleated jaw and filigree fins |

## Origin and selection

Three original transparent atlases generated with built-in imagegen. The art direction came from inspecting `assets/dive/reef.webp` and `assets/dive/sub.webp` for colour, light and volume. The prompts below used text alone. No external artwork or game captures were used.

The unedited PNGs live in the private project output folder `../../outputs/brand/Oddsea-finds/` relative to the repository root.

| File | Actual px | SHA-256 |
| --- | --- | --- |
| lineup-1.png | 1174 × 1340 | fe3bba22e9c1694e045b5aff903db74541c9863f56573c0e9fa415e353205539 |
| lineup-2.png | 887 × 1774 | f7e7d89a0bcdf55283ca2f925405fc5ee6bc577aba211aa98b840f81ba8f5df5 |
| lineup-3.png | 1173 × 1341 | 0ac7db4b7b39255d80dbd1d78988a0769f92d7122af917d1fd63ed5e664994a3 |

The first board gives the early finds clear expressions and clean gaps between fins. The second has attractive opal highlights but close spacing and diffuse edges. The third separates the jelly’s ribbons into distinct curls and gives the whale a radiant outline that survives reduction.

## Atlas extraction

Use source pixels from the top left. Each rectangle is `x, y, width, height`. The three stepped cuts follow the transparent gaps between neighbours. Leave the excluded area clear, then add the stated transparent padding on every side.

| Find | Rectangle | Gutter rule in absolute source coordinates | Padding |
| --- | --- | --- | ---: |
| Common | 28, 14, 512, 349 | Full rectangle | 0 |
| Uncommon | 566, 39, 598, 333 | Full rectangle | 0 |
| Rare | 0, 373, 650, 335 | For y < 649 keep x < 540 | 5 |
| Epic | 580, 374, 593, 351 | For y ≥ 620 keep x ≥ 645 | 7 |
| Legendary | 0, 713, 1173, 628 | For y < 725 keep x < 630 | 14 |

Decoded with FFmpeg to RGBA and copied the atlas rows in memory. Only the whale was reduced, using `scale=656:-1:flags=lanczos` after padding. Encoded all five with `format=bgra` and `-c:v libwebp -compression_level 6 -lossless 1 -quality 92`. The set totals 942,326 bytes.

Re-extraction matched all five files byte for byte. Each decoded VP8L has a maximum border alpha of 1/255 or less and at least eight pixels between the outer edge and alpha above 32/255. Reviewed each saved file at 44 and 340 px wide over ocean blue. The ray’s tail becomes very fine at 44 px, so its high wings are the primary identifier. These checks cover the artwork alone. Verify placement and contrast with the in-game background and controls during integration.

## Generation prompts

Use the shared brief once per board, substituting the corresponding direction for `{variant}`. The requested size was a composition guide. The source table records actual dimensions.

```text
Use case: stylized-concept
Asset type: Original storybook underwater game character atlas, true transparent RGBA, 1792 × 2048 portrait. Five separate sprites on one sheet.
Subject: Exactly five full-body animals swimming LEFT, nose at left and tail to the right, each a distinct wide silhouette, all seen in three-quarter side profile.
Composition: Three strictly separated rows with transparent gutters on all sides, no drawings touching. Use as much space as possible within each cell. First row left: small charming pearl SILVER WHITE fish with gleaming white translucent forked tail and bright flowing white fins. First row right: playful bright JADE GREEN sea turtle with green scuted domed shell, expressive face and large swimming flippers. Middle row left: graceful electric SAPPHIRE BLUE manta ray with upswept triangular wings, little paired cephalic lobes and bright cyan glowing margins, slender whip tail. Middle row right: luminous AMETHYST VIOLET jellyfish with a tilted domed bell on the LEFT and cascading curled purple tentacles flowing diagonally down to the RIGHT, wider than tall. Bottom row spans full width: majestic mythical GOLDEN humpback whale, ancient ocean deity with a brilliant golden aureole, broad pleated jaw, filigree golden pectoral fins and flukes. Emphasize its vast scale and dignified expression.
Style and lighting: {variant} Polished premium 3D hand-painted marine adventure, bright sun from upper left, deep turquoise bounce under the forms like a coral reef at midday. Distinct bioluminescent details integrated into each silhouette. Clean cutouts legible at tiny size and rich at large size.
Text: No text.
Constraints: True transparent background. Keep all five completely intact. Absolutely clear space between animals. No scenery, bubbles, loose sparkles, ambient haze, ground shadows, borders, lettering, props, UI, emoji, grid or checkerboard.
```

1. Sunny shallows. Rounded, very dimensional hand-painted adventure film characters. Warm caustics glinting across the backs, clear gentle expressions with glossy eyes, bold planes of colour, sleek simple contours. Whale in a relaxed climbing pose with one big luminous thin solar circle behind the head.
2. Moonlit treasures. Sculptural storybook fantasy with lustrous opal surfaces, rich jewel shadows and clear ivory rim light. Distinctively curved poses bank towards the viewer while facing left, a sense of buoyancy, airy scallops and generous ribbon fins. Whale has one elegantly ornamented circular nimbus behind its forehead.
3. Sunrise tide. Strong graphic silhouettes, lively sweeping S curves and broad fins, painterly 3D with softly faceted surfaces and bold rounded anatomy, sharp graphic bioluminescent bands and warm accents against deeply saturated shadows. Whale is especially huge and wise, swimming horizontally with raised tail, fine gold spirals in its fins and fiery ring of sunlight behind its head.
