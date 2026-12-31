# Witlands playtest status

## 31 December 2026 · Petalreach integration

[Execution window and active work](AUTONOMOUS_STATE.md) · GitHub `main` verified at `0eccaa3`. New work stays on `development/petalreach` during integration. [Change history](CHANGELOG.md) · [Open release requirements](NEEDED.md).

Use the [local playtest instructions](README.md#play-on-this-computer), then open [The Broken Bridge](http://127.0.0.1:8150/?expedition=1) or [the unranked survey](http://127.0.0.1:8150/?expedition=survey). A clean launch without a parameter keeps the original opening. The relative-drag study uses `?expedition=relative`.

| Area | State | Evidence and next gate |
| --- | --- | --- |
| First play | Verified in the extracted playtest | [Mobile browser comparison](design-log/first-light/README.md). First lock ready in 5.92 seconds on an emulated 8 Mbps connection at 150 ms. [Interrupted startup](docs/first-play.md) covers scripts, graphics, images and retry. |
| Connected reward recovery | Verified against a local host | [Thirty rounds](docs/earned-connected.md) and [32 request and reply interruptions](docs/eight-finishes.md) across eight games and two browsers. [Rapid actions and expiry](docs/quick-turns.md) checked in the package. Deployment and native suspension remain open. |
| Six collections | Verified in the extracted playtest | [48 looks and companions](design-log/realm-wardrobe/README.md), 24 earnable and 24 preview. [Results and shared identity](design-log/earned-outfits/README.md). |
| Metre Challenge | Optional solo practice | [Play and review](docs/staff-journey.md). Five estimates, 21 specimens. Ranked rules unchanged. |
| Three comparisons, map, material choice | Functionally verified on web | Chromium and WebKit. A miss advances construction. Reload after the first lock keeps one step. Check one-handed use on phones. |
| Canal survey | Browser recovery and visual inspection passed | [Day, night and interrupted downloads](design-log/canal-frame/README.md), [store layout journeys](docs/store-scenes.md). Ten recovered, two safe exits, unchanged controls. |
| Emberfall | Implemented and inspected on web | [Kiln Workshop and Glass Eclipse](design-log/emberfall/README.md). Twelve completed rounds unlock four looks. [160 equipment transitions](docs/ember-journey.md). |
| Meridian | Implemented and inspected on web | [Sky Station and Clockwork Concert](design-log/meridian/README.md). Four earned looks and four previews. [128 swaps in ten profiles](docs/meridian-journey.md). Guest identity stays private. |
| To Scale loading | Automated verification passed | [Twenty image checks](docs/scale-loading.md), including withheld and failed asset requests, plus [two isolated hosts](docs/scale-wire-play.md). Ranked changes are disabled by default. |
| Cloudbreak | Visually inspected and verified on web | [Ridge Post and Stratosphere](design-log/cloudbreak/README.md), [96 poses](design-log/cloudbreak/cheers.png) and [ten journeys](docs/cloud-journey.md). Four distinct games unlock Ridge Post. Preview, backup and restore checks passed. Private art only. |
| Canal Keepers | Functionally verified on web | Both [expedition routes](docs/petal-identity.md) give a choice of four earned outfits. Four festival looks remain private previews. The public player format still carries only role and skin. |
| Survey | Functionally verified on web | Replays use a new span and rail. Private invites and rematches passed in two browsers. Transport is confined to a loopback host with in-memory records and a trusted first estimate. Keep ranked disabled. |
| Garden and festival | Visually inspected and verified on web | [One Line](design-log/petalreach/water.png) fills the waterway. An approved category or a picture selects the [festival float](design-log/petalreach/lantern.png). [Saved result](design-log/petalreach/festival-sr.png). |
| Versioned Scale | Isolated verification passed | [Ruler protocol](docs/scale-revision.md) and [mixed clients](docs/scale-wire-play.md). A server schedule is optional. Production remains off. The answer pool needs more distinct lengths. |
| Local Endless | Verified on web | [To Scale](docs/scale-presentation.md) uses independent ranges, fine movement and versioned sharing. [Perfect](docs/perfect-presentation.md) offsets the slice. Measure transfer before any ranked change. |
| Cold map and replay | Verified on web | [Arrival frames](design-log/atmosphere/README.md) and [offline retries](docs/retry-timing.md) cover fresh terrain, controls and all eight local games. Native performance is open. |
| Studio tools | Automated verification passed | [Ruler replay, review register and calculator](docs/studio/README.md). The [editable live register](docs/quality-register.md) retains the 742 original items. Its 1,216 rows at `23232e3` include 21 dated observations. Listing a file never counts as a pass. |
| Store drafts | Visually inspected and checked | [Pip at the crossing](store/art/feature.png) and [four drafts](store/listing/README.md). Publisher declarations and real services remain open. |
| Startup art | Prebuild verified | [Launcher studies](docs/launcher-icons.md), five Android densities and [804 verified files in each mobile export](docs/mobile-assets.md). See [release checks](RELEASE_READINESS.md). |
| Solo mastery | Verified in simulation and browser fixtures | [Three paths to credit and saved marks](docs/solo-prestige.md). A solo player can reach prestige 3. Membership dates are unavailable. |
| Accounts | Verified in browser fixtures | [Consent and recovery](docs/account-journey.md). Provider requests are intercepted. Staging and processor deletion are still open. |
| Shop, rooms, seasons | Verified in isolated fixtures | [Checkout](docs/checkout-safety.md) handles a competing tab, blocked storage, cancellation and delayed proof. Private rooms use a local host. Store sandbox, cloud and devices are open. |
| Navigation and skies | Visually inspected on web | [Pier](design-log/navigation/README.md) chosen from five working designs. [Four phases across six realms](design-log/navigation/skies.png). [Controls](docs/interface-gate.md) and [web performance](docs/navigation-cost.md) checked. [Terrain timeout and return](design-log/returning/README.md) recovered with the saved score. Handset safe areas remain open. |
| Music, effects and vibration | Browser playback verified | [Eight music files](AUDIO_DIRECTION.md), 138 original bank files, 33 contacts, 48 wardrobe sounds and 18 field sounds. The 581-frame crossing recording reached −10.2 dBTP. The [decoded audio cache](docs/mix-retention.md) retained 40% fewer bytes in a six-collection tour. Failed initial requests and WebKit loop recovery verified. Test physical output and native interruptions. |
| Clean install | Verified on Windows | A clean checkout of `0eccaa3` passed 612 tests including PostgreSQL. The 891-file archive passed two browsers including launch, island recovery, expiry and all eight interrupted finishes. Three runs reproduced SHA-256 `7e0347505d2679f54976890e93f64046a20ec69c70514e848b2b46a1c68d5c1d`. |

There are no retention, player preference or revenue findings from these checks. Timing, device, audio and editorial reviews remain open.
