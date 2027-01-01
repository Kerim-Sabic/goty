# Field study

Run from the project root with Playwright Chromium, Node with TypeScript stripping and FFmpeg. Supply a numeric loopback port.

```sh
node --no-warnings tests/field-study.mjs 8599
node --no-warnings tests/field-study.mjs 8599 --shortcuts
node --no-warnings tests/field-study.mjs 8602 --shortcuts --strict
```

Each run starts a new daytime guest, plays the opening, switches Music off in Settings and leaves Ambience and Effects on. No injected saves, scripted randomness, clock acceleration or puzzle submissions. The two local puzzles exit via Back. The recorder forks actual post-gain Web Audio nodes to an outputless worklet. Tap timings and takes vary. Times below are relative to the two stereo WAVs in `.cache/quality/nabke/field-review/8599-1798780321170/`. Both recorded at 48 kHz with zero detected gaps.

## What changes on 8599

- **realms.wav** — Petalreach 4.01 s, Meridian 11.02, Emberfall 16.85, Frostveil 23.64, Sunken Crown 32.22, Cloudbreak 39.73. All six had distinct accents within about 2 dB of the bed by unweighted RMS over their playback windows. I heard the water and ice most clearly. The low shifting sounds in Meridian and Emberfall were less distinct. A single 30 s `sky-1` loop at gain 0.3808 continued through every switch. Both channels at 6.711–9.730 s match 36.711–39.730 s sample for sample.
- **camera.wav** — Six fast visits in 4.93 s produced button contacts over wind, zero field starts. At 5.54–5.79 s the board panned 99 px. Zoom at 9.24 s shrank it from 1,159 to 378 CSS px during a Petalreach accent. No gain change at zoom. Both recordings had identical left and right samples. Scale entry at 9.78, realm change at 29.51 and Lockpick entry at 36.04 each retired the active accent with a 12 ms time constant and 55 ms stop. Puzzle bed changes let the previous loop fade for 180 ms. The next Petalreach event took 18.15 s after returning from Scale.
- **report.json** — `Game.tsx` routes map accents by page, world, night and Calm. The field layer has no bridge, garden, crew development or camera input. The progress finding is from source. The live guest had no bridge. Separately, 4,096 seeded `nextField` events per world and lighting condition gave mean same-realm intervals of 17.55 s by day and 28.08 s at night. No adjacent repeats, but 50.15% ABA triples, 100% for night Cloudbreak. With another realm sounding between visits, the same take returned 33.60% of the time, 49.65% for night Cloudbreak. These are scheduler samples, not listening statistics.

## Lockpick shortcut

On 8599 at 36.019 s a tap preceded the dive by 32 ms. Four paired trials confirmed an extra `key-soft` on every shortcut and none via the selected plot’s main action. On six fast exits the dive lasted another 70–156 ms and exceeded Back in five first-90-ms RMS comparisons. See `shortcut.json` beside the recordings.

On 8602 the shortcut test alone passed 8/8. Each launch produced one dive and one dismissal. Six interrupted dives had a 9 ms fade time constant with stop scheduled at +44 ms. Back was 2.37–14.78 dB above the dive in the first 90 ms. All 128-frame blocks fully inside 50–150 ms had zero dive energy. Two completed dives needed no cancellation. See `.cache/quality/nabke/field-review/8602-1798780567890/shortcut.json`.

## Direction to try

Keep the wind centered. Give a visible landmark one local accent after a settled visit, with a per-realm shuffle bag and cooldown surviving short exits. Favor the spillway after a watered Petalreach garden, while leaving natural drops available early. Pan within ±0.25 from visible screen position, ease toward center and about −3 dB in overview. Preserve centered playback on mono devices, Calm, mute and cancellation. Never localize hidden targets. These are proposals. No native output, device speakers or long-term player response measured.
