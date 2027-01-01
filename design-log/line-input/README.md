# One Line · draw, correct and turn

These captures use the same seed, Serbian large text and browser. In the first pair the player drew eight cells, returned along the same line twice, then tapped Undo. On the left, Chromium lost that tap and kept six squares. On the right, the line ends one square earlier, as requested.

| 8519 · before | 8522 · after |
| --- | --- |
| ![Undo missed, six filled](undo-before.png) | ![Undo removes one cell, five filled](undo-after.png) |

The player held square 21 and turned the phone sideways. Previously, the bottom of the board and both correction buttons were below the screen. Moving the original contact 16 more pixels after rotation took the line back to 19 squares. Now the chalk rests on the frame. The same motion leaves all 21 cells filled until the next stroke starts.

![Old portrait layout through a short window](rotate-before.png)

![All 21 cells preserved in the new split layout](rotate-after.png)

## One move to go

A 568 × 234 Chromium window keeps Undo and Clear beside each other. A taller WebKit window stacks them. The second round uses Calm with six rows and no countdown.

![Compact five by five board in Serbian](lowest.png)

![Six by six in Calm](calm.png)

Unedited captures from the [touch and layout checks](../../docs/line-touch.md). The title, number, slate and corrective controls stay live throughout rotation. All these are browser runs.
