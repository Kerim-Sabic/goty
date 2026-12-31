# Returning to a shared battle

Start a fresh loopback playtest for each run. The four profiles each need an untouched frontier. PowerShell example from the source directory when the game is running on port 8150.

```powershell
$env:GAME_URL='http://127.0.0.1:8150/'
node tests/war-return.mjs --strict
```

For the earlier package at commit `0eccaa3`, use `--before`. Filters are `ENGINE` (chromium or webkit) and `LOSS` (request or reply). Screens stay under `.cache/quality/lead/war-<port>/`.

## Exercise

1. Use Playwright with separate English 390 × 844 and Serbian large-text 320 × 568 profiles. The opening-complete preference is a local fixture. Each player picks a different crew in the interface, joins the shared map and attacks its first To Scale hex.
2. Use the dealt piece to adjust the ruler with arrow keys. Interrupt the finish before delivery or after a successful server commit. Verify that no local reward has arrived.
3. Reload and block further War state fetches. Confirm the original answer once. Check the score, elapsed time, banner, scout, local reward and ownership of the captured hex. Check that the connection warning fits between the realm arrows without covering the controls or resources.
4. Enable refreshes, dismiss the warning, switch realms in both directions, reload and revisit the shared crew. Read back the map from the host. Check that the scout, banner, capture and history entry were counted once.

## Measurements on 31 December 2026

All four earlier runs lost the local check on reload. In the two lost-reply cases the host had already captured the hex. The updated export passed all four checks with three state fetches blocked per case. All four spent one banner, granted one shared scout and one personal scout, and credited XP and history once. The player name in a returned map uses the device's existing map alias. The finish reply is sufficient to display the captured tile.

The [service tests](../tests/shared-recovery.test.mjs) use the actual Scale rules on memory and disposable PostgreSQL. The ruin fixture opens one scouted Scale ruin. A retry after the deadline returns the score and original elapsed time if the finish was committed. Otherwise a late attack costs its banner, and a late ruin attempt costs none. Neither gives a scout. An unconfirmed result never decides territory by itself.

The local host runs in memory. A host restart ends its rooms and battles. A pending ticket stays in the device queue up to 48 hours to recheck a recorded score. That window does not extend the host's play deadline. The browser test covers a single new attack per profile. Live services, native suspension and a full raid through the interface remain separate checks.
