# Account checks and purchase transfers

The purchases function's rules now live in `server/purchaseSync.ts`. Every outside call is injected.
`supabase/functions/purchases/index.ts` supplies the real Supabase and RevenueCat calls and runs `Deno.serve(handle)`.

## Rules
- **The account is checked before any subscriber lookup**, on both the webhook and the signed-in path. The check uses `auth.admin.getUserById`.
  This matters because RevenueCat's v1 `GET /subscribers/{id}` gets or creates the customer, so a lookup would bring a deleted customer back.
  States:
  - `absent`: error `user_not_found`, with status 404 or no status. Ids are never reused.
  - `erasing`: `app_metadata.erasing === true`.
  - `unavailable`: any other error, or no user.
  - `live`.
- **Webhook replies:**
  - absent: 200, acknowledged as irreversible;
  - erasing or unavailable: 503, so RevenueCat retries;
  - live: 200 only after the subscriber fetch, the wardrobe reconcile and any verified sale record all succeeded, else 503.
  - `$RCAnonymousID:` ids: 200. The app always identifies RevenueCat by the account id, so they map to no account.
- **TRANSFER:**
  - `transferred_to` then `transferred_from`, deduplicated case-insensitively, with anonymous ids skipped.
  - At most 8 accounts (64 raw ids). More than that is refused with 400 before any lookup.
  - Every live account is refreshed. The reply is 200 only if none was unavailable, erasing or failed; a failure does not stop the rest from being refreshed.
  - A transfer records no sale.
- **Signed-in replies:**
  - absent: 401;
  - erasing: 403;
  - unavailable: 503;
  - live: `{owned}`.

  A failed token check that is not a 4xx counts as unavailable (503), not as signed out.
- **Unchanged:**
  - Ownership comes only from the fetched subscriber, through `rights` and `planTerms`.
  - Sales go through `reconciledSale` (`server/commerce.ts`, untouched).
  - The claim-month check now reads the injected clock.
- **Responses:** webhooks now answer `{}` (before: `{owned}`). The signed-in path answers `{owned}` or `{}`.
- **Secret:** the webhook secret is compared over SHA-256 digests, without stopping at the first difference. A near miss is handled as a bearer token.

## Sources (read 2026-12-31)
- RevenueCat [Get or create subscriber](https://docs.revenuecat.com/reference/subscribers) and [deleting users](https://www.revenuecat.com/docs/dashboard-and-metrics/customer-history/manage-users) (do not confirm deletion with v1 GET).
- RevenueCat [webhook event fields](https://www.revenuecat.com/docs/integrations/webhooks/event-types-and-fields): TRANSFER carries the two arrays, and only the destination is notified.
  [Webhooks](https://www.revenuecat.com/docs/integrations/webhooks): non-2xx replies are retried 5 times.
- Supabase [auth error codes](https://supabase.com/docs/guides/auth/debugging/error-codes): `user_not_found`, plus the `code` and `status` fields on `AuthApiError`.
  The 404 status for `getUserById` comes from a secondary report. Code alone with status 404 or none counts as absent; any other status counts as unavailable.

## Checks
- `node --no-warnings --test tests/purchase-sync.test.mjs`: 6/6, real handler and real receipts/commerce modules with injected calls.
- Mutation check on a scratch copy: 7 of 7 breakages caught. They were: skipping the state check, looking up an absent account, acknowledging a pending transfer, ignoring erasure on sign-in, treating any error as absent, dropping the cap, and acknowledging a failed sale record.
- `deno check --cached-only supabase/functions/purchases/index.ts` and `npx tsc --noEmit`: clean.

## Open
- A user who starts erasure and never finishes keeps `erasing`. Their webhooks are retried and then dropped by RevenueCat, so no lookup happens.
- The [account function](erasure-gate.md) sets the marker when the billing path is configured. The integrated test covers callbacks during the marker window and after deletion. Staged callbacks and concurrent provider writes still need verification.
- Nothing was run against live Supabase or RevenueCat.
