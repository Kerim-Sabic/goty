# Touchdown · From memory

After a miss in untargeted Endless, **Practice** gives one local attempt. Continue remains available on the original reveal. The globe returns to its issued approach and zoom. The old landing is a rose ring, matching the key beside the first distance. It disappears on the far side. The flag and route return only after landing. The comparison shows both distances, the change in whole kilometres and the first score. Back inside practice restores the first reveal.

Only Continue submits, using the original latitude and longitude. Practice creates no ticket, save, XP, scout, card or leaderboard entry. The normal round clock and ticket expiry still run until Continue. Daily, duel, war, targeted, archive and visit rounds skip the lesson. So do scores of 100.

## Why this camera

The existing core dealt 750 seeds per difficulty. Each board used the untouched starting position and three more misses at 100–700, 900–5,000 and 10,300–15,000 km. For each retry, a model remembered the city with a 5 px pointing error on a 106.47 px globe radius. Unreachable taps kept the first pin. An independent shortcut reflected that pin through the centre without looking at any geography.

| View | City in reach on retry | Perfect by reflection | Closer with pointing error | Mean miss |
| --- | ---: | ---: | ---: | ---: |
| Original reveal only | — | — | — | 5,020 km |
| Keep the reveal midpoint | 9,000 | 9,000 | 9,000 | 184 km |
| Centre on the first pin | 6,750 | 0 | 5,978 | 3,411 km |
| Restore the issued approach | 9,000 | 0 | 8,025 | 356 km |

The midpoint gives away the solution by symmetry. The first pin can leave the city behind the globe. The issued approach preserves familiar landmarks and asks the player to place the city again.

On 2,250 further deals of cities seen earlier, remembering the practice pin geographically averaged 73.94 points. Repeating its screen offset averaged 14.65 and leaving the camera untouched averaged 9.84. Both tap models used the same errors. This tests geometry and scoring. Human learning and retention remain unmeasured.

## Reproduce

Run sequentially on local guest hosts, substituting the numeric port for another build.

```sh
node --no-warnings --test tests/landing-lesson.test.mjs tests/touchdown.test.mjs
node --no-warnings tests/landing-lesson-play.mjs 8577 --before
node --no-warnings tests/landing-lesson-play.mjs 8585
node --no-warnings tests/landing-lesson-play.mjs 8585 --webkit
```

Chromium baseline passed 9/9. On 8585, Chromium and WebKit passed 9/9 each. Each run includes one fresh connected guest through onboarding, Calm, Play and Results. The host received one original move, with one history entry and the expected XP and scout. Eight separate challenge links use local GETs with the handshake blocked. They cover four languages, short and rotated views, near and hidden pins, closer, farther, equal, Back and the absence of practice in three competitive modes.

Evidence lives in `.cache/quality/nabke/landing/<port>/<engine>/` with `-before` appended for baseline. See `summary.json`, `rotate-memory.png`, `far-memory.png` and `guest-comparison.png`. These checks use browser emulation and local guest settlement. Native devices and live ranking services are outside the test.
