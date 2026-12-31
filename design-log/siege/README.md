# Siege playback and moves

31 December 2026 • Witlands

The shell opens the local match at `/?game=siege&seed=10` or `/?game=siege&size=5&seed=3`. The first offers a word grid of animals. Pick Heavy and tap Wolf. A three-point hit lands at the other wall.

## Match authority

`createSiege(seed, size)` creates red seats 0 through size − 1 and blue seats size through 2 × size − 1. Both walls start at 20 HP per seat. Keep one authoritative state, authenticated seat assignment, match origin and bot list. Pass integer elapsed milliseconds to the engine. For each input or host tick, in order of receipt, run

```ts
state = advanceWithBots(state, bots, elapsedMs)
if (move !== undefined) state = applySiege(state, seat, move, elapsedMs)
const result = siegeOutcome(state, seat)
```

Use `advanceSiege(state, elapsedMs)` for a clock without bots. Send fresh snapshots during idle periods, on accepted moves, and on reconnect. A connected screen accepts `remote={{ state, seat, bots, send }}`. It interpolates presentation and sends raw moves only. Keep snapshots ordered. The host owns both the match result and any awards.

Take `seq` from `state.players[seat].seq` on each new decision. A choose, valid answer or expired flash increments it. An invalid move leaves the decision open unless its deadline has already passed. Reject duplicate, late and malformed packets. Receive-time granularity is one millisecond. The minimum accepted reaction is 100 ms.

| Move | Fields |
| --- | --- |
| Choose | `{type:'choose', seq, action:'light'|'heavy'|'shield'}` |
| Answer | `{type:'answer', seq, value}` |
| Animal, odd word, bigger | Zero-based button index |
| Dial, height, landing | Final digit, offered integer cm, or pin percentage from 0 to 100 |
| Line | Remaining square indices in order, 0–8 row-major |
| Stopwatch | Zero as the stop signal. Host subtracts the choose time from the stop time. |

## Timing and decisions

Light, Shield and Heavy allow 4.6, 5.2 and 6 seconds. New flashes and drums run 15% faster from 50 seconds. With under 2.3 seconds left, a comparison replaces the two-second stopwatch. At 60 seconds the higher wall wins. Same-time knockouts draw.

The shield is shared and holds one charge. The next opposing hit spends it. Missing or timing out costs one own HP through defense and clears that player's streak. Three damaging hits arm a bonus point on the next damaging hit. A block leaves the streak alone. Reload takes 920 ms. The engine scores on receipt, while the picture and audio land at 760 ms, after the stone leaves the sling at 208 ms.

The rare animal appears once among pairs in the displayed grid. This uses no survey estimates. Height comparisons use the modeled pieces in `art/benchmarks/sizes.json`. Local Calm advances the simulation only at decisions. The stopwatch waits for an explicit Start in Calm and has no forced submission. Connected matches keep the shared clock. Reduced motion holds the sprites still and shows immediate results.

## Reproduction and evidence

From the checkout, run `node --test tests/siege.test.mjs` and `npm.cmd run check`. The isolated preview was built with `expo export --platform web --output-dir dist --max-workers 3` in `.cache/siege-preview`. Its local harnesses exercise the exported component without the network bridge.

- `node .cache/siege-preview/play.mjs` and the same command with `--webkit` play all eight controls, verify score changes, exercise a blue seat and exit a team match.
- `node .cache/siege-preview/timing.mjs` checks delivery before and after impact, the final phase and Calm with 81 seconds of idle time. The eight-second image uses the snapshot prop with seed 66 and a simulated host clock.
- `node .cache/siege-preview/inspect.mjs` checks the 320×568 layout in all four languages, 5v5 labels and desktop bounds. `node .cache/siege-preview/fall.mjs` takes a wall to zero and checks the loss callback.

The previews use [Expo CLI](https://docs.expo.dev/more/expo-cli/), [React effects](https://react.dev/reference/react/useEffect), [React Native press events](https://reactnative.dev/docs/pressevent), [Expo LinearGradient](https://docs.expo.dev/versions/latest/sdk/linear-gradient/), [Node test](https://nodejs.org/api/test.html) and the [Playwright clock](https://playwright.dev/docs/clock). Documentation checked 31 December 2026. Physical devices, acoustic output and live network transport remain outside this isolated check.

## Deliverables

- `src/Siege.tsx`
- `packages/game-core/siege.ts`
- `tests/siege.test.mjs`
- `design-log/siege/README.md`
- `design-log/siege/opening.png`
- `design-log/siege/animals.png`
- `design-log/siege/volley.png`
- `design-log/siege/team.png`
- `design-log/siege/tiny.png`
- `design-log/siege/calm.png`
