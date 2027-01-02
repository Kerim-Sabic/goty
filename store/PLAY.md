# Witlands playtest

Unzip the whole folder first. Use Node.js 24. On Windows, double-click **Play Witlands.cmd**. On macOS or Linux, open a terminal in the extracted folder and run `node tools/host.mjs web auto`. The server only listens on this computer. Keep its window open. The launcher serves the compressed game scripts and graphics engine. Opening the HTML file directly skips that step.

Open the address printed in the window. It starts at [port 8150](http://127.0.0.1:8150/) and tries the next ports up to 8169 if that one is busy. Use the printed address exactly. The server answers only to `127.0.0.1` with its port and refuses `localhost`, another device or a forwarded address. Each port has separate local progress.

## Start from the source instead

If you have the repository rather than the zip, check out `development/petalreach`, use Node.js 24 and run these commands from the repository root.

```sh
npm ci
npm run playtest
```

`npm run playtest` exports the web game into a new `.cache/local-game-…` folder and starts the same local server on the first free port from 8150. It ignores every `EXPO_PUBLIC_` setting and rollout calendar in your shell, so the preview does not pick up a hosted configuration. For a fixed port run `npm run playtest -- 8200`. A fixed port must be between 1024 and 65535 and the command stops with an error if it is busy. The window also prints a `node tools/host.mjs` line that replays the same build without exporting again.

## First steps

1. Resize Pip against the football. Lock a size to see the real measurement. On the map, choose **Pip’s bridge** to help him cross the canal or **Play again** to try a TV and a fridge.
2. Open **Play** to try the eight games. Use the arrows or tap a miniature. A chest unlocks after three completed rounds. Find it under **Hero**.
3. Open **Crew** to join a campaign or try Siege. In **Settings**, try Calm, bigger text or a different language.
4. To light the **Lantern Fair**, go to **Crew → Build at the capital**. Build three different buildings with the gold your land earns each hour. You can then choose to spend 50 gold once per UTC day. Five lights bring the flying koi to your own map. On a shared map all crews help, and larger groups need more lights. Decorations last until the map resets.

## Try the arcade

- **Play → Oddsea → Endless** starts on **Dive**. Press **Play endless** to explore the reef, twilight zone and sunken city. You get five different questions. The first accepted answer locks each one. Your find sets the drop. Common earns 30 m, Uncommon 50 m, Rare 70 m, Epic 85 m and Legendary 100 m. Five Legendary finds reach 500 m. A pass adds zero. Tap **?** for the guide, then tap a catch on Results to revisit its stop. Your round grade is the average of the five scores, rounded to a whole number out of 100.
- For one question, tap **Dive** to switch to **Quick dip**, then press **Play endless**. Tap **Quick dip** to switch back before starting. Both choices are under Endless. **Daily** is separate.
- **Play → Instinct → Daily** combines five perception trials. Afterwards you can practise one skill. For a specific target, add `?instinct=create&seed=137&locale=en` to the address. Try `?instinct=landing&seed=8&locale=en` for the disappearing ball.
- Open the game list in **Play** to select a difficulty, mark favourites, or start **Cluefall**, **Compare sizes** or one of 16 Instinct trials. To narrow Touchdown to a region, select it on Play before opening the list.
- Select **Choose a trial → Circle** for a single freehand challenge. Draw around the dot through the gold diamond. You can switch to **Points** and place vertices. Close the loop before you lock it in. For the same target on another screen, use `?instinct=circle&seed=137&locale=en`.
- To try the same **Oddsea** dive twice, add `?game=nobody&mode=endless&difficulty=easy&locale=en&seed=557&edition=discovery-1&variant=dive-2` to the printed address. Start with *kuvalo* in the kitchen. On the instrument question try *bisernica*. Check that the depth stays put until you confirm *Tamburica*. Older challenge links keep their original rules.
- Shared Dailies change at midnight UTC. The local host uses the new game editions, with the spaced To Scale calendar starting on January 2, 2027. Existing friend rooms use the original games except for the scheduled To Scale revision.

## Practise without changing your campaign

- In **Play → To Scale → Endless**, choose **Metre challenge**. Estimate five objects against a metre stick. The middle score counts.
- In **Play → Instinct → Endless**, choose **Precision practice**. Try three tasks, then retry the weakest one and compare the two attempts. The first score stays put. Calm leaves out the stopwatch.

## Help Pip cross the canal

Add `?expedition=survey` to the address in the browser. If the server opened at 8150, use [Petalreach](http://127.0.0.1:8150/?expedition=survey). Compare the brass rail with the gap, lock your estimate and watch Pip cross. Fill the garden path through the numbered gates, then decorate the market with a word or picture. Choose a free Canal Keeper. You can also unlock the collection with three measurements at `?expedition=1`. The four Festival outfits and lantern finish are private previews.

To compare estimates, choose **Invite a friend** on a locked crossing. Copy the link to another browser profile on this computer. On a rematch, both players get a different canal from the last one. These sessions end when the local server stops.

## Play with a friend at this computer

Use two independent browser profiles or different browsers. Two tabs in a single profile share a seat. In Play, select a game, tap **Play with friends** and create a five-seat room. Open its invite on the other profile and join. The host starts the round. Both profiles must connect to the same local host. Keep the server running through the match.

If you see **Loading island…** for ten seconds, use **Reload island** when your connection returns. The browser can keep one local copy of the graphics engine (about 8 MB) to speed up return visits. You still need the local server to play.

For a live **Siege**, each player chooses the same size in **Crew → Siege**. You can play one-on-one with two browser profiles. If everyone selects **Allow bots**, the game fills empty seats.

On Saturdays (UTC), two crews with a shared border and at least five members each can fight for a flag. Open the shared map and return to **Crew → Siege**. Each side chooses the other crew by name. At least one person must join from each side. A win earns a flag for the crew and leaves the losing capital intact.

If you lose the last reply in a live Siege, reopen **Crew → Siege** in the same browser profile. Choose **View battle result** to see both sides. The result link stays available for up to one day while the server is running. Continue or a new live match clears the link.

Local multiplayer uses a temporary cookie and in-memory match data. A browser profile gets its seat when it opens the printed address, and the seat belongs to that port. Stopping the server ends shared sessions. After a restart, reload the printed address to receive a new seat. The personal map, wardrobe and history stay in each browser profile. Stop the server with Ctrl+C. Use a fresh browser profile to start over safely. No sign-up, public hosting or live checkout is required.

This is a private, local test build. See [credits](../docs/credits.md).

This playtest sends no results to the studio. The optional observation sheet is separate from the game.
