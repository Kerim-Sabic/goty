# B01 · From measurement to the vault

Shots 10–12 use three independent English guests on the 8700 web export. At 24 fps and 48 kHz, f624–767 spans samples [1248000,1536000). All ranges exclude the end.

## Editor handoff

Start at `.cache/quality/nabke/inserts/`. The three `source.mov` files are 2160 × 3840, full-range lossless RGB with stereo PCM. Each edit uses file frames [24,72), leaving at least 24 frames on either side. `handles02/<game>-W.mov` is the corresponding silent 2160 × 1215 wide source with the same indexing.

| Source | B01 range | Picture edit | What happens |
| --- | --- | --- | --- |
| `scale-take01` | [600,724) | [624,672) | Both start at 22 cm. Ruler down f632, 30 cm f647, up f650. Lock down f654 and release f657. The count starts at 0 and first reads 100/100 on f670. The map shows Grove captured on f682. |
| `line-take01` | [648,840) | [672,720) | Seed 4. Ten squares already played. Touch the active end f679, turn right, reach #3 on f694 and #4 on f705. The ink meets the beads on f695 and f706. Lift f708. The horizontal trail stays through f719 and all 24 outgoing frames. Continue f747, 25/25 f786, lift f788, Results f796. Only that later solve earns 100. |
| `lockpick-take02` | [696,792) | [720,768) | Seed 26. Four genuine keystrokes precede the handle. T down f727, up f730. Try down f733, release f736. Clues arrive on f742, 746, 749, 753 and 757. Two gold, one violet and two absent. Try 2/6 remains open. The 95 is the remaining value, with zero rounds completed. |

`edit01/` holds the six-second conform. Use the **silent** `W.mov` (1920 × 1080) or `V.mov` (1080 × 1920) with `contacts.wav` once from f624. `W_native.mov` keeps the 2160 × 1215 crops without resampling. The MP4s are viewing copies with the same contacts in FLAC. `frames.csv` maps every frame to its parent, touch, reading, pixel probes and hashes. `cues.csv` maps the paced voices to the edit and to B01 samples. Sample offsets point to the first captured non-silent render block. Use `peak_b01` for the strongest sample. `gates.jpg` pairs the wide and tall views at f624, 647, 670, 694, 706, 727, 736 and 767.

### Camera

Portrait keeps the whole view. Wide crops one intact image at a time, left 0, width 2160, height 1215. All coordinates are source pixels. No pointer, replacement label, joined HUD or timing change.

| B01 | Top | Framing |
| --- | ---: | --- |
| [624,633) | 1150 | Football and Pip, keeping the curved silhouette coming out of the globe |
| [633,672) | 2545 | Both names and values, ruler, Lock and count |
| [672,720) | 1760 | Corner and numbered pair with room for the pencil |
| [720,736) | 2580 | Whole keyboard and Try |
| [736,768) | 920 | Five dials with the bolt underneath |

**Reading limits.** The final 100 lasts just two frames inside the edit. The last dial still glints near f767. T starts entering the fifth dial on f727 and crosses its centre on f728. `fifth_ink` samples one pixel as the dial spins. Use the dial labels for letter and clue state.

The full wide sources keep the same crops until the action moves elsewhere. Scale follows the Grove footer from f682. Line cuts to the upper board at f754, after the pencil leaves the lower square, and to the real result at f796. Each companion CSV gives exact crop coordinates.

## Reproduction

Run from the game root. Use installed Node with TypeScript stripping, Playwright Chromium, PNGJS, Python with Pillow and NumPy, FFmpeg with libx264rgb and FFprobe. The recorder pins the loopback URL and checks the served bundle `index-03e74fa4c871c880c16d45fcf9d13c99.js`. Only local GETs are allowed. It aborts `_play`, blocks sockets and service workers, and dismisses the offline notice by touch. The clock advances to the nearest millisecond at each film frame. The replay links choose an English Easy Endless board. The solver supplies legal coordinates to the touch driver. Every placement and press goes through the running game. The save is read only to check the outcome.

