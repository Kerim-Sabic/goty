# Shop browsing on small screens

Run serially from the repository root against local offline exports. The probe accepts only HTTP on numeric 127.0.0.1 with an explicit port.

```powershell
$env:GAME_URL='http://127.0.0.1:8658/'
node --no-warnings tests/shop-layout.mjs --before
$env:GAME_URL='http://127.0.0.1:8661/'
node --no-warnings tests/shop-layout.mjs
```

Each profile starts fresh at 2027-01-01 12:00 UTC with only same-origin local GETs, service workers and sockets blocked. Complete the opening, then Hero → Shop. The tap allowlist excludes purchase, account, gift, restore, management and claim actions. Restore is measured only. No injected inventory, provider or account data.

- Chromium and WebKit cover 320×568 and 568×234 Serbian large with reduced motion and 390×844 English. Chromium also covers 568×234 Bosnian and Croatian large.
- Browse six categories, empty and filled Saved, four heroes, First Flight, both capitals, Dominion, Season and both Plus terms. Use Tab and Enter from Kingdom to Season and rotate the 320 profile on Season. At 568 Serbian exercise all seven island fittings, including before/after and the selected product and category on return. Other profiles try the mage. Verify local ownership, role, skin, landmark, rounds and XP remain unchanged.
- Measure the preview and footer before scrolling to the next control. Exercise a Chromium touch drag inside Offers. For individual targets use browser scrolling as needed, hit-test the center and send a touchscreen tap. Scroll renewal, monthly outfit, equal benefits and room information into view individually and check both ends of each text block. These checks establish reachability, not simultaneous visibility.

Screens and results.json are under `.cache/quality/mesa/shop-layout/` in the port directory with suffix `-before` or `-strict`. Rectangles record x, y, width, height and visible width and height after viewport and overflow clipping, in CSS pixels. Baseline mode records geometry findings. Both modes fail incomplete journeys. The default also fails layout findings.

## Observed trade-offs

At 568×234 Serbian large, 8658 exposes 85 of 119 px of the initial illustration. The action starts at y=508. On 8659 the Season comparison pushed the action to y=234 and the two Plus comparisons cut off 8 px. On 8661 the left column holds the 278×97 illustration, preview status and 181×52 action. The right column scrolls independently. Only 14 of 48 px of Compare and Save are visible on first entry, so a swipe is still needed. Empty Saved provides a fully visible 226×54 return.

During an offline WebKit run on 8661 the connection notice covered Saved after the Rose Sun fitting. The probe records an interruption separately when the notice covers the tap center, taps Dismiss and requires a clear center before continuing. This does not assert that offline notices never overlap controls. No payment, restore, gift, membership or native-device behavior is tested.

Both 8658 and 8661 completed 160 measured states each. Baseline logged 80 footer, 80 stage and four empty-return visibility findings, counting repeat states. The 8661 strict run had zero geometry findings and two separately recorded interruptions in WebKit at 568×234 SR. The notice covered Saved and later For You. Both recovered after dismissal. See `8661-strict/webkit-568-sr-notice-shop-saved.png` and `8661-strict/webkit-568-sr-notice-section-forYou.png`. A 60 px Chromium touch stroke moved Offers by 56 px. Both engines retained the category and product after all seven fittings at 568 SR and retained Season across both rotations.

## Background connection state

A failed automatic sync now adds a small crossed signal to Back. Its translated description explains the interruption. The first warning still appears within Map and Play. Dismissal lasts until a successful sync or a change of account. Messages from explicit actions take priority over the background state. A fresh 8663 run across the same 160 states, including short Serbian landscape on WebKit, recorded zero interrupted targets or geometry findings. All 39 checks of navigation, taps and cancelled gestures passed. See also the [recovery checks](pending-interruption.md).
