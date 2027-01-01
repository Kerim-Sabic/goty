# Guess mine · the sound of the reveal

Keep both 8712 sounds. The short catch and longer paper slide distinguish a match from a bluff at speed. Slip 1 has the brightest brush and catch 0 the shortest body. I heard no double press or reward cue in any of the six takes, including in folded mono.

## Reproduce

```sh
node --no-warnings tests/letter-sound.mjs 8704 --before
node --no-warnings tests/letter-sound.mjs 8708 --before
node --no-warnings tests/letter-sound.mjs 8712 --strict
```

Use a numeric local port and optionally append one case name. Both modes reject incomplete journeys and missed measurement windows. `--before` records differences from the candidate behavior, while `--strict` fails on them.

| Cases | Check |
| --- | --- |
| `normal`, `quick` | Both outcomes, held touches, one committed cue, original score and save on return |
| `overlap`, `podium` | Next during live arena sounds and Guess mine during the podium impact |
| `pending`, `pending-podium` | Release blocked audio requests after entry while the score could still play |
| `cold-catch`, `cold-slip` | Back while waiting for the reveal, then repeat with decoded clips |
| `cancel`, `off` | Back during both sounds, drag off either answer, play with effects off |

## Listening and measurements

On 8704 I heard the crowd over the clasp. Its last nonzero sample in `quick` fell 850 ms after Next. Delayed score impacts could also play inside the handover. On 8708 the crowd ended after 46 ms and neither pending score played. Both guesses still used key-card.

On 8712 all ten cases and 100 save comparisons passed. Both families loaded before the bluff selection. The two 183 ms holds gave no hint. In `quick/mix.wav` I heard one slip at 3.349 s and one catch at 4.859 s. Both arena voices in `overlap` ended 46 ms after Next. The podium ended 43 ms after entry. Canceled catch and slip requests finished decoding 43 and 53 ms after the choice, within the 110 ms playback window. Neither played. With effects off I heard just the sky. Returning never added an award.

## Evidence and limits

Each case writes `mix.wav`, `paper.wav`, `trace.json` and `report.json` under `.cache/quality/nabke/letter-sound/<run>/<case>/`. Trace offsets are frames. Report times are milliseconds. Reveal lag measures click to start call. The 90 ms tail check includes navigation and the 35 or 44 ms release.

Fresh English Chromium guests, serial 390 × 844 touch contexts, GETs to 127.0.0.1 only. The test removes the local marker for on-device Endless. A worklet taps actual Web Audio before the speakers. The delayed crowd also exceeds the 240 ms expiry during the Next guard, so it cannot prove cancellation alone. The live crowd and pending scores exercise cleanup separately. Native haptics, device latency and backend behavior remain unchecked.
