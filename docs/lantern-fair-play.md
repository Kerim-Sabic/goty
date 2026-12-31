# Lantern Fair acceptance

Run from the repository root with Node 24 and the project's Playwright installation. The engine-only command needs no running host.

```powershell
node --no-warnings tests/lantern-fair-play.mjs --host-only
```

The browser journey uses the numeric loopback root of an integrated export. Set SIEGE_ROOT to the extracted archive directory or use the matching checkout.

```powershell
$env:GAME_URL='http://127.0.0.1:8150/'
$env:SIEGE_ROOT='.'
node --no-warnings tests/lantern-fair-play.mjs
node --no-warnings tests/lantern-personal.mjs
node --no-warnings --test tests/lanterns.test.mjs
```

Each fixture gets a new in-process createLocal store, RNG seed 7, two synthetic guests and a controlled clock starting at 00:00 UTC on 31 December 2026. Only static GETs reach the export. Playwright intercepts gameplay, blocks external origins and sockets and disables service workers. The engine checks run before the optional browser journey.

## Observed engine run

Both guests join crew 0. At 24 hours, build Watchtower, Road and Harbor in that order. Verify refusal before each construction and again with all three but only 24 gold. At 36 hours, the fund holds 108. Confirm from alternating seats, advancing one UTC day after each pair. With two members and 20 seats the goal is seven lights.

| Light | Stage | Gold before | Gold after |
| ---: | ---: | ---: | ---: |
| 1 | 1 | 108 | 58 |
| 2 | 2 | 58 | 8 |
| 3 | 2 | 176 | 126 |
| 4 | 3 | 126 | 76 |
| 5 | 4 | 244 | 194 |
| 6 | 4 | 194 | 144 |
| 7 | 5 | 312 | 262 |

Two simultaneous confirmations from the same owner both returned success with a single debit. Leaving and rejoining restored the used turn. A separate two-owner race at 52 gold allowed one light, left 2 and gave the losing seat an unlit view on retry. The harness compares both masked boards, banners, available targets and income across every payment. No internal count or roster lighting dates appeared. Wrong owner, day, realm, crew and cost failed. Completion blocked additional spending. A new realm season returned both views to unlit stage zero and cleared construction.

## Observed browser journeys

On the integrated export, Chromium at 390 × 844 in English and WebKit at 320 × 568 in Serbian with large text reached all five decorations. Both clients saw the same stage after each of seven lights, spending 350 crew gold in total. The first accepted response was dropped before delivery. After a reload, the first player saw a used turn and the other could still contribute. Reviewing, cancelling, reopening, switching to the personal map and rolling over to the next season caused no additional charge. Both personal saves retained their original equipment, XP and round histories.

An earlier run timed out because tapping the selected Crew tab in the capital stayed on the building screen. That tab now returns to the crew. The first review also placed Spend under the initiating button. Cancel now appears in that area and holds keyboard focus. Spending is disabled for the initial 380 ms. [Compare the controls](../design-log/lantern-fair/README.md).

The separate personal journey loads a three-building fixture created by the normal world functions. Chromium and WebKit covered English, Serbian, Croatian and Bosnian, at widths from 320 to 820. Across eight profiles, all 40 daily contributions changed only the map state. Repeated taps at the original position left the balance unchanged. Keyboard review and dismissal were exercised on the tablet layout. Tests wait for the simulation to catch up on reload before dismissing the offline battle recap.

The [unit and database suite](../tests/lanterns.test.mjs) uses both memory and PostgreSQL when configured. It verifies the public response, a repeated request with no version change, concurrent competition, denied purchases, carryover through leaving and rejoining, the UTC boundary and season reset. The browser tests use an isolated clock and local engine. Live service latency, physical phones and native assistive technology remain open. See the [calibration and assumptions](fair-study.md).
