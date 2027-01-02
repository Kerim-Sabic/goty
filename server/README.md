# Server

The authority for everything other players can see: rounds and the daily, War, duels and
Siege. The app sends moves. The server owns seeds, time, scores, banners and captures.

Nothing here is deployed. No remote project was touched.

The current client expects protocol 2 in the `hello` response. Deploy the app and
play function together. Oddsea keeps the game ID `nobody`. Archived rounds without an
edition retain their original matcher, including `2026-12-31.2` for short names
and misspellings across related lists. A mismatched client clears its
online view and displays an update prompt before asking for a round.

## Files

| File | What it is |
|---|---|
| `contract.ts` | The wire: every `Ask`, its answer, the errors, the Realtime topics. Read this first. |
| `engine.ts` | All rules, pure TypeScript over a `Store`. Runs in Node, Deno and the app. |
| `registry.ts` | The games the server can deal and replay. Pass your own to add or fake a plugin. |
| `store.ts` | The persistence port and `memoryStore()`. |
| `local.ts` | `createLocal()`: the whole server in memory, for local play and the QA host. |
| `supabase.ts` | The same port on Supabase: one SQL function per call. |
| `http.ts` | One POST endpoint over web standard `Request` and `Response`. |
| `testkit.mjs` | Test doubles: clock, dice, a fake game, both stores. |
| `../supabase/functions/play/index.ts` | The Edge Function: verifies the token, then `engine.handle`. |
| `../supabase/migrations/20261231100000_play_authority.sql` | Tables, row level security, the transactional functions, Realtime. |
| `rooms.ts`, `../supabase/functions/rooms/index.ts` | Private rooms, timed play, standings and reconnect. |
| `../supabase/migrations/20261231220000_rooms.sql`, `20261231230000_room_attempt.sql` | Room and seat storage plus host-scoped recovery for creation retries. |
| `looks.ts`, `../packages/game-core/publicLook.ts` | What one player sees of another: the stored choice, checked against the shop's record. |
| `../supabase/migrations/20270101003000_public_looks.sql` | `play_looks(players)`: the one read behind it, for `service_role` only. |

## Calling it

```ts
// cloud
const {data, error} = await client.functions.invoke('play', {body: {op: 'round.start', game: 'top', mode: 'daily', locale: 'en'}})
// local, same asks and answers
const local = createLocal()
const {status, body} = await local.call(userId, {op: 'hello'})
const stop = local.listen((topic, event, payload) => {})   // what Realtime would deliver
```

A refusal by the rules is HTTP 200 with `{ok: false, error}`. Only `auth` (401),
`bad_request` and `unknown_op` (400), a wrong method (405) and `server` (500) are not 200,
so `functions.invoke` reports those in `error`. Every reply carries the server clock `now`.

## Local host

`tools/host.mjs` serves a web export and this whole server in memory on one computer. From `development/petalreach` with Node.js 24, `npm run playtest` exports the game to a new `.cache/local-game-…` folder and starts the host. `npm run playtest -- 8200` uses a fixed port. To replay an existing export, run `node tools/host.mjs <folder> <port|auto>`. The folder defaults to `dist` and the port to 8150.

