# Quiz choice and focus regression

## After the fix · 1 January 2027

The 8533 export passed strict checks on all four profiles for each quiz. Two taps on Show hands left the reveal open. A rejected Enter kept the input focused, and the next key appeared without a tap. Both Serbian runs displayed the entire county name over two lines. Every completed history still gained exactly one score, matching the original replay.

Next and See result occupy the previous Submit target. They accept presses 260 ms after the reveal mounts. The test sends the original double contact without any delay, then checks the next enabled target within a second in the scored run. A separate Enter can advance immediately. Holding Enter does not advance the prompt. Longer replies move the estimate control to the header to give the answer its own row.

Run `node tests/word-controls.mjs` with BROWSER set to chromium, then webkit. Both passed keyboard advance, reduced-height correction and help, eight-letter Lasso text, four languages of instructions and the incompatible host warning. The WebKit route filter now accepts a locally generated CanvasKit blob with the same origin. The previous URL prefix check blocked that blob on both 8523 and 8533, leaving the startup error message before the first question.

Run at the game root against an existing packaged web export.

```powershell
$env:GAME_URL='http://127.0.0.1:8523/'
node --no-warnings tests/quiz-input.mjs --before
# Set GAME_URL to a candidate before enforcing expectations.
node --no-warnings tests/quiz-input.mjs --strict
```

Both modes fail on harness errors. Before mode logs behavioral discrepancies. Strict also fails on any discrepancy. Inspect per-profile JSON and screenshots in `.cache/quality/mesa/quiz-input/<port>/<mode>/`. Traces omit printable characters. The private challenges allow only same-origin GET requests. The connection warning in some captures follows from blocking the local service.

## Reproduce on 8523

Use Chromium or WebKit with Serbian large at 320×568. For 390×844 English use `locale=en` and omit `large=1`.

**Nobody Said That** — `?game=nobody&mode=duel&seed=25&locale=sr&difficulty=medium&large=1`

1. Enter Хенрик Понтопидан (English run uses Karl Adolph Gjellerup). Tap twice at (160,526) or (195,796) in English. Show hands and Next prompt occupy the same rectangle. In all four profiles the second press skipped feedback. The reveal existed in the DOM for 18–109 ms before the constellations prompt replaced it. These are transition intervals, not hardware latency. No answer carried over. Consider suppressing a second activation from a rapid double tap across the button change.
2. Reload, type zzzzzzzz and press Enter. Press A without refocusing. All four lost the letter after rejection. The field blurred while the clock continued. A fresh tap allowed correction. Check `AnswerEntry` in `src/Arena.tsx`. The installed React Native Web TextInput reads `blurOnSubmit` and defaults to blurring a single-line input. Keep focus after rejection and dismiss on acceptance.
3. On prompt three submit Копривничко-крижевачка жупанија. Both compact layouts truncated the accepted answer by one 24 px line. See `webkit-sr-nobody-feedback-2.png`. Consider a full-width answer row or another line when the estimate label leaves only 171 px.

**Top That** — `?game=top&mode=endless&seed=870&locale=sr&difficulty=medium&large=1`

The ten comparisons include long names. Double choices, double Next, repeated ArrowRight, Enter and immediate choices after replacement all advanced correctly. The survivor's known value intentionally remains. The incoming value stayed hidden. The settled portrait controls passed target and label checks.

## Evidence and limits

All eight held presses released after a viewport rotation left the round uncommitted and the next settled tap worked. Chromium held touches use CDP. WebKit uses mouse holds and real browser taps. Full answers use Playwright text insertion. Rejection recovery uses a separate key press. No device keyboard or physical rotation was tested.

All eight completed histories gained one matching record. Core replay returned 100 for each Top That run and 74 for each Nobody run. The latter uses measured answer-entry intervals and recorded total duration, not exact internal prompt timestamps. The panel and recognized answer determine points. The test checks running scores and separate reveal and input states. A 2 px tolerance for the marquee accommodates compact font metrics. The feedback captures may show hands still animating.
