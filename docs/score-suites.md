# Island arrivals and a festival

[Swallows at High Water](../assets/music/highwater.mp3) starts with a clarinet call. Guitar answers it. After the central pause the lower strings carry the idea before the two lines meet. The opening puzzle still has its short Gate signal. First arrival in Petalreach brings in the longer piece on the existing music control.

[Pilot’s Pocket Bell](../assets/music/pocketbell.mp3) pairs a brass call with a marimba response in Rooms, Duels and Events. The string passage gives the room a quieter middle. A last bell answers the stop. The next puzzle clears the music. No beat follows a countdown.

[The Sky Post](../assets/music/skypost.mp3) carries Cloudbreak. Two low harp notes make room for a flute call. Listen for a tap and the lower strings answering around seven seconds. A quieter passage at 42 seconds makes a wide turn into a dance, a breath, and a final exchange between woodwind and bass.

[The Watchmaker’s Minute](../assets/music/watchmaker.mp3) opens Meridian with a walking bass, a whistle and the answer of the bellows. The music stops short around 36 seconds. Celesta picks up the clock. Bowed strings carry the line through to a fuller tango at 64 seconds. A brief chirp closes the piece.

[The Potter’s Dragon](../assets/music/kilnsong.mp3) brings clay percussion, dulcimer and brass to Emberfall. The horn speaks almost alone at 39 seconds. Listen to the light bow strokes as the sound recedes at 55 seconds. The strings lead back to a dance. Two bright notes answer the potter at the close.

[Lanterns Under the Ice](../assets/music/lanternice.mp3) gives Frostveil a slower dance. A viola takes a long breath, then the high glass tone floats over it. The middle grows still at 43 seconds. Listen for the quick piano turns after 61 seconds and the small piano answer to the last string phrase.

[The Pearl Locksmith](../assets/music/tidalkeys.mp3) opens Sunken Crown with a rising plucked figure and a low reed. The concertina takes a turn at 18 seconds. Two bowed voices pull the music down to a murmur before the reed returns. Above the harp, a high melody breaks the surface at 68 seconds. The last low answer trails into the quiet at the pier.

All seven pieces are original instrumental Sound generations. The score uses the supplied stereo masters. The game contains the final encodes only. It makes no generation requests. Each island keeps its shorter piece in rotation.

## Timing and listening

The island keeps one playback position across tabs. On a fresh load the first two round counts and later odd counts choose High Water in Petalreach, The Watchmaker’s Minute in Meridian, The Potter’s Dragon in Emberfall, Lanterns Under the Ice in Frostveil, The Sky Post in Cloudbreak and The Pearl Locksmith in Sunken Crown. An established player with an even number of completed rounds starts with the shorter cue. Reaching the end switches the next choice. Leaving the map, returning to it, muting or changing a setting doesn't advance the rotation. The 48-second rest belongs to the island. The social theme keeps an independent position and rest.

Run `node tests/suite-hold.mjs` with `GAME_URL` set to the exported loopback host, then add `--webkit`. Both use real elapsed time. On 8626 Chromium played 104.14 seconds, then left 48.031 seconds for the environment before starting the original Petalreach track. WebKit reported 104.208 seconds including media padding and a 48.088-second rest. No overlap was observed. The first probe read the ended event after the player had released its source, giving a blank duration. Capturing before the release fixes the measurement.

The six-realm tour and landmark hops passed in Chromium and WebKit. Their evidence uses the actual track names. During the first claim the flip and the bell still lead the clarinet. A softer tap on the room selector could disappear into a brass attack in the first mix. The arrows now use the same card sound as game selection in Play.

### The Sky Post

In a level-matched comparison the more open version gave the flute room to clear the harp and softened the high passage around 83 seconds. After the 18 Hz high-pass, phrase adjustments and a side-channel multiplier of 0.58, the measured change in mono was −0.77 dB, compared to −1.88 dB in the original. The 2,412,525-byte file measures −21.7 LUFS, −5.5 dBTP and 13.0 LU loudness range. Two independent renders matched.

Add `--cloudbreak` to both browser commands. This crosses from the first island to Cloudbreak, visits Hero, returns to the map and lets the recording play through. On 8640 Chromium reported 120.56 seconds of media followed by 48.028 seconds of rest. WebKit measured 120.624 and 48.078 seconds respectively. Each next piece was the short Cloudbreak theme. The adapter test covers the independent positions and rest periods of both islands. Strict autoplay can require another gesture, as observed in the [long listen](suite-play.md).

