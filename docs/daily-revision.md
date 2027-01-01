# A dated edition for Nobody Said That

The client and the server support `almanac-1` for Nobody Daily. **The default is off.** No hosted schedule was set. The real registry deals 44 prompts in four languages, including [seven new sets](../content/nobody/almanac/README.md). [Five-year exposure](daily-exposure.md) fell from 79.01% to 20.45% for the previous seven days. Exhaustion still occurs within a month. [Five examples](almanac-examples.md) vary by date. The next editorial packet stays outside this edition and the app bundle.

## Pieces

| File | Role |
|---|---|
| `packages/game-core/dailyRevision.ts` | The shared contract. It has no server imports. |
| `server/engine.ts` | Stamps, hands over and replays Daily tickets. |
| `server/contract.ts` | Wire fields: `Ticket.dailyRev`, `supports.daily`, `hello.dailySchedule`, and `'upgrade'` with need `daily:almanac-1`. |
| `server/store.ts` | `TicketRow.dailyRev`. The SQL keeps the whole row in `play_tickets.data` (jsonb), so no migration is needed. |
| `supabase/functions/play/index.ts` | Reads `DAILY_REV_SCHEDULE`. Unset means off. |
| `server/registry.ts` | `Entry.dailyRevs` and `Deal.day` / `Deal.dailyRev`. |
| `tests/daily-revision-server.test.mjs` | The tests. |

## Schedule

`DAILY_REV_SCHEDULE=almanac-1@2027-02-01/2027-03-01`, with entries separated by commas.

- An entry applies from its first UTC day and stops before its `until` day, which is exclusive.
- Every entry must lie inside `[2027-01-01, 2032-01-01)`.
- Entries must be sorted and may not overlap; at most 16 are allowed.
- Only known revisions are accepted. `almanac-1` is the only one, and it applies to `nobody` only.
- A malformed value throws when the host starts.
- `readDailySchedule(env)` returns `NO_DAILY_REVS` when the variable is unset or empty.

## Rules the engine enforces

1. **Only Dailies are stamped.** The stamp comes from the UTC day of the board (`utcDate` at issue). Endless, duel, war, raid and rooms are never stamped.
2. **Capability, not choice.** A client declares `supports: {daily: CLIENT_DAILY_REVS}`. The server alone picks the rules. A forged `dailyRev` in an ask is ignored.
3. **Old clients are refused before the day is used.**
   - On a scheduled day, `round.start` without the capability answers `upgrade` / `daily:almanac-1` and writes nothing.
   - Handing over a Daily that is already dealt and stamped is refused the same way.
   - The Daily stays open for a capable build.
4. **The registry must declare the revision.** The engine issues, hands over and scores a revision only when `registry[game].dailyRevs` includes it.
   - Otherwise the scheduled days answer `game` / `Daily revision unavailable` before any write, for every client. They are never dealt legacy, so a day is never split.
   - A stored stamp that the registry lacks throws. The answer is a 500, logged, and the ticket is never settled, as with `scaleRev`.
   - `onError` reports an undealable scheduled entry when the engine is created, and `hello` announces only the entries the registry can deal.
5. **Rebuilt strictly by stamp.** `deal()` and `pluginOf()` receive the ticket plus `day` (the board day for a Daily, `null` otherwise) and `dailyRev` (the stored stamp or `null`). Today's schedule is never consulted for an issued ticket.
6. **Legacy is unchanged.** With no stamp, tickets, deals and scores are identical to before. A test checks this against the real registry.

## Checking a proposed activation

1. Ship a client build that sends `supports.daily`, deals `almanac-1` in `generateRound`, and accepts it in the finish queue, in resume, in the archive and in challenge links.
2. Ship a registry whose `nobody` entry declares `dailyRevs: ['almanac-1']` and rebuilds by `Deal.dailyRev` and `Deal.day`.
3. Set `DAILY_REV_SCHEDULE` with a `from` day that has not begun. Before any change, `startedDailyEntries(next, current, now)` must return `[]`.

Preview a proposed host configuration in a private shell. Supply the exact current value or the word `off`. These dates are examples. The command reads only its arguments, uses the real registry and leaves the environment unchanged.

```sh
node --no-warnings tools/daily-check.mjs --current off --proposed almanac-1@2027-03-01/2027-04-01 --preview 2027-03-01 --locale sr
```

Exit 0 means no started day changes. Exit 1 lists the conflicting UTC dates. Exit 2 means the input is incomplete or invalid. Neither this check nor the host inspects another deployment. The release operator must compare against the actual schedule and ensure every serving replica can replay all retained stamps. A gap or the exclusive end returns to the legacy pool.

