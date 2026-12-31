# Frontier at maximum defense

Run from the project root with Playwright Chromium and WebKit available. Use an isolated web export. The test accepts HTTP on 127.0.0.1 with an explicit port and trailing slash. Clear GAME_URL to use the defaults below. ENGINE can select chromium or webkit.

```
node tests/frontier-play.mjs --before
node tests/frontier-play.mjs --strict
```

The baseline expects the old build on port 8449. Strict defaults to 8452. Both builds came from Expo web exports on a loopback host. The test disables service workers, removes the in-memory multiplayer opt-in in intercepted HTML and blocks external traffic and service writes.

## Reproduction

1. Create a small solo campaign with seed 2 on 29 December 2026 UTC. Join crew 0. Advance to the next midnight. The rival in crew 1 scouts and captures 33, 16, 5, 15 and 14 in order with world functions. The last two are adjacent To Scale tiles. Test 100 / 99 and 97 / 96 with a +3 wall.
2. Advance 18 hours. Immunity has elapsed and decay is six hours away. The map initially recommends 14. Tap All 91 and choose 15. The baseline offers Beat 100. Tap the selected score in the plain case or the attack button with the wall. Use ruler arrows to match the authored size, lock and return. A 100 tie consumes a banner and the rival keeps 15.
3. On strict builds verify the localized countdown. Tap the score and then the selected plot. Confirm five banners, unchanged scouts, zero rounds and no game. Use Find the frontier and confirm 14 at 99. A perfect round must take it with one banner spent.
4. Reopen the same wall save six hours later in strict mode. Dismiss the bot replay when present. The baseline uses a separately advanced 24-hour fixture. Tile 15 must offer Beat 94 and accept a winning attack.
5. Compare hidden 99 and 100 with a road. Both should have the same recommended tile, accessible plot name, status, primary action and road shortcut, with no score badge. Start both road attacks. On the old build the hidden number appears beside a flag on the ruler screen. On the revised build every visible word and number on the two boards must match.
6. For the no-alternative fixture, place the rest of the adjacent land under fresh immunity and reveal it. Capital must return to the home tile. Play must reach the game picker without spending anything.

## Evidence

Chromium and WebKit each ran 390×844 English and 320×568 Serbian large with reduced motion. Both commands exited 0. The baseline lost a banner on all eight maximum-defense attempts. Strict blocked all eight without spending, then captured the alternate 99 eight times. Four strict reloads returned 94 at exactly 24 hours and all four captures succeeded. All four closed boards opened Play. Both builds kept the checked hidden-road surfaces identical for the two scores.

The [captured comparison](../design-log/frontier/README.md) includes a wall, decay, an alternate target, the closed frontier and a blind approach. Further screenshots sit under `.cache/quality/mesa/frontier/<port>/`. Plain and wall cases share the same post-round filename per profile. The wall result is retained.

## Connected rounds

`tests/server-war.test.mjs` exercises both the in-memory service and PostgreSQL. A visible 100 refuses an issue without changing the player's five banners. At the first decay tick the server issues a 94. A 99 attack dealt before construction of a wall is still returned unchanged on resume. A 100 then ties, losing exactly one banner even after a repeat submission.

The browser tests use a fixed clock, skip intervening bot turns during setup and read authored sizes for deterministic perfect rounds. They do not cover every hidden route, signed devices or a continuous day of background refresh. [Season results](season-balance.md) come from simulated players.
