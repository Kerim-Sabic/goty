# Cloudbreak in play

**Keep The Sky Post at the current gain.** The high flute answers the lower strings, then leaves space for birds and wind. The old three-note calls left longer gaps. I heard the gold guide, plot and camera controls through both mixes. The two taps worth checking on phone speakers are Home and the plot selection at the loudest flourish.

## Listen

In `8640-1798788516914/mix.wav`, Home at 32.98 s sits under the flute (−6.3 dB). The wooden plot tap at 90.15 s cuts through the high flourish despite a −7.6 dB start. Compare the return tap at 94.20 s (+11.7 dB). For the dives at 36.89 and 114.36 s, the loudest 64 ms began 256 and 331 ms later, after the music faded. Returning to the island resumed the interrupted phrase.

In Chromium, 13 actions landed within 20 ms of the corresponding playhead times on 8639. Eight started below the background on 8640 versus two on 8639. I selected several peaks deliberately. The first 30 s on Cloudbreak measured −30.2 → −29.2 LUFS. The complete 129.205 s candidate measured −29.2 LUFS and −6.4 dBTP, with continuous stereo samples and no observed stream stalls.

## Reproduce

Run serially with Node 24, Chromium and FFmpeg. Substitute the printed baseline folder name.

```sh
node --no-warnings tests/sky-listen.mjs 8639 --before
node --no-warnings tests/sky-listen.mjs 8640 8639-1798788320205
```

Each daylight guest taps Previous realm from Petalreach, visits the gold guide, pans and zooms the campaign, dives into To Scale and leaves without submitting. The guest returns with one round. `--strict` runs the new route alone.

Under `.cache/quality/nabke/sky-listen/` each run saves the stereo mix, `summary.json` and `trace.json`. The recorder observes existing app outputs after gain. `at` is recording time, `pos` the media playhead and `delta` the difference from baseline in ms. `margin` compares effect RMS with simultaneous music and ambience over the first 64 ms, rounded to 512-frame blocks. `hitMargin` compares the loudest two adjacent effect blocks with the same interval. Takes vary. The first candidate run missed two late targets by over 100 ms and was repeated. Physical devices and natural end-of-track rests are outside this check.
