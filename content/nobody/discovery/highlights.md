# Discovery answer highlights

Each row in [highlights.json](highlights.json) follows one accepted answer across prompts. Look up the final pick’s qid and use the round locale. A missing key, pass or unconfirmed suggestion has no answer highlight. The separate [question notes](windows.json) can describe another example. The two kinds of notes have different subjects.

## Editorial scope

28 subjects, 112 original localized sentences. The source field on each row links to the public evidence checked on 2027-01-01. Sources support factual claims only. No source prose, media, player data or popularity estimates are included. Museum examples describe particular designs, so a tied fret or seventh hole need not occur on every instrument. The manufacturer examples describe mechanisms without recommending products.

- Regional terminology follows the bank, including džezva, fildžan, diple and frula. The spoon and tablespoon have separate IDs. The historical tablespoon note concerns the utensil.
- The cake prompt groups olive, sunflower and other cooking oils under `wl:oil`. The sentence explicitly describes virgin olive oil as an example. The ID cannot establish which variety was typed. Kitchen excludes oil and salt.
- The element mercury and the planet have different IDs. Shared entries were checked across all four display names and prompt scopes. The platypus has a separate question note about electrical sensing. Its answer highlight covers what closes underwater.

## Reproduction

```sh
node --max-old-space-size=256 --test --experimental-test-isolation=none tests/discovery-highlights.test.mjs
```

The test checks key uniqueness, source URL shape, sentence length and scripts, cross-prompt name consistency and selected alias boundaries. It deals real hard Endless rounds to reach all 13 relevant prompts and checks 41 prompt–answer pairs in four locales, including the returned pick and points. It runs offline. Source interpretation and translation quality require editorial review. Rendering and UI selection are outside this data check.
