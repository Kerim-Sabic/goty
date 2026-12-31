# Live Scale invitation after Later

Run from the project root in PowerShell with the packaged exports available.

```powershell
$env:GAME_URL='http://127.0.0.1:8484/'
node --no-warnings tests/duel-arrival.mjs --before
$env:GAME_URL='http://127.0.0.1:8488/'
node --no-warnings tests/duel-arrival.mjs --strict
```

Two fresh mobile WebKit contexts per locale play a live Scale duel. Only static GETs reach loopback. The repository's in-memory createLocal handles gameplay. The rival finishes, then the creator adjusts and locks. Abort the creator's first finish before delivery. Reload, choose Later and open the same invitation.

Hold the recent duel.state response until fonts are ready and Join has four equal frame rectangles. Press its centre with the mouse pointer used by Playwright clicks. Deliver the response, wait for the recent code row and four stable frames, then release without moving. A missed Join must send zero joins before a fresh touchscreen tap at the updated centre. Both paths require one join, one original deal and one interrupted finish, identical saved progress and pending answer, and Resume returning to Retry.

| WebKit profile | Join top before → after on 8484 | On 8488 |
| --- | --- | --- |
| Serbian large 320 × 568 | 397.34 → 337.16 | 344.03 → 344.03 |
| English 390 × 844 | 632.41 → 561.38 | 550.22 → 550.22 |

The 86 × 50 CSS pixel button moved above both press points on 8484. Pointer-up hit Friends and the click landed on the duel container. Both font snapshots were loaded with no loadingdone event between them. Anchoring the lobby content in src/Duels.tsx keeps recent rows below the controls on 8488. Strict requires the original centre to hit Join, a Join click and less than one pixel of vertical movement in both profiles.

Masked screenshots and event summaries live under `.cache/quality/mesa/duel-arrival/{8484-before,8488-strict}/webkit-{sr,en}` with suffixes `-held.png`, `-settled.png` and `.json`. The forced ordering demonstrates a failure mechanism. It cannot establish natural incidence, physical iOS touch behaviour or the exact timing of the previous soak.
