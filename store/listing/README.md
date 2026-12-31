# Witlands store submission kit · DRAFT · checked 31 December 2026

Nothing here was submitted, published or signed. Copy lives in [copy.json](copy.json), reviewer text in [review-notes.txt](review-notes.txt), and the proposed store answers with their code evidence in [declarations.json](declarations.json). Run `node --test tests/store-listing.test.mjs` to check every limit, every feature claim and the privacy inventory against the working tree. Supersedes the older [store/listing.md](../listing.md) for store fields (that file stays as the earlier marketing draft. This kit holds back claims about friends and purchases).

## Languages supported by each store

| Language | App Store Connect | Google Play Console | Fallback |
| --- | --- | --- | --- |
| English | English (U.S.) primary. Add English (U.K.) with the same text | English default | – |
| Croatian | **Yes** (hr). Apple lists English (U.K.) and Croatian for the Croatia, Bosnia and Herzegovina, Montenegro and Serbia storefronts | **Yes** (hr) | – |
| Serbian (Cyrillic) | **No** listing locale | **Yes**, one code "Serbian – sr". Script handling unconfirmed | Apple shows Croatian or English. Keep Cyrillic for the website |
| Bosnian | **No** listing locale | **No** (not in the current list) | Use hr on both stores. Keep the Latin bs copy for the website |

