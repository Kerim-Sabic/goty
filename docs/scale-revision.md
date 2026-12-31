# To Scale rule revisions on the server

The app, loopback host and Deno endpoints support the same schedule. Both legacy and revised hosts passed [the browser rehearsal](scale-wire-play.md). No production schedule has been set. No hosted migration or deployment was attempted.

## Why
The legacy To Scale round (`packages/game-core/scale.ts`) derives its start position from the true size.
A blind player who never reads the objects scores about 98 per round (`docs/scale-calibration.md`).
`sight-1` (`scalePresentation.ts`) removes that leak, and offline Endless already plays it.
Ranked play needs the same fix without breaking any result already stored.

## Rules
1. **A stamp is written once, at issue, and replayed forever.** `scaleRev` is stored on the ticket row, on the duel document and on the room document.
   No stamp means legacy, forever: every ticket, duel, room and result from before a revision was scheduled.
2. **An unknown stamp is never scored.** `resolveScale` refuses anything but absent, null or a known revision.
   The engine's finish then fails with a logged 500. Rooms answer `upgrade`.
   Nothing falls back to legacy or to another revision.
3. **The schedule is configuration, not a process clock.** `SCALE_REV_SCHEDULE=sight-1@YYYY-MM-DD`, comma separated for later revisions, read by `readScaleSchedule(env)`.
   - Unset or empty is off.
   - Set but malformed throws, so the host refuses to start.
   - Restarts cannot move a boundary: each ticket is placed by an instant every player shares.

   | Issue | Deciding instant |
   |---|---|
   | daily | the board's UTC day |
   | duel, room | creation (`createdAt`), stored on the duel or room |
   | endless, war, raid | issue time |
4. **Capabilities, not choices.** A client sends `supports: {scale: ['sight-1']}`. Any `scaleRev` in an ask is ignored. A bare string is not a capability.
5. **No downgrade.** While a revision applies, every Scale issue for a client without support is refused `upgrade` with `need: 'scale:sight-1'`. That covers daily, endless, duel create/join/ready/start, war, raid, and room create/join/start/play/finish.
   An already-stamped round or duel is handed back only to a supporting client.
6. **The step ladder stays separate.** Variants `step-0..6` are never stamped. Alone in Endless they stay playable as legacy. As a new duel they are refused while a revision applies.
7. **Historic duels and rooms stay legacy for old builds**, even when played after the boundary.

## API in `packages/game-core/scaleRevision.ts`
- **Schedule:** `readScaleSchedule`, `parseScaleSchedule`, `scaleSchedule`, `revisionOn`, `OFF`, and the operator check `startedEntries(next, current, now)`.
  The check catches an entry whose day has already begun, which would split that day.
- **Clients:** `CLIENT_SCALE_REVS`, `parseClientRevs`, `clientSupports`.
- **Stamping:** `stampScale(issue, schedule)` → `{ok, scaleRev?}` | `{ok:false, reason:'upgrade', need}` | `{ok:false, reason:'ladder'}`.
- **Replay:** `resolveScale`, `dealScale`, `pluginForScale`, `replayScale`, `sightScale` (sight-1 for every mode; on Endless it equals `scalePractice`).

## Server wiring
- `createEngine({scaleSchedule})` and `createRooms({scaleSchedule})` both default to off.
- `registry.scale.round = dealScale` and `pluginFor = pluginForScale`, with `pluginOf(entry, deal)` used by engine finish and room replay.
- Wire (`server/contract.ts`):
  - optional `Ticket.scaleRev` and `Duel.scaleRev`;
  - `Supports` on every ask;
  - error `upgrade` with `need`;
  - `RoomTicket.scaleRev` and RoomError `upgrade` (`server/rooms.ts`).

## Tests
- `tests/scale-revision.test.mjs` (7): the contract.
  - Unstamped deals equal the pre-revision registry round, copied verbatim: 9,003 deals and 15,005 guesses.
  - Schedule parsing and the boundaries.
- `tests/scale-revision-server.test.mjs` (8): the real engine and rooms on isolated memory stores, covering:
  - every issue path;
  - forged revisions;
  - a restart with the schedule removed;
  - historic duels;
  - unknown stored stamps.
- Mutation check, run on a scratch copy: 13 deliberate regressions, each caught. Among them:
  - a removed check on join, ready, reopen or daily reuse;
  - dropped stamps;
  - an unknown stamp falling back;
  - downgrade to legacy;
  - a duel stamped at issue instead of creation.

## Rollout checks

1. Install the [room migration](../supabase/migrations/20270101013000_room_scale_revision.sql) before a host issues any stamped room. It adds a nullable revision, preserves legacy JSON and rejects stale writes. Existing ticket and duel documents keep the field in JSON. [PostgreSQL tests](../tests/scale-postgres.test.mjs) exercised migration, issue, join, a perfect finish, retries and a restarted host.
2. Ship the compatible reader and clients first. Check the [archive contract](scale-history.md) and rehearse mixed versions with a separate loopback host. The clients advertise capabilities without choosing the rules.
3. On an authorized deployment, give play and rooms the same future UTC day. Check `startedEntries(next, current, now)` before changing the schedule and retain past entries. An activation on a day already in progress can split a Daily. Keep live configuration off during testing.
4. If a defect appears after activation, retain decoding for every issued revision and the historical schedule. Suspend new affected sessions until compatible hosts are available. Never downgrade a score or discard a pending result. The answer pool still has predictable units. See [held-out trials](scale-calibration.md).
