# Crew practice balances

From the project root, point the test at an existing local export.

```powershell
$env:GAME_URL='http://127.0.0.1:8651/'
node --no-warnings tests/crew-wallet.mjs --before
```

For the verified candidate run the following.

```powershell
$env:GAME_URL='http://127.0.0.1:8653/'
node --no-warnings tests/crew-wallet.mjs
```

Each Chromium guest starts with empty storage. The browser removes the in-memory multiplayer marker from the local HTML response, permits only same-origin loopback GETs and blocks sockets. The app makes its own saves. The test reads the active world, solo world, reserve slots and visible resource counters. Amounts below are banners / scouts.

| Large text guest | Home puzzle credits | Balance after restoration |
| --- | --- | --- |
| Serbian 568 × 234 | Greenfinches 91 | 5 / 1 |
| English 320 × 568 | Greenfinches 91 | 5 / 1 |
| Bosnian 390 × 844 | Red Foxes 169 | 5 / 1 |
| Croatian 320 × 568 | Red Foxes 169 | 5 / 1 |

1. Finish the opening puzzle with one nudge. Solo has 4 / 1. Join a new local practice board with 5 / 0.
2. Tap Home and play Nobody on plot 8. Match the displayed question to the local panel and submit its first answer. The crew gains one scout. Solo retains 4 / 1.
3. Return to solo and play the same plot again. Solo now has 4 / 2. The local crew credit line must be absent.
4. Visit the other three combinations of flag and size. Each starts at 5 / 0. Reload and rejoin a saved zero-scout board, then the previously credited board. The distinction between a saved and a new zero balance matters.

On 8651 the baseline requires missing destination labels and the return option after Capital. Strict mode checks new versus saved, visible amounts, localized accessible preview including team and size, credited team and size on Results, and the solo return balance in visible text and the linked description. Campaign precedes Return to solo, which precedes Capital.

On 8653 all four paths passed. The Results line measured 262 × 22 CSS pixels in Serbian, 243 × 22 in English, 295 × 25 in Bosnian and 261 × 22 in Croatian before scrolling. On the Serbian landscape screen the preview, both size controls and Join fit above the dock. Portrait preview checks allow scrolling.

The journey assumes no UTC day rollover during play. It exercises local practice and a solo negative control. Shared realms, remote settlement and native assistive technology are outside this browser check.

On 8654, set `WALLET_PROOF=1` in the local test environment to record the previews, Results and the return action in the printed folder. The four guests reproduced the same balances. Both browser engines passed the separate compact Crew checks with `--strict --languages`.

`node --no-warnings --test tests/practice-balance.test.mjs` checks all ten crew and size keys. It compares each forecast with the full practice simulation after a win on each board size. A backwards clock preserves the saved counters. At the next UTC midnight the player receives five banners. Scouts persist, even across multiple seasons. Previewing never advances a saved world.
