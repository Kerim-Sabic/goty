# Navigation and action audio

Run one export at a time from the project root using the loopback port. Chromium through Playwright and FFmpeg with x264 and ebur128 are required.

```sh
node --no-warnings tests/navigation-mix.mjs 8577
node --no-warnings tests/navigation-mix.mjs 8590
node --no-warnings tests/navigation-mix.mjs PORT --strict
```

Replace `PORT` with the numeric port of a build containing the sound changes. Each run writes to a fresh directory under `.cache/quality/nabke/nav-sound/`. The transitional build reports known action defects. Strict mode fails on any of them after saving the evidence.

- Compare `normal-mix.mp4` with `normal-effects.mp4` and `rapid-mix.mp4` with `rapid-effects.mp4`. Each pair uses the same encoded pictures, sample range and unity playback gain. The effects-only tap excludes loops, field accents and music. A decode check compares timing and RMS against each original PCM excerpt.
- `play.mp4` shows the complete 390 × 844 journey. `mix.wav` and `effects.wav` hold the unnormalized stereo float captures.
- `cues.tsv` starts each row at pointer-down in seconds. Click, DOM state, visible gold dock marker and cue start/end offsets use milliseconds from that press. Blank timing means no observation. Effects peak includes tails from previous actions.
- `trace.json` contains pointer and state changes, source gains, fades, scheduled lifetimes, media playback, levels, clock checks and frame times. Peaks and RMS use dBFS. Whole-file integrated loudness uses LUFS and true peak uses dBTP. Compare by action name because taps, takes, music and field events vary.

## 8577 baseline · 1 January 2027

Two fresh English guests each reached Map from To Scale, visited all four tabs, tested cancelled presses and reselections, used the gold guide, switched effects off and on, then started and left Endless. Each kept one saved round. Both files decoded fully without lost PCM blocks. The 95th percentile clock residual was 6.7 ms in both runs. Times below refer to the first recording.

| Scene | Duration | Full mix | True peak | Effects RMS, normal / quick | Visible marker after cue |
| --- | ---: | ---: | ---: | ---: | ---: |
| Night | 25.557 s | −26.7 LUFS | −6.6 dBTP | −35.88 / −29.38 dBFS | 35–48 ms |
| Day | 25.429 s | −25.5 LUFS | −7.4 dBTP | −35.86 / −29.18 dBFS | 28–46 ms |

- All 18 enabled changes had matching tab sounds. The selected DOM state followed source start by 8–32 ms. Maximum simultaneous short voices rose from one to two during the two quick laps at 8.021 s. Four immediate reselections and a cancelled tab started no new voices.
- **14 of 45 short starts** used the same three button takes. All four game and mode choices from 20.000 s used this family. At 22.661 s Launch stacked it with camera dive 11 ms later.
- **Two cancellations still sounded.** Holding gold or Launch for about 155 ms before touch cancellation started full button taps at 10.392 and 21.720 s without opening either destination. [Tap](../src/ui.tsx) played on press-in by default in this build. [Resources](../src/Resources.tsx) and [Launch](../src/ArcadeHub.tsx) used that default.
- At 15.211 s [Settings](../src/Shop.tsx) started a button immediately before [effects shutdown](../src/sound.ts). Only 10 ms of the 136 ms take remained. On the second run it stopped in the same audio quantum and left no signal. Four muted tab changes and the muted guide had zero effects output while ambience and music continued.

## 8590 transition · 1 January 2027

In run `8590-1798778538405`, all three music players used their own automated output gain, one binding per player. The full journey measured −25.6 LUFS and −7.2 dBTP. All 1,243,136 stereo frames at 48 kHz were contiguous. Four callback timestamps differed from the sample counter. All 1,554 encoded video frames decoded, with a 5.8 ms 95th percentile clock residual.

| Dock pace | Full RMS | Score RMS | Effects RMS | Maximum short voices | Matched video frames |
| --- | ---: | ---: | ---: | ---: | ---: |
| Normal | −31.97 | −34.48 | −35.89 | 1 | 217 |
| Rapid | −28.73 | −37.23 | −29.46 | 2 | 101 |

Each pair had identical video packet hashes. Decoded audio levels were within 0.02 dB of source. Levels above cover the action windows in `trace.json`. Clips start about 160 ms early for context and end just before the next action.

All 18 enabled tab changes sounded. Gold and Launch cancellations at 10.600 s and 21.939 s sounded after 99 and 101 ms respectively. Four game and mode changes from 20.309 s used generic button takes. The 22.968 s Launch started a button that overlapped the dive for 120 ms. These are the strict failures to check after replacing the cues.

The updated recorder also passed on 8577 (`8577-1798778640082`, 1,247,232 frames with no gaps), preserving both earlier recordings.

## Recording checks

Only port 8577 uses a recorder-owned media source. Later builds must create their own source and automated gain for each player. The recorder branches from the actual output after that gain. Missing or duplicate bindings, missing score in either lap, clipped mix, muted effects leakage, lost PCM samples and an incomplete decoded video fail every run.

A silent AudioParam ramp counts individual samples. The worklet verifies every increment, block sequence and frame boundary. Chromium occasionally repeats a callback timestamp while samples keep advancing. `clockSkews` records those discrepancies separately from `gaps`. The median audio and browser clock offset aligns the 60 fps screen recording. Static pictures hold until the next captured frame. A seat lights when the encoded frames show the gold or mint marker over its centre. An interrupted movement may never reach a seat. The action windows use exact sample positions. Rounding the next Play press to milliseconds incorrectly attributed the first 16 samples of its attack to a cancelled Gold press in one capture.

Strict mode also checks cancelled Gold and Launch presses for silence, requires distinct game and mode cue families with matching selections, and rejects an extra button overlapping a camera dive and requires each regular tab change to reach its visible marker. These checks measure browser audio before the device mixer. Physical latency and creative listening require separate review.
