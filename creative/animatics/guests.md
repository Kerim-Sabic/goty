# B01 · Hanoi and the seventh light

Use `.cache/quality/nabke/guests/cut01/`. All ranges are 24 fps, out exclusive. Each shot has silent lossless RGB `W.mov` (1920×1080) and `V.mov` (1080×1920). For the wide assembly use **`09/W.mov` and `13/W-close.mov`**. The latter gives the price and Cancel 135 pixels of picture width on a 360-pixel screen. The continuous registration master `13/W.mov` gives 83 pixels. Fine print remains small on either wide version.

| B01 | Picture and action | Sound |
| --- | --- | --- |
| [576,598) | Hanoi stays visible through aim and Drop down. Wide uses the full screen at (690,60) sized 540×960. Portrait keeps the entire screen throughout. | Start `09/contacts.wav` at f576. |
| [598,624) | On release, wide cuts to the original canopy crop (0,893,2160,1215). Leave while still airborne. | Tap and parachute start together at local sample 44016, f598.008. |
| [768,866) | Close wide fits source (0,388,1170,1755) at (600,0) sized 720×1080. Review opens f801. Spend 50 becomes available f810. Cancel stays visible. | Start `13/contacts.wav` at f768. Review at sample 66000. |
| [866,936) | The release frame already shows Flying koi 5/5 and 262 gold. Both wides are identical from that frame. f867 is the first full post-confirm frame. | Confirm and koi share sample 196000. Keep one stem through the hold. No new cue at f936. |

Use each shot’s **one** 48 kHz, 24-bit stereo WAV for either orientation. `cues.csv` lists local sample intervals and B01 positions. Hanoi contains samples [48000,144000) of its original stereo track. The landing at f625.008 and 263 km / 84 pts at f646 stay in the uncut source. Fair preserves the existing `fair-stem.py` mono sum in both channels at its recorded level. The button and koi previews are already included.

## Changing the wide background

Each shot’s `layers/layout.json` specifies the aperture and range. Replace `*-base.png` with the new backing, composite `*-brass.png` as straight RGBA, then paste the MOV through `*-picture.png` (white passes gameplay). `*-matte.png` separately gives the background contribution, white for fully replaceable and black for protected. Keep fractional edges. Use the **W** layers on 09 through f597, then the full picture. On 13 use **W-close** through f865 and **W** from f866, or **W** throughout with the registration master.

Fair’s whole 1170×2532 plate occupies (738,60,444,960) wide and (96,0,888,1920) portrait. At f935 the central stud lands at (960,485.972) and (540,851.943). The f936 `fairHD01` camera projects the stud within 0.001 HD pixel in both formats. Keep the direct cut.

Checked the decoded last frame of `W-close.mov` and `V.mov` against `.cache/quality/mesa/film/fair/fairHD01/{W,V}936.png`. The fish stays above the lamp as the receipt gives way to water. At 360 pixels wide the dark pupil’s center shifts under half a pixel in wide and about two pixels in portrait. This estimate uses three brightness thresholds on the images. The stud figure uses the camera data. See `cut01/{W,V}-935-936-{HD,phone}.png`, `junctions-HD.json` and `koi-HD.json`. The earlier `*-junctions.jpg` sheets still use pilot frames for 08 and 14.

## Rebuild

From the game root with Python 3.12, Pillow, NumPy, FFmpeg and FFprobe, choose an unused take name.

```powershell
py -3.12 -B creative/animatics/guests.py cut02
```

The script reads `.cache/quality/claude/landing/hanoi01/` (origin f552, untouched handles [552,576) and [624,672)), `.cache/quality/amrudin/fair-8700-1798806523416/` (all 168 supplied PNGs, no outside handles) and `.cache/quality/amrudin/film/shell01/instrument.png`. It checks the native frame hashes, matching wide crops, Fair sequence and source sound, then verifies every decoded RGB frame and timestamp. `frames.csv` maps source to B01. `verified.json` records counts, sample peaks and digests. `--layers-only` adds the matte sets to a verified take that lacks both sets.

The cut01 checker flagged static Fair intervals. Those holds match the capture, including the identical receipt from local 98 through 167. Both source WAVs have been checked against the delivered samples. The five movies, two WAVs, four CSVs, twelve layer PNGs and two layouts reproduced byte for byte in `reproduce01`.