- **Origin.** The host listens on `127.0.0.1` only. It answers only when the `Host` header is exactly `127.0.0.1:<port>`, so `localhost`, a LAN address or a proxy gets 403. `auto` tries 8150 through 8169. A fixed port must be 1024 to 65535 and fails if it is taken.
- **Routes.** `POST /_play` takes the same asks as the `play` function and returns the engine's status and body. `POST /_rooms`, `/_gifts` and `/_crossings` reach `rooms.ts`, `gifts.ts` and `crossing.ts`. Each post needs a JSON content type, an `Origin` header equal to the host origin and a body of at most 262,144 bytes. A wrong origin, method or content type gets 403 and a larger body gets 413. Every other request is a `GET` or `HEAD` for a file of the export.
- **Seats.** A `GET` of `/` or `/index.html` sets the `HttpOnly`, `SameSite=Strict` cookie `witlands_play_<port>` with a random id. That id is the player. One browser profile is one seat and two tabs share it. A post without a known id gets 401. Ids live in memory, so reload the page after a restart. A Siege lobby seat that has not asked for 30 seconds is released.
- **Schedules.** Without settings the host uses `localScaleSchedule` and `localSchedule` from `../packages/game-core/currentPlay.ts`. To Scale runs `sight-1` from 2027-01-01 and `ruler-1` from 2027-01-02. The six ready editions `discovery-1`, `instinct-1`, `atlas-1`, `words-1`, `links-1` and `compare-1` run from 2027-01-01 up to, but not including, 2032-01-01. Daily revisions are off. Rooms receive the To Scale schedule only and otherwise deal the original games. A client that does not declare support for a scheduled revision or edition is refused `upgrade`.
- **Limits.** Matches, rooms and seats end with the process. `createLocal()` runs without a shop record, so only free outfits show. There are no accounts, checkout, Realtime or database.

Set an override when you run `tools/host.mjs` directly. `npm run playtest` removes all three, together with every `EXPO_PUBLIC_` variable.

| Variable | Example, comma separated | Effect |
|---|---|---|
| `SCALE_REV_SCHEDULE` | `sight-1@2027-02-01` | Replaces the To Scale schedule. An empty value turns revisions off. |
| `DAILY_REV_SCHEDULE` | `almanac-1@2027-02-01/2027-03-01` | Turns Daily revisions on until the second day. `discovery-1` then leaves the default editions. |
| `PLAY_EDITION_SCHEDULE` | `words-1@2027-02-01/2027-03-01` | Replaces the edition schedule. An empty value turns editions off. |

`playableEdition` in `currentPlay.ts` decides which edition tickets the client plays. A Daily must be medium, use `dailySeed(game, day)` and fall within the dates above. It also limits variants.

| Game | Variant | Modes |
|---|---|---|
| Top That | none | all |
| Lasso | `calm` | Endless |
| Lockpick | `four` | Endless, duel |
| Touchdown | `africa`, `asia`, `europe`, `north-america`, `south-america`, `oceania` | Endless, duel |
| Perfect | `calm` | Endless, duel |
| Perfect | `range-1`, `range-2`, each also with `-calm` | Endless |
| Oddsea (`nobody`) | `dive-2` | Endless, five questions with fixed rewards per rank |
| Oddsea (`nobody`) | `dive-1` | Earlier five-question dives with variable drops |
| Oddsea (`nobody`) | `day` | Client presentation only. Quick dip uses one Endless question. |
| Oddsea (`nobody`) | `field-1`, `field-2`, `field-3` | Endless, one question |

### Oddsea on a current client

The default **Dive** is a client choice. A current host advertises
`hello.discoveryDive` as `dive-2`. The client requests `round.start` with
`game: "nobody"`, `mode: "endless"`, `variant: "dive-2"` and `discovery-1`
in `supports.editions`. The ticket keeps both stamps. Guests use the same rules.
An older host can offer `dive-1`, a supported field list or the base round.

On `dive-2`, [the rank calculation](../packages/game-core/oddity.ts) groups
each prompt's scores once against its frozen answer list. A matched identity
earns 30, 50, 70, 85 or 100 metres. Equal scores always share a rank.
The server uses the issued variant even when a finish names another one.

**Quick dip** keeps `day` on the client and omits the variant from the start
request. A plain Endless request still deals one question. Neither choice
changes Daily, duels, War or rooms. Replay the original ticket and snapshot
without upgrading archived variants.

For a dive, [the edition](../packages/game-core/rare.ts) deals five distinct
prompts using the Field 3 vocabulary. Send five ordered `{id, text, ms}` records
in `moves.answers`, one accepted answer per prompt or `text: null` for zero.
The server rejects a `tries` list on a dive. The sum of the five scores is
depth in metres (0–500). The server returns the rounded mean (0–100) as
`score`. The client sends neither depth nor grade.

