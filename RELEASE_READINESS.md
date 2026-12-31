# Store release checks

**Internal development only.** No store upload, signed delivery, release agreement or live purchase. The working identifier `game.witlands.app`, version 0.1.0 and initial native counter 1 are provisional. Ascertain ownership and compare the highest previously used counter before signing. The production EAS profile uses a remote version source and automatic increments.

## What can be verified without a signing identity

Run `npm ci`, `npm run check`, `npm test`, then `node tools/native-check.mjs`. The last command uses an isolated project under the ignored cache. It writes a fresh native-review.json, checks Expo's iOS plist and generates Android sources without installing dependencies again. The source check does not include manifests merged by Gradle, signed entitlements or provisioning. For an additional bundling check, use `npx expo export --platform android --platform ios --output-dir .cache/mobile`. Play through the exported web app as well. Both a passing type check and a compiled Hermes file missed a worklet ordering error during this integration.

| Platform | Observed locally | Still required |
| --- | --- | --- |
| Android | The installed React Native template declares min 24, target 36, compile 37. Five splash screen densities were generated. The app requests Internet, vibration and audio settings at prebuild. Overlay, external storage read/write and microphone have removal directives. Automatic device backup is disabled to avoid restoring credentials and unverified device state. | Inspect the merged release manifest, in-app billing version and native library alignment. The generated local template uses a debug signing config. Supply release signing via approved build infrastructure. Verify certificate and version on the delivered AAB. |
| iOS | Expo introspection found the SplashScreen storyboard and no microphone or camera prompt. The React Native helper declares a 15.1 deployment floor. Resolve pods to verify the effective floor. The Windows CLI excluded iOS from native project generation. | Build using the approved Apple team, bundle identifier, certificates and profiles. Inspect the resulting archive, required-reason APIs, aggregated privacy report, capabilities, safe areas and tablet support. TestFlight and StoreKit verification remain open. |

Google's [target API policy](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en) specifies API 36 for these phone app submissions from 31 August 2026. Check the actual bundle against [Android’s 16 KB page-size guide](https://developer.android.com/guide/practices/page-sizes) and inspect every packaged ABI. [Apple's upload requirements](https://developer.apple.com/support/upcoming-requirements/) specify Xcode 26 or newer with the iOS 26 SDK or later. Recheck both consoles before submission. These are upload rules, separate from the oldest supported phone OS.

The defaults exposed a white launch surface and unrelated permissions. After [three launcher studies](docs/launcher-icons.md), Pip now appears on the icon and the ink launch screen. The local prebuild generated round and standard Android declarations with all three layers in five densities. Both mobile Hermes exports were approximately 8.7 MB each before asset packaging. We used [Expo's splash plugin](https://docs.expo.dev/versions/latest/sdk/splash-screen/) and [permission removals](https://docs.expo.dev/guides/permissions/) in app.json. Verify the splash-to-first-frame transition on a native release build. Follow [Expo's privacy manifest guidance](https://docs.expo.dev/guides/apple-privacy/) for the final linked libraries. Do not select reason codes speculatively.

## Current evidence

- The integrated tree exported Hermes bundles for both platforms. Deno type checked play, rooms, account deletion, gifts and purchases. Browser fixtures cover [checkout failures](docs/checkout-safety.md), account changes and grant removal. Signing, cloud deployment, store sandbox and physical testing remain open.
- The [four-language listing kit](store/listing/README.md) lists supported storefront locales and contains draft review notes. Supply real support and deletion endpoints. Check [Apple's account deletion requirement](https://developer.apple.com/support/offering-account-deletion-in-your-app/) and [Google's account and data deletion instructions](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en) against the signed build.
- Inspect the Android billing dependency resolved in release mode. The [Play Billing schedule](https://developer.android.com/google/play/billing/deprecation-faq) lists 31 August 2027 for version 8. Recheck against the actual upload date and the merged app.

## Before distributing

1. Resolve package ownership and build access. Check [service configuration](docs/environment.md), approved payment entitlements, safety, target audience, support, privacy and account deletion URLs against the actual release environment.
2. Reconcile Apple and Google disclosures against real SDK and backend behaviour. Keep disabled commercial products out of checkout. Run interrupted checkout, refund, restore, expiry, renewal and account-switch tests on the configured sandbox.
3. Verify performance, mute behaviour, cold launch and recovery, a complete expedition and rematch, purchase ownership and accessibility on real phones. Use the [release checklist](NEEDED.md) for remaining checks.
4. Capture native screenshots and clips from the candidate. Browser previews are composition studies. Preserve the approved prior version, rehearse rollback, and verify resulting binaries before any separate decision to submit.
