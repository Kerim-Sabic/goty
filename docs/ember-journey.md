# Emberfall wardrobe rehearsal

Run against local playtest hosts from the repository root. `node tests/ember-journey.mjs --before` expects the three-family export on 8400. `node tests/ember-journey.mjs` expects the four-family export on 8401. Override with `GAME_URL` using a loopback URL with trailing slash. Optional `BROWSER=chromium` or `BROWSER=webkit` selects one engine. `LANG_ONLY=sr` selects just the Serbian profile and skips the extra guest.

## Paths

Each engine uses a fresh context per profile. The cases are 320×568 Serbian large with browser reduced motion, 390×844 English standard, 430×932 Croatian large with Calm and 820×1060 Bosnian large. All use local saves, muted audio and blocked external requests.

- Baseline opens each existing family after three bridge comparisons. Check tab names, the selected state, 44 px minimum dimensions within half a pixel, non-overlap, label overflow and center hit. Activate Cloudbreak with Enter and the other tabs by touch.
- For the four expedition profiles per engine, prepare progress through game-core reward calls up to 11 rounds, retaining the actual bridge and unlocking the three prior paths. For a separate English guest, play the opening and all subsequent rounds via the UI with no bridge or progress fixture.
- At 11 rounds, inspect all eight locked slots and leave an unfinished To Scale attempt. Compare the entire save. Complete the twelfth round through the UI and check the new history entry and Kiln access.
- Inspect both sets, names, companions, cheers and the paired preview. Drag from Wear to a preview and release. Switch family during a reaction. Compare the whole save again before equipping. Glass Eclipse must remain preview-only.
- Cycle all four classes. Verify exactly one active outfit ID, role and skin after every equip. Check saved inventory, game stats, XP, hero skins, history, scouts, rounds, Daily and bridge data. Reload and check the selected artwork on Map and Hero. Switch from Emberfall to Cloudbreak, back to Emberfall and then to Petalreach.
- Sample two reactions per profile from real image offsets at browser animation frames. Require ordered playback reaching cell 11 in motion profiles and only cell 6 under Calm or OS reduced motion. Other cheers are checked for sheet appearance. These samples do not measure native frame pacing.

## Results on 31 December 2026

The two engines both exited 0. The baseline passed 8/8 profiles. The candidate passed 10/10, including the independent no-bridge guests. The eight expedition profiles changed equipment 19 times each and the two guests four times each, for 160 verified transitions. No unintended change was detected in the saved fields. All twelve sampled moving cheers displayed cells 0 through 11 in order. All eight sampled static reactions displayed only cell 6.

Local screenshots under `.cache/quality/mesa/ember-journey/`:

- `8400/webkit-sr-meridian.png` and `8401/webkit-sr-meridian.png` compare compact navigation. The selected label stays visible and the other families use companion icons.
- `8401/webkit-sr-near.png` shows the lock at 11/12. `8401/webkit-en-guest-worn.png` shows the equipped mage after reload with 12 completed rounds.
- `8401/webkit-sr-reaction-4.png` and `8401/webkit-hr-eclipse.png` show the arch against the night sky and the shortened glass cape next to the fox.
- `8401/chromium-en-reaction-1.png` captures the moving mage. `8401/chromium-bs-compare.png` shows both sets at tablet size.
