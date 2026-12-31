# Witlands · map ambience

Each file is a single quiet event for the map. All 18 are original, seeded synthesis in `audio/fields.py`. There are no recordings or musical samples in them. Filtered noise, resonances, scattering and short reflections suggest distance. The existing game scores and sky/night beds enter the private listening test only.

## Playback

Use `nextField(world, night, calm, seed, previous?)` from `src/fieldScore.ts`. Pass a fresh 32-bit integer each time and keep the last **started** event. On Calm or an invalid world it returns `undefined`. Otherwise wait `delayMs`, resolve `fieldSource(event.world, event.take)` and play once at rate 1, gain `event.level * ambienceGain`. Start the next delay on playback start. Cancel on map exit, mute, background or phase change into or out of night. Skip missed events.

| World | Takes in order, decoded milliseconds | Day level | Night level |
|---|---|---:|---:|
| 0 Cloudbreak | Bird turning away 2090 · meadow grass 1840 · dry husks 1960 | 0.17 | 0.1054 |
| 1 Petalreach | Spillway 1830 · bamboo spout 1640 · garden drops 2010 | 0.23 | 0.1426 |
| 2 Meridian | Weight descending 1710 · slack settling 1910 · short rattling slide 1570 | 0.18 | 0.1116 |
| 3 Emberfall | Venting stone 2040 · cooling rock 1790 · loose grit 1890 | 0.20 | 0.1240 |
| 4 Frostveil | Ice under strain 1990 · heavy cloth 1740 · ice shelf shifting 2120 | 0.19 | 0.1178 |
| 5 Sunken Crown | Foam across shells 2150 · rising bubbles 1770 · pebbles in backwash 1920 | 0.23 | 0.1426 |

Day uses 3–6 s for a new realm and 12–23 s between starts in the same realm. Night uses 6–10 s and 20–36 s. Night level includes the 0.62 multiplier. Cloudbreak omits its bird at night. Consecutive starts in one realm always use different takes. The scheduler stores no clock, player state or data. `durationMs` is decoded length. Some players include MP3 padding.

## Rebuild and verify

From the project root with Python 3.12, NumPy, SciPy, FFmpeg with libmp3lame and ffprobe on PATH, and Node 24 for checks. No keys, accounts or services required.

```powershell
py -3.12 -B audio/fields.py --render --reels
# Review the three takes for each realm in .cache/quality/amrudin/fields/
py -3.12 -B audio/fields.py --write
py -3.12 -B audio/fields.py
$env:FIELD_BROWSERS='1'
node --test tests/field-audio.test.mjs
```

Only `--write` copies staged files into `assets/fields/` and updates `audio/fields.json`. This requires the staged audit to match a fresh check. The default command audits deployed files and compares the manifest, including in-context measurements. Changed local map music or beds can therefore change the mix measurements even when the effects match. Keep the order, levels and durations in `src/fieldScore.ts` aligned. The browser option requires installed Playwright engines. Without it the tests check local files and scheduling only.

## Evidence · 31 December 2026

**Listening.** I auditioned all 18 decoded takes alone and over both local day and night mixes as 24 kHz mono previews. For each realm, the three starts are 0.16, 2.66 and 5.16 s into a 7.5 s reel. The dense night check includes the otherwise suppressed bird. The mixed preview used a common +9.7 dB monitoring gain. I softened the bird against the score, traded pitched icy clicks for grain, reduced the brass landing and spread the final Emberfall crackle into a less percussive wash. The bamboo and deeper bubbles tuck behind the louder score passages.

**Measurement.** Two builds yielded the same audit and SHA-256 values. The files total 421,002 bytes at 48 kHz mono, 96 kb/s. FFmpeg decoded lengths are 1.57–2.15 s. Peak sliding 200 ms K-weighted RMS spans −22.059 to −22.031 dBFS. This is a short-window matching measure. Maximum absolute DC is 0.00000653. The highest 4× interpolated peak is −6.914 dBFS.

For realm index i, `context` takes 7.5 s from 4 + 2i seconds into the stereo score and mono bed variant i modulo 3. Score gains are 0.39 and 0.225, bed gain is 0.56 × 0.68 and fields use the table × 0.68. All twelve mixes added 0.183–0.731 dB to base RMS. The highest channel peak at 4× was −15.069 dBFS. These are fixed test slices without menu effects, ducking or transitions. The measurements do not establish a worst case for the whole game.

**Playback checks.** Chromium and Firefox decoded all files to exact frame counts. This Windows WebKit lacks OfflineAudioContext. Its muted HTMLAudio players reached the end of all 18 over loopback HTTP, with reported durations up to 70 ms longer than FFmpeg. The browser checks are separate from listening. A simulated clock with AppState and playback callbacks exercised the local 17:00, 21:00, midnight, 05:00 and 08:00 boundaries. Physical devices, speaker response and the integrated live map remain unverified here.

Implementation references checked 31 December 2026 include [NumPy generators](https://numpy.org/doc/stable/reference/random/generator.html), [SciPy filter design](https://docs.scipy.org/doc/scipy/reference/generated/scipy.signal.butter.html), [polyphase resampling](https://docs.scipy.org/doc/scipy/reference/generated/scipy.signal.resample_poly.html), [FFmpeg MP3 encoding](https://ffmpeg.org/ffmpeg-codecs.html#libmp3lame), [React Native static assets](https://reactnative.dev/docs/images) and [Playwright page evaluation](https://playwright.dev/docs/evaluating).