### The Watchmaker’s Minute

The first mix made the middle sound almost empty. Listening back at higher gain revealed a continuous string part. In the second mix the part rises by 22 dB and returns smoothly to the original balance before the ensemble enters. The last bird call gets 12 dB. The 18 Hz high-pass and 0.56 side multiplier keep the low end and mono fold controlled. Two renders of the final 124.35-second track matched at 2,488,365 bytes, −21.6 LUFS, 11.2 LU range, −6.7 dBTP and −0.55 dB change in mono.

Run the hold checks with `--meridian`. On 8644 Chromium reached the short answer after 48.019 seconds of rest and WebKit after 48.074. Their six-realm tours passed 57 and 56 checks. The controlled adapter starts with the short theme, visits Cloudbreak for 14 seconds during the rest, then interrupts and resumes the long track at 59.75 seconds. The checks also require a return to the shorter theme.

### The Potter’s Dragon

The two listening trials traded width against the clarity of the clay strikes in mono. A side multiplier of 0.685 kept the horn broad and the dulcimer clear. The first notes rise 9 dB, the strongest horn phrase drops 3.5 dB and the quiet string response rises by as much as 11 dB. Two independent renders matched at 2,272,365 bytes. The 113.55-second piece measures −21.6 LUFS, 9.5 LU range, −6.3 dBTP and −0.53 dB change in mono.

Use `--emberfall` for the hold checks. On 8652 Chromium reported 113.55 seconds before the 48.032-second rest, WebKit 113.616 and 48.070. Both resumed with the original short piece. Six-realm tours passed 57 and 56 checks. In the [recorded playthrough](realm-listen.md) a clay drum sounds very close to the zoom contact, around 22 seconds of recorded play.

### Lanterns Under the Ice

I compared two mixes at the same listening level. The wider one left the quieter ending too far back. Narrowing it further strengthened the ending but brought the glass note into the foreground. The final mix keeps 75.5% of the side signal, raises the quiet phrase near 117 seconds by 4.2 dB and backs off the high strings around 90 seconds by 1.8 dB. Two renders of the 130.60-second movement matched at 2,613,165 bytes. The encoded track measures −21.7 LUFS, 8.7 LU range, −6.6 dBTP and −0.46 dB change in mono.

Use `--frostveil` for the hold checks. On 8662 Chromium measured 130.6 seconds of music and 48.023 seconds of rest. WebKit measured 130.656 and 48.073. Both resumed the short Frostveil cue and passed all six island visits, 57 checks in Chromium and 56 in WebKit.

### The Pearl Locksmith

I compared the low call, bowed exchange, upper wind solo and last answer in stereo and mono. One mix made the quiet parts too loud, narrowing the measured range to 6.1 LU. Keeping the extra width while easing the upper reed and backing off the quiet strings gave the phrases room to breathe. The final 134.45-second master measures −21.8 LUFS, 8.2 LU range, −8.6 dBTP and −0.44 dB on mono fold. Two independent renders matched at 2,690,445 bytes.

Use `--sunken-crown` for both hold checks. On 8665 Chromium played 134.45 seconds and rested for 48.031. WebKit played 134.52 seconds and rested for 48.081. The next piece was the original Sunken Crown recording in both cases. The six-island tours passed 57 and 56 checks.

## Reproduction

The [recipe](../audio/suites.py) identifies each private WAV by size and SHA-256. It trims room tails and removes subsonic energy, uses slow gain rides on phrases and shortens a silent gap ahead of the final bells. Two renders produced the same [release records](../audio/suites.json) and files.

```sh
python -B audio/suites.py --source /path/to/originals --render .cache/new-suites
python -B tests/suites.py
node --no-warnings --test tests/score-envelope.test.mjs
```

The first command needs all seven private WAVs and a fresh output location. The other two run on the checked-in game with the normal QA prerequisites. The first two tracks measured −21.6 LUFS integrated. True peaks were −6.0 and −6.6 dBTP, and mono level changes were −0.44 and −0.46 dB. The combined download for those two tracks is 3,753,210 bytes. The media player streams the selected cue. The measurements cover encoded files, browser playback and a controlled native adapter. Phone speakers, native timing and final SDK audio interruptions still need hardware checks.
