# Pick a rival for the Saturday flag

The Greenfinches have borders with the Red Foxes and the Kingfishers. A Greenfinch and a Kingfisher want to play one another. Each crew has five people in this fixture.

| Before | After |
| --- | --- |
| ![A single Crew battle button with no choice of opponent](old-picker.png) | ![Separate buttons naming the Red Foxes and Kingfishers and showing the same marks as their land](opponents.png) |
| ![The Kingfishers are in a lobby with one human after both crews have joined different contests](old-waiting.png) | ![The compact Serbian lobby has a Kingfisher and a Greenfinch. Neither side has a bot yet](waiting.png) |

The two browsers now see the same roster, with their own side first. Both players must consent before the server fills the eight empty seats. The two name buttons at 390 px measured 354 × 53. At 320 px with large text both sides, bot consent and Leave fit on the same screen.

| Greenfinches · Chromium · 390 × 844 | Kingfishers · WebKit · 320 × 568 |
| --- | --- |
| ![Victory for the Greenfinches with 43 wall health against 25](won.png) | ![The Kingfishers see their own 25 first. The flag went to the Greenfinches](lost.png) |

Both sides read the winning crew from the recorded match. The shared world held one flag for the Greenfinches, no territory changed hands and the Red Foxes pairing remained available. Personal history and XP were unchanged through reload.

The [reproduction](../../docs/crew-siege-play.md) uses two browsers, a controlled Saturday clock, scripted membership and two arranged borders. The [simultaneous join checks](../../tests/server-siege-queue.test.mjs) exercise the two real stores separately. Hosted latency, ten human players and phone accessibility remain unmeasured.
