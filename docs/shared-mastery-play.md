# Shared Saturday flags in Season Mastery

From the repository root use Node 24 and Playwright Chromium and WebKit. Run one mode at a time. The packaged baseline uses the extracted server beside its assets.

```powershell
$env:GAME_URL='http://127.0.0.1:8467/'
$env:SIEGE_ROOT='.cache/baseline'
node --no-warnings tests/shared-mastery-play.mjs --before
```

Use the extracted `fb2dfd8` playtest for the baseline path above. For the candidate point GAME_URL at its numeric loopback root including the trailing slash, and SIEGE_ROOT at the matching source directory. Run `node --no-warnings tests/shared-mastery-play.mjs --strict`. Strict defaults to the checkout engine if SIEGE_ROOT is unset. Static GETs reach the local export. The test intercepts all game calls in a disposable createLocal store.

## Fixture and route

Fifteen synthetic guests join three crews of five. The test assigns two neutral border tiles to admit 0–1 and 0–2. Saturday starts at 10:00 UTC on 2 January 2027. Crews 0 and 2 select each other, consent to eight bots and choose heavy. The engine resolves unanswered moves and bot play at regulation expiry. Both client clocks use that same final instant. Only the engine awards the flag.

Offline journeys use reward and finishRound with 40 or 39 dated Endless entries across four games. Three scores of 85 and three of 81 balance the remaining 83s. The peak week qualifies, while the flawless solo path stays at zero. These are seeded histories. No browser plays those rounds. The test derives the flag ID from challenges and checks standing against the masked war.state for each guest.

Open Crew, enter the shared map, then Hero → Season rewards → Mastery. Inspect the flag goal. Go back to Crew, choose Return to personal map (formerly Solo campaign), inspect Mastery again, reload and inspect once more. Chromium uses English at 390×844 for the winning and losing participants and a tier-39 winning teammate. WebKit uses large Serbian at 320×568 for winning teammates with and without a personal crew. Strict mode also checks a losing teammate in Serbian.

## Baseline and acceptance

On 8467 crew 0 won 43–25. The server retained one flag. No tier-40 winner saw Done or persisted m743-flags. With personal crew 1 the UI showed 0 / 1. Returning through Solo campaign deselected that crew and reserved its map. Inspect the Pass world prop and crew exit handler in src/Game.tsx, putWorld in src/campaign.ts and crewView in packages/game-core/achievements.ts.

## Candidate checks

On 8471 all six profiles passed the shared screen, personal screen and reload. Three tier-40 winners received one mark each. Two rivals and a tier-39 winner received none. Every shared goal named the current crew. The weekly mark, XP, inventory, role, local banners, personal flags and selected crew survived. The flag lasts all season, so the open card now uses the season label in every language. [Screen comparison](../design-log/shared-mastery/README.md).

Two further runs start with six 98s and 33 scores of 83. The 2,394 XP includes no Mastery credit. Each browser then plays a real Daily against the local engine at a controlled four-second interval. Both reached 2,439 XP and kept one mark after reload. The two verified rounds added exactly two scouts to the shared realm in total. Neither inspection nor reload spent or earned any.

`node --no-warnings --test tests/shared-honors.test.mjs tests/server-siege-queue.test.mjs` covers matching the session, roster and season, both ground targets, golden-day membership and repeat settlement. The store test creates a fresh engine over the existing realm. All 15 player views agreed on the single flag. The five winning members were eligible and the other ten were not. This passed in memory and on a disposable PostgreSQL instance. Only the verified flag is server state. The cosmetic mark stays in the player’s journey.

A member’s current crew supplies flags and ground. Golden days use the roster recorded that day. Existing season marks are retained without guessing which route earned an old mark. This check does not establish native behavior, hosted accounts, service availability or first launch offline.

Local screenshots and a machine-readable summary are under `.cache/quality/mesa/siege/mastery-<port>/{before,strict}/`.
