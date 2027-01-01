# Weather Scribe · A hat that fits

Cloudbreak’s Weather Scribe turns toward the Rain frog and casts a miniature of the Scribe’s hat. The frog braces, dips and tips the brim. Its feet stay planted. The paired cheer alone changes. The preview, four-game unlock, equipped still and solo companion use the existing paths.

## Reproduce

From the repository root with Blender 5.2, the project’s original wardrobe inputs and Pillow, run the following. If the Cloudbreak swatch is absent, generate it first with `python art/cloudbreak-wear/pack.py paint 1`.

```sh
blender -b -t 3 --factory-startup --python-exit-code 1 -P art/cloudbreak-wear/shoot.py -- stage-scribe
python -B tests/weather-scribe.py --stage
python -B tests/weather-scribe.py
```

The first two commands write private review frames and one sheet. The last reads shipped art. The normal `cheer 1` recipe uses the same choreography. Keep its twelve work PNGs in sync when promoting the sheet so a repack retains the performance.

## Review

Keep the 1,670 ms clock. The cast starts at index 2, the brim rides the head from 5 through 8, and index 6 doubles as the reduced-motion portrait. Both cuts use the neutral pose. No sound change.

Blender 5.2.3 GPU, three threads. The 1024 × 768 WebP retained all twelve raw alpha planes exactly. Across 256 px cells the minimum clear border was 13 px, the frog footline was row 242 and the boots ended on rows 236–237. The blue pixel check is a brim presence check. Inspect both eyes visually in the held pose.

Release SHA-256 `f809898703d6bc66d474ce4f96d047e2d39b303b3c4d779702f5a4f347c8f1d4`.

On local build 8632, Chromium guest preview via Hero → wardrobe → Cloudbreak → Weather Scribe → Cheer served this digest in all three sizes. At 390 × 844 EN and 568 × 234 SR large, the 280 and 109 px frames ran in order from 0 to 11. At 320 × 568 SR large with reduced motion the 135 px stage held only index 6. Both eyes were visible below the brim. On the second reduced-motion tap, a screenshot immediately after the sheet disappeared caught an empty platform on both 8627 and 8632. The still returned after loading. No runtime transition changes or native-device checks.
