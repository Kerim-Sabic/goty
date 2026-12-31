# Lasso design log

2026-12-31. Screen `src/Lasso.tsx`, rules `packages/game-core/lasso.ts`, words
`content/lasso/`, art `art/lasso/` built into `assets/lasso/`. Screenshots are
Chromium captures at 390x844 unless named, from an isolated preview of the
screen and, for `live-*`, from the app on `http://localhost:8137/?game=lasso`.

## The idea

Sixteen word tiles lie on sunlit sand. You throw a rope: the rope under the
finger is the team's rendered rope, laid piece by piece along the path over its
own shadow. Lift the finger and the loop closes on the words it went round.
With four roped, **Pull**.

- **Right.** The loops strain, the four tiles are yanked together into the top
  free row, a rope closes round the bundle and the group's name hangs on it as
  a tag (`rope-tightens`, then `good-hit`). The loose words close ranks below.
- **Wrong.** The loops strain and snap: short ends of rope fly off the four
  tiles, they shake, and one of the four ropes in the header twists and goes
  dull (`rope-breaks`). Three of four right says so: "So close!".
- **Out of rope.** The remaining groups are laid open one by one, then Continue.

Art: `sand.webp` is a Cycles render (`art/lasso/sand.py`, Blender 5.2, OptiX).
`strand.webp` is a round cut of `assets/games/rope.webp`; `ring.webp` (one tile)
and `band.webp` (a bundle) are that piece stamped round a plate by
`art/lasso/build.py`, the same way the screen draws the live rope. Nothing is
drawn by hand, vector or generated. The header ropes and the Pull button use
`games/rope`.

## Decisions

| Decision | Why |
|---|---|
| Pull is a button, not automatic at four | A wrong pull costs a rope and 5 points, so the player commits on purpose. It is also the tap and keyboard path. |
| A stroke adds to the ropes, a tap toggles one word | Four scattered words rarely fit one loop. Circle them one or two at a time, or tap. |
| A loop ropes what it goes round; a stroke that goes round nothing ropes what it runs across | Both "circle it" and "swipe through it" do what the hand meant. A stroke counts as a loop when it ends near where it began. |
| A rope holds four: a fifth word, or a stroke that would make more than four, is refused at no cost | Clear state, and never more than four loops on screen. |
| The same wrong four again costs nothing | The plugin refuses repeats; the screen says "You already tried those four." |
| A timed win hands itself to the shell 1.3 s after the last pull, with no button | The shell's clock decides the speed points and runs until `finish`. A fixed, equal pause shows the bundle without costing anyone more. The "worth now" chip already counts that pause, so the number shown is the number scored. A loss or an untimed round waits for Continue. |
| Calm removes the clock only in endless practice | Daily, duel and war rounds are always timed by the plugin, so nobody gains speed points by a setting. With calm on, the bar is hidden. |
| Words are sized from measured letter widths | Every word fits its tile at 15 px or more on a 360 px phone without measuring on the device. Large text grows words where there is room. |
| Core React Native only: PanResponder, Animated, Image | No new dependencies. The rope redraws alone; finished runs of rope pieces are never touched again while drawing. |
| Rope and flying pieces live in a clipped layer that holds nothing focusable; idle loops are exactly tile-sized | Nothing can scroll the screen (the cause of the old Lockpick header cut). |
| On the web, `touchmove` on the sand is ours | Otherwise the browser ends a quick stroke in a fling and swallows the next tap. |

Score: 20 a group, minus 5 a mistake, plus up to 20 for speed once all four are
bundled (all of it to 30 s, none from 120 s), four mistakes end the round.

## Checked

- `node --test tests/lasso.test.mjs`: tests 6, pass 6, fail 0. 10,000 boards
  over four languages, each with exactly four category sets among all 1,820
  ways to pick four words; solved, validated, and 40 kinds of bad input refused.
- `npx tsc --noEmit`: exit 0. `node content/lasso/build.mjs --check`: matches.
  `python art/lasso/build.py`: five assets, 162 KB together.
- Played in Chromium with touch events: win with taps, loops and a swipe
  (finish valid, score 90 after two mistakes), loss (score 0, Continue), repeat,
  one away, fifth word, loop round six, loop on bare sand, a rope that runs out.
- en, bs, hr at 360x740, sr in Cyrillic: full rounds, valid, score 95.
- 360x740 in normal and large text over 15 boards, goal chip with large text,
  desktop 1366x768: nothing outside the screen, nothing scrolls, every word on
  one line at 15 px or more (39 fit checks, 0 failed).
- Calm: no clock, worth stays 100 after 33 s, win waits for Continue, score 100.
  Reduced motion: no running animation 120 ms after a pull.
- Slow round: worth 100 at 28 s, 99 at 34 s, 96 at 47 s; shown 95, shell 95.
- Desktop: mouse loop and mouse drag rope words; Tab reaches the words, Enter
  or Space ropes one, Enter pulls four, Escape drops them.
- In the app as wired: en 390x844 win stored 100, sr daily 360x740 stored 100,
  hr loss stored 0.
- Metro bundles the screen for `ios` and `android` (HTTP 200).

## Not checked

Not run on an iPhone or Android device, only bundled. Touch was synthetic, not
a real finger. Sounds were not heard. No screen reader was used: labels, the
live status line and the tap path are in place but untested with one.

## Screenshots

`01-start` · `02-drawing` · `03-roped` · `04-yank` · `05-bundle` · `06-snap` ·
`07-last-group` · `08-won` · `09-lost` · `10-hr-360x740` · `11-sr-won` ·
`12-sr-large-360x740` · `13-sr-goal-large-360x740` · `14-calm-won` ·
`15-desktop` · `16-rope-runs-out` · `17-live-sr-360x740`
