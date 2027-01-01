# Audio profile: mastering census of the shipped catalogue

Measured on 2027-01-01 with `tools/audio-profile.py` version `2027-01-01.1`. It is read only: no asset is written, no service is called and no listening is involved. This note reports measurements. Whether anything sounds right is a separate creative call.

## Run it

```
py -3.12 tools/audio-profile.py            # about 45 s, one worker
py -3.12 tools/audio-profile.py --check    # exit 1 while any defect below is open
py -3.12 -m unittest tests/audio-profile.py   # 18 tests, about 1 s
```

You need Python with NumPy and SciPy, plus `ffmpeg` and `ffprobe` on the path. Output goes to `.cache/quality/claude/audio-profile/census.json` (every metric per file, plus the defects, notes and family medians) and `census.csv`.

**What "shipped" means.** A file counts as shipped when it is required from audio code under `src/`, `App.tsx` or `index.ts`. The tool rebuilds this set on every run, so a new asset is measured once code requires it. It also lists references that are missing on disk and audio under `assets/` that no code requires. `tools/sound-audit.py` stays as the 138-file bank audit. This tool uses the same `k50` measure for short cues.

## Scope measured

248 files, 0 missing references, 0 unreferenced files under `assets/`.

| Family | Files | Format |
|---|---:|---|
| bank `assets/audio` | 138 | mp3 48 kHz mono (64 and 96 kb/s), plus 6 WAV 16-bit (`line-draws-*`, `rope-circle-*`) |
| contact `assets/contact` | 36 | mp3 48 kHz mono |
| fields `assets/fields` | 18 | mp3 48 kHz mono |
| materials (harbor, keeper, kiln, ridge, station, winter) | 48 | mp3 48 kHz mono |
| music `assets/music` | 8 | mp3 48 kHz stereo 160 kb/s |

`audio/impacts/*.ogg` is not required by any code, so it is not shipped and not measured.

## Metrics

**Loudness**
- Integrated LUFS: ITU-R BS.1770-4, K-weighting computed for the file's sample rate, 400 ms blocks, −70 LUFS absolute gate and −10 LU relative gate.
- Momentary maximum over 400 ms, and short-term maximum over 3 s.
- Loudness range (LRA) per EBU Tech 3342.
- `k50`: the loudest 50 ms of K-weighted energy.
- Effective level: the file's level plus the default-mix gain parsed from `src/sound.ts`, `src/contact.ts`, `src/fieldScore.ts` and `src/scoreEnvelope.ts`.

**Peaks:** sample peak, true peak (4× oversampling, Kaiser sinc), clipped-sample count, crest factor against active RMS, DC per channel.

**Spectrum:** centroid, 85 % and 99 % roll-off, and spectral-flux onsets per second. The onset count is a heuristic.

**Edges and noise**
- Noise floor: the 10th percentile of 20 ms frame RMS.
- Lead and tail times, to and from −60 dBFS.
- First and last sample relative to the peak, and the last 5 ms relative to active RMS.

**Stereo:** correlation, side/mid, mono fold-down power change, balance, and the share of antiphase 20 ms frames.

**Loops:** the jump at the join against the 99.9th percentile of the signal's slope, the level step compared with the loop's own interior p95, the dip at the join, and spectral similarity across it.

**Duplicates:** identical decoded PCM (SHA-256), and near duplicates by a band-normalised log-spectrum fingerprint.

**Declared durations:** durations declared in `sounds.json` and `fieldScore.ts`, compared with the decoded duration.

**Unsupported, marked per file in `unsupported` in the JSON:**
- Integrated and momentary loudness under 400 ms.
- Short-term loudness and LRA under 3 s.
- Onsets under 1 s.
- Every stereo metric for a mono file.
- Seam metrics for a file that is not looped.
- Runtime gain where no literal exists (none in this run).

**Not modelled:** random pitch, per-call strength, ducking, quiet mode and the device's output chain.

