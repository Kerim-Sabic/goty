# To Scale · Pair, Order and Gap

Mount `ScaleSequence({seed, locale, onExit})` from [ScaleSequence.tsx](../src/ScaleSequence.tsx). The opening pair is playable immediately after both images load. The three tabs retain separate answers and progress while mounted. Each set has five questions. Check holds the answer on screen until Next. The fifth reveal shows the rounded set average in the header. Play again advances the selected tab’s run number. Changing seed or leaving the screen resets local progress.

There is no clock, server call, history entry, reward or ledger mutation. Local feedback uses the existing sound preference. The screen uses the shipped button response and has no required animation.

## Measurements

[The deal](../packages/game-core/scaleSequence.ts) converts the existing studio chain to integer centimetres. The [benchmark models](../art/benchmarks/sizes.json) and [scale anchors](../art/scale/anchors.json) identify the specimens. Images use the existing ScaleImage and original WebPs. Cards are identification portraits. On reveal the thin bars compare actual measurements against the largest object in the question. Tower and Moon are excluded because of their extreme scale.

* **Pair** asks for greater height or length on one shared axis. The larger-to-smaller ratio falls through five bands from at least 2.6 to below 1.16. The second question compares lengths. A correct choice earns 100. Both dimensions and the absolute difference appear on reveal.
* **Order** asks for increasing height or length. Tap each object in sequence. Tap a chosen object again to remove it, or Undo the last pick. Two triples lead to three sets of four. The last set includes a pair less than 12% apart. Each correctly ordered pair contributes equally. One inversion in four objects gives 83. The reveal shows chosen rank → true rank and the measurement on each card.
* **Gap** asks for the gold span in centimetres. The mint bar represents the labelled reference length or ball diameter. The two bars share a left origin and the same pixels per centimetre. The reference always occupies 1/2.6 of the available track. The illustration is independent of the scale. The four options get closer across the set. Exact answers earn 100. Reveal shows the true span, the guess marker and the absolute error.

## Local checks

```sh
node --max-old-space-size=256 --test --test-isolation=none --test-concurrency=1 tests/scale-sequence.test.mjs
```

For seeds 0–9,999 150,000 questions used 20 specimens. All had WebP headers and names in English, Bosnian, Croatian and Serbian Cyrillic. The larger piece appeared on the left 5,059, 4,976, 5,014, 4,919 and 4,987 times respectively. Gap answers occupied slots 0–3 in 12,524, 12,457, 12,619 and 12,400 questions. The tests also exercise an exhaustive answer check for seed 19, invalid input, order edits, double checks and replay.

For browser verification use seed 25. Pair starts with the 172 cm arcade cabinet against a 50 cm traffic cone. Order starts with cone, chair and cactus. Tap slots 2, 0, 1. Gap starts with an 86 cm scooter reference and a 184 cm span. The ratio of `scale-span` to `scale-reference` should be 184/86 within layout rounding. Check in both orientations and with large Cyrillic labels.

Controls are `scale-mode-pair`, `scale-mode-order`, `scale-mode-gap`, `scale-choice-0` through `scale-choice-3`, `scale-undo`, `scale-check`, `scale-next`, `scale-again` and `scale-exit`. A failed or stalled image exposes `scale-retry` after failure or eight seconds. Verify retry preserves the current picks. Browser layout, native touch, image decoding and audio require integrated testing.
