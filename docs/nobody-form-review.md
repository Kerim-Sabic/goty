# Nobody answer review · 1 January 2027

**Verdict** — The earlier positive-only study missed unrelated words that become grammatical forms after folding. Version 2027-01-01.2 of `packages/game-core/nobodyForms.ts` preserves an English article boundary, excludes element symbols from derivation and derives Bosnian, Croatian and Serbian forms from the three localized names only. Untagged aliases mix languages. This costs coverage for forms of local aliases absent from the canonical names. Exact alias matching is unchanged. No judge, server, score, replay or UI edits.

## Independent inputs

The first names in Anna Magnani, Anne Bancroft and Rami Malek come from `content/nobody/prompts.json`. On the earlier 8592 export, confirming Anna on elements gave sodium (+21), Anne gave neon (+35), Rami on zodiac animals gave Koza (+25 in Bosnian), and Рами gave Коза (+71 in Serbian Calm). The helper joined “an” with Na or Ne and pluralized the English alias Ram. An additional probe Andy offered dysprosium via Dy (+83 by prior). The core matcher already rejected Andy. An unrelated country input “anus” offered United States via US. “Anakra” exposed both Accra and Ankara because “an Akra” folded to the same string.

On 8594, 11 Chromium touch cases at 320 × 568 with large text passed. Anna, Andy, an Dy, Rami, pani and Рами produced ordinary misses. Anakra credited Ankara (+37) under the existing typo rule. “a fork” still gave Fork. The day variant only changes presentation. Editing zmaja cost two seconds in timed Bosnian and Croatian play. After a new offer at 18.1 seconds elapsed, Croatian timed out for zero. Serbian Calm allowed Змај after 35 seconds without a penalty. Clock offsets were scripted in isolated local guest contexts.

The real zmaja conflict still asks the player to choose dragon or snake. In all four modes, only the chosen name contributed a server observation in the registry test. The unconfirmed raw text would still match snake. Separated phrases such as “a lute” can likewise produce a two-way choice. This can expose a second answer before commitment. Review competitive presentation separately if that is undesirable. The current helper does not select by score or read counts.

## Checks

- `$env:NOBODY_REVIEW_URL='http://127.0.0.1:8594/'; node --no-warnings tests/nobody-form-review.test.mjs` passed five tests. Omit the environment variable for the four offline tests. All 118 element symbols × six article variants gave no new offers. Confirmed answers validated at 0 and 19,999 ms and failed at 20,000 ms, when a pass remains legal. The server elapsed floor is separately 250 ms per non-null answer.
- With 200 synthetic prior observations of the confirmed answer, duplicates and a cutoff-time observation excluded, Knife moved from 7 to 4, Njemačka from 9 to 5 in both Bosnian and Croatian, and Немачка from 13 to 6. Offers stayed identical. The unrecorded guest path uses priors.
- `node --no-warnings tests/nobody-forms.test.mjs` passed all seven existing tests. `node --no-warnings tests/nobody-forms-study.mjs` reproduced the earlier authored-name totals below. Those cases derive from the generator itself and cannot estimate a real-world false-positive rate.

| Locale | Forms | Right including original accepts | Choices | Wrong | Rejected |
|---|---:|---:|---:|---:|---:|
| en |4036|4025|7|0|4|
| bs |1623|1619|1|0|3|
| hr |1614|1610|1|0|3|
| sr |1649|1643|1|0|5|

For future expansion, tag aliases by language before deriving extra local forms. The current rulings file is empty. If locale-specific rulings appear, key the form cache by individual locale to keep approval and collision checks separate. No live crowd observations or hosted rooms were used.
