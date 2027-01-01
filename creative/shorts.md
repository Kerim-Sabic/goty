# Five short stories

Open `outputs/brand/short-stories-01` in the Witlands project. Each story runs 15 seconds. Choose V for a phone or W for a landscape display. These are private, English-language campaign previews. The cuts tell separate stories drawn from the [original shoot](README.md).

| ID | Opening and payoff |
| --- | --- |
| B02 | The Meridian clock leads to Hanoi. The player lands 263 km away for 84 points. A two-second hold keeps the real result legible. |
| B03 | Look for the route for two seconds before the first stroke. The board then plays through to 25 of 25. The static question excludes the timer. |
| B04 | Measure a five-metre gap against a two-metre rail, lock the answer, watch the hinge land and follow Pip across. |
| B05 | Compare Pip with the football, lock 30 cm and see the Grove. |
| B06 | Review 50 crew gold and confirm. The balance moves from 312 to 262. The shared pavilion lights up. Use portrait to read the terms. |

## Evidence

The final [edit decisions](editing-projects/stories.py) supersede the [paper edits](scripts/short-stories.md). The independent score for each cut uses [its own original Sound take](music/stories.json). Original onscreen sound, character, Foley, location, effects and score are six separate 48 kHz stereo stems. B03 uses a paced second recording of the same actions. Its pen timing can differ by up to 1.8 frames. The films have no dialogue. There are 100 sound-description cues in twenty English, Bosnian, Croatian and Serbian WebVTT files. The timing matches across languages. The words embedded in the picture remain English.

Ten MP4 files passed 3,600 frame checks, with a source frame or a declared still for every exposure. Each file includes a reference to its exact stereo master in the check records. The largest sample difference between the six-stem sum and that master was below 0.000001. Measured encoded loudness was −17.3 to −17.2 LUFS integrated, with true peak at most −2.1 dBTP. Title OCR succeeded in all ten. Muted Chromium at 1×, ½× and ¼× presented all 360 timestamps on all 30 runs, with no reported dropped frames. These checks are independent of physical speaker, native playback, comprehension and advertising tests.

## Restore the edit

A fresh restore on the original workstation reproduced all ten movies, their 20 technical sidecars, 35 WAVs, five cue sheets and 20 caption files byte for byte. The source ZIP `B02-B06-edit.zip` contains 33 inputs including complete gameplay handles, isolated contacts, music, a framing plate, source code and its own file list. The six shared sources listed by digest in `sources.json` are the two B01 60-second lossless movies under `masters/` and four channels under `sound/60/` in the separate B01 delivery. Keep that delivery at `../../outputs/brand/your-mind-builds-worlds-01` relative to the restored workspace. Use a fresh folder to avoid writing over work.

```sh
py -3.12 -B creative/editing-projects/story_sources.py B02-B06-edit.zip
py -3.12 -B creative/editing-projects/stories.py work --audio --music takes --pictures movies
py -3.12 -B creative/editing-projects/captions.py captions --stories
```

For a new review, use [play.mjs](quality-control/play.mjs) for muted browser playback and [read-sign.ps1](quality-control/read-sign.ps1) for OCR. In the delivery folder keep the MP4s at the root, per-file JSON and CSV sidecars and `ocr.json` under `checks`, stems under `sound`, and the separate `takes` and `captions` folders. Run [check_stories.py](editing-projects/check_stories.py) with the delivery, a new proof folder and the playback report directories. This verifies the measurements and generates ten sheets showing the start and end of each shot. Keep the stories in private review until authorized for distribution.
