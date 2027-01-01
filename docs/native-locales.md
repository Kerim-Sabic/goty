# Native language declarations

The game plays in English, Bosnian, Croatian and Serbian. These checks prove that both generated phone projects declare exactly those four languages. They inspect generated files only. They say nothing about how a phone, the App Store or Google Play then presents the app.

The [Expo localization configuration](https://docs.expo.dev/versions/latest/sdk/localization/#configuration-in-app-config) accepts one shared locale list for both platforms. `src/campaign.ts` uses the device language for a new journey. Returning players keep the language stored in their journey.

## Source of truth

The expected set is read from the `Locale` type in [common.ts](../packages/game-core/common.ts). That type is used by the saves and by the word tables. `app.json` is checked against it, not the other way round. The test also confirms that the startup choice in [campaign.ts](../src/campaign.ts) picks from the same four.

`app.json` passes one array to both platforms:

```json
["expo-localization", {"supportedLocales": ["en", "bs", "hr", "sr"]}]
```

## What is checked

**Configuration**

- `expo-localization` appears once in `app.json`.
- Its `supportedLocales` is a single array (no per-platform object).
- The array holds the game set with no missing, extra or duplicate entries.

**iOS**

- [ios-project.py](../tools/ios-project.py) reads the generated `Info.plist`.
- It requires `CFBundleLocalizations` to hold the same four.
- [native-check.mjs](../tools/native-check.mjs) applies the same rule to Expo's introspected plist.

**Android**

[native-check.mjs](../tools/native-check.mjs) inspects the generated project and requires all three of these:

- The single `<application>` carries `android:localeConfig="@xml/locales_config"`.
- `res/xml/locales_config.xml` contains only `<locale>` entries, and they are exactly the four.
- `app/build.gradle` has exactly one `resourceConfigurations += ["b+en", "b+bs", "b+hr", "b+sr"]`.

The resource filter also strips other languages' strings from bundled libraries. This is the plugin's documented behaviour, and the checks do not judge it.

## Observed on 1 January 2027

Both prebuilds ran offline with `--no-install`, the bundled template and no dotenv. Each used its own blank scratch directory.

- **Android** ran on Windows.
- **iOS** ran in WSL Ubuntu with Node 22, because Expo skips iOS generation on Windows.
- **Generated files:**
  - The iOS `Info.plist` lists `en, bs, hr, sr` in `CFBundleLocalizations`.
  - The Android manifest, `locales_config.xml` and the Gradle filter all list the same four.
  - The Xcode project's `knownRegions` stays `en, Base`, and no `.lproj` folders are generated. The checks do not require them.
- **Old projects fail.** Projects generated before the option, at b761e19, are rejected:
  - iOS: `CFBundleLocalizations None differ from the game localizations`.
  - Android: no locale config reference.
- **Mutations are rejected.** Each was applied to its own private copy:
  - [tests/ios-project.py](../tests/ios-project.py) rejects 14 changes, including five locale cases: removed, missing `sr`, extra `de`, duplicate, and a string instead of a list.
  - [native-locales.test.mjs](../tests/native-locales.test.mjs) rejects ten Android file changes, seven configuration variants and six plist values.

## Reproduce

Give each prebuild its own blank directory and pass the generated platform folders to the tests. The `_OLD` variables name projects generated before the option.

```sh
node tools/native-check.mjs
python3 -B tools/ios-project.py                        # Linux, WSL or macOS; prints the Project path
python3 -B tools/ios-project.py --inspect "$PROJECT/ios"
python3 -B tests/ios-project.py "$PROJECT/ios"
NATIVE_LOCALES_ANDROID=<android dir> NATIVE_LOCALES_IOS=<ios dir> \
NATIVE_LOCALES_ANDROID_OLD=<old android dir> NATIVE_LOCALES_IOS_OLD=<old ios dir> \
  node --test tests/native-locales.test.mjs
```

Without the variables, only the three configuration tests run and the four project tests are skipped. `PYTHON` overrides the interpreter used for the iOS inspection.

Still open: the language each device actually chooses, the OS per-app language settings, the store listings, and signed builds.
