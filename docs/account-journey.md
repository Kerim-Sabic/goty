# Account confirmation and recovery

Settings → Save your land opens a comparison. Signing in never starts an upload. The account screen shows the signed-in address, affected copy and XP. The review replaces the menu and starts with Cancel focused on web. Escape leaves the review. Acknowledgement and confirmation are separate controls. The cloud deletion review explains that local progress stays and subscriptions must be cancelled separately.

- The settings host keys the form by account. Leaving invalidates unfinished reads and restores. The active form also checks the reviewed local journey, cloud revision and session before applying a restore.
- A synchronous lock rejects repeated confirmation. A pending upload or deletion blocks another write by that account in this app instance, even after Back. Reopening waits for settlement and reads fresh state. It never retries a write automatically.
- At 12 seconds a stalled restore stops and offers a new check. An outstanding write displays an uncertain outcome and stays locked through settlement. Leaving the page cannot recall a sent request. A failed upload needs a new read. A failed deletion needs fresh consent. Only known error messages reach the screen.
- The lock is in memory. Reloads and separate tabs need server-side ownership and revision enforcement. Clearing a store marker after confirmed deletion applies to the deleted identity only.

## Isolated proof

Run in a clean PowerShell session without real service configuration. Choose a fresh output directory for each build. Capture the old UI before applying the changes, then change both occurrences of `before` to `after` and omit the test flag.

```powershell
$env:EXPO_NO_DOTENV='1'
$env:EXPO_OFFLINE='1'
$env:EXPO_NO_TELEMETRY='1'
$env:EXPO_PUBLIC_SUPABASE_URL='http://127.0.0.1:8188'
$env:EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY='test_fixture'
.\node_modules\.bin\expo.cmd export --platform web --max-workers 2 --output-dir .cache/quality/mesa/account/before
node tests/account-journey.mjs --before
```

The test serves files via Playwright routing and intercepts Supabase in memory. No service or credentials are needed. Screenshots land under the export’s `shots/` directory. Use a static loopback server for the separate two-identity check, with `AUTH_URL` set to its root URL including the trailing slash, then run `node tools/account-proof.mjs`.

Scope excludes live email, billing, deletion infrastructure, physical keyboards on mobile and native screen readers. Synthetic storage events exercise the app's account switch handler. They do not model every cross-tab interleaving.
