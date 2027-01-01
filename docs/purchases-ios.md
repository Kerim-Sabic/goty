# iOS purchases privacy files

`tools/purchases-ios.py` traces the pinned iOS purchases chain to the privacy manifests its upstream sources publish. It follows on from [the iOS privacy check](ios-privacy.md), which could not observe these two pods locally. [The lock](../tools/purchases-ios.json) pins each file by commit and SHA-256. The files are cached outside the repository and none are vendored.

## Chain, retrieved 1 January 2027 (UTC)

| Step | Evidence |
|---|---|
| react-native-purchases 12.5.2 | Installed. `RNPurchases.podspec` pins `PurchasesHybridCommon` 22.4.0, and `Package.swift` pins `purchases-hybrid-common` exact 22.4.0. |
| PurchasesHybridCommon 22.4.0 | Tag resolves to `769a3542…`. The podspec requires `RevenueCat` 5.115.1. Its `Package.swift` requires `purchases-ios-spm` exact 5.115.1. |
| RevenueCat 5.115.1 | `purchases-ios` tag resolves to `69e37f38…`. The `purchases-ios-spm` tag resolves to the same commit. |

### Published manifests
- **PurchasesHybridCommon** uses UserDefaults CA92.1 in `ios/PurchasesHybridCommon/PurchasesHybridCommon/PrivacyInfo.xcprivacy`. It declares no tracking or collected data.
- **RevenueCat** uses UserDefaults CA92.1 in `Sources/PrivacyInfo.xcprivacy`. It declares PurchaseHistory for AppFunctionality with tracking and linking both false.

Each repository's `LICENSE` is pinned as well. The two files differ and are not copied here.

## Shipping paths as published

| Integration | PurchasesHybridCommon | RevenueCat |
|---|---|---|
| CocoaPods | `resource_bundles = {'PurchasesHybridCommon' => [manifest]}` | `resource_bundles = {'RevenueCat' => ['Sources/PrivacyInfo.xcprivacy', …]}` |
| SwiftPM | The target declares no `resources` | The `RevenueCat` target copies `../Sources/PrivacyInfo.xcprivacy` |

Under CocoaPods, React Native's aggregation reads both bundled manifests. It would add only UserDefaults CA92.1, which the [projection](ios-privacy.md) already contains. The collected-data entry stays in RevenueCat's own bundle and does not reach the app manifest. It is not established whether SwiftPM packages the PurchasesHybridCommon manifest without a `resources` entry. A build would show it.

## Issues to review

1. **Version 12 requires Swift Package Manager.** [RevenueCat's migration guide](https://www.revenuecat.com/docs/sdk-guides/react-native-cocoapods-to-spm-migration) and the installed 12.5.2 README explicitly require it on iOS. The generated Expo project uses CocoaPods. The published CocoaPods indexes (`all_pods_versions_9_a_d.txt` and `all_pods_versions_e_9_b.txt`, last modified 31 December 2026 23:57 GMT) lacked both pins. On 1 January 2027 Expo's own iOS React Native autolinking command found seven libraries. React Native 0.88.2's SwiftPM generator refused the graph because the installed Gesture Handler 3.3.0 lacks a Package.swift. See the separate [CocoaPods option](purchases-pods-option.md). A successful upstream metadata check establishes neither resolution nor a working binary.
2. **Account-linked configuration.** `src/checkout.ts` configures RevenueCat with `appUserID: owner` and calls `logIn(owner)`. RevenueCat's manifest declares purchase history as not linked. Whether that SDK default matches this configuration is for the app's own data declarations. This check does not decide it.
3. **StoreKit mode.** The app sets no StoreKit version option, so the SDK default applies. The check did not verify which mode that is or whether any legacy product setup depends on it.
4. **Apple's list.** Apple's [commonly used third-party SDKs](https://developer.apple.com/support/third-party-SDK-requirements/) page names neither RevenueCat nor PurchasesHybridCommon.

To verify what ships, inspect the built app for the two privacy bundles and read Xcode’s privacy report.

## Reproduce

```sh
python3 -B tools/purchases-ios.py --fetch --cache .cache/purchases-ios      # read-only HTTPS: 8 files, 3 tags, 3 observations
python3 -B tools/purchases-ios.py --cache .cache/purchases-ios --json report.json
PURCHASES_IOS_CACHE=.cache/purchases-ios python3 -B tests/purchases-ios.py
```

Fetching accepts HTTPS from GitHub, the CocoaPods CDN and developer.apple.com only, and text files up to 4 MB. It runs no downloaded code.

- The offline run fails on local pin drift, a changed or missing cached file, a CocoaPods/SwiftPM mismatch in the RevenueCat version, a changed manifest, or a changed shipping path.
- With `--fetch`, it also fails on a moved tag, and it reports changed trunk or Apple-list observations.

The 8 tests run offline in about 1 s. They cover:

- a flipped `Linked` value;
- a RevenueCat version bump;
- a PurchasesHybridCommon target that gains resources;
- a missing license file;
- local pins changed in a fixture project;
- a missing package.

## Limits

- No CocoaPods, SwiftPM resolution, build or device inspection.
- Observations come from index files and a web page on the retrieval date.
- No legal or policy judgment, and no declarations written.
