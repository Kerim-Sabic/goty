# Play editions

An edition is a revised version of one game's play: a new plugin, round and answer set that sits next to the legacy one. Each game has exactly one opt-in tag. Scale keeps `scaleRev` (see `scale-revision.md`) and Line has no edition.

| Game | Edition |
|---|---|
| nobody | `discovery-1` |
| perfect | `instinct-1` |
| lockpick | `words-1` |
| lasso | `links-1` |
| touchdown | `atlas-1` |
| top | `compare-1` |

The shared module is `packages/game-core/playEdition.ts`. It imports nothing from the server. The seam is in `server/registry.ts`, the rules are in `server/engine.ts`, and the tests are in `tests/play-edition.test.mjs`.

## The rule: stamped once, replayed forever

- An edition is written on a ticket when it is issued, and on a duel when it is created. It is never changed afterwards. This follows the same pattern as `dailyRev` and `scaleRev`.
- No stamp means legacy.
  - Tickets and duels dealt before activation stay legacy for their whole life.
  - A stamp the host no longer deals is never scored with legacy rules.
  - `finish` throws `unknown_edition` before the floor or scoring run. The request gets a 500 (`server`), the error is logged and nothing is settled.
  - Any call that would hand out such a ticket or duel again is refused with `game` and reason `Edition unavailable`.
- A ticket never carries `edition` together with `dailyRev` or `scaleRev`. The registry throws if both are present.
- All six entries are wired. New clients send the supported tags from `currentPlay.ts`. Older tickets retain their original rules.

## Who gets an edition

| Kind | When stamped | Client without support |
|---|---|---|
| Endless (`round.start`) | Always, when the registry entry offers the edition and the client declares it | Gets legacy; never refused |
| Duel create | Same as Endless. The duel keeps the stamp, and `duel.start` passes it to each ticket | Creator gets a legacy duel |
| Duel join, start, reopen | The duel's stamp | Refused `upgrade`, `need: 'edition:<tag>'`, before the seat or anything else is consumed |
| Daily | Only if the configured schedule covers the board's UTC day | Refused `upgrade` before the attempt is consumed |
| War attack, raid | Only if the schedule covers the UTC day of issue | Refused `upgrade` before a banner is spent |
| Rooms | Never: room deals carry no edition | n/a |

- A variant round (for example a themed Lockpick) stays legacy unless the entry's `editionVariants` pattern matches the variant.
- Retries and reopened rounds replay the stored ticket, so they keep the original stamp, or the lack of one.
- All ranked players of one day get the same stamp, so the board is never split.

### Client support

A client declares what it can play with `supports: {editions: [...]}` on any ask. `CLIENT_EDITIONS` is the full list. The server ignores anything other than known tags, and reads at most 16 entries.

`hello` answers with:

- `editions`: the tags the registry currently deals for casual play;
- `editionSchedule`: the configured ranked entries the registry can deal.

A scheduled edition the registry cannot deal is not sent. It is logged through `onError` as "Edition scheduled that the registry cannot deal", and a Daily or war round for it is refused with `game`, never silently dealt as legacy.

## Ranked activation schedule

- The variable is `PLAY_EDITION_SCHEDULE`: comma-separated `edition@YYYY-MM-DD/YYYY-MM-DD` entries, each meaning from (inclusive) until (exclusive), in UTC days.
  - Example: `words-1@2027-03-01/2032-01-01,discovery-1@2027-03-08/2032-01-01`.
  - Days must fall between `2027-01-01` and `2032-01-01`.
  - Entries for the same edition must not overlap.
- On a hosted engine, unset or empty means off. The local in-memory preview in `tools/host.mjs` defaults to the six editions for 2027–31 and sight-1 from January 2027. An explicit empty value disables the relevant local schedule. A malformed value throws, so the host refuses to start instead of silently running without it.
- A Nobody entry must not overlap a Nobody `dailyRev` entry (`overlapsNobodyDaily`). If it does, the engine throws at start.
- `startedEditionDays(next, current, now)` lists game days a schedule change would alter that have already begun. Run it before deploying a new schedule. It must return `[]`, or a day's board would be split. The engine itself never calls it.

### Deployed entrypoint

`supabase/functions/play/index.ts` reads `PLAY_EDITION_SCHEDULE` alongside the Scale and Nobody schedules. A deployment still needs a future activation window. Endless and duels use capability negotiation independently.

