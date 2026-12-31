# Web Audio retention

After a six-family guest wardrobe tour, Chromium retained **18,769,616 bytes** of decoded effects and ambience on the revised export. The earlier export retained **31,274,576 bytes**. The 12,504,960-byte difference came entirely from older cheers. The same five sound categories were sampled on both exports at 48 kHz.

| Live decoded payload after browsing | Earlier export | Revised export |
| --- | ---: | ---: |
| Wardrobe | 15,390,720 (48 takes) | 2,885,760 (9 takes) |
| Other short effects | 3,599,504 | 3,599,504 |
| Long clips | 11,520,000 | 11,520,000 |
| Field event | 385,920 | 385,920 |
| Pinned navigation | 378,432 | 378,432 |

## Cache decisions

[The cache](../src/effectCache.ts) charges each successful decode by frame count × channel count × four bytes. The [Web Audio specification](https://www.w3.org/TR/webaudio-1.0/#AudioBuffer) defines the channel sample format. [Decoding uses the context sample rate](https://developer.mozilla.org/en-US/docs/Web/API/BaseAudioContext/decodeAudioData), so the number of entries that fit can vary.

| Group | Policy | Full local inventory at 48 kHz |
| --- | --- | ---: |
| Physical contacts | Pin on successful demand, synchronous hits | 33 takes, 1,335,360 bytes |
| Ordinary short sounds | 4 MiB, room for the opening warm set | 99 takes, 15,494,504 bytes |
| Cheers | 3 MiB, room for a whole family | 48 takes, 15,390,720 bytes |
| Long clips and fields | Shared 12 MiB and three entries maximum | 33 long takes, 190,080,000 bytes and 18 fields, 6,522,240 bytes |

Each of the three bounded groups evicts its least recently requested entry first. Reusing a pending request refreshes its priority. An older preload that finishes late can discard itself. An individual take larger than its budget still reaches its caller without displacing the existing set. Failed requests and decode errors release their slots immediately. The fixed contact catalog is counted separately. Only the 12 navigation contacts were needed during the tour.

The 19 MiB ceiling applies to retained, evictable PCM. In-flight decodes, active sources, pinned contacts, streaming music, codec internals and browser memory overhead are outside it. The cache has no player or stop handles. [Source nodes acquire buffer contents on start](https://www.w3.org/TR/webaudio-1.0/#acquire-the-content), so releasing a cache reference leaves playback alone. The HTML media and native player pools keep their existing policies.

## Reproduce

Use a local export from before the change on port 8419 for comparison. For a fresh revised export, start the host in a separate terminal from the project root. Choose an unused scratch path for subsequent builds.

```
node_modules/.bin/expo.cmd export --platform web --max-workers 2 --output-dir .cache/quality/amrudin/retention/site
node tools/host.mjs .cache/quality/amrudin/retention/site 8440
```

```
node --test tests/effect-cache.test.mjs
node tests/mix-retention.mjs 8419 baseline
node tests/mix-retention.mjs 8440 verify
node tests/mix-endurance.mjs 8440 chromium recovery
node tests/mix-endurance.mjs 8440 chromium late
node tests/keeper-audio-play.mjs 8440 webkit
```

[The tour](../tests/mix-retention.mjs) decodes 231 real local files separately in an offline context. A fresh browser page then loads the loopback game and records the actual decoder results via weak references. Two Chromium garbage collections before each snapshot reduce transient retention. Reports under `.cache/quality/amrudin/retention/` contain decoded sizes, request names, playback starts and ends, and the remaining live buffers. Measurements cover reachable buffer payload, without attempting to infer browser process memory. Field selection and collection timing can vary.

Both exports recovered from one HTTP 503 and one invalid MP3. Rapid alternation between two recent looks caused zero additional Harbor requests. Returning to Cloudbreak on the revised export decoded four evicted takes again, two for the previous slot and two for the selected slot. The baseline reused all four. All six navigation starts on each run occurred before the next microtask after source creation. This measures scheduling only.

Three distinct field loads displaced the active sky bed. The original voice continued until simulated blur, its 5,760,000 bytes became collectible and focus resumed one loop. The Chromium recovery and late-response checks passed 6/6 and 7/7. WebKit passed the Canal Keepers media regression. Native devices, physical speaker latency and slow mobile networks remain untested.
