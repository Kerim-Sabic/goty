"""Explicit opt-in ElevenLabs Sound Effects client (LOCKED OFF by default).

API reference verified 2026-12-31:
- Endpoint: POST https://api.elevenlabs.io/v1/sound-generation
- Deprecation: `eleven_text_to_sound_v2` is deprecated and removed on 2027-03-01,
  but remains supported and selectable for loops per this task's specification.
  Always pass `model_id` explicitly; use `--loop-model` or `--model` to override
  to `eleven_text_to_sound_v3` before 2027-03-01.
- Minimum `duration_seconds`: 0.5s (safe floor reconciling Overview 0.1s vs API ref 0.5s).
- Output format conflict: Overview notes WAV 48 kHz for non-looping effects only;
  API ref lists `wav_48000` without stating a `loop: true` block, so callers should
  fall back to `mp3_44100_192` -> `mp3_44100_128` and decode locally.
- Pricing: $0.12/min ($0.002/s) on ElevenAPI, or 40 credits/s when duration is set.
"""

from __future__ import annotations

import json
import os
import time
from typing import Any

ENDPOINT = "https://api.elevenlabs.io/v1/sound-generation"
DEFAULT_ONESHOT_MODEL = "eleven_text_to_sound_v3"
DEFAULT_LOOP_MODEL = "eleven_text_to_sound_v2"
V2_DEPRECATION_DATE = "2027-03-01"
PRICE_PER_MINUTE_USD = 0.12
CREDITS_PER_SECOND = 40
MIN_DURATION_SECONDS = 0.5
MAX_DURATION_SECONDS = 30.0


def build_request_plan(
    sounds: dict[str, dict[str, Any]],
    *,
    takes: int = 4,
    oneshot_model: str = DEFAULT_ONESHOT_MODEL,
    loop_model: str = DEFAULT_LOOP_MODEL,
    model_override: str | None = None,
    output_format: str = "mp3_44100_192",
    prompt_influence: float = 0.45,
) -> dict[str, Any]:
    items: list[dict[str, Any]] = []
    total_seconds = 0.0
    v2_ids: list[str] = []

    for sound_id in sorted(sounds.keys()):
        spec = sounds[sound_id]
        is_loop = bool(spec.get("loop", False))
        dur = max(MIN_DURATION_SECONDS, min(MAX_DURATION_SECONDS, float(spec["seconds"])))
        model_id = model_override or (loop_model if is_loop else oneshot_model)
        if model_id == "eleven_text_to_sound_v2":
            v2_ids.append(sound_id)
        id_sec = dur * takes
        total_seconds += id_sec
        items.append({
            "id": sound_id,
            "loop": is_loop,
            "model_id": model_id,
            "duration_seconds": dur,
            "prompt_influence": prompt_influence,
            "output_format": output_format,
            "takes": takes,
            "total_seconds": round(id_sec, 3),
            "text": spec["prompt"],
        })

    warnings: list[str] = []
    if v2_ids:
        warnings.append(
            f"DEPRECATION WARNING: {len(v2_ids)} sound IDs select `eleven_text_to_sound_v2`, "
            f"which ElevenLabs removes on {V2_DEPRECATION_DATE}. Override via "
            f"`--loop-model eleven_text_to_sound_v3` or `--model eleven_text_to_sound_v3` before removal."
        )
    if any(item["loop"] for item in items) and output_format.startswith(("wav_", "pcm_")):
        warnings.append(
            "FORMAT NOTE: ElevenLabs Overview says WAV 48 kHz is for non-looping effects only; "
            "live requests fall back to mp3_44100_192 / mp3_44100_128 if rejected."
        )

    est_usd = (total_seconds / 60.0) * PRICE_PER_MINUTE_USD
    est_credits = int(round(total_seconds * CREDITS_PER_SECOND))
    return {
        "endpoint": ENDPOINT,
        "sound_count": len(items),
        "total_requests": len(items) * takes,
        "takes_per_id": takes,
        "total_seconds": round(total_seconds, 2),
        "estimated_api_usd": round(est_usd, 4),
        "estimated_credits": est_credits,
        "warnings": warnings,
        "items": items,
    }


def _check_unlock(allow_elevenlabs: bool, confirm_spend: bool) -> str:
    if not (allow_elevenlabs and confirm_spend):
        raise RuntimeError(
            "REFUSED: Live ElevenLabs calls are locked off. "
            "Requires BOTH --allow-elevenlabs and --confirm-spend plus ELEVENLABS_API_KEY env var. "
            "Use --dry-run-elevenlabs to inspect the request plan with zero spend."
        )
    api_key = os.environ.get("ELEVENLABS_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError(
            "REFUSED: ELEVENLABS_API_KEY environment variable is not set."
        )
    return api_key


def generate_take(
    text: str,
    duration_seconds: float,
    loop: bool,
    model_id: str,
    *,
    prompt_influence: float = 0.45,
    output_format: str = "mp3_44100_192",
    allow_elevenlabs: bool = False,
    confirm_spend: bool = False,
    timeout_s: int = 90,
    max_retries: int = 3,
) -> tuple[bytes, str, dict[str, str]]:
    """Perform a single live POST to ElevenLabs Sound Effects API (strictly opt-in)."""
    api_key = _check_unlock(allow_elevenlabs, confirm_spend)

    # Imported strictly after unlock check so offline runs never touch network modules.
    import urllib.error
    import urllib.parse
    import urllib.request

    dur = max(MIN_DURATION_SECONDS, min(MAX_DURATION_SECONDS, float(duration_seconds)))
    payload = json.dumps({
        "text": text,
        "model_id": model_id,
        "loop": bool(loop),
        "duration_seconds": dur,
        "prompt_influence": max(0.0, min(1.0, float(prompt_influence))),
    }).encode("utf-8")

    # Format fallback ladder when wav_48000 / mp3_44100_192 is unsupported by tier or loop flag.
    candidates = [output_format]
    for fb in ("mp3_44100_192", "mp3_44100_128"):
        if fb not in candidates:
            candidates.append(fb)

    last_err: Exception | None = None
    for fmt in candidates:
        url = f"{ENDPOINT}?{urllib.parse.urlencode({'output_format': fmt})}"
        for attempt in range(max_retries):
            req = urllib.request.Request(
                url,
                data=payload,
                method="POST",
                headers={
                    "xi-api-key": api_key,
                    "Content-Type": "application/json",
                },
            )
            try:
                with urllib.request.urlopen(req, timeout=timeout_s) as resp:
                    headers = {
                        "current-concurrent-requests": resp.headers.get("current-concurrent-requests", ""),
                        "maximum-concurrent-requests": resp.headers.get("maximum-concurrent-requests", ""),
                    }
                    return resp.read(), fmt, headers
            except urllib.error.HTTPError as exc:
                last_err = exc
                if exc.code in (400, 403, 422) and fmt != candidates[-1]:
                    # Try next output_format fallback (e.g., Pro-tier wav or loop format block).
                    break
                if exc.code in (429, 500, 502, 503, 504) and attempt + 1 < max_retries:
                    time.sleep(2.0 ** (attempt + 1))
                    continue
                raise
            except urllib.error.URLError as exc:
                last_err = exc
                if attempt + 1 < max_retries:
                    time.sleep(2.0 ** (attempt + 1))
                    continue
                raise

    raise RuntimeError(f"ElevenLabs request failed after format fallbacks: {last_err}")
