# Android graphics check for Moments

Use [the optional JVM runner](../tools/android-clip-check.py) to compile the production Kotlin and Java and inspect the share card without a phone. The [portrait comparison](../design-log/native-moments/README.md) shows the results, including a reconstruction of an interrupted export.

## Run it

Use x86-64 Linux or WSL with OpenJDK 21, Python 3 and the repository’s installed dependencies. Node 24 is recommended. Node 22.6 or later with TypeScript stripping also works. A distribution without the optional type stripper can use Node 22.15 or later and the project’s TypeScript compiler. The runner sets the Java target to 17.

Start with the first command if your local cache already contains the [pinned artifacts](../tools/android-clip-deps.json). The second command downloads missing inputs, about 690 MB for an empty cache. Neither command installs anything globally.

```sh
python3 tools/android-clip-check.py --cache .cache/clip-deps
python3 tools/android-clip-check.py --cache .cache/clip-deps --fetch
```

- Supply `--java /path/to/jdk21/bin/java` and `--node /path/to/node` for alternate executables.
- `--compile-only` stops after the module compiles. Otherwise the scene tests must be present and pass.
- `--out PATH` selects a fresh output directory. By default results go under `.cache/quality/android-clip/`. Inspect `summary.json`, `logs/scene-junit.log` and `scenes/card-0.png` through `card-27.png`. Plans contain local file paths. Keep them in scratch storage.
- `--movie` writes the real pre-encoder 720 × 1280 planar data to `scenes/motion.yuv` (207,360,000 bytes). To inspect it, run the following from that output directory.

```sh
ffmpeg -n -f rawvideo -pixel_format yuv420p -video_size 720x1280 -framerate 30 -i scenes/motion.yuv -frames:v 150 -an -c:v libx264 -pix_fmt yuv420p -crf 15 -colorspace smpte170m -color_range tv check.mp4
ffprobe -v error -show_entries stream=codec_name,nb_frames,width,height,avg_frame_rate,duration check.mp4
```

## What ran on 31 December 2026

Two clean runs used WSL Ubuntu, OpenJDK 21.0.11-ea, Kotlin 2.2.0 and Node 22.22.1. One used a populated cache. The other used `--fetch --movie` with a fresh cache and a space in the output path. All 76 artifacts and the 21 embedded `classes.jar` files matched their SHA-256 pins. The runner uses Google Maven for AndroidX, Google's Maven Central mirror for React Native, and Maven Central for the other artifacts. Test execution remains offline.

Both runs compiled expo-modules-core 58.2.4 and the complete Witlands clip module against React Native 0.88.2 and Robolectric's API 37 classes. The runner generates the Expo release build constants and selects its sources without Compose. It produced 1,483 core classes and 26 clip classes.

[SceneCheck](../tests/native/SceneCheck.java) passed five tests using Robolectric 4.18.1 native graphics. It checks full-size portraits, older scenes and missing portraits, limited-range reference colours, independent strides and both orders of interleaved chroma, and a complete 150-frame timeline. Two runs of the revised renderer produced identical raw bytes. The local review copy decoded to 150 distinct samples over five seconds.

An empty offline cache listed all missing files. A modified JUnit jar stopped the run before compilation. An existing output directory was refused.

This checks the graphics and pixel data supplied to an encoder. It does not build an APK or exercise hardware MediaCodec, MediaMuxer, FileProvider, a receiving app or an OS share sheet. Device and iOS checks are tracked in [the release review](native-clip-review.md).
