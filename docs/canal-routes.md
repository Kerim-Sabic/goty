# Garden canal routes

The v1 spring is cell 10. Going north to 5 and east to 11 both lead to valid saves. Comparing every trace against the first result from `solveLine(canal)` would wrongly undo the east opening. [The helper](../packages/game-core/canalRoutes.ts) pins the two verified completions privately. It checks at most 25 cells per request and runs no solver.

## Integration

- `canalRound()` returns the original board. North adds wall [10,11], east adds [5,10]. Use the same round for rendering, gestures, keyboard, undo and restart. Garden derives the bank from the draft. Undoing to the spring reopens both choices.
- `bankOf(path)` reads the first edge of a legal expanded path, including a recoverable wrong turn. Missing, malformed or spring-only traces have no bank. For persisted progress, keep the existing `validCanal` and `validBook` checks.
- `canalHelp(path, bank?)` offers one next cell on a solvable partial path. At the open spring it suggests 5 without assigning a bank. Moving to 11 instead gives next cell 6. A selected bank at the spring takes precedence.
- A legal mistake returns only the bank and a fresh `rewind` array ending at the last solvable prefix. Apply it on request. An early stop at the final waypoint can be a legal mistake under native adjacent moves. Solved, illegal and opposite-bank traces return undefined.
- Feed the expanded path from `extendPathToCell`. For example, targeting 6 from the spring expands to [10,5,6] on north and [10,11,6] on east. The former needs a one-cell rewind and the latter can continue to 5. A raw [10,6] jump is invalid.
- On changing banks, discard the draft and any pending hint, then use `clearPath(canalRound(bank))`. Keep previous water and decoration until a replacement finishes. No new saved fields or changes to eligibility, scoring or history.

## Verification

Run from the project root with Node 24.

```sh
node --test --test-concurrency=1 tests/canal-routes.test.mjs tests/garden.test.mjs tests/line.test.mjs
```

[The tests](../tests/canal-routes.test.mjs) enumerate all one-cell advances independently with `stepDirection`, derive solvable prefixes from complete paths, then check every expanded cell target against the enumerated states.

| Board | Reachable traces | Next | Rewind | Solved |
|---|---:|---:|---:|---:|
| Open | 471 | 47 | 422 | 2 |
| North | 309 | 24 | 284 | 1 |
| East | 163 | 24 | 138 | 1 |

These are board-specific counts. The same trace may occur on two boards. All 23,575 target transitions stayed inside their board’s legal traces. JSON backup fixtures cover both previous finishes, zero through three training steps, a retained koi, bank changes and rejection of partial water. All 16 tests passed. These counts cover core logic only.

## Browser verification

Run [the guest journey](../tests/garden-banks.mjs) with `GAME_URL` set to the approved HTTP loopback root including its trailing slash. Use `node --no-warnings tests/garden-banks.mjs`. The default is Chromium. Set `BROWSER=webkit` for a separate serial run.

Each guest locks a Survey with zero scored rounds. The test reads the stored save without injecting progress. It checks a cancelled drag, the right opening by direct tile tap, undo and keyboard input. On the east dead end [10,11,6,1,2,7,12], the first hint marks 6 without moving. A second press rewinds to [10,11,6]. North [10,5,6] rewinds to [10,5].

The north finish uses tile taps. A separate tap must open Market. Placing a koi earns Keepers through the canal. Previewing the other bank and leaving must retain the entire save. The east finish uses arrows after tapping the bank. Only `bridge.water` may change. Measurements use the installed gift’s horizontal center divided by scene width, relative to the scene’s left edge. The English profile also checks clearance from the animated swimmer during a visible frame in Market and Expedition.

On 8717 Chromium, English 390×844 passed. Serbian 320×568 exposed a repeated click-through. The last touch began on cell 22 at (160,445), then the new Market button received the click at that same location and timestamp. A separate diagnostic using Right for the final step passed Serbian and Bosnian 320×568 and Croatian 360×640. Across those runs, the gift moved from 35.6% to 64.4% in preview, Market, Expedition, map and return. The diagnostic does not count as a compact touch pass.

On 8718 Chromium, all four strict journeys passed, including a final tile tap and a separate Market tap. The installed gift moved by 28.8% of scene width on every measured surface. The north placement persisted through navigation to the root and the east placement through a page reload. Browser touch cancellation restored the spring. Compact Market and Redraw were side by side inside the viewport. In-memory captures of the idle gold button showed the full single-line label in each compact locale. These checks cover browser emulation and local storage only.

On 8718 WebKit all four strict journeys also passed with the same positions. WebKit exercised cancellation by releasing capture during a mouse drag. Chromium used a touch cancel event. Both used touch taps for the north solution.


## Integrated pool previews

On 8721 the two buttons use the same bridge and ornament positions as the eventual world. An undecorated bridge uses the lotus as the example. A proposed placement cannot count as an installed item. The selected miniature stays beside its label over an opaque blue background. The rewind action names the ring in Bosnian, Croatian and Serbian to distinguish it from resetting the whole course.

Both engines passed all four bank profiles again with assertions on the miniature positions and all four ordinary journeys in `tests/garden-journey.mjs`. [Phone captures](../design-log/canal-week/README.md) include the two starting options, selected route and compact footer. The native responder now accounts for scroll offset when mapping touches to the board. These browser runs do not test that native path.