Sources: [App Store localizations](https://developer.apple.com/help/app-store-connect/reference/app-store-localizations/), [Translate and localize your app](https://support.google.com/googleplay/android-developer/answer/3125566). Apple adds that the language a customer sees also depends on device settings and on the primary language set in App Store Connect.

The app itself ships en, bs, hr and sr (`src/Arcade.tsx`), independent of store listing languages. The bs, hr and sr copy uses the game names and setting labels the app shows in that language (`packages/game-core/words.ts`). The test fails if the two drift apart.

## Field checklist

| Field | Limit | Source | Draft |
| --- | --- | --- | --- |
| Apple name | 2–30 chars | [App information](https://developer.apple.com/help/app-store-connect/reference/app-information/) | Witlands (provisional) |
| Apple subtitle | 30 chars | same | copy.json |
| Apple promotional text | 170 chars | [Platform version info](https://developer.apple.com/help/app-store-connect/reference/platform-version-information/) | copy.json |
| Apple description | 4000 chars, plain text | same | copy.json `long` |
| Apple keywords | 100 bytes, comma separated, each over two chars, no app or company names, no name duplicates | same | en, hr (UTF-8 bytes counted) |
| Apple review notes | 4000 bytes | same | review-notes.txt |
| Apple support URL | must lead to real contact information | same | **BLOCKER: no URL yet** |
| Apple privacy policy URL | required for all apps, and linked inside the app | [App privacy](https://developer.apple.com/help/app-store-connect/reference/app-information/app-privacy), guideline 5.1.1(i) | **BLOCKER** |
| Apple content rights, licence agreement, export compliance | per console | [App information](https://developer.apple.com/help/app-store-connect/reference/app-information/), [export compliance](https://developer.apple.com/help/app-store-connect/manage-app-information/overview-of-export-compliance/) | proposal in declarations.json |
| Google title | 30 chars | [Create and set up your app](https://support.google.com/googleplay/android-developer/answer/9859152) | Witlands |
| Google short description | 80 chars | same | copy.json `short` |
| Google full description | 4000 chars | same | copy.json `long` |
| Google privacy policy | required on the listing and inside the app. Public page, no PDF, no login or regional block | [Prepare your app for review](https://support.google.com/googleplay/android-developer/answer/9859455) | **BLOCKER** |
| Google ads declaration, app access, content rating, target audience, data safety | required forms | same | proposal in declarations.json |
| Both stores · screenshots, icon, category, age rating, contact, copyright | per console | – | Release team (native captures and signing) |

### Metadata rules the copy follows

- Apple [guideline 2.3](https://developer.apple.com/app-store/review/guidelines/): no prices or other app names (2.3.7), no "For Kids" wording (2.3.8), no other platforms (2.3.10). Featured paid items must be labelled as paid (2.3.2), which is why purchases stay out of the copy for now.
- Google [Metadata policy](https://support.google.com/googleplay/android-developer/answer/9898842): no emoji or all-caps title, no ranking, price or promotion claims, no testimonials, no keyword lists, a short description of what the app does.
- Google [Payments policy](https://support.google.com/googleplay/android-developer/answer/9858738): a listing that mentions paid features must say clearly that payment is required.

## Store declarations with a deadline or a public effect

- **Google closed test.** A personal Play Console account created after 13 November 2023 must run a closed test with at least 12 testers opted in for 14 days in a row before it can apply for production access. [Testing requirements](https://support.google.com/googleplay/android-developer/answer/14151465).
- **Google trader status.** Every developer account must declare trader or non-trader status. New accounts declare at creation, existing accounts by 1 February 2027. A trader links terms of service for each app. A personal account that is a trader has its phone number and address shown publicly from 1 March 2027. [Trader status declaration](https://support.google.com/googleplay/android-developer/answer/17594752).
- **Apple trader status.** Required to distribute in the EU, which includes Croatia. A trader's address or P.O. box, phone number and email are shown on the product page. Selling in-app purchases is one of the factors Apple lists for being a trader. [DSA trader requirements](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements/).
- **Subscriptions.** Witlands Plus is sold per month and per year. Google requires the price, billing period and renewal terms to be shown without extra steps. Apple guideline 3.1.2(c) requires a clear description of what the subscriber gets and points to Schedule 2 of the licence agreement, which could not be opened without a developer account. [Google Subscriptions policy](https://support.google.com/googleplay/android-developer/answer/9900533).

## Account deletion (required because the app can create an account)

- Apple 5.1.1(v): apps that support account creation must let people initiate deletion in the app, easy to find. [Guideline](https://developer.apple.com/support/offering-account-deletion-in-your-app/).
- Google: deletion must be available in the app **and** on an external web page, entered in the Data safety form. [User Data policy](https://support.google.com/googleplay/android-developer/answer/10144311), [deletion requirements](https://support.google.com/googleplay/android-developer/answer/13327111).
- In the build, use Settings → Save your land → Delete account → I understand → Permanently delete cloud account (`src/Account.tsx`). The `account-delete` edge function deletes the auth user. Ten of the twelve tables erase by foreign-key cascade, `play_docs` is scrubbed by the `play_user_gone` trigger and `play_snapshots` holds counts only. The test checks this against the migrations.
- A web page exists as a playtest notice: `public/delete-account.html`.
- **Open:** host that page at a public HTTPS address and rewrite its playtest wording. The [RevenueCat customer removal path](../../docs/erasure-gate.md) requires separate server configuration and a verified provider project. The account-only path applies when no billing service is configured. Deletion is untested against a real project (NEEDED.md). A retention statement is missing.

## Provisional privacy and data flow (from code and config on this date)

| Flow | What | Where | Notes |
| --- | --- | --- | --- |
| Play progress, wardrobe, history | game state | device only | default, no sign-in |
| Optional sign-in | email address, account id | Supabase Auth | one-time email code, no password, no third-party login |
| Optional cloud save | progress, wardrobe, settings | Supabase (`personal_saves`) | written when the player backs up. Android backup is disabled |
| Online play | rounds, moves, scores, times, room seats | Supabase (`play_*`, `friend_*`) | needs sign-in. Local in-memory host only today |
| Nobody Said That answers | accepted answer id per prompt, counts per prompt | Supabase (`play_answers`, `play_snapshots`) | counts carry no player id |
| Answer reports | text typed by the player, 64 characters at most | Supabase (`play_reports`) | the privacy page asks players to avoid personal details |
| Purchases | account id as app user id, purchase history, price, currency, storefront country | store, RevenueCat, Supabase (`sale_events`, `store_snapshots`, `monthly_wardrobe`) | needs sign-in. Held back from copy |
| Analytics | opt-in log, 500 events at most | device only, no network | docs/analytics.md |
| Notifications | daily reminder | local schedule on device | no push token is requested |
| Sharing | result card, clip or link | the share target the player picks | player-initiated |

Apple counts data as collected when it leaves the device and is kept longer than the request needs. Google counts any transmission off the device. Proposed answers for both forms are in declarations.json: email address, user id, purchase history, gameplay content and answer reports, all linked to the account and none used for tracking. Coarse or approximate location is undecided because RevenueCat states that IP-derived country may apply. **Finish only after a real network capture on a release build.** Sources: [Apple privacy details](https://developer.apple.com/app-store/app-privacy-details/), [Google Data safety](https://support.google.com/googleplay/android-developer/answer/10787469), RevenueCat for [Apple](https://www.revenuecat.com/docs/platform-resources/apple-platform-resources/apple-app-privacy) and [Google](https://www.revenuecat.com/docs/platform-resources/google-platform-resources/google-plays-data-safety).

The in-app link "Privacy and data" appears only when `EXPO_PUBLIC_WEB_URL` is set to an http(s) address (`src/Shop.tsx`). Both stores require the link inside the app, so a release build without that variable fails the rule. `public/privacy.html` is a playtest notice and needs a release rewrite.

## Third-party SDKs (direct dependencies in package.json)

Two SDKs talk to a network: Supabase JS (accounts, saves, online play, deletion) and RevenueCat `react-native-purchases` (purchases and restores). The rest are Expo modules (local notifications, audio playback, haptics, localization, SQLite), Skia, Reanimated and React. No advertising, attribution, crash or analytics SDK. declarations.json classifies every dependency and the test fails when a new one is added without a classification. Transitive SDK data collection and Apple privacy manifests must be taken from the built archive, not from this list. Expo guidance: [Apple privacy](https://docs.expo.dev/guides/apple-privacy/).

## Age and audience (proposal only)

- Apple rates apps 4+, 9+, 13+, 16+ or 18+ from a questionnaire, and an unrated app cannot be published. [Age rating values](https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions), [how to set it](https://developer.apple.com/help/app-store-connect/manage-app-information/set-an-app-age-rating/). Proposed answers are in declarations.json.
- Google needs the [content rating questionnaire](https://support.google.com/googleplay/android-developer/answer/9859655) and a [target audience](https://support.google.com/googleplay/android-developer/answer/9867159). Any target group that includes children brings the [Families requirements](https://support.google.com/googleplay/android-developer/answer/9893335). Proposal: 13 and over, not Made for Kids on Apple.
- Three answers need a decision. Crew quick chat sends ten fixed phrases and no free text, which may still count as messaging. Duels, Siege and the war map are skill contests without prizes. Heroes carry storybook weapons and Siege is a toy catapult battle.
- No user-generated content ships today. A named statue, a banner name or a custom crew emblem would be user-generated content and would need filtering, reporting, blocking and published contact details first. Apple guideline 1.2, [Google UGC policy](https://support.google.com/googleplay/android-developer/answer/9876937).
- The chest is earned and shows the exact outfit, so Apple's loot-box rule (3.1.1) does not apply as long as no randomized item is sold.
- Purchases need a signed-in account (`src/checkout.ts`). Apple 5.1.1(v) says to let people use the app without a login when it has no significant account-based features. Either allow guest purchases with restore or explain the account link in the review notes.
- Age laws: Apple states that certain regions impose age-based obligations and offers the [Declared Age Range and Significant Change tools](https://developer.apple.com/kids/). Google offers the [Play Age Signals API](https://developer.android.com/google/play/age-signals/overview), still in beta. Trade press on the check date reports the Texas law in force and the Utah and Louisiana laws postponed to 2027. This was not verified in primary sources. Get a legal read before a US release.

## Blockers (all need owner or credentials, none can be solved in the repo)

1. Apple Developer and Play Console accounts, agreements, final bundle id (`game.witlands.app` is provisional). A new personal Play account adds the 14-day closed test.
2. Trader status on both stores, with the public contact details that follow from it.
3. Public HTTPS privacy policy, support, terms of use and account-deletion pages on a real domain, and `EXPO_PUBLIC_WEB_URL` set in release builds.
4. Release backend (Supabase, RevenueCat sandbox) to test deletion, restore and reviewer access. Decide how the RevenueCat customer record is deleted.
5. Network capture of the signed release build to finalise privacy labels and Data safety.
6. Decisions on the age questions above, on guest purchases and on the target audience.
7. Native-speaker review of bs, hr and sr copy.
8. Confirmation that Play Console accepts Cyrillic under Serbian (sr), and that the name Witlands is free on both stores.
9. Re-check limits and upload requirements at submission, consoles change. Google target-API and Apple Xcode rules are in RELEASE_READINESS.md. Apple lists current deadlines under [upcoming requirements](https://developer.apple.com/support/upcoming-requirements/).

## Claims register

Every sentence in the copy maps to a claim in declarations.json, and every claim names the file and the exact text that supports it. The test reads those files, so a product change that breaks a claim fails the test.

| Claim in copy | Evidence |
| --- | --- |
| eight games, named as in the app | README.md, `packages/game-core/words.ts`, `src/Arcade.tsx` |
| floating islands, six realms | README.md |
| play without an account | `public/privacy.html`, re-verify on the connected release build |
| what each game asks you to do | game sources and README.md, listed per game in declarations.json |
| a chest every three rounds, exact outfit shown, twelve earned outfits | `src/Lodge.tsx` |
| fresh puzzles every day | `packages/game-core/common.ts`, reminder text in `packages/game-core/words.ts` |
| Siege as a catapult battle | `src/Siege.tsx`, `packages/game-core/siege.ts` |
| Calm mode, Large text, Reduced motion, four languages | `src/Shop.tsx` |
| Held back: friends, cloud save, purchases | cloud and sandbox not yet connected |

Not verified here: any behaviour on a phone, on a signed build or against live services.
