# Witlands sound desk · 31 December 2026

The bank contains 46 cues, three takes each. Only four delivered recordings changed. All keys, filenames and formats are intact. The 138 files total 10,059,624 bytes. This pass covers effects and ambient recordings only.

## Open the desk

From the game root on the studio workstation, run these commands with the existing FFmpeg, Python 3.12, NumPy, SciPy and Playwright installations.

```powershell
py -3.12 -B tools/sound-audit.py --reels
py -3.12 -B audio/verify_bank.py
node tests/sound-audit.mjs
```

Open `.cache/quality/sound-desk/sound-desk.html` directly. This single file embeds the shipped MP3s and WAVs. It can travel alone. Keep it local. The source HTML under tools is a template. Omit `--reels` to skip the optional listening copies.

- Search for a cue, select a take or press 1, 2 or 3. Keys work outside text fields. Solo uses the selected file and the level slider. The envelope is scaled individually. Use the meter numbers for cross-file comparisons.
- **1 → 2 → 3** schedules the entire family with 210 ms gaps. **6 taps** rotates one-shots every 150 ms starting at the selected take, attenuated by 12 dB to allow overlap. **Loop** repeats one buffer. **Hear join** plays up to 800 ms on each side with 12 ms fades at the outer cuts. Speed changes pitch. Escape stops.
- The waveform follows the sounding take. Notes always belong to the selected button. Explicitly choose Keep or Needs work. Playback never marks a take reviewed. Notes stay in browser storage keyed by the file hash when storage is available. Export JSON before closing or switching browsers. Export includes the measurements and hashes, excluding the audio and waveform.
- Tests use loopback port 8349 and a direct file load. They mute the test output and inspect buffer schedules, decoded PCM, note persistence and downloads. Chromium and Firefox each decoded 138/138 files at the expected frame counts. Largest measured wrap gaps were 2.750 and 2.729 ms respectively. This Windows Playwright WebKit build lacks Web Audio. Its 320 px fallback correctly exported the selected original WAV by SHA-256. No Safari or physical speaker claim.

## What I heard

I auditioned all 99 one-shots, the six short loops, all 33 thirty-second beds in full and every loop boundary as local 16 kHz mono PCM listening copies. The `listen-00` through `listen-11` reels group takes in manifest order. JSON sidecars record timestamps and linear gains. Reels contain one second either side of each wrap. The `full` directory contains the complete longer beds. Ambient playback copies have up to 8× monitoring gain, capped at 0.8 peak before resampling. Use the desk to compare delivered levels. Listening at 16 kHz cannot assess the top octave of the original recordings.

- Reel 02, 7.09 s onward. The first cloud reveal was airy. The second sounded like a ratchet, and the third started with an unrelated prominent bell. I rejected the rattle and used the recorded gust, three air layers and three soft endings. The rebuilt takes retain a brief double note, a fine metallic tick and a rounder ring. Peak 50 ms K-weighted spread fell from 7.367 to 0.144 dB. Total K-weighted spread fell from 8.846 to 0.058 dB.
- Land scale, take 2, 18.01–18.13 s. A double bird chirp competed with the stretch sound. A 9 dB dip with 65 ms shoulders on the rotated master reduced its final peak 50 ms energy by 8.154 dB. Whole-bed K-weighted RMS moved only 0.078 dB. I compared the same five stretch events over seconds 15–20 before and after. The quieter chirp stays distinct. Scratch evidence `field-test.wav` plays A then B at common monitoring gain. The test mix used 0.90 for the bed and 0.28 × 0.74 for gestures, with no random pitch variation.
- The score ticks, wooden button, ratchet and cloth sounds have deliberate fast attacks. The heavy score stamp and wall hits have secondary impacts. The horn swells and camera gusts vary in attack shape. I heard no separate cut click warranting a blanket fade. The rope pulse and intermittent chalk strokes change across a 50 ms window without a missing beat or dead splice. I left them intact.
- Sky birds, night insects and crackles, stadium shuffles, siege drum accents, surf, chalk strokes and stream bubbles were distinguishable. Several air beds, especially Lockpick and Lasso, sound more alike. The first Line take has pronounced strokes in the last third. Check their balance again against the new music in gameplay. The desk bypasses the runtime mixer.

## Meter evidence

`measurements.json` contains a record per deployed take, including file and decoded PCM hashes. All PCM hashes are unique. All streams are mono at 48 kHz, so stereo phase and fold-down correlation are inapplicable. A future multichannel file fails the format gate. The script counts rail samples at absolute amplitude ≥ 32767/32768 and estimates intersample peaks with 4× polyphase resampling, wrapping loop boundaries. This is a screening estimate. No file clipped. Maximum sample peak was −1.500 dBFS and estimated true peak was −1.451 dBTP. Independent FFmpeg verification reported −1.50 dBTP, 0.76 dB maximum family spread using its RMS / integrated loudness rules and 17.98 dB foreground-to-bed separation.

Absolute lead and tail use −60 dBFS. Relative attack, release and wrap gaps use 1% of each file peak. Maximum absolute lead was 2.188 ms. Maximum relative attack was 10.146 ms. Peak 50 ms energy uses the 48 kHz K-weighting filters with a sliding window. The desk compares that measure across one-shots and full K-weighted RMS across loops. These are ungated energy comparisons. Short effects can produce meaningless integrated loudness floors.

26 takes triggered overlapping listening cues. Fourteen had first or last sample above −45 dBFS, nine had absolute mean above 0.001 (maximum 0.005987), six had family spread above 3 dB, and three had join-level differences above 4 dB over 50 ms. The largest was 11.203 dB on rope-circle-0. The existing verifier uses 20 ms and found a maximum difference of 0.54 dB. Maximum absolute sample step at any wrap was 0.00625, at most 0.412 times the nearby 99.9th percentile step. No wrap gap exceeded 2.75 ms. Flags guide listening and remain visible after review.

## Rebuild just the edited cues

```powershell
py -3.12 -B audio/build_bank.py --provider studio --id cloud-clears --id land-scale --workers 1 --cache-dir .cache/quality/sound-desk/check-cache --out-dir .cache/quality/sound-desk/check
```

This uses the saved WAVs under `.cache/eleven/takes`. Partial builds leave the shared index and manifest alone. I regenerated the two entries in `audio/manifest.json` from the studio pipeline and updated its byte total. A second scratch build through the same per-cue builder matched all six exports byte for byte. The master WAVs are unchanged. The earlier exports are available at revision `bebe7cc`. Only cloud-clears-0/1/2 and land-scale-1 changed in the SHA-256 comparison.

Implementation references checked on 31 December 2026 include [FFprobe](https://ffmpeg.org/ffprobe.html), [SciPy polyphase resampling](https://docs.scipy.org/doc/scipy/reference/generated/scipy.signal.resample_poly.html), [Web Audio decoding](https://developer.mozilla.org/en-US/docs/Web/API/BaseAudioContext/decodeAudioData), [scheduled playback](https://developer.mozilla.org/en-US/docs/Web/API/AudioBufferSourceNode/start) and [Playwright downloads](https://playwright.dev/docs/downloads).
