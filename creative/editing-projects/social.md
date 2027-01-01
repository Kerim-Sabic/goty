# Witlands B02–B06 feed cuts

From the repo root use Python 3.12, NumPy, Pillow, FFmpeg with libx264 and ffprobe. Use fresh paths for 360 px pilots and the lead’s private export.

```powershell
py -3.12 -B creative/editing-projects/social.py ../../outputs/brand/short-stories-01 .cache/quality/nabke/social/pilot --pilot
py -3.12 -B creative/editing-projects/social.py ../../outputs/brand/short-stories-01 ../../outputs/brand/short-feeds-01 --export --reels .cache/quality/amrudin/film/work02
```

S renders 1080×1080 and F 1080×1350. Select with `--stories B02 B06 --gates F`. Optional reels replace MP4 pictures only for hash-matched B01 shots. Windows needs 7 GiB free commit.

Each frame uses one proportional crop. Navy margins protect Scale S and bridge result F. Frames start at zero.

| Story | Review points |
|---|---|
| B02 | Hanoi, 263 km and 84 pts at f190. Both endpoints hold f216–263. |
| B03 | Untimed study f0–47. Six beads to 100/100 at f196. |
| B04 | Compare the 2.0 m rail with 3.0 → 5.0 m. Check 100/100 at f168. |
| B05 | Pip at 30 cm f83, 100/100 f106. |
| B06 | 312 → 262 and Cancel from f33. Flying koi and 262 at f98. |

Each MP4 needs a completed `checks/` JSON, frame CSV and JPEG sheet. Verification covers 360 decoded thumbnails, 24 fps and one unchanged 48 kHz stereo AAC stream including packet timing. Check fine instructions, XP and title margins on phones, especially B03/B05 f255.

## Full exports

The private `short-feeds-01` package contains ten full-size cuts. The [checks](../quality-control/feeds.mjs) compare file digests, frame indices, OCR and playback logs. Run `play.mjs` separately for S and F, giving each all five matching files, with evidence directories `social-clock-S` and `social-clock-F` under one log root. Run `read-sign.ps1` on the same films, then `node creative/quality-control/feeds.mjs DELIVERY LOG_ROOT OCR_FOLDER` once per delivery.

All 3,600 encoded frames decoded. The 30 muted Chromium screenings each presented the complete sequence without a reported drop or post-start stall. Normal speed used the output dimensions. Half and quarter speed used a 360 px viewport. The AAC packets and timing match their source edits. Windows OCR read the wordmark and tagline at frame 340 in all ten movies. The earlier 4∶5 OCR rectangle omitted the second line, so the check now measures the actual inscription.

At 360 px, the separate counter in One Line is outside the crop. The complete route to six and the real score remain in view. The rotating title is tight at frame 255 and clear during the hold. Check fine instructions and playback on physical devices before distribution.
