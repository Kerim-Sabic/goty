# Keeping the selected Canal Keeper visible

Both paths now unlock the same four Canal Keepers. Finish the three comparison rounds, or measure the gap, water the garden and place a reviewed decoration. Each route preserves the other route's actual progress. The garden sequence grants no additional ranked result, comparison attempts or XP. Festival outfits stay private previews.

The [reward](../design-log/petalreach/keeper-reward.png) opens the matching style directly when there is room for portraits. The [small screen](../design-log/petalreach/keeper-sr.png) has one wardrobe action. The [result screen](../design-log/petalreach/keeper-result.png), personal map, share card and local comparisons resolve the equipped art. A visited island always reads its host's shared role and skin. Private Keepers never cross into another player's profile. Public display of these outfits would require a versioned identity contract.

Run `tests/garden-journey.mjs` and `tests/share-controls.mjs` under Node with GAME_URL set to the local host and BROWSER set to chromium or webkit. The garden journey tries a preview, equips, reloads and checks that the game did not credit extra comparisons. The share journey checks [small controls](../design-log/petalreach/share-sr.png), cancellation and local 720 × 1280 downloads. Sharing and clipboard calls are intercepted.

Hero stores a numeric skin. The equipped Canal Keeper uses skin zero plus a private bridge outfit ID. The old carousel treated zero as both Cloudbreak and the Keeper. Next followed by Previous offered Equip for Cloudbreak while the collection still showed Koi Courier.

The local picker now uses a distinct in-memory Keeper choice. It takes the active look from `wornKeeper(save)`, which owns bridge validation. The numeric choices retain their order and their existing ownership checks. Returning to the Keeper leaves the save alone. Deliberately equipping Cloudbreak still clears the bridge outfit through Game. The collection shortcut uses the active Keeper portrait. Tapping the Keeper in Calm or reduced motion toggles a held cheer pose at frame 6 and a resting pose.

## Scope

- Hero and collection shortcut changed in Lodge. The dedicated Petal wardrobe already distinguishes trial and equipped looks. PetalStage supplies scenery.
- Island Lookout and ArcadeHub Results already resolve the private look. The browser run checks both after playing through the bridge. Ordinary cheers return to the still. Calm results stay still.
- The chest and monthly picker illustrate the offered reward. Public profiles, duels, room avatars and visits use public styles. No Keeper key is serialized by this picker.
- Secondary local portraits in Events, Gifts, Insight, Season, Plus, Fitting, Dominion and shop comparisons, along with share art, prefetch and clearing viewer bridge data on visits, were referred to the integration owner. This evidence predates those changes and the separate direct Survey unlock.

## Local reproduction

Use separate production web exports. The original export on port 8367 is the negative control. The script expects the old incorrect Equip action only on that port. Use another local port for a candidate.

```powershell
node --test tests/petal-identity.test.mjs tests/petal-looks.test.mjs
$env:GAME_URL='http://127.0.0.1:8367/'
node tests/petal-identity-play.mjs
$env:GAME_URL='http://127.0.0.1:8351/'
node tests/petal-identity-play.mjs
```

Each run uses isolated Chromium and WebKit contexts. Only locale and accessibility/audio preferences are seeded. Each profile plays three bridge comparisons, equips the matching Keeper, previews the Festival pair, reloads, visits the island, cycles the Hero picker and plays a To Scale challenge. Candidate runs also check the pose, deliberate base equip and Keeper re-equip.

Baseline reproduced the mismatch in all four English and Serbian runs. Candidate profiles cover English Rogue at 390×844, Serbian Barbarian at 320×568 in Calm, Croatian Knight at 430×932 with reduced motion, and Bosnian Mage at 820×1060. All except English use large text. Inspect `.cache/quality/mesa/identity/{before,after}-chromium-en-cycle.png` side by side. The same directory holds map, trial, cheer and result captures. Screenshots are private scratch. Browser checks do not establish physical device or account behavior.
