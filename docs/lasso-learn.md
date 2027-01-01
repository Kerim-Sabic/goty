# Lasso recall

In untargeted Endless, the empty selection can recall four words from the most recent available near miss. The player chooses what to replace. Drop or Escape clears the draft. Selecting a different group still works immediately. A bundled word makes that attempt unavailable. No word is labelled as the odd one out. A recalled set cannot be submitted unchanged.

## Choice

The test draws hard seeds 1 through 100 per language. Each miss borrows one word from a different category in the same domain. Across consecutive boards within each locale, 203 category appearances repeated from the previous board. Domain overlap models ambiguity, without claiming that the content has multiple solutions. The existing 10,000-board bank check verifies unique solutions.

The model counts selection taps before Pull, excluding rope gestures and the common submission tap. For each board it scripts an immediate revision, a switch to another group, a return after that group and a revision after a second near miss. Optional controls are used only when cheaper.

| Policy | Selection taps over 1,600 decisions | Switching groups |
| --- | ---: | ---: |
| Clear every miss | 6,400 | 4 |
| Keep four automatically on a near miss | 5,200 | 5 |
| Offer only the last pull | 5,600 | 4 |
| Offer latest still available near miss | 5,200 | 4 |

The test also tries every four-word opening on seed 29 in each locale. Of 7,280 combinations, 768 returned the four original words in board order. Each of those near misses still had 48 possible one-word changes and exactly one successful change. The helper never selects that change.

The last policy preserves a player's freedom to switch groups and still return to a hypothesis. The numbers model interaction cost. They do not estimate how often players spot the right replacement.

Run `node --no-warnings --test tests/lasso-learn.test.mjs tests/lasso.test.mjs`. Set GAME_URL to a loopback export and run `node --no-warnings tests/lasso-learn-play.mjs`, adding `--before` for the baseline. Captures go to `.cache/quality/cipher/lasso/<port>/`.
