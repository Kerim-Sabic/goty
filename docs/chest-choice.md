# Free chest choice

Run `node --no-warnings tests/chest-choice.mjs` with GAME_URL set to a numeric IPv4 loopback root including its port and trailing slash. Use `--webkit` for the WebKit pass and `--before` for the 8700 baseline. The baseline requires the old ready message, missing prize on Hero and absent choice instruction. Both modes check the real prize on the chest screen.

Each guest starts empty. The test removes the in-memory service opt-in from the served document, allows same-origin GETs only and blocks sockets. It uses ordinary taps and reloads without writing a save fixture. The Serbian guest requests reduced motion. No shop or paid action is exercised.

1. Win the introduction and check the locked chest at one round. Follow Play a round and complete two more To Scale rounds.
2. Compare Hero to `nextPrize(save)`. Preview Mage, then locked Emberfall Mage. The locked selection must stay disabled and the actual prize must remain Emberfall Knight. Strict mode checks the alternate instruction both visually and via the chest's accessible description.
3. Back out of the unopened chest. Equip Cloudbreak Mage, reload, confirm Emberfall Mage, double tap Open at its original position and verify that Wear is initially disabled. Compare the complete saved player to `collect(save)` before deliberately wearing the item. Reload again.
4. Complete three more rounds. The equipped Mage already owns Emberfall, so Knight is the fallback. Previewing Knight must not suggest a change. Equip Cloudbreak Rogue and reload to verify the new Emberfall Rogue offer. Repeat claim, wear and persistence checks.

Each finish checks history length, cumulative XP from actual scores, scouts in both player records, banners, gold and free entitlement count. After round six each guest has four banners, six scouts, zero gold and two new free skins. Preview, equip, claim, wear and reload checks compare the full saved player and those world balances. The test does not freeze the rest of the simulated world.

## Served evidence

8700 reproduced the missing Hero prize in all four languages. On 8710 the four journeys passed the visible text, accessible label or description, guard, save and balance checks after scrolling. The ready row named the same prize as the unopened chest. The hint named the alternate reward and the Cloudbreak step.

### Discoverability

The script reports initial viewport exposure separately from whether the content can be read after scrolling. It measures the vertical intersection with the viewport and clipping ancestors on the first Mage preview. These are CSS box measurements, not counts of visible glyphs.

| Guest | Viewport | Chest visible / full px | Hint visible / full px |
| --- | --- | --- | --- |
| English | 390×844 | 104 / 104 | 20 / 20 |
| Serbian | 320×568 | 54 / 54 | 35.81 / 40 |
| Bosnian | 568×234 | 10.03 / 48 | 0 / 40 |
| Croatian | 360×740 | 111.45 / 125 | 0 / 40 |

## Showing the choice before scrolling · 8711

Use a full-width card on smaller phones. In short landscape, put a ready chest and its instruction immediately after the hero controls. The level and other links remain in the same scroll area. No forced scroll or focus change is needed.

Both browsers passed the four guest journeys. Immediately after choosing the Mage portrait, the chest and its instruction were fully visible in the original scroll position. The regression now fails on a clipped line.

| Guest | Chest height | Instruction height |
| --- | ---: | ---: |
| English | 104 px | 18 px |
| Serbian | 54 px | 36 px |
| Bosnian | 45 px | 36 px |
| Croatian | 54 px | 36 px |

Each guest saw the Knight, then Mage after equipping, Knight again when Mage was ineligible for a duplicate and finally Rogue after switching. Opening changed only the recorded chest count and collection. Browser checks do not establish native screen-reader output.
