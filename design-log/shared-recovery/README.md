# Interrupted shared play

WebKit at 320 × 568 with Serbian large text, 31 December 2026. Separate loopback guests played each match. Each pair shows the same type of interaction. Scores and artwork can differ across deals.

## An answer survives reloading

| Earlier private room | Reopened room |
| --- | --- |
| ![The interrupted player has to guess again](room-before.png) | ![The original answer is available to retry](room-recovered.png) |

After a failed request the original game reset to its starting size. The new screen offers the saved answer. The host still decides whether the player has finished. In [twelve room cases](../../docs/room-return.md) an already accepted answer never needed a second submission after rejoining.

## Live race

| Confirmation after reload | Final standings |
| --- | --- |
| ![Serbian check and later actions](live-check.png) | ![Both scores with their official times](live-result.png) |

A rival who finished first remained on the same board while the other player recovered the original guess. [Ten matches](../../docs/duel-return.md) covered live and asynchronous races. Time continues to run until the host receives a player's first valid submission.

## Capture during a connection interruption

| Earlier warning | Revised warning |
| --- | --- |
| ![The connection notice obscures resource counts](resources-before.png) | ![The notice fits between the arrows, with all three counters clear](resources-after.png) |

Both captures show a successful attack while the next map read was interrupted. The title returns when the player dismisses the warning. [Four War checks](../../docs/war-return.md) confirmed the banner, scout, history entry and actual territory on the host. These are browser captures. Native device and live service checks remain open.
