# Witlands · Your Mind Builds Worlds

B01 is a private English campaign film. Follow Pip from a broken cedar bridge to the shared Lantern Fair. Start with the 60-second portrait for phone review or the 60-second landscape for a large screen. The shorter edits change the story order. All footage plays at the original speed.

[Character guide](art-bible/README.md) · [Script](scripts/brand.md) · [Storyboards](storyboards/brand.md) · [Camera sources](animatics/) · [Gameplay sources](gameplay/) · [Original sound direction](music/direction.md)

[Five individual films](shorts.md) · [Six offline playable previews](playable/README.md) · [Icon studies](identity/README.md)

## Screening room

In the project outputs open `brand/review-02/index.html`. Choose a story, edit, picture and sound caption language. On a paused film, changing the picture preserves the playback position. The sources panel follows the selected cut. It also links to the original edits, individual stems and lossless masters. The [store set](store-screenshots/README.md), game demos, artwork and icon studies open locally.

To build another review alongside existing deliveries, run `node creative/screening.mjs ../../outputs/brand review-03`, then `node tests/screening.mjs ../../outputs/brand/review-03 .cache/quality/screening`. The builder hashes 40 MP4 files, checks for the mix and six stems, embeds 40 caption files and extracts a poster from each film. It expects the existing delivery folders, including `store-03`. Keep the review folder next to those files.

Chromium and WebKit checked source and poster selection for all 40 files, four caption languages, linked files and compact controls. Chromium confirmed the decoded 1080 × 1350 picture at the seven-second switch. The WebKit automation player reported the dimensions of its viewport and tested controls only. See [reframing and checks](editing-projects/social.md) for the 10 additional feed editions.

## Local delivery

In the Witlands project folder open `outputs/brand/your-mind-builds-worlds-01`. Large media and source takes stay there or in the local production cache. Git contains the editing software, production notes and small reference art.

| Cut | Frames | Opening and payoff |
| --- | ---: | --- |
| 60 | 1,440 | Dawn, Survey, bridge crossing, four games, a shared light and the city |
| 45 | 1,080 | Pip reaches out. Geography and a path connect the bridge to the Fair |
| 30 | 720 | An unfinished lamp. Survey intervenes before the group returns to finish it |
| 15 | 360 | A hesitant paw, the player’s measurement and the crossing |
| 6 | 144 | Reach, final estimate, bridge mechanism and signature |

Each MP4 follows `B01-{seconds}-{orientation}.mp4`. W is 1920×1080 and V is 1080×1920. Each has its own 3D camera. S is 1080×1080 and F is 1080×1350. The two social versions use reframed HD pictures, including scaled inlays. The gameplay captures include higher resolution sources. The final film is HD.

- `masters` contains two 60-second lossless RGB MOVs with stereo 48 kHz 24-bit PCM. Use a player that supports H.264 4:4:4 RGB.
- `sound/{seconds}` contains the full mix, six synchronized stems, cue sheet and measurements. Combine the six stems once at unity to recreate the mix. There is no dialogue. The music and effects mix is the master.
- `captions` contains optional WebVTT for English, Bosnian, Croatian and Serbian Cyrillic. These are sound descriptions for all four picture shapes. The rendered signs and interface are in English.
- `checks` contains per-frame source maps, encode measurements, title OCR, contact sheets and a reconciliation of frame order, camera logs, audio and completed screenings. The two social contact sheets are at the top level.
- `B01-edit.zip` contains 32 lossless reels, source and gameplay audio, exact media hashes, licensed in-game effects for this mix and editing tools. The versioned code here also includes the caption exporter and QA checks.

## Picture and sound decisions

The genuine guest Survey moves from 3.0 to 5.0 m with a 2.0 m rail. Lock starts at frame 287.472. Its attack runs into the 3D hinge. The walking sound crosses the occluding post unchanged in time. Pip reaches the far bank before the water drop at frame 454. The clock matches the sun, and the globe is the Hanoi Daily. Scale has nine real frames at 100/100. The path crosses two numbered beads. The LIGHT attempt does not win.

The Lantern Fair was captured on an isolated shared test realm. The confirmation spends 50 crew gold, 312 to 262, and reaches Flying koi. Both actions share the original frame 866. The player can cancel before confirming. The city pullback and inscription are cinematic scenes. The measured middle patch of the outgoing brass now reads about 107 to 110 against about 104 on the next frame. Pip’s paw closes the key over frames 1318–1336.

[Mix](editing-projects/mix.py) uses original Sound takes, actual player contacts and existing game effects. [Short mixes](editing-projects/short_audio.py) use independent 30 and 45 second arrangements and edited musical passages for 6 and 15. The [generation settings](music/cue-settings.json) preserve creative direction. The recovery set uses exact waveforms because regenerating a take can change the performance. No additional ElevenLabs credits were used for the film mix.

## Rebuild and inspect

Use Python 3.12, NumPy and FFmpeg with ffprobe. Extract the archive in an empty working folder for editing. Commands below start there. For the full checks use the repository’s matching `creative` sources. Never unpack over active work. Choose new output paths on each run. The six music and ambience originals are matched by digest.

```sh
py -3.12 -B creative/editing-projects/recovery.py B01-edit.zip --verify
py -3.12 -B creative/editing-projects/mix.py audio/60 --sources B01/takes
py -3.12 -B creative/editing-projects/short_audio.py short --sources B01/takes
py -3.12 -B creative/editing-projects/assemble.py B01/reels --cut picture
py -3.12 -B creative/editing-projects/master.py picture audio/60/master.wav masters
py -3.12 -B creative/editing-projects/deliver.py B01/reels edits audio/60 short --gates WV
py -3.12 -B creative/editing-projects/deliver.py B01/reels edits audio/60 short --gates SF
py -3.12 -B creative/editing-projects/captions.py captions
```

For a camera rebuild use the take names in [assemble.py](editing-projects/assemble.py). The selected Cycles passes used a 120-pixel unit at 16 samples with two camera gates. The sources in [animatics](animatics/) also contain earlier blocking studies. For the selected reels the 80-frame bank and 168-frame Fair underlay are W only. Camera and gameplay recaptures require the game assets and their own documented setup.

## What was checked

In the January 1 pass the twenty delivery files covered 14,976 frames. Each file passed a complete decode, constant 24 fps timestamps, nonblank picture check, source mapping and AAC alignment to the PCM mix. Decoded loudness ranged from −17.3 to −17.2 LUFS, peak at most −2.1 dBTP. No sample lag was measured at the tested transient. The Windows English OCR pass recognized both title lines in all twenty exports, ignoring punctuation. Checks across 2,072 pose records found at least two planted paws during the crossing and less than 0.001 mm gap in the key-contact model.

All 20 files completed 60 local Chromium runs at 1×, ½× and ¼×. The verified runs logged no dropped frames or playback stalls after startup. Slow playback uses a 360-pixel viewport. The player is muted, with separate audio analysis. The Fair terms are small at phone width in landscape. Review portrait for fine text. Validate commercial rights, device playback and placement-specific safe zones before circulation. These films have no distribution approval or store submission.

The 20-file checker uses the delivery sound folder and a separate directory from each [playback run](quality-control/play.mjs). Pass `--poses` on the original render machine and `--strict` to require all 60 runs. Use the Windows [OCR script](quality-control/read-sign.ps1) with the MP4 folder and a fresh evidence directory. [inspect.py](quality-control/inspect.py) checks the reports against the actual exported files.
