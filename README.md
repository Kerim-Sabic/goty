# Witlands

Play a puzzle, claim a piece of a floating island and help a crew hold the frontier.

[![Petalreach, the first realm](design-log/summit-realms/Petalreach.png)](design-log/launch/README.md)

## Try the rebuilt arcade

Choose **Nobody Said That** for a rare-answer round, or **Instinct** for five daily judgments. Open the Play options to practise any of 16 instruments, change difficulty, explore a region or try [Cluefall](docs/cluefall-knowledge.md). Its quiz gives you 24 sets before an answer repeats. Your first score on a solo board stays in its recent history.

To play [Circle](docs/instinct-circle.md), choose **Play → Options → Choose a trial → Circle**. Draw one loop around the center dot through the gold diamond. Points mode lets you place individual vertices.

In [Nobody Endless](docs/discovery-field.md), try a regional answer. For example, name *bisernica* on an instrument question and choose whether to count it as a tamburica. The estimate uses one identity across spellings.

[Try three offline challenges](creative/playable/README.md) · [Play modes and verification](docs/gameplay-editions.md) · [Daily coverage](docs/current-runway.md) · [Scoring comparisons](docs/edition-skill.md) · [How we picked the mechanics](docs/gameplay-decisions.md)

## Play on this computer

Use Node.js 24. From the repository root, run the commands below. The install step prepares CanvasKit for Skia. Leave the host running and open [Witlands](http://127.0.0.1:8150/).

```sh
npm ci
EXPO_OFFLINE=1 EXPO_NO_DOTENV=1 npm run build -- --output-dir .cache/preview
node tools/host.mjs .cache/preview 8150
```

In PowerShell use the following equivalent for the build step.

```powershell
$env:EXPO_OFFLINE='1'
$env:EXPO_NO_DOTENV='1'
npm.cmd run build -- --output-dir .cache/preview
```

The local host binds to loopback. Use a second browser profile for a second seat. Two tabs in one profile share a player. Browser progress persists locally. Stopping the host ends shared matches. Run `npm run web` for an editable solo preview. Live accounts and checkout require a [separate configuration](docs/environment.md).

To make a portable test build, run `python tools/pack.py .cache/preview` with Python 3.12. Extract `dist/Witlands-playtest.zip` and follow [the playtest guide](store/PLAY.md). The extracted server needs Node 24 and no dependency installation. Run `python -B tests/portable.py .cache/preview` to verify two identical builds, a standalone host and refusal of fixture inputs. [Studio V2](docs/studio/README.md) reproduces the historical ruler experiment. The [live review register](docs/quality-register.md) builds an offline, editable checklist from the current Git revision. The [population simulator](docs/cohort-lab.md) separates game rules from hypothetical play and spending.

## Play with a friend on one phone

In a local Endless round of Nobody Said That, finish with an accepted answer. On Results, choose **Guess mine**, select a plausible second answer and pass the sealed letter. Your friend sees just two names and the question. A guess reveals both estimates. The original score stands. [Handover and keyboard checks](docs/nobody-friend.md) cover the private screens and their return to Results.

## Petalreach

Open [the survey](http://127.0.0.1:8150/?expedition=survey) to measure the canal between two brass posts. Any estimate lets Pip cross. Route water through the garden, open the market and pick a free Canal Keeper. The [comparison route](http://127.0.0.1:8150/?expedition=1) offers the same four outfits after three measurements. The default opening remains available at the root. Both routes use the same personal island. [First map frame and night lighting](design-log/atmosphere/README.md) · [Offline replay checks](docs/retry-timing.md).

## The first five minutes

1. **To Scale** starts with Pip and a football. Resize the right object and press **Lock size**. Beat 42 to capture the grove. Choose **Pip’s bridge** for [the crossing](design-log/canal/README.md) or press **Play again** to size a TV, then use the TV as a reference for the fridge.
2. **Play** opens eight games. Find an unusual answer in Nobody Said That, turn letter dials in Lockpick, fill the board in One Line, steer a landing in Touchdown, group words in Lasso, try three precision challenges in Perfect or follow the shrinking gaps in Top That. Choose **To Scale → Endless → Metre Challenge** for five estimates against a one-metre stick. The middle score counts and your campaign stays unchanged. **Perfect → Endless → [Precision practice](docs/precision-practice.md)** gives you three tasks, then lets you repeat the weakest one without changing the original score. Try [the flightless bird round](http://127.0.0.1:8150/?game=nobody&seed=25&mode=endless&locale=en).
3. **Hero** shows a named outfit chest after three completed games. Wear the reward and find the hero on the highest terrace. **Island wardrobe** has [six collections](design-log/realm-wardrobe/README.md), each with four earnable outfits, four previews and a matching companion for each look. The Atlas keeps discoveries. Settings offers English, Bosnian, Croatian, Serbian Cyrillic, Calm, larger text, reduced motion and separate feedback controls.
4. **Map** switches between [six realms](design-log/summit-realms/). The opening island is personal. **War map** opens a 28-day campaign with scouting, buildings and captures. A tie favors the defender. If a visible defense is 100, [find another frontier](design-log/frontier/README.md) or return when it weakens. **Crew** leads to Siege. Players can invite friends to a round, start a duel or agree to fill an open Siege lobby with labeled bots. On Saturdays, [choose a neighboring crew](design-log/crew-battles/README.md) to fight for a flag. Open **Hero → Season rewards → Mastery** to [check the flag and solo route](design-log/shared-mastery/README.md). Return to your personal map from Crew to resume your own campaign.
5. **Share** opens a [spoiler-free card or movie](design-log/moment-reveal/README.md) with the equipped hero. A perfect result challenges a friend to match it. A loopback link works on this computer.

## Checks

```sh
npm run check
npm test
node tools/native-check.mjs
node tools/season.mjs
node tools/calendar.mjs
python audio/verify_bank.py
```

The last command requires FFmpeg and FFprobe. The [server guide](server/README.md) explains which database tests skip without a disposable PostgreSQL fixture. The [calendar](content/calendar/README.md) separates automatic checks from editorial review. For browser tests install the Playwright Chromium and WebKit binaries, set `GAME_URL` to a local test build and use [the capture and verification guide](design-log/launch/README.md).

The [mobile source kit](docs/mobile-kit.md) rebuilds both platform exports from a smaller, verified input set. Use the [mobile export guide](docs/mobile-export.md) to check both Hermes bundles, keep maps private and compare every packaged asset. The [two-tab walkthrough](design-log/tab-progress/README.md) shows recovery after a lost response or a full save area.

Check [current status](CURRENT_STATUS.md) and the [development changelog](CHANGELOG.md) for tested builds. The [release checklist](NEEDED.md) identifies the remaining device, service, store and editorial work. An Expo export tests bundling. Store delivery requires native release binaries and signing.

## Source guides

- [Rules shared with the server](packages/game-core/) and [Expo screens](src/)
- [Economy and retention research](docs/monopoly-go.md), [product decisions](DECISIONS.md) and [store submission kit](store/listing/README.md)
- [Realms](art/realm/README.md), [wardrobe](art/wardrobe/README.md), [celestial heroes](art/celestial-heroes/README.md) and [monthly looks](art/monthly/README.md)
- [Sound production](audio/README.md), [credits in Settings](design-log/credits/README.md), [asset sources](docs/credits.md), [web sharing](docs/moments.md) and [native clips](docs/nativeMoment.md)
