# To Scale practice in short landscape

Run from the project root against two local exports. Set `GAME_URL` to a numeric IPv4 loopback URL with a trailing slash.

```powershell
$env:GAME_URL='http://127.0.0.1:8545/'
node --no-warnings tests/sight-short.mjs --before
$env:GAME_URL='http://127.0.0.1:8548/'
node --no-warnings tests/sight-short.mjs --strict
```

Each build gets 48 fresh guest challenges. The matrix crosses Chromium and WebKit, English and Serbian large text, 568×234, 568×320 and 844×390 CSS pixels, and four easy `sight-1` seeds. Set `ENGINE=chromium` and `SEEDS=344` to isolate the longest label pair. The script opens ordinary links, blocks external traffic and writes no game state. It reads the local journey before and after each round. The optional guest handshake is blocked too.

## Reproduction

- On 8545 open seed 344 in Serbian large at 568×234. The unit wraps, the top instruction overlaps the target name and the last 18 px of Lock fall below the viewport. End then Left followed by Lock also clips the comparison. Both engines reproduced this. The smaller readout and separate chosen and actual rows fit on 8546 and 8548.
- On 8545 drag the rail 26 px to the right in Chromium, release, then tap Reset as soon as it enables. All 24 profiles delivered pointer down, pointer up and touch end to Reset without a click. A second tap worked. The 8546 subset still missed the first tap. On 8548 the scene and rail cancel the browser's default touch movement during a drag.

On 8548 all 48 journeys completed without observations. All 24 turns retained the held reading. Across 264 inspected states, 136 included a magnifier. Each active control measured at least 44 × 44 CSS pixels.

## Coverage and limits

The checks compare normal and Fine travel, Reset, single steps, vertical drag, minimum and long decimal readings, image projections, baseline alignment, inset contents, label overlap, control reachability and the revealed score against the game core. In 24 cases the viewport turns to portrait and back during a drag. The script allows a cancelled gesture or a retained reading, then checks another step. Settlement requires one new local round and one history entry with the expected game and score.

Chromium uses touch drags. WebKit uses mouse drags. Both use touch taps. These are viewport changes in browser emulation. Physical rotation, native clients and ranked settlement remain untested.

Each run prints its directory under `.cache/quality/nabke/sight-short/`. Inspect the per-case JSON and matching screenshots locally. They include solutions. `--before` permits observations but fails incomplete journeys. `--strict` also fails on any observation.

The 8549 rerun of all 48 cases agreed with the 8548 candidate. Neither run required a second Reset after a drag. Each included 24 rotations. The baseline used 8545, where Chromium lost the first Reset in all 24 of its trials.
