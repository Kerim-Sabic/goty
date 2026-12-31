# Witlands

Win the game. Take the land.

## Run the studio build

Use Node 24 and npm. Run `npm ci`, then `npm run web`. The first checkpoint is a visual study with controlled fixtures. Open `/?d=B&gate=map&v2=1`, `/?gate=stadium&spot=ask` and `/?d=B&gate=siege&v2=1` to see the chosen direction. Run `npm test`, `npm run check` and `npm run build`. The source art is in `art/`, with CC0 notices and font licenses under `licenses/`. The local sound bank uses deterministic synthesized effects pending an approved ElevenLabs session.

## Studio checklist

- [ ] Render and judge the map, stadium and final ten seconds of Siege. Verify the playable cat, capture and restart.
- [ ] Play Nobody Said That, Lockpick and Perfect, including seeded dailies, endless play and sound.
- [ ] Verify world captures, crew buildings and decay through 28 days.
- [ ] Test Siege in two clients, teams, reconnection and labeled practice opponents.
- [ ] Test Touchdown, Lasso, One Line and Top That. Solve 10,000 generated boards per game.
- [ ] Verify hero, Atlas, Plus, season rewards, shop and Calm mode.
- [ ] Verify challenge links, account deletion, store checklists, device performance and sandbox receipts.

See [decisions](DECISIONS.md), [external requirements](NEEDED.md) and [design log](design-log/).
