# Lockpick with two thumbs

A held letter used to prevent a second finger from erasing or submitting. Chromium reported both touch events at the button. On the revised keypad the single held letter is gone after one Erase.

| Chromium, large Serbian | Before · 8494 | After · 8509 |
| --- | --- | --- |
| Hold Љ, then erase | ![Letter stayed](held-before.png) | ![Drums cleared](held-after.png) |
| 568 × 234 window | ![Action row below the fold](short-before.png) | ![Action row in reach](short-after.png) |

[Enter one word in WebKit](four-word.png) · [Review the four locks in Chromium](four-feedback.png) · [Finish in WebKit](four-solved.png). These are real browser sessions with a fixed local puzzle. Each stage shown comes from its own engine's run. [Reproduce the controls, limits and test coverage](../../docs/lockpick-ergonomics.md).
