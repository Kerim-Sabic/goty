# Listening and mix

A map can carry a tune. A player estimating a size needs to hear the contact and read the number. Music fades as a puzzle starts. Answer, impact and territory events take precedence. Competing clicks and detents replace the previous instance. A purchase intent must never sound like a grant.

## Six map cues

The score uses six original instrumental Sound generations made for this project. [Source fingerprints, instrumentation briefs, runtime hashes and measurements](audio/score.json) accompany the [FFmpeg mastering recipe](audio/score.mjs). Rebuild with `node audio/score.mjs <master-directory>`. Each private 48 kHz WAV stays with its matching generation data. The game ships only the six 160 kbps audio files, 3,995,310 bytes in total. These are stereo mixes. Isolated stems, an independent rights check and device sign-off remain open.

| Realm | Musical direction | Duration | LUFS integrated | dBTP |
| --- | --- | ---: | ---: | ---: |
| Cloudbreak | Felt piano and a high woodwind answer | 34.3 s | −21.1 | −7.5 |
| Petalreach | Plucked strings, breath and wood | 31.6 s | −21.0 | −3.6 |
| Meridian | Muted keys and clockwork accents | 30.0 s | −21.4 | −9.3 |
| Emberfall | A low, broad string and horn phrase | 35.1 s | −21.6 | −11.2 |
| Frostveil | A delicate upper voice above soft keys | 35.3 s | −21.8 | −6.4 |
| Sunken Crown | Harp and low woodwind | 33.1 s | −21.5 | −6.8 |

At most one live phrase and one fading tail share the music path. It remembers interrupted positions, lets ambience take over for 48 seconds after a phrase, and lowers the level at night and in Calm. Important impacts request a 380 ms dip. Essential input is immediate. Suspension removes music voices. The old `music` flag controls ambience. `score` controls the new music path. Legacy saves with silent effects restore silently. Keep effects and haptics independent.

## Repeatable checks

- [Effects and ambience](docs/audio-audit.md) cover 138 files, every loop join, the four corrections, the listening limitations and the offline desk.
- On a loopback export set GAME_URL and run `node tests/mix.mjs` once with BROWSER=chromium and once with BROWSER=webkit. The current runs found six distinct players across the realms, one settled player after rapid switches and none during the puzzle. WebKit used media elements.
- Individual peak values are not a simultaneous mix measurement. Check the combined signal, repeated inputs and interruptions before treating −1 dBTP as a verified ceiling. Listen on physical phones, mono, headphones and Bluetooth. Verify actual Android contact duration and iOS silent mode.
