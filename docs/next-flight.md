# Next flight

Private geography practice. Given a named origin and destination, choose one of two anonymous landing positions. Review both cities before continuing from the requested destination, even after a miss. Stop at three legs or when no fresh pair remains. Every city used as a marker, including a wrong choice, is excluded from later marker pairs.

## Local integration

Import from `packages/game-core/nextFlight.ts`. Keep the original frozen objects in memory. JSON omits their symbol-keyed closures and cannot resume a trip.

- `startFlight(seed,locale)` starts standalone. Pass a revealed city's QID as the third argument to start there. Use a fresh safe integer practice seed. Unknown IDs, invalid seeds and unsupported locales throw.
- `FlightLeg` exposes `leg` (1–3), `origin` (name, lat, lon), `target` (localized name), and two `markers` (x east, y down in globe radii). Center at the origin with zoom 1. Keep the order for both rendering and input.
- `reviewFlight(leg,choice)` accepts 0 or 1. Show the two `landings` in marker order, with localized names, coordinates, rounded km and initial true bearings clockwise from north in degrees. Compare `choice` with `correct`, both indices. For whole-degree display use `Math.round(bearing) % 360`. Courses describe departure only.
- `retryFlight(review)` returns the same question. `nextFlight(review)` advances only if `hasNext`, otherwise returns null. Leg count is an ordinal, not a promise of three flights.

The caller handles opt-in, one commitment per prompt and separation from ordinary tickets. Keep practice seeds and review data out of pre-choice labels. The model has no storage, score, timer, reward or network. A local deterministic exercise provides no secrecy against code inspection. The original Touchdown generator, scoring and memory retry remain independent.

## Geometry and checks

Use shipped city coordinates and `greatCircleKm`. Require z ≥ 0.5, projected radius ≥ 0.28, range ratio ≤ 1.35, initial course separation ≥ 50° and projected separation ≥ 0.32 globe radii. Choose a qualifying pair uniformly, then draw the named target and display order separately. At 320×568 the original globe radius is 141.96 px. Centers stay at least 45.42 px apart, 39.74 px from the origin and 19 px inside the disc. A 44 px hit square fits the available canvas. Smaller views can use separate A/B buttons. This is geometry evidence only.

Run `node --no-warnings --test --test-concurrency=1 tests/next-flight.test.mjs tests/touchdown.test.mjs tests/landing-lesson.test.mjs`. All 13 tests passed. Each explicit origin was exercised across en, bs, hr and sr with identical geometry and continuation after either choice.

Standalone seeds 0–5999 yielded 61 one-leg, 231 two-leg and 5,708 three-leg trips. Independent range and course checks found no available pair at any early stop. All 96 cities appeared as first origins and as first targets, with 3,402 distinct first origin and unordered pair combinations. The closest sampled centers were 45.83 px apart. There were 478 legs starting at absolute latitude ≥60° and 5,663 with at least one landing across longitude zero. Near-pole and ±180° tests use synthetic control points, since the real catalogue has no ±180° crossing within the allowed range.

First-leg hits out of 6,000 were 2,970 for marker A, 2,944 and 3,080 for two low seed bits, 3,024 for nearer, 2,999 for farther east on screen, 3,022 for higher on screen and 2,962 for earlier English name. These simple strategies are diagnostics only. Sparse origins can repeat a pair across trips. Human learning, native layouts and live play were outside this check.

## Browser regression

Set GAME_URL to a numeric loopback HTTP root with trailing slash. Run `node --no-warnings tests/next-flight-play.mjs` for the full exercise, `--results-only` for the distance check alone, or `--before` on 8671 to assert the earlier verdict. Each run uses fresh guests, serially in Chromium then WebKit. Cases are English 1000×800, Serbian 320×568, Croatian 568×234 and Bosnian 390×844. All use reduced motion and the three smaller views request large text. The test suppresses the local service advertisement and allows only static same-origin GETs.

Win the opening puzzle. In ordinary Endless, steer near the opposite side of Earth with arrows and drop. Revisit the same approach and tap close to the destination, then continue. Recover the first move from the saved ordinary seed and observed six-degree increments, allowing for longitude wrap. Compare both the zero score and the first rounded distance. On 8671 all eight results used the wind message. On 8675 all eight showed the original distance, including Serbian Lisbon in WebKit at 19,920 km after a 33 km retry.

The full run also enters practice before earning a city, commits with Enter and backs out. It returns after collecting a city, playing ordinary Touchdown twice in English to check atlas order. Without reading the drill seed, match both visual pin centers to the cities revealed after commitment. Check names, localized selection and answer, readable distances, zero-padded courses, accessible row labels, retry with the opposite choice, the next origin and whether any unused pair remains. Check the complete stored journey at review and exit. The question uses a fresh random practice seed, so paths vary. The small timing allowances cover the UI's duplicate-activation guards.

On 8677 the full run passed eight guests. Ten ordinary results retained zero and the original distance. Chromium English collected Paris then Lisbon and started in Lisbon. WebKit English received Cape Town twice. The full trips lasted 3/3/2/3 legs in Chromium and 3/1/3/3 in WebKit (en/sr/hr/bs). All 42 reviews matched both destination rows and retained the globe bounds. Both shorter routes had exhausted valid pairs. The Serbian guest rotated on a question and review, the Croatian guest on both first-leg reviews. Saved journeys matched after every reviewed choice and exit. Keyboard coverage includes Enter, A/B, 1/2 and Escape, with touch coverage on pin A and button B. This does not measure native assistive technology or network play.

One earlier 8676 WebKit Croatian run applied only part of a rapid unfocused arrow sequence immediately after loading. The first distance still matched the actual movement. The final run focuses a globe control before steering, and logged no missed moves. The cause of the earlier discrepancy remains unverified.

### Travel between cities

On Fly on, the globe turns for 510 ms along the great circle just reviewed. The view pulls back up to 8.5 percent and settles over the intended destination, even if the previous choice was wrong. Choice buttons and shortcuts wait for arrival. A keyboard player recovers focus on A. Retry keeps the same view. Calm and reduced motion skip the crossing.

The animated export on 8678 passed all eight journeys again. A second capture on 8679 sampled 390×844 EN, 320×568 SR, 568×234 BS and 1280×800 HR. Pins left the scene during the turn and returned with enabled controls 516–527 ms later. All four views fit before, during review and at the next question. These are browser observations.