**Rollback** means removing or shortening only entries that have not begun. Issued tickets keep their stamp, so the code that deals a revision must stay in every later build. If an entry that has begun is removed, the rest of that day is dealt legacy to new players: the Daily is split, and the operator check reports it.

## Tests

Run `node --test tests/daily-revision-server.test.mjs`. They use a manual clock and memory stores, with no network or database.

- A stand-in Nobody entry that knows `almanac-1` deals its own board from the stamp and the day.
- A copy of the real entry without `dailyRevs` plays a registry that is not ready.
- The last test follows the real registry: it expects a refusal while the entry does not declare the revision, and a dealt and scored round once it does.

The tests cover:
- schedule validation and the window bounds;
- the boundaries at midnight and at the `until` day;
- ten kinds of old or odd clients;
- concurrent retries;
- repeat finishes;
- restarts with the schedule rolled back;
- restarts with the code rolled back and then restored;
- unknown stored stamps;
- registries that are not ready.

## On the device: journal, saves and archive

| Where | What it keeps |
|---|---|
| `src/finishQueue.ts` | Keeps a receipt with `dailyRev` only as the host issues it. Any other stamped ticket is not journaled, and it is dropped when read back. Unstamped receipts are unchanged. |
| `packages/game-core/progress.ts` | `Entry.dailyRev` and `Save.nobodyDays` (`{day: 'almanac-1'}`). `reward` records the day when a Nobody Daily settles with the stamp. `consumeDaily(save, game, day, dailyRev?)` records it when a stamped board is opened on the device. The first record of a day is never replaced. Other games and unknown stamps record nothing. |
| `packages/game-core/plus.ts` | `archiveRound(save, game, day, now, scaleSchedule, dailySchedule)` decides the revision for an archive replay. |

**What the journal accepts.** A receipt with `dailyRev` is kept only if all of these hold:
- the stamp is `almanac-1`;
- it is a Nobody `daily` in both kind and mode, at `medium`;
- it has no `scaleRev`;
- its variant is none or `day`;
- its day is a real UTC day in `[2027-01-01, 2032-01-01)`;
- its seed is `dailySeed('nobody', day)`.

**How the archive decides.** `archiveRound` uses the host schedule only for days this device never opened:
1. A recorded revision wins, whatever the schedule says now.
2. A day opened or played without a record stays legacy.
3. A day never opened follows the host's schedule. The default is none, and a malformed schedule counts as none.
4. A record this build does not know returns nothing, so it is never replayed under other rules.

An unstamped result has the same shape as before.

### Integrated client

The service declares support on Nobody Daily starts. Game settlement saves the stamp with the board day, preferring the server's Daily date and then the issued ticket date. The archive uses the recorded stamp. A local start without server information is a legacy unranked attempt. Saved scores never depend on the current schedule.

Links carry the board date, seed and edition. A duplicate or unknown stamp, a mixed Scale stamp or an inconsistent seed cannot start a stamped challenge. No ticket key or player answers go into a link. A challenge copy reuses the questions with a fresh local panel. An issued attempt and a journal retry instead use their frozen snapshot.

### Device tests

Run `node --test --test-concurrency=1 tests/daily-revision-replay.test.mjs`. It covers:
- `consumeDaily` and `reward`: first record wins, other games and unknown stamps record nothing, unrelated fields are untouched;
- archive precedence: a recorded day survives a schedule rollback and a restore without history; an interrupted stamped start keeps its revision; played unstamped days stay legacy;
- malformed host schedules;
- journal acceptance and 18 kinds of rejected tickets;
- end to end with the stand-in registry: issue, a lost reply, reload, a host restart with the schedule off, a repeat settle, the save record, and an archive replay of the same board.

### Cross-checks on 1 January

- `tests/almanac-live.test.mjs` exercises the actual registry on memory and scratch PostgreSQL. A board opened 2.7 seconds before UTC midnight finished after midnight on a restarted host with its schedule disabled. The wrong board's answers were refused without settlement. Replaying the correct result recorded each observation once and the original board stayed unchanged.
- Run `node tests/almanac-play.mjs` with `GAME_URL` pointing at a local web export served by `tools/host.mjs`. Every request to the play endpoint is answered by an isolated in-memory engine. The test checks 40 prompt presentations, all seven added subjects, 200 alternative answer labels, four dropped replies followed by reload, four direct submissions and challenge links. Chromium and WebKit passed English and Serbian retries and direct Croatian and Bosnian attempts. Device timing, external accounts and live crowd estimates remain unverified.
