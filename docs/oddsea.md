# Oddsea

Choose **Play → Oddsea → Endless**. You pilot a small submarine over five stops. The reef gives way to jellyfish, lanternfish and a sunken city as you dive. Tap the sub for a sonar pulse. Choose **Clue** to get a different way into the question, then tap again for a second clue.

Each prompt takes **one accepted answer**. An unknown word leaves the field open. A spelling suggestion needs confirmation. Other answers become available after the dive moves. A pass or timeout adds zero metres. In Calm, you have as much time as you like. The standard clock is 20 seconds per prompt.

## Play a known dive

Start [the local host](../store/PLAY.md) and append this query to its printed address.

```text
?solo=1&game=nobody&mode=endless&difficulty=easy&seed=96&edition=discovery-1&variant=dive-1&locale=en
```

The English kitchen prompt accepts *cezve*. See [the example dive](../README.md#oddsea) for all five stops. For a single question choose **Quick dip** on the Play screen. A fresh Easy dive from Play in a guest session can also start [Guess mine](nobody-friend.md) after settlement. A link cannot.

## How deep, how rare

One point takes the submarine one metre farther. The gauge shows the sum of the drops. The arcade score is the rounded mean across the five prompts, including passes. For example, a 371 m dive earns 74/100. Multiplying that rounded grade by five would lose a metre, so the results display recomputes each drop using the same snapshot.

The opening estimates draw on editorial ratings and available page views. With enough play, previous answers also contribute through the sample fixed at the start. Spelling variants share an identity. [Regional vocabulary](discovery-field.md) covers exact readings, estimates, open gaps and how to flag a missing answer. No survey is implied.

## The facts behind the example

A note on the main screen follows the answer that earned the drop. Open **Other answers** to see more from that category. This keeps a discovery about one element from appearing under another.

The four [new notes](../content/nobody/discovery/dive-notes.json) draw on the Royal Society of Chemistry for [the glow of neon](https://periodic-table.rsc.org/element/10/neon), Animal Diversity Web for [how yaks breathe at altitude](https://animaldiversity.org/accounts/Bos_grunniens/), UNESCO for [Palau’s Rock Islands](https://whc.unesco.org/en/list/1386/) and NC State Extension for [the fruit we call aniseed](https://plants.ces.ncsu.edu/plants/pimpinella-anisum/common-name/aniseed/). Each note has English, Bosnian, Croatian and Serbian text.

## Compatibility

- The title is **Oddsea** in all four languages. The internal key `nobody` keeps saves, old invitations and collection cards usable.
- A new guest or a host offering `discoveryDive` can deal `dive-1` in Endless. It draws five different prompts from the selected difficulty using the `field-3` vocabulary. A dive rejects extra picks, missing or reordered prompts and invalid times. The host validates the moves from its ticket and settles once.
- Quick dip uses the single-question base roster. The local `day` appearance tag stays on history. Missing-answer reports name the underlying roster. Earlier servers fall back to their last supported vocabulary. Earlier tickets, Daily, rooms, duels and territorial play retain their own formats.
- The original art is in [assets/dive](../assets/dive). [Ocean](../src/Ocean.tsx) controls the camera, sub, wakes and gauge. [Shoal](../src/Shoal.tsx) draws the swimming animals. Calm and reduced motion snap to the target depth. [The sound generator](../audio/oddsea.mjs) renders the ping and three water effects locally from oscillators and filtered noise.
- The [standalone preview](../creative/playable/README.md) plays eight fixed Easy dives offline. The host supports saved games, more difficulty levels and play with others.

## Verification

From the repository root, replace 8764 with the actual loopback port. The browser cases use disposable profiles.

```sh
node --test --test-concurrency=1 tests/discovery-dive.test.mjs tests/dive-server.test.mjs tests/nobody-friend.test.mjs tests/answer-cue.test.mjs
node tests/three-shots-play.mjs 8764 both
node tests/answer-cue-play.mjs 8764 both
node tests/letter-sound.mjs 8764 --strict overlap
```

The historical filename `three-shots-play.mjs` now checks **five prompts with one answer each**. It checks the visible grade and depth, server receipt, guest history and absence of any second-answer controls. The timer journey waits for a real timeout and checks the following pass. The audio probe checks the rendered Web Audio signal during the handover.

To record a fresh, local English guest playthrough, use `node creative/gameplay/kitchen.mjs 8764 my-take`. Choose an unused name. The script checks the scores and records the rendered game with its actual audio. It needs Chromium, FFmpeg and FFprobe.
