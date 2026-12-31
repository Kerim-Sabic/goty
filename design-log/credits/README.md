# Credits in the game

Open **Settings → Credits and licenses**. A player looking for the island models, typefaces or source data can read the short list first. The rest of the component names have their own searchable page. Back returns to the same search and list position.

## A missing island

On the first offline run, the header had an empty hole beside Witlands. The game had already loaded the text but the island picture still needed a request. The second version reserves the same space with a gold W. The island replaces it when it loads. A nonbreaking space keeps “React Native” together on compact screens.

| Earlier compact screen | Offline fallback |
| --- | --- |
| ![Empty space left of Witlands](before.png) | ![Gold W in the space, Serbian large type at 320 px](ready.png) |

## Finding a source

| Loaded island | Search and library names |
| --- | --- |
| ![English credits with an island badge](island.png) | ![Serbian search field and wrapped package names](search.png) |

The original text is selectable. Searching ignores letter case. The [browser journey](../../tests/credits-play.mjs) compares the downloaded code's display with the original notices after disconnecting in Settings. All eight browser and language combinations preserved progress, search state and keyboard focus. These pictures are Chromium and WebKit captures. See [platform coverage](../../docs/native-notice-review.md) for the separate binary checks and the remaining release work.
