# A first arrival and a festival

[Swallows at High Water](../assets/music/highwater.mp3) starts with a clarinet call. Guitar answers it. After the central pause the lower strings carry the idea before the two lines meet. The opening puzzle still has its short Gate signal. First arrival in Petalreach brings in the longer piece on the existing music control.

[Pilot’s Pocket Bell](../assets/music/pocketbell.mp3) pairs a brass call with a marimba response in Rooms, Duels and Events. The string passage gives the room a quieter middle. A last bell answers the stop. The next puzzle clears the music. No beat follows a countdown.

Both pieces are original instrumental Sound generations. The score uses the supplied stereo masters. The game contains the final encodes only. It makes no generation requests. The old Petalreach music remains in rotation.

## Timing and listening

The island keeps one playback position across tabs. On a fresh load the first two round counts and later odd counts choose High Water. An established player with an even number of completed rounds starts with the shorter cue. Reaching the end switches the next choice. Leaving the map, returning to it, muting or changing a setting doesn't advance the rotation. The 48-second rest belongs to the island. The social theme keeps an independent position and rest.

Run `node tests/suite-hold.mjs` with `GAME_URL` set to the exported loopback host, then add `--webkit`. Both use real elapsed time. On 8626 Chromium played 104.14 seconds, then left 48.031 seconds for the environment before starting the original Petalreach track. WebKit reported 104.208 seconds including media padding and a 48.088-second rest. No overlap was observed. The first probe read the ended event after the player had released its source, giving a blank duration. Capturing before the release fixes the measurement.

The six-realm tour and landmark hops passed in Chromium and WebKit. Their evidence uses the actual track names. During the first claim the flip and the bell still lead the clarinet. A softer tap on the room selector could disappear into a brass attack in the first mix. The arrows now use the same card sound as game selection in Play.

## Reproduction

The [recipe](../audio/suites.py) identifies each private WAV by size and SHA-256. It trims room tails and removes subsonic energy, uses slow gain rides on phrases and shortens a silent gap ahead of the final bells. Two renders produced the same [release records](../audio/suites.json) and files.

```sh
python -B audio/suites.py --source /path/to/originals --render .cache/new-suites
python -B tests/suites.py
node --no-warnings --test tests/score-envelope.test.mjs
```

The first command needs the two private WAVs and a fresh output location. The other two run on the checked-in game with the normal QA prerequisites. Both tracks measured −21.6 LUFS integrated. True peaks were −6.0 and −6.6 dBTP, and mono level changes were −0.44 and −0.46 dB. The combined download for the two tracks is 3,753,210 bytes. The media player streams the selected cue. The measurements cover encoded files, browser playback and a controlled native adapter. Phone speakers, native timing and final SDK audio interruptions still need hardware checks.
