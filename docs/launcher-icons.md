# Witlands launcher studies

31 December 2026 · The [small-size comparison](../design-log/launcher/comparison.png) led to **Pip**. The orange face, one high ear and broad pale muzzle stay distinct at 29 and 16 px. Skykeep gives a more literal view of the floating world, but its streams shrink to two lines. Compass has the simplest outline and the weakest connection to an individual character. The earlier helmet is retained with the identity sources.

## Integration

All generated paths below start at `.cache/quality/amrudin/launcher/` inside the Witlands checkout. The app uses the six selected PNGs from `assets/identity/pip/`. The [Play listing image](../store/art/play-icon.png) stays outside the runtime. The renderer and packer never edit the app config or the existing `assets/identity/` files.

| Selected file | Format | Intended use |
| --- | --- | --- |
| `pip/ios.png` | RGB 1024² | Flat Expo icon, full square |
| `pip/foreground.png` | RGBA 1024² | Android adaptive foreground |
| `pip/background.png` | RGB 1024² | Android adaptive background image, full bleed |
| `pip/monochrome.png` | RGBA 1024² | Android themed layer, white ink with shape in alpha |
| `pip/splash.png` | RGBA 1024² | Transparent splash, contain at existing width 196 over #101A2B |
| `pip/favicon.png` | RGB 64² | Web favicon |
| `pip/play.png` | RGBA 512² | Play listing, opaque 32-bit sRGB, 283,654 bytes |

`comparison.png` shows production followed by the three alternatives on soft and dark backgrounds. View it at actual pixels. Left to right after the 88 px reference are flat icons at 60, 40, 29, 16, Android round and squircle at 48, round at 24, and themed at 48. “None” means no explicit themed layer in the original config. Masks approximate launcher shapes. `masters.png` shows 320 px crops of the complete squares. [Selected Pip](../design-log/launcher/selected.png) shows the splash at the current display width, a masked listing preview, and 64, 32 and 16 px samples.

## Rebuild from this checkout

Use a fresh Blender process for the editable sources. These commands used Blender 5.2.3, Python 3.12, Pillow 13.0 and NumPy 2.5.5. The comparison sheet uses Windows Arial Bold.

```powershell
& 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe' --background --factory-startup -t 4 --python-exit-code 1 --python art/launcher/render.py
py -3.12 -B art/launcher/pack.py
py -3.12 -B tests/launcher-icons.py
```

The parametric models use the project's realm sculpting and sky light tools. The tabby is freshly modeled after the scale game's Pip. The island, castle and compass are independent models. Each of `pip/`, `keep/` and `compass/` contains its editable `<key>.blend` subject, transparent `subject.png`, material-ID pass `matte.png` and full-bleed `sky.png`. The sky and stencil passes are generated from `art/launcher/render.py`. Materials beginning with @ open transparent details in the one-ink stencil. The packer resizes each pass and makes the flat and adaptive compositions independently. No marks, text or mask edges are painted onto the exports.

## Checks and limits

- [Apple app icon guidance](https://developer.apple.com/design/human-interface-guidelines/app-icons) and [Expo's PNG workflow](https://docs.expo.dev/develop/user-interface/splash-screen-and-app-icon/) checked 31 December 2026. Keep the main subject centered and let the system round the square. The flat 1024 px icon is opaque. The separate splash has transparency and a visible width of about 101 px at the current setting.
- [Android adaptive icons](https://developer.android.com/develop/ui/compose/system/icon_design_adaptive) checked 31 December 2026. Each layer represents 108 dp square. The previews remove 18 dp per edge before masking. All six foreground and monochrome layers fit inside the central circle of diameter 66 dp. The pixel test includes the outside corners of all nonzero-alpha pixels. Pip measures 54.32 × 52.21 dp with a maximum radius of 312.00 px against a 312.89 px limit. Its themed layer reaches 311.62 px. The 24 and 48 px simulations retain open interior details.
- [Google Play icon specifications](https://developer.android.com/distribute/google-play/resources/icon-design-specifications) checked 31 December 2026. The 512 px listing image has no outer shadow or baked corners. A simulated 30% corner radius removed zero foreground pixels in the 1024 px source, measured against the rendered sky with a tolerance of five channel values. Both the listing image and favicon match direct reductions of the selected master.
- The local Android prebuild declares all three layers for round and regular icons. The pixel checks compare the packaged source assets against the selected exports. OS masks, device-specific parallax, splash timing, installed launchers, store processing and native builds have not been verified.
