# Which one did I say?

Two friends share one device after a settled local Oddsea answer (formerly Nobody Said That). The owner chooses a plausible alternative. Their friend tries to recognize what the owner said. Ties are valid because the question is about the owner’s choice. Nothing in this model changes the first result.

## Controller contract

Import directly from `packages/game-core/nobodyFriend.ts`. All indices start at zero. Invalid inputs return `undefined`.

1. Check the same player, exact original local Play or Results replay ticket, successful settlement and current result in the caller. Call `startFriend(result, seed)` once using a separate private safe integer seed. Keep the same deal through rotation. The owner sees `locale`, `question`, canonical `original` and two to four `alternatives`.
2. Call `owner.choose(index)`. Keep the returned turn in the controller. Remove Results, owner choices and accessible labels from view. Show a neutral handover and require an explicit action to start guessing. Avoid carrying the choosing tap or held key across this boundary.
3. Pass only `turn.guess` to the guessing view. Its complete shape is `{question, names: [string, string]}`. Use the settled locale for surrounding copy. Keep focus order, screen reader text and visual order identical. Avoid distinguishing the original through styling, test IDs, audio, focus or analytics.
4. On one deliberate choice, call `turn.reveal(index)`. It returns the same question and names plus `hands` in display order and indices `original` and `chosen`. For a `tiered` owner, show the rank and metres on reveal, converting each stored value with `100 - hands`. Earlier rounds keep the estimated counts. Allow the owner to recover the existing result without sending another finish. Discard the turn on exit or identity change.

The methods are pure and repeatable. They do not enforce the stage of the UI or authenticate a caller. Do not give the controller object to the guesser. The guess view excludes typed text, answer identifiers, owner selection, estimates, seed, locale metadata and callbacks. This is a casual handover, with no protection against someone who watched the first turn or inspects process memory.

## Eligibility and selection

The helper checks matching ticket and round identity fields for an easy, local Endless deal. Day and default appearance keep the original rules: one prompt, and a ticket `edition` is accepted only when it is `discovery-1` on a discovery-1 round. A vocabulary guest (`field-1`, `field-2` or the historical `field-3`) or an Oddsea dive (`dive-1` or `dive-2`) qualifies only when the ticket says `edition: 'discovery-1'` and the round has the same version and variant. Any other variant, a medium or hard dive and mismatched stamps return `undefined`.

A dive has five distinct prompts with one answer each. The settled score must equal the plugin's normal average of the five. The handover uses the best scored accepted answer, the earliest prompt on a tie, and starts from that prompt's own question and panel; nothing from the other four prompts is offered. A dive where every prompt was passed has no handover, and a dive move carrying tries is invalid. A historical field-3 result may carry up to three calls on its one prompt. The winning call is the original, and the owner's other calls are removed from the alternatives, so they are never decoys; if fewer than two alternatives remain there is no handover. Linked, timed-ticket, archive, visit, targeted, snapshot, duel and plot contexts are ineligible. Normal local result annotations such as an undefined plot, false plot best, scout map, prior collections and new cards are harmless. An object alone cannot prove entry source, ownership or that a save succeeded.

Ordinary replay validation checks the move and elapsed time. The accepted result must have a pick and match the recorded score. The canonical pick comes from the settled panel, including the original locale. A typo or alias is never used as display copy. The ordinary confirmation path records the confirmed canonical name. A pass has no pick.

The model partitions the whole panel in estimated-hands order into groups of three to five, minimizing the sum of squared spans. It does this before looking up the owner’s group. The other members are the choices. Two seeded shuffles separate owner order from guessing order. Sorting the pair by internal identifier before the second shuffle makes the guess view identical if the two players’ answer roles are reversed for the same seed. There is no storage, networking, time limit, scoring or rematch state.

## Evidence and limits

Run `node --no-warnings --max-old-space-size=256 --test tests/nobody-friend.test.mjs`. On 1 January 2027 all 16 tests passed: the 7 original ones plus dive, stamp and field-3 cases. In each of the four locales, 24 Easy dives mixed answers and passes. At least 20 per locale produced a handover from the expected prompt, with a normal five-prompt average. Each locale also had at least one tie between prompts, resolved to the earlier one, and an all-pass dive with no handover. The field-3 case confirms that a second call taken from the owner's own foil group never reappears as an alternative. `tests/nobody-encore.test.mjs`, `tests/nobody.test.mjs`, `tests/discovery-dive.test.mjs` and `tests/discovery-tries.test.mjs` also passed unchanged.

The figures below come from the original single-prompt legacy suite, which is unchanged, and were not recomputed for dives. The focused suite uses seeds 0 through 11 to cover all 12 current easy prompts, 838 canonical first answers per locale. Every original was eligible. The tests exercise every offered alternative in both directions, both friend choices, ties, rejected input, typo correction, aliases and a confirmed inflection.

| Locale | Owners with 2 / 3 / 4 alternatives | Ordered pairs | Within 5 hands | Equal | Largest gap | Name length |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| English | 438 / 400 / 0 | 2,076 | 1,972 | 410 | 17 | 2–32 |
| Bosnian | 525 / 228 / 85 | 2,074 | 1,980 | 914 | 20 | 3–35 |
| Croatian | 549 / 264 / 25 | 1,990 | 1,890 | 590 | 25 | 3–35 |
| Serbian | 477 / 336 / 25 | 2,062 | 1,966 | 586 | 21 | 2–34 |

