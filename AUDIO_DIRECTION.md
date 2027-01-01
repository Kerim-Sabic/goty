# Listening and mix

A map can carry a tune. A player estimating a size needs to hear the contact and read the number. Music fades as a puzzle starts. Answer, impact and territory events take precedence. Competing clicks and detents replace the previous instance. A purchase intent must never sound like a grant.

## Longer pieces for the islands and Rooms

[The island and festival suites](docs/score-suites.md) bring the catalogue to fifteen pieces. The first island can carry a 104-second musical conversation, with 48 seconds of wind and local activity before the shorter answer. Cloudbreak has its own 120.56-second woodwind and harp exchange, The Sky Post. In Meridian, The Watchmaker’s Minute pairs a clockwork rhythm with a whistling bird and a reed instrument. Emberfall’s The Potter’s Dragon sets dulcimer and horn against a clay drum. Frostveil’s Lanterns Under the Ice trades a bowed melody for high ringing glass and a piano dance. In Sunken Crown, The Pearl Locksmith sets the low woodwind against the concertina before giving both a last answer on harp. Social screens carry their own movement. Every stream yields to play. The eight-piece package at e18f6e7 predates this change. [Compare the opening mixes](design-log/compass/README.md#hearing-the-controls-in-context) at the same volume. The [long playback test](docs/suite-play.md) also covers recovery when a browser asks for another gesture after the rest.

## Contact and commitment

Movement starts on contact. An accepted press selects its sound by [action](src/actionFeedback.ts). The camera owns the launch sound. Back releases the dive with a 9 ms time constant. In a receipt flow, success needs a newly verified exact product. The [control comparison](design-log/compass/controls.mp4) includes cancellation, muting, quick navigation and repeated choices.

The [mastering check](docs/audio-profile.md) covers all 300 files on the fifteen-piece build. Meridian uses a narrow phase adjustment for mono playback and Frostveil uses a 5 Hz high-pass. The [private January audition](docs/audio-production.md) is separate from the fifteen game cues.

## The Garden Gate

Eight original instrumental studies made with Sound were compared as listening copies at −22.0 to −22.1 LUFS. Garden Gate left a pocket of silence between a three-stroke wooden opening and a woodwind reply. Its first gesture stands on its own when the first drag cuts the phrase short. Skylight swelled too late and Paper Boats sustained over the answer. Parcel Post and Windbreak carried more pulse than the survey needed. Far Shore suited a larger occasion. Keeper’s Watch and Luminous Tide suggested quieter scenes. These are listening judgments, with no audience preference data.

The opening edit lasts 1.90 s at −23 LUFS. It plays once on the first size puzzle and recedes on adjustment. The 54.6 s expedition theme joins the original study to a 44 s continuation at −21.5 LUFS. Each MP3 measured −10 dBTP. The [source and runtime hashes](audio/theme.json) and [mastering script](audio/theme.mjs) identify the inputs. `node audio/theme.mjs <master-directory>` recreates both files. Keep generation states private. These masters are stereo mixes.

## Six map cues

The score uses six original instrumental Sound generations made for this project. [Source fingerprints, instrumentation briefs, runtime hashes and measurements](audio/score.json) accompany the [FFmpeg mastering recipe](audio/score.mjs). Rebuild with `node audio/score.mjs <master-directory>`. Each private 48 kHz WAV stays with its matching generation data. The map cues use six 160 kbps audio files, 3,995,310 bytes in total. These are stereo mixes. Isolated stems, an independent rights check and device sign-off remain open.

| Realm | Musical direction | Duration | LUFS integrated | dBTP |
| --- | --- | ---: | ---: | ---: |
| Cloudbreak | Felt piano and a high woodwind answer | 34.3 s | −21.1 | −7.5 |
| Petalreach | Plucked strings, breath and wood | 31.6 s | −21.0 | −3.6 |
| Meridian | Muted keys and clockwork accents | 30.0 s | −21.4 | −9.7 |
| Emberfall | A low, broad string and horn phrase | 35.1 s | −21.6 | −11.2 |
| Frostveil | A delicate upper voice above soft keys | 35.3 s | −21.8 | −6.4 |
| Sunken Crown | Harp and low woodwind | 33.1 s | −21.5 | −6.8 |

At most one live phrase and one fading tail share the music path. It remembers interrupted positions, lets ambience take over for 48 seconds after a phrase, and lowers the level at night and in Calm. Important impacts request a 380 ms dip. Essential input is immediate. Suspension removes music voices. The old `music` flag controls ambience. `score` controls the new music path. Legacy saves with silent effects restore silently. Keep effects and haptics independent.

## Crossing mix

Footfalls use the walk cell to recover foot identity after a frame drop. The closer paw uses 0.23 and the farther paw uses 0.155, scaled by stride and lighter at either end. Mono and native play keep that weight. Web Audio also follows Pip across a narrow stereo field. A skipped or interrupted walk drops late events.

[The new gameplay take](design-log/canal/film.png) ran 23.26 s in Chromium. The stereo AAC mix measured −29.5 LUFS integrated and a −9.9 dBTP peak. The sweep had five ticks and the walk had 20 paw contacts before the arrival call. This sample covers the survey, line puzzle, garden, main tabs and map. It is a browser recording. The device mixer, silent mode, route changes, haptics and Bluetooth latency still need verification.

## Repeatable checks

- [Effects and ambience](docs/audio-audit.md) cover 138 files, every loop join, the four corrections, the listening limitations and the offline desk.
- On a loopback export set GAME_URL and run `node tests/mix.mjs` once with BROWSER=chromium and once with BROWSER=webkit. The current runs found six distinct players across the realms, one settled player after rapid switches and none during the puzzle. WebKit used media elements.
- [Contacts](docs/contact.md) cover 30 navigation, walk and water takes. Three [rail contacts](docs/rail.md) replace the Lockpick dial during measurement. A 110 ms minimum interval limits repetition. The next hit within 180 ms uses 70% of normal amplitude. [Field sounds](docs/fields.md) and [landmarks](docs/field-scene.md) provide 30 occasional events across the six maps. A known grove or a visible friendly capital supplies position. Web Audio pans and filters that source against a centered wind bed. The native player applies distance gain. Only ambient volume affects those events. Leaving the map, disabling ambience, Calm and backgrounding stop them. The next event excludes the last two starts in the same realm. A cancelled timer never advances history. A four-second global floor limits bursts on return.
- Set GAME_URL to a local playtest root and run `node tests/sound-stage.mjs` in each engine. Verify first launch, real media starts, the bridge walk, skip, reduced motion, the destination sequence, an abandoned press and mute. Chromium uses Web Audio. WebKit on the current test host uses media elements.
- `node tools/petal-take.mjs` records the same browser session's rendered frames and mixed audio on Chromium. The two timing marks are trimmed out. The output in `.cache/quality/takes/<port>` includes the source video, Opus capture, event times and an H.264/AAC review copy. The capture adds a recording node and routes music through Web Audio. It cannot measure physical speaker latency.
- Individual peak values are not a simultaneous mix measurement. Check the combined signal, repeated inputs and interruptions before treating −1 dBTP as a verified ceiling. Listen on physical phones, mono, headphones and Bluetooth. Verify actual Android contact duration and iOS silent mode.
