# Witlands store submission kit · DRAFT · checked 31 December 2026

Nothing here was submitted, published or signed. Copy lives in [copy.json](copy.json), reviewer text in [review-notes.txt](review-notes.txt). Run `node --test tests/store-listing.test.mjs` to check every limit. Supersedes the older [store/listing.md](../listing.md) for store fields (that file stays as the earlier marketing draft. This kit holds back claims about friends and purchases).

## Languages supported by each store

| Language | App Store Connect | Google Play Console | Fallback |
| --- | --- | --- | --- |
| English | English (U.S.) primary | English default | – |
| Croatian | **Yes** (hr). Apple lists it as an additional language for Croatia, Bosnia and Herzegovina, Serbia and others | **Yes** (hr) | – |
| Serbian (Cyrillic) | **No** listing locale | **Yes**, one code "Serbian – sr". Script handling unconfirmed | Apple: show Croatian/English. Keep Cyrillic for web and in-app |
| Bosnian | **No** listing locale | **No** (not in the current list) | Use hr on both stores, Latin bs copy for web and in-app |

The app itself ships en, bs, hr and sr (`src/Arcade.tsx`), independent of store listing languages.
Game names (To Scale, Lockpick…) are kept in English in bs/hr/sr copy, confirm they are the names the app shows in each language.

## Field checklist

| Field | Limit | Source | Draft |
| --- | --- | --- | --- |
| Apple name | 2–30 chars | [App information](https://developer.apple.com/help/app-store-connect/reference/app-information/) | Witlands (provisional) |
| Apple subtitle | 30 chars | same | copy.json |
| Apple promotional text | 170 chars | [Platform version info](https://developer.apple.com/help/app-store-connect/reference/platform-version-information/) | copy.json |
| Apple description | 4000 chars, plain text | same | copy.json `long` |
| Apple keywords | 100 bytes, comma separated, each over two chars, no app/company names, no name duplicates | same | en, hr (UTF-8 bytes counted) |
| Apple review notes | 4000 bytes | same | review-notes.txt |
| Apple support URL | real contact info | same | **BLOCKER: no URL yet** |
| Apple privacy policy URL | required | same | **BLOCKER** |
| Google title | 30 chars | [Play Console help](https://support.google.com/googleplay/android-developer/answer/9859152) | Witlands |
| Google short description | 80 chars | same | copy.json `short` |
| Google full description | 4000 chars | same | copy.json `long` |
| Google privacy policy | required, in listing and app | [Data safety](https://support.google.com/googleplay/android-developer/answer/10787469) | **BLOCKER** |
| Both stores · screenshots, icon, category, age rating, contact, copyright | per console | – | Release team (native captures and signing) |

Google warns that repeated or irrelevant keywords in the name or descriptions can lead to suspension. The copy does not repeat terms for ranking.

## Account deletion (required because the app can create an account)

- Apple 5.1.1(v): apps that support account creation must let people initiate deletion in the app, easy to find. [Guideline](https://developer.apple.com/support/offering-account-deletion-in-your-app/).
- Google: in-app path **and** a web link to request deletion, entered in the Data safety form. [Policy help](https://support.google.com/googleplay/android-developer/answer/13327111).
- Build today: `src/Account.tsx` offers "Permanently delete cloud account" (calls the `account-delete` edge function). Test status: NEEDED.md lists deletion as untested against a real project.
- **Open:** public HTTPS deletion web page, exact in-app menu path in a release build, retention statement.

## Provisional privacy and data flow (from code and config on this date)

| Flow | What | Where | Notes |
| --- | --- | --- | --- |
| Play progress, wardrobe, history | game state | device only (localStorage / SQLite) | default, no sign-in |
| Optional cloud save | email, save journey, revision | Supabase (`personal_saves`) | email one-time code, Android backup is disabled |
| Rooms and challenge links | session cookie, room state, seat | game host / Supabase | local in-memory host only today |
| Purchases | app user id = account id, entitlements | RevenueCat + store | needs account, held back from copy |
| Insights | opt-in, 500 events max | device only, no network | docs/analytics.md |
| Notifications | daily-puzzle reminder | local schedule on device | no push token use found |

Apple "Collect" means leaving the device for longer than needed to serve the request, so the cloud save, purchases and rooms likely need disclosure (email address, user ID, purchases, gameplay content). Google Data safety needs the same inventory plus SDK data. **Finish only after a real network capture on a release build.** Apple: [App privacy details](https://developer.apple.com/app-store/app-privacy-details/).

## Third-party SDKs (direct dependencies in package.json)

Supabase JS (accounts, saves, rooms), RevenueCat `react-native-purchases` (purchases), Expo modules (notifications, audio, haptics, localization, SQLite), Skia, Reanimated. No advertising, attribution or analytics SDK. Transitive SDK data collection and Apple privacy manifests must be taken from the built archive, not from this list. Expo guidance: [Apple privacy](https://docs.expo.dev/guides/apple-privacy/).

## Age and audience (proposal only)

Content is puzzle and arcade play with no user-generated text chat found. Siege is a castle-defence game, check violence wording in the questionnaire. Optional purchases and online rooms must be answered as they behave in the release build. Do not target children under 13 unless the Families/Designed-for-Families rules are deliberately taken on, answer the Google target-audience form accordingly. Apple's loot-box rule (3.1.1) applies if random items are sold, the chest is earned, not purchased, per current docs, to be confirmed. [Guidelines](https://developer.apple.com/app-store/review/guidelines/).

## Blockers (all need owner or credentials, none can be solved in the repo)

1. Apple Developer and Play Console accounts, agreements, final bundle id (`game.witlands.app` is provisional).
2. Public HTTPS privacy policy, support and account-deletion URLs on a real domain.
3. Release backend (Supabase, RevenueCat sandbox) to test deletion, restore and reviewer access.
4. Network capture of the signed release build to finalise privacy labels and Data safety.
5. Native-speaker review of bs, hr, sr copy and confirmation of in-app game names.
6. Confirmation that Play Console accepts Cyrillic under Serbian (sr).
7. Re-check limits and upload requirements at submission, consoles change. Google target-API and Apple Xcode rules are in RELEASE_READINESS.md.

## Claims register

| Claim in copy | Evidence |
| --- | --- |
| eight games, named | README.md "Play opens eight games" |
| six realms, Siege | README.md |
| chest after three rounds, outfit previewed | PLAY.md, existing listing, to re-verify on device |
| Calm mode, larger text, four languages | PLAY.md, src/Arcade.tsx |
| daily fresh puzzles | src/reminder.ts notification text, confirm cadence on device |
| Held back: friends, purchases | cloud and sandbox not yet connected |
