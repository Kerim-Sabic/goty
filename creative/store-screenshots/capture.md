# Store campaign captures

`capture.mjs` captures eight real scenes from the running guest web build, in four languages at two sizes. These are internal web captures for layout review. Review the same scenes on signed devices before submission.

## Run

```sh
node creative/store-screenshots/capture.mjs 8724 [tall|compact|all] [en|bs|hr|sr|all]
```

- **Output:** `.cache/quality/claude/campaign01/{tall,compact}/{en,bs,hr,sr}/NN-scene.png`, with a `manifest.json` per folder and one run manifest.
- **Trial runs:** set `CAPTURE_OUT` to write somewhere else.
- **Files are never overwritten.** When resuming, the tool checks the profile, locale, first guess, scene paths, sizes, hashes and expected text before reusing a complete set. If a file is missing, changed, or a capture stopped before writing its manifest, leave that folder intact and choose a fresh `CAPTURE_OUT`.
- **One Chromium runs at a time,** with one fresh context per size and language, in serial order.
- **Free memory** (above 7 GB commit and 10 GB physical) is checked before each context. A dip is retried for up to a minute, then the run stops.

## Sizes

- tall: 440×956 CSS at 3×, giving 1320×2868 px.
- compact: 360×640 CSS at 3×, giving 1080×1920 px.

## Scenes

All scenes come from genuine play, with nothing written into storage.

| File | How it is reached |
|---|---|
| 07-pip | Fresh save, `/?locale=L`. Pip is sized up with six + steps (28 cm), before locking. |
| 01-bloom | Lock size. The grove is captured and blooms on the map, showing the score (90). |
| 02-fridge | Play again. The TV round is locked, and the next round is the fridge. |
| 06-treasure | After three real rounds the app is relaunched, Hero → Outfit chest → Open chest, then the reveal. |
| 04-arena | `?game=nobody&seed=25&mode=endless&locale=L`. The answer is the localized name for Emu (Q93208), giving the hands and "five you missed". |
| 03-siege | `?game=siege&size=5&seed=25&locale=L`, a 5v5 practice with bots, at the first shot choice. |
| 05-globe | `?game=touchdown&seed=1&locale=L`, the loaded globe. |
| 08-lock | `?game=lockpick&seed=25&locale=L`. A player enters PETAL, BREZA, TRAVA or БРЕЗА. Each real first guess locks at least one dial. |

## Network

- Requests are limited to loopback GET on the chosen port, plus data: and blob: URLs.
- `/_play`, service workers and WebSockets are blocked. Each context recorded 6 blocked requests, all `POST /_play`; the script fails on any other blocked request.
- Because of that, the app shows a real "Connection interrupted" notice. The script taps that notice, which is its own dismiss control, before each shot.

## Checks for every PNG

- **Image:** exact pixel size, 24-bit RGB with no alpha, a complete PNG (`inspect` from `tools/store-scenes.mjs`), and a sha256.
- **Layout:** the scene's anchors are visible and inside the viewport, fonts are ready, every image decoded with none broken, and there is no sideways overflow.
- **Language:**
  - expected strings from the app's `translate()` or the core's Nobody result must be on screen;
  - Serbian text must be at least 60% Cyrillic;
  - bs, hr and sr text must differ from the English capture of the same scene.
- **Errors:** no page errors.

## Result (2027-01-01, guest build on 8724)

- 64 of 64 captures passed: 2 sizes × 4 languages × 8 scenes. The full run took 15:58:33–16:01:30 UTC and wrote 120.4 MB.
- Contact sheets of all eight sets were inspected by eye.
- No scene needed a substitute.

## Limits

- Chromium on Windows only. These are not native iOS or Android renders.
- There is no server, so no live opponents or real Nobody answer counts.
- Nobody hands differ by language because the estimates do: with the same Emu answer, the Emu captures show 17, 69, 75 and 76 hands across the four languages.
- In bs, hr and sr the outfit name keeps "Emberfall" (for example "Emberfall · Vitez"). That is the app's own naming.
- Siege shows its real 0:59 turn clock.
