# To Scale history and replays

[Regression tests](../tests/scale-history.test.mjs) cover the host, archive, progress journal, URL parser and a memory-store restart. [PostgreSQL coverage](../tests/scale-postgres.test.mjs) checks real ticket, duel and room persistence in a disposable database.

- A server round uses its original stamp. A settled score returned after a lost reply is final even if a later client resends different moves. Results, save backups and Plus stats use those settled scores.
- A new Daily result stores its revision beside the day’s score. This small index survives trimming the 512-entry history. A played day without a stamp retains the original ruler. Loading a save never regrades it.
- A Plus replay of a missed day uses the published host schedule. An offline missed day without a schedule uses the local game's original rules. The replay grants no Daily score, territory or XP.
- A shared stamped result creates an unranked Endless challenge with the same ruler, seed, locale and difficulty. No account, room code, ticket key or opponent data appears in the challenge. Unsupported stamps present the update message. Existing unversioned links keep their previous ruler.
- The small answer pool remains a limitation. See [calibration](scale-calibration.md) for blind strategies and [activation](scale-revision.md) for host requirements.
