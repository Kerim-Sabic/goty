# Cluefall · What am I?

[Try the arcade riddle on the local build](http://127.0.0.1:8724/?lab=cluefall&seed=0&locale=en). The player sees four objects. One talks. The first clue is worth 100 points. Choose a picture or ask for another clue and play for 70, then 40. A miss gives zero. The review names the answer and explains a detail in the illustration.

| Opening | After the second clue |
| --- | --- |
| ![Four original objects including the cabinet](en-regular.png) | ![Selecting the arcade cabinet earns 70](en-rotated-back.png) |

![The same question rotated before answering](en-rotated.png)

Three answers make a set. Starting a new set clears points and continues through the deck. All 14 objects get a turn before any repeats. The same picture cannot be both the last riddle of one deck and the first of the next. A reload with a seed restarts the exercise.

## What changed during play

A test that remembered each group of pictures could identify the correct answer in every original deal. The revised deck uses four different assignments. Each picture leads in each of its four panels once over four passes. The same test now succeeds in 880 of 3,584 deals. The first clues themselves are still learnable.

| Serbian · large text | Bosnian · missed choice | Croatian · third object set |
| --- | --- | --- |
| ![Two-line Serbian labels inside the cards](sr-first.png) | ![The correct picture and a mistaken choice have different marks](bs-review-3.png) | ![Landscape puzzle with the hiking pack](hr-backpack.png) |

Above are untouched Chromium captures. [Browser evidence and limitations](../../docs/cluefall-play.md) cover both engines. Use 1–4 for pictures, H for another clue, Enter to continue after answering and Escape to leave. The exercise runs on loopback web builds only. Nothing is added to the main menu, ranked scores, rewards or the player's save.
