# Backup selections · 1 January 2027

A returning player who restores an opt-in cloud backup now gets back the outfit and capital they had chosen, if the signed-in account still owns them. Nothing else changes, and no right can come from a backup.

## Before and after

Before, `publicBackup` ran `mirrorRights(save, [])` on every copy. That set `skin` to 0 and dropped `landmark`, both when the copy was uploaded and when it was restored. A founder look (skin 17), a divine look (4), a monthly look (5–16) or a Sun/Moon capital was therefore lost, even when the account still owned it.

Now `publicBackup` keeps `skin` and `landmark` as choices ([`packages/game-core/backup.ts`](../packages/game-core/backup.ts), `chosen`):
- `skin` passes only as a safe integer in 0–63, otherwise 0;
- `landmark` passes only as a plain lower-case id string, otherwise none;
- `owned` is still emptied, as before.

`restoreBackup` then runs `mirrorRights` with the verified inventory of the active account. That is the same rule the live app applies on every purchase refresh, so what is restored is exactly what that refresh would keep.

## Why it cannot grant anything

- **The cloud copy is untrusted.** `personal_saves` is written by the player's own session under row-level security, and no server code reads it. Any value can arrive, so the copy is treated as a wish, not a proof.
- **`mirrorRights` is the only judge.**
  - A paid look or capital is kept only if the verified list holds the right item, and for monthly looks also the right hero.
  - A plan opens only the current UTC month's look unless that month was claimed.
  - An `owned` list inside the backup is never read.
- **Restore is the only way back into play.** The app's only restore path is `restoreBackup(copy, currentState.save.owned)` (`src/Game.tsx:1179`), reached from `src/Account.tsx` after `publicBackup`.
- **Odd types are cleaned first.** Before, a landmark like `{"toString":"sun"}` in a cloud row made `mirrorRights` throw a TypeError, so upload and restore threw instead of rejecting the value. Both fields are now cleaned before `mirrorRights` sees them, and such a restore ends with the free defaults.

## Tested

`node --no-warnings --test tests/backup.test.mjs` runs 12 tests: the 7 existing ones, one of them updated, plus 5 new ones. The new tests cover:
- **Returning player:** every paid look and capital comes back over the full upload, cloud JSON and restore path. This covers the founder look, each divine hero, all 12 monthly looks, the current month under either plan, both capitals, and a look with a capital.
- **Refunded or absent rights:**
  - a refund between upload and restore;
  - the wrong hero, month or capital;
  - a lapsed plan with the month never claimed;
  - retired or fake item ids;
  - a backup that claims to own everything.

  All of these restore the free defaults.
- **Untrusted data:** 16 bad skin values and 15 bad landmark values, restored for an account that owns everything. None reaches a save and none throws. Valid numbers 18–63 stay free.
- **Free and legacy saves:** a copy of a save with skins 0–3, or with no landmark or keepsakes, is byte-for-byte what the earlier rule produced.
- **Stability:**
  - copies are idempotent;
  - inputs are not mutated;
  - the stored shape still passes `shapeOfBackup`;
  - switching account between upload and restore counts only the new account's rights.

## Waiting for the store

During a signed-in restore that beats the first inventory refresh, the game holds the sanitized choice in memory. It immediately applies the verified inventory available on the device. On the next successful refresh the pending choice passes through `mirrorRights` again. A change of account clears the preference and cancels stale responses. Older builds strip the choice during restore. The refresh race on a real signed-in handset remains untested.
