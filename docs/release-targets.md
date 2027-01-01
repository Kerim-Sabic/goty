# Mobile release checks · 1 January 2027

The private candidate [7a88a84](https://github.com/Kerim-Sabic/goty/commit/7a88a84b08121cf692f4a3e848a326d689093d22) retains provisional identifier `game.witlands.app`, version 0.1.0 and build number 1. Confirm identifier ownership and store version history before signing.

| Check | Current evidence | What remains |
|---|---|---|
| Apple SDK | [Apple’s submission requirements](https://developer.apple.com/news/upcoming-requirements/) call for Xcode 26 or newer with the iOS 26 SDK or later for iOS uploads. The combined and iOS-only source ZIPs both generated [projects](ios-project.md) through Linux prebuild. Both passed inspection and rejected 14 intentionally broken variants apiece. | Install pods and archive with a suitable Mac toolchain. Inspect the archive’s SDK, entitlements, aggregated [privacy manifests](ios-privacy.md), signing and device behavior. |
| Android phone target | Google’s [target API policy](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en) specifies API 36 or higher for new phone apps and updates. The generated project uses target 36, compile 37 and minimum 24. | Inspect the merged manifest and installed release APKs. Verify links, components, permissions, signing, version codes and device compatibility. |
| Android native libraries | The [16 KB page size guidance](https://developer.android.com/guide/practices/page-sizes) applies to the 64-bit native dependencies. [Local input checks](android-inputs.md) are available. | Validate ELF alignment and packaged offsets in the actual release APKs, then install and exercise them on a 16 KB system. |
| Commerce | Local SQL parity and simulated histories passed. [Store coverage](store-coverage.md) tests include older passes hidden behind a single shared entitlement. | A sanitized entitlement export and real platform sandbox purchase, renewal, refund, restore and account switching are outstanding. Keep purchases inactive. |

Two independent builds matched all files in each unsigned Hermes package. These ZIP files contain JavaScript bytecode, metadata and artwork. They cannot be installed as an IPA or APK. The [external checklist](../NEEDED.md) also covers hosted services, legal review, support and account deletion. No store submission, production database migration or paid operation was performed in this check.
