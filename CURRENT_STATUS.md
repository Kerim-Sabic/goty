# Witlands playtest status

## 31 December 2026 · Petalreach integration

Base revision `e0da634`. Work on `development/petalreach` until package checks pass. [Change history](CHANGELOG.md) · [Open release requirements](NEEDED.md).

Use the [local playtest instructions](README.md#play-on-this-computer), then open [The Broken Bridge](http://127.0.0.1:8150/?expedition=1) or [the unranked survey](http://127.0.0.1:8150/?expedition=survey). A clean launch without a parameter keeps the original opening. The relative-drag study uses `?expedition=relative`.

| Area | State | Evidence and next gate |
| --- | --- | --- |
| Three comparisons, map, material choice | Functionally verified on web | Chromium and WebKit. A miss advances construction. Reload after the first lock keeps one step. Check one-handed use on phones. |
| Canal Keepers | Functionally verified on web | Four earned outfits, four private festival previews. Check recognisability at actual room size before extending public identity. |
| Survey | Implementing | Local locking, replay, score and restore. Replace the development replay set with the shared challenge generator. |
| Shop, rooms, seasons | Implemented | The host uses test sessions. Unit and browser simulations cover grants and revocations. A connected store and two phones are outstanding. |
| Navigation and skies | Designing | Compare real screens at equal sizes, then exercise interruption and reduced motion. |
| Review register | Implementing | Keep approvals separate from automated checks. |

There are no retention, player preference or revenue findings from these checks. Timing, device, audio and editorial reviews remain open.