Choose fresh labels for new footage. In PowerShell, run one phase at a time, inspect the rehearsal, and keep the three takes serial.

```powershell
function Record-InsertSet($label, $phase) {
  foreach ($game in 'scale','line','lockpick') {
    node --no-warnings --v8-pool-size=1 --max-old-space-size=384 creative/gameplay/inserts.mjs $game $label $phase
    if ($LASTEXITCODE) { throw "Check $game $phase" }
  }
}
Record-InsertSet small '--pilot'
Record-InsertSet layout '--fit'
Record-InsertSet performance '--sound'
Record-InsertSet camera '--take'
py -3.12 -B creative/animatics/inserts.py conform --take camera --paced performance
py -3.12 -B creative/animatics/inserts.py handles --sources-for conform
```

At 360 × 640 the keyboard and Try together exceeded the 16:9 crop. Both fit at 432 × 768, used at DPR 5 for the master. Native takes require over 10 GiB available memory and over 8 GiB free Windows commit. A 1.95 GB scratch limit includes earlier takes. Chromium closes before encoding. Use `--finish` on an intact recording that still needs encoding or checking. Give a partial recording a fresh run.

To conform the existing selections without playing again, choose fresh output names.

```sh
py -3.12 -B creative/animatics/inserts.py rebuilt --lockpick take02 --paced-scale clock
py -3.12 -B creative/animatics/inserts.py full-sources --sources-for edit01
```

## Sound and checks

Each native take contains `capture.json`, `frames.csv`, `inputs.csv`, `contacts.csv`, `selects/`, `stems/`, `contacts.wav`, `shot.wav` and `verified.json`. The uncut contacts match the embedded PCM. The WAV for the shot is a literal two-second slice, including any hard boundary. Never stack these copies. WAV sample numbers in the source tables are relative to the start of that file. Input rows before the first source frame document preplay.

The monitor checks the attack before and after each contact’s gain and records both output channels in 128-sample blocks. It leaves the player connected and excludes music, field accents and loops. The source movie uses the game clock plus measured render latency. Web Audio keeps running between PNG captures, extending the second pencil from f699 to about f722.

The edit instead uses paced guest performances, anchored on the first captured press. All 58 in-cut touch and click records matched by frame, target and coordinates. Take choice and pitch vary. Voices starting inside each cut finish naturally.

- `scale-clock` puts the score landing at f672.120, outside the edit, close to the source f672.000. The object contact rings until f676.728. An earlier pass at f671.864 sounded like a new press on the incoming board. Use the source for the later map load, which can delay the audio.
- `line-paced` keeps the in-game release. The final moves ran up to 1.8 frames late on the audio clock. The f708 lift registered at f709.024 and the pencil stopped at f709.920.
- `lockpick-paced` has one Try contact and the first dial turn together on f736.352. No vault-opening cue.

The first native Lockpick and one Line sound replay were rejected for duplicate Chromium render timestamps. Their folders have no verification marker. The recorder now uses a silent audio parameter to check continuity independently of those timestamps. New 360 × 640 pilots and live audio checks passed for all three. The selected native takes and the paced Line and Lockpick passes were verified with the earlier render-block monitor. The selected Scale sound pass used the sample counter.

All 24 sounds in `edit01` began within 0.56 frame of dispatch. The contact mix peaks at −6.88 dBFS. Both MP4s decoded to the same 288,000 stereo sample pairs as the WAV. Each of the 412 native frames, the corresponding 412 wide source frames and every edited RGB frame matched its reference on decode. Rebuilding the nine edit files from the preserved takes gave identical bytes. See `edit01/delivery-check.json` for the hashes. Both reviews played at 24 fps in headless Chromium with sound enabled and muted, reporting zero dropped frames. The contact sheets and decoded sound were reviewed separately. These checks cover the web export and digital output only.
