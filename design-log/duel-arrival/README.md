# Reopening a live duel

The mobile WebKit test held the recent-match response until a player had pressed Join. The request then completed before the finger lifted. In the first build the list moved Join upwards by 60.19 px at 320 px and 71.03 px at 390 px. The release landed on Friends and sent no join request. The fonts were already loaded.

The revised lobby adds recent matches below fixed gaps. Join stayed at the same coordinates in both profiles. The saved answer was still there. A further six compact WebKit runs recovered the original live seat, progress and score.

| During press | After the list arrives |
|---|---|
| ![Earlier press](before-press.png) | ![Earlier release after the control moved](before-release.png) |
| ![Current press](press.png) | ![Current release with the Join control stationary](release.png) |

Invitation codes are masked. [Reproduce the input timing](../../docs/duel-arrival.md) or [run the entire interruption journey](../../docs/duel-return.md).
