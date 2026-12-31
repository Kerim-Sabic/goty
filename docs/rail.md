# Survey rail

Three locally synthesized contacts for the brass slider and cedar backing. Only a change of estimate calls for a tick. Use a different take each time, at normal speed. Play the first accepted change at 0.20 before the effects slider. Ignore changes less than 110 ms after a sound. From 110 through 180 ms use 0.14, then return to 0.20. Never delay the visual estimate or queue missed ticks.

## Listening

I listened to the first twelve seconds of the stereo Petalreach capture on build 8376. The eight lock clicks at about 1.1–1.7 s formed a ratchet. The paws sounded like a short drum roll from 2.90 to 5.28 s. The last footfall and mew overlap.

The first wood-heavy draft sounded too much like the ordinary button. I kept the second pass with a short friction sound followed by a faint brass vibration. I auditioned all three encoded takes, a 12-hit train and each version against the same stretch of the game's background. At the original event density the slider still sounded busy. Four short touches let the air behind them come through.

## Measurements

The review uses the left channel from 1.000 to 1.900 s. K50 is the maximum 50 ms K-weighted RMS. The peak estimate uses 4× interpolation. All values are in dB relative to full scale.

| Window | K50 | Peak | RMS |
| --- | ---: | ---: | ---: |
| Recorded original | −23.85 | −12.32 | −33.18 |
| Recorded build 8380 | −34.96 | −21.77 | −42.23 |
| Matched background alone | −44.21 | −32.76 | −46.02 |
| Offline single touch | −32.55 | −20.36 | −43.21 |
| Offline eight taps | −32.55 | −20.36 | −38.99 |
| Offline four taps | −32.55 | −20.36 | −40.90 |

I also listened to the first 12 seconds of build 8380. The five small contacts in its sweep were audible behind the bird and air without the earlier rattle. Its event log shows five triggers in 467 ms. Correlation against the deployed MP3s put the attacks at 1.118, 1.238, 1.348, 1.468 and 1.588 s. That sweep used different input timing from the original. The measured RMS difference of −9.05 dB is specific to these two recordings.

The offline comparison aligns the existing land-scale-2 loop to the 8376 capture by correlation (20,808 samples at 48 kHz, gain 0.5482). The known first paw gives an effective capture multiplier of 1.101 per unit of pre-slider level. These figures recreate this recording only. The game should use the normal effects slider. The MP3 renderer uses no recordings.

For Pip, keep the twenty visual contacts at their original times. In 8376 the first nineteen measured within 0.2 dB K50 of one another. I auditioned an offline estimate with alternating 0.23 and 0.155 gains, slight changes per stride, lighter first and last pairs and gentle left-to-right travel. In 8380 the 20 steps ran from 2.918 to 5.300 s. The softer final step let the inquiry stand out. The runtime mix is maintained separately.

## Reproduce

Run from the project root with the existing contact pipeline. The default checks need no private capture.

```powershell
py -3.12 -B audio/rail.py
node tests/rail-audio.mjs
```

To regenerate privately, run `py -3.12 -B audio/rail.py --render`. Add `--preview` only when the original build 8376 local recording is available. In the private rail scratch directory, `takes.wav` contains solos and a rapid train. The four two-second passages in `compare.wav` are the original, one increment, eight taps and four taps. In `sweep.wav` the four taps replace the original sweep, with the original walk preserved. After listening, `py -3.12 -B audio/rail.py --write` writes just the reviewed three MP3s and manifest.

Chromium and Firefox decoded the exact frames and mixed 13 events each. The Windows WebKit HTML media path played all three muted files to completion and reported 144 ms per file including padding. Its offline audio mixer was unavailable. Native playback and haptics remain unchecked.
