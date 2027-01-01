# What a hand means in Nobody Said That

A hand is an estimate for one answer. The audience of 100 is simulated. Each answer has a separate estimate, so adding the values across the list does not give a headcount. The reveal and Atlas now mark the estimates in English, Bosnian, Croatian and Serbian. The explanation shows whether any earlier answers were included.

## Calculation and limits

The [game rules](../packages/game-core/nobody.ts) round `100 × (200 × prior + matches) / (200 + sample)` once per answer. The starting value uses Wikipedia readership with English or neutral fallbacks. One match adds one to the numerator and to the sample. Each question awards 100 minus the displayed number, with zero for a pass. Round score is the rounded mean. This change leaves the formula and published answer sets alone.

The [server](../server/engine.ts) fixes the cutoff at the start of the ticket's UTC day. A duel uses its own original cutoff. The [store](../server/store.ts) counts the first matched answer per account, prompt and language and freezes the earlier totals on first read. The [registry](../server/registry.ts) passes the prompt and answer IDs into the observation. A private round without counts uses the starting estimate alone. Even at the same cutoff, different languages can give different results.

The sample counts accounts, which can include guests. It cannot establish the number of distinct people. A small per-answer total can reveal a single response to a rare prompt. The checks here cover the counting path. Pending answers, disputes and account data have separate storage paths.

## Reproduce

```powershell
node --no-warnings --test tests/hand-estimates.test.mjs tests/nobody.test.mjs
$env:GAME_URL='http://127.0.0.1:8542/'
node --no-warnings tests/hand-estimates-play.mjs
node --no-warnings tests/nobody-room.mjs --strict
```

On 1 January 2027 the 14 unit checks passed. Before adding observations, the sum across a prompt ranged from 505 to 12,104 hands. Of 2,712 answers, 2,516 differed in at least one language. The sample-size test deals a real question and asserts the sample and score at 1, 3, 7, 199 and 201 prior answers.

The browser test serves the actual export and routes guest gameplay to the in-process game server. It inserts seven fixture observations one millisecond before the cutoff, one at the boundary and one in another language. Only seven contribute. Chromium and WebKit each played a five-question Daily in every language, read the sample and date, matched the score to server settlement and opened the earned Atlas card. The 24 [short-screen checks](nobody-room.md) exercise the zero-sample view. The collection regression on 8541 also verified existing saves survive search and reload. No external player data, live database or native devices were used.
