# Checkout recovery

These are isolated browser experiments. A Playwright adapter replaces the authentication service and purchase SDK. The app still opens the actual review, waits for the owner, checks the offer, writes a durable hold, requests verification and applies the result. No live store was contacted or charged.

## Android return from payment approval

The [RevenueCat React Native installation guide](https://www.revenuecat.com/docs/getting-started/installation/reactnative) recommends `singleTop` or `standard` when another app may handle payment approval. On 1 January 2027 the previous Android prebuild generated `singleTask`. A [local Expo plugin](../tools/withBillingReturn.js) now selects [singleTop](https://developer.android.com/guide/components/activities/tasks-and-back-stack) for the main activity. No credential or store setting changes.

The offline `node tools/native-check.mjs` prebuild found one main activity with `singleTop`. Its launcher filter and browsable Witlands invitation filter were both present. `node --test tests/native-activity.test.mjs` checks repeat application, unrelated activities and a missing launcher. Inspect the merged release manifest separately. On a signed device, test a new invitation while the game is visible and from another activity, the Back stack, cancellation, approval in another app and recovery of the same pending purchase. For the second invitation, leave another activity on top, open a test `witlands://` link and inspect `adb shell dumpsys activity activities` for duplicate MainActivity entries. Check for one invitation, one recovery and the expected return destination. No payment or external return was exercised here.

## Observed failures and changes

- A [store problem](https://www.revenuecat.com/docs/test-and-launch/errors) can follow a successful charge. A code 2 reply used to clear the purchase marker. Now codes 2, 6 and 20 leave the action on **Check purchase** [even after a restart](../design-log/checkout/after-restart.png). An empty reply leaves the hold in place. A later server grant clears it and delivers the outfit without reopening checkout.
- A provider cancellation with code 1 and no legacy flag used to show pending. It now returns to a deliberate retry with a cancellation message.
- A failed local write used to fall back to volatile memory. The review now checks storage before allowing the payment sheet. This applies to SQLite-backed local storage on native as well. Only the browser path has been exercised end to end.
- A second tab used to rely on timing. On browsers with Web Locks a [busy tab](../design-log/checkout/busy-tab.png) now declines a concurrent checkout immediately. It never queues a payment on release. Without Web Locks the process guard and persistent marker remain, with no atomic guarantee across tabs or devices.

A local marker grants no access. Verify again on the server after uncertain results. The separate [Restore](https://www.revenuecat.com/docs/getting-started/restoring-purchases) action can open a system login prompt and runs only on request. Confirm the provider transfer policy and test two sandbox identities on the same handset before enabling sales. An unresolved hold with no eventual grant needs provider reconciliation. Never clear it automatically on an empty response.

## Reproduce

Use a dedicated PowerShell terminal with the loopback authentication fixture in [environment setup](environment.md). Add the dummy key below before exporting. Keep these builds separate from distributed packages.

```powershell
$env:EXPO_PUBLIC_REVENUECAT_WEB='test_fixture'
npx.cmd expo export -p web --no-minify --output-dir .cache/checkout-proof
python -m http.server 8166 --bind 127.0.0.1 --directory .cache/checkout-proof
```

In a second terminal run the following. The empty case covers sign-in, cancellation before payment, late verification, equipping, restoring, refund, a different account in a second tab and the set preview. The fault runs check payment counts and durable state. All screenshots stay under the ignored cache.

```powershell
$env:AUTH_URL='http://127.0.0.1:8166/'
$env:NO_CHANNEL='1'
foreach ($engine in 'chromium','webkit') {
  $env:BROWSER=$engine
  foreach ($fault in '','1','2','6','20','storage','parallel') {
    $env:STORE_FAULT=$fault
    node tools/commerce-proof.mjs
    if ($LASTEXITCODE) { throw "Checkout test failed for $engine $fault" }
  }
}
```
