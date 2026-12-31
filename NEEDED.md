# External verification

Missing services must remain explicitly local in play tests. Never put secret keys in the application bundle.

- A physical mid-range Android test phone with debugging authorized, and an iPhone for touch, audio, haptics, safe areas and accessibility. Record model and measured frame times.
- App identifiers and access to an Expo EAS project, Apple Developer / App Store Connect and Google Play Console for signed internal builds. Publishing requires separate authorization.
- A Supabase development project, public client URL and publishable key. Service credentials belong only on the server.
- ElevenLabs sound-effects generation via the signed-in site was authorized up to 100,000 credits. Verify commercial licence coverage for release. No voices.
- RevenueCat project, matching store products, server credentials and sandbox testers for purchase, refund and restore.
- Confirm the public challenge host, privacy contact and support URL before any distribution.
