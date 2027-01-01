# iOS project and local reminders

The game offers an optional local reminder at 17:00. It has no remote push service. An initial Expo prebuild still included the development APNs entitlement. The [Expo notifications plugin](https://docs.expo.dev/versions/latest/sdk/notifications/) is now configured with `enableRemoteNotifications` disabled. Both the introspected settings and generated entitlements file omit the key.

## Repeat the project check

Use the application lockfile and installed dependencies. On Linux or WSL with Node 22 and Python 3, run from the checkout root.

```sh
python3 -B tools/ios-project.py
```

The script creates a fresh directory below `.cache/native-review`, copies only the project inputs for prebuild and runs Expo offline with its bundled template, no dependency installation and no dotenv loading. Keep the path after `Project` on the first line. To inspect the generated tree and exercise fourteen deliberately broken copies including five [localization changes](native-locales.md), pass its `ios` subdirectory to both commands. These reads and scratch tests also work with Python 3.12 on Windows.

```sh
python3 -B tools/ios-project.py --inspect "$PROJECT/ios"
python3 -B tests/ios-project.py "$PROJECT/ios"
```

The WSL project and Windows recheck agreed on the 16.4 deployment target in the Podfile and all four Xcode settings. The project used Hermes, iPhone portrait, four iPad orientations, version 0.1.0 build 1, both invitation schemes, a 1024 px RGB app icon and a centered 196 / 392 / 588 px splash image. There were no background modes, camera or microphone purpose strings or extra entitlements.

## Changes while a permission prompt is open

Only one operation writes the daily reminder identifier at a time. A newer choice wins. Switching to Calm while a permission request is pending suppresses a late grant. An in-flight schedule must finish before cancellation, including after a language change. Changing language alone checks the existing permission without prompting. Reading an older Calm save also disables reminders.

`node --no-warnings --test tests/reminders.test.mjs` exercises the real adapter against controlled permission and scheduling responses. Ten cases passed. The [browser comparison](../design-log/reminders/README.md) checks the visible fallback and independent settings.

## Remaining evidence

The prebuild does not run CocoaPods, Xcode, a codesign operation or a simulator. Inspect the signed entitlements and resolved deployment target after linking, then check the launch transition, invitation URLs, notification permissions, actual firing time, time-zone changes, cancellation, TalkBack and VoiceOver on phones. Confirm that turning off alerts on the device also leaves the app in a comprehensible state.