Run `node --no-warnings --max-old-space-size=256 tests/discovery-dive.test.mjs`
and then `node --no-warnings --max-old-space-size=256 tests/dive-server.test.mjs`
to check the deal, refusals and settlement in memory.

## What the server enforces

- **Time** is measured from the deal to the receipt of the moves. The app's clock is never
  used. Faster than the game's floor is `too_fast`, after `expiresAt` is `expired`.
- **A key settles once.** Sending it again returns the stored result with `repeat: true`.
- **Daily**: UTC day, seed `dailySeed(game, day)`, medium, no variant, one per player and
  game. It locks when dealt. One that ran out counts for nothing.
- **Oddsea** tickets carry answer counts frozen at UTC midnight. Discovery counts use
  `d1.<prompt>` across variants and stay separate from legacy counts. Missing-answer
  reports retain the vocabulary stamp, e.g. `d1.dive-2.workshop`. Quick dip
  reports must omit the presentation flag `day` and use the base edition key
  `d1.<prompt>`. The cap is 20 reports per player per UTC day. For finished
  days `play_disputes(day)` exports both formats.
  Use the [offline review guide](../docs/review-discovery.md) for sanitized
  Discovery fixtures. `tools/calendar.mjs` skips Discovery reports.
- **War** uses `world.ts` only. A banner is spent by any legal attempt, also one that ran
  out. Of two attackers on one hex only the first write lands; the other is retried on
  the new realm and answers `stale: true` with the banner kept. A crew sees only what
  `inspectHex` allows: hidden hexes, rival stores, other players' ids and the seed are
  masked.
- **Duels**: one server seed for both. Open duels show the first score as the target.
  Live duels start at one server instant and hide scores until both finished.
- **Siege**: seat from the session, time from the server clock, `siege.ts` decides. Bots
  fill seats only when every seated player asked for them, and are listed in `bots`.
  Bots and timeouts advance when someone asks, so the app polls `siege.state` during play.
  A crew can name its rival by sending the optional `opponent` crew index with
  `size:5, crew:true`. Only a current Saturday pairing is eligible. Waiting in
  one crew lobby does not consent to joining another. Leave it before switching.
  `match.flagWinner` identifies the winning crew only after its flag is recorded.
  Apply [the lobby index](../supabase/migrations/20270101014000_siege_queue.sql)
  with the other migrations before rolling out this host. A collision on the first
  join retries the transaction. A public queue is available again when play starts.
  A crew queue stays reserved through the final result. See the [race and two-browser checks](../docs/crew-siege-play.md).

## Public looks

Other players see a hero and an outfit, `{role, skin}`, and nothing else of a player: no id,
name, save or inventory. Wire stays 2; every field below is optional and left out when nobody
chose a look, and a screen then shows the default hero of the seat.

- The app sends `look.set {look: {role, skin}}` when the account or the wardrobe choice
  changes. Any other key is `bad_request`. The server keeps it as a claim in that player's
  own document and answers the look others will see.
