# First arrival and social music

**Keep Highwater, Pocketbell and the Room card taps.** The capture ping cut through Highwater, with space for water sounds. Pocketbell gave the empty room picker a playful pulse. The soft Next tap blended into a horn note. The card sound made the gesture easier to hear without changing the music.

## Reproduce

```sh
node --no-warnings tests/suite-play.mjs 8623 --before
node --no-warnings tests/suite-play.mjs 8626
node --no-warnings tests/suite-play.mjs 8629 --cards
node --no-warnings tests/suite-play.mjs 8626 --long
```

Run serially against local exports with Chromium and FFmpeg. Each run prints its folder under `.cache/quality/nabke/suites/`. `summary.json` uses seconds from the start of `paced.wav`. Subtract `first / rate` from audio-clock times in `trace.json`. The long case saves measurements only.

## Listening guide

| Build | Length | Integrated | True peak | Room Next / Previous |
| --- | ---: | ---: | ---: | ---: |
| 8623 | 59.605 s | −28.1 LUFS | −6.0 dBTP | No Room music |
| 8626 | 59.648 s | −28.2 LUFS | −6.5 dBTP | +0.07 / +0.83 dB |
| 8629 | 59.541 s | −28.2 LUFS | −7.1 dBTP | +2.55 / +2.46 dB |

The last column compares effects and music RMS in the first 64 ms, rounded to 1,024-frame blocks. Direct playhead readings on 8629 matched estimated 8626 positions within about 10 ms (100 ms sampling). Takes and ambience vary.

On 8629 listen at 4.10 s for arrival, 17.33 for Rooms, 22.11 and 23.86 for the arrows, 29.75 for Events and 37.77 for Duels. The brief hush around 35–38 s was a quiet part of the resumed island theme. Duels → Rooms continued the same player. Six player overlaps lasted 120–139 ms during fades. The 48.28 s dive faded the music out by 48.45 s. It resumed at 55.41 s.

## Playback checks

In 388 s on 8626, both themes finished without a stall. Chromium with `--autoplay-policy=user-gesture-required` blocked all three restarts after 48.003–48.007 s of rest. A Tab press recovered each pending player in 4.9–18.7 ms to `playing`. Muting music kept controls audible across Map and Rooms. Peak music gain was 0.225 in Calm and 0.39 normally.

The recorder taps app-owned outputs after gain, without rebinding players. Each paced guest on loopback completed onboarding and one Endless puzzle by touch. All three paced recordings had contiguous stereo samples. Listening covered the full runs and selected stereo excerpts. Speakers, native devices and slower networks remain untested.
