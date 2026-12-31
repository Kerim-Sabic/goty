# Interrupted private room finishes

Run with Node 24 and the checkout’s Playwright installation. The test accepts only numeric loopback URLs ending in a slash. The default host is the 8434 baseline. Use a separate integrated build for the strict rerun.

```powershell
$env:GAME_URL='http://127.0.0.1:8434/'
node tests/room-return.mjs --before
```

Set `GAME_URL` to the candidate and run `node tests/room-return.mjs --strict`. Optional filters are `ENGINE` (chromium or webkit) and `CASES` (comma-separated entries below). Each case gets a new pair of guests and a new private room. There are two occupied seats in a five-seat room. Chromium runs at 390 × 844 in English. WebKit runs at 320 × 568 in Serbian with large text. Both use reduced motion.

## Reproduction

1. Finish the opening comparison on the host. In Play, select To Scale, Play with friends and five seats. Create a room. In a separate guest profile open the invitation link, join, then start from the host.
2. Enter the same issued comparison on both devices. Change the first submitter's estimate by one step. Leave the other estimate unchanged. Lock the changed estimate. The browser intercepts only that first finish, either before delivery or after successful server processing.
3. Observe Retry on the interrupted device. Have the other player finish. Compare that player's view of the room with the interrupted device's still-unconfirmed view.
4. Reload the interrupted device. Host cases reopen Play → friends → recent code. Guest cases use the invite URL and Join. Verify the server's view before allowing a resubmission. Revisit completed standings through the opposite route on each device.

| Case | Interruption | Required recovery |
| --- | --- | --- |
| recent-request | Host POST lost before delivery | Recover original estimate via recent rooms |
| invite-request | Guest POST lost before delivery | Recover original estimate via invite |
| recent-reply | Host acknowledgement lost | Read existing verdict without another finish |
| invite-reply | Guest acknowledgement lost | Read existing verdict without another finish |
| invite-expiry | Guest POST lost, room expires | No retry, stale prompt or friendly reward |
| spelling-request | Guest loses Nobody Said That submission | Only reviewed answer names retained and retried |

The spelling case and the first four cases use the loopback room service. The expiry case uses the same UI and an isolated copy of the local room engine with its own clock. It advances to one millisecond past the room deadline after the peer finishes. No host or machine clock changes. Requests come from the UI without payload edits.

For request losses, a disposable browser also presents the interrupted storage to the already joined peer using that peer’s own session. It must offer normal play without adopting the other guest's retry. The test blocks finishes from this context. The browser state stays in memory.

## Acceptance criteria

`--before` requires the reset defect on a lost request. It reopens the comparison and measures the reset without submitting a replacement answer. `--strict` rejects a fresh play and allows only the original payload. It follows the recovery controls when present. Both modes check lost acknowledgements against the already recorded score and elapsed time. Each completed room must have two stable verdicts, a matching replay of each player's answer under the issued Scale rules, and matching scores on both screens. A friendly game must leave personal rounds, history, XP, scouts and solo settlement records untouched.

Screenshots stay in `.cache/quality/mesa/return/<port>-before/` or the corresponding strict directory. Room codes are masked. Logs omit invite URLs, identifiers, tickets and submitted moves. Scale moves must have only a finite numeric guess. The additional spelling case uses three prompts from Nobody Said That in the same five-seat flow. The browser types reviewed names with a distinctive punctuation suffix. The suffix must be absent from local and session storage. The baseline detects that spelling on the intercepted request, whereas strict mode checks the canonical name on the wire and in the device record. The test does not print answers or take pictures of typed fields. Live accounts, native devices and five simultaneously occupied seats are outside the checks.

## 8434 observations

In both browsers, recent and direct entry lost the changed Scale answer after an interrupted request. The original seat still appeared as started. Replay opened the initial estimate instead of preserving the submitted one. In both spelling cases the original first request carried the typed suffix, the browser retained no matching text and the guest returned to an empty first prompt.

Both lost-reply paths per browser kept the server verdict. The interrupted screen still offered Retry while the peer saw final standings. A fresh read recovered both scores and original times. Neither profile needed a new play or a second finish. The clocked expiry runs showed the closed-room message, left only the peer's verdict and allowed Back.

Inspect the masked captures in `.cache/quality/mesa/return/8434-before/`. Compare `chromium-invite-reply-interrupted.png` with `chromium-invite-reply-final.png`. For the compact layout use `webkit-recent-request-interrupted.png`, `webkit-recent-request-reset.png` and `webkit-invite-expiry-expired.png`.

A strict Chromium recent-request run on 8434 failed as expected because the baseline has no durable room receipt. A baseline pass documents the defect. A strict candidate run must independently pass the journal, identity, expiry and recovery checks.

## Recovery on the next build

The first integrated export passed all twelve strict cases in Chromium and WebKit on 31 December 2026. All six interrupted submissions offered their original moves again after a fresh host read. All four lost successes restored the original verdicts without another finish. Both expired rooms closed safely. A masked 320 px review confirmed that the explanation and Retry fit above the scores.

A room finish has its own small device record, separate from the campaign, cloud backup and solo rounds. The device matches a recent room against the current guest and the host's room expiry, game and seat. Only the host can confirm a score. A saved move never grants rewards or sends itself. Leaving the room does not pause the clock. A result counts at the first successful receipt by the host.

The storage limit is eight answers across guests. The next read discards stale entries at room closure or after 24 hours. Matching labels keep raw account IDs and invitation codes out of these records. They serve only to find the right record. The server checks the authenticated seat again, including when a new app sends an expected seat on a retry. Older hosts can still receive the original request shape. If storage is blocked the screen offers an in-memory retry while it remains open.

[Device checks](../tests/room-receipts.test.mjs) cover stale and damaged entries, storage failure, two accounts, deletion, repeated replies, a changed seat and host compatibility. The [room suite](../tests/rooms.test.mjs) reopens saved moves through the real rules for all eight games and four locales. These checks use local guests. A restart of the in-memory test host still ends that session.
