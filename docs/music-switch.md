# Music-off in Chromium

Run one guest at a time. The numeric port selects the loopback build. Only GET requests reach it.

```sh
node --no-warnings tests/music-switch.mjs 8691 --before
node --no-warnings tests/music-switch.mjs 8695 --strict
node --no-warnings tests/music-switch.mjs 8698 --strict
```

Lock the tutorial and open Settings. The first two Music-off taps keep ambience. Then isolate the music, interrupt a rise on `off3` and restore effects for the `off7` and `on7` pair. Test rapid off/on, real focus loss and simulated visibility changes with music on and off. Finally, block a music GET and switch off. Pointer-down can retry before the change commits. After release, reconnect, touch and keyboard must leave the game silent.

Under `.cache/quality/nabke/music-switch/<port>-<run>/`, listen to `mix.wav` at the seconds in `summary.json`. `trace.json` uses the AudioContext clock. A zero-output worklet captures four stereo pairs to `channels.f32` in order of mix, music, dry player and other sources. The app owns the only player binding.

Strict checks both music and mix minus other sources against dry audio times the expected gain, within 0.000001 full scale. It reconstructs the preceding 128 frames and the full 3 ms fade. Silence must be exact until the next request. Blur and hide allow one in-flight block and no fade. The before mode permits immediate cuts.

## Recorded checks at 48 kHz

- I heard a faint tick on 8691 at 7.989 s. On 8695, one of 30 releases shortened to 16 frames. See `8695-1798801284183` at 22.859 s. The final rerun alone passed.
- On 8696, a 128-frame gap at 9.099 s interrupted the rising gain. On 8697, every steady stop dropped early. The sharpest was at 17.360 s. A separate 8697 fallback trial also caught one compressed fade.
- Two stock 8698 runs captured 1,215,488 and 1,209,344 contiguous frames. All 20 stops preserved the 128-frame lead and 144-frame release. Peak error stayed below 0.000000019. Pointer-up to silence took 5.67–21.67 ms including UI processing. Rapid taps were 36.4 and 31.5 ms apart. Blur and hide cut at the event frame. Both runs ended with over 3.32 s of silence through retry checks.
- In `8698-1798801711046/mix.wav` I heard clean stops at 8.352 and 9.112 s, one contact per effects-enabled tap around 16.072 s and a sharper cut on hide at 20.491 s.

The recording ends before the device mixer. No physical speaker, OS backgrounding, native player or other engine was tested. These runs cannot rule out a scheduling race under other loads.