Of 8,202 ordered pairs, 7,808 were within five hands. Eight Croatian and four Serbian pairs exceeded 20. An independent minimax calculation found the same worst gaps for contiguous groups of three to five. Even without grouping, the worst second-nearest alternative was 17, 20, 25 and 20 respectively. The extra Serbian point follows from the grouping restriction. A hard cutoff at five would leave some owners without two choices.

A strategy of picking the more common answer, giving half credit for ties, gets exactly 50% when every ordered pair counts equally. With the first offered alternative and private seed 903 plus the prompt seed, the original appeared on the left 435, 421, 412 and 422 times out of 838 in table order. Real choices need not follow that distribution.

Name lengths count Unicode code points. Layout examples include Ox, Saint Vincent and the Grenadines, Čad, Ognjenozemaljska patka parobrodarka, Во and Барски петлић са острва Инаксесибл. Preserve wrapping and avoid truncating distinct names. No screen or device measurements were made in this model test.

## Browser verification

Current instructions, for the five-prompt Oddsea dive. Start `tools/host.mjs`, set GAME_URL to its loopback root with a trailing slash, and run `node --no-warnings tests/nobody-friend-play.mjs`. Chromium and WebKit run one after the other, with a fresh context per language. Every page opens with `?solo=1`, which the host serves without the local-service marker, so the game is an offline guest and no document is rewritten. The route still allows only same-origin GETs and blocks sockets. The old `--before` mode is gone, because the pre-feature export is no longer compatible.

Setup finishes the first-run measure (`size-plus`, `drop`, then `plotNext`) so the journey exists. It then sets the language, Calm (for `nobody-skip`) and large text outside English, and reloads. It reapplies the settings until the reloaded journey shows them, so a late save cannot leave a stale setup. Each guest then plays Play → Nobody → Endless → launch. English runs at 1000×800 with the keyboard. Serbian runs at 320×568 with large text and rotates to 568×234 during the pass, guess and review. Bosnian runs at 390×844 and Croatian in 568×234 short landscape.

On every prompt, `arena-marquee` must be the exact localized question. The test answers through `answer` and `answer-submit`, or `nobody-skip` for a pass. It waits out the reveal guard of about 0.3 s before tapping `nobody-next`, including after the last prompt, and checks that `friend-entry` is absent during play. It types a short listed name with three extra periods when one is accepted outright, otherwise the full listed name. After Results it reads the committed seed from the newest history entry, with `variant: 'dive-2'`, `edition: 'discovery-1'` and Easy. It rebuilds the round with `dealDiscovery`, checks that the five questions are in order, and checks that the saved score is the normal five-prompt average. It also checks that the handover uses the prompt with the best scored answer, earliest on a tie.

The handover checks are the same as for one prompt. The full journey must stay unchanged, with no XP on any Guess mine page. Typed input never appears, and Results stay hidden. On the pass, no answer names and no digits are shown, and in portrait `friend-hidden` is shown. Every offered name comes from the chosen prompt. Both picks have numbered accessible labels, the same styling and stacked geometry, and keep their order when reopened. A correct and a wrong guess each reveal roles and estimated hands. English adds the held Enter across Done, a quick digit after Ready, Escape and focus return.

Each guest plays a fresh dive with one pass, and English also plays one through Play again. Each guest then plays a dive with all five prompts passed, which must score 0 with no entry. Each guest also plays an explicit dive link (`seed=4`, `edition=discovery-1`, `variant=dive-1`), which must finish without an entry. English repeats this exclusion with `dive-2`. English also plays today's Daily, built with `dealDiscovery`, which must finish without an entry. A model-only run of the same answer plans (150 seeds × 2 plans per locale) gave a handover in every case, and the best prompt was not the first in about 72%. The dive checks passed on the local web export in Chromium and WebKit for English, Bosnian, Croatian and Serbian, including the all-pass, link and English Daily exclusions.

Earlier runs, before the dive. They were for the one-prompt legacy handover and do not show that the current script passes.

On 8702, holding Enter on Done returned focus to the entry and then immediately reopened the owner's answer. Reproduced with Chromium seed 837453654 and WebKit seed 2205195826. The test records this as a failure even when it uses Escape to finish the remaining checks.

The final script passed on 8699 with `--before` (entry absent) and on 8703 in strict mode. On 8703 both engines retained Results focus after held Enter. All 10 eligible settlements survived two handovers each with unchanged journey and score. Eight passes, eight linked finishes and two Daily finishes had no entry.

| 8703 engine | EN Play / replay | SR | BS | HR |
| --- | --- | --- | --- | --- |
| Chromium | 2268347745 / 363781637 | 1917424490 | 3639062678 | 1501289754 |
| WebKit | 88162528 / 3881788008 | 2172383975 | 3460501758 | 2461667833 |

These are observed round seeds. Launching them directly would exercise the excluded link path. The evidence covers browser DOM, labels, focus and persisted guest state. It does not establish native screen-reader behavior, physical device privacy, live account handling or human guessing odds.

## In the arena

Build 8704 uses the [sealed letter](secret-letter.md) and the original arena. In portrait, the name of the first player’s answer is removed when the marquee changes to the handover message. The next player must tap Ready to guess. Both answers use the same ivory control with the same sound. Their actual estimates only appear after a guess.

On small landscape screens the title asks for a bluff, so a long name can use the entire left card. The original instruction had been partly below the 234 px edge on a Serbian run. The revised handover, question and estimates fit at 320 × 568 and 568 × 234 in Chromium. The game allows scrolling if the text needs more space.

The strict test passed again on 8704. The two passes through each eligible result are independent and use no extra tickets. The 230 ms input guard applies on each change of turn. Focus returns to the entry on keyboard exit, with repeated activation held off until the key is released.
