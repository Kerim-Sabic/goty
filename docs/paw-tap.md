# Paw tap · To Scale in Play

Approved take 3 uses the Scale cat and football. The cat faces left, leans over three planted paws and touches the ball on cells 7–8 (583–667 ms at 12 fps). The ball rolls left and slows as the paw retracts. Hold cell 15. No audio. Shadows are baked in.

## Placement and release

Use the same rectangle for both posters and each atlas cell. For square terrace side S, the origin is (72, 96) × S/512 and the extent is (384, 256) × S/512. Use row-major order across four columns and four rows. Keep the original orientation and omit additional contact shadows.

Approved files in `.cache/quality/mesa/paw-final/` match `assets/games/`.

| WebP | Pixels | Bytes | SHA-256 |
| --- | --- | ---: | --- |
| paw-tap.webp | 1536×1024 | 164046 | 7193c01c6cdb9b62ecf1cabacb580bbb73d3d18bab32bf8088b9e0771759edc8 |
| paw-start.webp | 384×256 | 21646 | 7073de27c9fcd5671bd37cdd9ad277133a6e5f58b53afc56acbb77f03d8e4e57 |
| paw-rest.webp | 384×256 | 22204 | f6bf7d4939a87275f34ea927387900e2e0a9991935b78e4918a27c6fc853b2e1 |

## Rebuild

Run from the project root with Blender 5.2, Python with Pillow and FFmpeg with libwebp. Choose unused staging directories under `.cache` on each run.

```sh
blender -b --factory-startup -t 3 --python-exit-code 1 -P art/games/paw.py -- .cache/paw-check/frames
python art/games/paw-pack.py .cache/paw-check/frames .cache/paw-check/encoded
python tests/paw-tap.py --compare .cache/paw-check/encoded
```

The approved renders repacked byte-for-byte. A fresh three-thread Blender render passed the comparison with identical bounds, eight atlas alpha pixels changed and peak channel mean difference 2.050/255. Expect some render variance. Both sets have 16 distinct masks and exact alpha registration between the posters and cells 0 and 15. The approved cells have at least 13 transparent pixels on each edge.

## Served checks on 8699

Serial Chromium and WebKit, isolated English guests, DPR 2, loopback GET only. Complete the opening Scale placement, open Play, select Lockpick then To Scale. Compare each successful Paw response against the staged hashes. Record decoded image layers and atlas offsets each animation frame while the preview group is opaque. Use a separate run for contact screenshots.

- At 390×844 the 266 px deck carried a 199.5×133 px crop. Both uninterrupted traces showed 0 through 15. From first observed poster to cell 0 took 233 ms in Chromium and 357 ms in WebKit, including load and decode. These are end-to-end observations of the configured 210 ms deferral. Cell 15 arrived at 1516 and 1656 ms respectively and stayed for at least another 666 ms.
- At 320×553 the 150 px deck carried a 112.5×75 px crop. Holding the atlas request for 895 ms in Chromium and 759 ms in WebKit left the opening poster in place. Both sequences then showed all 16 cells and held the final pose.
- Aborting the atlas left the opening pose visible throughout the sampled interval (over 1.4 s). Aborting the opening poster at 390 px restored the original separate ball and cat. With reduced motion at 320 px both engines showed only the rest poster and requested no atlas.
- All successful Paw response hashes matched. No empty sampled layer or page error occurred. One WebKit screenshot run sampled 7 then 9. The repeat without mid-motion capture recorded 8 too. These samples cannot guarantee every physical display refresh.

Local evidence in `.cache/quality/mesa/paw-final/verification/` includes the per-engine JSON traces and full PNGs. In `review.png` the upper row shows reach, stalled atlas and failed atlas. The lower row shows reduced motion, final hold and failed opening poster.
