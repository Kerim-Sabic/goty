# Personal island scores

The grove shows its score and the first unclaimed plot in Previous order. If all other plots are claimed, only the grove remains marked. Selecting another plot shows its score alongside the grove. This gives a stable way back and leaves the sculptures visible. No plot is ranked by answer, difficulty or predicted reward.

The Scores toggle uses a compact **123** face when space is tight, a localized accessible name, and an underline plus mint text when active. All 14 plot buttons keep their spoken scores. Visible badges are secondary tap surfaces with no extra keyboard stops. The personal map opts in through `allScores`. Crew territory, previews and shared visits retain their own behavior.

## Browser replay

Run one process at a time from the project root. The baseline defaults to 8588 and the integrated version to 8590. Override with `GAME_URL=http://127.0.0.1:PORT/` using a numeric port.

```sh
node tests/island-markers.mjs --before
node tests/island-markers.mjs --before --webkit
node tests/island-markers.mjs
node tests/island-markers.mjs --webkit
```

Each case starts with an isolated guest, taps +1 then Lock, and inspects the settled map. The baseline records the original 14 plaques. The live check requires two on entry, tests all 13 other plots without a plaque, touches the score switch, compares all 14 numbers with accessible labels, and tests Space, Enter and navigation arrows. The saved round count must stay at one.

Evidence goes to `.cache/quality/mesa/markers/<port>/`. Compare the same engine and viewport across ports. Browser locales are explicit because the query alone can leave the map in English. The cases cover Serbian large at 320×568 and 568×234, English at 390×844, Croatian large at 432×850 and Bosnian large at 390×844.

These are browser touch and DOM accessibility checks. They do not measure physical screen-reader announcements, player comprehension, or an island with every plot claimed.
