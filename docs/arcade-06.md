# What changed in Nobody Said That

Arcade 06 introduced this round. Arcade 07 keeps the game and improves the visibility of account warnings.

Pip asks you to name a kitchen tool, appliance or vessel. Type **spoon**. You have 32 points. Now try **air fryer**, then **džezva**. In the English seed challenge, those answers reach 54 and 84. Try them in reverse order and you still keep 84.

[Start a local playtest](../README.md#play-on-this-computer) and append this query to the printed address.

```text
?game=nobody&mode=endless&difficulty=easy&seed=96&edition=discovery-1&variant=field-3&locale=en
```

## What the player sees and hears

The question stays in place while the clock runs. Pip can offer two ways into the question. A rejected guess keeps the input open. For example, the kitchen prompt explains why olive oil belongs with ingredients. A salt shaker counts as equipment.

The best answer owns the score. The newest attempt controls Pip’s reaction. A first familiar answer gets a short note. Improving on it gets a rising sound. A rare answer earns an ovation. A weaker answer, a tie or a timeout with a score already banked gives a quiet tick. Opening Compare keeps the reveal without starting the effects a second time. Leaving the screen stops the response, including any scheduled accent.

**Finish & compare** reveals five alternatives. **Find three** offers another challenge on the same question after scoring ends. The kitchen accepts 109 distinct answers. The [regional guide](discovery-field.md) covers wording, ambiguity and the limits of the vocabulary. The [offline practice version](../creative/playable/README.md) has unlimited attempts.

The stage reuses Pip from the [art guide](../creative/art-bible/README.md). Three new compositions generated with OpenAI ImageGen use the [original cat](../assets/scale/cat.webp) as a reference. The [host](../assets/grandstand/host.webp), [thinking](../assets/grandstand/think.webp) and [ovation](../assets/grandstand/ovation.webp) art ships as WebP. The cues reuse the game’s existing effects. The [README](../README.md) cover comes from the [cinematic title](../creative/animatics/title.md), frame 1439 of the wide edit. All three gallery pictures show actual web gameplay.

## How to check it

Run the following commands separately. Use the port printed by the private host in place of 8770. The Daily checks should use fresh browser profiles. The browser scripts start those profiles themselves.

```sh
node --test --test-concurrency=1 tests/answer-cue.test.mjs tests/showtime.test.mjs tests/discovery-tries.test.mjs
node tests/answer-cue-play.mjs 8770 both
node tests/three-shots-play.mjs 8770 both
node tests/find-three-play.mjs 8770 both
node tests/rare-play.mjs 8770 both
node tests/edition-wire-play.mjs 8770 chromium
node tests/edition-wire-play.mjs 8770 webkit
node tests/instinct-play.mjs 8770 both server en
```

On the extracted portable build, the ordinary launcher produced eight three-answer sessions across the four languages and both browser engines. Four used the local server and four were guest sessions. All eight Find three sessions also passed. In both browsers the device and host agreed on all eight Daily scores. The mixed-skill [simulation](edition-skill.md) exercises the base rules. Its Nobody figures do not measure this three-answer variant, language quality or voluntary replay.

## Other repairs covered in this pass

| Risk | Evidence |
| --- | --- |
| One lost store reply could reopen a payment sheet | [Checkout mocks](../tests/mesa-store.test.mjs) exercise ambiguous errors, reloads and restore. A pending purchase without conclusive store evidence remains on hold. |
| A second tab could replace the journey under review | [Storage checks](../tests/save-identity.test.mjs) and [two-tab tests](account-journey.md#one-device-two-tabs) bind review to the visible journey. A restore persists before navigation. [Plan displays](../tests/plan-display.test.mjs) show the held billing interval. |
| A quick second thumb or decomposed surname could be lost | [Lockpick tests](../tests/lockpick-thumbs.test.mjs) exercise cached touch geometry. [Field tests](../tests/field-local.test.mjs) check names against the prompt and preserve archived scoring. |
| Compact Daily controls could hide the explanation | Chromium and WebKit checks covered 320 × 568 in large Cyrillic text and 390 × 844 in English and Serbian. These were browser profiles. |
| A simulation might count expired attempts or ignore a Lasso board mismatch | [Settlement tests](../tests/edition-skill.test.mjs) check expiry, unavailable receipts and refusal reasons. |
| An entirely refused set could look like a scored set | The same tests require every tier, zero scored observations, separate schedule counts and null success rates. |

## Private review clip

The 14-second kitchen clip shows a Chromium web session in Arcade 07. A 432 × 768 viewport renders at 2.5× for 1080 × 1920 capture. The player enters the answers in sequence. At about 2.36 seconds the first result appears, at 6.53 the second result improves it, and at 10.35 Pip celebrates the 84. The audio is the game’s stereo output. No score was inserted and no extra soundtrack was mixed in.

To [record a fresh take](../creative/gameplay/kitchen.mjs), use Node 24, Playwright Chromium, FFmpeg with libx264 and FFprobe. With the host running, use `node creative/gameplay/kitchen.mjs 8770 first`. Look in `.cache/kitchen-first` for the clip, timing record and Web Audio recording. Use a new take name each time. Interaction timing and the selected effect takes vary. Review the picture and sound before use.

## Private build fingerprints

| Artifact | Bytes | SHA-256 |
| --- | ---: | --- |
| Arcade 07 portable game | 84,383,954 | `d2117087989afc25a967af356d1c344858b659ae8053209fcfd3aa56e36c3728` |
| Arcade 07 Android and iOS Hermes payload, 896 files | 98,863,020 | `4054f3b974e1e92a1d188c7c0b2eab0ac89715682869a27006d88fd442bff82a` |
| Kitchen clip | 2,021,555 | `001d6dffae17e0387666b98f3b8730ddfe707bf8c6525efd0a288b5bb9769a99` |
| Arcade 06 portable game | 84,384,073 | `89505c5d6d4c34607279709fb03cc72337e5a163c0c2870da40db59331457208` |
| Three offline previews | 1,671,638 | `8759b733940f2af572386d5e466c00088ad51e3970b20c1c5246b2671341f7c7` |
| Arcade 06 Android and iOS Hermes payload, 896 files | 98,862,592 | `9e8bdc23343d99f1e2fc896295b700ffe1f33b251d7b11354652e6d47df84563` |

Each ZIP was packaged at least twice from its corresponding export. All copies matched within each version. The Hermes digest describes the combined payload in the [native export report](mobile-export.md). Physical input, native assistive technology, reader reactions, signed builds, commercial rights and authorization for a hosted rollout remain [separate checks](../NEEDED.md).
