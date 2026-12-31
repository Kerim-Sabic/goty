# To Scale comparison objects

Use each model as one specific specimen. The challenge asks for the distance between the listed endpoints. The dimensions of a different backpack, bicycle or other item may vary.

## Specimens and sources

The following links identify the categories using [Wikidata structured data under CC0](https://www.wikidata.org/wiki/Wikidata:Licensing). Checked on 31 December 2026. I found no single applicable physical measurement for the modeled specimens in those category entries. The project sets the dimensions below in [build.py](build.py). The meshes and decorations are original. No images or models came from Wikidata.

| WebP stem | Object category | Measured endpoints | Target |
| --- | --- | --- | ---: |
| duck | [Rubber duck](https://www.wikidata.org/wiki/Q851478) | Tail to beak | 10 cm |
| cone | [Traffic cone](https://www.wikidata.org/wiki/Q694547) | Base to upper rim | 50 cm |
| mug | [Mug](https://www.wikidata.org/wiki/Q386215) | Bottom to rolled lip | 9 cm |
| backpack | [Backpack](https://www.wikidata.org/wiki/Q5843) | Base to top including carry loop and mat | 46 cm |
| chair | [Chair](https://www.wikidata.org/wiki/Q15026) | Floor to top rail | 82 cm |
| scooter | [Kick scooter](https://www.wikidata.org/wiki/Q502057) | Rear to front tire | 86 cm |
| camera | [Point-and-shoot camera](https://www.wikidata.org/wiki/Q12793935) | Base to viewfinder housing | 8 cm |
| cactus | [Cactaceae](https://www.wikidata.org/wiki/Q14560) | Pot base to flower | 28 cm |
| suitcase | [Suitcase](https://www.wikidata.org/wiki/Q200814) | Floor to retracted handle and tag loop | 55 cm |
| bicycle | [Bicycle](https://www.wikidata.org/wiki/Q11442) | Rear to front tire | 1.80 m |
| arcade | [Arcade cabinet](https://www.wikidata.org/wiki/Q1349717) | Floor to upper side rail | 1.72 m |
| piano | [Upright piano](https://www.wikidata.org/wiki/Q3382191) | Floor to closed lid | 1.21 m |
| teapot | [Teapot](https://www.wikidata.org/wiki/Q245005) | Base to lid knob | 18 cm |
| postbox | [Pillar box](https://www.wikidata.org/wiki/Q58663) | Floor to finial | 1.50 m |

The upright's 121 cm height and 153 cm width have a real-world analogue in the U1 listed in [Yamaha’s upright brochure, page 10](https://data.yamaha.com/files/download/brochure/6/332556/AP6396_Upright_Brochure.pdf#page=10) and [Worldwide Piano’s instrument listing](https://worldwidepianostores.com/product/yamaha-u1-48-upright-piano-for-sale/). Checked on 31 December 2026. Depth varies between these sources. The original model measures 62.3 cm deep including trim. Only its height is scored.

## Applying the measurements

Each entry in [sizes.json](sizes.json) points to `assets/scale/{id}.webp`. The height is measured along local Z and length along local X before display rotation. The generator evaluates the bevels and computes meters per model unit from the span between the extreme mesh vertices on that axis. The shadow-free beauty pass gives the projected width and height at alpha above 0.5.

The sprite canvas is 768 × 768 px. The 15° camera sees a combination of height and depth. The pixel density is the camera's unforeshortened horizontal scale divided by meters per model unit. Preserve the entire canvas, including transparent margins, and use this calculation for both members of a pair.

```text
drawnSide = 768 * displayPixelsPerMeter / item.pxPerMeter
left = centerX - drawnSide / 2
top = baselineY - drawnSide * 722 / 768
```

The lower edge of the solid mask is y = 722 in top-left image coordinates. The last covered zero-indexed row is 721. The shadow extends below this edge. Keep the two objects on the same baseline. Avoid rescaling from visible height, which includes projected depth.

## Build and inspect

From the project root run the existing Blender 5.2 studio and Python with Pillow.

```powershell
$blender = 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe'
& $blender -b --factory-startup -t 4 --python-exit-code 1 -P art/benchmarks/build.py
python art/benchmarks/proof.py --passes
```

The build calls the shared setup, light rig and sprite capture directly. It renders a 1536 px beauty pass at up to 100 samples and a 36-sample shadow pass per model. Temporary passes stay under `.cache/benchmarks/final/`. Append `-- --preview duck mug` to the Blender command for a quick cache-only preview, or `-- --ledger duck mug` to rebuild selected finals and refresh the metadata after one full build. The driver never writes the shared anchor ledger.

For a checkout without intermediate passes, run `python art/benchmarks/proof.py`. It checks the 14 transparent WebPs and writes `contact-100.png`, `contact-200.png` and `comparisons.png` in `.cache/benchmarks/`. Each pair shares a physical magnification. The optional control uses the existing TV and fridge art. These sheets are design checks, separate from the app renderer.
