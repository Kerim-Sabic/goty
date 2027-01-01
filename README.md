<p align="center">
  <a href="#play-on-this-computer"><img width="100%" src="docs/readme/witlands.png" alt="Witlands — Your mind builds worlds. Pip looks out over Petalreach."></a>
</p>

<p align="center"><strong>Dive for rare answers. Land a blind jump. Build a floating island.</strong></p>
<p align="center">
  <a href="#play-on-this-computer"><strong>Play</strong></a> ·
  <a href="#pick-a-game">Games</a> ·
  <a href="#petalreach">Map</a> ·
  <a href="#checks">Checks</a> ·
  <a href="#studio">Studio</a>
</p>

Witlands is a puzzle arcade for one player, two friends sharing a screen, or a crew. Pick a game and chase a personal best. If you want a longer expedition, take what you learn back to Petalreach.

<p align="center">
  <a href="#oddsea"><img src="docs/readme/nobody.png" width="31%" alt="A yellow submarine waits over a coral reef. Name a kitchen tool to descend."></a>
  <a href="#pick-a-game"><img src="docs/readme/angle.png" width="31%" alt="Instinct asks you to make 137 degrees on a full-circle dial."></a>
  <a href="#petalreach"><img src="design-log/summit-realms/Petalreach.png" width="31%" alt="Petalreach, with cherry trees, a knight and the captured Grove."></a>
</p>

<p align="center"><sub>Oddsea &nbsp; · &nbsp; Instinct &nbsp; · &nbsp; Petalreach</sub></p>

## Play on this computer

