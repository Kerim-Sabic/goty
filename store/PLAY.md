# Witlands playtest

Unzip the whole folder first. Use Node.js 24. On Windows, double-click **Play Witlands.cmd**. On macOS or Linux, open a terminal in the extracted folder and run `node tools/host.mjs web auto`. The server only listens on this computer. Keep its window open.

Open the address printed in the window. It starts at [port 8150](http://127.0.0.1:8150/) and picks another port if needed. Each port has separate local progress.

1. Resize Pip against the football. Lock a size to see the real measurement. Tap **Play again** on the map to try a TV, then size a fridge next to it.
2. Open **Play** to try the eight games. Use the arrows or tap a miniature. A chest unlocks after three completed rounds. Find it under **Hero**.
3. Open **Crew** to join a campaign or try Siege. In **Settings**, try Calm, bigger text or a different language.

## Play with a friend at this computer

Use two independent browser profiles or different browsers. Two tabs in a single profile share a seat. In Play, select a game, tap **Play with friends** and create a five-seat room. Open its invite on the other profile and join. The host starts the round. Both profiles must connect to the same local host. Keep the server running through the match.

Local multiplayer uses a temporary cookie and in-memory match data. Stopping the server ends shared sessions. The personal map, wardrobe and history stay in each browser profile. Stop the server with Ctrl+C. Use a fresh browser profile to start over safely. No sign-up, public hosting or live checkout is required.

This is a private, local test build. See [credits](../docs/credits.md).

If you are observing someone else's first session, keep the [five-player sheet](OBSERVE.md) separate from the game. The playtest sends no results to the studio.
