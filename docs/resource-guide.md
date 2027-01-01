# Resource bar labels

`packages/game-core/resourceGuide.ts` holds the names and help text for Banners, Scouts and Gold in en, bs, hr and sr. Check it with `node --no-warnings --test tests/resource-guide.test.mjs`.

## Rules behind the text (`packages/game-core/world.ts`, read 1 January 2027)

| Resource | Belongs to | Comes from | Goes on |
| --- | --- | --- | --- |
| Banners | Each player | 5 (`BANNERS`) when joining and again at each UTC day change | One per legal attack attempt, whether it wins or loses |
| Scouts | Each player, kept into the next season | +1 from `finishRound` per verified round, losses and War included | One to reveal an unseen hex (`scout`) |
| Gold | The whole crew | Hourly income from held land (market +20 %, festival landmarks ×4), relics +20 (+40 in relic rush), first ruin clear +50 (+100 in rich ruins) | Buildings, 36–96, and optional 50-gold Lantern Fair contributions |

The personal map (`src/campaign.ts`, `src/Game.tsx`) and the shared realm (`server/engine.ts`) both apply these rules.

## Caveats

- Banners refill at 00:00 UTC. The display uses UTC in every language.
- The server grants a scout only if the player is a member of the realm. The map reads the realm member’s balance. `progress.ts` keeps a separate profile total.
- Crew gold is shared, so a teammate's building can lower it.
- The Bosnian, Croatian and Serbian wording has not been checked by native speakers.
