# Release checklist

The private playtest runs locally without credentials. The following checks still need access or a decision before release.

## Private release review

- Rehearse a Lasso update between issue and replay with real installed versions. Keep the legacy group bank, ordering, validator and scoring fixed. Check pending receipts on a player account after reconnecting.
- Confirm signed app screen contents, trademarks, artwork, audio rights and product availability before using [the private campaign](docs/campaign-evidence.md). Check the smallest title, confirmation controls, scores, captions and sound in the intended ad placement. Run any playable network checks only in an authorized sandbox.
- The 56-question comparison includes two inactive editorial packets. It still needs estimates, language review, layout checks and its own immutable edition. Do not replace an existing calendar.

## Event progress and content

- Check pool choices and board coordinates after scrolling on physical phones. Check rewind and cancellation with touch exploration enabled.
- The [weekly extension](docs/event-cycle.md) adds local stamps. It cannot issue paid rights or settle shared results. Existing event ids and thresholds identify stored goal progress. Version any change to an existing goal before deployment.
- Run `node tools/content-runway.mjs --fresh` to review shortages and the end of the opt-in Almanac window. More independent families, four-language review and a verified future edition are needed. No active date was scheduled.

## Phones and builds

See the [January platform comparison](docs/release-targets.md) for official links, the generated target levels and the outstanding installed-build checks.

- Confirm the temporary application ID `game.witlands.app` and provide the Expo project and signing access for iOS and Android. Use the [CocoaPods kit](docs/ios-kit.md) for iOS and the standard kit for Android. Confirm Podfile.lock, native notices and privacy resources. Inspect the merged Android launch mode and invitation filters. See the [build guide](docs/environment.md). Store submission is a separate action.
- On a physical mid-range Android and an iPhone, check first launch, repeated rounds, keyboard clearance, safe areas, VoiceOver and TalkBack, haptics, silent mode, interruptions and reconnect. Record hardware, OS, frame times, memory and audio latency. Include slow networks, backgrounding and updated installs.
- Exercise the compiled native clip module, OS share sheet, cancellation, PNG fallback and local notifications. Recheck store screenshots on those devices.
- Test Lockpick with alternating thumbs and overlapping key presses on both phones. On Android verify one action per key with a second finger held down. Check the smallest supported width in each script, including the 29 × 44 keys on a 320-wide screen. Recheck web landscape with the keyboard open.

## Services

- Connect an isolated Supabase development project. Test OTP delivery, changing accounts, explicit backup and restore, deletion, private Realtime, role isolation, room expiry, conflicting captures and retry after lost responses. Check cloud imports, latency and load, especially ten-player Siege. Decide retention and schedule cleanup.
- Validate a sanitized current and historical entitlement export with [store coverage](docs/store-coverage.md). Check each dated pass and both Plus periods in each app, including Android base-plan identifiers, older pass recovery and overlapping refunds. Apply and verify the [wardrobe migration](supabase/migrations/20270101130000_wardrobe_coverage.sql) in staging before rollout.
- Keep [the Daily edition](docs/daily-revision.md) disabled until the supported clients, source and language reviews, preflight and server have been verified together. Never edit a day already in play. Keep the separate six-question study outside the shipped pool.
- Configure a RevenueCat sandbox, store products and testers. Verify displayed prices, product classes and periods, cancellation, interruption, expiry, grace period, refunds, account switching, restore after reinstall, duplicate webhook delivery and entitlement removal. Confirm season access duration and restore terms before offering the pass. Keep incomplete product previews disabled.
- Test the four celestial heroes, Sun and Moon capitals, First Flight, Dominion, both Plus periods and one exact dated season SKU. Check permanent inventory, retroactive tier unlocks, archived rewards and refunds. A generic season receipt gives no premium tiers. The [checkout fixture](docs/checkout-safety.md) covers selected failures with simulated purchases.
- Keep Deluxe, Crew Festival, Comet Trail, Your Monument, Hilltop Keep, Sky Ranger and the Festival outfits off sale. Verify premium identity across screens and devices before release.
- Confirm public challenge and deletion URLs, privacy contact, support URL and privacy disclosures. Review handling of answer reports, room data, logs and the intended age audience before inviting external players.

## Content and commercial use

- Use the [current calendar review](docs/calendar-review.md) to separate native language checks from design and data decisions. Review spelling, wording, curated answer boundaries, repeat cadence, estimate labels and readership freshness.
- Verify the commercial rights for the signed-in ElevenLabs account on 31 December 2026 and reconcile [the in-game notices](docs/native-notice-review.md) with final Gradle and CocoaPods outputs and signed binaries. The web playtest includes its [package notices](licenses/web-dependencies.txt). The 184 existing sound takes used 16,020 of 100,000 authorized credits. The [January production pass](docs/audio-production.md) has a new shared ceiling of 1,000,000, subject to the available balance. New music studies stay outside the candidate while commercial use is checked.
- Keep automation separate from engagement evidence. Measure voluntary second rounds, invite completion, later returns and net receipts with consent before projecting revenue.