## Evidence: defects (`--check` fails on these)

| Severity | Rule | Files |
|---|---|---|
| major | Mono fold-down worse than −3 dB | `music/meridian.mp3`: fold-down −5.19 dB, correlation −0.401, 39.2 % of 20 ms frames in antiphase |
| minor | \|DC\| > 0.001 | `rope-circle-0.wav` 0.00599, `hex-under-attack-1` 0.00350, `rope-circle-2.wav` 0.00340, `music/frostveil` 0.00325, `camera-dive-0` 0.00248, `hex-under-attack-2` 0.00177, `camera-out-0` 0.00114, `camera-dive-1` 0.00107, `dial-locks-1` 0.00106, `miss-2` 0.00101 |
| minor | First sample within 30 dB of the peak (a step from silence) | `score-tick-0` −20.9 dB, `dial-turn-2` −24.8, `territory-ripple-1` −26.6, `dial-locks-2` −27.3, `button-2` −29.0, `score-tick-2` −29.2, `hand-raised-2` −29.8 |

Bank file names are short here; all of them are in `assets/audio/`.

**Clean on every file:**
- 0 clipped samples.
- No true peak above −1 dBTP (the highest is −1.45 dBTP, `rope-circle-2.wav`).
- No loop seam defect and no declared-duration mismatch over 25 ms.
- No exact duplicates and no late one-shot starts over 25 ms.

Material cues are exempt from the late-start rule. `audio/<realm>.py` places them on animation pose times, so their lead is intended.

## Evidence: notes (measured, not failing)

**Music**

| Track | Integrated LUFS | Short-term max | LRA (LU) | True peak (dBTP) | Correlation | Fold (dB) | Lead (ms) | Tail (ms) | Floor (dBFS) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| cloudbreak | −21.14 | −20.90 | 18.37 | −7.45 | 0.727 | −0.66 | 30 | 138 | −55.8 |
| emberfall | −21.55 | −17.48 | 19.85 | −11.17 | 0.148 | −2.41 | 34 | 206 | −52.5 |
| frostveil | −21.83 | −16.70 | 15.79 | −6.43 | 0.506 | −1.28 | 4 | 336 | −41.6 |
| garden-gate | −21.50 | −19.39 | 7.43 | −9.97 | 0.501 | −1.25 | 216 | 2476 | −63.2 |
| gate (1.9 s) | −22.97 | n/a | n/a | −9.99 | 0.811 | −0.44 | 216 | 36 | −70.8 |
| meridian | −21.40 | −18.87 | 8.24 | −9.27 | −0.401 | −5.19 | 34 | 194 | −67.4 |
| petalreach | −20.96 | −18.13 | 5.54 | −3.59 | 0.796 | −0.56 | 162 | 452 | −57.4 |
| sunken-crown | −21.47 | −19.43 | 6.84 | −6.82 | 0.728 | −0.71 | 33 | 260 | −52.5 |

- The integrated levels sit within 2 LU of each other (−22.97 to −20.96 LUFS).
- The LRA splits in two. Cloudbreak, emberfall and frostveil run 15.8–19.9 LU; the other five run 5.5–8.2 LU. The robust outlier rule cannot flag this, because three of eight values widen the spread. It is listed here by hand.
- Emberfall has 31.4 % antiphase frames and a fold-down of −2.41 dB, just inside the rule.

**Other notes**
- **Take spread over 3 dB** between variations of one cue:
  - bank: `vault-opens` 8.42 dB, `hex-under-attack` 3.66, `camera-dive` 3.08.
  - materials: harbor 5.02, ridge 4.68, winter 4.26, kiln 4.22, station 3.43.
