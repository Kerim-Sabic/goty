# Meridian wardrobe journey

Run from the checkout root with Playwright Chromium and WebKit installed. Each case gets a new disposable browser context. The test restricts traffic to a loopback export, blocks sockets and fails on external requests or checkout traffic.

- Run `node tests/meridian-journey.mjs --before` on the original two-family export at 8391.
- For the integrated export pass its full loopback URL including the trailing slash via `GAME_URL`, then run `node tests/meridian-journey.mjs`.
- Optional `BROWSER=chromium` or `BROWSER=webkit` limits the engine. `LANG_ONLY=sr` limits to the 320×568 case and skips the separate English guest run.

## Evidence design

Chromium and WebKit each use Serbian 320×568, English 390×844, Croatian 430×932 and Bosnian 820×1060. English uses standard text and the others use large text. Serbian also requests reduced motion. Screenshots stay in `.cache/quality/mesa/meridian/<port>/`.

The baseline completes the three expedition comparisons and opens both collections. The candidate adds three checks.

1. In each expedition profile, keep the real bridge and stage progress with game-core reward calls in local storage. English and Croatian include a zero in Nobody to qualify separately for Ridge Post, repeat a high score in one game and earn 70 in another. A third best of 69 must leave Station locked, then a real To Scale round at seed 2 scores 70 and must unlock it. Serbian and Bosnian go from seven to eight distinct games with no best reaching 70. Top That at seed 25 supplies the eighth result through the UI. Check all four Station equips, all four Concert restrictions and both other families.
2. A separate fresh English profile per engine plays the opening and actual shared Scale, Lockpick and Line rounds. It uses deterministic seeds and game-core solutions for reproducibility. Only local preferences are configured. Verify the two-score lock, three-score unlock, absence of bridge data and continued lock on the two other families. No browser receives product ownership.
3. Check a nonempty ownership list in memory only by applying each equipment patch to a synthetic save containing the starter identifier. No purchase, provider or account behavior is exercised.

Check tab labels, center hits, selected states, overlap and minimum 44 px dimensions with half-pixel tolerance. Inspect localized names, companions, cheers, paired previews, all four role changes, the persisted stationOutfit, map artwork and Hero after reload. Compare saved progress and inventory on each change. Browser emulation does not establish physical-device behavior.

## Baseline

On 8391 all eight browser profiles completed the three bridge rounds and opened both original collections. At 320×568 both family controls fit, with the active family marked by gold text and a gold underline. The two-family baseline does not establish a Meridian unlock.

## Integrated rehearsal on 8399

On 31 December 2026 the two PowerShell runs below both exited 0. The first English rehearsal had correctly locked Ridge Post at three games. The fourth game in the corrected fixture makes cross-family equipment possible. Two early *-error.png files in scratch are from that setup issue.

```powershell
$env:GAME_URL='http://127.0.0.1:8399/'
$env:BROWSER='chromium'
node tests/meridian-journey.mjs
$env:BROWSER='webkit'
node tests/meridian-journey.mjs
```

All 10 contexts passed. Eight bridge cases made 15 equipment changes each. Two guests made four each without acquiring a bridge. All 128 transitions left one active outfit and preserved progress and inventory. Four bridge cases earned Station with eight games, four with the third 70, and both guests used gameplay alone. Each context exercised eight localized portraits, eight companions, eight cheer sheets and a Lift Keeper versus Grand Carillon comparison. Concert stayed preview-only. The cheer check detects the sheet in the live UI, without measuring frame cadence.

Proof relative to `.cache/quality/mesa/meridian/` includes:

- `8391/webkit-sr-cloud.png` and `8399/webkit-sr-cloud.png` show the two- and three-tab layouts.
- `8399/webkit-sr-near.png` shows seven games, and `8399/webkit-hr-near.png` shows two qualifying scores.
- `8399/webkit-sr-compare.png` and `8399/chromium-bs-compare.png` show the side-by-side selection at 320 and 820 px.
- `8399/webkit-en-guest-map.png` and `8399/webkit-en-guest-worn.png` show the reloaded guest identity.
