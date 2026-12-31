# Getting the result after a disconnect

A player on a 320 px screen lost the last response and reloaded. Before the fix, the only choices were new matches or practice. The revised lobby offers the completed battle alongside the two ways to play again.

| Before | Same interruption after the change |
| --- | --- |
| ![No result in the previous lobby](before.png) | ![The button labelled Резултат битке opens the last result](after.png) |

## Opposite sides of one match

The WebKit player lost the first request to reopen the result as well. Retry recovered the same match. Each side sees its own wall first. All ten seats were present. Continue cleared only the current player’s result link.

| Losing side · Serbian | Winning side · English |
| --- | --- |
| ![Defender sees 0 to 62](review.png) | ![Rival sees 62 to 0](victory.png) |

[Reproduce the three journeys](../../docs/siege-return.md). Two players used the actual lobby and battle UI on a local host. Eight scripted guests occupied the other seats. Public Siege has no personal payout.
