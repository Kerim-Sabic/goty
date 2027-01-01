# Fresh local Endless spacing

In Play, fresh local easy Lasso and Perfect launches use `createEndlessSpacing()` from `packages/game-core/endlessSpacing.ts`. Each game, language and Calm setting has its own in-memory queue. The first start retains the ordinary seed. Each subsequent batch takes the next launch seed and three unsigned draws from the core RNG seeded with it. The next three starts consume the queue. Starts count even when abandoned. Remounting clears the queues. There is no persistent history change.

For each of 24 orders, count shared Lasso category IDs or identical unordered Perfect craft triples at distances one, two and three, weighted 4, 2 and 1. Include the previous three boards across batch boundaries. Lowest total wins with original order first on ties. No seed rerolls, answers, score, elapsed time or player performance enter that choice. A full batch has exactly the original four candidates, including any duplicates. Players stopping mid-batch can see a different subset. This does not ensure uniform difficulty in every short session.

The Play handler opts in after the connected branch returns. Other entry points retain ordinary behavior including Results replay, direct URLs, story, map, parties, paid archives and tutorial. Daily retains its own seed. No lookup on resume or score. The emitted seed travels on the original ticket format. The queue cannot reconstruct a prior session and is unnecessary for replay.

## Evidence · 1 January 2027

`node --max-old-space-size=384 --no-warnings tests/endless-spacing.mjs`

8,208 launches across 16 independent lanes. Each row covers 2,048 transitions across four locales. Each cell gives **independent fresh seeds / identical batch before ordering / ordered**. A hit means at least one overlap. Cost counts all overlaps, including multiple shared categories.

| Game | Adjacent hits | Any of last three | Weighted cost |
|---|---:|---:|---:|
| Lasso |907 / 835 / 355|1678 / 1686 / 1610|7475 / 7373 / 5010|
| Lasso Calm |912 / 873 / 315|1656 / 1655 / 1589|7580 / 7369 / 4831|
| Perfect |194 / 214 / 29|537 / 563 / 386|1380 / 1460 / 647|
| Perfect Calm |501 / 495 / 163|1174 / 1185 / 1090|3521 / 3503 / 2326|

The largest benefit is immediate variety. Lasso frequently shares a category within three rounds even after ordering. An independent exhaustive check verified every order and candidate multiset across 2,048 batches. 1,024 solved rounds replayed with serialized moves, regenerated seeds and unchanged 100-point scores. Node refill time in one run measured 0.092 ms median, 0.226 ms p95 and 2.994 ms maximum. Device performance was not measured.

`$env:GAME_URL='http://127.0.0.1:8591/'; node --max-old-space-size=384 --no-warnings tests/endless-spacing-play.mjs`

Chromium touch guest, fixed clock, normal launch buttons through introductory Scale and the Play dock. Nine Lasso Endless boards with an interleaved Daily matched all 160 displayed tile labels. Nine Perfect openings matched the expected craft, six differing from ordinary fresh starts. No quit awards or page errors. This checks the integrated local route. Connected and paid paths were inspected in source only.
