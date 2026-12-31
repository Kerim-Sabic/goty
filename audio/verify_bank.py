"""Automated verification suite for Witlands material effects bank and CLI safety locks.

Checks:
1. 1:1 parity across sounds.json <-> src/bank.ts <-> assets/audio/ (46 IDs, 3 literal require()s each).
2. ffprobe + FFmpeg PCM decode of all shipped assets (48 kHz mono, valid codec, non-zero duration).
3. Zero clipping (clipped_samples == 0, true_peak_dbtp <= -1.0, sample_peak_dbfs < -0.5).
4. Onset/silence (all one-shots non-silent; percussive/tactile cues <= 25ms lead silence; `nobody` keeps hush).
5. Within-ID loudness consistency (<= 2.5 dB spread) and ambient `gainDb: -18` separation below foreground.
6. Variation diversity (3 distinct SHA-256 hashes per ID).
7. Loop seam quality across all loop files (seam_jump < 0.08, seam_rms_diff_db < 4.0 dB; exact WAV samples).
8. ElevenLabs CLI safety locks (refusal without unlock flags; dry-run prints v2 deprecation & cost with exit 0).
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import subprocess
import sys
from collections import defaultdict
from typing import Any

_SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if _SCRIPT_DIR not in sys.path:
    sys.path.insert(0, _SCRIPT_DIR)

from ffmpeg_ops import measure_audio, probe_audio  # noqa: E402


def _sha256(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def _parse_bank_ts(path: str) -> dict[str, list[str]]:
    with open(path, "r", encoding="utf-8") as f:
        text = f.read()
    if "export const bank: Record<string, number[]> = {" not in text:
        raise AssertionError("src/bank.ts missing exact export signature `export const bank: Record<string, number[]> = {`")
    parsed: dict[str, list[str]] = {}
    block_re = re.compile(r"^\s*'([^']+)':\s*\[(.*?)\],", re.S | re.M)
    req_re = re.compile(r"require\('\.\./assets/audio/([^']+)'\)")
    for m in block_re.finditer(text):
        sid = m.group(1)
        reqs = req_re.findall(m.group(2))
        parsed[sid] = reqs
    return parsed


def main() -> int:
    root = os.getcwd()
    sounds_path = os.path.join(root, "sounds.json")
    bank_ts_path = os.path.join(root, "src", "bank.ts")
    audio_dir = os.path.join(root, "assets", "audio")

    errors: list[str] = []
    warnings: list[str] = []

    with open(sounds_path, "r", encoding="utf-8") as f:
        sounds: dict[str, dict[str, Any]] = json.load(f)

    # 1. Parity checks
    bank_map = _parse_bank_ts(bank_ts_path)
    expected_ids = set(sounds.keys())
    actual_ids = set(bank_map.keys())
    if expected_ids != actual_ids:
        errors.append(f"ID mismatch: missing={sorted(expected_ids - actual_ids)}, extra={sorted(actual_ids - expected_ids)}")

    referenced_files: set[str] = set()
    for sid, files in sorted(bank_map.items()):
        if len(files) != 3:
            errors.append(f"{sid}: expected 3 literal require() entries, got {len(files)}")
        for fn in files:
            referenced_files.add(fn)
            fp = os.path.join(audio_dir, fn)
            if not os.path.isfile(fp):
                errors.append(f"{sid}: missing referenced asset {fp}")

    disk_files = {
        fn for fn in os.listdir(audio_dir)
        if os.path.isfile(os.path.join(audio_dir, fn)) and not fn.startswith(".")
    }
    unreferenced = sorted(disk_files - referenced_files)
    if unreferenced:
        errors.append(f"Unreferenced file(s) in assets/audio/: {unreferenced}")

    # 2-7. Per-file decode, clip, onset, loudness, diversity, loop seam checks
    total_bytes = 0
    max_tp = -999.0
    max_sample_peak = -999.0
    total_clips = 0
    max_seam_jump = 0.0
    max_seam_rms_diff = 0.0
    max_spread_db = 0.0
    fg_levels: list[float] = []
    bed_levels: list[float] = []
    loop_file_count = 0
    oneshot_file_count = 0
    wav_files = 0
    mp3_files = 0

    for sid in sorted(expected_ids & actual_ids):
        spec = sounds[sid]
        is_loop = bool(spec.get("loop", False))
        gain_db_spec = float(spec.get("gainDb", 0.0))
        files = bank_map[sid]
        hashes: set[str] = set()
        levels: list[float] = []

        for fn in files:
            fp = os.path.join(audio_dir, fn)
            if not os.path.isfile(fp):
                continue
            total_bytes += os.path.getsize(fp)
            ext = os.path.splitext(fn)[1].lower()
            if ext == ".wav":
                wav_files += 1
            elif ext == ".mp3":
                mp3_files += 1
            else:
                errors.append(f"{fn}: unexpected extension {ext}")

            hashes.add(_sha256(fp))
            info = probe_audio(fp)
            if info["sample_rate"] != 48000:
                errors.append(f"{fn}: sample_rate={info['sample_rate']} (expected 48000)")
            if info["channels"] != 1:
                errors.append(f"{fn}: channels={info['channels']} (expected 1)")
            if info["duration"] <= 0.05:
                errors.append(f"{fn}: duration={info['duration']}s too short")
            expected_codec = "pcm_s16le" if ext == ".wav" else "mp3"
            if info["codec_name"] != expected_codec:
                errors.append(f"{fn}: codec={info['codec_name']} (expected {expected_codec})")

            m = measure_audio(fp, is_loop=is_loop)
            max_tp = max(max_tp, m["true_peak_dbtp"])
            max_sample_peak = max(max_sample_peak, m["sample_peak_dbfs"])
            total_clips += m["clipped_samples"]

            if m["clipped_samples"] > 0:
                errors.append(f"{fn}: clipped_samples={m['clipped_samples']}")
            if m["true_peak_dbtp"] > -1.0:
                errors.append(f"{fn}: true_peak_dbtp={m['true_peak_dbtp']} > -1.0")
            if m["sample_peak_dbfs"] >= -0.5:
                errors.append(f"{fn}: sample_peak_dbfs={m['sample_peak_dbfs']} >= -0.5")
            if m["rms_dbfs"] < -65.0:
                errors.append(f"{fn}: silent rms_dbfs={m['rms_dbfs']}")

            if is_loop:
                loop_file_count += 1
                sj = m.get("seam_jump", 0.0)
                sr_diff = m.get("seam_rms_diff_db", 0.0)
                max_seam_jump = max(max_seam_jump, sj)
                max_seam_rms_diff = max(max_seam_rms_diff, sr_diff)
                if sj >= 0.08:
                    errors.append(f"{fn}: seam_jump={sj} >= 0.08")
                if sr_diff >= 4.0:
                    errors.append(f"{fn}: seam_rms_diff_db={sr_diff} >= 4.0")
                if sid == "rope-circle" and ext == ".wav" and m["samples"] != 72000:
                    errors.append(f"{fn}: expected exact 72000 samples (1.5s), got {m['samples']}")
                if sid == "line-draws" and ext == ".wav" and m["samples"] != 48000:
                    errors.append(f"{fn}: expected exact 48000 samples (1.0s), got {m['samples']}")
                lvl = m["lufs_i"] if m["lufs_i"] is not None else m["rms_dbfs"]
                levels.append(lvl)
                if gain_db_spec <= -10.0:
                    bed_levels.append(lvl)
                else:
                    fg_levels.append(lvl)
            else:
                oneshot_file_count += 1
                if sid == "nobody":
                    if m["leading_silence_ms"] > 550.0:
                        warnings.append(f"{fn}: nobody leading silence {m['leading_silence_ms']}ms > 550ms")
                elif m["leading_silence_ms"] > 25.0:
                    errors.append(f"{fn}: leading_silence_ms={m['leading_silence_ms']} > 25.0")
                levels.append(m["rms_dbfs"])
                fg_levels.append(m["rms_dbfs"])

        if len(hashes) != 3:
            errors.append(f"{sid}: expected 3 unique variations by SHA-256, got {len(hashes)}")
        if len(levels) == 3:
            spread = max(levels) - min(levels)
            max_spread_db = max(max_spread_db, spread)
            if spread > 2.5:
                errors.append(f"{sid}: loudness spread {spread:.2f} dB > 2.5 dB ({levels})")

    if fg_levels and bed_levels:
        fg_avg = sum(fg_levels) / len(fg_levels)
        bed_avg = sum(bed_levels) / len(bed_levels)
        sep_db = fg_avg - bed_avg
        if sep_db < 10.0:
            errors.append(f"Ambient bed separation too small: fg_avg={fg_avg:.2f}, bed_avg={bed_avg:.2f} (diff={sep_db:.2f} dB)")
    else:
        fg_avg = 0.0
        bed_avg = 0.0
        sep_db = 0.0

    # 8. ElevenLabs CLI safety locks
    build_cli = os.path.join(_SCRIPT_DIR, "build_bank.py")
    p_refuse = subprocess.run(
        [sys.executable, build_cli, "--provider", "elevenlabs"],
        capture_output=True, text=True, check=False,
    )
    if p_refuse.returncode == 0:
        errors.append("ElevenLabs lock check FAILED: `--provider elevenlabs` exited 0 without unlock flags!")

    p_dry = subprocess.run(
        [sys.executable, build_cli, "--provider", "elevenlabs", "--dry-run-elevenlabs"],
        capture_output=True, text=True, check=False,
    )
    dry_out = p_dry.stdout + p_dry.stderr
    if p_dry.returncode != 0:
        errors.append(f"ElevenLabs dry-run FAILED: exit={p_dry.returncode} out={dry_out}")
    for token in ("eleven_text_to_sound_v2", "2027-03-01", "--loop-model", "0.5s", "zero spend"):
        if token not in dry_out:
            errors.append(f"ElevenLabs dry-run missing expected token: {token!r}")

    print("=== WITLANDS AUDIO BANK VERIFICATION ===")
    print(f"IDs: {len(actual_ids)}/{len(expected_ids)} | Files: {len(referenced_files)} (mp3={mp3_files}, wav={wav_files})")
    print(f"One-shots: {oneshot_file_count} | Loops: {loop_file_count} | Total size: {total_bytes / (1024 * 1024):.2f} MB ({total_bytes:,} B)")
    print(f"Clipping: total_clipped_samples={total_clips} | max_true_peak={max_tp:.2f} dBTP | max_sample_peak={max_sample_peak:.2f} dBFS")
    print(f"Within-ID max spread: {max_spread_db:.2f} dB | Bed separation: {sep_db:.2f} dB (fg={fg_avg:.2f}, bed={bed_avg:.2f})")
    print(f"Loops: max_seam_jump={max_seam_jump:.5f} | max_seam_rms_diff={max_seam_rms_diff:.2f} dB")
    print(f"ElevenLabs refusal exit={p_refuse.returncode} | dry-run exit={p_dry.returncode}")
    for w in warnings:
        print(f"WARN: {w}")
    if errors:
        print(f"FAIL ({len(errors)} error(s)):")
        for err in errors:
            print(f"  - {err}")
        return 1
    print("PASS: All checks succeeded.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
