# Rope and chalk in a played round

On 31 December 2026 UTC the extracted playtest at `a97cad5` sounded like one long rising howl during rapid Lasso selections. Each tap started a roughly 1.5 s sweep. The queue contained up to four selections per group and the old sweeps played on through the pull. One Line also layered its drawing noises over the final impact.

## Playback

- Lasso uses three [original knot contacts](contact.md). Their attacks are a short slide across wood followed by bunching fibres and a small resonant knock. In the first audition the tap was too thin. The second pass has a softer, wider contact. Each selection plays at unity rate with a 52 ms retrigger guard. The extra files cost 7,335 bytes and 83,712 bytes of decoded mono data at 48 kHz when warm.
- A stroke that gathers several new words still gives one sweep at .14. Pulling closes that sweep with a short fade. Tighten and break play at .55. The click when returning a word remains separate. No timing or scoring change.
- One Line plays one drawing sound at .28. The next drawing sound or the end of the path releases it. Other games keep their original impact levels. The actual effects setting in this run was .78.

## Repeat the comparison

Serve both exports via the local game host. Set `GAME_URL` to a numeric HTTP loopback root including the trailing slash. Use these commands on the indicated build.

```sh
GAME_URL=http://127.0.0.1:8517/ node tests/puzzle-mix.mjs --before
GAME_URL=http://127.0.0.1:8519/ node tests/puzzle-mix.mjs --strict
GAME_URL=http://127.0.0.1:8519/ node tests/puzzle-mix.mjs --strict --webkit
py -3.12 -B audio/contact.py
node tests/contact-audio.mjs
```

The phone viewport is 390 × 844. Lasso seed 109 starts with either a corrected tap sequence or a drawn enclosure and ends with three more successful groups. One Line seed 25 uses the keyboard route through all cells. The test watches actual decoder and player calls. A parallel worklet saves the Web Audio sum before device limiting as stereo float WAV at the context rate. It records complete blocks of 2,048 frames, starting after installation and before puzzle input. JSON, screenshots and WAVs stay under `.cache/quality/amrudin/puzzle-mix/<port>/<run>/`. WebKit only records play events and screenshots.

| Chromium, 48 kHz | Original sample peak | Revised sample peak | Original / revised RMS | Channel samples at or above full scale |
| --- | ---: | ---: | ---: | ---: |
| Lasso taps | +3.10 dBFS | −5.41 dBFS | −12.58 / −24.45 dBFS | 526 → 0 |
| Lasso enclosure then taps | +4.88 dBFS | −5.84 dBFS | −13.80 / −24.75 dBFS | 548 → 0 |
| One Line | −2.16 dBFS | −3.81 dBFS | −20.74 / −23.40 dBFS | 0 → 0 |

These are individual runs. Take choice, ambience, pitch and human input timing can vary. RMS includes gaps and results. Full-scale crossings in the float mix indicate overload risk. Device processing was not measured.

I listened to the recorded games at 24 kHz mono separately from measuring them. On the revised tap path the word contacts are short and distinct, the pull has a rough slide, and the success accent is clear. The enclosure still gives a small rush of air. One Line leaves space between pencil sounds for the waypoint accents. Chromium logged 17 contacts and zero sweeps for taps, then 13 contacts and one sweep for the enclosure route. WebKit registered 17 taps and seven drawing starts on its two routes. A physical phone and native audio output remain untested.
