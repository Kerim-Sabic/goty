# Moment export acceptance

Run `node tests/moment-export-play.mjs` from the repository root with Playwright Chromium, ffmpeg and ffprobe installed. The default local export is `http://127.0.0.1:8449/`. Override `GAME_URL` with the loopback URL of your build. Set `ONLY=0-motion,0-png,1-reduced` for cancellation, fallback and reduced video. Use `--inspect` to recheck existing MP4 and PNG downloads without launching Chromium.

## Method

Each profile starts with local historical progress from reward(), Atlas cards and three bridge steps. Those are unlock fixtures. The browser equips an earned outfit in Hero, opens Play → To Scale → Endless, and plays the cat comparison. A fixed launch clock selects the comparison. Home then PageUp on the ruler sets 30 cm. Lock, confirm 100 in Results and history, open Share and use the clip control. Check the save again after returning. No scores, media or heroes are injected into Share.

The test blocks sockets, nonlocal requests and service writes, removes the local multiplayer opt-in, disables browser sharing and clipboard access, and saves actual downloads. Six profiles disable canvas stream capture to exercise the real PNG encoder. Reduced motion with video support is separate. The first movie is cancelled at progress and then restarted. The first still is also shared through the no-share fallback and compared byte for byte with the first download.

## Original downloads on 8445

Six animated clips, six stills and one reduced movie across en, sr, bs and hr passed identity checks. One wearable per family was tested. The game backdrop remained Petalreach as expected for this round.

| Family | Hero | Movie | PNG |
| --- | --- | --- | --- |
| Cloudbreak | Trail Steward | en | sr |
| Petalreach | Lotus Cartographer | sr | bs |
| Meridian | Rooftop Runner | bs | hr |
| Emberfall | Clay Turner | hr | en |
| Frostveil | Fjord Ranger | en | sr |
| Sunken Crown | Reef Botanist | sr | bs |

All files were 720×1280. Seven silent H.264 MP4s had 147–149 decoded frames, durations 4.966–5.042 s, effective cadence 29.48–29.93 fps and a longest timestamp gap of 70 ms. These are local observations, not guaranteed frame rates.

ffmpeg extracted frames at or immediately after 0, 1.1, 2.1, 3.25 and 4.7 s. The first animated frame is still entering and is excluded from portrait matching. For 35 comparisons the chosen art had mean absolute RGB error at most 9.10 per channel against opaque source pixels. The closest alternate among the six tested heroes had error at least 58.71. Each animated movie matched four different cells. The test probes settled gold digit strokes for 100. Visual review of extracted frames and stills showed legible scores and localized titles. No human readability study was performed.

The Serbian reduced movie matched the static portrait at all five times, including the first frame. An initial raw RGB tolerance of 2 failed at 3.066. The largest mean difference after 16×16 block averaging was 1.044 on a 255 scale. The sampled strips show no apparent movement. The check allows small codec differences and does not prove every frame identical.

## Revised downloads on 8449

The original PNG asked players to beat 100 in all four languages. The new invitation asks them to match a perfect score. Lower scores still ask players to beat them. The animated version also used to give the score away as the hero entered. The medal now finishes counting before the invitation appears. See [the saved comparison](../design-log/moment-reveal/README.md).

All 13 fresh downloads and 35 portrait comparisons passed. Seven H.264 movies decoded to 148–150 frames each, lasting 4.959–5.037 seconds. The longest sample gap was 77 ms. Across all 890 frames in the six moving recordings, strokes of the final invitation first became visible between 2.362 and 2.441 seconds. The reduced movie opens on the finished card. Run `node tests/moment-export-play.mjs --timing` to scan the saved frames again.

### Playing the finished file

Chromium recorded a fragmented MP4 with a zero duration in its movie header. On a saved 4.9796-second recording from 8448, WebKit played all the way through but reported 0 seconds. The finalizer uses the decode time and sample durations in the last fragment to update three header values. It accepts only the specific single-track layout tested here. It never re-encodes a frame. Comparing all 1,042 input video packets in seven original recordings to their finalized counterparts gave identical SHA-256 packet digests, sizes, presentation times, decode times and durations. The [W3C byte stream note](https://www.w3.org/TR/mse-byte-stream-format-isobmff/) describes the initialization and media segments.

After generating all 13 files, unset `ONLY` and run `node tests/moment-playback.mjs`. It plays the downloaded MP4s over local HTTP at normal speed in WebKit and Chromium. All 14 playbacks reached the end, displayed 720×1280 video and reported a duration within 1 ms of FFprobe. For a targeted check set `ONLY=2-motion-bs`. The original zero-duration case can be reproduced with that selector and `--before` on the preserved 8448 downloads. The export inspector's `--streaming` flag skips the header assertion for these older files.

Local evidence lives under `.cache/quality/mesa/moment/<port>/`. This captures normal HTTP playback of completed files. A separate Windows WebKit test rejected both original and remuxed in-memory blob URLs. This WebKit environment uses still export in the game. The browser checks cannot establish OS picker behavior, playback in a receiving app or performance on phones. See [native clip checks](native-clip-review.md).