Storage needs no migration. tickets are stored as whole JSON (`play_tickets.data`) and duels as JSON documents. `TicketRow.edition` is typed as a string.

## Registry seam

`server/registry.ts` adds these optional fields to `Entry`. Six entries use these fields. `tests/current-editions.test.mjs` checks the real deals, refusals, settlement and retries.

| Field | Meaning |
|---|---|
| `edition` | The one tag this entry deals. It must equal `playEdition(game)` |
| `editionPlugin` | The revised `Plugin`. It needs `validate` and `score` |
| `editionRound(deal, snapshot?)` | Builds the round. Without it, `editionPlugin.generate(seed, difficulty, locale, mode, variant)` is used |
| `editionAnswers(deal, round, moves)` | Like `answers`. Return plain prompt ids: the engine adds the count prefix |
| `editionFloor` | Optional. Defaults to `floor` |
| `editionVariants` | A RegExp of the variants the edition also covers. Default: none |
| `editionRoster(prompt)` | Nobody only. The edition's answers for a prompt. Throws for an unknown prompt |
| `editionMatch(prompt, text, locale)` | Nobody only, for reports. Returns `{qid, corrected}` or `null` |

- `dealsEdition(entry, game, tag)` is true only when all the required parts are present. Nobody needs `editionRoster` because it has a snapshot.
- Only then is the edition offered or scheduled.
- `pluginOf`, `deal`, `floorOf` and `answersOf` dispatch on `deal.edition`. An edition round is never scored by the legacy plugin, and a legacy round never by the edition plugin.

For Nobody, import `discoveryRoster` and `discoveryMatch` from `packages/game-core/rare.ts` in the entry definition. Do not import them from `discovery.ts`, which To Scale uses and which stays untouched.

```ts
nobody: {...legacy, edition: 'discovery-1', editionPlugin: rare, editionRound: (d, snap) => ...,
  editionAnswers: ..., editionRoster: discoveryRoster, editionMatch: discoveryMatch}
```

### Per-game requirements

- **Nobody:**
  - `editionRound` must return a round with `.snapshot`. The ticket's snapshot is taken from the dealt round.
  - Edition counts are stored under the prefix `d1.` (`COUNT_PREFIX`), so they never mix with legacy counts.
  - `snapshotFor(locale, cutoff, edition)` keeps only the `d1.` keys, strips the prefix and keeps only qids that `editionRoster` lists. The legacy snapshot ignores every `d1.` key.
  - Snapshots are frozen per locale and cutoff (the start of the UTC day) the first time they are read, so every ticket issued that day sees the same counts.
  - `round.report` accepts the Discovery edition and an optional regional variant from the original ticket. Both `editionRoster` and `editionMatch` use that variant. [Report review](review-discovery.md) keeps `d1.<prompt>` separate from `d1.field-1.<prompt>` and `d1.field-2.<prompt>`. A retry returns the stored report even when the requests race. Report views restore the plain prompt and corresponding tags. Answer counts still share `d1.<prompt>`. Unsupported report tags return `bad_request`.
- **Lasso:** the board receipt digest is computed from the round actually dealt, including the edition. The edition round must be a board that `lassoBoard` can digest.
- **Links:** no raw snapshot is ever put in a link. `editionParam(game, value)` accepts only the game's own tag.

## Tests

```
node --no-warnings --max-old-space-size=256 --test --test-concurrency=1 tests/play-edition.test.mjs
```

The tests use mock registry entries: a legacy plugin that rejects edition moves and an edition plugin that requires them.

- **Dispatch:** registry dispatch, floors and answers.
- **Casual play:**
  - Endless opt-in, with no cross-scoring either way;
  - variants and capability negotiation,
  - legacy tickets and duels that stay legacy;
  - duel join refusals that consume nothing, duel start and reopen, and a join race.
- **Stamps no longer dealt:** the 500 with nothing settled, and the `game` refusal.
- **Ranked play:**
  - Daily off, scheduled, and the until and midnight boundaries;
  - concurrent Daily starts; an undealable scheduled edition;
  - the Nobody overlap refusal;
  - War stamping with no banner spent on a refusal.
- **Nobody and Lasso:**
  - Nobody `d1.` counts, the roster filter, the freeze and reports;
  - the Lasso digest from the edition round;
  - no snapshot in links.
