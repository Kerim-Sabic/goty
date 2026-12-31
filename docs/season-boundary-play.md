# Saturday flag across a realm reset

From the repository root, use Node 24 with Playwright Chromium and WebKit. Preserve the matching baseline extraction if replacing .cache/ship.

```powershell
$env:GAME_URL='http://127.0.0.1:8471/'
$env:SIEGE_ROOT='.cache/ship'
node --no-warnings tests/season-boundary-play.mjs --before
```

For a candidate set GAME_URL to its numeric HTTP loopback root with a trailing slash and SIEGE_ROOT to the corresponding local checkout or extraction. Run `node --no-warnings tests/season-boundary-play.mjs --strict`. Strict uses the checkout engine by default. Only static GETs go to the export. Game calls go to an isolated createLocal store per browser. The two browser runs are sequential.

## Reproduction

1. Create three crews with five guests each on 31 December 2026 UTC. Advance the realm to Saturday 23 January 2027 and assign two neutral border tiles to enable 0–1 and 0–2. Select 0–2, agree to eight bots, choose heavy for both human seats and let the engine settle the timeouts and bot turns.
2. Open Hero → Season rewards → Mastery as a tier-40 winner. Reload after 28 January 00:00 UTC and reopen the flag goal. Check that the original mark survives.
3. Start a fresh browser profile for a winning teammate who never loaded the old board. With 2,394 XP, play To Scale Daily through Play, adjust once and lock. Check the verified score, XP, single history insertion and saved flag count before and after reload. Inspect Mastery. Check a tier-40 losing teammate separately.
4. At 11 February 01:00 UTC reopen the early winner's saved journey with another qualifying history. Verify that the previous mark stays filed and the new goal has zero credit.

The controlled clocks use UTC. Seeded histories use reward and finishRound for four games without a perfect score. The Daily goes through the actual UI and engine. The last pass change uses a saved snapshot in a fresh context. This covers local persistence and masked gameplay responses, excluding SQL and real-time latency.

## Baseline 8471

Chromium 390×844 English and WebKit 320×568 Serbian large each produced a 43–25 win for crew 0. After reset the masked board had zero active flags and no dated win for Mastery. The early winner kept m744-flags but saw Done with 0 / 1. The late teammate scored 64, reached 2,443 XP and received zero marks. The loser and next pass received no credit.

Before mode succeeds when the defect reproduces. Strict requires one matching previousFlagWins receipt on the winning masked view and stored board after the Daily. The active flags array must stay empty. Winners must see 1 / 1 and hold exactly one mark. Standing is evaluated without history or recorded marks to isolate the board contribution. February credit must remain zero even if the dated receipt is still stored.

Evidence is in `.cache/quality/mesa/siege/boundary-8471/before/summary.json` and adjacent PNGs. Compare `chromium-early.png`, `chromium-kept.png`, `webkit-late.png` and `webkit-next.png`. Candidate output uses its own port and strict directory.

## Verified reset

On 8473 both strict profiles retained a single dated win after the map cleared. The credited player saw 1 / 1. The returning player reached 2,443 XP, earned the same mark once and kept it on reload. The rival received no mark. February began at 0 / 1. [Compare the cards](../design-log/shared-mastery/README.md#when-the-map-resets-first).

The map keeps one `{winner, at}` record per victorious crew for the part of the previous map that falls inside the current reward season. A second win cannot duplicate the mark. The old match, participants, map effects, flags and score stay out of that record. Since the two calendars each span 28 days, only one prior map can overlap. The next reward boundary drops the temporary data. Players retain marks already filed. A crew objective uses current membership. There is no historical join ledger.

Run `node --no-warnings --test tests/flag-rollover.test.mjs tests/server-siege-queue.test.mjs` for independent rules and restart coverage. Supply the isolated `PLAY_PG` database to exercise both stores. The 32 cases passed with PostgreSQL, including the January and February boundaries after re-opening the engine.
