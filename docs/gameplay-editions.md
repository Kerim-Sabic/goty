# The current arcade

## What to play

Open Play and launch a game normally. The options button adds favorites, recent games, difficulty selection, a region filter, Instinct practice, Cluefall and Compare & measure. The ordinary quick launch still works. Scores from the main games use the existing territory, collection and reward systems. Practice, private quizzes and replays of archived boards do not mint competitive results.

| Experience | New default for a capable client | What stays separate |
|---|---|---|
| Nobody Said That | `discovery-1` recognizes four languages, distinguishes suggested spellings from accepted forms and shows a rarity estimate, alternatives and a field note. | The old matcher and almanac-1 still replay older tickets. |
| Instinct | `instinct-1` replaces the three fixed Perfect crafts with a rotating set. Five tests in Daily and War, three in Endless and Duels. | The 16 selectable solo practices and their daily targets have personal history. Legacy Precision remains available. |
| To Scale | `sight-1` gives plain guest play and the scheduled server the same independent starting rule and common ranges per unit. The local preview switches to `ruler-1` on January 2. Its [Daily rotation](scale-ruler.md) spaces targets by at least 11 days. Fresh Endless questions avoid recent targets and the preceding labelled reference. | Pair, Order and Gap each have five questions. The step ladder retains its original rules. |
| Lockpick | `words-1` offers 281–299 five-letter answers per language, a four-lock option, multigraph support and a dated rotation. | Four-letter entries are curated only. Exploratory strings remain playable. |
| Lasso | `links-1` has 95 categories in English and 94 per regional language, with declared semantic overlaps and one audited complete partition. | Unstamped boards keep their own words, positions and timing. |
| Touchdown | `atlas-1` has 156 places, directional feedback and six regional filters for unranked play. | The second practice landing leaves the recorded score intact. |
| Top That | `compare-1` draws five two-pair topics from 18 panels with 928 observations. The winner faces a closer rival before a topic change. | First miss ends the run. Legacy single-topic challenges remain playable by ticket. |
| One Line | The established generator, path verifier and scoring remain intact. Final pointer handling and a completion echo apply in ordinary play. | Optional guidance and recovery require eligible local play. |
| Cluefall | The main Play options now open the knowledge deck. Switch between [72 sourced questions and 14 illustrated riddles](cluefall-knowledge.md), revisit earlier clues and resume sets by language. | Personal three-question sets, without a competitive edition. |

## Rules and replay

Guest Endless and the local development host use the new editions. Fresh, casual server requests negotiate the supported plugin. A stamped duel retains the opening player's edition. A replay reconstructs the issued seed and conditions. Only new Endless deals may use the bounded recent-history summary. No personal history enters a shared Daily.

Guest Daily and the local preview have a UTC schedule for 2027–31. Hosted ranked Daily, War and raids require [a deliberate future schedule](play-edition.md). An existing deployment does not acquire one from a Git push. Room play retains its previous board contract. Unstamped, previously played Dailies stay on the original deal. An archive uses the saved stamp where available and the schedule for unplayed dates. A local interrupted Daily stores its rule with the attempt.

The calibration and daily deals were adjusted during development. Test profiles created with an earlier candidate on a different preview port are disposable. Do not use a second set of rules under a tag after release. Keep the old plugin and issue a new tag.

## Nobody Said That

The English kitchen prompt now asks for equipment. Salt and olive oil belong on the cake ingredients prompt. Registered alternatives include Bosnian cookware and serving vessels, regional synonyms, Latin and Cyrillic scripts, and explicit inflections. The matcher checks prompt membership before awarding a score. Corrections are offers. An unlisted suggestion does not incur a miss deduction, but a timed question still has a deadline. [Review intake](review-discovery.md) records the edition and regional variant with new flags so the editor can reproduce the original decision. The offline tool offers suggestions without changing a score.

The rarity estimate combines editorial familiarity, locale-specific evidence where available, and counts frozen on the ticket. An answer frequency relative to a uniform draw uses 120 neutral pseudo-observations. With fewer than 40 observations, the influence of counts tapers further. Alias spellings share one identity. A hand is one simulated point of cost. The panel does not claim to have surveyed people. Category notes are available even for answers with no individual fact.

[Regional answers](discovery-field.md) are available in fresh Endless rounds. The `field-1` variant adds 87 prompt memberships, including 37 local mountains and rivers. It accepts kuvalo, hvataljka, pomorandža and reviewed variants. A narrowly defined instrument can count under its parent after confirmation. Lowercase chemical symbols that also read as ordinary words require confirmation.

The shared schedule retains 3,645 memberships per language. The first regional set has 3,732. The second set has 3,757, including the new instrument terms. Current Endless has 3,858 with the third set. It includes regional workshop, garden and food terms. A shared surname can lead to a choice of two full names before a score is recorded. There are 37 Easy Endless prompts instead of 12. The five-year check found no same-day family or answer overlap. A 2,000-round unranked simulation per locale avoided the prior 20 prompts. All 66 Daily prompts appear by day 18. The six additional medium and hard questions cover SI units, amino acids, dances, gemstones, chess openings and art movements. Family reuse within seven days fell from 62.8% to 53.1%. [The simulation](current-runway.md) separates topic frequency, identical content and solutions. It cannot tell us how often people want to play.

### Best of three

