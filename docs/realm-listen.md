# Meridian listening pass

Run against numeric loopback ports from the project root with Playwright Chromium and FFmpeg. Use the folder name printed by the first run as the last argument of the second.

```sh
node --no-warnings tests/realm-listen.mjs 8643 meridian meridian
node --no-warnings tests/realm-listen.mjs 8644 meridian watchmaker 8643-1798789750939
```

For the next island use its realm key and the basename of its first music file. Matching names select the common opening. A different name adds the later passage. Omit the reference for a standalone run. Append `--desktop` or `--mobile` to narrow the run. Move the later actions together with `--section=55.375` for the timing comparison below. The default is 55. Allow 44 seconds of music beyond this point. The test follows playback without seeking. Natural rests need separate coverage.

Each run writes under `.cache/quality/nabke/realm-listen/<port>-<timestamp>/{desktop,mobile}/`. Listen to `mix.wav` at the `at` times in `summary.json`. Use `pos` for the music playhead. The six-second `mono.wav` folds the same samples at `monoAt` to (L+R)/2. `trace.json` contains the trusted inputs, cue starts, media events and block energies.

A silent worklet reads the app's output after gain. The stereo and mono columns compare control RMS with simultaneous music and field RMS in the first 64 ms, rounded to the nearest 512-frame boundary. A negative reading warrants listening before making a masking judgment. The puzzle swoosh, for example, rises after the music fades. No level matching or second media binding. These are English daylight guests in Chromium, desktop mouse 1280×800 and emulated touch 390×844. No device acoustics or native playback measured.

## What to hear

On 8643 the rounded repeating notes give each tap predictable space. On 8644 the opening bass answers the plucks, then yields to the strings and a much livelier dance. Keep the contrast. The first plot pip blends with the bass. On desktop the same `key-plot-2` went from +12.6 to −1.2 dB over the background at music 1.98 s. I could still pick it out. The first 25 seconds from Meridian’s start measured −30.0 LUFS on 8643 and −29.5 LUFS on 8644 on both profiles. The 18 shared actions matched within 9 ms desktop and 22 ms mobile.

- At **62.94–71.54 s** in the new recordings the brief trip away and back and four map clicks cut through the string lift. The common opening zoom-out at music 13.76 s also reads more clearly than on 8643.
- At **73.89–78.20 s** the first plot change blends into the melody. Hiding scores is easiest to miss. The same `key-toggle-2` at music 69.75–69.78 s measured 6.4 dB below the background on desktop and 7.4 dB below on touch. Listen again to the mobile mono excerpt at 4.87 s. The click survives, close to a musical accent.
- At **103–107 s** the dive clears space for the two ruler nudges. The music channel was silent for both clicks, then resumed within 15 ms of its prior playhead on all observed returns. Onboarding remained the only saved round. No dropped recording blocks or media stall events in the four original runs or the extra mobile run.

**Timing check.** Repeating 8644 with `--mobile --section=55.375` put the same hide click at music 70.157 s instead of 69.780 s. Its RMS held at −30.73 dBFS while the background fell from −23.29 to −38.34 dBFS. It now reads clearly on its own, also in mono. If refining this, audition a short, shallow music dip only for small controls at loud peaks. Leave the overall level and input timing alone.

## Emberfall · The Potter’s Dragon

```sh
node --no-warnings tests/realm-listen.mjs 8651 emberfall emberfall
node --no-warnings tests/realm-listen.mjs 8652 emberfall kilnsong 8651-1798790466301 --section=60
```

Keep the brass and clay rhythm. The Play card at music 22 s went from about 2 dB below the old background to 10 dB above. At **22.06–22.09 s in the new recordings**, zoom-in sounds like a double knock. A pot hit leads the click by roughly 70–90 ms. Both traces show one press and one response. Hear the same hollow rhythm with no input at **39–43 s**.

The 53–76 s transition gives the camera taps room. During the 77–96 s dance, Previous at music 88.2 s nearly joins the beat. Hiding scores at 91.15 s is still audible in stereo and mono despite starting 2.0–2.3 dB below the background. I’d leave the level alone. Desktop and emulated touch each passed 39 timed actions, including 18 matched within 22 ms of 8651.

## Frostveil · Lanterns Under the Ice

```sh
node --no-warnings tests/realm-listen.mjs 8661 frostveil frostveil
node --no-warnings tests/realm-listen.mjs 8662 frostveil lanternice 8661-1798792656816 --section=85.5
```

Keep the glass reply and the quiet ending. On 8661 the low note nearly swallowed Previous at music 7 s. On 8662 the solo leaves a gap for it. At music 90–93 s both zoom clicks cut through the high singing tone in stereo and mono, 4.1–5.0 dB above the stereo background. Each press produced one toggle and changed the camera.

Listen at **117–124 s** in the new recordings. As the music recedes, the wind and snow sounds come forward between the map and gold-guide taps. Next at music 112.5 s is audible but easy to miss under the returning solo, 3.9 dB below the background on desktop and 2.3 dB below on touch. Both Chromium profiles passed 39 timed actions, including 18 matched within 31 ms of 8661. The last puzzle interrupted the ending around music 125 s.

## Sunken Crown · The Pearl Locksmith

```sh
node --no-warnings tests/realm-listen.mjs 8664 sunken-crown sunken-crown
node --no-warnings tests/realm-listen.mjs 8665 sunken-crown tidalkeys 8664-1798794271172 --section=65
node --no-warnings tests/realm-listen.mjs 8665 sunken-crown tidalkeys 8664-1798794271172 --section=81 --mobile
```

Keep the quiet middle. At music 46–54 s the water comes forward before the reed answers the harp. The new opening measured 1.4–1.5 LU louder over 25 s. With playback levels matched, the first two plot taps still stood out more on 8664. I could hear both zoom clicks through the high reed in stereo and mono on 8665. Showing scores at music 78 s was softer, 1.9 dB below the background.

The hollow knock at **73.57 s** in the section 65 desktop recording sounds like an early tap. It also occurs without input at **53.60 s** on section 81 mobile, about 0.8 s into `sunken-crown-4` each time. The realm press at 73.73 s triggered one response. The shifted run covered the full 95–119 s echo. Hiding scores at 95.78 s nearly joined the rhythm. All three new runs passed 39 timed actions each. After the last puzzle the music resumed within 11 ms of its saved position.

### Softer mooring on 8679

```sh
node --no-warnings tests/realm-listen.mjs 8679 sunken-crown tidalkeys --section=65 --desktop
node --no-warnings tests/realm-listen.mjs 8679 sunken-crown tidalkeys --section=81 --mobile
```

These replay the music windows. Field timing varies. For the paired check, I used the four-second gap between accents to time a return from Frostveil. I listened at idle and pressed Previous 960 ms into `sunken-crown-4` on desktop. The logged music positions differed from 8665 by 7 ms on touch and 42 ms on desktop. I aligned the touch excerpt to the recorded onset, 2.7 ms after the event.

The wood still reads against the water in stereo and folded mono. The effect peaks at 0.802 s, 5.00 dB quieter. The approach and tail changed by less than 0.01 dB. Idle had no inputs. The desktop press triggered one `key-soft-1` 158 ms after the knock, 5.3 dB above the background in stereo and 6.0 dB in mono over 64 ms. The earlier take used `key-soft-2`. The music files matched byte for byte.
