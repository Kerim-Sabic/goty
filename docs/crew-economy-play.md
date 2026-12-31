# Two teammates at the capital

Use Node 24 and Playwright Chromium and WebKit. Run the following example from the repository root against a matching checkout engine and web export. A packaged run can instead set `SIEGE_ROOT` to the path of its extraction. The test reads those modules directly.

```powershell
$env:GAME_URL='http://127.0.0.1:8150/'
$env:SIEGE_ROOT='.'
node --no-warnings tests/crew-economy-play.mjs --strict
```

The script permits a numeric HTTP loopback root. Only static GETs reach the export. It intercepts game requests into a fresh createLocal store with RNG seed 7, disables service workers and blocks sockets. Both browsers use synthetic guests and skip introductory play. The test drives building actions through the UI. Extra war.state reads measure the isolated ledger without updating the screens. Screenshots and summary.json go under `.cache/quality/mesa/economy/<port>/`. To reproduce the earlier behavior, use `--before` with the 4692068 export and its corresponding engine.

## Earlier behavior

1. On 31 December 2026 UTC, join crew 0 from Chromium 390×844 English and WebKit 320×568 Serbian large. Enter Crew → Capital → Market. At zero gold both see a disabled 84-gold purchase. The initial rate is 7 per hour.
2. Chromium attacks the opening To Scale frontier. The harness uses the issued round and core measurements to drive arrow keys. A score of 100 beats 42, spends one banner and raises income to 8. The player spends the earned shared scout on a cloud. WebKit sees the revealed Lasso tile with defense 64 and keeps five banners.
3. Leave Market open and advance the shared clock eleven hours. An unconditional read returns 88 gold. Both panels still show zero after a conditional poll. The enabled offer appeared after 2,551 ms on Chromium and 5,122 ms on WebKit in the recorded run, following two and three unchanged responses respectively. These elapsed times depend on the periodic refresh phase. The clock jump tests invalidation, not eleven hours of browser uptime.
4. Hold Chromium's successful build reply and delay WebKit board updates. Tap the same Chromium coordinates again, then use the competing WebKit offer. The engine receives one request per player. One market costs 84 gold. WebKit shows the English error “Invalid slot” over the Serbian title, with the 88-gold balance and Build still actionable. Release the delayed board. Both screens converge to Built, 4 gold and +9.6 per hour.
5. Advance to midnight. The crew has 128 gold and four fifths carried. WebKit builds Watchtower for 36. Eight hidden targets gain previews. Chromium builds Road for 60. Eight new attack targets become legal. Selecting one shows Road attack and a threshold of 40. The large bottom button still says Earn a scout. The harness stops before spending another banner.
6. Reload both profiles on day three with 263 gold plus one fifth. All six selections are disabled as Built or All slots full. At the 28 January reset both panels return to zero gold, zero buildings and +7 per hour. Both members remain. Personal saves retain one Chromium round, 70 XP and one personal scout, and zero for WebKit.

## What changed

The client supplies the UTC hour of its last server snapshot with the revision and day. On the next hour, the same stored realm version returns a recalculated balance. No timer writes or additional polling are needed. A legacy version-only poll still receives its original response.

The test records the first conditional request at the host after the clock change. It verifies the previous hour sent by the client, the new server timestamp, the correct gold balance and the resulting enabled offer. A browser-only listener could attach after that first response or receive an older in-flight response.

The server includes the caller's masked view when a valid building selection fails the rules. The client uses this view to mark a completed building, a full capital or insufficient gold. Older hosts trigger one explicit read. No automatic write retry occurs. The corrected run had 88 gold in the first conditional response for both clients and enabled the button after about 1.24 seconds. We deliberately held later WebKit polls. The rejected market still showed the updated four gold immediately. The localized explanation leaves Back, Built and the navigation buttons clear.

With zero scouts a previewed legal Road attack now has the main button. The smaller button still opens Play to earn a scout. The test opened the attack through the real host contract and checked that Nobody Said That had the displayed target of 40. It left the unsubmitted round before a reload. The player retained five banners and earned nothing from that attempt. The Beacon description also gives the daily loss on the border, from six down to four.

[Compare both screen sizes](../design-log/crew-offers/README.md). The [server cases](../tests/server-war.test.mjs) check the exact top of the hour, duplicate purchase contention, rival privacy, insufficient gold and unchanged revisions in memory and PostgreSQL. These browser runs use controlled time and an isolated store. Physical devices, live service latency and the other buildings need separate checks.
