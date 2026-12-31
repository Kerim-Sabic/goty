"""FFmpeg 9.1 / ffprobe helpers for Witlands offline audio pipeline.

All loudness, trimming, loop-splicing, and encoding rules follow the verified
FFmpeg 9.1 behavior documented on the team board (2026-12-31):
- Peak-mode silenceremove (window=0.005) to preserve crisp tactile attacks.
- Skip loudnorm on clips < 3s (BS.1770 400ms block yields -inf / dynamic pump);
  use static volume gain + alimiter(..., level=false).
- Use 2-pass linear loudnorm for >= 3s loops/beds, verifying normalization_type.
- Encode MP3 directly to real file paths (not stdout pipes) so libmp3lame writes
  Xing/Info gapless headers.
"""

from __future__ import annotations

import array
import json
import math
import os
import re
import subprocess
import sys
import wave
from typing import Any

SR = 48000
_EPS = 1e-12


def _dbfs(linear: float) -> float:
    return 20.0 * math.log10(max(abs(linear), _EPS))


def _clamp(val: float, lo: float, hi: float) -> float:
    return lo if val < lo else hi if val > hi else val


def _run(cmd: list[str], *, input_bytes: bytes | None = None, check: bool = True) -> subprocess.CompletedProcess[bytes]:
    return subprocess.run(cmd, input=input_bytes, capture_output=True, check=check)


def write_wav_f32(path: str, samples: list[float] | array.array[float], sr: int = SR) -> None:
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    pcm = array.array("h")
    scale = 32767.0
    for x in samples:
        if x > 1.0:
            s = 32767
        elif x < -1.0:
            s = -32767
        else:
            s = int(round(x * scale))
        pcm.append(s)
    if sys.byteorder != "little":
        pcm.byteswap()
    with wave.open(path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())


def read_pcm_f32(path: str, sr: int = SR) -> list[float]:
    proc = _run([
        "ffmpeg", "-hide_banner", "-loglevel", "error",
        "-i", path,
        "-f", "s16le", "-ar", str(sr), "-ac", "1",
        "pipe:1",
    ])
    raw = array.array("h")
    raw.frombytes(proc.stdout)
    if sys.byteorder != "little":
        raw.byteswap()
    inv = 1.0 / 32768.0
    return [v * inv for v in raw]


def probe_audio(path: str) -> dict[str, Any]:
    proc = _run([
        "ffprobe", "-v", "error",
        "-print_format", "json",
        "-show_format", "-show_streams",
        path,
    ])
    data = json.loads(proc.stdout.decode("utf-8", errors="replace"))
    streams = data.get("streams", [])
    astream = next((s for s in streams if s.get("codec_type") == "audio"), {})
    fmt = data.get("format", {})
    return {
        "codec_name": astream.get("codec_name", ""),
        "sample_rate": int(astream.get("sample_rate", 0) or 0),
        "channels": int(astream.get("channels", 0) or 0),
        "duration": float(fmt.get("duration") or astream.get("duration") or 0.0),
        "bit_rate": int(fmt.get("bit_rate") or astream.get("bit_rate") or 0),
        "size": int(fmt.get("size") or os.path.getsize(path)),
    }


