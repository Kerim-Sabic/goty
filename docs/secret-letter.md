# Nobody Said That · sealed letter

The hand-off ornament is an ivory envelope with teal ribbon tails and a raised gold hand in coral wax. The palm glint echoes the game's hand icon. Keep the complete square and its baked shadow on both midnight and ivory. The approved release is `assets/games/secret.webp`, a transparent 288 × 288 lossless WebP of 46,830 bytes.

SHA-256 `88af887e69edfec942a20d08a81407b2d694365f0aeb7d21e2658503f58ca4f3`

## Clean rebuild

Run from the project root. Use a fresh directory beneath `.cache` each time. The renderer creates that directory and writes only `seal.png`. The packer reads the PNG and creates `secret.webp` beside it with exclusive creation. Both refused a repeat run against existing outputs.

```sh
blender -b --factory-startup -t 2 --python-exit-code 1 -P art/games/secret.py -- .cache/secret-check
python -B art/games/secret-pack.py .cache/secret-check
python -B tests/secret-letter.py --compare .cache/secret-check/secret.webp
```

For a read-only release check, run `python -B tests/secret-letter.py`.

## Verification

Blender 5.2.3 rendered the 512 px master with two CPU threads and 18 Cycles samples. Python 3.15.1, Pillow 13.0.0 and libwebp 1.6.0 produced the same WebP bytes as the promoted file. The PNG file hashes differed but all four decoded channels matched exactly.

The packer resizes with Lanczos, blurs the alpha by 1.9% of the output width, offsets the shadow down nine pixels at 37% opacity and clears the outermost pixel on each side. The release alpha bounds were (5, 42, 284, 263), exclusive of right and bottom.

| Sample width | Coral pixels | Gold pixels |
| --- | ---: | ---: |
| 50 px | 112 | 53 |
| 144 px | 840 | 436 |

These counts sample the wax interior on the resized release and rebuild. They check color separation. Inspect the raised fingers, cuff and glint visually at 144 px. At 50 px the key read is the sealed flap with a gold center.

The comparison allows at most one pixel of bounds variation and three levels of per-pixel alpha difference. On both `#071830` and `#FEF7E7`, the full image and stamp region must each stay within one mean absolute level per RGB channel at 288, 144 and 50 px. The observed maximum was zero across all six comparisons. These checks cover the asset and offline resampling only.
