# Comparing Watchtower previews

`towerPreviews(w, player)` in `src/watchtower.ts` returns fresh records containing only `id`, `score` and `game`, ordered by ascending defense then ID. It reads the supplied world clock and the player's crew. An unknown player, missing Watchtower, ended season or fully revealed board yields no choices. It never advances, spends, scouts or attacks.

Use the first preview for **local practice** only when the existing Frontier suggestion is itself in the list. Keep visible targets, road actions, selected games, sharing, resume and live play ahead of comparison. Cycle the remaining previews on deliberate presses. Keep the scout action separate. Treat ID 0 as valid.

`inspectHex` controls preview eligibility, including territory protection, own land and routes. A score of 100 cannot be beaten. The filter accepts zero, though current defense bottoms out at 35. The helper does not use hidden ownership, capture times or loot to predict whether an attack will be possible. A scout may still reveal a ruin or a rival under temporary protection. An active shortcut can legitimately change reach through the core rules.

## Reproduction

Run `node --no-warnings --test tests/watchtower.test.mjs`. The controlled tests change tile properties in memory to isolate ties, center ID, shield decay and fog. The simulation uses generated practice worlds with the Cloud fleet seeds, every starting banner and eight starts spaced 28 days apart from 2027-01-01 UTC.

After taking the starter at 60, advance six hours with bots and build the Watchtower. Compare the regular Frontier choice and the cloud-only fallback from the same snapshot. Each policy scouts if needed and available, then attempts the revealed battle or ruin if possible. A separate first-visit comparison uses 60. The repeated comparison uses eight visits at six-hour intervals with scores 52, 68, 47, 75, 58, 72, 63 and 55. Counts exclude starter and bot captures.

| Board | Lower preview available | First captures, current → fallback | Eight visits, current → fallback |
| --- | --- | --- | --- |
| 91 | 28/32 | 23 → 31 | 129 → 221 |
| 169 | 46/48 | 26 → 42 | 265 → 327 |

The fallback reached 548 captures versus 394. The earlier exploratory policy reached 562 by also bypassing visible targets. Preserving those choices costs 14 simulated captures here. These are scripted scores and repeated visits, with no claims about player behavior or UI implementation.

## Browser QA

Run from the project root against existing local exports.

```powershell
$env:GAME_URL='http://127.0.0.1:8655/'
node --no-warnings tests/watchtower-play.mjs --before
$env:GAME_URL='http://127.0.0.1:8658/'
node --no-warnings tests/watchtower-play.mjs
```

Each journey starts with a fresh Chromium context, large text and reduced motion. The browser removes the test multiplayer marker from the HTML response, permits only same-origin loopback GETs and blocks sockets. No save is injected. The clock starts on 1 January 2027 UTC for 169 hexes and one season later for 91, giving both boards a scouted To Scale follow-up. Each guest joins Greenfinches, captures the starter, revisits after six simulated hours and builds the Watchtower from 48 earned gold.

| Guests and initial viewport | Hexes | Previews | 8655 Frontier defense | 8658 first defense |
| --- | ---: | ---: | ---: | ---: |
| English 320 × 568, Bosnian 390 × 844 | 91 | 7 | 47 | 46 |
| Serbian 568 × 234, Croatian 320 × 568 | 169 | 13 | 62 | 43 |

Both runs passed. Baseline presses stayed on the original target. The candidate test independently orders inspectHex observations, checks the initial target, selects the capital and activates Compare with Enter. It taps through wraparound and checks every selected hex, displayed game, threshold, position, linked next-target description and action. Switching between landscape and portrait preserves selection. The saved journey remains identical through comparison.

Scouting spends one scout and leaves four banners. The revealed attack takes priority. Capturing leaves three banners, earns one scout and exposes Share. On a second revisit at hour 12 the guest builds a Road. Road attack occupies the comparison slot on an eligible cloud while Use a scout remains available. No road attack is submitted. Pending online rounds, shared realms and native screen readers are outside the local check.

On 8661, both Chromium and WebKit passed all four journeys. Repeat the same command with `--webkit`. The harness now waits for the playfield to reflect the rotated viewport before checking targets. Previously WebKit could still be centering the portrait layout for two animation frames. The second six-hour return waits for the actual replay close button before opening Crew. The controls must be fully visible and hit their centers after each rotation. The test records the comparison entry, first preview and Road action in the printed directory.
