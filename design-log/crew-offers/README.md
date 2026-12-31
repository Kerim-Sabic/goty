# One crew, one market

Two players see 88 gold and choose the same 84-gold market. The server accepts one request. We hold back all ordinary board refreshes on the second phone to check what it shows immediately.

| Earlier Serbian view | Revised Serbian view |
| --- | --- |
| ![An English refusal obscures the title while Build remains active](8475-before-webkit-rejected.png) | ![The market is marked built. The four-gold balance and localized explanation are visible together](8482-webkit-rejected.png) |

The revised response includes only the board the second player may see. It updates the balance, rate and occupied slots together. The notice fits below the disabled action and leaves Back and the navigation bar clear at 320 × 568 with large text. A new selection dismisses the message.

## A road with a watchtower

Both teammates preview Nobody Said That with a defense of 40. Neither has a scout. The main button now offers the available attack and shows its price. Earning another scout stays available near the map title.

| Language | Earlier | Revised |
| --- | --- | --- |
| English | ![The bottom button offers a scout](8475-before-chromium-road.png) | ![Road attack costs one banner](8482-chromium-road.png) |
| Serbian | ![Compact screen before the action change](8475-before-webkit-road.png) | ![Compact screen with both actions and the price](8482-webkit-road.png) |

A real local ticket opened on the selected hex with target 40. Backing out before submission left the player with five banners. Fully concealed tiles keep their old controls so the road reveals no extra scores. [Play the test](../../docs/crew-economy-play.md) or [review the simulated 28-day economy](../../docs/crew-investment.md).
