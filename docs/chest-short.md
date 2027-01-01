# Outfit chest on short screens

Use a packaged loopback export and matching checkout. Run the baseline first, then change the port to the candidate.

```powershell
$env:GAME_URL='http://127.0.0.1:8568/'
node --no-warnings tests/chest-short.mjs --before
# Set GAME_URL to the candidate port.
node --no-warnings tests/chest-short.mjs --strict
```

Each browser starts fresh Serbian large 568×234 and English 844×390 guests. One opening round and five connected Endless rounds earn two prizes through gameplay. The harness never injects progress. It measures controls before scrolling and uses touch coordinates after bringing offscreen controls into view. The first free fitting is previewed locally, then exited via Back. The only permitted game writes are local guest gameplay and synchronization.

At three and six rounds, three rapid taps open one chest. Wear must stay disabled during opening. The trace records touch timing, sprite cells and loaded images from all three sheets. The first reward goes through the fitting and returns in 320×568 portrait. The second rotates mid-reveal. Both return to landscape, equip, revisit the island, reload and verify the rendered outfit and saved progress. Each inventory must match the core grant. Reopening without another three rounds must offer play again.

The baseline permits recorded placement issues. Strict rejects clipping, unreachable controls and sustained offscreen animation. Both modes reject incomplete journeys, missing images, unexpected operations and inconsistent inventory. Evidence folders under `.cache/quality/nabke/chest-short/` include per-profile JSON and screenshots. Frame samples reflect browser layout during emulation, without measuring physical panel cadence.

## Baseline 8568

Both engines reproduced the same layout issue. The compact Hero column showed 3 of 126 px of the chest link until scrolled. At 844×390 the full link fit. The chest screen itself retained a 568 px tall layout in both profiles. Play a round and Open chest began at y=492, wholly below the viewport.

After scrolling to Open, the first 93 px outfit image lay at y=−171 in Serbian and y=−18 in English. That left zero and 75 px visible respectively. The first fitting returned correctly in portrait. Turning back hid Wear. During the second reveal, rotating back into short landscape left 46 of the 93 px mage visible in Serbian. The accompanying JSON records the initial Hero link visibility separately from the reveal checks.

All four guests completed six rounds and returned to the map. There were eight grants from 24 opening taps. The first fitting and both reloads preserved the expected inventory and equipped outfit. No live purchase flow, device rotation or frame-rate guarantee is covered.

## Candidate 8570, 1 January 2027

Set `GAME_URL=http://127.0.0.1:8570/` on the loopback guest host. Run `node tests/chest-short.mjs --strict` and `node tests/chest-short.mjs --still` separately. Both check the initial chest link before any scroll, including after returning from the map. The still mode requests reduced motion from the browser. It requires a single final pose, three trusted taps inside 380 ms, an initially disabled Wear action, a saved outfit without an automatic change and an explicit Wear that survives reload.

In both engines a separate 390 × 844 English check with reduced motion reproduced an unintended equip on 8568. Two touchscreen taps on Open chest selected the knight and returned to Hero. The replacement Wear action now waits 380 ms on a static reveal. The prize appears immediately. The ordinary reveal keeps its animation and existing gate.

The eight candidate journeys completed 48 actual rounds. All 16 triple taps added exactly one outfit each. The first through third taps in reduced motion spanned 13–47 ms. Both browsers displayed a 50 px chest link at y=129 on compact Serbian and y=157 in English. The first outfit was fully visible at y=70–137 and y=91–214 respectively. The still and animated paths both kept the explicit changes through reload. [Captured views](../design-log/compact-collections/README.md) show the first and second prizes.
