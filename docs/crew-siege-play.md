# Saturday crew opponent selection

Run from the repository root with Node 24 and Playwright Chromium and WebKit.

To check simultaneous public joins on an extracted package, run `node tests/siege-arrivals.mjs <extraction-directory>`. The check starts and closes its own loopback process. It retains each guest cookie only in memory. On the package built from `fb2dfd8`, ten arrivals filled five duels. Waves of 10, 30 and 60 fresh arrivals filled one, three and six 5v5 matches respectively. All 110 guests kept distinct seats in the correct match through another join and state read. This local check makes no claim about hosted throughput.

```powershell
$env:SIEGE_ROOT='.cache/old-playtest'
$env:GAME_URL='http://127.0.0.1:8463/'
node --no-warnings tests/crew-siege-play.mjs --before
```

For the baseline, use a checkout or extracted copy of `db30103` for SIEGE_ROOT, with that build served at GAME_URL. For the revised host, point both values at the new build and run `node --no-warnings tests/crew-siege-play.mjs --strict`. In strict mode omitting SIEGE_ROOT imports the current checkout's `server/local.ts`. Include the trailing slash on the loopback URL. Browser POSTs to `/_play` use an isolated `createLocal` server with a controlled clock. Only static GETs reach the supplied host.

## Reproduction on 8463

The engine clock starts Saturday 2 January 2027 at 10:00 UTC with RNG seed 7. Fifteen synthetic guests use war.join, five per crew. The fixture changes two neutral land owners to give crew 0 borders with crews 1 and 2. The first members of crews 0 and 2 enter the shared map, return to Crew, open Siege, tap Crew battle, join and individually consent to bots.

Chromium 390×844 English entered 0–1. WebKit 320×568 Serbian large entered 0–2. Neither join specified an opponent. Both lobbies stayed at one human and zero bots with no flag awarded. The baseline command exited 0 because it asserts this split. The old siegeJoin chooses the first eligible pair containing the caller.

See `.cache/quality/mesa/siege/crew-8463/before/summary.json`, `chromium-options.png`, `chromium-split.png` and `webkit-split.png` in the same directory.

## The same players after choosing their opponent

Chromium chose Kingfishers. WebKit chose Greenfinches. The two screens named both crews, first on their own side of the roster. Both humans had to consent before eight bots joined. The players chose heavy shots and let the clock run out without answering. The Greenfinches won 43–25. Both screens showed that crew beside the flag in the player's own language. Repeated reads through a reload left personal progress and territorial ownership unchanged. One flag was recorded. The Red Foxes were still eligible.

With both windows open, advancing the clock to Sunday removed the choices. On the next Saturday both pairings returned without any write to the realm. The browser supplies its last known server day with the board version. A different UTC day makes the server send a fresh board, even when the version still matches.

[Review the screens](../design-log/crew-battles/README.md). The browser run uses two live profiles, thirteen scripted memberships, arranged borders and a controlled clock. It does not measure hosted latency.

## Simultaneous joins

Run `node --test tests/server-siege-queue.test.mjs` against the memory store and a configured scratch PostgreSQL. The tests hold the first commits until all arrivals have read an empty queue. Before this change, a batch of ten arrivals opened ten lobbies on the memory store. Both stores split the seats. Both now start one battle with all ten distinct seats. Two simultaneous arrivals in 1v1 also meet.

A partial unique index on active queue names covers newly issued matches. A competing insertion loses the whole transaction and reads the winning lobby before taking a seat. Public matches free their queue as soon as they start. The crew match keeps its queue through settlement. A new arrival can cause an unattended match to finish. A match first collected on a later day grants no flag.

The tests cover the two stores separately. They do not model production connection limits, a distributed load test or 10 human players.