In current Endless, Pip offers two clues per question. Each distinct answer gets a chance to beat the best so far. A weaker guess or an expired follow-up leaves that best intact. **Finish & compare** ends the attempts and shows five other possibilities. The [regional guide](discovery-field.md) walks through scoring and replay.

### Find three

A successful Endless player can keep the question and look for three answers beyond the answers already tried and the five examples. The estimate to beat updates after each discovery. If nothing remaining can improve the best, the goal switches to finding another valid answer. All three steps use the first panel’s evidence, without extra points or a timer. Aliases and inflections share an identity.

A local guest can open **Find three** from the reveal. Connected players get the same challenge on Results after the server has settled the round. This avoids running down a server clock while someone tries an unusual idea. Closing and reopening retains the trail until leaving. The extra ideas stay on the device for this round only.

## Instinct

The current Endless draw, `range-2`, adds [Circle](instinct-circle.md), a freehand or point-by-point challenge to draw one ring with the right center and radius. The earlier `range-1` draw includes Equal areas, Reflection and Parallel lines. All three also appear in Practice and Today with separate histories. A current host advertises the draw and records it on new tickets. Older hosts and existing rounds keep the original draw. Calm uses the same target and score. The five-part shared calendar and duels keep their established twelve instruments. All four additions have personal daily challenges.

In Equal areas, slide a sloping cut across a pane. The reveal uses polygon clipping to compare the two areas and displays the closest available cut. Reflection asks you to place a reflected constellation across a tilted mirror. Guides connect the matching stars on reveal. Parallel lines accepts either end of a segment and compares angles modulo 180°. None of these tasks awards speed points.

The original twelve include four dial modes (Create, Read, Copy and Mirror) plus Count, Landing, Split, Center, Tempo, Invisible clock, Memory and Rotation. Read practice offers two higher/lower corrections before a final estimate. Scored mixed rounds and the same-day solo challenge use the first answer. Rehearsing the same solo seed preserves the first score while that board is in the twelve-entry history. The result screen compares mixed-round scores with earlier results of that instrument and offers targeted practice.

To reproduce a dial, open `?instinct=create&seed=137&locale=en` on the preview. The score uses the signed shortest correction on a full circle. A tap near the grip places the hand, a drag preserves the grip offset, and cancellation restores the earlier bearing. The final estimate remains visible while the target appears. Motion and memory replays are allowed. The tempo rule rejects a badly scheduled stimulus and asks for a restart after three failed displays. The measurement does not include actual panel latency.

Each instrument measures error in its own units and maps it to accuracy. For accuracy fraction p, the displayed score is rounded from 100p / (1 + 9(1 − p)²). This keeps a near-hit slope close to linear and reduces credit for large misses. Training compared linear, square, power, Gaussian, rational and two hybrid curves. The selected curve let 6.47% of fixed and 96.77% of approximate trials clear the War threshold on the training boards. The steeper variant reduced the latter to 92.30%.

| Held-out strategy, 3,000 medium War rounds | Mean | At least 42 |
|---|---:|---:|
| Random | 14.42 | 2.10% |
| Fixed | 20.84 | 6.30% |
| Midpoint | 21.93 | 7.17% |
| Starting position | 16.83 | 2.20% |
| Approximate | 59.98 | 97.07% |
| Close | 93.62 | 100% |
| Exact | 100 | 100% |

[The earlier baseline](gameplay-audit.md) gave 91.5% on 1,000 medium War boards. The reported 95.1% was not reproduced exactly. These are different instrument mixes, scripted strategies and synthetic seeds. A separate matched 3,000-board test reduced perfect Split results from 3,000 to 47 for fixed button counts. The half-only Center strategy cleared 42 on 713 boards, down from 2,749. Doubling the visible flight distance averaged 45.28 points, down from 81.13.

## Scoring cross-check

[The skill laboratory](edition-skill.md) exercises all eight games with different levels of information. Across 384 local engine tickets covering Daily and Endless, observed scores and refusals matched the scripted replay. The learned size per unit still averages about 28 points and the learned map pin can score without knowing the city. A simulation cannot measure enjoyment, learning or voluntary replay.

## Reproduction

Use the repository's local host, on a fresh port with a fresh browser profile. Replace 8744 with that port. Browser checks use loopback only. The wire tests deliberately require an in-memory server.

```sh
npm run check
node --no-warnings tools/gameplay-calibration.mjs 3000
node --max-old-space-size=256 --max-semi-space-size=2 tools/current-runway.mjs
node --test --test-concurrency=1 tests/current-editions.test.mjs tests/instinct.test.mjs tests/discovery-recognition.test.mjs
node tests/arcade-choices.mjs 8744
node tests/rare-play.mjs 8744 both
node tests/find-three-play.mjs 8744 both
node tests/instinct-play.mjs 8744 both
node tests/instinct-play.mjs 8744 chromium server en
node tests/instinct-play.mjs 8744 both circle
node tests/instinct-play.mjs 8744 both issuer
node tests/compare-play.mjs 8744 both
node tests/edition-wire-play.mjs 8744 chromium
node tests/edition-wire-play.mjs 8744 webkit
```

[Research and design decisions](gameplay-decisions.md) describe the contrasts to test with people. [The engine checks](current-editions.md) cover the remaining ticket routes. Native gestures, physical audio latency, screen readers, human language review, live accounts, production activation and voluntary replay remain unverified.
