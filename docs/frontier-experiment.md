# Frontier fairness: To Scale against the 42 gate (t123, 2026-12-31)

> **Superseded (t127, 2026-12-31):** the sight-2w figures below were measured without per-reference or jointly optimised per-position learners. Against those, three-piece boards leak 16–26%. The current trial and its calibration are in [scale-trial.md](scale-trial.md). trial-2 (five shuffled pieces, a shared 1 m staff) holds the strongest blind opponent tried to 4.6% above 42.

`node tools/frontier-experiment.mjs 6000 365` is deterministic and offline, and takes about 8 s. Tests are in `tests/frontier-experiment.test.mjs`.

Setup:
- Medium difficulty, as `attackTicket` deals it.
- 6,000 held-out rounds per version; blind parameters are fitted on a separate 6,000.
- Boards are made of distinct pieces. A k-piece board is one capture attempt and earns one round of XP, `10+ceil(.6·score)`.
- Capture needs a score above 42 (`world.ts attack`). Every crew's first frontier is a Scale hex at 42 (`world.ts:125`).
- Blind strategies come from `tools/scale-calibration.mjs` and never see the piece's size.
- Honest players are a log-normal error model, an assumption rather than human data, in octaves: skilled .15, typical .3, rough .6.

## Results (held-out)

| Version, board | Best blind | Blind >42 | Blind 80+ | Blind XP | Blind beats skilled / typical | Typical >42 | Typical XP | Rough >42 |
|---|---|---|---|---|---|---|---|---|
| legacy, 1 | unitConstant | 100% | 100% | 68.7 | 90.3% / 94.3% | 94.6% | 56.2 | 68.8% |
| sight-1, 1 | position | 31.7% | 18.4% | 25.3 | 16.3% / 19.3% | 94.5% | 56.1 | 66.6% |
| sight-1, median of 5 | position | 16.4% | 2.1% | 15.9 | 2.0% / 3.9% | 100% | 57.6 | 80.8% |
| sight-2u (unit hidden), 1 | referenceAware | 29.1% | 13.1% | 26.1 | 7.4% / 14.3% | 94.6% | 56.1 | 66.7% |
| sight-2w (unit hidden + wide reference), 1 | position | 18.1% | 13.5% | 21.6 | 9.4% / 12.0% | 94.6% | 56.1 | 66.7% |
| sight-2w, mean of 4 | position | 7.9% | 0% | 21.8 | 0% / 0.1% | 100% | 56.2 | 78.9% |
| **sight-2w, median of 3** | referenceAware | **7.4%** | **1.3%** | 14.2 | 0.5% / 1.6% | 99.2% | 57.2 | 74.8% |
| sight-2w, median of 5 | referenceAware | 2.7% | 0.1% | 12.1 | 0% / 0.2% | 100% | 57.6 | 80.9% |

The bar from t108 is: best blind above 42 on at most 10% of boards, and 80+ on at most 2%.
- Legacy, sight-1, the sight-1w ablation and sight-2u fail it at every size tried.
- sight-2w first passes with a median of 3, or a mean of 4.

## What each change does
- **Hiding the unit** removes the per-unit constant. The km pool has 1 size (the Moon) and m has 3.
  On its own it helps little: the best blind strategy becomes the displayed reference × a constant (`referenceAware`, 29.1%), because pairing keeps the true size within 0.4–3.35× of the reference (`scale.ts pairable`).
- **A wide reference** (any piece within 12×) only works together with the hidden unit. sight-1w, the same wide reference with the unit shown, is no better than sight-1.
- **Several pieces, scored by the median**, beat the mean. With 2–3 pieces, one lucky blind hit lifts the mean above 42 (mean of 2: 26.3%, worse than a single piece's 18.1%). The median needs most pieces right.
  No universal penalty: typical honest capture rises 94.6% → 99.2% and rough 66.7% → 74.8%, because variance drops.

## Other games at 42
Bracketed from `tools/skill-lab.mjs` daily quantiles (365 days); that tool returns no raw scores.
- Random and fixed play are at or below 10% above 42 everywhere except two games:
  - Scale (legacy daily: fixed mean 95.8);
  - **Perfect**: fixed mean 69.0, p10 44, so at least 90% above 42. Perfect has a blind risk comparable to legacy Scale; it is a separate issue.
- Experts are at or above 90% above 42, except Top That (median 50) and Nobody (median 59).

## Recommended next Scale revision (proposal; nothing changed)
1. **Hide the unit:** one absolute range, 0.05 m – 6,400 km. Accept the entered length, show it in cm, m or km chosen from that length, and use a 3-significant-digit lattice.
2. **Draw the reference from any piece within 12×**, not 0.4–3.35×.
3. **A frontier board is 3 distinct pieces** scored by the median, as one attempt.
4. **Content:** add sizes so every piece has a neighbour within 12×. The Moon has none. Aim for ≥5 sizes per range band. Today there are 22 pieces, with 17 cm, 3 m and 1 km sizes.

This would be `sight-2`: a new stamp under `scaleRevision.ts`, while legacy and sight-1 keep replaying unchanged.

Open:
- The honest error model is not human evidence.
- A far reference may make real estimates harder than modelled; this needs a playtest.
- Board time is about 3× a single round.
