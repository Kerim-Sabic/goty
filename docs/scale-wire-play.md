# To Scale cutover rehearsal

Use one local web export and two independent instances of `tools/host.mjs`. Start each command in a separate terminal from the repository root. Substitute the export directory for `dist`. The environment override is confined to the child process.

```powershell
cmd.exe /d /c "set SCALE_REV_SCHEDULE=&&node tools/host.mjs dist 8389"
cmd.exe /d /c "set SCALE_REV_SCHEDULE=sight-1@2026-01-01&&node tools/host.mjs dist 8388"
node tests/scale-wire-play.mjs
node --test tests/scale-revision-server.test.mjs tests/scale-history.test.mjs
```

The test accepts `LEGACY_URL` and `SIGHT_URL` only as HTTP loopback origins at 127.0.0.1 with a port and trailing slash. Use both hosts for the cross-build replay. The flags `--active-only` and `--legacy-only` isolate failures. Run after the configured UTC start date and away from midnight so both guests play the same Daily.

## What the browser checks

- Fresh Chromium English 390×844 and WebKit Serbian 320×568 large text guests complete the opening and play Daily. The Chromium guest retries in connected Endless. Both play one shared room through the UI and check both standings.
- Inspect the capability list on issuance and room actions. Check the ticket stamp, rendered slider bounds, starting position, adjustment, touch targets, submitted move and returned score against a separate game-core replay of that ticket. Check connected history and the Daily revision index.
- Capture real copied URLs in memory. Check the entire query, including locale, difficulty, seed and absence of authority keys. Stamped links open as private Endless. Replay an unstamped link and carry the default-off Daily query to the active host.
- Disconnect WebKit after the ruler and both specimen images load. Submit the comparison locally and check the saved score. Retry from historical results while still offline. Verify the local Endless start and score without any round request.
- On the active host strip the capability declaration from one join and one Endless launch. Expect upgrade refusals without a playable fallback. An unknown revision link must show the update screen and leave the round count unchanged.

Screenshots stay under `.cache/quality/mesa/scale-wire/<port>/`. Room codes, session cookies and ticket keys are unnecessary for the report.

## Local observation, 31 December 2026

The paired run passed 10 connected submissions, seven offline link completions and two local retries. Both guests saw the same Daily on each host. The upright piano started at 88 cm with legacy rules and 25.25 cm with sight-1. One upward step scored 56 and 0 respectively. Opening the legacy Daily query on 8388 reproduced the 88 cm ruler. Both mixed-client refusals and both unsupported-link screens passed. The separate server and history tests passed 11/11.

Disconnecting at ruler mount before images finished loading produced an empty stage in an earlier routed WebKit run. Playwright request routing disables HTTP caching. This test establishes offline scoring after asset load and local retry logic only. It does not certify cold offline startup, newly fetched artwork after disconnection, native devices, production hosts or a live schedule change.

## Missing artwork and issued tickets

Run `node tests/scale-wire-play.mjs --loss` against two current exports. The loopback test on 8395 and 8396 forced both specimens to fail on four Daily tickets across both engines and both revisions. The clients recorded no finish before recovery. Each used a single start, and the finish key matched that start. Ten connected submissions, seven offline links and two retries passed.

A newly dealt retry can need different objects. The test cuts the network on the historical link after all 22 files have reached the in-memory cache. It verifies the new board loads both from retained bytes and matches replay. Before the cache change, WebKit stopped on a missing object when browser HTTP caching was disabled. Use `--baseline` only for old builds without the in-memory cache. None of these tests assume new objects can download offline.
