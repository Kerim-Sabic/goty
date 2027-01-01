# B01 · The Survey, shots 03 and 04

Cut in at **f120** and out before **f288**. Each picture master is 168 frames at 24 fps, exactly seven seconds. Local frame zero is f120, or frame 24 of [the captured gate](../gameplay/survey.md). Use `B01_W.mov` for 1920 × 1080 and `B01_V.mov` for 1080 × 1920. The MOVs are silent lossless RGB. The matching silent MP4s are viewing copies.

## Rebuild

Run from the game root with Python 3.12, Pillow, FFmpeg with libx264rgb and libx264, and FFprobe. Choose a fresh name.

```sh
py -3.12 -B creative/animatics/survey-cut.py fresh-name --compare
```

Local inputs under `.cache/quality/` are `nabke/bridge-film/take01/`, `mesa/film/canal16a/W120.png` through `W199.png` and `amrudin/film/shell01/instrument.png`. The last two can be supplied with `--canal` and `--housing`. Output goes in `.cache/quality/nabke/survey-cut/<name>/`. Each CSV gives the source frame, visible reading, touch events, framing and hashes. `verified.json` records the completed decodes. The script checks the take identity, the hinge boundary and every master frame against its composed RGB bytes.

## Picture

| B01 frames | Wide cut |
| --- | --- |
| 120–159 | Establish one complete 3.0 m screen. Layer the moving canal, housing, then the game at x690 y60, 540 × 960. |
| 160–199 | Cut closer to both sights, the physical rail and its 2.0 m label. Sample the native game directly at 70%, with the housing at the matching scale. |
| 200–248 | Cut to the original ruler touch. Ease the crop 36 source pixels right. All 21 readings survive. The first visible 5.0 m is f244. |
| 249–287 | Finger up at f249. Keep the reading steady. Lock goes down at f284 and releases at f287. The next shot owns f288, the first hinge pose and 100/100 reveal. |

Portrait keeps the full game at half native size throughout. Both use the same frames and timing. The optional `--compare` versions share the entire control shot. `B01_W_sequence` splits the caption and rail across two views. `B01_W_inlay` keeps the full screen until f200. At a 360 px preview width its caption is small. The selected insert lets the viewer compare the rail against the gap in one glance.

A fresh `check01 --compare` build matched all 51 files of `cut01 --compare` byte for byte. The three wide cuts use identical RGB frames from f200 to f287.

## Sound and review

Place `B01_contacts_120-288.wav` at f120 for reference only. It contains stereo 48 kHz, 24-bit source samples [240000, 576000), eleven ticks and the first 1,056 samples of Lock. The onset is at local sample 334944, 6.978 seconds. **The cut falls inside a live contact.** In the mix use the continuous original `take01/contacts.wav` from f000 across the edit. Leave the reference muted to avoid doubling or retriggering Lock.

In `cut01`, both viewing copies played in headless Chromium at 1×, ½× and ¼× with 168 frame indices and zero reported drops. Inspected frame sheets, cut pairs and the 360 px comparison. The opening and reading holds come from the take. The wide set has 80 distinct frames before the controls. Separate browser players drifted by up to 113 ms. For normal-speed sync review, `played/W-sync.mp4` and `played/V-sync.mp4` carry the reference as lossless FLAC on the same clock as picture. Both decoded to identical PCM and played without dropped frames. These checks cover the local files and browser playback. Physical device timing and the finished mix remain separate checks.
