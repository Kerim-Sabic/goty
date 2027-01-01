# Store ownership acknowledgement · 1 January 2027

Run `node --max-old-space-size=384 --no-warnings tests/shop-sound.test.mjs`. The patched source passed 25 tests. No real purchase, account, network, persistent storage, device or audio driver is involved.

## What is exercised

The test transpiles the checked-out Storefront, ShopButton, Tap and checkout implementations in memory. It extracts the Store JSX element from Game using TypeScript's syntax tree, including its owner key, focus and verified callback. React runs hooks, state, layout effects and unmount cleanup in an in-memory reconciler. Tests invoke the rendered Pressable callbacks by test ID and observe calls to the screen's tap function. Styling, artwork, navigation, storage, analytics, platform controls and provider boundaries are fixtures. The test replaces the SDK and backend imports with in-memory doubles, uses a private environment object and refuses unrecognized imports.

The Game save update is applied in memory using the actual mirrorRights. A competing foreground refresh is simulated by supplying a new mirrored save while a callback is held. The test does not mount the wider Game lifecycle, execute its refresh timer, check physical playback or validate a deployed build.

## Two defects reproduced and retested

1. A background update had already mirrored the requested item while the mock purchase was waiting. The old callback used the ownership captured when the button was pressed, so a second confirmation sounded. Read the latest committed save in a layout-effect ref and capture ownership before calling verified.
2. With annual Plus selected and only monthly Plus in the verification response, the existing plan display rule treated the selection as owned and sounded a level-up. The mock sheet was never invoked. Keep the plan display rule and require the selected physical SKU for the sound, including a dated SKU for Season.

Each case initially recorded one level-up when zero was expected. Both now record zero.

## Contract checked

- Buy and pending Check can acknowledge an exact newly confirmed right once. A duplicate immediate confirmation entered the mock purchase callback once. Repeated disabled presses produced no additional sound. An initial check returning only an unrelated item remained silent.
- A first discovery of exact ownership during preflight acknowledged once with zero mock sheet calls. This cue signals local ownership confirmation. It cannot establish that a new charge occurred. An already mirrored SKU got no ownership cue.
- Opening or cancelling review, provider cancellation, failure, pending, empty or erroneous verification, restore, a partial set without checkout, a stale price and a stale season produced no ownership cue. The changed quote required a new review. Switching products before review used the replacement SKU.
- A changed account, provider identity or route invalidated delayed work. Switching a disabled product during Check did not redirect the acknowledgement. Previously owned items present in the returned inventory survived a new grant. Starter, both Plus periods, Season and Dominion each acknowledged once on the positive path.

These assertions count level-up requests separately from ordinary button feedback. They cover the listed interleavings and do not claim global deduplication across devices or processes.
