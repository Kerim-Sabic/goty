# Six island collections

[Winter Survey](chromium-en-set-4.png) and [Harbor Crew](chromium-en-set-5.png) complete the six families. Their [Frostveil](../../docs/frost-looks.md) and [Sunken Crown](../../docs/sunken-looks.md) art, companions and cheers were added in b8d391d. The studio concept names for the last two sets were Harbour Hands and Midnight Reef. The player sees Harbor Crew and The Abyss in English.

Play three rounds in each of three different games for Winter Survey, or collect 24 distinct Atlas discoveries for Harbor Crew. Neither path needs a specific score, a run of consecutive days or a payment. Progress is independent for the two sets. Across all six islands, the first four outfits per collection are earnable. The other four are previews. [Comparing a pair](webkit-sr-pair-5.png) does not grant either one.

## Compact layout review

| Serbian at 320 × 568 | Fixed allocation | Measured headings |
| --- | --- | --- |
| Progress toward an unlock | [Lower row obscured](8406-webkit-sr-locked-4.png) | [Full row](8409-webkit-sr-locked-4.png) |
| Companion with a two-line title | [Bottom row clipped](8406-chromium-sr-pet-4-7.png) | [Full row](8409-chromium-sr-pet-4-7.png) |

The long title and the unlock labels could hide the lower part of the last four choices. The wardrobe now measures both headings and the controls, then divides the remaining height between the stage and the portrait rows. On phones each of the six tabs has a distinct companion and the active name appears below it.

## Verification

- Run `node --test tests/realm-wardrobe.test.mjs` for the unlock boundaries, old specimen IDs, conflicts, duplicate discoveries, backup and all 552 ordered changes between distinct earned outfits.
- Serve a current web export and set `GAME_URL` to the numeric loopback URL including its trailing slash. Run `node tests/realm-wardrobe.mjs`. Eight Chromium and WebKit profiles passed in four languages with 96 equips, 16 reloads, 128 companion inspections and both preview gates. This uses test progress constructed through the reward function after playing the three opening comparisons. Calm or reduced motion displays one celebration pose. Native rendering, physical taps and screen-reader speech remain open.
