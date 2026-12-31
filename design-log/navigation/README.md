# Bottom navigation study

Five working bars used the same account fixture, four destinations and original icon set. The reference route starts in Petalreach with one round and a best of 70. On study revision `bebe7cc`, export the app, point GAME_URL at its loopback host, set NAV_STUDY to 1, then run `node tests/navigation.mjs` with BROWSER set to chromium and webkit. Use the same script without NAV_STUDY for the selected release bar.

![Five directions on a 390-wide viewport, English](compare-390.png)
![Five directions on a 320-wide viewport, Serbian large text](compare-320.png)

| Treatment | Recognising the selection | Fit beside the world | Small width |
| --- | --- | --- | --- |
| Pier | Framed jade seat, bright title and star studs | Continuous rail keeps the three resting seats quiet | Plume close to the upper trim |
| Float | Clearly separate raised faces | Five competing buttons with the primary action | Four frames use up side clearance |
| Compass | Selection depends heavily on ring colour | Medallions fit the existing currency and portraits | Largest apparent gap between icons and smallest active contrast |
| Banner | Strong signal, ambiguous red | Red looks like an alert | Lower notch touches text |
| Case | Clear centre seats | Curved case holds together at 390 | Outer active seat and case merge on narrow screens |

Three independent reviewers of both sheets preferred Pier. The initial preference during integration was Case. The compact end seats and the reviewers' observations changed the selection. The selected build shortens the reflection and keeps the compact icon clear of the upper rim. [Revised Hero at 320](refined-hero-sr.png) · [Revised Map at 390](refined-map.png). This is a studio judgement. Fresh players have yet to try finding a destination without help.

## Evidence and boundaries

- In Chromium and WebKit, 5 treatments × 2 widths × 4 active destinations × 2 browsers produced 80 full screen states and 320 tab observations. Tests check one selected button, a label, at least 48 by 48 logical points and a live hit at each centre, then reselect, Enter and rapid switching. [Example on Play](pier-play.png) · [Example on Hero](pier-hero-sr.png).
- The four actions retain their positions. [Android's minimum target guidance](https://developer.android.com/develop/ui/compose/accessibility/api-defaults) informed the 48-point floor. Compose can expand a small touch region beyond its visual bounds. This React Native implementation measures the actual slots, so adjacent targets need no overlap.
- [Material navigation anatomy](https://m3.material.io/components/navigation-bar/guidelines) informed the stable icon, label and indicator. [Apple's tab bar guidance](https://developer.apple.com/design/human-interface-guidelines/tab-bars) raises the risk of competition with colourful content. Compare the busy pontoon outlines to Pier directly above.
- [The Brawl Stars GDC 2019 session](https://www.gdcvault.com/play/1025751/Designing-Two-Tasty-Cores-Three) describes iterative control prototyping. [The Sky design interview, July 2020](https://developer.apple.com/news/?id=zm47it7t) describes the constraints on screen space when moving through a world by touch. Those problems informed the side-by-side trial and the decision to measure the space left for gameplay.

Sources consulted on 31 December 2026. No industry retention figure or competitor artwork enters this comparison. Test physical reach, assistive technology, accidental presses and one-handed preference before choosing a release treatment.
