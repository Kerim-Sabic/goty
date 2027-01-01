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

## One device, two tabs

The confirmation screen uses the same journey and device revision that the player can see. If another tab writes first, upload and restore stay closed. If the device changes while a review is open or the cloud read is in flight, the game keeps the newer local copy. A successful restore writes to storage before changing the map or reminders.

Use the isolated export above with a fresh directory named `arcade06b` beside `before`. The test opens a second page on the same origin. It changes XP before upload, before restore, after acknowledgement and during a delayed restore. The test then reloads and checks which value survived. In English and large-text Serbian, Chromium and WebKit preserved the second tab’s XP in all 16 cases. The local server fixture received no cloud writes.

```powershell
$env:ACCOUNT_BUILD='arcade06b'
node tests/account-journey.mjs --device --tabs
```

## Device-only round recovery

Use Node 24 and the same five synthetic environment settings above. Export the current checkout to a fresh device directory. Playwright serves that directory in memory and intercepts all service calls. No listening server, real project, user or provider is required.

```powershell
.\node_modules\.bin\expo.cmd export --platform web --max-workers 2 --output-dir .cache/quality/mesa/account/device
node tests/account-journey.mjs --device
node --test tests/backup.test.mjs tests/finish-queue.test.mjs
```

The device mode runs the existing confirmation, stale revision, wrong identity, delayed reply and consent checks. It adds synthetic Scale records created by the app’s own `rememberFinish` after the first sign-in. A has one Daily and one Endless record. B has an intervening Endless record. The test reads both the primary journey and its safety copy. Synthetic changes to the browser session exercise the storage reconciliation listener.

- Switching from A to B while reviewing Daily must close the previous prompt. B can open only its own Endless review. Neither switching nor reloading may submit a round.
- The actual cloud write must omit the pending journal and settlement marker. The restore fixture deliberately adds a different valid-looking ticket and settlement marker to the cloud copy. The confirmed restore must apply its 42 XP difference and preserve the device journal and marker exactly.
- A mismatched deletion reply and a failed deletion must leave both owners’ tickets intact. English receives immediate confirmation. Serbian holds the response past the UI timeout, switches to B and then delivers A’s success. Both paths must remove exactly A’s two records. B must remain able to retry its ticket after reload.
- B’s one deliberate retry receives a synthetic 503. The error screen must show the localized connection message and preserve the unresolved record. A third identity without any record must have no retry or resume action. The test checks the submitted key, guess and synthetic bearer identity in memory.

The test exercises UI and device storage. Server-side deletion and settlement are outside this fixture. Use `tests/earned-connected.mjs` separately for real local guest settlement.

### Observed on the preservation build

All four profiles passed with `--device`, using Chromium and WebKit at 390 × 844 English and 320 × 568 Serbian large with reduced motion. The account fixture observed 28 cloud-save and deletion requests per English run and 31 per Serbian run, including reads and deliberately rejected operations. Each run issued exactly one finish request, from B. Neither the ticket identifiers nor the injected provider error appeared in the checked screens. Review `.cache/quality/mesa/account/device/shots/webkit-sr-pending-a.png`, `webkit-sr-pending-b.png` and `webkit-sr-interrupted.png` in the same directory.

One early WebKit run found the old journal when the purchase marker disappeared. The updated client writes the pruned device journey before clearing that marker. The delayed deletion test inspects both device slots at the instant of marker removal. All four profiles passed on the fresh device-b export, covering 118 intercepted requests. The writes span multiple storage keys. Device shutdown or unavailable storage can still interrupt cleanup. Set `ACCOUNT_BUILD` to the name of a fresh fixture directory when keeping an older export for comparison.

### Interrupted mirror update

On the first layout after startup the client checks the recovery copy even if the current save has no changes. If only the primary update finished, the next write repairs the mirror. A failed mirror update can retry without rewriting the primary. A different tab’s progress and a newer mirror format are preserved.

The restart run reintroduced A’s stale queue into the recovery copy only, then reloaded under B. All four profiles retained B alone in both slots before a retry. The fixture models the resulting storage contents. Physical power loss, permanent storage failure and closing before the primary write remain unverified.
