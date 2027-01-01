# Control feedback · 1 January 2027

Run from the project root, one Chromium process at a time.

- `node --no-warnings tests/action-feedback.mjs 8596 --before` records baseline differences without failing on the expected old cue mapping.
- `node --no-warnings tests/action-feedback.mjs 8599` checks the integrated routing and state. The last run printed `rows 39 deviations 0 blocked 3` and exited 0.

Each invocation opens a fresh English guest at 390 × 844, completes the opening Scale capture, and navigates through Settings, Hero, Storefront and the wardrobe. Only same-origin loopback GETs are allowed. WebSockets and service workers are blocked. The three blocked requests on 8599 were local POST attempts to `/_play`. No payment, gift, restore or account action is invoked. The local wishlist is toggled on and back off. Ownership, XP, rounds, role, skin and wishlist are compared at both ends.

## Observations

| Probe | 8596 | 8599 |
|---|---|---|
| Cancel after holding the language, shop tab, product and wardrobe tile | Four generic starts before cancellation | Zero starts, no state changes |
| Scroll starting on Compare | Generic start, 115 px scroll | Silent, 125 px scroll |
| Hold and release a product | Early generic start | One key-info after release |
| Active language and active outfit | Generic starts | Silent |
| Repeat active Heroes after previewing mage | Switched to knight | Mage stays selected, silent |
| Mute, change two preferences while muted, unmute | One start on mute | Silent throughout |
| Disabled alert switch under Calm | Silent | Silent |
| Held Space and held Enter on Reduce motion | One change per gesture | One change and one key-toggle per gesture |
| Two rapid Compare taps in wardrobe | Two generic starts | Two key-toggle starts and two changes, back to original state |

The baseline recorded 33 button and one back start. Of its 34 deviations from final expectations, most are routing differences. The intermediate 8597 build addressed cancellation but still reset the shop preview. On 8598 Calm triggered a page error from the missing fill import in the disabled switch style. Both problems cleared in 8599.

The final run recorded 24 control starts across 39 scenarios. Fourteen key-toggle starts covered the settings, compare, companion and local bookmark changes. Five key-mode starts covered languages, shop sections and wardrobe family. There were two key-card outfit starts, one key-info product preview and two key-dismiss exits. Petalreach and Meridian soundtrack starts are logged separately from control cues. The tested routes did not exercise key-clasp, key-soft, key-review or key-social.

## Evidence and limits

The existing playback probe follows response bytes into decoded buffers and observes actual source starts. The test logs clip names, pointer and keyboard timings, accessibility attribute mutations, scroll distance and selected product in `.cache/quality/cipher/action-feedback/<port>.json`. A 175 ms hold precedes pointer cancellation or release. A 360 ms observation window follows each action. A held-key case requires a repeat event. The rapid pair uses two contacts separated by at least 110 ms. These checks catch observable duplicate starts and state changes. They cannot count internal calls suppressed by the mixer or establish physical audibility, haptics, native behavior or effects outside the observation window.
