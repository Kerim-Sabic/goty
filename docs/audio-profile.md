# Audio profile: mastering census of the shipped catalogue

Measured on 2027-01-01 with `tools/audio-profile.py` version `2027-01-01.1`, and re-measured the same day after the 7 approved pre-echo fixes were installed (see "Update" below). It is read only: no asset is written, no service is called and no listening is involved. This note reports measurements. Whether anything sounds right is a separate creative call.

## Integrated pass on 1 January

The 298-file release inventory passed `python -B tools/audio-profile.py --check` following the [targeted repairs](audio-repair.md) and [new music](score-suites.md). It contains 138 bank files, 69 contacts, 48 wardrobe sounds, 18 field recordings, 12 place sounds and 13 music files. No missing or unused references. The figures below describe earlier snapshots. Four abrupt releases and three near-duplicate comparisons remain listening notes.

The release test now verifies the music inventory against the exact file names and SHA-256 values recorded in the three music manifests. An earlier eight-track count no longer represented the release. All 55 checks across the profile, repair, mastering and suite tests passed with the private inputs present.

Meridian lost 5.19 dB in mono. The strongest cancelling region sat near 494 Hz with cross-channel phase about −146°. A global width reduction kept the imbalance between the pluck and its reply. The selected pair of [smooth band-limited phase rotations](../audio/score_dsp.py) adjusts both channels symmetrically around that region and its upper partial. The pre-encode tests compared 80°, 108° and 132°. The middle setting preserves more width than 132° while improving the mono reply. After encoding, correlation rose to 0.639 and fold loss was 0.893 dB. Loudness stayed at −21.4 LUFS. The separate Frostveil filter reduced each channel mean below 0.00001.

Use `node audio/score.mjs <master-directory> --stage` for a private audition and `py -3.12 tests/score-master.py` to check the shipped mixes. Rebuilding needs NumPy, SciPy, FFmpeg and the matching private source masters.

## Run it

```
py -3.12 tools/audio-profile.py            # about 45 s, one worker
py -3.12 tools/audio-profile.py --check    # exit 1 while any defect below is open
py -3.12 -m unittest tests/audio-profile.py   # 26 tests, about 3 s
```

You need Python with NumPy and SciPy, plus `ffmpeg` and `ffprobe` on the path. Output goes to `.cache/quality/claude/audio-profile/census.json` (every metric per file, plus the defects, notes and family medians) and `census.csv`.

**What "shipped" means.** A file counts as shipped when it is required from audio code under `src/`, `App.tsx` or `index.ts`. The tool rebuilds this set on every run, so a new asset is measured once code requires it. It also lists references that are missing on disk and audio under `assets/` that no code requires. `tools/sound-audit.py` stays as the 138-file bank audit. This tool uses the same `k50` measure for short cues.

## Scope measured

248 files, 0 missing references, 0 unreferenced files under `assets/`.

| Family | Files | Format |
|---|---:|---|
| bank `assets/audio` | 138 | mp3 48 kHz mono (64, 96 and, for 7 one-shots, 128 kb/s), plus 6 WAV 16-bit (`line-draws-*`, `rope-circle-*`) |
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

**Peaks:** sample peak, true peak (4× oversampling, Kaiser sinc), clipped-sample count, crest factor against active RMS.

**DC (version `2027-01-01.2`)**
- `dc` is the raw mean per channel. It is always kept, unchanged.
- `dcLineDb` is the 0 Hz bin of an unwindowed periodogram of the whole file, in dB over the median of its bins in (0, 20] Hz. A steady offset is a spectral line there. A mean produced by infrasonic programme sits inside that low continuum.
- `subsonicPct` is the share of non-DC energy in (0, 20] Hz.
- A file shorter than 150 ms has fewer than 3 such bins, so its line test is marked unsupported and the raw rule applies.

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

## Update after the approved repairs (2027-01-01)

