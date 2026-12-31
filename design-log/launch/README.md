# Witlands playtest review

31 December 2026 · Expo web preview · Chromium and WebKit

The first interaction should show a new player how a guess changes the scene. The player resizes Pip, sees the correct height and lands on an island. The 15-second vertical cut keeps the original UI and uses the game's effects bank. Typing, dragging and button presses are scripted against the running application.

| Frames at 30 fps | What to look for |
| --- | --- |
| 0–144 | Size Pip, land the object and open the map. The first camera move connects the guess to the capture. |
| 145–232 | The TV stays at 75 cm while the player changes the fridge to 180 cm. Both objects keep ground contact. |
| 233–348 | Type Emu. The estimated count reaches 76 hands for 24 points. The result stays visible to read five other answers. |
| 349–449 | Show the exact reward, turn the key, open the chest and lift the Emberfall Knight into view. |

The two opening studies used Pip and the fridge. Pip reads quickly at thumbnail size and introduces the world through the capture. The fridge follows as a second, more difficult comparison. During review we corrected the drag readout, adjusted the crowd level and refreshed the map with the equipped hero. Text uses the in-game fonts. The separate mix uses the same game effects, with no music or narration.

## Files and playback

Run `node tools/gameplay.mjs` with `GAME_URL` set to the loopback URL of an isolated solo web export. The editable [scene timings and mix](../../tools/gameplay.mjs) use a browser clock for 450 samples. The capture and edit can be run separately with `--capture` and `--edit`. FFmpeg writes `dist/Witlands-gameplay.mp4`.

The refreshed cut measured 3,242,997 bytes, H.264 at 720 × 1280, 30 fps, 450 frames and exactly 15 seconds. AAC mono at 48 kHz measured a −4.9 dB peak and zero stream start offset. The export check reported zero decode errors and no warnings. The full-speed browser run delivered all 450 frame callbacks with zero dropped frames. Review included adjacent decoded frames around all three cuts, comparison poses, the reveal and a separate audition of the full audio mix. The landing pitch changes with object size and three ascending ticks lead into each score stamp. A continuous human viewing with sound on a phone remains open.

Run `node tools/store.mjs` against the same URL for the 16 untouched web previews in `dist/store/`. [Dimensions and file sizes](screens.json) cover 1080 × 1920 and 1320 × 2868. These are layout references for the eventual device shots. See [art, content and sound licenses](../../docs/credits.md).

## Reproducing the checks

Use `npx playwright install chromium webkit` after installing the project. On each run choose a fresh output folder name as the first argument to the script. Browser captures go under `design-log/`. Use an isolated test host for multiplayer so test players never enter a real room.

| Check | Evidence |
| --- | --- |
| `tools/opening.mjs` | [Chromium](../summit-opener/390-light.json) and [WebKit](../summit-opener-webkit/390-light.json) at 390 × 844. Scripted page navigation through first capture took 1.98 and 2.15 seconds. Retry to interactive took 111 and 115 ms. These timings describe this workstation. |
| `tools/realms.mjs` | [All six maps](../summit-realms/) including smaller game props and the equipped hero. |
| `tools/arcade-proof.mjs` | [WebKit at 360 × 740](../summit-controls/summary.json) and [Chromium](../seabird-chromium/summary.json). Both the initial key and a drag with backtracking completed One Line. The Chromium control run preceded the last map polish. |
| `tools/vault-proof.mjs` | [Four languages](../summit-words/) including a Croatian four-lock round. |
| `tools/adventure.mjs` | [The complete journey](../harbor/) including the chest, wardrobe, capital, Calm and estimated crowd. |
| `tools/multiplayer.mjs` | [1v1](../summit-shared/proof.json) and [5v5 with eight accepted bots](../summit-teams/proof.json). Both covered a dropped daily response, one reward, asynchronous and live duels, a crew capture, an emote and a Siege reconnect. Set `TEAM=5` and `BROWSER=webkit` for the second run. |
| `tools/invites.mjs` | [Extracted ZIP](../box-check/check.json) with two independent browser profiles, prefilled room invite and rejoin. |
| `tools/account-proof.mjs` | [Local mock instructions](../../docs/environment.md). Two accounts, a single confirmed upload, verified plan wording and no cross-account overwrite. |

These captures record the earlier milestone. The [latest packaged run](../finish/) passed `npm run check` and all 256 tests, including 51 PostgreSQL checks. The 16 default 28-day simulations passed. In an extended 256-season run, one crew briefly held 45 of 83 dry cells on day 17 in a 91-cell world. No crew exceeded half of the full grid. No score caps or interventions were applied to the simulations.

Physical device frame times, store payments and live cloud delivery require [additional checks](../../NEEDED.md).
