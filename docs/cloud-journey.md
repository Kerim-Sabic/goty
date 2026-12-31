# Local wardrobe journeys

Run from the project root using local web exports and the existing Playwright browsers. Each profile uses a new context with service workers blocked. Browser routing allows the loopback origin only. Screenshots live under `.cache/quality/mesa/cloud-journey/<port>/`.

```powershell
node tests/cloud-journey.mjs --before
$env:GAME_URL='http://127.0.0.1:8386/'
node tests/cloud-journey.mjs
node tests/petal-identity-play.mjs
```

The first command defaults to port 8383 and the second to 8385. A supplied `GAME_URL` overrides either default. To isolate one profile, set `BROWSER` to `chromium` or `webkit` and `LANG_ONLY` to one language code. Leave both unset for the full matrix including the separate no-bridge path.

| Locale | CSS pixels | Preferences | Persisted role |
|---|---|---|---|
| sr | 320 × 568 | Large, Calm | Barbarian |
| en | 390 × 844 | Standard, motion | Rogue |
| hr | 430 × 932 | Large, reduced | Knight |
| bs | 820 × 1060 | Large, motion | Mage |

## Evidence boundaries

Only the language, sound and display preferences are seeded. Three comparisons in the original expedition earn Canal Keepers and count as one distinct game. Top That, Lockpick and Line run through local seed 25 links using keyboard and touch controls. The script uses game-core solutions to drive these inputs. It checks that completed rounds actually increment the saved game counters. No unlock, inventory, outfit or bridge record is inserted by the harness.

The candidate path checks locks after one and three distinct games. After the fourth it exercises every Cloudbreak portrait, companion and cheer, the comparison controls and all four Ridge Post equips. It compares saved state before and after previews, checks role and skin after wearing, reopens the map, cheers on Hero, plays another To Scale round and switches through base and Canal equipment. The English no-bridge run starts with the ordinary opening round and checks that wearing Ridge Post preserves the absence of a bridge.

These tests cover browser rendering and local saves. They do not measure physical-device touch latency, native screen readers, live accounts, entitlement delivery or ranked progression.

## Baseline

Both engines passed all four profiles on 8383. Eight fresh guests completed 24 comparisons. The saved statistics contained only To Scale in all eight cases. The compact Serbian capture shows the existing two-row wardrobe and its bottom action at 320 × 568.

## Integration runs

The independent game-core sweep used four zero-score rewards for each selected game in each of 256 subsets. Of 2,048 outfit choices, 652 were eligible. No Stratosphere choice or set of fewer than four games enabled wear. Run with `BROWSER=core` for this check alone.

The first integration on 8385 passed ten journeys. The family icon stacked above the text and masked the active underline on compact screens. Wind Surfer and Kite Messenger hovered at rest. At 390 px the Wind Surfer boot ended around y=375 with the shadow near y=398.

The revised build on 8386 passed ten journeys with main-stage image decoding checked separately from the tiles. Across those guests we exercised 80 Cloudbreak previews with companion and cheer, 50 Ridge Post equips including re-equips, eight switches back to Canal and two fresh profiles with no bridge. The original Petalreach identity script passed all eight profiles on each of 8383, 8385 and 8386.

Compare `chromium-sr-locked.png`, `chromium-en-ridge.png`, `webkit-en-trial.png` and `chromium-hr-ridge.png` under the 8385 and 8386 screenshot folders. On 8386 the active tab has a visible gold underline and the boots meet the deck. The review sampled stills during playback.