- **Hard starts: fixed.** All 7 now pass, and the census reports 0 hard starts. The cause was not the `audio/studio.py` cut. Every master in `.cache/audio-final/proc` starts at exactly 0.0, and the 96 kb/s MP3 encode pulled the attack onto the first decoded sample (pre-echo). The bank builder now re-encodes such one-shots from the unchanged master at 128 kb/s (`audio/build_bank.py`, `PRE_ECHO_EDGE_DB`). The evidence and the old and new hashes are in `docs/audio-repair.md`. Item 2 of the proposed polish below is superseded: fades on the master do not survive the encode.
- **DC: now tested as a signal, not only as a mean.** The old rule flagged any |mean| > 0.001. The new rule still requires that, and a file stays a defect when any of these holds:
  - its 0 Hz line is at least 10 dB over the 0–20 Hz continuum;
  - the line test is unsupported (shorter than 150 ms);
  - |mean| > 0.01, whatever the cause.

  Otherwise it becomes the review note `mean from infrasonic content`, with its raw mean, line and subsonic share. Separately, a `subsonic energy` note lists files with more than 5 % of their non-DC energy below 20 Hz.

  Measured on the 10 files that the old rule flagged:

| File | Raw mean | 0 Hz line (dB) | Below 20 Hz (%) | Now |
|---|---:|---:|---:|---|
| music/frostveil (channel 1) | 0.00325 | 46.6 | 0.07 | DC offset |
| hex-under-attack-2 | 0.00177 | 23.0 | 0.16 | DC offset |
| hex-under-attack-1 | 0.00350 | 21.7 | 0.26 | DC offset |
| dial-locks-1 | 0.00106 | −0.4 | 0.16 | infrasonic note |
| camera-dive-0 | 0.00248 | −1.8 | 2.91 | infrasonic note |
| camera-out-0 | −0.00114 | −2.1 | 0.91 | infrasonic note |
| miss-2 | 0.00101 | −3.3 | 0.15 | infrasonic note |
| rope-circle-0.wav | 0.00599 | −3.7 | 31.27 | infrasonic note + subsonic energy |
| rope-circle-2.wav | 0.00340 | −5.2 | 10.01 | infrasonic note + subsonic energy |
| camera-dive-1 | −0.00107 | −15.4 | 12.51 | infrasonic note + subsonic energy |

  - There is a gap from −0.4 to 21.7 dB between the two groups, so the 10 dB threshold is not close to any current file.
  - The check also found something the earlier reading missed: hex-under-attack-1 and -2 carry a real offset. Their bodies lean positive throughout. It is not infrasonic content.
  - For a signal without a line, with roughly exponential periodogram bins, the odds of the 0 Hz bin exceeding 10× the median are about 2⁻¹⁰.
  - Other `subsonic energy` notes: rope-circle-1 20.5 %, rope-breaks-0 13.8 %, hex-flips-0 9.5 %, camera-dive-2 7.9 %, wall-falls-2 7.6 %, and cloud-clears-0/1/2 5.1–5.7 %.
  - Repairs are not applied here: Frostveil is with the music master owner, and the 9 bank candidates are in `docs/audio-repair.md`.
- The defect table below is the original census, kept as measured. The pre-repair run reported `DC offset` 3 and `mono compatibility` 1 as defects. Its notes include `mean from infrasonic content` 7, `subsonic energy` 11 and `abrupt release` 4 (dial-turn-2 cleared).

## Evidence: defects (`--check` fails on these)

| Severity | Rule | Files |
|---|---|---|
| major | Mono fold-down worse than −3 dB | `music/meridian.mp3`: fold-down −5.19 dB, correlation −0.401, 39.2 % of 20 ms frames in antiphase |
| minor (old rule; see Update) | \|DC\| > 0.001 | `rope-circle-0.wav` 0.00599, `hex-under-attack-1` 0.00350, `rope-circle-2.wav` 0.00340, `music/frostveil` 0.00325, `camera-dive-0` 0.00248, `hex-under-attack-2` 0.00177, `camera-out-0` 0.00114, `camera-dive-1` 0.00107, `dial-locks-1` 0.00106, `miss-2` 0.00101 |
| minor, fixed since | First sample within 30 dB of the peak (a step from silence) | `score-tick-0` −20.9 dB, `dial-turn-2` −24.8, `territory-ripple-1` −26.6, `dial-locks-2` −27.3, `button-2` −29.0, `score-tick-2` −29.2, `hand-raised-2` −29.8 |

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
- **Abrupt release** (the last 5 ms within 30 dB of active RMS while the last sample is low): `score-tick-1`, `hand-raised-0`, `hand-raised-1`, `dial-turn-2`, `stretching-2`. dial-turn-2 cleared after its 128 kb/s re-encode.
- **Loop steps inside the loop's own range:**
  - `land-line-0`: 6.38 dB step against an interior p95 of 5.45 dB.
  - `rope-circle-0.wav`: 11.2 against 11.76.
  - `rope-circle-2.wav`: 7.52 against 10.93.
