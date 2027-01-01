# Witlands Audio Production Pipeline (`audio/`)

The game ships with 138 edited ElevenLabs effects in 46 families. On December 31, 2026, the signed-in Sound Effects website returned 184 takes for 16,020 credits. The session ledger records cue durations and cost. No voices or account identifiers are included.

The default build reads the original WAVs from the private local directory `.cache/eleven/takes/`. It makes no external requests. The studio pass trims each cue, matches levels and selects three variations. The shipped bank needs no API keys and is included in Git. To audition the optional synthesized test mix, use `--provider offline` with separate output paths to protect the masters.

- **Owns:** `audio/`, `assets/audio/`, `src/bank.ts`
- **Reads (never edits):** `sounds.json`
- **Scratch cache (gitignored):** `.cache/audio/`

## Quick Start

```bash
# Build full bank offline (46 IDs x 4 takes -> select best 3 = 138 shipped assets)
python audio/build_bank.py

# Rebuild specific IDs only (leaves src/bank.ts untouched)
python audio/build_bank.py --id button --id siege-drums

# Run full verification suite (parity, decode, clips, onsets, loudness, loop seams, CLI locks)
python audio/verify_bank.py

# Check TypeScript exports
npm.cmd run check
```

## CLI Flags (`audio/build_bank.py`)

| Flag | Default | Purpose |
|---|---|---|
| `--sounds` | `sounds.json` | Read-only prompt manifest (`id -> {prompt, seconds, loop, gainDb?}`) |
| `--provider` | `studio` | `studio` (saved WAVs), `offline` (physical synthesis) or `elevenlabs` (locked off by default) |
| `--allow-elevenlabs` | off | Opt-in unlock flag 1/2 for live ElevenLabs API calls |
| `--confirm-spend` | off | Opt-in unlock flag 2/2 confirming live API spend |
| `--dry-run-elevenlabs` | off | Prints exact request plan, deprecation notice, and cost estimate (0 network calls) |
| `--oneshot-model` | `eleven_text_to_sound_v3` | Model ID for `loop: false` cues |
| `--loop-model` | `eleven_text_to_sound_v2` | Model ID for `loop: true` cues (see deprecation notice below) |
| `--model` | `None` | Overrides `model_id` for both one-shots and loops |
| `--output-format` | `mp3_44100_192` | ElevenLabs API `output_format` query param (falls back cleanly to `mp3_44100_128`) |
| `--prompt-influence` | `0.45` | ElevenLabs `prompt_influence` (`0..1`) |
| `--takes` / `--keep` | `4` / `3` | Generate 4 takes per ID, reject failing takes, export top 3 by measured quality |
| `--offline-loop-seconds` | `10.0` | Tight seamless cycle length for >10s offline ambient beds (`siege-drums` uses 8.0s 4-bar 120 BPM) |
| `--full-loop-duration` | off | Synthesize full `sounds.json` durations (30s) for long offline loops |
| `--short-loop-format` | `wav` | Delivery format for short loops `<= 2.0s` (`rope-circle`, `line-draws`); `wav` guarantees sample-exact looping on Safari/iOS/Android/Web |
| `--ignore-gain-db` | off | Skip baking `sounds.json` `gainDb` into files if runtime wants uniform unity gain |
| `--workers` | `4` | Parallel worker threads (capped conservatively while Blender renders run) |

## ElevenLabs Opt-In Unlock & Deprecation Notice

Live API calls are **locked off** unless **all three** are explicitly provided:
1. `--provider elevenlabs`
2. `--allow-elevenlabs --confirm-spend`
3. `ELEVENLABS_API_KEY` environment variable

Running `--provider elevenlabs` without the unlock flags exits non-zero immediately with zero network traffic. Always inspect cost first:

```bash
python audio/build_bank.py --provider elevenlabs --dry-run-elevenlabs
```

**Deprecation warning:** Per ElevenLabs official docs (verified 2026-12-31), `eleven_text_to_sound_v2` is deprecated and **removed on `2027-03-01`**, though it remains selectable and is used as the default `--loop-model` per this task's spec. Both `v2` and `v3` support `loop: true`. Before `2027-03-01`, switch loops to SFX v3 via:

```bash
python audio/build_bank.py --provider elevenlabs --dry-run-elevenlabs --loop-model eleven_text_to_sound_v3
```

API notes (see team board `"Sound direction • ElevenLabs & audio pipeline"`):
- Endpoint: `POST https://api.elevenlabs.io/v1/sound-generation`
- Minimum duration floor: `0.5s` (reconciling Overview `0.1s` vs API ref `0.5s`)
- Cost estimate: `$0.12/min` (`$0.002/s`) on ElevenAPI or `40 credits/s` when duration is specified
- `wav_48000` + `loop: true` doc conflict: Overview describes WAV 48 kHz as non-looping only, while API ref lists `wav_48000` without stating a loop block. The client automatically falls back to `mp3_44100_192` -> `mp3_44100_128` if rejected.

