# Oddsea

Choose **Play → Oddsea → Endless**. You pilot a small submarine over five stops. The reef gives way to jellyfish, lanternfish and a sunken city as you dive. Tap the sub for a sonar pulse. Choose **Clue** to get a different way into the question, then tap again for a second clue.

Each prompt takes **one accepted answer**. An unknown word leaves the field open. A spelling suggestion needs confirmation. Other answers become available after the dive moves. A pass or timeout adds zero metres. In Calm, you have as much time as you like. The standard clock is 20 seconds per prompt.

## Play a known dive

Start [the local host](../store/PLAY.md) and append this query to its printed address.

```text
?solo=1&game=nobody&mode=endless&difficulty=easy&seed=96&edition=discovery-1&variant=dive-2&locale=en
```

Try *cezve* for an Epic kitchen answer. See [the example dive](../README.md#oddsea) for all five stops. For a single question choose **Quick dip** on the Play screen. A fresh Easy dive from Play in a guest session can also start [Guess mine](nobody-friend.md) after settlement. A link cannot.

## How deep, how rare

A fresh dive rewards a find on every accepted answer. The **?** button explains the five ranks. Each has its own creature, colour, star count and sound. Open the recap to select a stop and see its find again.

| Find | Stars | Creature | Drop | English kitchen example |
| --- | ---: | --- | ---: | --- |
| Common | 1 | Silver fish | 30 m | Plate |
| Uncommon | 2 | Turtle | 50 m | Air fryer |
| Rare | 3 | Blue ray | 70 m | Garlic press |
| Epic | 4 | Jellyfish | 85 m | Cezve |
| Legendary | 5 | Sun whale | 100 m | Sahan |

The gauge shows the sum of the drops, up to 500 m. The arcade score is the rounded mean across the five prompts, including passes. One of each rank earns **335 m and 67/100**. The meter and recap use the scores from the issued round.

[Rank boundaries](../packages/game-core/oddity.ts) start at estimated scores of 30, 50, 68, 81 and 93. Where all five ranks exist but over one in ten answers earn Legendary, the game narrows that band towards the top 5% in whole score groups. The highest group always qualifies, even if many answers share it. Some prompts have a much narrower range. When a band is empty and five distinct scores exist, the game moves the cuts towards the 20th, 55th, 80th and 95th percentiles of the prompt. It reserves at least one group per rank. Equal scores stay together. Rarity is deterministic for the chosen question, language and frozen sample. A tie can produce multiple Legendary finds on one list.

The opening estimates draw on editorial ratings and available page views. With enough play, previous answers also contribute through the sample fixed at the start. Spelling variants share an identity. [Regional vocabulary](discovery-field.md) covers exact readings, estimates, open gaps and how to flag a missing answer. No survey is implied.

## The field notes

A note on the main screen follows the answer that earned the drop. Open **Other answers** to see more from that category. This keeps a discovery about one element from appearing under another.

Four [field notes](../content/nobody/discovery/dive-notes.json) draw on the Royal Society of Chemistry for [the glow of neon](https://periodic-table.rsc.org/element/10/neon), Animal Diversity Web for [how yaks breathe at altitude](https://animaldiversity.org/accounts/Bos_grunniens/), UNESCO for [Palau’s Rock Islands](https://whc.unesco.org/en/list/1386/) and NC State Extension for [the fruit we call aniseed](https://plants.ces.ncsu.edu/plants/pimpinella-anisum/common-name/aniseed/). Each note has English, Bosnian, Croatian and Serbian text.

## Compatibility

- The title is **Oddsea** in all four languages. The internal key `nobody` keeps saves, old invitations and collection cards usable.
- Guests and current hosts deal `dive-2` in Endless. Earlier hosts can offer `dive-1`, which keeps the original variable scores. The five answers shown in the README still earn 357 m and 71/100 on a starting English `dive-1` ticket. It draws five different prompts from the selected difficulty using the `field-3` vocabulary. A dive rejects extra picks, missing or reordered prompts and invalid times. The host validates the moves from its ticket and settles once.
- Quick dip uses the single-question base roster. The local `day` appearance tag stays on history. Missing-answer reports name the underlying roster. Earlier servers fall back to their last supported vocabulary. Earlier tickets, Daily, rooms, duels and territorial play retain their own formats.
- The original art is in [assets/dive](../assets/dive). See the [five generated creatures and their provenance](../creative/art-bible/oddsea-finds.md) and [reveal animation](../src/SeaFind.tsx). [Ocean](../src/Ocean.tsx) controls the camera, sub, wakes and gauge. [Shoal](../src/Shoal.tsx) draws the swimming animals. Calm and reduced motion snap to the target depth. [The sound generator](../audio/oddsea.mjs) renders the ping and three water effects locally from oscillators and filtered noise.
- The [standalone preview](../creative/playable/README.md) plays eight fixed Easy dives offline. The host supports saved games, more difficulty levels and play with others.

## Verification

From the repository root, replace 8764 with the actual loopback port. The browser cases use disposable profiles.

```sh
node --test --test-concurrency=1 tests/oddity.test.mjs tests/discovery-dive.test.mjs tests/dive-server.test.mjs tests/nobody-friend.test.mjs tests/answer-cue.test.mjs
node tests/oddsea-rarity-play.mjs 8764 both
node tests/three-shots-play.mjs 8764 both
node tests/answer-cue-play.mjs 8764 both
node tests/answer-cue-play.mjs 8764 both dive-1
node tests/letter-sound.mjs 8764 --strict
```

The historical filename `three-shots-play.mjs` now checks **five prompts with one answer each**. It checks the visible grade and depth, server receipt, guest history and absence of any second-answer controls. The timer journey waits for a real timeout and checks the following pass. The audio probe checks the rendered Web Audio signal during the handover.

To record a fresh, local English guest playthrough, use `node creative/gameplay/kitchen.mjs 8764 my-take`. Choose an unused name. The script checks the scores and records the rendered game with its actual audio. It needs Chromium, FFmpeg and FFprobe.