- **Near duplicates:** `ridge-0-0`/`ridge-0-1` (similarity 0.989) and `station-3-0`/`station-3-1` (0.990). Each pair is two takes of one material pose, so this is plausibly intended.
- **Mixed formats in the bank:** 64, 96 and 128 kb/s mp3, plus 16-bit WAV.

## Proposed polish (not applied; needs a listen and production processing)

1. **Meridian mono.** The negative correlation across the whole track points to a polarity-inverted or very wide layer. On a single phone speaker, the mix loses 5 dB and whatever sits in the side channel.
   - Check the stems for a flipped layer.
   - Otherwise narrow the low and mid side. The target is correlation ≥ 0 and fold-down better than −3 dB.
2. **Hard starts: done differently.** The masters already rise from 0.0. The fault was MP3 pre-echo, and it is fixed in the bank builder's encode step (128 kb/s for the 7 affected one-shots), not by a fade.
3. **DC.** Frostveil: a 5 Hz high-pass on the master before its render (recipe in `docs/audio-repair.md`). For the 9 bank files, a 10 Hz subsonic filter exists as a candidate only. On camera-dive and rope-circle its cost is larger than the defect: rope-circle-0 would exceed −1 dBTP.
4. **Music LRA.** If Cloudbreak, Emberfall and Frostveil swell more than intended under play, gentle upward compression of their quiet passages would move their LRA towards the 5.5–8.2 LU of the rest. Whether the dynamics are intended is a creative call.
5. **Music heads and tails.** Trim the 216 ms and 162 ms leads if the score should land on cue. Also check the 2.5 s tail of `garden-gate` against the 48 s rest in `src/score.ts`.
6. **Take spread.** Level-match the `vault-opens` takes to within 3 dB, and the material takes if their differences are not performance.
7. **Frostveil floor.** At −41.6 dBFS, the floor is 10–25 dB above the other scores. Listen for hiss before deciding.

## Thresholds and limits

| Threshold | Value |
|---|---|
| True peak | > −1 dBTP |
| Clipping | any sample ≥ 32767/32768 |
| DC | \|mean\| > 0.001 and (0 Hz line ≥ 10 dB, or file < 150 ms, or \|mean\| > 0.01) |
| Subsonic note | > 5 % of non-DC energy below 20 Hz |
| One-shot lead | > 25 ms |
| Hard edge | first or last sample within 30 dB of the peak |
| Mono fold-down | < −3 dB |
| Declared duration | off by > 25 ms |
| Outlier | robust z > 3.5 |
| Take spread | > 3 dB |

- Each rule is a named constant at the top of the tool.
- Measurements are taken on decoded audio, so an mp3 decoder's padding and overs are included.
- Onsets, noise floor and the near-duplicate fingerprint are heuristics. Use them to point at a file, not to sign it off.
- **DC limit.** An offset smaller than strong infrasonic swings cannot be separated from them in a short file. Measured on synthetic cues with ±0.05 swings at 3–13 Hz:
  - an offset of 0.004 is detected at 5 s (line 29.1 dB) but not at 0.3–1.5 s;
  - an offset of 0.01 is detected from 0.53 s upward.
  Such files are still listed as `mean from infrasonic content`, and a mean above 0.01 is always a defect. A clean offset of 0.003 reads 35–60 dB at 0.3–5 s.
- The tests cover:
  - the published 48 kHz K-weighting coefficients;
  - the BS.1770 and EBU 3341 sine levels (−3.01 LUFS and −23.0 LUFS);
  - gating;
  - the EBU 3342 10 LU step case;
  - intersample peaks;
  - crest, DC, clipping, spectrum, onsets, floor and lead;
  - the DC line rule: steady offsets (in one-shots, loops and one stereo channel), the short-file fallback, offsets under infrasonic programme, the hard cap, the infrasonic and subsonic notes, and the unchanged thresholds;
  - stereo correlation and fold-down;
  - seam, edge, duplicate and mono rules;
  - an end-to-end FFmpeg census of a small tree;
  - discovery and gain parsing against the real tree.