## FFmpeg 9.1 Processing & Loudness Convention

1. **Trimming (one-shots):** Peak-mode `silenceremove` (`detection=peak:window=0.005`, threshold `-55 dB`, `-65 dB` fallback) + 2 ms fade-in / 8 ms fade-out so tactile wood/brass/stone attacks stay intact with minimal onset delay. (`nobody` intentionally preserves its opening stadium hush.)
2. **One-shot loudness (`<3s`):** Skips `loudnorm` (BS.1770 400 ms gating yields `-inf` on very short hits and dynamic pumping in 1-pass mode). Measures RMS/peak, applies static `volume` gain + optional high-pass (`90 Hz` UI ticks, `65 Hz` light textures) + `alimiter=limit=...:level=false:attack=1:release=30:latency=true`. (`level=false` is mandatory; FFmpeg default `level=true` auto-boosts signals back toward `0 dBFS`.)
3. **Loop processing:** Live ElevenLabs loops get a 50 ms `qsin` equal-power seam splice; offline loops wrap circularly at synthesis time. Loops `>= 3s` use 2-pass linear `loudnorm` (verified `normalization_type == "linear"`, falling back to static gain + `alimiter(level=false)` if needed). Short loops (`< 3s`) use static gain + `alimiter(level=false)`.
4. **Baked `gainDb` convention (default):** Foreground cues target `-16 LUFS` (loops) / `-16..-21 dBFS RMS` (one-shots, tiered by role: UI ticks quieter, Siege/hero payoffs louder). Entries with `"gainDb": -18` (`sky`, `night`, `land-*` ambient beds) are baked **18 dB quieter** (~`-34 LUFS`). Pass `--ignore-gain-db` to apply `gainDb` purely at runtime.
5. **Delivery formats:**
   - One-shots (33 IDs, 99 files): 48 kHz mono `.mp3` (`libmp3lame -b:a 96k`, encoded directly to real files so Xing/Info gapless headers are preserved).
     A one-shot whose decoded first sample is within 30 dB of its decoded peak (MP3 pre-echo pulling the attack onto sample 0) is encoded again from the same master at `128k`. The manifest marks it with `encode_rule`. Currently this applies to 7 files (docs/audio-repair.md).
   - Tight gameplay loops `<= 2.0s` (`rope-circle`, `line-draws`, 6 files): 16-bit 48 kHz mono `.wav` for sample-exact gapless looping on iOS, Android, and Web Safari/Chrome. Override with `--short-loop-format mp3` if desired.
   - `siege-drums` (3 files): 8.0s 4-bar 120 BPM strictly nonmelodic war-drum loop, 48 kHz mono `.mp3` @ `96k`.
   - Ambient beds (`sky`, `night`, `land-*`, 30 files): 10.0s seamless offline loops, 48 kHz mono `.mp3` @ `64k`.
6. **Selection & QC:** Rejects any take with `clipped_samples > 0`, `true_peak_dbtp > -1.0`, `sample_peak_dbfs >= -0.5`, silence (`rms < -65 dBFS`), duration `< 0.08s`, or loop `seam_jump > 0.12`. Selects the best 3 passing takes per ID ranked on target loudness proximity, headroom/crest, onset tightness, and loop seam continuity. Metrics are saved in `audio/manifest.json`.

## Expo Integration (`src/bank.ts`)

`src/bank.ts` exports literal `require()` calls (compatible with Metro bundler):

```ts
export const bank: Record<string, number[]> = {
  'button': [
    require('../assets/audio/button-0.mp3'),
    require('../assets/audio/button-1.mp3'),
    require('../assets/audio/button-2.mp3'),
  ],
  ...
}
```

## Limitations of the optional synthetic test mix

- **Synthetic stand-in, not recorded Foley:** Offline assets are generated deterministically via modal/membrane physical synthesis + FFmpeg filtered noise (stdlib Python, zero external audio libraries). They are rich enough to test tactile timing, pitch ±4%, gain staging, haptics pairing, muting, and loop playback, **not** a final substitute for real studio/ElevenLabs Foley on complex organic cues (`many-hands` agreement bustle, `nobody` stadium crowd roar, distant birds, wooden creaks, war horn).
- **No speech, no melodies:** `many-hands` and `nobody` intentionally use non-speech crowd/cloth/bleacher texture; `siege-drums` is strictly nonmelodic percussion; `hex-under-attack` is a single calm-urgent note; `level-up` uses three percussive warm wooden-bell strikes.
- **Unchecked until authorized/device-tested:** Live ElevenLabs API calls (`duration_seconds` floor & `wav_48000` + `loop: true` behavior) await an API key and approved budget (`NEEDED.md`). Subjective listening quality, loudness feel on phone speakers, and physical iOS/Android latency/loop-gap behavior await test hardware (`NEEDED.md`).
