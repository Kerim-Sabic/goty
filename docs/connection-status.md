# Connection status check

`tests/connection-status.mjs` drives real outages against the local host and checks how the app reports them: the inline notice on Map and Play, and the passive crossed signal inside Back everywhere else.

## Run

```
GAME_URL=http://127.0.0.1:<port>/ node tests/connection-status.mjs [568|320|390 ...]
GAME_URL=http://127.0.0.1:8661/ node tests/connection-status.mjs --before
```

Viewports: 568×234 Serbian with large text, 320×568 English, and 390×844 English. Each uses a fresh Chromium context, touch, reduced motion and no service worker. One viewport takes about 4 to 5 minutes, because every transition waits for the app's own 12 s bootstrap. Reports and screenshots go to `.cache/quality/claude/connection-status/<port>-<time>/`. Every screen is shot before it is left.

## What the network may do

- Only loopback traffic is allowed, as a guest.
- All GETs are served.
- **Link up:** `hello`, `daily.status`, `war.state` and `sync` are passed to the host's in-memory `/_play`. Every other operation is refused before it reaches the host. The counts appear in `refused` in the report; in practice these are `look.set` calls.
- **Link down:** every `/_play` request is reset.
- WebSockets are closed.
- No joins, purchases, gifts, restores or new accounts.
- The test never sets app state. Only the app's own timers discover each change.

## Sequence (candidate)

1. **Connected start.** After the opening round and a successful heartbeat, there is no notice on the Map and no signal on Hero.
2. **Outage 1.**
   - The inline Map notice appears within one cycle.
   - The notice, the Map tab and the main action are fully exposed.
   - The label is the localized "Connection interrupted · Dismiss".
3. **Undismissed edge.** Hero, Plus and Rooms show the signal and no floating notice. The Map still holds the notice.
4. **Dismiss by touch.**
   - Across two further failed bootstraps, the notice stays away.
   - Play then has no inline notice but shows the quiet signal on its Back.
5. **Secondary screens, same outage.** The screens are Hero, Crew, Settings, wardrobe, Shop, Shop > Saved, Season, Events, Plus and Rooms. Each screen is checked for:
   - no floating notice and exactly one `connection-signal`;
   - the signal drawn inside the Back rect, with no role, tabindex or label in its subtree, and `pointer-events: none`;
   - a tap at the signal's centre landing on Back;
   - no overlap with any other control or heading;
   - Back at least 44×44, fully exposed and focusable, with its localized name "Back";
   - Back's Chromium accessibility description containing the localized "Connection interrupted", read through CDP `Accessibility.getPartialAXTree`;
   - visible tabs and the Saved toggle fully exposed, and the heading beside Back hit-testable;
   - for Shop > Saved, the heading reading the localized "Saved".

   Each screen is then left through the Back that carries the signal.
6. **Recovery on Hero.** The first successful heartbeat removes the signal.
7. **Outage 2, starting on Hero.**
   - The signal appears within one cycle, with no notice.
   - Play then announces the outage again inline, with no signal shown.
   - Dismissing it by keyboard holds through a failed bootstrap. Play then shows the quiet signal, and the Map stays quiet.
8. **Recovery 2, then outage 3 on the Map, then recovery 3 left undismissed.** The successful heartbeat removes the notice, and Hero has no signal.
9. **Offline launch.** Tapping the remote launch while offline, with `round.start` reset by the route so it never reaches the host, must show the localized "Connection interrupted · Dismiss" inline on Play. It must cover no control, and Launch and the tabs must stay exposed. `--before` only records this step.
10. **Games defer.** A local practice page (`discovery-start`) stays through a failed bootstrap with neither the notice nor the signal.

## Sequence (`--before`, port 8661 only)

Steps 1 and 2 run as above. Dismissing the notice is then shown to bring it back within one cycle, twice. On each secondary screen the floating notice and signal counts are recorded (no signal exists there), followed by steps 9 and 10.

## Results (measured 2027-01-01, Chromium)

| Build | 568 | 320 | 390 |
|---|---|---|---|
| 8667 candidate | PASS (`8667-1798795097278`) | PASS (`8667-1798794088679`) | PASS (same run) |
| 8664 | FAIL at step 9: raw "Failed to fetch" (`8664-1798794355624`); steps 1 to 8 PASS, and 10 PASS in `8664-1798793496349` | PASS before step 9 existed (`8664-1798793644432`) | PASS before step 9 existed (same run) |
| 8661 `--before` | PASS (`8661-1798794907431`) | PASS | PASS |

Timings on 8667, all viewports:

| Measure | Time |
|---|---|
| First outage announced | 10.5 s |
| Dismissal held across two failed bootstraps | 18.6 to 18.7 s |
| Signal cleared after the link returned | 2.2 to 2.6 s (next heartbeat) |
| Signal shown for an outage that starts on Hero | 12.0 s |
| Third outage announced | 12.0 s |
| Undismissed notice cleared after the link returned | 11.8 s |

- The signal is 19×19 inside a 44×44 Back on all 14 screen states per viewport.
- In each state Back's accessibility description carried the localized "Connection interrupted".
- The only operations refused are `look.set`.

On 8661 the baseline is as follows:

- A dismissed notice returns after 11.3 to 12.1 s, twice.
- Every secondary screen shows the floating notice and has no signal. On Rooms it covers the title.
- A launch during a known outage starts a local round without any request, and that round defers the notice.

## Issue found and fixed

On 8664, a remote launch that failed offline raised the raw transport error, "Failed to fetch", as the floating notice at the top of Play. Measured at 568:

- it sat at 184×51 at y 8;
- it overlapped the game picks and the Endless/Daily mode controls;
- the text was untranslated even in Serbian, where only "Dismiss" was localized.

On 8667 a failed request is mapped to "Connection interrupted" (`src/service.ts`, the `request` catch), so Play shows it in its inline slot. Step 9 asserts this.
