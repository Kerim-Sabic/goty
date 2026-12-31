# Petalreach · First step

Unpublished Google Play feature graphic. The selected image shows Pip taking a step onto the jade span as a blossom blows across it. This is a staged Blender illustration of a completed crossing. Gameplay uses a different camera.

The two studies use the original Petalreach garden, bridge sections and measuring posts, the realm blossom and lantern models, and the scale game's painted cat mesh, eyes, nose and whiskers. Both use perspective cameras focused near Pip's eyes. Neither depends on launcher artwork.

## Selection

The [comparison sheet](../design-log/launcher/feature-comparison.png) puts each 1024 × 500 view beside its 256 × 125 reduction. The daylight view won independent review. Its open sky separates the ears, and the pale green planks contrast with the orange fur. In the festival view the lanterns and pagoda compete with Pip's outline. The final daylight camera separates the tail from the hanging lamp. A neutral indirect bounce reduces the green cast on the chest. The near forepaw swings forward while the other three touch the deck.

## Export checks

[Google Play's preview asset requirements](https://support.google.com/googleplay/android-developer/answer/9866151?hl=en) checked 31 December 2026 specify 1024 × 500, either JPEG or 24-bit PNG without alpha. The guidance calls for a central subject that can tolerate cropping and overlays, including use as a preview-video cover. The full-bleed RGB PNG is 598,191 bytes. The 3 MB ceiling is a project budget. There is no lettering, badge, interface or promotional claim.

The evaluated cat geometry including whiskers spans x 137–505 and y 83–379 in the selected view. The nearest eye center is 98.6 px from the image center. At 256 × 125 the eyes remain 14.8 px apart. The test's 50 px edge guard and 80 px central radius are local stress checks. Google Play may crop or cover other areas. No store submission or device preview has been performed.

## Rebuild

From the repository root, with Blender 5.2.3 on PATH and Python 3.12 with Pillow, run each view in a fresh process. Cycles renders two 2048 × 1000 masters in sequence using the existing crossing studio. The packer reduces the selected view once. The comparison sheet and camera measurements remain in local scratch storage.

```powershell
blender -b --factory-startup -t 4 --python-exit-code 1 -P art/feature/render.py -- day
blender -b --factory-startup -t 4 --python-exit-code 1 -P art/feature/render.py -- festival
py -3.12 -B art/feature/pack.py --select day
py -3.12 -B tests/feature-art.py --proofs
```

Omit `--select day` to rebuild the comparison alone. Omit `--proofs` to validate only the delivered PNG in a checkout without local render passes. The proof checks compare decoded pixels, since file compression and GPU sampling can vary between builds.
