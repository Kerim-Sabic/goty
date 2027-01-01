# To Scale · Discovery specimens

Three pairs share a question. How close does the smaller object come to half the larger one? Compare across the face for the first pair, then from base to top. The smaller spans are 52.5%, 53.6% and 58.4% respectively. These are private practice assets. The original benchmark ledger and seeded chain stay unchanged.

## Measurement ledger

Primary references checked 1 January 2027. The entries use 25.4 mm per inch. Where the cited rule or public summary gives no tolerance, the value is nominal. No zero manufacturing tolerance is implied.

- **pingpong** · diameter 0.04 m. The [ITTF Statutes 2026, §§2.3.1–3](https://db.ittf.com/sites/default/files/public/2026-02/2026_Statutes_v1_consolidated_clean.pdf#page=39) specify a 40 mm sphere weighing 2.7 g. Matte orange is one of the two permitted colours. The rule gives no dimensional range.
- **puck** · diameter 0.0762 m. [NHL Rules 2025–26, §13.1](https://media.nhl.com/site/asset/public/ext/2025-26/2025-26Rules.pdf#page=36) specify a 3 in diameter and 1 in thickness without a dimensional range. The rubber puck stands on edge facing the camera. Measure the horizontal span, excluding shadow.
- **tenpin** · height 0.381 m. [USBC Equipment Specifications, p. 20](https://images.bowl.com/bowl/media/assets/usbc/equipment%20specs/26_231-26-march-es-manual.pdf#page=20) give 15.000 in with limits 14.969–15.031 in (±0.7874 mm). The widest station is 4.766 in across at 4½ in above the base.
- **stumps** · height 0.7112 m. [MCC Law 8.1–8.2, 2026 edition](https://www.lords.org/getattachment/8c96a135-beff-4a46-b5c6-2a02a7245386/Laws-of-Cricket-2017-Code-4th-Edition-%282026#page=26) measures 28 in from the playing surface to the domed tops. No height range is given. The three stumps span 9 in and use 37 mm shafts within the 35–38.1 mm range. Bails and buried ends are excluded.
- **shuttle** · nominal launch stack height ≈56 m. [NASA’s Space Shuttle overview](https://www.nasa.gov/reference/the-space-shuttle/) gives 184 ft for the complete vehicle and 122 ft for the orbiter alone. The ledger retains 56.0832 m for conversion consistency only. Show the upright configuration with two boosters, external tank and orbiter, excluding the launch platform. [NASA’s STS-106 press kit](https://www.nasa.gov/wp-content/uploads/2023/05/sts-106-press-kit.pdf#page=52) informs secondary proportions. No stack tolerance stated. No markings.
- **elizabeth** · nominal height 96 m. [UK Parliament](https://www.parliament.uk/about/living-heritage/building/palace/big-ben/facts-figures/) gives this whole-metre height and four 7 m clock dials. The [Commons factsheet](https://www.parliament.uk/globalassets/documents/commons-information-office/Big-Ben.pdf#page=2) describes a height just over 96 m. Use the rounded tower figure, with no published tolerance. Big Ben is the bell.

## Reproduce

Run from the repository root with Blender and a Python environment containing Pillow.

Run `python tests/discovery-specimens.py` on a clean checkout to check the shipped assets against the measured projection in `art/benchmarks/discovery/projection.json`. The comparison sheet goes to `shipped-pairs.png` in the staging folder.

```sh
blender --background --factory-startup -t 3 --python-exit-code 1 -P art/benchmarks/discovery/build.py --
python tests/discovery-specimens.py --staged
```

The builder uses the existing studio light rig and workshop primitives. It stages six transparent 768 px WebPs, sizes.json and separate render passes in `.cache/quality/mesa/discovery/`. The test compares the 2× beauty masks, evaluated spans, camera calibration and decoded alpha bounds. It writes pairs.png for review at a common pixels-per-metre scale within each row.

Use pxPerMeter for the horizontal calibration. Vertical rise projects at cos(15°) of that scale and visible depth adds to the bounding box. Never infer height from the full bitmap. Only the named axis is calibrated. Surface finishes and secondary details are original interpretations.
