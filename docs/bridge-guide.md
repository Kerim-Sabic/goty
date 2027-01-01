# Petalreach bridge guide

**Keep the bridge artwork and name the next activity.** On export 8640 the same “Bridge 3/3” and “Visit the bridge” covered four different next actions across two fresh guest journeys. A survey opens the structure immediately. Finishing the three scored sections is a separate route to the Canal Keepers. Replacing the structural count with a training count would show a completed bridge as 0/3.

## Integration

Use `bridgeGuide(save)` for the bridge hub and `bridgeGuide(save,'survey')` only for the direct survey offered just after the grove win. The helper returns `{next, compact, label}`. The key matches the existing primary Expedition action outside Details. Use compact on a short map control and label for the full localized activity name. Both use the current UI language. Preserve navigation through the hub so players keep their choice of finish, replay, wardrobe and comparison route.

| Existing entry or state | Next activity |
| --- | --- |
| Fresh grove, Pip’s bridge | Measure the gap directly |
| Returned without a book, Bridge utility | Size up Pip via Expedition. The separate Play again action still opens ordinary To Scale. |
| No survey, 1 or 2 sections | Size the TV or fridge |
| No survey, 3 sections | Measure the gap. Keepers already earned. |
| Survey, no completed canal | Water the garden |
| Completed canal, no placed ornament | Open the market |
| Ornament placed | Choose a Keeper, or redecorate if already wearing a recognized collection outfit |

When a survey exists, unfinished comparisons remain under Details. A survey result links directly to the garden or market, including on replay. It does not use the hub’s wardrobe decision. Keep the helper away from challenge links, open results, ordinary Play and other realms.

## Checks

Two fresh English guests in serial Chromium on 8640, local GETs only. The scratch audit compared the returned label with each existing hub action. This checked the baseline navigation before UI integration.

- Survey first. Back before lock created no bridge. The locked estimate showed Water the garden. Leaving at 2/25 restarted the canal at 1/25. A completed path survived reload. Leaving an unplaced decoration kept the market next. Placing it made Choose a Keeper next, with zero scored sections. A second survey preserved path, decoration and sections. The guest remained at 1 round, 48 XP and 1 scout.
- Comparisons first. Reload after each section retained 1/3, 2/3 and 3/3. Quitting before the second lock retained 1/3 and two total rounds. Completing all three brought this guest to 4 rounds, 194 XP and 4 scouts. Measuring afterward switched the hub to Water the garden without undoing Keepers eligibility.

Run `node --no-warnings --test tests/bridge-guide.test.mjs`. Tests exercise the four languages, both entry points, runtime eligibility, equipped outfits and synthetic v1 records through the existing local backup functions. All compact strings have at most 12 characters. Character counts do not establish pixel fit. No native, hosted or real account data was used.

## Integrated map check

Run `node --no-warnings tests/bridge-guide-play.mjs` with GAME_URL set to the static loopback export. Use `--before` only on 8640 to check the original generic map labels. The test runs four fresh guests serially in Chromium with large text, reduced motion and no injected progress. Only local static GETs are allowed.

On 8641 both 320×568 and 568×234 passed the map control checks for button role, accessible name, visible text, viewport bounds, center hit and text cropping. With a book, the selected plot used the full next action. After selecting another plot, the utility showed its compact form and retained the full activity in its accessible name. Both entry points led to the expected hub button. With no book, the home action retained localized Play again.

- English and Serbian went through the direct survey. The hub offered the garden, market and Keeper wardrobe in turn. Quitting before placing the ornament kept the market next. The wardrobe opened with zero scored bridge sections and the same rounds, XP and scouts as after the initial grove. A subsequent survey preserved the canal and ornament.
- Croatian and Bosnian went through the scored comparisons. The hub offered Pip, TV, fridge and canal measurement in sequence. Closing the second comparison before locking preserved one completed section. The third lock earned Keepers before the survey.

The fresh offer retained the localized Pip’s bridge name. On 8641 Chromium exposed **no measurement description** for it in any of the four accessibility trees, despite the native hint supplied in source. On 8642 the shared button provides its existing native hint through a hidden description linked with `aria-describedby` on web. The four names remained unchanged. Chromium reported “Measure the gap”, “Izmjeri razmak” and “Измери размак” for the relevant locales. The Scores button also exposed a distinct explanation of the mint mark. Each check reads the browser accessibility tree. The layout check excludes only the linked hidden description. WebKit passed the four direct visits and returns. Native screen readers were not tested. Map orientation checks cover both sizes. Puzzle completion and hub activation use portrait.
