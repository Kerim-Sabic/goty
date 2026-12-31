# Release checklist

The private playtest runs locally without credentials. The following checks still need access or a decision before release.

## Phones and builds

- Confirm the temporary application ID `game.witlands.app` and provide the Expo project and signing access for iOS and Android. The internal EAS profile and [build guide](docs/environment.md) are ready. Store submission is a separate action.
- On a physical mid-range Android and an iPhone, check first launch, repeated rounds, keyboard clearance, safe areas, VoiceOver and TalkBack, haptics, silent mode, interruptions and reconnect. Record hardware, OS, frame times, memory and audio latency. Include slow networks, backgrounding and updated installs.
- Exercise the compiled native clip module, OS share sheet, cancellation, PNG fallback and local notifications. Recheck store screenshots on those devices.
- Test Lockpick with alternating thumbs and overlapping key presses on both phones. On Android verify one action per key with a second finger held down. Check the smallest supported width in each script, including the 27 × 44 keys on a 320-wide screen. Recheck web landscape with the keyboard open.

## Services

- Connect an isolated Supabase development project. Test OTP delivery, changing accounts, explicit backup and restore, deletion, private Realtime, role isolation, room expiry, conflicting captures and retry after lost responses. Check cloud imports, latency and load, especially ten-player Siege. Decide retention and schedule cleanup.
- Configure a RevenueCat sandbox, store products and testers. Verify displayed prices, product classes and periods, cancellation, interruption, expiry, grace period, refunds, account switching, restore after reinstall, duplicate webhook delivery and entitlement removal. Confirm season access duration and restore terms before offering the pass. Keep incomplete product previews disabled.
- The app recognizes nine entitlements. Eight can go on sale once configured and verified, covering four celestial heroes, Sun and Moon capitals and two Plus terms. The ninth, Season Pass, is restore-only. A valid price cannot enable new pass sales. Confirm season duration, renewal and restore terms before changing this hold.
- First Flight, Deluxe, Crew Festival, Comet Trail, Your Monument, Hilltop Keep and Sky Ranger still need complete reward delivery and verification. Test capital visibility across players. Recheck a successful purchase followed by a delayed empty server reply, switching Plus terms, loss of local storage and a cold restart.
- Confirm public challenge and deletion URLs, privacy contact, support URL and privacy disclosures. Review handling of answer reports, room data, logs and the intended age audience before inviting external players.

## Content and commercial use

- Check the 52 editorial review items from the 90-day calendar with native speakers. Review the boundaries of curated answers. Label readership-based popularity estimates wherever results appear.
- Verify the commercial rights for the signed-in ElevenLabs account on 31 December 2026 and complete the native dependency notices. The web playtest includes its [package notices](licenses/web-dependencies.txt). The 184 existing sound takes used 16,020 of 100,000 authorized credits. No additional generation is needed.
- Test the first round with five new players and record voluntary second rounds, confusion and invite completion. Measure later returns and net receipts in opt-in cohorts before projecting revenue.
