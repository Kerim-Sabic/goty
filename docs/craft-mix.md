# Arcade feedback during quick play

## Baseline on the 8542 loopback build · 1 January 2027

Times below are seconds into each uncut WAV. I listened to the four recordings at the same gain, using mono fold-downs. Measurements use the stereo capture.

- **Perfect lands twice.** In `perfect-fast.wav` the stopwatch lock and success chime start at 9.224. The first heavy landing at 9.253 buries part of that chime. The counter lands again at 9.872. In `perfect-paced.wav` the two impacts at 16.179 and 16.800 bracket the ticking counter. Both [the last advance](../src/Perfect.tsx#L694) and [Tally](../src/Motion.tsx#L32) trigger the cue. Leave the landing to the counter and preserve the final craft verdict.
- **Feedback crosses Back.** On the fast Top That replay a miss starts at 4.117, Back at 4.136, and the Play tab returns at 4.187. The miss finishes at 4.382. A separate correct replay left a much clearer ringing note for 407 ms after returning. On the fast Perfect replay Back follows the lock by 21 ms. The miss and lock finish 176 and 180 ms after the menu returns. They blur into Back. The outgoing game beds fade in all four runs. No fresh puzzle sounds began after returning. Consider fading active gameplay cues on exit while keeping Back and the new ambience. [The keyed cancellations](../src/sound.ts#L231) currently omit these verdicts.
- **Rapid controls crowd the next action.** Six correct Top That selections came 229–301 ms apart. Next added a hard tap 19–69 ms after each answer. The streak sounded like one rolling phrase, 6.6 dB higher in RMS than the spaced run. The final miss remained distinct. Consider quieting [Next](../src/Top.tsx#L302) during the initial answer attack. In Perfect, eight taps 88–101 ms apart on [angle plus](../src/Perfect.tsx#L2520) made a sharp rattle. A lighter contact for repeated nudges would help. The first two success tones overlap from 2.163 to 2.865, over the watch start at 2.243.
- **Stopwatch** had six clear ticks, including four after the digits hid. [Regular play permits those ticks](../src/Perfect.tsx#L1432). Confirm whether counting by ear is intended before changing this.

| Capture | Maximum short voices during choices or crafts | Peak dBFS | Loudest 50 ms RMS dBFS |
| --- | ---: | ---: | ---: |
| top-paced | 1 | −7.26 | −15.52 |
| top-fast | 3 | −6.05 | −14.78 |
| perfect-paced | 4 | −5.72 | −11.18 |
| perfect-fast | 5 | −2.83 | −10.56 |

## Candidate on 8550, 1 January 2027 UTC

The round owns the verdict and mechanical accent. Back cancels pending decodes and fades live Web Audio cues over 35 ms. A normal Perfect finish can ring for 240 ms into the tally. An immediate Next preserves the answer without another knock. The nudges retain their game increment on every tap, with a softer attack and at least 115 ms between audible nudges on one control. The timer uses its original deadline and scoring. Its sound and display now both stop counting for the player at the memory phase.

Four fresh stereo recordings passed `node tests/craft-mix.mjs 8550 --strict`. I listened to fast and paced runs folded to mono and checked the per-source traces against the 8542 captures. The hiss of the bed and the two initial ticks remain audible. Rapid Top That picks have a separate attack for each verdict. Perfect has one final impact. The first revision cut off the last quick chime after 64 ms. The second let it ring for 262 ms including the time before the player advanced. The tick count in seed 127 fell from six to two with the display hiding after 2.55 s.

| Capture | Peak simultaneous short cues in play | Stereo peak dBFS | Loudest 50 ms RMS dBFS | Landing time in seconds |
| --- | ---: | ---: | ---: | ---: |
| top-paced | 1 | −9.99 | −16.32 | 8.680 |
| top-fast | 2 | −9.03 | −16.98 | 2.909 |
| perfect-paced | 3 | −8.09 | −12.55 | 16.749 |
| perfect-fast | 3 | −8.72 | −12.81 | 9.837 |

Fast versus paced RMS during the six correct picks differed by 2.63 dB in this pair, down from 6.62 dB. No answer or dial lock outlived the returning menu. The sounds of Back and the menu itself are intentional. The strict run also checks one landing, bounded cue overlap, silence after the stopwatch hides, nudge gains, audio continuity and retirement of the game ambience. The Lasso and One Line mixes passed the separate Chromium and WebKit checks. Takes, action spacing and the environmental track vary across runs.

## Reproduce

From the project root run `node --no-warnings tests/craft-mix.mjs 8542` against the local playtest. The command prints a fresh directory under `.cache/quality/nabke/craft-mix/`. Each WAV has a matching JSON trace. An optional second argument selects a run, for example `perfect-fast`.

Fresh Chromium guests use the real medium Endless challenge links, English at 390 × 844. Top That seed 25 plays six winners and a miss. Perfect seed 127 uses angle adjustments, three colour sliders, hue nudges and a seven-second watch. Both use Play again, act on the new deal and leave immediately or after 900 ms. Replays, takes and pitch vary. No injected saves, substituted contexts or simulated time.

A parallel worklet records the live graph including the HTML score routed through the same context. All four stereo 48 kHz WAVs had continuous PCM block sequences. One Perfect block had a one-quantum clock offset (2.7 ms) that corrected at the next block. Counts use scheduled short-source lifetimes, including fades and quiet tails, excluding loops and music. Levels cover the whole file before the hardware mixer. Listen separately to assess masking. No native device or speaker measurements.
