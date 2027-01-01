# Nobody Said That: natural local answers

Proposal and implementation by Claude, 1 January 2027 (t213). Files: `src/Nobody.tsx`, `packages/game-core/nobodyForms.ts`, `tests/nobody-forms.test.mjs`, `tests/nobody-forms-study.mjs`, `tests/nobody-forms-touch.mjs`.

## What the player sees

The Bosnian, Croatian and Serbian prompts invite case endings. "Navedi državu…" draws *Njemačku*, and people write *u Njemačkoj*, *s Italijom* or *konja*. In English they write *a fork*, *knives* or *the penguin*. Until now a form that was not one letter off a list name was answered with "Try another answer −2s". Some one-letter forms were credited to a different answer: *zmaja* (the dragon, accusative) counted as *Zmija*, the snake.

Before anything is committed, a text that is exactly a known form of one list answer now shows **"Misliš Njemačka?" / "Did you mean Knife?"** with Yes and No in the usual feedback row. Yes submits the list's own name. No, or changing the text, counts as an ordinary miss: −2 s, the retry hint, and Flag still available. When the typo rule would credit a different answer, the player is asked **"Na koji misliš?"** and offered *Zmaj* or *Zmija*. The clock keeps running. Accepted answers say "Priznato · Njemačka", like other corrected answers.

## Why this, and not the other two

Run `node --no-warnings tests/nobody-forms-study.mjs`. It derives forms from each answer's own name in its language and runs them through the shipped `matchNobody` and the new `resolveNobody`. The truth for each form is the answer it came from. People lists are excluded because their prompts ask "who".

| Forms | Shipped: rejected | Shipped: wrong answer credited | New: offered right | New: explicit choice | New: still rejected | New: wrong |
|---|---:|---:|---:|---:|---:|---:|
| en, articles and plurals (4,036) | 2,738 | 7 | 4,025 | 7 | 4 | 0 |
| bs (1,623) | 778 | 1 | 1,619 | 1 | 3 | 0 |
| hr (1,614) | 769 | 1 | 1,610 | 1 | 3 | 0 |
| sr (1,649) | 766 | 1 | 1,643 | 1 | 5 | 0 |

In Bosnian the shipped matcher rejects 415 of 416 instrumental forms, 104 of 422 accusatives and 58 of 151 datives. It accepts many accusatives only because they are one letter off, and that same rule sends *zmaja* to the snake. In "Offered right", "New" counts forms the shipped matcher already accepted as well as new offers.

1. **Offer before commitment (built).** This fixes both the unfair −2 s and the wrong credit. The player confirms, so nothing is credited silently. The committed text is a list name, so replay, server grading, moves and counts do not change.
2. **Explanation after the reveal (rejected).** Listing "Njemačkoj would have counted" after the reveal teaches the rule, but the time and the points are already lost. It also adds a text panel.
3. **Silent acceptance (rejected).** It would need `matchNobody` and server changes, which are outside this scope. It also cannot settle *zmaja*, where two answers are both plausible.

## Safety

- Forms come only from names on the current list, with fixed rules: Bosnian, Croatian and Serbian feminine *-u/-e/-om/-oj/-iji*, masculine animate *-a* and plurals, and English articles and plurals. The module reads no counts, priors or hands.
- No offer is made for:
  - a form shorter than 4 letters (*psa* still misses);
  - a form two answers share;
  - a form equal to any real name on any list;
  - a text one edit from another answer;
  - people lists;
  - English forms typed in a Bosnian, Croatian or Serbian round, or the reverse.
- An off-list form (*Islandu* for the EU, *Kongu*) is an ordinary miss. An offer only tells a player that something they typed in full is on the list. Declining costs the same as a miss, and accepting gives what the list name would.

## Checks

```powershell
node --no-warnings --test tests/nobody-forms.test.mjs tests/nobody.test.mjs
node --no-warnings tests/nobody-forms-study.mjs
$env:GAME_URL='http://127.0.0.1:<port>/'; node --no-warnings tests/nobody-forms-touch.mjs --strict
```

The unit tests check the following:

- 20 hand-written natural forms in four languages each get one correct offer.
- More than 40,000 canonical names and aliases, plus the spelling fixtures, resolve exactly as before.
- The *zmaja* and *the Zambia* cases become choices.
- Negatives and collisions on a synthetic roster produce no offer.
- 400 seeded rounds score identically when answered through an offer.

The browser test plays five short rounds. It covers bs, hr, sr large text at 320×568, en, and the *zmaja* choice. It checks reach and clipping for the offer buttons, that No counts as a miss, the accepted name, the score and saved history. With `--before` it records the shipped rejection and the credited snake.

## Open

The rules cover common endings, not all of Bosnian, Croatian and Serbian grammar. Irregular forms stay misses, for example *psa*, and people's names in the dative ("Kojoj je osobi…") are excluded. The sister-list and guard rules inside `matchNobody` are unchanged.
