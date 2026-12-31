"""Offline Witlands material SFX bank builder + locked-off ElevenLabs pipeline CLI.

Examples:
  python audio/build_bank.py
  python audio/build_bank.py --provider elevenlabs --dry-run-elevenlabs
  python audio/build_bank.py --id button --id siege-drums
"""

from __future__ import annotations

import argparse
import concurrent.futures
import datetime as dt
import json
import os
import sys
import time
from typing import Any

# Ensure sibling modules import cleanly regardless of caller cwd.
_SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if _SCRIPT_DIR not in sys.path:
    sys.path.insert(0, _SCRIPT_DIR)

import elevenlabs_client  # noqa: E402
from ffmpeg_ops import (  # noqa: E402
    SR,
    encode_delivery,
    measure_audio,
    process_loop,
    process_one_shot,
    write_wav_f32,
)
from studio import studio_take
from materials import RECIPES, layer
from synth import synthesize_take  # noqa: E402

# Category loudness profiles (RMS & peak targets before gainDb offset).
_UI_TICK_IDS = {"score-tick", "dial-turn", "hand-raised"}
_QUIET_MATERIAL_IDS = {"back", "dial-rattles", "stretching", "distance-line", "rope-tightens", "line-draws"}
_HERO_PAYOFF_IDS = {"great-hit", "nobody", "wall-hit", "wall-falls", "vault-opens", "level-up", "catapult-fires"}


def _oneshot_profile(sound_id: str) -> dict[str, Any]:
    if sound_id in _UI_TICK_IDS:
        return {"target_rms_dbfs": -21.0, "target_peak_dbfs": -4.0, "highpass_hz": 90, "preserve_opening": False}
    if sound_id in _QUIET_MATERIAL_IDS:
        return {"target_rms_dbfs": -19.5, "target_peak_dbfs": -3.5, "highpass_hz": 65, "preserve_opening": False}
    if sound_id in _HERO_PAYOFF_IDS:
        return {"target_rms_dbfs": -16.0, "target_peak_dbfs": -1.8, "highpass_hz": 0, "preserve_opening": sound_id == "nobody"}
    return {"target_rms_dbfs": -18.0, "target_peak_dbfs": -2.8, "highpass_hz": 0, "preserve_opening": False}


def _loop_format_and_bitrate(sound_id: str, spec: dict[str, Any], short_loop_format: str) -> tuple[str, int]:
    raw_sec = float(spec["seconds"])
    if raw_sec <= 2.0:
        return (short_loop_format, 96)
    if sound_id == "siege-drums":
        return ("mp3", 96)
    return ("mp3", 64)


def _reject_reason(sound_id: str, m: dict[str, Any], *, is_loop: bool) -> str | None:
    if m["clipped_samples"] > 0:
        return f"clipped_samples={m['clipped_samples']}"
    if m["true_peak_dbtp"] > -1.0:
        return f"true_peak_dbtp={m['true_peak_dbtp']} > -1.0"
    if m["sample_peak_dbfs"] >= -0.5:
        return f"sample_peak_dbfs={m['sample_peak_dbfs']} >= -0.5"
    if m["rms_dbfs"] < -65.0:
        return f"rms_dbfs={m['rms_dbfs']} < -65.0 (silent)"
    if m["duration_s"] < 0.08:
        return f"duration_s={m['duration_s']} < 0.08"
    if is_loop and m.get("seam_jump", 0.0) > 0.12:
        return f"seam_jump={m.get('seam_jump')} > 0.12"
    return None