- **Family outliers** (robust z > 3.5 and a material difference):
  - `rail-tick-*`: effective level about −36.2 against a contact median of −26.1. The low gain of 0.20 in `src/contact.ts` is deliberate, so this is expected.
  - `pip-curious-*`: noise floor −28.8 against −54.4. The cue never drops into a pause, so the "floor" is programme.
  - `fields/petalreach-2`: crest 19.5 dB against 15.0.
  - `ridge-3-0` and `ridge-3-1`: true peak −14.4 and −13.95 against −10.0.
  - Music leads: 216 ms on `gate` and `garden-gate`, 162 ms on `petalreach`, against a median of 34 ms.
- **Abrupt release** (the last 5 ms within 30 dB of active RMS while the last sample is low): `score-tick-1`, `hand-raised-0`, `hand-raised-1`, `dial-turn-2`, `stretching-2`.
- **Loop steps inside the loop's own range:**
  - `land-line-0`: 6.38 dB step against an interior p95 of 5.45 dB.
  - `rope-circle-0.wav`: 11.2 against 11.76.
  - `rope-circle-2.wav`: 7.52 against 10.93.
- **Near duplicates:** `ridge-0-0`/`ridge-0-1` (similarity 0.989) and `station-3-0`/`station-3-1` (0.990). Each pair is two takes of one material pose, so this is plausibly intended.
- **Mixed formats in the bank:** 64 and 96 kb/s mp3, plus 16-bit WAV.

## Proposed polish (not applied; needs a listen and production processing)

1. **Meridian mono.** The negative correlation across the whole track points to a polarity-inverted or very wide layer. On a single phone speaker, the mix loses 5 dB and whatever sits in the side channel.
   - Check the stems for a flipped layer.
   - Otherwise narrow the low and mid side. The target is correlation ≥ 0 and fold-down better than −3 dB.
2. **Fade-in on the 7 hard starts.** `audio/studio.py` `extract()` cuts at the threshold minus 134 samples and applies no fade-in. A 1–2 ms raised-cosine fade-in there fixes this and future renders.
3. **DC.** Apply a 10–20 Hz high-pass before the encode, in the same studio edit and for the two `rope-circle` WAVs. After re-encoding, all 10 should read |DC| ≤ 0.001.
4. **Music LRA.** If Cloudbreak, Emberfall and Frostveil swell more than intended under play, gentle upward compression of their quiet passages would move their LRA towards the 5.5–8.2 LU of the rest. Whether the dynamics are intended is a creative call.
5. **Music heads and tails.** Trim the 216 ms and 162 ms leads if the score should land on cue. Also check the 2.5 s tail of `garden-gate` against the 48 s rest in `src/score.ts`.
6. **Take spread.** Level-match the `vault-opens` takes to within 3 dB, and the material takes if their differences are not performance.
7. **Frostveil floor.** At −41.6 dBFS, the floor is 10–25 dB above the other scores. Listen for hiss before deciding.

## Thresholds and limits

| Threshold | Value |
|---|---|
| True peak | > −1 dBTP |
| Clipping | any sample ≥ 32767/32768 |
| DC | \|DC\| > 0.001 |
| One-shot lead | > 25 ms |
| Hard edge | first or last sample within 30 dB of the peak |
| Mono fold-down | < −3 dB |
| Declared duration | off by > 25 ms |
| Outlier | robust z > 3.5 |
| Take spread | > 3 dB |

- Each rule is a named constant at the top of the tool.
- Measurements are taken on decoded audio, so an mp3 decoder's padding and overs are included.
- Onsets, noise floor and the near-duplicate fingerprint are heuristics. Use them to point at a file, not to sign it off.
- The tests cover:
  - the published 48 kHz K-weighting coefficients;
  - the BS.1770 and EBU 3341 sine levels (−3.01 LUFS and −23.0 LUFS);
  - gating;
  - the EBU 3342 10 LU step case;
  - intersample peaks;
  - crest, DC, clipping, spectrum, onsets, floor and lead;
  - stereo correlation and fold-down;
  - seam, edge, duplicate and mono rules;
  - an end-to-end FFmpeg census of a small tree;
  - discovery and gain parsing against the real tree.
