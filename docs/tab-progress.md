# Two tabs sharing a guest

## Reproduce

Start the [loopback playtest](../README.md#play-on-this-computer) and run `node tests/tab-progress.mjs --strict`. The default is `http://127.0.0.1:8150/`. For a separate host, set `GAME_URL` to its loopback URL including the trailing slash. Use `--before` only with the old build at `571ed6b`. The harness can limit its run with `ENGINE=webkit` or `ENGINE=chromium` and a comma-separated list in `CASES`.

Each case starts with a private context and the real guest introduction. Two pages in that context must share the same identity. The test uses the visible Settings switch to change sound and the real To Scale controls to submit. It stores only aggregate observations and screenshots under `.cache/quality/mesa/tab-progress/<port>/`.

## Observations

Chromium at 390 × 844 in English and WebKit at 320 × 568 in Serbian each completed eight cases. Baseline 8489 lost progress or recovery in six of the sixteen runs. Candidate 8494 passed all sixteen.

| Case | What changed | Required outcome |
| --- | --- | --- |
| local | Start Endless offline, allow the artwork to load, change sound from the older tab | No host ticket. One durable local reward. |
| connected | Finish connected Endless first, change sound second | One ticket and one durable reward. |
| lost | Lose a successful Daily response before the setting changes | Reopen the same pending answer. Receive the original verdict. |
| race | Retry first in the second tab and again from the first if available | One reward after reload. |
| parallel | Hold both Retry replies until both requests reach the host | Three total finishes, two identical repeat verdicts and one reward. |
| stale-success | Toggle sound while the first page adjusts connected Endless | Keep the setting and the completed round. |
| stale-loss | Toggle sound during Daily, then lose its successful reply | Restore the pending answer and the setting. Retry once for credit. |
| stale-local | Toggle sound during an offline round | Keep the setting and one local reward. |

The old page could still dispatch a finish after the primary save had rejected its obsolete snapshot. The revised path reads the latest valid journey, reapplies only the intended change and checks the primary write. Full replacements retain the stale-write guard. Settings do not supply purchase permissions. A missing, unreadable or newer journey cannot silently become a fresh profile. Connected submissions need an owner-specific saved answer. The reply consumes that answer once, alongside its reward. Web Locks serialize short receipt and reward edits where supported. No lock covers the network wait.

See the [compact screens](../design-log/tab-progress/README.md) and [write failure checks](tab-journal.md). These runs exercise two separate page contexts within one local guest session. They do not establish atomicity for every storage provider, cross-device merging or offline launch from an empty browser cache.
