# Solo campaign on short landscape screens

Run `node --no-warnings tests/territory-short.mjs --before` from the project root with the 8568 guest tools host. For a candidate set `GAME_URL` to an HTTP 127.0.0.1 origin with a numeric port and use `--strict`. Baseline records geometry issues while continuing the journey. Both modes fail incomplete cases, unexpected writes, page exceptions and incorrect saves. Strict also rejects the recorded interaction and layout issues.

## Reproduce

Open `/?locale=sr&large=1` at 568×234 or `/?locale=en` at 844×390 in a new guest profile. Increase the opening Scale estimate once, Lock, then Crew → Solo campaign. This keeps the scout on the personal 91-hex board. No shared crew, save fixture, altered clock or substituted server response is involved.

Drag diagonally on a plot, then tap a different cloud. Open All 91, select the home capital and use Frontier. Rotate to portrait and back. Use one scout, return via Home, reload the island and reopen War map. The test compares the target and revealed defense to the core rules. It stops before spending an attack banner.

## Observed on 8568

Chromium and WebKit agreed on the following CSS pixel measurements.

* Serbian large. The selected centre was (185, 297). Status started at y390 and Use a scout spanned y431–495. All three were below the viewport. In overview 30 of 91 centres hit the intended plot before scrolling and 91 after scrolling down 132 px. The overview hit rectangles were about 31×14 px. After centring the action at maximum scroll, the revealed score badge spanned y−32 to −6. The action panel still showed the correct threshold. Scrolling back exposed the badge.
* English. The selected centre (299, 331) fit. Status started at y398 and Use a scout spanned y435–499. All 91 overview centres hit, with rectangles about 37×17 px.
* A 60 px sideways and 48 px upward drag panned the map about 48 px sideways and 38–39 px up. Page offset stayed zero. The subsequent single tap selected its intended plot. Rotation retained the frontier. The 320×568 and 390×844 portrait checks passed. Landscape clipping returned immediately.
* All four runs retained one round, 48 XP and four banners. Both scout counters changed from one to zero. Explored tiles increased from eight to nine, adding only the selected tile. The island return and reload preserved those values.

## Candidate 8571, 1 January 2027

The short web layout keeps the camera on the left, with the realm picker and crew name outside the overview. Resource counts, scouting, the selected action and navigation occupy the right column. The camera uses the board width for panning, zoom and departure into a round.

With `GAME_URL=http://127.0.0.1:8571/`, run `node tests/territory-short.mjs --strict` for the original four profiles. Repeat with `--crew` for the longer journey. Use `--edges` to repeat the longer journey with large Bosnian and Croatian text at 550 × 234.

All four initial cases and eight longer journeys passed. At 568 × 234 in Serbian the first selected plot moved to (59,162) and the scout action to y=136–184. On each longer route all 91 and 169 centres hit their own plots in overview. Both engines saw six realm names. The personal board captured the target after a real To Scale answer, with banners changing from five to four. The rival's name appeared only after scouting. The new scout balance and captured plot persisted through reload. No board needed outer scrolling. The smallest profiles still scroll the separate Crew menu to choose Solo campaign.

The older `tests/map-territory-touch.mjs` also passed five profiles per browser. Its previous URL prefix check rejected WebKit's same-origin renderer blob. In an isolated A/B load, the prefix rule blocked two blob requests and the game offered Try again. Comparing parsed origins allowed one local blob request and exposed the first Lock. The revised test still denies other origins.

## Evidence and scope

The ignored scratch subtree `territory-short/<port>/<mode>/` holds JSON coordinates, first-view measurements and PNGs. Compare `chromium-sr-first.png`, `-overview.png`, `-middle.png`, `-scouted.png` and `-badge.png`. Only the last four suffixes omit the common browser and locale prefix here.

Picks use touchscreen coordinates. The drag uses Chromium touch input or a WebKit mouse drag. Hidden actions are recovered by adjusting scroll offsets on scrollable ancestors. Centre hits are geometry checks. The script taps representative plots, not all 91. Physical swipes and finger accuracy on small targets remain unverified.