Use **Node.js 24** and Git. These instructions follow [development/petalreach](https://github.com/Kerim-Sabic/goty/tree/development/petalreach). The [stable branch](https://github.com/Kerim-Sabic/goty/tree/main) has its own setup.

```sh
git clone --branch development/petalreach https://github.com/Kerim-Sabic/goty.git
cd goty
npm ci
npm run playtest
```

**Open the exact address printed by the host.** It starts with `http://127.0.0.1:` and uses the first available port from 8150 to 8169. Leave that terminal open. Already in this branch? Start at `npm ci`.

<details>
<summary><strong>PowerShell, port selection and replaying an export</strong></summary>

```powershell
git clone --branch development/petalreach https://github.com/Kerim-Sabic/goty.git
Set-Location goty
npm.cmd ci
npm.cmd run playtest
```

To request a port, run `npm run playtest -- 8764`. The launcher also prints a shorter command to reuse that export. Use `npm run web` for an editable solo preview. The install prepares CanvasKit for Skia.

</details>

> **Local playtest** · Progress stays in that browser profile at that address. For a second seat, use a different browser profile on the same computer and port. Restarting the host ends shared matches. The preview uses an in-memory server with live accounts and checkout disabled. [Playtest guide](store/PLAY.md) · [Configuration](docs/environment.md)

## Oddsea

**How deep can you get on five answers?** A yellow sub hangs just below the surface. In the example dive, the first question asks for a kitchen tool, appliance or vessel. A spoon will get you moving. A *cezve*, the little pot used to brew Turkish coffee, can take you much deeper.

Choose **Play → Oddsea → Endless**. One answer locks in per question. A rarer answer takes you farther, with one metre for every point. Tap the sub to send a sonar pulse or use **Clue** for a different way into the question. **Quick dip** plays a single question.

For the kitchen opening, append `?game=nobody&mode=endless&difficulty=easy&seed=96&edition=discovery-1&variant=dive-1&locale=en&solo=1` to the local address. In Settings, choose English, Bosanski, Hrvatski or Српски.

<details>
<summary><strong>See the five answers from a 371 m dive</strong></summary>

<p align="center">
  <img src="docs/readme/twilight.png" width="41%" alt="The submarine in twilight after the second drop.">
  <img src="docs/readme/city.png" width="41%" alt="The submarine reaches the sunken city on the fifth answer.">
</p>

| Stop | Question | Answer | Drop | Depth |
| ---: | --- | --- | ---: | ---: |
| 1 | Kitchen equipment | Cezve | 84 m | 84 m |
| 2 | A chemical element | Neon | 43 m | 127 m |
| 3 | An animal that can grow horns | Yak | 64 m | 191 m |
| 4 | A UN member state | Palau | 96 m | 287 m |
| 5 | A seasoning or herb | Anise | 84 m | **371 m** |

The arcade records the rounded average, **74/100**. This English guest run used the starting estimates. Rarity depends on the prompt, language and any answer sample saved with the round.

</details>

[Dive guide](docs/oddsea.md) · [Regional vocabulary](docs/discovery-field.md) · [Missing answers](docs/review-discovery.md) · [Scoring and replay](docs/gameplay-editions.md)

## Pick a game

Choose from eight games in **Play**. The full list also includes Cluefall, individual practice and your favourites.

| Game | Your move |
| --- | --- |
| [Oddsea](#oddsea) | Pilot a sub through the reef, twilight and a sunken city. |
| [Instinct](docs/instinct-circle.md) | Recreate an angle, predict a disappearing ball or draw a circle. Practise any of 16 trials. |
| [To Scale](docs/scale-sequence.md) | Resize an object from a visual reference, then compare it with the real measurement. |
| [Touchdown](docs/atlas-edition.md) | Steer a landing toward one of 156 destinations. Use the distance and bearing to improve. |
| [Lockpick](docs/word-edition.md) | Read the letter feedback and open a five-dial lock in six tries. |
| [Lasso](docs/link-edition.md) | Separate four groups of words. A tempting connection can leave the rest impossible. |
| [One Line](docs/line-coach.md) | Visit every cell in one path. Rewind a wrong turn on a local practice board. |
| [Top That](docs/compare-edition.md) | Choose a winner, then judge it against a closer rival. Five topics make a run. |
| [Cluefall](docs/cluefall-knowledge.md) | Answer early for more points or uncover another clue. Try 72 knowledge cards and 14 illustrated riddles. |

**A two-minute challenge** · Append one of these routes to the host address. Share the same seed to compare attempts.

| Challenge | Route |
| --- | --- |
| Can you make 137°? | `?instinct=create&seed=137&locale=en` |
| Where will the ball land? | `?instinct=landing&seed=8&locale=en` |
| How round is your freehand circle? | `?instinct=circle&seed=137&locale=en` |

[Three standalone offline challenges](creative/playable/README.md) · [Precision practice](docs/precision-practice.md) · [Gameplay research](docs/gameplay-decisions.md)

## Petalreach

The first size challenge pairs Pip with a football. Adjust the object, lock it in and try to capture the Grove. **Pip’s bridge** leads to [the canal](design-log/canal/README.md). Or go straight to `?expedition=survey` to measure between brass posts, carry water to the garden and open the market. The longer `?expedition=1` route offers the same four outfits after three measurements.

**Map** connects [six realms](design-log/summit-realms/). Choose a [wardrobe collection](design-log/realm-wardrobe/README.md), inspect discoveries in the Atlas or scout a [frontier](design-log/frontier/README.md) in the 28-day campaign. Settings includes Calm, larger text, reduced motion and separate feedback controls.

**Play together** · As an offline guest, finish an Easy Oddsea dive and choose [Guess mine](docs/nobody-friend.md) on Results. Seal a decoy beside your strongest answer and pass the phone. For a longer contest, invite a second player to a duel or open Crew for Siege and [Saturday battles](design-log/crew-battles/README.md).

[Mastery](design-log/shared-mastery/README.md) · [Night lighting](design-log/atmosphere/README.md) · [Spoiler-free sharing](design-log/moment-reveal/README.md) · [Offline recovery](docs/retry-timing.md)

## Checks

```sh
npm run check
npm test
```

See the [current build](CURRENT_STATUS.md), [changelog](CHANGELOG.md) and [release checklist](NEEDED.md). The [five-year calendar](docs/current-runway.md) measures repetition. The [skill lab](docs/edition-skill.md) compares scripted players with the server. Enjoyment and retention still need evidence from people.

<details>
<summary><strong>Integration tests, mobile exports and portable builds</strong></summary>

- Follow the [server guide](server/README.md) for disposable PostgreSQL fixtures and the checks that otherwise skip.
- Install Chromium and WebKit with `npx playwright install chromium webkit`. With the local host on port 8764, run `node tests/three-shots-play.mjs 8764 both`. See [browser verification](design-log/launch/README.md) and [two-tab recovery](design-log/tab-progress/README.md).
- For portable builds, use Python 3.12. Substitute the export directory printed by the launcher for `WEB_DIR` in `python tools/pack.py WEB_DIR` and `python -B tests/portable.py WEB_DIR`. The extracted [ZIP](store/PLAY.md) requires Node 24 and no dependency install.
- Read the [mobile source kit](docs/mobile-kit.md) and [Hermes export guide](docs/mobile-export.md) before preparing native builds. Signing and physical-device checks remain separate.
- The audio check uses FFmpeg and FFprobe. The [content calendar](content/calendar/README.md) documents the editorial checks.

```sh
node tools/native-check.mjs
node tools/season.mjs
node tools/calendar.mjs
python audio/verify_bank.py
```

</details>

## Studio

| Area | Guides |
| --- | --- |
| Game and server | [Shared rules](packages/game-core/) · [Expo screens](src/) · [Decisions](DECISIONS.md) · [Historical ruler study](docs/studio/README.md) |
| Art | [Realms](art/realm/README.md) · [Wardrobe](art/wardrobe/README.md) · [Celestial heroes](art/celestial-heroes/README.md) · [Monthly looks](art/monthly/README.md) |
| Sound and film | [Audio](audio/README.md) · [Cinematic title](creative/animatics/title.md) · [Web moments](docs/moments.md) · [Native clips](docs/nativeMoment.md) |
| Production | [Review register](docs/quality-register.md) · [Economy research](docs/monopoly-go.md) · [Cohort simulator](docs/cohort-lab.md) · [Store kit](store/listing/README.md) |
| Credits | [In-game credits](design-log/credits/README.md) · [Asset sources](docs/credits.md) · [Audio release requirements](docs/audio-production.md) |

<sub>Cover art from the Witlands cinematic. The gallery shows the web game. This branch is a development playtest.</sub>
