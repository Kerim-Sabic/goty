# To Scale calibration • 31 December 2026

**An input chosen by unit clears every sampled legacy Hard capture without inspecting the object. Sight-1 removes the leak through the start position and the track, but its small answer pool still lets a blind input beat the 42 capture gate on about a third of rounds.** Nothing here changes gameplay, the test host or activation in production.

## Reproduce

```sh
node --no-warnings --test tests/scale-calibration.test.mjs       # 5 tests, under 1 s
node --no-warnings tools/scale-calibration.mjs --out .cache/quality/<you>/scale-calibration.json   # about 36 s
```

Defaults: `--train 10000 --hold 10000 --days 3650`, on Node 24.22.1.

**Method.**
- **Rules.** Rounds are dealt and scored by the shipped plugins: `scale` (legacy) and `scalePractice` (`sight-1`). Every input passes the plugin's own `validate` (tested).
- **Pairing.** One seed deals the same piece and reference under both rules (tested), so every comparison is paired.
- **Held-out seeds.** Seeds are `seedFor('scale-cal',set,difficulty,i)`. Any strategy with a parameter picks it on the training set and is reported on the held-out set; the two sets share no seed.
- **Thresholds**, all from the repo:
  - A capture needs a score strictly above defense (`world.ts` `attack`).
  - 42 is each crew's first frontier Scale hex; 35 is `FLOOR` and 65 is `BOSS`.
  - "80+" means above 79. The 14 island goals are in `achievements.ts`.
  - XP is `10+ceil(.6×score)`. A duel goes to the higher score, and on a tie to the faster finisher.

**Strategies.**
- **Blind** (never sees the piece's size):
  - 101 fixed positions of the control.
  - The untouched start.
  - The start times a learned factor.
  - A learned position per display unit.
  - The displayed reference converted into the piece's unit, times a learned factor.
- **Not blind:**
  - A relative estimate with log-normal error of 0.15, 0.3 or 0.6 octaves. That error is an assumption, not human evidence.
  - The expert, which submits the exact size.

## Held-out results, 10,000 deals per difficulty

Each cell is the best blind strategy (a per-unit position), by its training mean.

| | Easy legacy | Easy sight-1 | Medium legacy | Medium sight-1 | Hard legacy | Hard sight-1 |
|---|---:|---:|---:|---:|---:|---:|
| Mean score | 97.7 | 28.3 | 97.6 | 28.9 | 97.7 | 28.7 |
| Expected XP per round | 68.7 | 27.1 | 68.7 | 27.5 | 68.7 | 27.4 |
| Above 42 (frontier) | 100% | 31.5% | 100% | 36.8% | 100% | 27.9% |
| Above 42, tuned for the gate | 100% | 36.1% | 100% | 36.8% | 100% | 36.9% |
| 80 or more | 100% | 13.5% | 100% | 14.2% | 100% | 23.4% |
| Exactly 100 | 59.6% | 4.4% | 58.9% | 0% | 59.1% | 4.4% |
| Island goals beaten (mean of 14) | 100% | 27.9% | 100% | 19.4% | 100% | 24.6% |

Other measurements:
- **Single positions.** One fixed position at 48% of the legacy track averages 95.5–95.6 on every difficulty. Under sight-1 the best single position (86%) averages 25–26.
- **Untouched start.** Legacy easy 63.3, medium 56.6, hard 44.0, and it beats 42 on 100%, 98.7% and 53.2% of rounds. Sight-1: 16.7 on every difficulty.
- **Honest estimates are unaffected.** A 0.3-octave estimate averages 76.0–76.5 under both rules and beats 42 on about 95%.
- **Daily**, medium, 3,650 days from 2027-01-01: legacy blind mean 97.7 with 100% above 42. Sight-1 blind mean 28.0 with 36.1% above 42 and 13.3% at 80 or more.
- **Duels**, hard, the blind input finishing first against an estimate at 0.15 / 0.3 / 0.6 octaves:
  - Legacy: blind wins 90.1% / 94.9% / 97.3%.
  - Sight-1: blind wins 15.1% / 19.9% / 31.3%. Ties are 0.7–4.7% and go to the faster finisher, here the instant blind input.

## Does the random starting tick leak anything?

None of the tested strategies found a starting tick leak.
- Within each unit, the sight-1 start's correlation with the truth (log–log) is 0.001 for cm and 0.000 for m. For legacy it is 0.938 and 0.979.
- For 2,000 seeds and all 3 units, the sight-1 start never changed with the piece (0 of 6,000 checks).
- Leaving a round's own start untouched averages 17.32. The start of another seed averages 17.55.
- The start always lies at 20–80% of the travel, so the ends of the track are never offered.

**The leak that remains is the pool.**
- cm: 17 distinct sizes, 82.3% of rounds.
- m: 3 sizes, 13.4%.
- km: 1 size (the Moon), 4.3%. A blind input scores 100 on every km round.

## Recommended activation (proposal, not active)

Proposed as `rulesFor()` and `stampFor()` in the tool, and tested.

1. **The ticket decides the rules.** A round is scored by the revision stamped on its ticket, never by the clock at scoring time.
   - An unstamped ticket is legacy forever. That covers all history, stored results, replays and archived challenge links.
   - An unknown revision is refused.
2. **Ranked switches on one whole UTC day.** From an announced `fromDay`, the issuer stamps `scaleRev:'sight-1'` on new Daily, War, raid and Duel tickets. Everyone playing that Daily, every attack of that day and both duel seats then share one rule set.
   - Stamp a duel when it is created, not when each seat starts, so a duel that crosses midnight stays on one rule set.
   - Until a day is chosen, ranked tickets stay unstamped. Only plain local Endless currently uses sight-1 by default. Server-issued Endless also needs explicit compatibility.
3. **Do not call the 42 gate fair under sight-1 yet.** Sight-1 cuts blind captures from 100% to at most 37% with no change to honest scores, which makes it a strict improvement worth activating. A later revision (sight-2) should first meet all of these on held-out Hard deals:
   - the best blind input above 42 on at most 10% of rounds;
   - 80 or more on at most 2%;
   - no unit with fewer than 5 distinct sizes.

## Not covered

- Memorization: 22 pieces repeat, so the expert's 100 can be learned.
- Real human estimation error.
- Touch precision on a device.
- The server path. This study does not authorize a ranked cutover. Check server and client compatibility, active duels and archives together before enabling a change.
