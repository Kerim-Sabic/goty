# Server

The authority for everything other players can see: rounds and the daily, War, duels and
Siege. The app sends moves. The server owns seeds, time, scores, banners and captures.

Nothing here is deployed. No remote project was touched.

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

## What the server enforces

- **Time** is measured from the deal to the receipt of the moves. The app's clock is never
  used. Faster than the game's floor is `too_fast`, after `expiresAt` is `expired`.
- **A key settles once.** Sending it again returns the stored result with `repeat: true`.
- **Daily**: UTC day, seed `dailySeed(game, day)`, medium, no variant, one per player and
  game. It locks when dealt. One that ran out counts for nothing.
- **Nobody Said That** is scored against answer counts frozen at UTC midnight. The ticket
  carries them. Reports ("my answer should count") are capped at 20 a day and exported
  per finished day with `play_disputes(day)` in the format `tools/calendar.mjs` imports.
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

## Realtime

Private Broadcast topics, written by the database only:

- `user:<id>`: event is the feed type, payload is the stored `Feed` item. Catch up with op `sync`.
- `siege:<match>`: event `state`, for seated players, on visible changes.

Client: `await client.realtime.setAuth()`, then `client.channel(topic, {config: {private: true}})`.
In the dashboard turn off Realtime Settings, "Allow public access".

## Account deletion

`supabase/functions/account-delete` needs no change. Trigger `play_user_gone` on
`auth.users` calls `public.play_forget(id)`: the player's rows go, and their id is taken
out of their realm, duels and Siege seats. It never blocks the deletion. Op
`account.forget` does the same without deleting the account.

## Tests

```
node --test tests/server*.test.mjs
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
- No independent review.

## Before going live

- Deploy the migration, then the function. Keep `verify_jwt` on.
- Schedule `select public.play_sweep()` as `service_role`. Nothing calls it yet.
- Polling Siege at 500 ms is two function calls a second per player.
