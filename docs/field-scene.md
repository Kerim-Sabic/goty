# Map mix comparison

Start in the project root with Node 24 and Playwright Chromium. Use numeric loopback ports for the old and new exports. Substitute the reference folder printed by the first run.

```sh
node --no-warnings tests/field-scene.mjs 8605 --before
node --no-warnings tests/field-scene.mjs 8608 --strict 8605-1798782776334 --extended
```

Open `listen.html` under the run's `.cache/quality/nabke/field-scene/` folder. With a reference, `excerpts.wav` alternates old and new for each of twelve scenes. Each excerpt starts 350 ms before the accent and has 15 ms tapers at both ends. `cues.json` maps the captured still to the original time. `full.wav` is the continuous stereo output without tapers or normalization. With `--extended`, `places.html` and `places.wav` pair takes 3 and 4 in each realm at the same grove. Capture up to three extra circuits without forcing selections. Keep both run folders under the same parent for the stills. The player switches camera images 200 ms after the gesture marker as a visual cue. Use the trace for exact times.

## Hear the comparison

[Before and after](../design-log/compass/field-excerpts.mp3) alternates 2.95 seconds per visit, first 8605 then 8611. The first six pairs cover Petalreach, Meridian, Emberfall, Frostveil, Sunken Crown and Cloudbreak. At 35.4 seconds the camera moves right, out, in and left, then leaves for a puzzle and comes back. Different visits can trigger different takes.

[All twelve new takes in play](../design-log/compass/field-places.mp3) keeps the personal camera fixed. Each island has a pair in the same order. At 23.6 seconds compare the two hollow boat impacts with the faster fabric flutter starting at 29.5. Both MP3s are 48 kHz stereo at 192 kb/s. A common +16 dB monitoring gain preserves relative level. True peaks after encoding were −7.5 and −7.2 dBTP respectively. This gain is exclusive to these listening copies.

## Method

A new local 390 × 844 English guest plays the opening. Switch off Music and Sound effects in Settings. Leave Ambience on. Visit all six islands, cycle quickly, revisit all six on the campaign map, drag, zoom, enter and leave a local puzzle without submitting, then stay for a second accent. Test Ambience off, Calm with Ambience on and normal return. No save, RNG or clock injection. The browser timezone gives local noon. Only the owned grove and a visible crew capital serve as position references.

`trace.json` records the audio clock, graph paths, public camera geometry and 1,024-frame measurements. `summary.json` uses seconds from the WAV start. A passive worklet taps the existing output, unprocessed and final accents, and both sides of the wind filter. No media elements are bound. `rl` is right over left in dB. `level` compares the accent's two-channel power to the same source before processing. `windDelta` compares wind after and before EQ. Camera windows use the settled portions of the same take. Filter frequencies are Web Audio parameter readings. These checks cover Chromium before the device mixer.

## Recordings

The final pair uses `8605-1798782776334` and `8608-1798782584195`. The older run was recorded again for matching camera stills and paired with the saved 8608 trace. The final check also shortened the last rapid hold by 340 ms to allow time to open the campaign. The saved 8608 run used the longer hold.

- 8605 stayed centered throughout 150.04 s. Two of ten same-realm returns immediately repeated a take, and another repeated the one before that. Median time from tap request to first accent across the six islands was 4.18 s.
- 8607 exposed a regression in `8607-1798782265555`. Drag right on Petalreach and switch to Meridian at 35.52 s. The capital stayed at x352 but balance jumped from +7.22 dB to center. Zooming in from overview lost 0.37 dB.
- 8608 retained focus across all five realm changes. At 33.87 s the drag from x221 to x352 changed balance from +1.27 to +7.22 dB. Meridian kept +7.22 dB. At 42.66 s zooming in gained 2.68 dB and lifted cutoff from 4,502 to 10,468 Hz. The left drag at 47.02 s reached −5.25 dB at x90. The untouched overview held +1.69 dB.
- The 166.27 s run had 32 accents, zero repeats of either previous take per realm, a minimum 4.00 s between starts and a 2.05 s median first accent. Rapid cycling triggered none. The second uninterrupted start followed after 12.12 s. Puzzle and Settings exits scheduled 55 ms releases. Mute reached PCM silence within 180 ms and stayed silent for the 7.53 s check. Calm retained only centered wind for 7.30 s. No recording gaps at 48 kHz.

## Listening notes

I heard a distinct liquid drop in Petalreach and a clockwork rattle in Meridian. Even the short Meridian 4 clack rose 6.8 dB above the wind in its strongest 107 ms. I would keep these levels. Sunken Crown and Cloudbreak both end with low knocks. Keep the knock at the pier and try longer canvas flutter on the ridge. Across the first six visits, filtering lowered wind by 0.77 to 1.62 dB against the same samples before EQ.

The WAVs retain browser levels. I used a common +10 dB monitoring lift. Takes and wind phases vary. These are single-session measurements. Night, actual shared crew development, physical speakers and native playback remain unchecked.

## Cloudbreak revision

`node --no-warnings tests/field-scene.mjs 8611 --strict 8605-1798782776334 --extended` passed in `8611-1798783202995`. All 12 new accents played through on the personal island. The 170.37 s session had 32 starts, 4.000 s minimum separation, no recording gaps and no rapid starts. The last two cuts of each `places.wav` are Cloudbreak at the same camera position. From 8608 to 8611, take 3 measured -47.08 to -47.61 dBFS and take 4 measured -50.35 to -49.74 dBFS across each accent alone. The wind is centered and varies independently.

## Sunken Crown · separating the mooring from a tap

A knock in the second new Sunken Crown take sounded like a control press just before a realm change. Four matched treatments kept the original, softened only the strike by 5 dB, softened the whole take by 5 dB or softened only the strike by 4 dB. The selective 5 dB cut keeps both the approach and tail. The render eases in from 700 to 780 ms, holds until 910 ms and eases out by 1,150 ms using raised cosines in dB. Both audio backends use the same file. No runtime gain or timing changed.

| Decoded mono at 48 kHz | Original | Retained |
|---|---:|---:|
| Wave 0–695 ms RMS, dBFS | −38.697 | −38.697 |
| Impact 780–910 ms RMS, dBFS | −20.898 | −25.898 |
| Decay 1,155–2,310 ms RMS, dBFS | −43.385 | −43.385 |
| Peak position, sample | 38,493 | 38,493 |
| True peak, dBTP | −8.960 | −13.962 |

Run `python -B tests/hull-contact.py` with NumPy, SciPy and FFmpeg. The test derives the intended envelope independently and checks the delivered audio. The field audit also checks the original mastering window after reversing this single contour, and checks the delivered level separately. A second export from the same masters reproduced the file. See [realm listening](realm-listen.md) for the controls in the mix.

[Listen to the four served excerpts](../design-log/compass/mooring.flac). Idle plays first at 0 and 4 seconds, then a realm switch at 8 and 12 seconds. Each pair starts with the earlier build. The controls used different soft-key takes, and music positions varied by up to 42 ms. The FLAC decodes to the same stereo samples as the comparison WAV.
