# Top That · reading the margin

After a pick, compare the gap in the original units with the mint caption at the foot of the balance. The winner stays in its seat. In the medium Endless run with seed 27, Norway beats Malta by 578 English Wikipedia views in the stated window. That sounds substantial until the caption shows it was less than 1%. The result ends on the first miss as before.

## Why this reveal

The core test samples 1,200 Endless seeds from 0 through 1199, cycling easy, medium and hard. These 12,000 comparisons describe the puzzle stream. They supply no evidence of player retention or skill gains.

* A fixed tilt and raw gap, as in 8577, preserve precision but give the same visual weight to every margin.
* Two proportional bars with a 100 px maximum would leave 569 of the 9,000 non-date pairs less than two pixels apart. Ratios of birth years have no useful interpretation.
* The chosen reveal uses a multiple for 1,309 pairs at least twice as large, a percentage over the smaller value for 7,482 and a less-than-one-percent label for 209. The other 3,000 show the years in chronological order. The absolute gap remains visible. Approximate comparisons are marked, and atomic masses use only the published rounded values.

The beam gives a directional cue ranging from 4 to 11 degrees. Its angle is intentionally nonlinear. Reduced motion and Calm use the static pose. The additional comparison exists only during reveal and is included in the live announcement. The existing previous-gap bound and retained value are unchanged in purpose. No scoring, pairing, reward, timing or ticket code changed.

## Reproduce

```powershell
node --no-warnings --test tests/top.test.mjs tests/top-insight.test.mjs
$env:GAME_URL='http://127.0.0.1:8577/'
$env:ENGINE='chromium'
node --no-warnings tests/top-insight-play.mjs --before
$env:GAME_URL='http://127.0.0.1:8582/'
node --no-warnings tests/top-insight-play.mjs
$env:ENGINE='webkit'
node --no-warnings tests/top-insight-play.mjs
```

The browser test uses fresh offline guest challenges, blocking non-GET traffic. It compares stamps, values, measured angles on sampled reveals, hidden new values, actual taps, keyboard choices and saved scores against the core. Candidate coverage adds four long-name cases. Compare the same seed in the before and candidate folders under `.cache/quality/mesa/top-insight/`. Native rendering, assistive technology speech and live ranked sessions require separate checks.
