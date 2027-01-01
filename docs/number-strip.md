# Lockpick and Perfect counters

Lockpick shows the current try and what a solve would earn. At the end, Score shows the actual award. First move counts submitted attempts only, so one opened word means one gold notch and a spoken 1 of 6. Untouched keys use ivory. Gold and violet keep their feedback meanings.

Perfect shows the test number, each finished mark and the rounded average of finished tests. An em dash means no mark yet. Calm identifies the variant before the first mark. Practice keeps its own lesson, per-test feedback and review, without a running competitive average. The angle controls share one backing and retain separate 44 px targets.

## Replay

Use the local web export on 8643 or set GAME_URL to another numeric http loopback origin at 127.0.0.1. Run serially.

```
node --no-warnings tests/number-strip.mjs
node --no-warnings tests/number-strip.mjs --webkit
```

The probe accepts only local GETs. It uses fixed Endless challenges, touch and keyboard input, then opens private practice through Play in an isolated guest save with the mage role. The English solve uses the seed's core letters as test input. Screenshots go to `.cache/quality/mesa/number-strip/<port>/<engine>/`.

## Export 8643

Chromium and WebKit each passed 14 visits. Ordinary boards ran at 320×568 and 568×234 in Serbian large text and 390×844 in English. Four locks and Calm ran at 568×234 in Serbian and 320×568 in Bosnian and Croatian, all large. Both practice entrances ran at 320×568 in Serbian large text.

- Lockpick went from Worth 100 to 95, then Score 95 on the English solve. Four locks retained 100 at try 2/9. First move showed 1/6 with one gold notch and matching accessible numbers.
- Perfect showed 42 for 50 and 34. At 320 in WebKit the angle touch earned 47, giving 41 with 34. The check compares each displayed mean to its own marks.
- Main action and adjustment controls measured at least 44×44 CSS px. Individual keyboard keys retained their existing widths down to 27.69 px and heights of at least 44 px.

These are browser measurements. Native screen readers, devices and live ranked sessions were outside this pass.
