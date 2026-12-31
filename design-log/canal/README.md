# Petalreach and the scale camera

The measured objects share one ground plane and one scale. The inset shows which object is enlarged and by how much. At both extremes the player can still see the target. The maths reads the current projected sizes, including the guess. No proximity cues enter the design. [Reproduction and results](../../docs/scale-visibility.md).

| Case in WebKit | Earlier | New |
| --- | --- | --- |
| 320 × 568, Serbian, 300 m tower | ![Earlier tower](before-320-12-End.png) | ![Tower magnified 8192 times](after-320-12-End.png) |
| 390 × 844, English, fridge at 17 cm | ![Tiny fridge](before-390-24013-start.png) | ![Fridge magnified twice](after-390-24013-start.png) |

## First capture

| Earlier at 390 px | With Pip’s bridge at 390 px | Large text at 320 px |
| --- | --- | --- |
| ![Original](landing-before.png) | ![Revised](landing-en.png) | ![Revised in Serbian](landing-sr.png) |

The first success now opens a choice. A player can size the TV or repair Pip’s crossing. An estimate, the first adjustment and the choice on the map have separate local events. A cancelled visit leaves the original score and the share action available. Run `node tests/first-crossing.mjs` with GAME_URL and BROWSER set for the loopback game.

## Day and dusk

The earlier clouds looked heavy, especially above the waterfall. The [new light and silhouettes](../../docs/canal-sky.md) come from Blender. Both skies stay still while the player judges the distance.

![The original sky on the left and the new one on the right](clouds.png)

## Motion after the estimate

The same canal at five points in the crossing. The right column introduces the fish below the shadow. The water remains still during measurement. The final step lets Pip plant the front paws and turn to the player. The 3100 ms arrival cue remains aligned. [Pose and interruption checks](../../docs/canal-life.md).

![Earlier crossing at left and revised crossing at right](arrival.png)

## Precise selection on small screens

On a 320 px screen a score row can be only 28.75 px high. [Use the arrows](../../docs/map-touch.md) beside the active title to change selection without starting a round. This keeps the visible score under the corresponding plot.

![Serbian large text, last private plot selected](plot.png)
