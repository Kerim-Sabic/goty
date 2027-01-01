# Short screens in Nobody Said That

With large text at 568 × 234, the previous layout on port 8534 put the Next button partly below the screen. At both 568 × 234 and 320 × 315 the accepted name disappeared in all 16 runs. A player could finish without seeing which answer the game had matched.

When the board has at least 550 CSS pixels of width and less than 530 of height, the prompt, audience, score and accepted answer now stay together on the left. The input and feedback occupy the right. In a narrow window the example list gives up space first. Scroll it while keeping the match and Next in place. On the 320 × 260 check, the first example was visible before scrolling.

## Reproduce

Run against a local guest export in the project root. Set `GAME_URL` to the appropriate loopback host for each run.

```powershell
$env:GAME_URL='http://127.0.0.1:8534/'
node --no-warnings tests/nobody-room.mjs --before
$env:GAME_URL='http://127.0.0.1:8538/'
node --no-warnings tests/nobody-room.mjs --strict
node --no-warnings tests/quiz-input.mjs --strict
```

The two standard sizes run in English, Bosnian, Croatian and Serbian on Chromium and WebKit. Strict mode adds Serbian at 550 × 234, 844 × 390, 320 × 260 and 320 × 420 in each engine. It rejects a lost retry keystroke, clipped text, a missing or overlapped answer and primary controls with less than 44 CSS pixels exposed along either axis. The check brings all five examples into view in turn, opens and closes the explanation, continues and compares the single new history record to core scoring.

Port 8538 passed all 24 short-window runs with the expected scores of 62, 96 or 100. The eight [quiz journeys](quiz-input.md) also passed. Captures and text rectangles stay under `.cache/quality/amrudin/short-answer/<port>/`. Window height simulates available space. Actual keyboard animation, native font metrics, physical touch and insets need device checks.
