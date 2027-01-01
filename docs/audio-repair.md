# Audio repair candidates: 17 DC-offset and hard-start files

Measured on 2027-01-01 with `audio/repair.py` version `2027-01-01.2`. `audio/repair.py` itself never writes a shipped file. Meridian is excluded.

## Run it

```
python -B audio/repair.py                      # about 10 s, one ffmpeg at a time
python -B audio/repair.py --only frostveil
python -B -m unittest tests/audio-repair.py -v # 25 tests
```

Use Python 3.12 (`py -3.12` on Windows). The [QA prerequisites](environment.md#qa-prerequisites) list NumPy, SciPy and FFmpeg.

### With and without the private masters

The studio takes (`.cache/audio-final/proc`) and the score master (`../../outputs/score`) are private and never in Git. `PrivateInputs` counts what the tests need and classifies it:

| Masters present | Result |
| --- | --- |
| None (a clean checkout) | 13 tests run from Git alone. The 12 master comparisons skip with a reason that gives the counts, e.g. `private masters absent: 0 of 101 studio takes …, 0 of 1 score master …`. |
| All 101 takes and the score master, matching the pinned digests | All 25 run, including the 17 candidates rendered twice and the 96 one-shot rebuilds. |
| Some but not all | `PrivateInputs` fails and names the missing files. The comparisons are not run. |
| All, but one differs from the pins | `PrivateInputs` fails with the digest that differs. The rebuilds still run and name every file that no longer reproduces. |

From Git alone the tests check:
- the shipped SHA-256 of the 9 integrated fixes and of Frostveil against `audio/score.json`;
- the manifest's 138 rows, sizes, bitrates, rules and sample counts;
- the builder's offset filter against SciPy, and that its rule is keyed to the two approved masters;
- the repair filters;
- the take mapping, and that the score recipe parses;
- two synthetic end-to-end builds;
- the classifier itself, on synthetic absent, partial, complete and changed trees.

The pins are one SHA-256 over `<take name> <sha256>` lines in manifest order (`b9c9886f…`, 101 takes) plus the score master (`568408af…`). Update them in `tests/audio-repair.py` only after deliberately replacing a master.

Measured on 2027-01-01 (Windows, Python 3.12.10, NumPy 2.5.5, SciPy 1.18.1, FFmpeg 9.1). The byte-for-byte rebuilds were checked only with this FFmpeg build:
- Full tree with masters: 25 passed in 53.7 s (55 s wall).
- Clean scratch snapshot from `git archive HEAD` with no `.cache` and no `outputs`: 13 passed and 12 skipped in 2.2 s.
- The same snapshot with one synthetic take added: failed as partial, `missing 101 of 102`.

Output goes to `.cache/quality/claude/repair/`, and the tool refuses any folder outside `.cache/quality/claude/`:
- Candidates, under their shipped paths and names: `assets/audio/…` and `assets/music/frostveil.mp3`.
- `report.json`: every metric, original against candidate.
- `audition.wav` and `audition.md` (the cue sheet).
- `work/`: intermediates, overwritten on each run.

Options:
- `--input-root` reads another checkout with the same layout.
- `--score-masters` points to the score WAVs (default `../../outputs/score`).

## Status (2027-01-01)

| Class | Decision | State |
|---|---|---|
| A, 7 hard starts | approved after a listen | **Integrated.** The rule lives in the bank builder, and the 7 files and their manifest entries have been replaced. |
| A, frostveil | approved | **Integrated by the music owner.** The shipped file is `a84d93f8…`, the approved render. `audio/repair.py` reports `integrated` after the fix and `pending` before it. |
| A, hex-under-attack-1 and -2 | steady offset confirmed by the 0 Hz line test (21.7 and 23.0 dB) | **Integrated.** The bank builder now removes the offset for these two exact masters. Audition below. |
| B (camera-out-0, dial-locks-1, miss-2) and C | not approved | Candidates only. Shipped files unchanged. Their means are infrasonic programme, not offsets (`docs/audio-profile.md`). |

**Builder rule.** `audio/build_bank.py` `_encode_one_shot` encodes every mp3 one-shot at 96 kb/s as before. It then decodes the result, and if the first sample is within 30 dB of the peak (`PRE_ECHO_EDGE_DB = -30`), it encodes the same master again at 128 kb/s. The manifest records `bitrate_kbps: 128` and `encode_rule: "pre-echo 96->128 kb/s"`.

I ran the rule over all 99 bank one-shot masters. It fired on exactly the 7 approved files, and each output is byte-identical to the approved candidate. Of the other 92:
- 89 came out byte-identical to the shipped files.
- The 3 cloud-clears files match too, built from their separate rebuild takes. The test excludes them, because their masters are not in `.cache/audio-final`.

**Installed files** (SHA-256, first 12 hex digits; the full values are in `tests/audio-repair.py`):

| File | Before (96 kb/s) | After (128 kb/s) | Bytes |
|---|---|---|---|
| button-2.mp3 | cf3a6bda37fc | 1aff82c61f54 | 2349 → 3117 |
| dial-locks-2.mp3 | 659f836cfb44 | 337df435e158 | 4365 → 5805 |
| dial-turn-2.mp3 | 528c2693d680 | 407457356e96 | 2061 → 2733 |
| hand-raised-2.mp3 | 9a765e19de3c | 05ffc1bfb72c | 2925 → 3885 |
| score-tick-0.mp3 | 4a2c3d9790f7 | 5eac1d9b1edc | 2061 → 2733 |
| score-tick-2.mp3 | 1e2e8ba80baa | 484b5264298e | 1773 → 2349 |
| territory-ripple-1.mp3 | fb32372bb69b | 109c1c58cdda | 5229 → 6957 |

**Manifest.** `audio/manifest.json` changed only in those 7 `selected` entries (`bitrate_kbps`, `bytes`, `metrics` from the builder's own `measure_audio`, `encode_rule`) and in `total_bytes` (10,059,624 → 10,066,440). Sample counts are unchanged. File names, bank IDs and `src/bank.ts` are unchanged.

**Repair tool.** For these 7, `audio/repair.py` now compares the shipped file against the 96 kb/s release rebuilt from the same master. It reports the status `integrated` when the shipped file equals the candidate.

**Offset removal (hex-under-attack-1 and -2).** `audio/build_bank.py` `_deliver_one_shot` runs before the one-shot encode. If the SHA-256 of the studio master is listed in `OFFSET_FIX`, it applies `_remove_offset` with the listed cutoff:
- The filter is a second-order Butterworth high-pass at 5 Hz, run forward and backward with a second of zero padding, in pure Python. It matches `scipy.signal.sosfiltfilt` to within 2.5e-12.
- The correction fades in and out over 10 ms, so the first and last samples stay the master's (0.0).
- The result is written at the masters' own 16-bit scale (× 32768), so the gain is unchanged. It is then encoded at 96 kb/s as before.
- The listed hashes are take 0 (`0af0d668…`, variation 1) and take 2 (`b11ad261…`, variation 2). A rebuilt or reselected take is never filtered by accident.
- The manifest marks both files with `encode_rule: "offset removal 5 Hz"`. Only their `metrics` changed: `bytes` stay 18,765 and `total_bytes` stays 10,066,440.

| | hex-under-attack-1 | hex-under-attack-2 |
|---|---|---|
| SHA-256 before → after | `abd30398a6d6…` → `08dc82d5953e…` | `cfddc660edfe…` → `f0b371dee8b9…` |
| Raw mean | 0.003503 → −0.000008 | 0.001774 → −0.000002 |
| 0 Hz line | 21.7 → −28.6 dB | 23.0 → −33.0 dB |
| Integrated / k50 | −18.47 / −14.93, unchanged | −18.28 / −14.31, unchanged |
| Sample and true peak | −11.00 → −10.46 dB | −10.95 → −10.64 dB |
| Crest | 7.42 → 7.97 dB | 7.45 → 7.77 dB |
| Centroid | 392 → 395 Hz | 360 → 361 Hz |
| Change above 20 Hz (filtered master against master) | −92.3 dB | −97.0 dB |
| Impact peak sample | unchanged | unchanged |
| Samples / bytes | 71,587 / 18,765, unchanged | 71,680 / 18,765, unchanged |
| SNR to master after the codec | 26.0 → 26.0 dB | 26.0 → 26.0 dB |

Everything above 20 Hz stays the same to better than −90 dB: the impact, its timing and its level are untouched. The peak rises by 0.3–0.5 dB because the offset, which is mostly a slow positive lean under the hit, no longer biases the waveform. Both peaks stay 10 dB under the −1 dBTP limit. On the census rules, `DC offset` is cleared and no new rule fires.

**Frostveil recipe (for the music master owner).**
1. Read `music-35.3s-07e85a03eab2.wav` (SHA-256 `568408af2878…`; 16-bit stereo 48 kHz, DC 0.000194 and 0.000275).
2. Apply a second-order Butterworth high-pass at 5 Hz to each channel, zero phase: `scipy.signal.sosfiltfilt` with `padtype="odd"` and `padlen=min(len-1, 3*48000)`.
3. Write the result as 32-bit float WAV.
4. Run the unchanged `audio/score.mjs` chain: `volume=22.5dB,afade=t=in:d=0.035,afade=t=out:st=32.10:d=3.14`, `-map_metadata -1 -ar 48000 -codec:a libmp3lame -b:a 160k`.
5. Check the result with FFmpeg 9.1:
   - SHA-256 is `a84d93f8ee80e4381a4c0ce6efa99373c4d4659b5f664a13524f1a88ec07b020`;
   - DC is ≤ 0.00001 per channel, integrated −21.82 LUFS, LRA 15.78 LU, true peak −6.38 dBTP;
   - the sample count is 1,694,400, as before.

The same recipe, with the unchanged master, reproduces the current shipped file byte for byte (`be4dc394…`). `python -B audio/repair.py --only frostveil` produces it in scratch.

## Source masters (proven, not assumed)

**Bank files.** The master is `.cache/audio-final/proc/<cue>-take<k>.wav`. The take number `k` comes from `audio/manifest.json` `selected[].take_idx` and does not always equal the shipped variation: `dial-turn-2` comes from take 1.

**Frostveil.** The master is `../../outputs/score/music-35.3s-07e85a03eab2.wav`. The render chain is in `audio/score.mjs`: +22.5 dB gain, fades, then 160 kb/s.

**Proof.** The tool re-encodes every unchanged master with its original recipe. All 16 mp3 files came out byte-identical to the shipped files, and the two WAVs are sample-identical. Every candidate is therefore one controlled change away from what ships. Without a master, the tool falls back to the decoded shipped file and marks it `transcode`.

## What the defects really are

**Hard starts (7).** Every master starts at exactly 0.0 and rises smoothly: its first 0.5 ms peaks 21–46 dB below the cue's peak. The step onto the first decoded sample comes from 96 kb/s MP3 pre-echo, not from the studio edit. A fade-in does not fix it reliably. Across 1, 2, 3 and 5 ms fades, the first decoded sample moved unpredictably; dial-turn-2 was worse after 1 ms, at −20.3 dB. The repair leaves the master untouched and only changes the encode to 128 kb/s.

**Frostveil DC.** This is a true, nearly constant offset in the master: 0.00019 and 0.00027 per channel, steady across the track. The +22.5 dB render gain raises it to 0.0023 and 0.0032. The repair is a 5 Hz zero-phase high-pass on the master, then the unchanged render chain.

**Bank "DC" (9).** This is not an offset. The local mean swings by up to ±0.06, and the file mean is what remains of infrasonic content. The repair is a 10 Hz zero-phase high-pass:
- For one-shots, the correction is tapered to zero over 10 ms at each edge, so the first and last samples equal the master's.
- For loops, the filter runs on the loop as a circle, so the join needs no taper.

## Results (decoded candidate against decoded shipped file)

| Class | File | Repair | DC | First sample vs peak (dB) | Level Δ (dB) | True peak (dBTP) | Bytes |
|---|---|---|---|---|---:|---|---|
| A | button-2 | 128 kb/s | — | −29.0 → −40.6 | +0.06 | −3.90 → −3.97 | 2349 → 3117 |
| A | dial-locks-2 | 128 kb/s | — | −27.3 → −37.1 | 0.00 | −7.04 → −7.89 | 4365 → 5805 |
| A | dial-turn-2 | 128 kb/s | — | −24.8 → −32.7 | +0.24 | −2.94 → −3.44 | 2061 → 2733 |
| A | hand-raised-2 | 128 kb/s | — | −29.8 → −48.2 | −0.02 | −10.60 → −10.40 | 2925 → 3885 |
| A | score-tick-0 | 128 kb/s | — | −20.9 → −35.3 | +0.13 | −5.28 → −5.95 | 2061 → 2733 |
| A | score-tick-2 | 128 kb/s | — | −29.2 → −52.0 | −0.16 | −2.49 → −2.13 | 1773 → 2349 |
| A | territory-ripple-1 | 128 kb/s | — | −26.6 → −45.1 | +0.11 | −6.06 → −5.90 | 5229 → 6957 |
| A | music/frostveil | 5 Hz HP | 0.0023/0.0032 → 0.000002/0.0 | — | +0.01 LU | −6.43 → −6.38 | same |
| B | camera-out-0 | 10 Hz HP | −0.00114 → −0.00005 | — | −0.03 | −8.60 → −8.62 | same |
| B | dial-locks-1 | 10 Hz HP | 0.00106 → 0.00024 | — | −0.01 | −6.07 → −6.17 | same |
| A | hex-under-attack-1 | 5 Hz HP (integrated) | 0.00350 → −0.000008 | — | 0.00 | −11.00 → −10.46 | same |
| A | hex-under-attack-2 | 5 Hz HP (integrated) | 0.00177 → −0.000002 | — | 0.00 | −10.95 → −10.64 | same |
| B | miss-2 | 10 Hz HP | 0.00101 → 0.00040 | — | −0.01 | −7.77 → −7.76 | same |
| C | camera-dive-0 | 10 Hz HP | 0.00248 → −0.00025 | — | −0.02 | −5.78 → −5.93 | same |
| C | camera-dive-1 | 10 Hz HP | −0.00107 → 0.00013 | — | +0.01 | −8.34 → −9.05 | same |
| C | rope-circle-0.wav | 10 Hz circular HP | 0.00599 → 0.0 | loop start −238 → −63.9 | −0.01 | **−1.46 → −0.79** | 144078 → 144044 |
| C | rope-circle-2.wav | 10 Hz circular HP | 0.00340 → 0.0 | **loop start −238 → −27.2** | 0.00 | −1.45 → −1.05 | 144078 → 144044 |

**How the columns are measured**
- Level is integrated LUFS for files of 1.5 s or longer, otherwise peak-50 ms K-weighted dB (`k50`).
- The sample count is identical for all 17, and so are format, channels and rate (mp3 or 16-bit WAV, 48 kHz).
- The WAVs are 34 bytes smaller only because the original header carried a metadata chunk.

**Fidelity to the master.** On the 7 hard-start files, SNR to the master rises from 9.5–24.1 dB to 12.8–25.6 dB, an improvement of 1.2–4.4 dB each. The bright ticks stay lossy at any MP3 rate. On class B, SNR to the filtered target is unchanged: the codec noise is the same as before.

**Census rules** (the rules of `tools/audio-profile.py`, applied to each file):
- Classes A and B clear their defect, and no rule fires on a candidate that did not fire on the original.
- dial-turn-2 also loses its "abrupt release" note.

**Clicks.** For classes A and B, the edges against silence are unchanged or lower. The largest sample-to-sample step stays within −0.6 to +1.03 dB of the original's. In these bright cues that step is programme, so the edges are the meaningful check.

## Risk, and what should stay outside release

**A, recommended.**
- The hard-start candidates leave the signal untouched and change only the codec rate: 7 files, +5.0 KB in total.
- Frostveil changes nothing but a sub-5 Hz offset. Integrated loudness, LRA (15.79 → 15.78) and short-term maximum are unchanged to within 0.01.

**B, optional, low risk** (camera-out-0, dial-locks-1, miss-2). Under 1 % of each file's energy lies below 20 Hz, and the level is unchanged. None of this is audible by measurement. It is not worth a release on its own.

**C, risky. Keep the originals unless a listen says otherwise.**
- camera-dive-0 and camera-dive-1 carry 3 % and 12.5 % of their energy below 20 Hz, and 26 % and 38 % below 40 Hz. The filter is a real change to the waveform (null −21.3 and −10.8 dB).
- rope-circle-0 carries 30 % below 20 Hz. After the filter its true peak rises to −0.79 dBTP, which breaks the −1 dBTP rule.
- rope-circle-2 now starts and stops with a step 27.2 dB below peak.
- The loop DC is harmless on playback. The measured cost of removing it is larger than the defect.

## Audition

**Focused hex-under-attack audition.** `.cache/quality/claude/repair-hex/audition.wav` is 10.1 s, 48 kHz stereo 24-bit, with no gain needed (0.000 dB):

| Start (s) | Version |
|---:|---|
| 0.500 | hex-under-attack-1, before |
| 2.591 | hex-under-attack-1, after |
| 5.283 | hex-under-attack-2, before |
| 7.376 | hex-under-attack-2, after |

Generate it with `python -B audio/repair.py --only hex-under-attack-1 hex-under-attack-2 --out .cache/quality/claude/repair-hex`.

**Full audition of all 17.** `.cache/quality/claude/repair/audition.wav`, as follows. For an integrated file, "original" is the pre-fix release rebuilt from the same master.

`audition.wav` is 82.2 s of 48 kHz stereo 24-bit, peaking at −0.8 dBFS.
- Each repair plays the original, then the candidate, in the order A, B, C.
- The candidate is gain-matched to the original's level measure; the gains range from −0.24 to +0.16 dB.
- Loops play 3 cycles. Frostveil plays its first 10 s, with a 50 ms audition-only fade.
- `audition.md` lists every start in seconds and samples. Some anchors: button-2 at 0.500 and 1.241 s, frostveil at 15.643 and 26.243 s, camera-out-0 at 37.443 s, camera-dive-0 at 54.821 s, rope-circle-2 at 71.354 and 76.454 s.

## Limits

- Nothing here is a listening judgement.
- Level and peak figures come from decoded audio (FFmpeg 9.1, libmp3lame).
- A browser or device decoder that ignores the LAME gapless header would shift every MP3 by the encoder delay, originals and candidates alike.
- The candidates rely on the current masters. A new studio build would need a new run.
- The pre-echo fix applies to these 7 files only. A build at 96 kb/s reintroduces it.