- A claim is checked every time a view is built (`publicLook`). Outfits 0–3 are free and
  pass as chosen. 4 (`divine-<role>`), 5–16 (`monthly-N`, or the month's look with Plus)
  and 17 (`starter`) are shown only while `store_snapshots` says the player owns them; a
  Plus look also needs that record confirmed within 24 hours. Otherwise the same hero is
  shown in the first outfit. A refund or a deleted account takes effect with the next read.
- Where it appears: `duel.me.look` and `duel.rival.look`, `match.looks[seat]`,
  `realm.looks[alias]`, `realm.captures[]` (`{at, hex, crew, look?}`, newest last, 12 at
  most, this season only, what the captor wore then and no word on who it was) and room
  `standings[].look`.
- Reads are remembered for 10 seconds per process. After a failed read nobody is asked for
  30 seconds and no looks are shown meanwhile; play is never refused over a look. A
  database without `play_looks` means no looks, quietly.
- `createLocal({rights})` and `memoryStore({rights})` take a stand-in for the shop. Without
  one nobody owns anything, so a local host shows free outfits only.

## Recovering a connection

An interrupted `duel.create` or room `create` can include an optional `attempt` of 12–64 ASCII letters, digits, hyphens or underscores. Keep it for retries of that invitation. The current screen retains it until a successful response. A new invitation gets a fresh value. Changing rules while reusing an attempt is rejected. Only the authenticated host can recover the invitation. The value grants no access. For rooms, `room_create_once` runs in one transaction and enforces uniqueness per host. If the screen has been closed, use recent rooms or the duel list.

An open duel's invitation deadline governs joining. Already dealt rounds can finish on their own clocks. The first finisher waits for a final result. In Siege, choosing a different lobby format releases an abandoned lobby seat. A live match resumes. A Saturday flag can only be collected on the day the match ends.

`hello.war` is optional. If present, request the same hex using `war.attack` or `war.raid` to resume with the original server clock. A previous UTC day's attack cannot be resumed. Leaving a realm forfeits a running attempt and does not top up today's banners.

## Realtime

Private Broadcast topics, written by the database only:

- `user:<id>`: event is the feed type, payload is the stored `Feed` item. Catch up with op `sync`.
- `siege:<match>`: event `state`, for seated players, on visible changes.

Client: `await client.realtime.setAuth()`, then `client.channel(topic, {config: {private: true}})`.
In the dashboard turn off Realtime Settings, "Allow public access".

## Account deletion

The account screen asks for confirmation before calling `supabase/functions/account-delete`.
After verification the function deletes the authenticated account. Trigger `play_user_gone`
on `auth.users` calls `public.play_forget(id)` to remove the player's records and clear
their realm, duel and Siege seats. The database reserves this operation for the service.
The game endpoint rejects `account.forget` so an active account cannot reset Daily entries
or the five-banner limit. Tests simulate deletion through the internal store and check
the database trigger separately.

## Tests

```
node --test tests/server*.test.mjs tests/public-looks.test.mjs
node tests/looks/hosted.mjs     # two browsers and two scripted guests on 127.0.0.1:8285, needs a web export
node_modules/.bin/tsc -p .cache/server-check/tsconfig.json     # {"extends":"../../tsconfig.json","include":["../../server/**/*.ts"]}
.cache/tools/node_modules/.bin/deno check --node-modules-dir=manual supabase/functions/play/index.ts
```

Every rule runs on the memory store and again on the real migration in a scratch
PostgreSQL, called as `service_role` the way PostgREST calls it. The SQL half needs a pg
client config in `.cache/postgres/local.json` (or the file named by `PLAY_PG`) with the
`pg` package beside it. Each test process creates and drops its own database
`play_test_*`. Without a database those tests are skipped and say so.

## Not verified

- The Edge Function was type-checked with Deno, not run or deployed. Untested: supabase-js
  `rpc` through real PostgREST, `auth.getClaims` against real signing keys, and whether
  deploy bundles the imports from `server/` and `packages/` outside `supabase/functions`.
- Realtime delivery. The tests prove which rows are broadcast and who passes the policies,
  against stand-ins for `auth` and `realtime`, not against Supabase's own schemas.
- Public looks ran on the memory store, on scratch PostgreSQL and in two browsers against the
  local host. Not run: `play_looks` through real PostgREST, the two Edge Functions with it,
  and a real purchase reaching `store_snapshots`.
- Production readiness and full infrastructure review remain open. Local reviews covered settlement, retries, attack limits and late Siege results.

## Before going live

- Apply the migrations in timestamp order before deploying the play and rooms functions. Keep `verify_jwt` on.
- Schedule `select public.play_sweep()` as `service_role`. Nothing calls it yet.
- Polling Siege at 500 ms is two function calls a second per player.
