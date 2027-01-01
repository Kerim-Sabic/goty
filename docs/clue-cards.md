# Cluefall picture deck

Private experiment. Import `clueCards` from [clueCards.ts](../packages/game-core/clueCards.ts). For each card, shuffle a copy of `[card.answer, ...card.others]` once and keep those positions as clues appear. For each ID use `scale/` plus the ID for the picture and `translate(locale, chain.find(o => o.id === id)!.name)` for the visible and spoken name. Use the same locale for `lines` and the post-choice `why`. Keep the answer-bearing card ID and reveal out of the player-facing choices.

## Picture review

I inspected the shipped WebP images in `assets/scale/`. The openings rely on the particular quartet. Swapping in an arbitrary picture can introduce a second answer.

| Answer | What separates it from the alternatives |
| --- | --- |
| teapot | Tilting the spout fills a cup. The postbox has a cap, the piano has a lid and the duck has a bill, but none pours tea. |
| postbox | News goes through the wide slot above the envelope. The arcade has coin slots, the suitcase has a tag and the camera has a lens. |
| piano | Fingers walk across musical keys. The chair has slats, the scooter has grips and the bicycle has pedals. |
| camera | A shutter catches a fleeting smile. The duck has a shiny eye, the teapot a red knob and the cactus a flower. None records an image. |
| chair | A raised seat rests the legs. The cone and postbox stand upright and the cactus has arms, all without a seat. |
| bicycle | The basket rides above the front wheel. The scooter lacks a basket, suitcase wheels sit underneath and the backpack rides on shoulders. |
| suitcase | The mountain sticker crosses vertical ribs. The mug also has peaks but a smooth side. Camera grip ridges and chair slats carry no peaks. |
| mug | A snowy peak and a warm drink coincide. The teapot can be hot, the suitcase has green peaks and the backpack has a diamond patch. |
| cone | Only the cone tapers from a square foot to a tiny opening. The postbox, mug and teapot all have round bases. |
| duck | Bath wings belong to the floating toy. The mug holds liquid, the scooter has fenders and the chair has a back. None has wings. |
| cactus | Raised prickly branches make hugging risky. The duck has smooth wings, the piano has keys and the cone has a hollow tip. |
| backpack | A strapped roll crowns the pockets. The bicycle has a flat rack, the cone has an open tip and the arcade has a rigid marquee. |
| scooter | The footboard travels just above the street. The bicycle has separate pedals. The piano and arcade are stationary during play. |
| arcade | The floor cabinet shows a rocket and controls. Camera, cactus and backpack have no pictured space game. |

## Checks

Run `node --no-warnings tests/clue-cards.test.mjs`. Five checks passed. Each of the 14 objects occurs once as the answer and three times as a distractor. All 24 orders per card in four languages yielded four distinct shipped labels and the same correct ID, covering 1,344 presentations. Longest clue and reveal lengths in characters were EN 44/76, BS 37/65, HR 38/65 and SR 37/62.

The tests check labels, data and assets. The comparisons above are editorial judgments. No player study, screen fit, native accessibility or runtime scoring was tested. Replaying all cards can teach the answers by recognition.
