# Android library components preflight

[android-components.py](../tools/android-components.py) covers Android libraries outside the [native-input check](android-inputs.md). It pins the public objects they come from and reads what their library manifests declare. It also confirms the Gradle lines and POM edges that bring them into the app, and reads the `expo-notifications` manifest separately.

This is a limited dependency preflight. It is not the merged release manifest, and it says nothing about what the app uses at runtime. If you have a decoded merged manifest from a release build, the opt-in `--merged` option compares it with the pins; see [Comparing a merged release manifest](#comparing-a-merged-release-manifest). The script uses only the Python standard library and runs offline by default.

On 1 January 2027 the repository checksums matched all eleven files. Google Maven and Maven Central published SHA-256 for nine. For both ShortcutBadger objects Maven Central provided SHA-1 only, so those were cross-checked with the published SHA-1 and independently pinned with SHA-256 like the rest. These checks establish byte identity with the downloads under review.

## Reproduce

```sh
python3 -B tools/android-components.py --cache <folder with the 11 objects>
python3 -B tools/android-components.py --fetch          # only the 11 pinned public objects, into .cache/android-components
python3 -B tests/android-components.py                  # Git alone: fixtures and lockfile
ANDROID_COMPONENTS_CACHE=<folder> python3 -B tests/android-components.py
```

`--no-node` skips the installed-package checks. `--json <new file>` saves the report. `--merged <decoded AndroidManifest.xml>` adds the merged-manifest comparison below.

## What `--fetch` does

- It fetches only the objects that are missing from the cache.
- Each object is checked against its pinned SHA-256 before it is written.
- Each file is created fresh, never overwritten.
- It refuses redirects before following them and any object larger than 8 MiB.
- The list of fetchable objects comes only from [android-components.json](../tools/android-components.json): five AARs, their five POMs and the POM of the Amazon Appstore SDK.
- The source rows may only use Google Maven or Maven Central.
- It fetches no jar, no other URL, and accepts no licence terms.

## How the libraries arrive

| Installed line | Library | Further POM edge |
|---|---|---|
| `expo-notifications` 58.1.12, `android/build.gradle:43` | `com.google.firebase:firebase-messaging:25.0.1` | 21 dependencies in its POM, not inspected here |
| `expo-notifications` 58.1.12, `android/build.gradle:45` | `me.leolin:ShortcutBadger:1.1.22@aar` | none |
| `expo-application` 58.1.2, `android/build.gradle:22` | `com.android.installreferrer:installreferrer:2.2` | none |
| `react-native-purchases` 12.5.2, `android/build.gradle:131` | `com.revenuecat.purchases:purchases-hybrid-common-store-amazon:22.4.0` | compile: `purchases-store-amazon:11.11.1`, which has runtime edges to `com.amazon.device:amazon-appstore-sdk:3.0.5` and to `purchases:11.11.1` (pinned in android-inputs) |

The lockfile check runs from Git alone:

- `expo-notifications` and `react-native-purchases` are direct, exact dependencies.
- `expo-application` arrives only through `expo-notifications`.

With `node_modules` installed, the script also checks each declaration line verbatim, its line number and the installed package version.

## What the pinned manifests declare

These are measured from the pinned objects on 1 January 2027. None of the five AARs contains native code.

| Library | Permissions | Components |
|---|---|---|
| firebase-messaging 25.0.1 | `ACCESS_NETWORK_STATE`, `POST_NOTIFICATIONS`, `WAKE_LOCK`, `com.google.android.c2dm.permission.RECEIVE` | exported receiver `com.google.firebase.iid.FirebaseInstanceIdReceiver`, guarded by `c2dm.permission.SEND`; unexported `FirebaseMessagingService` and `ComponentDiscoveryService` |
| installreferrer 2.2 | `com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE` | none |
| ShortcutBadger 1.1.22 | 16 in total: 15 launcher-specific badge permissions (Samsung, HTC, Sony, Apex, Solid, Huawei, OPPO, EvMe) plus `android.permission.READ_APP_BADGE` | none |
| purchases-hybrid-common-store-amazon 22.4.0 | none | none; its `classes.jar` holds no classes |
| purchases-store-amazon 11.11.1 | none | exported receiver `com.amazon.device.iap.ResponseReceiver`, guarded by `com.amazon.inapp.purchasing.Permission.NOTIFY`; ProGuard `-keep class com.amazon.** {*;}` |

The `expo-notifications` manifest is read separately and pinned by SHA-256 (`08d7b717…`):

- permissions: `POST_NOTIFICATIONS` and `RECEIVE_BOOT_COMPLETED`;
- `ExpoFirebaseMessagingService`, a `NotificationsService` boot receiver and a `NotificationForwarderActivity`, all unexported.

The five library manifests declare 21 distinct permission names. Some overlap the Expo manifest.

## Points for review

- `enableRemoteNotifications: false` in `app.json` changes only the iOS plugin. The Android notification module declares Firebase Messaging and ShortcutBadger unconditionally.
- Both `expo-notifications` and firebase-messaging declare `POST_NOTIFICATIONS`.
- The exported Amazon receiver names a class outside the five AARs. We did not fetch the SDK jar. The RevenueCat relay AAR has no classes. The downstream AAR requests retention of `com.amazon.**` in its consumer rules. The final packaged content remains to be established.
- Check the final merged manifest, dependency tree, packaged notices and release shrinker output on the Android build host. Compare the resulting permissions and services with the product's local reminders and store configuration before release.

## Comparing a merged release manifest

The development run passed 32 checks using the 11 verified inputs. Both manifest tools accepted a labelled synthetic example. Tests included an empty filter with no export declaration, missing names and an unresolved export value. A release binary is still required to establish what ships.

With a release APK or AAB, extract the decoded XML and run both checks offline from the repository root. These commands use the default input caches.

```sh
bundletool dump manifest --bundle app.aab > merged.xml        # or apktool; the tool takes decoded XML text only
python3 -B tools/android-components.py --merged merged.xml
python3 -B tools/android-inputs.py --merged merged.xml       # billing permission and version, unchanged
```

The option reads one local file. It decodes nothing, builds nothing and fetches nothing. It rejects binary AXML, zip containers, malformed XML, a missing `<manifest>` root and anything other than exactly one `<application>`. Names are qualified against the manifest `package`, so `.MainActivity` and fully qualified names compare equal. The `expo-notifications` manifest uses relative names, which resolve against its Gradle namespace `expo.modules.notifications`. With `node_modules` present, that namespace line is checked verbatim.

The `merged` object in the report has five sections.

- `file`: SHA-256, byte count and package of the supplied XML, so the evidence can be identified later.
- `sources`: one entry per pinned library manifest (`fcm`, `referrer`, `badge`, `store`, `storePay`) and `expoNotifications`. Each entry has its pinned permissions split into `observed` and `absent`, and one row per pinned component with `status` (`observed` or `absent`) and the pinned and merged kind, `exported`, guard permission, `enabled` and actions.
- `sharedPermissions`: permissions pinned by more than one source (for example `POST_NOTIFICATIONS`), so one source's absence is not hidden by another's.
- `unattributed`: permissions and components that no pin declares, such as the app's own activity, `INTERNET` or `BILLING`.
- `billing`: whether `com.android.vending.BILLING` is present and the `com.google.android.play.billingclient.version` value. The pinned billing chain is still judged by `android-inputs.py --merged`.

The following failures set exit code 1.

| Failure | Why |
|---|---|
| A pinned component that is exported with a guard is still exported, but without that permission or with a different one | For example, the FCM receiver without `com.google.android.c2dm.permission.SEND` or the Amazon receiver without `Permission.NOTIFY` requires inspection of the effective receiver guard |
| A component pinned as private is exported | For example, `FirebaseMessagingService` or the Expo `NotificationsService` |
| A pinned component merged as a different kind | For example, a receiver that became a service |
| A pinned component with an intent filter but no explicit `android:exported` | [Android requires an explicit export declaration](https://developer.android.com/about/versions/12/behavior-changes-12#exported) for filtered activities, services and receivers targeting API 31 or later |
| An unresolved `android:exported` attribute on a pinned component | The input must resolve the boolean to compare it with the library declaration |
| A component declared more than once | The merger should have collapsed it |

The following observations print as `REVIEW` and require a separate decision.

- a pinned exported component that is no longer exported (it may be intentional).
- pinned actions that are absent, or actions the pin does not declare.
- a pinned component that is disabled.
- an unattributed exported component, with its guard or `none`.
- an unattributed intent filter without an explicit `exported`.

An absent pinned permission or component is listed for review. Removing a library, or a `tools:node="remove"`, is a product decision. The comparison judges only what the pins describe. It never assumes that the whole merged manifest equals them, and unknown dependencies stay under `unattributed` for a person to review. A run without failures prints `Merged manifest: no failures among pinned declarations. Review items above are not judged.`

No real merged manifest was available when this was written, so no release result is recorded here. The tests build one from the pins with the app's package `game.witlands.app`, an exported `.MainActivity`, `INTERNET`, `BILLING` and billing version 9.2.1. Each fixture carries the XML comment `SYNTHETIC TEST FIXTURE … Not release evidence.` The mutations cover:

- a lost or changed guard;
- a private component exported;
- an intent filter without `exported`;
- a kind change and a duplicate;
- a removed library reported as absent;
- the review items;
- relative names;
- rejected inputs;
- the namespace line;
- the CLI exit codes.

## Offline Android credits

The Android library list includes the six dependency coordinates and versions in [android-services.json](../licenses/in-app/android-services.json). The credits screen displays local text. It opens no links. A declared dependency does not show that a feature is active.

| Input | Checked text |
|---|---|
| [Firebase Messaging](https://dl.google.com/dl/android/maven2/com/google/firebase/firebase-messaging/25.0.1/firebase-messaging-25.0.1.pom) | Apache 2.0, using the complete text already bundled for fbjni |
| [ShortcutBadger](https://github.com/leolin310148/ShortcutBadger/blob/6d4ce808b0a1abe0ac31dc93d46a78ebecdebfbe/LICENSE) | Leo Lin's upstream attribution, plus the same Apache 2.0 text. This is the revision documenting 1.1.22, without a corresponding release tag. |
| [RevenueCat hybrid](https://github.com/RevenueCat/purchases-hybrid-common/blob/22.4.0/LICENSE) and [Android](https://github.com/RevenueCat/purchases-android/blob/11.11.1/LICENSE) | The two tagged MIT licence files, including the separate 2019 and 2018 attributions |
| [Install Referrer](https://dl.google.com/dl/android/maven2/com/android/installreferrer/installreferrer/2.2/installreferrer-2.2.pom) and [Amazon Appstore SDK](https://repo.maven.apache.org/maven2/com/amazon/device/amazon-appstore-sdk/3.0.5/amazon-appstore-sdk-3.0.5.pom) | The licence name and reference URL from each POM. Review their terms and any distribution obligations before release. |

The offline inspector passed 19 tests with the eleven downloaded files. The seven checks in [tests/notices.py](../tests/notices.py) passed on a fresh three-platform export with external maps. Each of the six new titles and coordinates appeared in Android Hermes only. All six bodies were present there. The existing 57 web, 66 iOS and 65 Android package records, seven native Android texts and 63 billing components remain separate. See [reproduction instructions](native-notice-review.md).

## Not covered

- The Amazon SDK jar.
- The transitive dependencies of firebase-messaging, which are listed in the JSON.
- The RevenueCat core and billing chain, which [android-inputs](android-inputs.md) pins.
- Producing or decoding the merged manifest. `--merged` only compares a decoded XML file someone supplies. R8 output, Gradle conflict resolution, signatures and the rest of an APK or AAB are not checked.
- Any runtime use of these classes, permissions or receivers.
