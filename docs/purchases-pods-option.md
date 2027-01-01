# CocoaPods option for purchases

The installed `react-native-purchases` 12.5.2 supports iOS only through Swift Package Manager. Its README says Expo apps that still build with CocoaPods should use version 11. RevenueCat's [CocoaPods to SPM migration guide](https://www.revenuecat.com/docs/sdk-guides/react-native-cocoapods-to-spm-migration) (read 1 January 2027) says the same. This note checks the exact 11.x option. No dependency was changed. The [trunk gap for the current pin](purchases-ios.md) is covered separately.

## Candidate SDK 11.1.1

All sources below were read on 1 January 2027 (UTC).

| Item | Evidence |
|---|---|
| npm | [11.1.1](https://registry.npmjs.org/react-native-purchases/11.1.1) is the newest of eight 11.x releases, published 30 November 2026 under dist-tag `hotfix`, after 12.0.0 on 27 November. Integrity `sha512-+FS5azrk…bbefFQ==`. Peer `react-native >= 0.80.0`. It depends on `@revenuecat/purchases-js-hybrid-mappings` and `purchases-typescript-internal` 20.16.0. |
| Source | Git tag `11.1.1` resolves to commit `b7ee7032…`. |
| iOS pod | `RNPurchases.podspec` at the tag targets iOS 13.0 and depends on `PurchasesHybridCommon` 20.16.0. |
| CocoaPods trunk | [PurchasesHybridCommon 20.16.0](https://cdn.cocoapods.org/Specs/9/a/d/PurchasesHybridCommon/20.16.0/PurchasesHybridCommon.podspec.json) is published on cdn.cocoapods.org (spec SHA-256 `7743509e…`). It targets iOS 13.0 and requires `RevenueCat` 5.105.0. [That spec](https://cdn.cocoapods.org/Specs/e/9/b/RevenueCat/5.105.0/RevenueCat.podspec.json) is also published (SHA-256 `c15e247a…`): iOS 13.0, Swift 5.8. |
| Privacy | Both specs bundle `PrivacyInfo.xcprivacy`. The manifests at tags 20.16.0 and 5.105.0 are byte-identical to the 22.4.0 and 5.115.1 manifests in [purchases-ios](purchases-ios.md), so the declarations do not change. |
| Android | The [hybrid library](https://repo.maven.apache.org/maven2/com/revenuecat/purchases/purchases-hybrid-common/20.16.0/purchases-hybrid-common-20.16.0.pom) leads to [purchases 11.4.3](https://repo.maven.apache.org/maven2/com/revenuecat/purchases/purchases/11.4.3/purchases-11.4.3.pom) and Play Billing **9.1.0**. Both POMs matched Maven Central's published SHA-1. Google's [deprecation table](https://developer.android.com/google/play/billing/deprecation-faq) gives Billing 9 a new-app deadline of 31 August 2028. |

## App usage

- `src/checkout.ts` calls `configure` (with `appUserID`), `isConfigured`, `getAppUserID`, `logIn`, `logOut`, `getOfferings`, `getCustomerInfo`, `purchasePackage` and `restorePurchases`. All nine exist in 11.1.1's `src/purchases.ts`.
- Interruption handling uses error codes 1 (cancelled), 2 (store problem), 6 (already purchased) and 20 (payment pending). They have the same values in 20.16.0's `generated/error-codes.ts`.
- No type or build check ran against 11.1.1.

## Obstacles

1. **Android pins change.** `tools/android-inputs.json` pins hybrid 22.4.0, purchases 11.11.1 and Billing 9.2.1. `licenses/in-app/billing.json` is generated from `billing-9.2.1`. Moving to 11.1.1 would move Android to Billing 9.1.0 unless Android is handled separately. Those pins and notices would need regenerating.
2. **No build evidence with RN 0.88 or Expo SDK 58.** 11.1.1 states only `react-native >= 0.80`. The generated Podfile uses prebuilt React Native core (`RCT_USE_PREBUILT_RNCORE`). Whether the 11.1.1 pod compiles against it is untested.
3. **Older SDK line.** 11.x receives only hotfix releases, and the newest is 11.1.1. Upstream fixes after RevenueCat 5.105.0 and purchases 11.4.3 would be missing.
4. **Lock and code comment.** `package-lock.json` and the `RevenueCat 12.5.2` comment in `src/checkout.ts` would change with any switch. That is an integration decision.

## Limits

- Evidence comes from published metadata and source files only.
- No install, resolve, build or device run.
- No third-party code was downloaded or executed.