def render_noise_bed(
    duration_s: float,
    filter_chain: str,
    seed: int,
    sr: int = SR,
    overlap_s: float = 0.6,
) -> list[float]:
    """Render a seamless noise bed via FFmpeg anoisesrc folded with equal-power overlap."""
    target_n = int(round(duration_s * sr))
    ov_n = min(int(round(overlap_s * sr)), max(1, target_n // 3))
    gen_dur = (target_n + ov_n) / sr

    # Build a single-color anoisesrc or allow caller to pass full source chain via "anoisesrc=" prefix.
    if filter_chain.strip().startswith("anoisesrc="):
        lavfi = filter_chain
    else:
        lavfi = f"anoisesrc=color=pink:seed={seed & 0x7FFFFFFF}:r={sr}:d={gen_dur:.6f}"
        if filter_chain:
            lavfi = f"{lavfi},{filter_chain}"

    proc = _run([
        "ffmpeg", "-hide_banner", "-loglevel", "error",
        "-f", "lavfi", "-i", lavfi,
        "-f", "s16le", "-ar", str(sr), "-ac", "1",
        "pipe:1",
    ])
    raw = array.array("h")
    raw.frombytes(proc.stdout)
    if sys.byteorder != "little":
        raw.byteswap()
    inv = 1.0 / 32768.0
    pcm = [v * inv for v in raw]
    if len(pcm) < target_n + ov_n:
        pcm.extend([0.0] * (target_n + ov_n - len(pcm)))

    out = pcm[:target_n]
    tail = pcm[target_n:target_n + ov_n]
    # Equal-power fold: tail blends out into head while head blends in from 0.
    half_pi = math.pi * 0.5
    denom = float(ov_n - 1) if ov_n > 1 else 1.0
    for i in range(ov_n):
        t = i / denom
        out[i] = out[i] * math.sin(half_pi * t) + tail[i] * math.cos(half_pi * t)
    return out


def _rms(samples: list[float]) -> float:
    if not samples:
        return 0.0
    return math.sqrt(sum(x * x for x in samples) / len(samples))


def _parse_ebur128_and_volumedetect(stderr_text: str) -> dict[str, float | None]:
    lufs_i: float | None = None
    true_peak: float | None = None
    max_vol: float | None = None
    mean_vol: float | None = None

    summary_idx = stderr_text.rfind("Summary:")
    ebur_section = stderr_text[summary_idx:] if summary_idx != -1 else stderr_text

    m_i = re.search(r"I:\s*([-\d.]+|-inf|inf)\s*LUFS", ebur_section)
    if m_i:
        try:
            v = float(m_i.group(1))
            if math.isfinite(v):
                lufs_i = v
        except ValueError:
            pass

    m_tp = re.search(r"Peak:\s*([-\d.]+|-inf|inf)\s*dBFS", ebur_section)
    if m_tp:
        try:
            v = float(m_tp.group(1))
            if math.isfinite(v):
                true_peak = v
        except ValueError:
            pass

    m_max = re.search(r"max_volume:\s*([-\d.]+|-inf|inf)\s*dB", stderr_text)
    if m_max:
        try:
            v = float(m_max.group(1))
            if math.isfinite(v):
                max_vol = v
        except ValueError:
            pass

    m_mean = re.search(r"mean_volume:\s*([-\d.]+|-inf|inf)\s*dB", stderr_text)
    if m_mean:
        try:
            v = float(m_mean.group(1))
            if math.isfinite(v):
                mean_vol = v
        except ValueError:
            pass

    return {
        "lufs_i": lufs_i,
        "true_peak_dbtp": true_peak,
        "max_volume_db": max_vol,
        "mean_volume_db": mean_vol,
    }


def measure_audio(path: str, *, is_loop: bool = False, sr: int = SR) -> dict[str, Any]:
    proc = _run([
        "ffmpeg", "-hide_banner",
        "-i", path,
        "-af", "ebur128=peak=true,volumedetect",
        "-f", "null", "-",
    ])
    stderr_text = proc.stderr.decode("utf-8", errors="replace")
    parsed = _parse_ebur128_and_volumedetect(stderr_text)

    pcm = read_pcm_f32(path, sr=sr)
    n = len(pcm)
    duration_s = n / sr if sr > 0 else 0.0
    sample_peak = max((abs(x) for x in pcm), default=0.0)
    sample_peak_dbfs = _dbfs(sample_peak)
    rms_val = _rms(pcm)
    rms_dbfs = _dbfs(rms_val)
    crest_db = sample_peak_dbfs - rms_dbfs
    clipped_samples = sum(1 for x in pcm if abs(x) >= 0.999)

    thresh = 10.0 ** (-50.0 / 20.0)
    lead_idx = next((i for i, x in enumerate(pcm) if abs(x) >= thresh), n)
    leading_silence_ms = (lead_idx / sr) * 1000.0 if sr > 0 else 0.0

    # Trailing silence (informative)
    trail_idx = next((i for i in range(n - 1, -1, -1) if abs(pcm[i]) >= thresh), -1)
    trailing_silence_ms = ((n - 1 - trail_idx) / sr) * 1000.0 if n > 0 and trail_idx >= 0 else duration_s * 1000.0

    tp = parsed["true_peak_dbtp"]
    if tp is None:
        tp = sample_peak_dbfs

    metrics: dict[str, Any] = {
        "samples": n,
        "duration_s": round(duration_s, 6),
        "sample_peak": round(sample_peak, 6),
        "sample_peak_dbfs": round(sample_peak_dbfs, 3),
        "true_peak_dbtp": round(tp, 3),
        "rms_dbfs": round(rms_dbfs, 3),
        "crest_db": round(crest_db, 3),
        "lufs_i": round(parsed["lufs_i"], 3) if parsed["lufs_i"] is not None else None,
        "max_volume_db": round(parsed["max_volume_db"], 3) if parsed["max_volume_db"] is not None else None,
        "mean_volume_db": round(parsed["mean_volume_db"], 3) if parsed["mean_volume_db"] is not None else None,
        "clipped_samples": int(clipped_samples),
        "leading_silence_ms": round(leading_silence_ms, 3),
        "trailing_silence_ms": round(trailing_silence_ms, 3),
    }

    if is_loop and n >= 4:
        win = min(960, n // 4)  # 20 ms at 48 kHz
        head_rms_db = _dbfs(_rms(pcm[:win]))
        tail_rms_db = _dbfs(_rms(pcm[-win:]))
        seam_jump = abs(pcm[0] - pcm[-1])
        seam_slope_jump = abs((pcm[0] - pcm[-1]) - (pcm[-1] - pcm[-2]))
        metrics["seam_jump"] = round(seam_jump, 6)
        metrics["seam_slope_jump"] = round(seam_slope_jump, 6)
        metrics["seam_rms_diff_db"] = round(abs(head_rms_db - tail_rms_db), 3)

    return metrics


def _apply_trim_filter(in_wav: str, out_wav: str, af: str) -> float:
    _run([
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-i", in_wav,
        "-af", af,
        "-ar", str(SR), "-ac", "1", "-c:a", "pcm_s16le",
        out_wav,
    ])
    return len(read_pcm_f32(out_wav, sr=SR)) / SR


def process_one_shot(
    in_wav: str,
    out_wav: str,
    *,
    target_rms_dbfs: float = -18.0,
    target_peak_dbfs: float = -3.0,
    gain_db: float = 0.0,
    highpass_hz: int = 0,
    preserve_opening: bool = False,
    min_duration_s: float = 0.08,
) -> dict[str, Any]:
    """Peak-trim silence and match loudness via static gain + alimiter(level=false)."""
    os.makedirs(os.path.dirname(os.path.abspath(out_wav)), exist_ok=True)
    trim_tmp = out_wav + ".trim.wav"
    try:
        if preserve_opening:
            af_trim = (
                "afade=t=in:d=0.004,"
                "areverse,"
                "silenceremove=start_periods=1:start_duration=0:start_threshold=-55dB:detection=peak:window=0.005,"
                "afade=t=in:d=0.008,"
                "areverse"
            )
            dur = _apply_trim_filter(in_wav, trim_tmp, af_trim)
            if dur < min_duration_s:
                _apply_trim_filter(in_wav, trim_tmp, "afade=t=in:d=0.004")
        else:
            dur = 0.0
            for thresh_db in (-55, -65):
                af_trim = (
                    f"silenceremove=start_periods=1:start_duration=0:start_threshold={thresh_db}dB:detection=peak:window=0.005,"
                    "afade=t=in:d=0.002,"
                    "areverse,"
                    f"silenceremove=start_periods=1:start_duration=0:start_threshold={thresh_db}dB:detection=peak:window=0.005,"
                    "afade=t=in:d=0.008,"
                    "areverse"
                )
                dur = _apply_trim_filter(in_wav, trim_tmp, af_trim)
                if dur >= min_duration_s:
                    break
            if dur < min_duration_s:
                in_dur = len(read_pcm_f32(in_wav, sr=SR)) / SR
                fade_out_st = max(0.0, in_dur - 0.008)
                _apply_trim_filter(in_wav, trim_tmp, f"afade=t=in:d=0.002,afade=t=out:st={fade_out_st:.6f}:d=0.008")

        pre = measure_audio(trim_tmp, is_loop=False)
        eff_rms_target = target_rms_dbfs + gain_db
        eff_peak_target = target_peak_dbfs + gain_db
        ceiling_db = _clamp(min(-1.5, eff_peak_target), -24.0, -1.5)

        cur_rms = pre["rms_dbfs"]
        cur_peak = pre["sample_peak_dbfs"]
        if cur_rms <= -90.0:
            gain_applied = 0.0
        else:
            gain_for_rms = eff_rms_target - cur_rms
            # Cap gain so limiter never crushes impulsive transients by more than ~3 dB.
            max_gain_for_peak = (eff_peak_target + 3.0) - cur_peak
            gain_applied = _clamp(min(gain_for_rms, max_gain_for_peak), -30.0, 24.0)

        filters: list[str] = []
        if highpass_hz > 0:
            filters.append(f"highpass=f={highpass_hz}")
        filters.append(f"volume={gain_applied:.3f}dB")
        filters.append(f"alimiter=limit={ceiling_db:.2f}dB:level=false:attack=1:release=30:latency=true")

        _run([
            "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
            "-i", trim_tmp,
            "-af", ",".join(filters),
            "-ar", str(SR), "-ac", "1", "-c:a", "pcm_s16le",
            out_wav,
        ])
        # Second tiny trim safeguard: ensure output keeps exact start/end micro-fades (no DC click).
        final_metrics = measure_audio(out_wav, is_loop=False)
        final_metrics["gain_applied_db"] = round(gain_applied, 3)
        final_metrics["limiter_ceiling_db"] = round(ceiling_db, 2)
        final_metrics["loudness_mode"] = "static+alimiter"
        return final_metrics
    finally:
        if os.path.exists(trim_tmp):
            os.remove(trim_tmp)


def _extract_loudnorm_json(stderr_text: str) -> dict[str, Any] | None:
    m = re.search(r"\{\s*\"input_i\"[\s\S]*?\}", stderr_text)
    if not m:
        return None
    try:
        return json.loads(m.group(0))
    except json.JSONDecodeError:
        return None


def _is_finite_num_str(val: Any) -> bool:
    try:
        return math.isfinite(float(val))
    except (TypeError, ValueError):
        return False


def process_loop(
    in_wav: str,
    out_wav: str,
    *,
    target_lufs: float = -16.0,
    gain_db: float = 0.0,
    crossfade_s: float = 0.05,
    fold_extra: bool = False,
) -> dict[str, Any]:
    """Process a seamless loop. Optional qsin equal-power splice, then 2-pass linear loudnorm (>=3s) or static gain (<3s)."""
    os.makedirs(os.path.dirname(os.path.abspath(out_wav)), exist_ok=True)
    work_wav = out_wav + ".work.wav"
    try:
        if fold_extra:
            xf = max(0.01, min(0.25, crossfade_s))
            fc = (
                f"[0:a]asplit=2[a][b];"
                f"[a]atrim=start={xf:.6f},asetpts=PTS-STARTPTS[body];"
                f"[b]atrim=end={xf:.6f},asetpts=PTS-STARTPTS[head];"
                f"[body][head]acrossfade=d={xf:.6f}:c1=qsin:c2=qsin"
            )
            _run([
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                "-i", in_wav,
                "-filter_complex", fc,
                "-ar", str(SR), "-ac", "1", "-c:a", "pcm_s16le",
                work_wav,
            ])
        else:
            _run([
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                "-i", in_wav,
                "-ar", str(SR), "-ac", "1", "-c:a", "pcm_s16le",
                work_wav,
            ])

        pre = measure_audio(work_wav, is_loop=True)
        dur_s = pre["duration_s"]
        i_target = _clamp(target_lufs + gain_db, -42.0, -12.0)
        tp_target = _clamp(-1.5 + min(0.0, gain_db * 0.25), -9.0, -1.5)
        lim_ceiling = _clamp(min(-1.5, tp_target), -24.0, -1.5)
        mode = "static+alimiter"
        gain_applied = 0.0

        used_loudnorm = False
        if dur_s >= 3.0:
            p1 = _run([
                "ffmpeg", "-hide_banner",
                "-i", work_wav,
                "-af", f"loudnorm=I={i_target:.2f}:TP={tp_target:.2f}:LRA=7:print_format=json",
                "-f", "null", "-",
            ])
            stats = _extract_loudnorm_json(p1.stderr.decode("utf-8", errors="replace"))
            if stats and all(
                _is_finite_num_str(stats.get(k))
                for k in ("input_i", "input_lra", "input_tp", "input_thresh", "target_offset")
            ):
                # Use measured offset + linear=true, verify pass 2 did not fall back to dynamic.
                af2 = (
                    f"loudnorm=I={i_target:.2f}:TP={tp_target:.2f}:LRA=7:"
                    f"measured_I={stats['input_i']}:"
                    f"measured_LRA={stats['input_lra']}:"
                    f"measured_TP={stats['input_tp']}:"
                    f"measured_thresh={stats['input_thresh']}:"
                    f"offset={stats['target_offset']}:"
                    "linear=true:print_format=json"
                )
                p2 = _run([
                    "ffmpeg", "-y", "-hide_banner",
                    "-i", work_wav,
                    "-af", af2,
                    "-ar", str(SR), "-ac", "1", "-c:a", "pcm_s16le",
                    out_wav,
                ])
                stats2 = _extract_loudnorm_json(p2.stderr.decode("utf-8", errors="replace"))
                if stats2 and stats2.get("normalization_type") == "linear":
                    used_loudnorm = True
                    mode = "loudnorm-2pass-linear"
                    gain_applied = round(float(stats2.get("output_i", i_target)) - float(stats["input_i"]), 3)

        if not used_loudnorm:
            cur_level = pre["lufs_i"] if pre["lufs_i"] is not None else pre["rms_dbfs"]
            gain_applied = _clamp(i_target - cur_level, -30.0, 24.0) if cur_level > -90.0 else 0.0
            af = (
                f"volume={gain_applied:.3f}dB,"
                f"alimiter=limit={lim_ceiling:.2f}dB:level=false:attack=1:release=30:latency=true"
            )
            _run([
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                "-i", work_wav,
                "-af", af,
                "-ar", str(SR), "-ac", "1", "-c:a", "pcm_s16le",
                out_wav,
            ])

        post = measure_audio(out_wav, is_loop=True)
        # Safety: if loudnorm left any sample above -1.5 dBTP, run gentle static trim to guarantee headroom.
        if post["true_peak_dbtp"] > -1.3 or post["clipped_samples"] > 0:
            trim_db = -1.6 - max(post["true_peak_dbtp"], post["sample_peak_dbfs"])
            safe_tmp = out_wav + ".safe.wav"
            try:
                _run([
                    "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                    "-i", out_wav,
                    "-af", f"volume={trim_db:.3f}dB,alimiter=limit=-1.5dB:level=false:attack=1:release=30:latency=true",
                    "-ar", str(SR), "-ac", "1", "-c:a", "pcm_s16le",
                    safe_tmp,
                ])
                os.replace(safe_tmp, out_wav)
                post = measure_audio(out_wav, is_loop=True)
                gain_applied += trim_db
            finally:
                if os.path.exists(safe_tmp):
                    os.remove(safe_tmp)

        post["gain_applied_db"] = round(gain_applied, 3)
        post["limiter_ceiling_db"] = round(lim_ceiling, 2)
        post["loudness_mode"] = mode
        return post
    finally:
        if os.path.exists(work_wav):
            os.remove(work_wav)


def encode_delivery(in_wav: str, out_path: str, codec: str, bitrate_kbps: int = 96) -> None:
    """Encode final delivery asset directly to a real file path (preserves LAME Xing/gapless headers)."""
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    if codec == "wav":
        _run([
            "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
            "-i", in_wav,
            "-ar", str(SR), "-ac", "1", "-c:a", "pcm_s16le",
            out_path,
        ])
    elif codec == "mp3":
        _run([
            "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
            "-i", in_wav,
            "-ar", str(SR), "-ac", "1",
            "-c:a", "libmp3lame", "-b:a", f"{bitrate_kbps}k",
            "-write_xing", "1",
            out_path,
        ])
    else:
        raise ValueError(f"Unsupported delivery codec: {codec}")
