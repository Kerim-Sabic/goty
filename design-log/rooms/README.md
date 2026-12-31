# Private rooms

Local verification on 31 December 2026. The service is independent of ranked games and never calls campaign settlement. The host picks the game and language. Each player gets the same medium Duel round. At least two seats are needed to close invitations. There is no countdown in the lobby. The room expires 24 hours after creation, measured in UTC.

A separate server clock starts when each player requests their round. Leaving mid-game allows a restart on the same seed with the original clock. The first valid set of moves settles that seat. The server computes score and elapsed milliseconds, including network time. Scores sort high to low, then elapsed time low to high, then seat number. Code holders can join until play starts. Standings contain only seat numbers, status, scores and times.

## Service

The loopback host forwards its own cookie identity and request body to `createRooms().call(user, ask)`. The Edge Function verifies the Supabase user and calls the same engine with the SQL store. The API accepts the following JSON operations.

- `{op:'create',game,locale,capacity:5|20}` opens a room.
- `{op:'recent'}` lists the last eight unexpired codes for this user.
- `{op:'join'|'state'|'start'|'play',code}` joins, polls, closes invites or issues a seat's ticket.
- `{op:'finish',code,moves}` replays moves using the server registry.

Guests never need Plus. Creating 20 seats checks the host's server-issued Plus snapshot at creation. The migration requires a snapshot checked within 24 hours with one minute of forward clock tolerance. A stale snapshot needs a store refresh. No entitlement is read from the game save. Expiry blocks access and discovery. Expired SQL rows remain stored until account cascade or separate retention maintenance. Host account deletion removes the room. Guest account deletion removes that seat.

## Reproduction

- `node --test tests/rooms.test.mjs` passed eight tests including replay in all 32 game/language combinations, simultaneous joins, invalid moves, duplicate finishes, stale access and the Plus fixture.
- With Metro on localhost port 8137, `node tests/rooms/check.mjs` and `node tests/rooms/check.mjs --webkit` exercised the private entry in two independent browser contexts. The fixture intercepts only its own room requests. The screenshots create, join, lobby, final and compact use that fixture.
- `node tests/rooms/hosted.mjs http://127.0.0.1:8158/` used the integration owner's web export and actual loopback cookie sessions in WebKit. The three hosted screenshots show the invitation and results. A 53–53 tie at 1368 and 1427 ms resolved to seat 1. Rejoining after reload preserved seat 2's finish.
- the integration team separately verified the migration on isolated PostgreSQL 17.12 including stale Plus, concurrency and host deletion. Local Deno typecheck and both native Metro bundles passed. No production deployment, payment or device testing.

To roll back local integration, remove the room route and host branch in the integrating shell. The app's existing duel and ranked services use separate endpoints and tables.
