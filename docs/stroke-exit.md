# When the pencil stops

Run from the project root against the corresponding loopback exports.

```sh
node --no-warnings tests/stroke-exit.mjs 8680 --before
node --no-warnings tests/stroke-exit.mjs 8684 --strict
```

Append a case such as `line-result` to isolate it. Each run creates a new directory under `.cache/quality/nabke/stroke-exit/`. Match the case's stereo `mix.wav` to `pencil.wav` and `trace.json`. Event `at` counts sample frames from the recording start. The screen boundary is the observed DOM change on the audio clock.

Each case gets a fresh Chromium guest. Fast exits require a real start and nonzero pencil samples before Play, then a quick switch to Hero. Pending cases hold only the pencil response until Play and require successful decode within 235 ms of request, inside the game's discard window. Strict mode permits no pending starts, no new stroke across the transition and no pencil samples beyond 60 ms of release into the next screen. The suite also checks paced lifts, sustained drags, Perfect's next craft, One Line Undo, Results and replay.

On 8680 I heard the rasp under Back and Hero. Last pencil samples followed Play by 654 ms in Perfect and 894 ms in One Line. Both held responses started in Play. The earlier 826 ms estimate described source lifetime, which varies across takes.

On 8684 both fast exits were silent on the pencil channel from Play onward. Both held responses decoded without playback. One Line kept its solve chime and landed once on Results. On 8683 it also landed at solve. These are browser captures before device output. Native playback and Siege remain untested.