def _score_take(m: dict[str, Any], *, is_loop: bool, target_rms: float, target_lufs: float, gain_db: float) -> float:
    """Lower score is better."""
    if is_loop:
        lvl = m["lufs_i"] if m["lufs_i"] is not None else m["rms_dbfs"]
        lvl_err = abs(lvl - (target_lufs + gain_db))
        seam_pen = m.get("seam_jump", 0.0) * 60.0 + m.get("seam_rms_diff_db", 0.0) * 1.5
        headroom_pen = max(0.0, m["true_peak_dbtp"] + 1.5) * 4.0
        return seam_pen + lvl_err + headroom_pen
    lvl_err = abs(m["rms_dbfs"] - (target_rms + gain_db))
    onset_pen = m["leading_silence_ms"] * 0.15
    crest_pen = abs(m["crest_db"] - 14.0) * 0.12
    headroom_pen = max(0.0, m["true_peak_dbtp"] + 1.5) * 4.0
    return lvl_err + onset_pen + crest_pen + headroom_pen


def _build_one_id(
    sound_id: str,
    spec: dict[str, Any],
    args: argparse.Namespace,
) -> dict[str, Any]:
    is_loop = bool(spec.get("loop", False))
    gain_db = 0.0 if args.ignore_gain_db else float(spec.get("gainDb", 0.0))
    raw_dir = os.path.join(args.cache_dir, "raw")
    proc_dir = os.path.join(args.cache_dir, "proc")
    os.makedirs(raw_dir, exist_ok=True)
    os.makedirs(proc_dir, exist_ok=True)

    prof = _oneshot_profile(sound_id)
    target_lufs = -18.75 if args.provider == "studio" and gain_db < 0 else -16.0
    candidates: list[dict[str, Any]] = []

    for take_idx in range(args.takes):
        raw_wav = os.path.join(raw_dir, f"{sound_id}-take{take_idx}.wav")
        proc_wav = os.path.join(proc_dir, f"{sound_id}-take{take_idx}.wav")

        source_error = None
        if args.provider == "studio":
            source_fmt, source_error = studio_take(args.input_dir, sound_id, spec, take_idx, raw_wav)
            model_used = "elevenlabs-sound-effects-website"
        elif args.provider == "offline":
            samples = synthesize_take(
                sound_id,
                spec,
                take_idx,
                offline_loop_seconds=args.offline_loop_seconds,
                full_loop_duration=args.full_loop_duration,
            )
            samples = layer(sound_id, take_idx, samples)
            write_wav_f32(raw_wav, samples, sr=SR)
            source_fmt = "offline-synth-wav"
            model_used = "material-v2" if sound_id in RECIPES else "physical-synth-v1"
        else:
            model_id = args.model or (args.loop_model if is_loop else args.oneshot_model)
            dur = max(elevenlabs_client.MIN_DURATION_SECONDS, min(elevenlabs_client.MAX_DURATION_SECONDS, float(spec["seconds"])))
            audio_bytes, source_fmt, _hdrs = elevenlabs_client.generate_take(
                spec["prompt"],
                dur,
                is_loop,
                model_id,
                prompt_influence=args.prompt_influence,
                output_format=args.output_format,
                allow_elevenlabs=args.allow_elevenlabs,
                confirm_spend=args.confirm_spend,
            )
            ext = "wav" if source_fmt.startswith("wav_") else "mp3"
            api_file = os.path.join(raw_dir, f"{sound_id}-take{take_idx}.api.{ext}")
            with open(api_file, "wb") as f:
                f.write(audio_bytes)
            encode_delivery(api_file, raw_wav, "wav")
            model_used = model_id

        if is_loop:
            fold = args.provider == "elevenlabs"
            proc_metrics = process_loop(
                raw_wav,
                proc_wav,
                target_lufs=target_lufs,
                gain_db=gain_db,
                crossfade_s=0.05,
                fold_extra=fold,
            )
        else:
            proc_metrics = process_one_shot(
                raw_wav,
                proc_wav,
                target_rms_dbfs=prof["target_rms_dbfs"],
                target_peak_dbfs=min(-3.6,prof["target_peak_dbfs"]) if args.provider == "studio" else prof["target_peak_dbfs"],
                gain_db=gain_db,
                highpass_hz=prof["highpass_hz"],
                preserve_opening=prof["preserve_opening"],
            )

        reject = source_error or _reject_reason(sound_id, proc_metrics, is_loop=is_loop)
        score = _score_take(
            proc_metrics,
            is_loop=is_loop,
            target_rms=prof["target_rms_dbfs"],
            target_lufs=target_lufs,
            gain_db=gain_db,
        )
        candidates.append({
            "take_idx": take_idx,
            "proc_wav": proc_wav,
            "source_format": source_fmt,
            "model_used": model_used,
            "reject_reason": reject,
            "score": round(score, 4),
            "proc_metrics": proc_metrics,
        })

    passing = [c for c in candidates if c["reject_reason"] is None]
    if len(passing) < args.keep:
        reasons = [f"t{c['take_idx']}:{c['reject_reason']}" for c in candidates]
        raise RuntimeError(f"{sound_id}: only {len(passing)}/{args.takes} takes passed QC ({', '.join(reasons)})")

    passing.sort(key=lambda c: (c["score"], c["take_idx"]))
    selected = passing[: args.keep]
    if args.provider == "studio":
        # Match the three takes down toward the quietest, preserving their dynamics.
        def take_level(c):
            m = c["proc_metrics"]
            return m["lufs_i"] if is_loop and m.get("lufs_i") is not None else m["rms_dbfs"]
        base=min(take_level(c) for c in selected)
        from ffmpeg_ops import read_pcm_f32
        for c in selected:
            db=take_level(c)-base
            if db>0.6:
                factor=10**((0.6-db)/20)
                write_wav_f32(c["proc_wav"], [v*factor for v in read_pcm_f32(c["proc_wav"])])
    selected_idxs = {c["take_idx"] for c in selected}
    rejected_or_dropped = [
        {"take_idx": c["take_idx"], "score": c["score"], "reject_reason": c["reject_reason"] or "dropped_by_rank", "proc_metrics": c["proc_metrics"]}
        for c in candidates
        if c["take_idx"] not in selected_idxs
    ]

    codec, bitrate = _loop_format_and_bitrate(sound_id, spec, args.short_loop_format) if is_loop else ("mp3", 96)
    shipped: list[dict[str, Any]] = []
    for var_idx, cand in enumerate(selected):
        filename = f"{sound_id}-{var_idx}.{codec}"
        out_path = os.path.join(args.out_dir, filename)
        encode_delivery(cand["proc_wav"], out_path, codec, bitrate_kbps=bitrate)
        final_metrics = measure_audio(out_path, is_loop=is_loop)
        shipped.append({
            "variation": var_idx,
            "take_idx": cand["take_idx"],
            "file": filename,
            "codec": codec,
            "bitrate_kbps": bitrate if codec == "mp3" else None,
            "bytes": os.path.getsize(out_path),
            "score": cand["score"],
            "loudness_mode": cand["proc_metrics"].get("loudness_mode"),
            "metrics": final_metrics,
        })

    return {
        "id": sound_id,
        "prompt": spec["prompt"],
        "spec_seconds": spec["seconds"],
        "loop": is_loop,
        "gainDb_spec": float(spec.get("gainDb", 0.0)),
        "gainDb_applied": gain_db,
        "model_used": selected[0]["model_used"],
        "codec": codec,
        "selected": shipped,
        "dropped": rejected_or_dropped,
    }


