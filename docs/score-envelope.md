# Music fades under load

The eight cues still stream through their existing players. `warm()` passes the effects context to `setScoreContext` once. The score waits for a running clock and actual playback before routing the same media element through one gain node. A second player is allowed only for the outgoing fade. Reversing a transition reuses that player. Blur or mute cancels both immediately. A suspended audio clock pauses its bound player. Recovery resumes it once at the held position.

The previous levels and slopes now use seconds. A normal cue rises to 0.39 in 780 ms, the opening in 131 ms. Calm and night cap the level at 0.225. An accent lowers the current ceiling to 59% and holds until 380 ms from the last trigger. Leaving takes priority over that recovery. Native and direct media use the same curve evaluated against elapsed time. A late callback catches up in one update.

## Local measurements

Fresh guest in Chromium, 390 × 844. Block the main thread after the first adjustment, a realm switch and Hero → Mage → Equip. The baseline reads actual media volume commands. The revised build measures rendered gain from the input and output of the same node on an AudioWorklet branch.

| Block | 8585 during the task | 8590 during the task |
| --- | --- | --- |
| Gate exit, 260 ms | Held at 0.305 | 0.329 → 0 |
| Meridian entry, 300 ms | Held at 0.048 | 0.006 → 0.155 |
| Level up, 530 ms | Held at 0.335 | 0.319 → 0.230 → 0.325 |

The rapid return to Meridian reduced music requests from five to four for the whole run. Chromium used one context and zero music buffer decodes. On Windows WebKit and forced direct Chromium playback, the exit reached zero on the first callback after the stall. Direct players still depend on JavaScript during a stall.

With strict Chromium autoplay, the first touch became active on release. The earlier build needed a second press. The new release handler recovers denied playback on the same touch, with one Gate request. It detaches when playback starts or the voice retires.

## Reproduce

Use one browser at a time against local exports. Substitute a numeric port for a later build.

```sh
node --no-warnings --test tests/score-envelope.test.mjs tests/audio-recovery.test.mjs tests/effect-cache.test.mjs
node tests/score-envelope-play.mjs 8585 chromium before
node tests/score-envelope-play.mjs 8590 chromium verify --record
node tests/score-envelope-play.mjs 8590 chromium fallback
node tests/score-envelope-play.mjs 8590 webkit verify
node tests/score-envelope-activation.mjs 8588 --before
node tests/score-envelope-activation.mjs 8590
```

Evidence under `.cache/quality/nabke/score-envelope/` includes traces, summaries and optional `mix.webm`. Recording taps the existing destination connections. Older probes that bind the media element themselves can force direct volume control.

On 8590, focused `mix-endurance` cases passed 42/42 in Chromium and 37/37 in WebKit. These covered switches, visibility, network recovery, late responses and Chromium window blur. `mix-retention` passed the six-family tour, eviction and foreground recovery. Native checks used a controlled Expo adapter. Physical speakers, native latency and creative listening were outside the measurement.
