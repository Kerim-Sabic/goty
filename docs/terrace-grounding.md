# Lookout grounding

From the root, run these one at a time against local exports.

```powershell
$env:GAME_URL='http://127.0.0.1:8592/'
node tests/terrace-grounding.mjs --before
$env:GAME_URL='http://127.0.0.1:8594/'
node tests/terrace-grounding.mjs
```

Each Chromium guest taps +1 and Lock, enters Petalreach, then visits Meridian, Emberfall, Frostveil, Sunken Crown and Cloudbreak. Evidence lives in `.cache/quality/mesa/terrace/<port>/`. Compare 568-realm-0.png and 568-arrival-4.png. The arrival images sample the real zoom at variable intervals. Earlier frames may place the hero outside the screen or behind the header as the camera pulls back.

## Cause and repair

On 8592 at 568×234, the opaque navigation rail overlapped the bottom 48 px of a full-height WebGL canvas. The browser composite dropped the top 48 px of terrain across all six realms. The knight is a separate image above that canvas. The first visible terrain samples were at y48 while the boots ended at y34.3. The WebGL buffer already contained the shoulders of the terrace at y22–25. Temporary CSS probes restoring the top included reducing the canvas height to 186 px or making the rail slightly translucent. Removing the ancestor transform alone had no effect.

8594 ends the split map wrapper above the 48 px rail and uses half the available terrain height for the capture zoom origin in FirstMap. Keep the existing Terrace anchor. All 12 idle cells shared an exclusive lower alpha bound of 246/256 at the 50% threshold. The projected boot lines were y34.3, y179.8 and y254.5 for 568×234 SR large, 320×568 SR large and 390×844 EN respectively.

## What is measured

The test observes WebGL2 drawElements and reads the buffer after the draw batch before disposal. It compares fully opaque terrain samples on either side of the hero against the settled screenshot at device scale 1, allowing four levels per RGB channel. On 8592 only 13–14% of landscape samples matched. On 8594 all 28,816 samples matched across 18 views. The candidate requires over 90% agreement and visible terrain above the projected boot line. This isolates loss during composition. It does not identify a specific browser driver bug.

The readback incurs overhead. Do not use these captures for timing. The check targets the fresh knight, current atlas and Chromium web renderer. It does not cover other outfits, native graphics or every intermediate animation frame.
