# iOS build inputs for CocoaPods

Use `Witlands-iOS-source-<revision>.zip` for CocoaPods on iOS. Use the unmodified `Witlands-source-<revision>.zip` for Android. The iOS ZIP changes only the two npm manifests and the in-app notices. Keep the kits separate. Building Android from the iOS kit would use the wrong Billing version and notices.

## Why the inputs differ

On 1 January 2027 the [SDK migration guide](https://www.revenuecat.com/docs/sdk-guides/react-native-cocoapods-to-spm-migration) and the installed version 12.5.2 README specified Swift Package Manager on iOS. Expo 58.1.5 generated a Podfile here. React Native 0.88.2's SwiftPM generator failed on the installed Gesture Handler 3.3.0 because the library had no Package.swift. The [upstream evidence](purchases-ios.md) describes the original dependency chain.

The [published CocoaPods alternative](purchases-pods-option.md) uses React Native Purchases 11.1.1. The [kit lock](../tools/ios-kit.json) changes four npm entries with exact versions and integrity values. It keeps platform-specific code out of the game screens. Both hybrid npm libraries retain their verified licence text. The iOS credits also list PurchasesHybridCommon 20.16.0 and RevenueCat 5.105.0 with links to the pinned revisions. Changing the purchase SDK neither enables sales nor supplies an API key.

## Rebuild

Start with a [verified source kit](mobile-kit.md) and its SHA-256. Use fresh destinations. Python 3.12 and Node 24 were used here.

```sh
python3 -B tools/ios-kit.py --source .cache/source.zip --sha256 "$SOURCE_SHA" --out .cache/apple.zip
KIT_BASE=.cache/source.zip KIT_APPLE=.cache/apple.zip python3 -B tests/ios-kit.py
python3 -B -m zipfile -e .cache/apple.zip .cache/apple
cd .cache/apple
npm ci --offline --ignore-scripts --no-audit --no-fund
npm run check
python3 -B ../../tools/ios-kit.py --inspect .
node tools/mobile-export.mjs --platform ios --out .cache/ios-only --report .cache/ios-only.json
node tools/mobile-export.mjs --platform ios --out .cache/ios-repeat --report .cache/ios-repeat.json --compare .cache/ios-only
```

Offline installation needs the exact packages in npm's local cache. The four reviewed entries came from a separate scratch installation with dependency scripts disabled. The iOS adapter's [published podspec](https://github.com/RevenueCat/react-native-purchases/blob/11.1.1/RNPurchases.podspec) pins the hybrid library. The package manager on a Mac still has to resolve the native pods.

For a separate local digest check, save the published podspecs and privacy manifests as `<name>-<version>.podspec.json` and `<name>-<version>-PrivacyInfo.xcprivacy` in a scratch directory. Use the following sources as read on 1 January 2027.

| Library | Published spec | Privacy file |
| --- | --- | --- |
| PurchasesHybridCommon | [20.16.0](https://cdn.cocoapods.org/Specs/9/a/d/PurchasesHybridCommon/20.16.0/PurchasesHybridCommon.podspec.json) | [f4f28f4](https://github.com/RevenueCat/purchases-hybrid-common/blob/f4f28f44d12e5d7b3d673bf5f2cb8e331323e986/ios/PurchasesHybridCommon/PurchasesHybridCommon/PrivacyInfo.xcprivacy) |
| RevenueCat | [5.105.0](https://cdn.cocoapods.org/Specs/e/9/b/RevenueCat/5.105.0/RevenueCat.podspec.json) | [351a5a8](https://github.com/RevenueCat/purchases-ios/blob/351a5a8d3105398993d33a6e2794392973f63fbd/Sources/PrivacyInfo.xcprivacy) |

Run `python3 -B tools/ios-kit.py --evidence <directory>` at the repository root. The two privacy files matched the hashes of the newer pair. Reconcile linked purchase history with the app's own data disclosures. The SDK declaration alone cannot settle the app-level question.

## Verified with 051dfc4

The Android activity plugin was present in both source kits. Of 1,163 entries, 1,160 stayed identical between the two. The Apple kit installed offline, passed TypeScript and generated a project that passed nine adverse checks. Thirteen of the 34 inspected local inputs supplied privacy bundles. No remote pod was installed.

Two exports matched across 815 files and 69,283,467 bytes. The iOS program used 7,602,888 bytes. The [archive helper](mobile-export.md#reproduce-an-unsigned-zip) verified the ZIP against both export directories.

| ZIP | Bytes | SHA-256 |
| --- | ---: | --- |
| iOS source | 66,481,494 | `0c8540fde50cedca1901bd3df83e5e3caec56fd1d2f4095ed5e4fd63de84eee0` |
| iOS export | 64,310,104 | `f3bcfe7e139154d9258bc6abbb8dc7a43a17c6d3d67817164c9c23c1dab760f2` |

## Verified with be531b0

Run from a [full checkout at d32606a](https://github.com/Kerim-Sabic/goty/tree/d32606a) to reproduce this earlier pair. The test needs that checkout’s package files, verifier and notice sources together. Newer source kits include the Android activity plugin and the current kit verifier checks for that file.

Of 1,161 files, 1,158 matched the standard source ZIP byte for byte. The candidate installed 568 packages offline. TypeScript, the [generated project](ios-project.md) and its nine adverse checks passed. The local [privacy review](ios-privacy.md) observed 13 bundled manifests in 34 local inputs. The two remote pods were checked as published sources only.

Both iOS exports matched across 815 files, 69,278,079 bytes. Their aggregate SHA-256 was `4584d3861f960a7105d426092b9f03558c98fb74df99e278f75763edf0d36109`. The Hermes program was 7,597,500 bytes. All 813 media matched the original package. Every archived entry was read back and verified.

| ZIP | Bytes | SHA-256 |
| --- | ---: | --- |
| iOS source | 66,477,413 | `3e92a9a16e3d331b9bdca8b1a180f4bc6f9b9009109f0658f585541c7289f536` |
| iOS export | 64,307,191 | `dd2de24e1428a56f5c8d4a3cf8ae79c511e8df8357f6ffb9ae88f06da9241f9f` |

No CocoaPods install or signed build was possible here. Check the resolved Podfile.lock, generated notices, privacy bundles, deployment targets, native clip sharing and entitlement configuration on a Mac. Exercise purchases and restore in an authorized sandbox before enabling them. This kit deliberately retains the older SDK line and needs review when the native toolchain changes.
