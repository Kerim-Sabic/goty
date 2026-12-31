# Rapid actions and round recovery

Run from the checkout with Node 24, Playwright and the packaged local guest build. The default assertions target a corrected build. Use `--baseline` only to observe the earlier rejection screens, exercise the redundant Retry and check that leaving them works.

```powershell
$env:GAME_URL='http://127.0.0.1:8427/'
node tests/quick-turns.mjs --baseline
```

Set `ENGINE` to `chromium` or `webkit` to select one browser. Set `CASES` to comma-separated names below to narrow a run. Each case gets a separate browser context. Chromium uses English at 390 × 844. WebKit uses Serbian large text at 320 × 568. Both enable Calm and reduced motion. The onboarding-complete preference fixture contains no tickets or scores. All deals and submissions originate in the UI. No requests are constructed by the test. The browser blocks external origins, sockets and service workers.

## Live loopback cases

| Case | Actions |
| --- | --- |
| top-miss | Daily first miss by arrow key, then immediate Enter |
| top-pointer | Daily first miss by pointer, then immediate Next |
| top-repeat | Endless double-click on the winner, Next, two arrow presses on the losing side, then Next |
| perfect-calm, perfect-daily | Play all three crafts and advance as soon as each result opens. Keyboard strokes traverse the shifted Endless slate at the height of the visible polygon. |
| lasso-calm, lasso-daily | Pick each group with successive pointer clicks. Calm Endless needs Continue. Timed Daily completes automatically. |
| top-later | Interrupt the first Daily submission before delivery. Back, refresh, Later, reopen the same Daily from Play, then Retry. |

The harness uses the issued deal to choose sides and groups. It checks the submitted pick sequence. A local rejection must produce no finish or journal entry. The baseline checks Return, refresh and a new launch with the original Daily key. The strict run fails on a local rejection even if recovery succeeds. A host `too_fast` reply must preserve the original pending moves without a reward. Perfect retries directly. Lasso goes through Back, refresh, Later and Check last round. Timing varies with the machine and the crafts dealt. A first attempt already above the threshold may settle normally.

Success requires a matching validated score, one history entry, game count, XP, personal scout and corresponding solo-world scout. The confirmation key must match, with no remaining queue or duplicate after a further reload. Daily status and score must agree with the host. The console prints server milliseconds since issue and the reply category. It omits keys, player identity and raw moves.

## Expiry cases

The same exported UI sends its own unmodified requests to a fresh in-memory `createLocal` server per case. Only this server's injected clock advances. The machine clock, browser clock and shared host are unchanged.

- `top-expiry` submits a Daily first miss one millisecond after the ticket deadline.
- `top-overdue` loses the original request before delivery and retries after reload, one millisecond after expiry.
- `top-committed` loses a successful reply at 300 ms and retries after the deadline. A confirmed ticket must replay the original score and time once.

The first two cases require no reward or stale recovery action, a closed Daily without a score and a playable Endless replacement. The strict gate also requires a localized expiry explanation, Back and no Retry. This exercises the actual expiry rule without waiting 15 minutes or simulating a rejection response.

## Comparison

On 8427 the first miss followed immediately by Enter produced a local rejection in both engines during the initial run. Return worked. The same Daily was still marked started after refresh and could be reopened with the original key. Another Chromium run reached the host in 77 ms, received `too_fast` and settled at 467 ms after Retry. In both browsers the two uncommitted expiry cases showed Retry even though the journal was clear. Pressing it returned a second expiry. Back worked.

For the corrected export run the strict check without the baseline flag.

```powershell
$env:GAME_URL='http://127.0.0.1:8428/'
node tests/quick-turns.mjs
```

On 8428 all 22 cases passed, including 16 on the packaged host and six isolated-clock cases. The 18 successful journeys each granted one result. The four uncommitted expiries granted none. The strict Top That check rejects a client refusal or server timing error. Server elapsed times in milliseconds from the full pass follow. An arrow marks a timing refusal followed by manual recovery.

| Input | Chromium | WebKit |
| --- | ---: | ---: |
| Top That first miss by key | 235 | 289 |
| First miss by pointer | 243 | 486 |
| Repeated choices, two recorded picks | 527 | 718 |
| Before-delivery loss, Later and Daily resume | 1556 | 2124 |
| Perfect Calm Endless | 920 | 736 → 1100 |
| Perfect Daily | 682 → 1055 | 867 → 1236 |
| Lasso Calm Endless | 978 → 1996 | 1358 → 2739 |
| Lasso Daily | 2300 | 2528 |

A further eight Top That runs measured ten comparisons. Each `reveal` pair logs choice event to removal of the Next control, then insertion to removal of that control, in milliseconds. The first ranged from 165–178 ms on Chromium and 205–218 ms on WebKit. The second ranged from 160–175 ms and 199–213 ms respectively. The strict check allows 5 ms clock tolerance on the 160 ms event interval. DOM timestamps do not establish physical display duration.

Local screenshots are under `.cache/quality/mesa/quick/<port>/`. Compare `8427/webkit-top-miss-local.png` against `8428/webkit-top-miss-result.png`, and `chromium-top-expiry-expired.png` on both ports. The corrected terminal message has a single reachable Back control. Uncommitted expiries cleared the journal, stayed closed after refresh and led to Endless. Committed replies recovered once at 900001 ms with the original 300 ms result. These checks cover expiry only among terminal server errors. They do not manufacture invalid tickets or moves.
