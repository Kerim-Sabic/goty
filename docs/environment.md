# Build and service setup

## Local development

Use Node 24 and `npm ci`. The postinstall script copies CanvasKit to `public/`. A fresh solo preview needs no environment variables. Export to a new directory under `.cache/` so existing local films and screenshots in `dist/` are kept. [Local multiplayer](../README.md#play-on-this-computer) uses an in-memory server. Never expose the test host on a public interface.

The database test harness needs a disposable local PostgreSQL cluster with permission to create test databases and role fixtures. See [server tests](../server/README.md#tests). Use a loopback client config at `.cache/postgres/local.json` and install `pg` next to it. The separate `node tools/save-proof.mjs` expects the scratch database `postgres` at `127.0.0.1:55567`. After shutting the cluster down, archive the config as `stopped.json` so database tests can detect that the fixture is offline. With the cluster restarted, `PLAY_PG` can point to that client config for the server tests. Never use a working project as the fixture.

## QA prerequisites

`npm ci` installs everything `npm test` needs. Several checks under `tests/*.py` run on a separate Python and need public tools that `npm ci` does not install. Install these yourself; the repository pins none of them.

| Tool | Needed by | Measured with |
| --- | --- | --- |
| Python 3.12 | all `tests/*.py` and `tools/*.py` | 3.12.10 |
| NumPy | audio tests (`audio-repair`, `audio-profile`, `score-master`) and several art tests | 2.5.5 |
| SciPy | `tests/audio-repair.py` (filter reference) | 1.18.1 |
| Pillow | art tests (`*-art.py`, `launcher-icons.py` and others) | 13.0.0 |
| FFmpeg with libmp3lame, on `PATH` | audio tests and `audio/repair.py` | 9.1 |

Audio comparisons against private studio takes and score masters skip on a clean checkout and say so with counts. An incomplete or changed set fails. See [audio repair](audio-repair.md#with-and-without-the-private-masters). Byte-for-byte MP3 rebuilds have been confirmed only with the FFmpeg build listed above.

## Account test without a service

In a fresh PowerShell session with no billing keys, prepare a separate fixture export.

```powershell
$env:EXPO_PUBLIC_SUPABASE_URL='http://127.0.0.1:8188'
$env:EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY='playtest-local-fixture'
npx.cmd expo export -p web --output-dir .cache/account-qa
python -m http.server 8166 --bind 127.0.0.1 --directory .cache/account-qa
```

In another terminal run `node tools/account-proof.mjs`. The test intercepts the local API on 8188 in Chromium, verifies one explicit first upload, opens the monthly card with an annual entitlement, arms an overwrite, switches accounts and checks that the confirmation is gone. Close the fixture shell after the test. Keep this export separate from playtest packages.

## Connected development build

Only the following public fields belong in the client. Supply them in the build environment for the target platform.

| Field | Purpose |
| --- | --- |
| `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Project endpoint and public client key |
| `EXPO_PUBLIC_WEB_URL` | Confirmed HTTPS root for invitations, the privacy page and shared challenges |
| `EXPO_PUBLIC_REVENUECAT_IOS`, `EXPO_PUBLIC_REVENUECAT_ANDROID`, `EXPO_PUBLIC_REVENUECAT_WEB` | Platform SDK keys for a sandbox offering |

Apply all nine [versioned migrations](../supabase/migrations/) in order in an isolated Supabase environment. Check [email code templates](https://supabase.com/docs/guides/auth/auth-email-passwordless) for sign-ins and new accounts. The UI expects a code using `{{ .Token }}`. Confirm email delivery, rate limits and account recovery with test identities. The account deletion entry is `/?account=delete`. Host the privacy and deletion pages from `public/` at the web root after reviewing the text.

The hosted gifts handler always returns 403. Only the local test host implements gift transfers and crossing challenges. The four other Edge Functions use `SUPABASE_URL` and server-only `SUPABASE_SERVICE_ROLE_KEY`. The play handler also supports the project's default secret key. Keep secrets out of source, build logs and client variables. [Function configuration](../supabase/config.toml) retains the platform JWT check for play, rooms and account deletion. Purchases needs the independent webhook authorization path. It verifies the configured header or the signed-in user inside the handler, then pulls a fresh subscriber record. See [Supabase authorization layers](https://supabase.com/docs/guides/functions/auth-headers).

For Realtime, require authenticated private channels and test both a permitted and an unrelated player with the policies in the migrations. Run a staging load test for Siege polling and reconnects. Review the 35-day default cleanup in `public.play_sweep()`, its separate 400-day Daily ticket retention and the retention of expired friend rooms. No cleanup job has been scheduled. Agree on retention before enabling a job.

## Store sandbox

Use `REVENUECAT_REST_V1` and a separate `REVENUECAT_WEBHOOK_AUTH` only in the purchases function. Configure the matching full Authorization value for the webhook. Set `ALLOW_SANDBOX=true` only in the isolated test environment. Use the signed-in player's UUID as the app user ID and check product identifiers in a real subscriber response.

Before connecting payments, configure and exercise [account removal](erasure-gate.md) and [transfer reconciliation](purchase-sync.md) on the same isolated project. A billing deployment missing the v2 erasure configuration rejects account removal. Keep it out of release.

| Offer | Required identifier and class |
| --- | --- |
| Celestial heroes | `divine-knight`, `divine-mage`, `divine-rogue`, `divine-barbarian` as non-subscriptions |
| Capitals | `capital-sun`, `capital-moon` as non-subscriptions |
| Plus | `plus-month` with `P1M` or `plus-year` with `P1Y` |
| Collections | `starter` and `dominion` as non-subscriptions. Suppress the latter for a partial collection. |
| Season | Use the exact `season-YYYY-MM-DD` issued by `seasonSku()` for the current 28-day UTC season. Retain legacy receipts for restoration. The undated `season` grants no pass tiers. |

Use the [checkout fault suite](checkout-safety.md) before sandbox tests. To test optional ledger writes on an isolated backend, set a stable server-only `COMMERCE_LEDGER_KEY` of at least 32 characters on the purchases function. Keep it out of local fixtures and client settings. With no key, the handler skips recording sale events.

Only expose these eligible products after sandbox testing. The other cards are design previews. The UI checks category, period and current storefront price. Verify renewals, cancellation, entitlement loss, account switching and restored items against each storefront. No products, credentials, webhooks or deployments were created by this build.

## Signed handset work

Use the [iOS CocoaPods source kit](ios-kit.md) for the iOS build and the original [mobile source kit](mobile-kit.md) for Android. Their purchase SDK pins and notices differ.

Confirm identifiers in `app.json` before linking the EAS project. Run `node tools/mobile-export.mjs --out .cache/mobile` to test bundling locally. The custom video module and purchases need native compilation. With signing and build authorization, use the internal `preview` profile in [eas.json](../eas.json) for tester builds. It targets an [Android APK](https://docs.expo.dev/build-reference/apk/) and iOS internal distribution. Record physical-device results in the [release checklist](../NEEDED.md) before any submission.
