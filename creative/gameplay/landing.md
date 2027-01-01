# B01 shot 09 · Touchdown landing capture

Script: `creative/gameplay/landing.mjs`, adapted from `survey.mjs` (unchanged). It uses the English web export on `http://127.0.0.1:8700/`. From the game root, with local Chromium, Node dependencies, FFmpeg (libx264rgb) and FFprobe:

```sh
node --v8-pool-size=2 --max-old-space-size=512 creative/gameplay/landing.mjs fresh-name --pilot   # 360 x 640 at 1x
node --v8-pool-size=2 --max-old-space-size=512 creative/gameplay/landing.mjs fresh-name --take    # 2160 x 3840 (360 x 640 at 6x)
```

Options after the mode: `--mode=daily|endless` (default `daily`) and `--drag=dx,dy`, the finger's travel in CSS px (default `-52,52`, 8 to 200 long). `--finish` resumes encoding from a complete capture. A new run refuses to overwrite a take. Output goes under `.cache/quality/claude/landing/<name>/`.

**Guards.** `--take` refuses to start unless over 10 GiB physical and at least 8 GiB Windows commit headroom are free. It aborts if sampled commit headroom falls below 4 GiB. One browser, `--renderer-process-limit=1`, 2 raster threads, FFmpeg on 2 threads. Only GET requests to the local game are allowed. Every URL containing `_play`, every other method and every external request is aborted and counted, and WebSockets and service workers are blocked. The recorder supplies no save, seed, answer or score; it only touches the screen.

## Edit map (B01, 24 fps, first frame inclusive, cut out exclusive)

| B01 | Action |
| --- | --- |
| 552–575 | Handle before the cut. Aim view at rest. |
| 576–623 | **Cut.** Globe at its start view, city shown. |
| 581–595 | One drag: touch down f581, moves f582–594, up f595. The DOM coordinates first change at f585 because of the game's 4 px threshold. |
| 597–598 | Touch on Drop: down f597, up f598. The game enters the air phase on f598. |
| 598–624 | Canopy and "Steer to land" until the landing; the canopy is present in every frame of the cut. |
| 624–647 | Handle after the cut and the reveal. Landing is first seen f625, distance and score readable f646. |
| 648–671 | The settled outcome and the Continue button. |

`source.mov` is the whole capture, **f552 to f671** (120 frames). Its frame 0 is f552, so B01 = file frame + 552. All audio also starts at f552. There is no second gate file.

## Measured on the pilot (`pilot-6`, 360 × 640, 1×, 1 January 2027)

- Guest path by touch only: Lock size, Play, Touchdown, Daily, Launch. The daily round is date-seeded and **gave Hanoi, start 1.0° N 85.9° E, in both runs that used the daily**. In those two runs (same drag) the 47 frames f552–f598 were pixel-identical. The later frames were not: only 10 of the remaining 73 matched, from f599 on. The distance came out the same, 2,235 km. So the take is repeatable up to the Drop and not pixel-repeatable afterwards. The cause was not investigated.
- Endless mode chooses its round with `Math.random`, so each run has another city (Paris in one run, Lisbon in another). Use the daily for a repeatable start.
- Drag in `pilot-6`: 1.0° N 85.9° E to 19.3° N 104.1° E. Landing: **263 km, 84 pts**, decided by the game. The distance depends on `--drag`; nothing is forced. In `pilot-4` and `pilot-5` (drag `4,69`) it was 2,235 km and 23 pts.
- The cut's last frame f623 shows the canopy. The recorded state is still "air" at f624 and the first landed state is f625.
- Decoded RGB of `source.mov` and `wide.mov` matches the stored capture pixels for all 120 frames (FFmpeg frame hashes). The audio stream of `source.mov` matches `contacts.wav` (SHA-256).

## Files

`capture.json` (served bundle, inputs, layout, per-frame DOM read, frame hashes), `verified.json` (stream checks and the events above), `frames.csv` (frame, clock ms, phase, city, coordinates, distance, score, inputs, cue starts), `contacts.csv`, `contacts.wav`, `stems/*.wav`, `selects/*.png`, `framing.png`, `source.mov`, `wide.mov`, `review.mp4`, and the XOR frame store in `pixels/`.

| File | Pixels | Top left | Content |
| --- | --- | --- | --- |
| `source.mov` | 2160 × 3840 (pilot 360 × 640) | 0, 0 | Full screen, RGB lossless, with the contact mix |
| `wide.mov` | 2160 × 1215 (pilot 360 × 203) | 0, 893 (pilot 0, 149) | Exact unscaled crop, 16:9 across the full width, centred on y = 250 CSS px, between the canopy and the aim ring |

`framing.png` is one still (f588) copied with the wide window drawn on it, for placing the crop. It is a reference, never part of a capture. In the pilot the window takes in the canopy, aim ring and the Mediterranean to Asia; it cuts the globe's top and bottom.

## Game sound

`contacts.wav` and the stems (`key-primary`, `parachute`, `pin-lands`, `distance-line`) start at f552, 48 kHz, 24-bit stereo, 2,000 samples per frame. Only gain-and-destination cues are mirrored, taken after the game's own gain. Beds, music and anything else never enter. Each contact has its own bus, so overlapping cues do not mix.

`pilot-6`:

| Cue | Starts | Note |
| --- | --- | --- |
| `key-primary` (the Drop button) | f598.008 | rate 1, matches its source to 7.5 × 10⁻⁹ |
| `parachute` | f598.008 | played at rate 0.985; peak f607.4 |
| `pin-lands` | f625.008 | rate 1.024; **after the cut** |
| `distance-line` | f636.552 | rate 0.993 |

The game varies the rate of most cues (about ±4%) and the take at random on every run (`src/sound.ts`). Those three cues are therefore **observed, not bit-verified**: their output cannot be compared sample by sample with the decoded source. The script compares it with a linear resample (relative difference 2 × 10⁻⁵ to 1 × 10⁻⁴) and prints that as information, not as a pass. Only rate-1 cues keep the survey's sample-exact check (below 10⁻⁶). The cue takes and rates change from run to run.

## Full take

`hanoi01` started with 17.4 GiB physical and 9.54 GiB commit headroom free. It used 756 MB in scratch. Both the rendered browser view at 2160 × 3840 and the 2160 × 1215 crop matched the captured pixels on all 120 decoded frames. Four contacts were recorded at 48 kHz. The first movement registered on f585 and Drop on f598. Hanoi landed on f625 and 263 km and 84 points appeared on f646, beyond the f624 edit. Keep the outcome as evidence. Do not add a landing cue over the following puzzle.

## Limits

- Frames are sampled at 24 fps on a paused browser clock, so sub-frame positions (landing between f624.4 and f625) are not separately resolved. Between two steps the screenshot waits 60 ms of real time so the canvas can commit; I have not proved that no step is ever one commit behind the DOM read. The pilot's DOM and pixels agree at the checked stills (f576, f623, f647).
- Device time keeps running between screenshots. The recorder places each cue on the game clock at its measured start.
- The pilot is 1× device scale. The wide window is 360 × 203 there because 202.5 rounds up; at 6× it is exactly 2160 × 1215.
- Only this desktop Chromium was used. No WebKit, no real device.
- The drag is a scripted finger path, not a player; only its result is the game's.
