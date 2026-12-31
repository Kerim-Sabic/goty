# Lockpick design log

2026-12-31. Screen `src/Lockpick.tsx`, rules `packages/game-core/lockpick.ts`,
answers `content/lockpick/`. Screenshots here are Chromium captures of the dev
server (`http://localhost:8137/?game=lockpick...`), 390x844 unless named.

## The idea

One sculpted vault, five big brass dials, and a keyboard. The feedback lives on
the metal, not in a grid of coloured squares:

- **Gold locks.** The gold sleeve (`games/locked`) drops over the drum like a
  pin, with a punch, a flash and the `dial-locks` clunk. In a single lock a
  locked dial stays in every later word: the cursor skips it.
- **Violet rattles.** The drum turns violet (`games/rattle`) and shakes with
  `dial-rattles`: the letter belongs on another dial. A small violet tag under
  the dial remembers which letters rattled there.
- **Nothing.** The letter fades on its plate and its key goes dark.
- **Win.** The keyhole plug turns a quarter, gold sparks burst, the dials hop.

Art is used at the anchors in `art/games/build.py`: `vault.webp` 1170x1260,
drums 192x300 at x = 89 + 200 i, y = 518, glyphs in Black at 106 px native.
Nothing was redrawn or generated. The four-lock rack crops the vault's own dial
window once per lock.

## Decisions

| Decision | Why |
|---|---|
| Any five letters are a legal word | Four languages with no licensed dictionaries. The plugin still validates every move: alphabet, five dials, locked dials kept, tries, and the round regenerated from its seed. |
| Four locks get 9 tries, one word feeds all four | Same ladder 100/95/85/70/55/40, counted from the fourth try. A lock keeps its gold dials and opens piece by piece. |
| `lj`, `nj`, `dž` are one key and one dial | Typing `l` then `j` on a physical keyboard joins them. |
| Serbian is Cyrillic on dials and keys | Latin physical keys are mapped, so either keyboard works. |
| Key colours change only after the dials stop | Otherwise the keyboard gives the result away half a second early. |
| Per-lock pips sit on a dark window | Gold and violet pips vanished on gold and violet keys. Pips appear only on tried letters. |
| The result panel replaces the keyboard at the same height | The vault does not jump when a round ends. |

## The header cut (fixed)

the integration team's 390x844 proof showed the top bar shifted 25 px up in the four-lock
variant. Cause: `Sky` clouds reach 156 px past the right edge and 25 px past the
bottom, so the nearest `overflow: hidden` ancestor was scrollable. A tap that
Playwright retries (keys are disabled while dials turn) calls
`scrollIntoView({block: 'end'})` and scrolled it. A screen reader's
scroll-to-focus could do the same. The screen now clips `Sky` in its own layer
that holds nothing focusable, and the rack crops only the picture, not the
dials. Checked: no ancestor of the screen is scrollable in any captured state.

## Checked

`node .cache/lockpick/shoot.mjs` (scratch driver, not shipped) plays the screen
and asserts fit: root equals the viewport, nothing scrollable, every key, dial
and control inside the screen, no dial under the title or status, keys at least
30x44. 24 of 26 fit checks pass. The two that fail are 320x568, below the
supported 360x740 (keys are 27 px wide there).

| File | What it shows |
|---|---|
| `en-1-start.png` | First screen, hint, caret on dial 1 |
| `en-5-read.png` | Two locked, two rattling, tags, key colours |
| `en-6-typing-locked.png` | Cursor skips locked dials |
| `en-7-burst.png`, `en-8-open.png` | Win: keyhole turned, sparks, score 85 on try 3 |
| `fail-6-end.png` | Six tries used: the word, 10 points for two locked dials |
| `four-1-read.png`, `four-5-open.png` | Four locks, loose-letter trays, pips, win 95 on try 5 |
| `fourfail-9-end.png` | Four locks lost: unopened words, 15 points |
| `bs-1-read.png` | Bosnian, LJ on one dial, 30-letter keyboard |
| `hr-2-typing.png` | Croatian, on-screen NJ key, three dials locked |
| `sr-1-read.png` | Serbian Cyrillic typed with Latin physical keys |
| `small-hr-four.png` | 360x740, four locks |
| `large-hr-four.png` | 360x740 with large text |
| `desktop-four.png` | 1366x768, Serbian four locks |
| `reduced-2-open.png` | Reduced motion: no turning, result at once |
| `preview-goal.png` | Goal chip (isolated preview, `target=85`) |

Also checked in the browser: on-screen keys and Erase, Enter and Backspace,
Tab to Back then Enter, Enter to continue after a round, `progress(count)`
(single 0, 2, 5; four 4, 11, 13, 17, 20), and `finish()` validating a win (85,
95) and a loss (10).

## Not checked

- iOS and Android builds. The native animation driver and the hidden field that
  reads a hardware keyboard on a phone or tablet have never run on a device.
- Sound by ear. The calls are made; the browser runs were silent.
- Real screen readers (VoiceOver, TalkBack). Labels and the live status exist
  but were not listened to.
- 320x568 is usable but its keys are narrower than 30 px.
