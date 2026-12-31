# iOS privacy manifests

`tools/ios-privacy.py` reads local podspecs, source, bundled manifests, an optional generated project and Apple’s saved JSON reference. It checks the documented categories and codes, flags unknown API names and enforces the clip module’s own declaration. It makes no store submission or determination about third-party purposes.

## Sources

Apple Developer Documentation, Bundle Resources. Checked using Apple’s public DocC JSON on 31 December 2026 UTC.

- [Privacy manifest files](https://developer.apple.com/documentation/bundleresources/privacy-manifest-files)
- [Describing use of required reason API](https://developer.apple.com/documentation/bundleresources/describing-use-of-required-reason-api)
- [Adding a privacy manifest to your app or third-party SDK](https://developer.apple.com/documentation/bundleresources/adding-a-privacy-manifest-to-your-app-or-third-party-sdk)
- [NSPrivacyAccessedAPIType](https://developer.apple.com/documentation/bundleresources/app-privacy-configuration/nsprivacyaccessedapitypes/nsprivacyaccessedapitype) — five categories and 17 reason codes parsed
- [NSPrivacyAccessedAPITypeReasons](https://developer.apple.com/documentation/bundleresources/app-privacy-configuration/nsprivacyaccessedapitypes/nsprivacyaccessedapitypereasons)

The pages are not copied into the repository.

## What the local inputs show

**Observed in sources.** The scan included 28 autolinked pods and six React Native core pods. Thirteen of the 34 included a privacy bundle in their local specifications. The twelve dependencies were React-Core, React-cxxreact, React-timing, RCT-Folly, boost, glog, ExpoApplication, EXConstants, ExpoFileSystem, ExpoLocalization, ExpoNotifications and ExpoSystemUI. The thirteenth is WitlandsClip. All thirteen used recognized required-reason codes and none declared tracking or collected data. The source scan covers non-core pods only.

**App-owned code.** The first run found file timestamp access without a bundled manifest in the clip module. [WitlandsClip.podspec](../modules/witlands-clip/ios/WitlandsClip.podspec) now includes [the module declaration](../modules/witlands-clip/ios/PrivacyInfo.xcprivacy) in a dedicated `WitlandsClip_privacy` bundle. Its sole reason is [C617.1, metadata inside the app container](https://developer.apple.com/documentation/bundleresources/app-privacy-configuration/nsprivacyaccessedapitypes/nsprivacyaccessedapitypereasons). The writer creates its own UUID-named files under the app’s cache. Sharing validates ownership and rejects symlinks and paths outside that directory.

- `ClipFiles.swift` `pruneClips` reads `contentModificationDateKey` to expire this module's own clip files after a day.
- `WitlandsClipModule.swift` `share` sets `.modificationDate` on the clip before handing it to the share sheet.

**Projected app manifest.** The generated project has aggregation enabled and no app manifest before the Pods installation. The local React Native script combines the required-reason entries from resource bundles with its own list. This gives the following projection.

| Category | Reasons |
|---|---|
| FileTimestamp | 0A2A.1, 3B52.1, C617.1 |
| SystemBootTime | 35F9.1 |
| UserDefaults | CA92.1 |
| DiskSpace | 85F4.1, E174.1 |

The hook copies only `NSPrivacyAccessedAPITypes`. A new app manifest starts with `NSPrivacyTracking` false and an empty `NSPrivacyCollectedDataTypes` list. Another module already declares C617.1, so the projected union of reasons did not change. The local bundle makes the clip module’s purpose independently verifiable.

**Not observed.** `PurchasesHybridCommon` and the RevenueCat SDK behind it come from CocoaPods and are not local. There are no Pods, no `Podfile.lock` and no built app, so the final bundle contents are not established.

## Follow-ups by priority

1. **Clip cache.** Rerun the declaration tests on a change to the export path or cleanup policy. The mobile source kit now requires the module manifest.
2. **App data and tracking keys.** Aggregation never fills collected data types. Review what the app and its SDKs collect (purchases, notifications, analytics) against Apple's data-use page, and write those entries deliberately.
3. **After `pod install` on a Mac.** Inspect the generated `PrivacyInfo.xcprivacy`, the RevenueCat pods' own manifests, and each `*_privacy.bundle` in the built `.app`. Then compare them with this projection.

## Reproduce

```sh
python3 -B tools/ios-privacy.py --docs "$IOS_PRIVACY_DOCS" --ios "$IOS_PROJECT" --json .cache/ios-privacy-report.json
python3 -B tests/ios-privacy.py      # IOS_PRIVACY_DOCS points at the saved pages
```

Save the [API type JSON](https://developer.apple.com/tutorials/data/documentation/bundleresources/app-privacy-configuration/nsprivacyaccessedapitypes/nsprivacyaccessedapitype.json) under `IOS_PRIVACY_DOCS` as `nsprivacyaccessedapitype.json`. Set `IOS_PROJECT` to the generated `ios` directory. The installed Expo CLI supplies the linked pod list. Use `--save-pods` and `--pods` for explicit snapshots. Exit 1 covers invalid declarations, missing or changed clip reasons and detected API reference mismatches. The report uses project-relative paths.

Eight tests passed locally with the cached reference. Two require that page and otherwise skip.

- A reference fixture and a removed API.
- Valid plists and nine mutations covering codes, categories, tracking, unexpected keys, empty and malformed arrays, and broken XML.
- Resource bundle detection and remote dependencies.
- A fixture project with a missing declaration, invalid code and aggregation disabled.
- Actual autolinked inputs and the clip cache, including missing, unlinked and changed declarations.

## Limits

- Source matching uses the API names on Apple's page as whole words. It is a review prompt. It can miss indirect uses or prebuilt binaries such as Skia's, and can flag declared or harmless mentions.
- Only C-level names Apple lists are checked. The bare name `stat` is left out.
- The projection reproduces the local aggregation script, not CocoaPods itself. The final bundle needs an iOS build.