def _write_bank_ts(bank_ts_path: str, entries: list[dict[str, Any]]) -> None:
    os.makedirs(os.path.dirname(os.path.abspath(bank_ts_path)), exist_ok=True)
    lines = [
        "// Generated by python audio/build_bank.py -- do not hand-edit.",
        "export const bank: Record<string, number[]> = {",
    ]
    for e in sorted(entries, key=lambda x: x["id"]):
        lines.append(f"  '{e['id']}': [")
        for s in e["selected"]:
            lines.append(f"    require('../assets/audio/{s['file']}'),")
        lines.append("  ],")
    lines.append("}")
    lines.append("")
    with open(bank_ts_path, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(lines))


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    p = argparse.ArgumentParser(description="Witlands offline material SFX bank builder.")
    p.add_argument("--sounds", default="sounds.json", help="Path to read-only sounds.json manifest.")
    p.add_argument("--provider", choices=("offline", "elevenlabs", "studio"), default="studio")
    p.add_argument("--allow-elevenlabs", action="store_true", help="Explicit opt-in unlock flag 1/2 for live ElevenLabs calls.")
    p.add_argument("--confirm-spend", action="store_true", help="Explicit opt-in unlock flag 2/2 confirming API spend.")
    p.add_argument("--dry-run-elevenlabs", action="store_true", help="Print ElevenLabs request plan & cost estimate with zero network calls.")
    p.add_argument("--oneshot-model", default=elevenlabs_client.DEFAULT_ONESHOT_MODEL)
    p.add_argument("--loop-model", default=elevenlabs_client.DEFAULT_LOOP_MODEL)
    p.add_argument("--model", default=None, help="Override model_id for all IDs (both one-shots and loops).")
    p.add_argument("--output-format", default="mp3_44100_192", help="ElevenLabs API output_format query param.")
    p.add_argument("--prompt-influence", type=float, default=0.45)
    p.add_argument("--takes", type=int, default=4, help="Takes generated per ID before selecting top --keep.")
    p.add_argument("--keep", type=int, default=3, help="Variations exported per ID.")
    p.add_argument("--offline-loop-seconds", type=float, default=10.0, help="Offline ambient bed loop length for >10s beds.")
    p.add_argument("--full-loop-duration", action="store_true", help="Synthesize full sounds.json duration for long offline loops.")
    p.add_argument("--short-loop-format", choices=("wav", "mp3"), default="wav", help="Format for short loops <=2.0s (default: wav).")
    p.add_argument("--ignore-gain-db", action="store_true", help="Do not bake sounds.json gainDb into shipped assets.")
    p.add_argument("--id", dest="ids", action="append", default=None, help="Build only specific sound ID(s) (repeatable).")
    p.add_argument("--workers", type=int, default=4, help="Parallel worker threads (default: 4).")
    p.add_argument("--input-dir", default=os.path.join(".cache", "eleven", "takes"))
    p.add_argument("--out-dir", default=os.path.join("assets", "audio"))
    p.add_argument("--bank-ts", default=os.path.join("src", "bank.ts"))
    p.add_argument("--manifest", default=os.path.join("audio", "manifest.json"))
    p.add_argument("--cache-dir", default=os.path.join(".cache", "audio"))
    return p.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    if args.keep > args.takes:
        print(f"ERROR: --keep ({args.keep}) cannot exceed --takes ({args.takes}).", file=sys.stderr)
        return 2

    with open(args.sounds, "r", encoding="utf-8") as f:
        all_sounds: dict[str, dict[str, Any]] = json.load(f)

    if args.ids:
        unknown = [i for i in args.ids if i not in all_sounds]
        if unknown:
            print(f"ERROR: unknown sound ID(s): {unknown}", file=sys.stderr)
            return 2
        sounds = {i: all_sounds[i] for i in args.ids}
    else:
        sounds = all_sounds

    if args.dry_run_elevenlabs:
        plan = elevenlabs_client.build_request_plan(
            sounds,
            takes=args.takes,
            oneshot_model=args.oneshot_model,
            loop_model=args.loop_model,
            model_override=args.model,
            output_format=args.output_format,
            prompt_influence=args.prompt_influence,
        )
        print(f"DRY RUN (zero network calls, zero spend)")
        print(f"Endpoint: {plan['endpoint']}")
        print(f"Sounds: {plan['sound_count']} | Takes/ID: {plan['takes_per_id']} | Total requests: {plan['total_requests']}")
        print(f"Total audio seconds: {plan['total_seconds']}s | Min duration floor: {elevenlabs_client.MIN_DURATION_SECONDS}s")
        print(f"Estimated ElevenAPI cost: ${plan['estimated_api_usd']:.4f} (${elevenlabs_client.PRICE_PER_MINUTE_USD}/min) | ~{plan['estimated_credits']:,} credits ({elevenlabs_client.CREDITS_PER_SECOND}/s)")
        for w in plan["warnings"]:
            print(f"WARNING: {w}")
        v3_cnt = sum(1 for x in plan["items"] if x["model_id"] == "eleven_text_to_sound_v3")
        v2_cnt = sum(1 for x in plan["items"] if x["model_id"] == "eleven_text_to_sound_v2")
        print(f"Models: eleven_text_to_sound_v3={v3_cnt} IDs, eleven_text_to_sound_v2={v2_cnt} IDs")
        return 0

    if args.provider == "elevenlabs":
        if not (args.allow_elevenlabs and args.confirm_spend):
            print(
                "REFUSED: --provider elevenlabs is locked off by default to prevent accidental spend.\n"
                "Pass BOTH --allow-elevenlabs and --confirm-spend plus ELEVENLABS_API_KEY env var,\n"
                "or run with --dry-run-elevenlabs to inspect the plan without network calls.",
                file=sys.stderr,
            )
            return 2
        if not os.environ.get("ELEVENLABS_API_KEY", "").strip():
            print("REFUSED: ELEVENLABS_API_KEY environment variable is not set.", file=sys.stderr)
            return 2
        if args.loop_model == "eleven_text_to_sound_v2" and args.model is None:
            print(
                f"WARNING: eleven_text_to_sound_v2 is deprecated and removed on {elevenlabs_client.V2_DEPRECATION_DATE}. "
                "Override with --loop-model eleven_text_to_sound_v3 or --model eleven_text_to_sound_v3.",
                file=sys.stderr,
            )

    t0 = time.perf_counter()
    os.makedirs(args.out_dir, exist_ok=True)
    ordered_ids = sorted(sounds.keys())
    results: list[dict[str, Any]] = []

    workers = max(1, min(args.workers, len(ordered_ids)))
    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as ex:
        fut_map = {ex.submit(_build_one_id, sid, sounds[sid], args): sid for sid in ordered_ids}
        for fut in concurrent.futures.as_completed(fut_map):
            sid = fut_map[fut]
            entry = fut.result()
            results.append(entry)
            sz = sum(s["bytes"] for s in entry["selected"])
            print(f"  ok {sid:18s} ({entry['codec']}, {len(entry['selected'])} var, {sz/1024:6.1f} KB)")

    results.sort(key=lambda x: x["id"])

    # Only rewrite full bank.ts & manifest when building the full sounds.json set.
    if not args.ids:
        _write_bank_ts(args.bank_ts, results)
        total_bytes = sum(s["bytes"] for e in results for s in e["selected"])
        manifest = {
            "generated_at": dt.datetime.now(dt.timezone.utc).isoformat(),
            "provider": args.provider,
            "sounds_source": args.sounds,
            "takes_generated_per_id": args.takes,
            "variations_kept_per_id": args.keep,
            "bake_gain_db": not args.ignore_gain_db,
            "short_loop_format": args.short_loop_format,
            "offline_loop_seconds": args.offline_loop_seconds,
            "full_loop_duration": args.full_loop_duration,
            "sound_count": len(results),
            "file_count": sum(len(e["selected"]) for e in results),
            "total_bytes": total_bytes,
            "entries": results,
        }
        os.makedirs(os.path.dirname(os.path.abspath(args.manifest)), exist_ok=True)
        with open(args.manifest, "w", encoding="utf-8", newline="\n") as f:
            json.dump(manifest, f, indent=2)
            f.write("\n")
        elapsed = time.perf_counter() - t0
        print(
            f"DONE: {len(results)} IDs, {manifest['file_count']} files, "
            f"{total_bytes / (1024 * 1024):.2f} MB in {elapsed:.1f}s -> {args.bank_ts}"
        )
    else:
        elapsed = time.perf_counter() - t0
        print(f"DONE subset: {len(results)} ID(s) in {elapsed:.1f}s (bank.ts left untouched)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
