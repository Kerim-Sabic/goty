# Account removal with a linked billing profile

Witlands checks the signed-in player and the identity on the confirmation screen before making a write. The SDK detaches that player through the same queue as checkout. An account switch during detachment cancels the request. Local progress stays on the device. Players manage subscription renewal in their original store.

## Configuration and order

1. Use disposable accounts in a dedicated provider project. Verify the association between the app and the provider project, especially that a known test customer and their aliases resolve by the same UUID. An incorrect project could make a real account appear absent.
2. Install the [purchase handler](purchase-sync.md) before enabling erasure. Check an ordinary reconciliation, a transfer, and late events after deleting a disposable user. The production APIs have not been exercised.
3. On the server only, configure `REVENUECAT_ERASE=true`, `REVENUECAT_PROJECT_ID` and `REVENUECAT_ERASE_V2`. Use a secret scoped to customer reads, alias listing and customer deletion in the same project. Never ship a server key to a device or put it in source. The account function checks for a partial billing setup and refuses an incomplete deletion. In a project with no billing settings the existing account-only path remains available.
4. Verify from Settings → Save your land → Delete account. Confirm that a second login retains its own data and cannot confirm another user's request. Confirm the device no longer identifies the old billing customer after restarting. Capture signed-build traffic with sensitive fields redacted before finalizing the store declarations.

## Provider checks

The server reads the [v2 customer and aliases](https://www.revenuecat.com/docs/api-v2/customer) for the authenticated UUID. A different project, another identified alias, an unexpected primary ID or an incomplete page stops deletion before the account marker is set. Resolve such cases with the service provider. A customer shared by two people cannot be safely erased from one person's request.

The function marks the auth user with `app_metadata.erasing` before sending DELETE. A queued response is insufficient. Only a v2 read confirming absence allows deletion of the auth identity and its dependent records. A second absence check guards the interval around the marker if no customer existed. The service avoids [v1 subscriber lookup](https://www.revenuecat.com/docs/api-v1/customers) on this path because it can create a customer.

When confirmation times out, keep the account and marker. An authenticated repeat checks the provider again and finishes removing the account when possible. Provider downtime and stuck markers require monitoring. Do not clear a marker until the actual billing state is known. A rollback should preserve both the purchase gate and deletion handler for pending users. No automatic follow-up worker is running.

## Evidence and remaining risks

- `node --test tests/account-erasure.test.mjs tests/purchase-sync.test.mjs tests/mesa-store.test.mjs` exercises the same handlers and store queue as the app with injected dependencies. Renewal and transfer events during deletion request a retry. Late events after completion are acknowledged with no customer reads.
- `tests/erasure-model.test.mjs` preserves a historical failure model and an early proposal for comparison. It is separate from handler verification.
- `tests/account-journey.mjs --erasure` uses the [synthetic local build](account-journey.md) under `.cache/quality/mesa/account/erasure`. Four browser profiles passed with 114 intercepted requests. No external provider requests were made.
- The providers do not share a transaction. A request already in flight on another device can race the marker or create an alias after inspection. Stage a concurrency test and verify no recreation or unintended deletion, including a device still holding an older SDK identity. Production use remains disabled until the project, retention process, stale-client handling and public deletion route are verified.
