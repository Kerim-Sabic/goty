# Live Siege · 31 December 2026

The host supplies an authenticated Call and the language, team size, exit and finish callbacks. Pass hello.siege as active on return. Crew matchmaking uses five seats per side. Keep Calm practice and transport labels in the host.

The named LiveSiege export takes its shape from server/contract.ts. All counts, seat assignments, votes, elapsed time and results come from replies. Public lobbies wait for ten or two humans. An explicit bot vote can start a partially filled room when unanimous, subject to the server's crew rules. Private bot battles are labeled separately. Countdown uses startAt and reply.now, then Siege uses state.at. Only raw moves go out.

Polls target 500 ms. A shot supersedes an outstanding read. Requests time out at 4.8 seconds, then read retries back off to six seconds. A lost join is reconciled with hello. No shot is retried. Restoration suppresses historical events. Leaving an open lobby sends siege.leave. Exiting a started match idles the seat while server time continues. Unmount cancels local scheduling and discards stray replies. Call has no abort signal.

## Local reproduction

From the project root in PowerShell, use a fresh build directory.

```powershell
npm.cmd run check
node --test tests/siege.test.mjs
Push-Location tests/liveSiege
& ..\..\node_modules/.bin/expo.cmd export --platform web --max-workers 2 --output-dir build-review
Pop-Location
node tests/liveSiege/check.mjs build-review
```

The isolated fixture injects Call. It uses the real Siege component and game-core challenge logic. Its participants, server times, consent, scores and network interruptions are test inputs. The local server binds only to loopback and does not call a backend. The fixture records effect requests with audio disabled. Physical playback, backgrounding on native hardware and the shared transport require separate checks.

## Captures

- [Entry](lobby.png), [waiting](waiting.png), [bot consent](consent.png), [countdown](countdown.png) and [mixed teams](battle.png) at 390 × 844 in English. The opponent wall starts at one point to exercise a single decisive hit.
- [Connection interruption](reconnect.png) at 390 × 844 in Croatian with reduced motion.
- [Crew lobby](tiny.png) and [full human battle](full.png) at 320 × 568 with large Serbian Cyrillic and reduced motion. The first pass exposed the field's side edges on the narrow phone. The revised field fills the phone width.
- [Bot duel](duel.png) at 430 × 932 in Bosnian with reduced motion.

The captures are Chromium dark preference. WebKit ran the same flows with light preference. The game uses the existing fixed Siege palette.

## Integration references

[React effect cleanup](https://react.dev/reference/react/useEffect) governs the component lifetime. [React Native AppState](https://reactnative.dev/docs/appstate) controls foreground recovery. The isolated build uses [Expo CLI](https://docs.expo.dev/more/expo-cli/) and [Playwright](https://playwright.dev/docs/api/class-page).

## Delivered files

```text
design-log/live-siege/README.md
design-log/live-siege/battle.png
design-log/live-siege/consent.png
design-log/live-siege/countdown.png
design-log/live-siege/duel.png
design-log/live-siege/full.png
design-log/live-siege/lobby.png
design-log/live-siege/reconnect.png
design-log/live-siege/tiny.png
design-log/live-siege/waiting.png
src/LiveSiege.tsx
src/liveSiegeCopy.ts
tests/liveSiege/.gitignore
tests/liveSiege/check.mjs
tests/liveSiege/index.tsx
tests/liveSiege/metro.config.js
tests/liveSiege/package.json
```
