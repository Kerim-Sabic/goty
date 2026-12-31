# Earned outfits on the results screen

One round can unlock more than one collection. The results screen shows each new collection with its four companions. The player can try it immediately, equip a look and return to the same score. The controls for the next game stay in place. There is no claim step or paid offer. This uses the principle of keeping feedback close to the action in [Apple’s feedback guidance](https://developer.apple.com/design/human-interface-guidelines/feedback).

## Compact layout

In the [first version](prior.png) the sky washed out the XP line when scrolled. [Four families in one round](results.png) and [returning to the last award](return.png) show the count, darker backing and keyboard focus on a 320 × 568 Serbian profile. The upper score scrolls away on this size. Retry stays visible.

## Keeping the chosen identity

The [live preview](preview.png) retained the newly equipped Harbor Crew mage in [24 local scenarios](../../docs/earned-outfits.md). The previous implementation recognized only Canal Keepers among the realm outfits. Both renderers now resolve the 24 earnable looks from the catalogue and exclude the 24 previews.

A missing portrait used to put a knight in a downloaded card. In a separate run of `tests/share-controls.mjs`, a deliberately broken portrait produced zero downloads in Chromium and WebKit. Retrying produced the correct [Serbian card](card.png) at 720 × 1280. This [English frame](motion.png) is from a different round at 3.7 seconds in the Chromium H.264 file, reduced to half size. The test checked which images the encoder painted. The native scene test checks each look across all 150 frame descriptions. Device encoders, phone sharing and real social delivery remain unverified.
