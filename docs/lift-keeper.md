# Lift Keeper and Copper Mouse

Meridian slot 3 uses the original idle rig at both cuts. The scissor lift opens from the drive gear, raises the mouse to the glove and packs away as the wheel reverses. Poses 5 and 6 meet across the existing 766 ms cue. Reduced motion holds 6. The 1,670 ms clock, sound, wardrobe links and still portraits are unchanged.

## Reproduce from the repository root

Use the original wardrobe source rig, Meridian swatch cache, Blender with Cycles GPU and Python with Pillow.

```sh
blender -b --factory-startup -t 3 --python-exit-code 1 -P art/meridian-wear/shoot.py -- stage-lift
python -B tests/lift-keeper.py --stage
```

Only the private staging directory `.cache/quality/mesa/lift-keeper/` receives the twelve `3-cheer-0.png` through `3-cheer-11.png` frames and `3-cheer.webp`. Keep the raw work cache in sync on promotion. Run `python -B tests/lift-keeper.py` without flags to inspect the installed sheet read-only.

Blender checks the paw sphere against the posed glove surface and sole heights against their supports. The staged render had a maximum absolute contact offset of 0.00027 scene units and sole offsets under 0.004 on poses 1–10. The packed 4 × 3 sheet retained all twelve alpha masks with at least 11 clear pixels on every edge. The first pass repeated the opening mask on the last pose. That made the wardrobe check report only 95 silhouettes. The final pass keeps the same idle rig, drive wheel and feet. The mouse now rocks back 0.085 radians at the hinge on landing. Only its upper body changes between the first and last silhouettes. Both endpoints stay within the original idle comparison limits. The separate idle portrait uses a different resolution and compression.

## Wardrobe review

Open Hero → wardrobe → Meridian → Lift Keeper. Tap Cheer and watch the gear at both cuts. With reduced motion, tap again to release the held contact. Chromium on local build 8651 with just the staged cheer response substituted showed poses 0–11 at 129 px (320 × 568 Serbian large) and 243 px (1280 × 800 English). Pose 5 appeared 733 ms after the first visible pose on both runs. Reduced motion showed only pose 6 at both sizes. These are browser frame samples. Device audio latency was not measured.

On the first integrated build 8654 the four Chromium runs used the served sheet directly. All matched SHA-256 `5714aedc9d48e7da9ab8f6ce3b93121a4a977e9a63afaec75578160224b4dee9` (180,458 bytes). All twelve work PNGs matched staging. The visible sheet advanced through 0–11 in order and returned to idle at both sizes. Relative to the first visible pose, contact occupied 717–983 ms on desktop and 733–1,000 ms on mobile. Both reduced runs held 6 through the 1.9 s sample and returned to idle on tap.

## Final landing

On 8655, `python -B tests/meridian-looks-art.py --require-source` found all 96 distinct silhouettes and matched all 112 source alpha channels. The final release sheet has SHA-256 `f706be304489fb7a8dc6e7a393017b99fe913506129da372f0015f873f8a8118` and 180,844 bytes. The first-to-last difference covers a 50 × 54 pixel rectangle, with 64 pixels changing by at least half opacity. The dedicated test checks the difference is confined to the mouse and that the raised paw still meets the glove.

All four Chromium visits received that exact sheet. The 129 px performance showed poses 5–6 from 733 to 1,000 ms after the first visible pose. At 243 px these poses occupied 716–983 ms. Both full runs showed all twelve poses and both reduced runs held the fist bump. The separate [wardrobe loading checks](wardrobe-transition.md) cover rapid changes between outfits.
