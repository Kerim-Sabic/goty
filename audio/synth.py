"""Deterministic physical material SFX synthesis for Witlands (stdlib Python + FFmpeg anoisesrc).

Every ID in sounds.json has a dedicated material-modeled generator:
- Zero pure oscillator beeps, zero speech/vocals, zero melodies or tunes.
- Siege drums are strictly nonmelodic percussion loops.
- All continuous loops wrap mathematically cleanly across buffer boundaries.
- Deterministic RNG keyed by sha256("witlands:<id>:take-<take_idx>").
"""

from __future__ import annotations

import hashlib
import math
import random
from typing import Any, Callable

from ffmpeg_ops import SR, render_noise_bed

TWO_PI = 2.0 * math.pi


def _rng_for(sound_id: str, take_idx: int) -> tuple[random.Random, int]:
    digest = hashlib.sha256(f"witlands:{sound_id}:take-{take_idx}".encode("utf-8")).digest()
    seed = int.from_bytes(digest[:8], "big")
    return random.Random(seed), seed & 0x7FFFFFFF


def _new_buf(duration_s: float, sr: int = SR) -> list[float]:
    return [0.0] * max(1, int(round(duration_s * sr)))


def _add(buf: list[float], idx: int, val: float, wrap: bool) -> None:
    n = len(buf)
    if wrap:
        buf[idx % n] += val
    elif 0 <= idx < n:
        buf[idx] += val


def _mix_in(buf: list[float], src: list[float], gain: float = 1.0, offset: int = 0, wrap: bool = False) -> None:
    n = len(buf)
    if wrap:
        for i, v in enumerate(src):
            buf[(offset + i) % n] += v * gain
    else:
        for i, v in enumerate(src):
            j = offset + i
            if 0 <= j < n:
                buf[j] += v * gain


def _normalize_buf(buf: list[float], peak: float = 0.85) -> list[float]:
    mx = max((abs(x) for x in buf), default=0.0)
    if mx <= 1e-9:
        return buf
    g = peak / mx
    return [x * g for x in buf]


def _clamp_loop_edges(buf: list[float], fade_ms: float = 4.0, sr: int = SR) -> list[float]:
    """Optional micro-blend ensuring zero discontinuity at wrap boundary if any transient touched an edge."""
    n = len(buf)
    k = min(int(round(fade_ms * 0.001 * sr)), n // 10)
    if k < 2:
        return buf
    # Smooth half-difference blend between tail and head so buf[-1] meets buf[0].
    diff = buf[0] - buf[-1]
    if abs(diff) > 0.002:
        for i in range(k):
            w = 0.5 * (1.0 - i / k)
            buf[i] -= diff * w
            buf[n - 1 - i] += diff * w
    return buf


class Biquad:
    """Direct Form II transposed biquad filter."""

    __slots__ = ("b0", "b1", "b2", "a1", "a2", "z1", "z2")

    def __init__(self, b0: float, b1: float, b2: float, a1: float, a2: float) -> None:
        self.b0 = b0
        self.b1 = b1
        self.b2 = b2
        self.a1 = a1
        self.a2 = a2
        self.z1 = 0.0
        self.z2 = 0.0

    def reset(self) -> None:
        self.z1 = 0.0
        self.z2 = 0.0

    def set_bandpass(self, freq_hz: float, q: float = 1.0, sr: int = SR) -> None:
        f = max(20.0, min(sr * 0.45, freq_hz))
        qv = max(0.1, q)
        w0 = TWO_PI * f / sr
        cw = math.cos(w0)
        sw = math.sin(w0)
        alpha = sw / (2.0 * qv)
        inv_a0 = 1.0 / (1.0 + alpha)
        self.b0 = alpha * inv_a0
        self.b1 = 0.0
        self.b2 = -alpha * inv_a0
        self.a1 = (-2.0 * cw) * inv_a0
        self.a2 = (1.0 - alpha) * inv_a0

    def set_lowpass(self, freq_hz: float, q: float = 0.707, sr: int = SR) -> None:
        f = max(20.0, min(sr * 0.45, freq_hz))
        qv = max(0.1, q)
        w0 = TWO_PI * f / sr
        cw = math.cos(w0)
        sw = math.sin(w0)
        alpha = sw / (2.0 * qv)
        inv_a0 = 1.0 / (1.0 + alpha)
        self.b0 = (1.0 - cw) * 0.5 * inv_a0
        self.b1 = (1.0 - cw) * inv_a0
        self.b2 = self.b0
        self.a1 = (-2.0 * cw) * inv_a0
        self.a2 = (1.0 - alpha) * inv_a0

    def set_highpass(self, freq_hz: float, q: float = 0.707, sr: int = SR) -> None:
        f = max(20.0, min(sr * 0.45, freq_hz))
        qv = max(0.1, q)
        w0 = TWO_PI * f / sr
        cw = math.cos(w0)
        sw = math.sin(w0)
        alpha = sw / (2.0 * qv)
        inv_a0 = 1.0 / (1.0 + alpha)
        self.b0 = (1.0 + cw) * 0.5 * inv_a0
        self.b1 = -(1.0 + cw) * inv_a0
        self.b2 = self.b0
        self.a1 = (-2.0 * cw) * inv_a0
        self.a2 = (1.0 - alpha) * inv_a0

    def step(self, x: float) -> float:
        y = self.b0 * x + self.z1
        self.z1 = self.b1 * x - self.a1 * y + self.z2
        self.z2 = self.b2 * x - self.a2 * y
        return y

    @classmethod
    def bandpass(cls, freq_hz: float, q: float = 1.0, sr: int = SR) -> "Biquad":
        b = cls(1.0, 0.0, 0.0, 0.0, 0.0)
        b.set_bandpass(freq_hz, q, sr)
        return b

    @classmethod
    def lowpass(cls, freq_hz: float, q: float = 0.707, sr: int = SR) -> "Biquad":
        b = cls(1.0, 0.0, 0.0, 0.0, 0.0)
        b.set_lowpass(freq_hz, q, sr)
        return b

    @classmethod
    def highpass(cls, freq_hz: float, q: float = 0.707, sr: int = SR) -> "Biquad":
        b = cls(1.0, 0.0, 0.0, 0.0, 0.0)
        b.set_highpass(freq_hz, q, sr)
        return b


# ---------------------------------------------------------------------------
# Physical synthesis primitives
# ---------------------------------------------------------------------------

def modal_hit(
    buf: list[float],
    start_s: float,
    freqs: list[float],
    decays: list[float],
    amps: list[float],
    exc_noise_ms: float,
    exc_bp_hz: float,
    rng: random.Random,
    *,
    exc_amp: float = 0.55,
    exc_q: float = 1.2,
    amp: float = 1.0,
    attack_ms: float = 1.2,
    wrap: bool = False,
    sr: int = SR,
) -> None:
    """Contact transient + exponentially decaying physical resonant modes."""
    start = int(round(start_s * sr))
    max_dec = max(decays) if decays else 0.05
    dur_n = int(round(min(max(max_dec * 6.5, exc_noise_ms * 0.001 + 0.02), 3.0) * sr))
    atk_n = max(1, int(round(attack_ms * 0.001 * sr)))
    exc_n = max(1, int(round(exc_noise_ms * 0.001 * sr)))

    # Precompute angular steps and decay factors per mode.
    modes = []
    for f, d, a in zip(freqs, decays, amps):
        if f >= sr * 0.45 or d <= 0.0005:
            continue
        phase0 = rng.uniform(0.0, 0.35)
        w = TWO_PI * f / sr
        r = math.exp(-1.0 / (d * sr))
        modes.append([a, math.sin(phase0), math.cos(phase0), math.sin(w), math.cos(w), r])

    bp = Biquad.bandpass(exc_bp_hz, exc_q, sr)
    inv_exc = 1.0 / max(1, exc_n)
    inv_atk = 1.0 / atk_n

    for i in range(dur_n):
        val = 0.0
        env_atk = i * inv_atk if i < atk_n else 1.0
        for m in modes:
            # m = [amp, s, c, sin_w, cos_w, decay_r]
            val += m[0] * m[1]
            ns = m[1] * m[4] + m[2] * m[3]
            nc = m[2] * m[4] - m[1] * m[3]
            m[1] = ns * m[5]
            m[2] = nc * m[5]
        val *= env_atk
        if i < exc_n:
            u = i * inv_exc
            e_env = math.sin(math.pi * u) * (1.0 - 0.65 * u)
            val += exc_amp * e_env * bp.step(rng.uniform(-1.0, 1.0))
        _add(buf, start + i, val * amp, wrap)


def membrane_hit(
    buf: list[float],
    start_s: float,
    f_base: float,
    pitch_drop_ratio: float,
    pitch_tau: float,
    decay_s: float,
    slap_amp: float,
    rng: random.Random,
    *,
    shell_amp: float = 0.35,
    amp: float = 1.0,
    wrap: bool = False,
    sr: int = SR,
) -> None:
    """Circular drumhead with pitch-tension drop, Bessel overtones, slap transient & wood shell."""
    start = int(round(start_s * sr))
    dur_n = int(round(min(decay_s * 6.0, 2.8) * sr))
    slap_n = max(1, int(round(0.016 * sr)))
    atk_n = max(1, int(round(0.0012 * sr)))

    bp_slap = Biquad.bandpass(min(2600.0, f_base * 9.5 + 450.0), 1.3, sr)
    bp_shell = Biquad.bandpass(f_base * 2.1, 2.6, sr)

    ph0 = 0.0
    ph1 = rng.uniform(0.0, 0.5)
    ph2 = rng.uniform(0.0, 0.5)
    pitch_k = math.exp(-1.0 / (max(0.005, pitch_tau) * sr))
    p_env = 1.0
    amp_k = math.exp(-1.0 / (max(0.01, decay_s) * sr))
    ov1_k = math.exp(-1.0 / (max(0.008, decay_s * 0.55) * sr))
    ov2_k = math.exp(-1.0 / (max(0.006, decay_s * 0.34) * sr))
    a0 = 1.0
    a1 = 0.34
    a2 = 0.16

    for i in range(dur_n):
        f = f_base * (1.0 + pitch_drop_ratio * p_env)
        p_env *= pitch_k
        w = TWO_PI * f / sr
        ph0 += w
        ph1 += w * 1.593
        ph2 += w * 2.136

        atk = i / atk_n if i < atk_n else 1.0
        body = a0 * math.sin(ph0) + a1 * math.sin(ph1) + a2 * math.sin(ph2)
        a0 *= amp_k
        a1 *= ov1_k
        a2 *= ov2_k

        # Subtle skin saturation gives warm tactile knock without harsh clipping.
        body = math.tanh(body * 1.15)
        n_val = 0.0
        if i < slap_n:
            u = i / slap_n
            n_src = rng.uniform(-1.0, 1.0)
            n_val = slap_amp * (1.0 - u) * (1.0 - u) * bp_slap.step(n_src) + shell_amp * (1.0 - u) * bp_shell.step(n_src)
        _add(buf, start + i, (body * atk + n_val) * amp, wrap)


def noise_burst(
    buf: list[float],
    start_s: float,
    dur_s: float,
    f_start: float,
    f_end: float,
    q: float,
    attack_s: float,
    decay_s: float,
    rng: random.Random,
    *,
    amp: float = 1.0,
    shape: str = "exp",
    amp_mod_hz: float = 0.0,
    amp_mod_depth: float = 0.0,
    wrap: bool = False,
    sr: int = SR,
) -> None:
    """Swept resonant bandpass noise with smooth envelope."""
    start = int(round(start_s * sr))
    n = max(2, int(round(dur_s * sr)))
    atk_n = max(1, min(n // 2, int(round(attack_s * sr))))
    bp = Biquad.bandpass(f_start, q, sr)
    log_f0 = math.log(max(30.0, f_start))
    log_f1 = math.log(max(30.0, f_end))
    lp_prev = 0.0  # slight pink tinting for organic texture
    recalc_mask = 31

    for i in range(n):
        u = i / (n - 1)
        if (i & recalc_mask) == 0:
            f_now = math.exp(log_f0 + (log_f1 - log_f0) * u)
            bp.set_bandpass(f_now, q, sr)

        w = rng.uniform(-1.0, 1.0)
        lp_prev = 0.65 * lp_prev + 0.35 * w
        sig = bp.step(0.6 * w + 0.4 * lp_prev)

        if i < atk_n:
            env = 0.5 - 0.5 * math.cos(math.pi * i / atk_n)
        elif shape == "arch":
            rem = (i - atk_n) / max(1, n - atk_n)
            env = math.sin(math.pi * (0.5 + 0.5 * rem))
        elif shape == "hann":
            env = 0.5 - 0.5 * math.cos(TWO_PI * u)
        else:
            t_rem = (i - atk_n) / sr
            env = math.exp(-t_rem / max(0.005, decay_s))
            tail_n = max(1, min(int(0.012 * sr), n // 6))
            if i > n - tail_n:
                env *= (n - i) / tail_n

        if amp_mod_hz > 0.0:
            env *= 1.0 - amp_mod_depth * (0.5 - 0.5 * math.cos(TWO_PI * amp_mod_hz * i / sr))
        _add(buf, start + i, sig * env * amp, wrap)


def stick_slip_creak(
    buf: list[float],
    start_s: float,
    dur_s: float,
    rate_start: float,
    rate_end: float,
    body_hz: float,
    q: float,
    rng: random.Random,
    *,
    amp: float = 1.0,
    jitter: float = 0.28,
    wrap: bool = False,
    sr: int = SR,
) -> None:
    """Asymmetric stick-slip impulse series through a resonant wood/rope/rubber body."""
    start = int(round(start_s * sr))
    n = max(2, int(round(dur_s * sr)))
    bp1 = Biquad.bandpass(body_hz, q, sr)
    bp2 = Biquad.bandpass(body_hz * 1.92, q * 0.85, sr)
    atk_n = max(1, int(round(min(0.025, dur_s * 0.15) * sr)))
    rel_n = max(1, int(round(min(0.04, dur_s * 0.2) * sr)))

    phase = 0.0
    next_gap = 1.0
    for i in range(n):
        u = i / (n - 1)
        rate = rate_start + (rate_end - rate_start) * u
        phase += rate / sr
        imp = 0.0
        if phase >= next_gap:
            phase -= next_gap
            next_gap = max(0.35, 1.0 + rng.uniform(-jitter, jitter))
            imp = rng.uniform(0.45, 1.0) * (1.0 if rng.random() > 0.12 else -0.6)
        raw = imp + 0.06 * rng.uniform(-1.0, 1.0) * (0.4 + 0.6 * math.sin(math.pi * u))
        if (i & 63) == 0:
            shift = 0.92 + 0.16 * u
            bp1.set_bandpass(body_hz * shift, q, sr)
            bp2.set_bandpass(body_hz * 1.92 * shift, q * 0.85, sr)
        y = 0.75 * bp1.step(raw) + 0.4 * bp2.step(raw)
        if i < atk_n:
            env = i / atk_n
        elif i > n - rel_n:
            env = (n - i) / rel_n
        else:
            env = 1.0
        _add(buf, start + i, y * env * amp, wrap)


def pebble_scatter(
    buf: list[float],
    start_s: float,
    span_s: float,
    count: int,
    f_lo: float,
    f_hi: float,
    rng: random.Random,
    *,
    amp: float = 0.5,
    decay_range: tuple[float, float] = (0.008, 0.032),
    wrap: bool = False,
    sr: int = SR,
) -> None:
    """Poisson-like mineral/stone/gravel/crumb micro-impact grains."""
    for k in range(count):
        frac = (k / max(1, count)) ** 1.35 + rng.uniform(0.0, 0.08)
        t = start_s + min(span_s, frac * span_s)
        f0 = rng.uniform(f_lo, f_hi)
        dec = rng.uniform(decay_range[0], decay_range[1])
        a = amp * rng.uniform(0.28, 1.0) * (1.0 - 0.45 * (k / max(1, count)))
        modal_hit(
            buf, t,
            freqs=[f0, f0 * rng.uniform(1.42, 1.91), f0 * rng.uniform(2.3, 3.0)],
            decays=[dec, dec * 0.6, dec * 0.35],
            amps=[0.8, 0.45, 0.25],
            exc_noise_ms=2.5,
            exc_bp_hz=min(7500.0, f0 * 1.4),
            rng=rng,
            exc_amp=0.65,
            amp=a,
            attack_ms=0.4,
            wrap=wrap,
            sr=sr,
        )


def _swept_bell_chirp(
    buf: list[float],
    start_s: float,
    dur_s: float,
    f_start: float,
    f_end: float,
    rng: random.Random,
    *,
    amp: float = 0.08,
    wrap: bool = False,
    sr: int = SR,
) -> None:
    """Soft distant natural bird-like air whistle puff (non-melodic)."""
    start = int(round(start_s * sr))
    n = max(2, int(round(dur_s * sr)))
    ph = 0.0
    bp = Biquad.bandpass((f_start + f_end) * 0.5, 4.0, sr)
    for i in range(n):
        u = i / (n - 1)
        f = f_start + (f_end - f_start) * (u ** 0.8) + 35.0 * math.sin(TWO_PI * 24.0 * u)
        ph += TWO_PI * f / sr
        env = math.sin(math.pi * u) ** 1.8
        breath = bp.step(rng.uniform(-1.0, 1.0)) * 0.25
        _add(buf, start + i, (math.sin(ph) * 0.78 + breath) * env * amp, wrap)


def _wood_clack(buf: list[float], start_s: float, base_hz: float, rng: random.Random, amp: float = 0.6, wrap: bool = False) -> None:
    modal_hit(
        buf, start_s,
        freqs=[base_hz, base_hz * 1.86, base_hz * 2.94],
        decays=[0.042, 0.025, 0.015],
        amps=[0.85, 0.5, 0.25],
        exc_noise_ms=4.0,
        exc_bp_hz=base_hz * 2.1,
        rng=rng,
        exc_amp=0.55,
        amp=amp,
        wrap=wrap,
    )


def _brass_click(buf: list[float], start_s: float, base_hz: float, rng: random.Random, amp: float = 0.65, wrap: bool = False) -> None:
    modal_hit(
        buf, start_s,
        freqs=[base_hz, base_hz * 1.72, base_hz * 2.61, base_hz * 3.85],
        decays=[0.022, 0.016, 0.011, 0.008],
        amps=[0.7, 0.52, 0.34, 0.2],
        exc_noise_ms=2.2,
        exc_bp_hz=min(7800.0, base_hz * 1.8),
        rng=rng,
        exc_amp=0.65,
        amp=amp,
        attack_ms=0.35,
        wrap=wrap,
    )


def _footstep_wood(buf: list[float], start_s: float, rng: random.Random, amp: float = 0.14, wrap: bool = False) -> None:
    f = rng.uniform(115.0, 165.0)
    modal_hit(
        buf, start_s,
        freqs=[f, f * 2.15, f * 3.4],
        decays=[0.055, 0.032, 0.018],
        amps=[0.9, 0.4, 0.2],
        exc_noise_ms=10.0,
        exc_bp_hz=rng.uniform(420.0, 780.0),
        rng=rng,
        exc_amp=0.5,
        amp=amp,
        attack_ms=1.5,
        wrap=wrap,
    )


def _campfire_crackle(buf: list[float], dur_s: float, rng: random.Random, count: int, amp: float = 0.09) -> None:
    for _ in range(count):
        t = rng.uniform(0.0, dur_s)
        f = rng.uniform(1800.0, 5600.0)
        modal_hit(
            buf, t,
            freqs=[f, f * 1.63],
            decays=[rng.uniform(0.003, 0.009), 0.004],
            amps=[0.9, 0.4],
            exc_noise_ms=2.0,
            exc_bp_hz=f,
            rng=rng,
            exc_amp=0.8,
            amp=amp * rng.uniform(0.35, 1.0),
            attack_ms=0.2,
            wrap=True,
        )


def _cricket_chirps(buf: list[float], dur_s: float, rng: random.Random, voices: int = 3, amp: float = 0.045) -> None:
    sr = SR
    n = len(buf)
    for v in range(voices):
        carrier = rng.uniform(4150.0, 4820.0)
        pulse_hz = rng.uniform(22.0, 29.0)
        chirp_period = rng.uniform(0.85, 1.65)
        offset = rng.uniform(0.0, chirp_period)
        t = offset
        while t < dur_s:
            # 3-4 rapid pulses per chirp
            n_pulses = rng.randint(3, 5)
            p_len = 1.0 / pulse_hz
            for p in range(n_pulses):
                start = int(round((t + p * p_len) * sr))
                plen = int(round(p_len * 0.72 * sr))
                ph = 0.0
                for i in range(plen):
                    u = i / max(1, plen - 1)
                    ph += TWO_PI * carrier / sr
                    env = math.sin(math.pi * u) ** 1.4
                    val = (math.sin(ph) + 0.18 * math.sin(2.0 * ph)) * env * amp * (0.7 + 0.3 * (v == 0))
                    buf[(start + i) % n] += val
            t += chirp_period * rng.uniform(0.88, 1.12)


# ---------------------------------------------------------------------------
# Dedicated generators for all 46 IDs in sounds.json
# ---------------------------------------------------------------------------

def _gen_button(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = _new_buf(max(0.28, dur))
    f0 = rng.uniform(148.0, 178.0)
    modal_hit(buf, 0.012, [f0, f0 * 2.42, f0 * 4.1], [0.055, 0.028, 0.014], [1.0, 0.46, 0.2], 5.5, rng.uniform(750, 1150), rng, exc_amp=0.6, amp=0.95)
    # Tiny spring/wood cap settle
    modal_hit(buf, 0.018, [rng.uniform(420, 520), rng.uniform(980, 1250)], [0.018, 0.01], [0.35, 0.18], 3.0, 1800, rng, exc_amp=0.45, amp=0.55)
    return _normalize_buf(buf)


def _gen_back(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = _new_buf(max(0.32, dur))
    slide_d = rng.uniform(0.14, 0.19)
    # Wood-on-wood drawer slide friction
    noise_burst(buf, 0.01, slide_d, rng.uniform(420, 520), rng.uniform(860, 1120), 2.2, 0.02, 0.12, rng, amp=0.72, shape="hann")
    stick_slip_creak(buf, 0.015, slide_d * 0.9, 55.0, 95.0, rng.uniform(320, 410), 2.6, rng, amp=0.35)
    # Muted wooden stop bump
    f0 = rng.uniform(128, 155)
    modal_hit(buf, 0.01 + slide_d * 0.88, [f0, f0 * 2.28], [0.05, 0.024], [0.95, 0.35], 7.0, 560, rng, exc_amp=0.5, amp=0.9)
    return _normalize_buf(buf)


def _gen_score_tick(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = _new_buf(max(0.22, dur))
    f0 = rng.uniform(2320.0, 2680.0)
    _brass_click(buf, 0.012, f0, rng, amp=1.0)
    # Subtle tiny secondary escapement tooth 2ms later
    _brass_click(buf, 0.012 + rng.uniform(0.002, 0.004), f0 * 1.48, rng, amp=0.22)
    return _normalize_buf(buf)


def _gen_score_lands(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = _new_buf(max(0.55, dur))
    f_tbl = rng.uniform(74.0, 86.0)
    membrane_hit(buf, 0.012, f_tbl, 0.55, 0.032, 0.14, 0.45, rng, shell_amp=0.45, amp=1.0)
    modal_hit(buf, 0.012, [rng.uniform(195, 230), rng.uniform(410, 490), rng.uniform(1280, 1580)], [0.085, 0.048, 0.02], [0.7, 0.42, 0.32], 6.5, 1450, rng, exc_amp=0.7, amp=0.85)
    return _normalize_buf(buf)


def _gen_good_hit(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = _new_buf(max(0.55, dur))
    # Rosewood marimba bar modes: ~1 : 3.98 : 9.2 (no chord/melody, single warm note)
    f0 = rng.uniform(510.0, 560.0)
    modal_hit(buf, 0.012, [f0, f0 * 3.98, f0 * 9.2], [0.24, 0.065, 0.018], [1.0, 0.34, 0.11], 6.0, 1450, rng, exc_amp=0.42, attack_ms=1.6, amp=0.95)
    # Soft mallet wood snap
    modal_hit(buf, 0.012, [rng.uniform(980, 1180), rng.uniform(2100, 2450)], [0.014, 0.008], [0.32, 0.16], 3.0, 2200, rng, exc_amp=0.55, amp=0.45)
    return _normalize_buf(buf)


def _gen_great_hit(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = _new_buf(max(1.25, dur))
    # Deep triumphant drum hit
    membrane_hit(buf, 0.012, rng.uniform(66.0, 76.0), 1.15, 0.042, 0.34, 0.42, rng, shell_amp=0.35, amp=1.0)
    # Shimmering non-melodic glass chime bloom (staggered inharmonic crystal partials)
    chime_freqs = [2140.0, 2785.0, 3410.0, 4290.0, 5120.0, 6080.0]
    for i, base in enumerate(chime_freqs):
        t = 0.085 + i * rng.uniform(0.032, 0.055)
        f = base * rng.uniform(0.96, 1.04)
        modal_hit(buf, t, [f, f * 2.756], [rng.uniform(0.32, 0.56), 0.14], [0.42, 0.14], 2.5, f, rng, exc_amp=0.18, attack_ms=6.0, amp=0.46)
    noise_burst(buf, 0.07, 0.48, 3200.0, 5400.0, 2.2, 0.09, 0.25, rng, amp=0.14)
    return _normalize_buf(buf)


def _gen_miss(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = _new_buf(max(0.45, dur))
    # Hollow wood knock with gentle comedic falling pitch
    n = int(0.36 * SR)
    start = int(0.012 * SR)
    f_start = rng.uniform(300.0, 340.0)
    f_end = f_start * rng.uniform(0.64, 0.72)
    ph = 0.0
    ph2 = 0.0
    bp = Biquad.bandpass(950.0, 2.0, SR)
    for i in range(n):
        u = i / max(1, n - 1)
        f = f_start * ((f_end / f_start) ** (u ** 0.75))
        ph += TWO_PI * f / SR
        ph2 += TWO_PI * (f * 2.18) / SR
        env = math.exp(-i / (0.11 * SR)) * (1.0 if i > 40 else i / 40.0)
        knock = bp.step(rng.uniform(-1.0, 1.0)) * math.exp(-i / (0.008 * SR)) * 0.55
        _add(buf, start + i, (math.sin(ph) * 0.85 + math.sin(ph2) * 0.28) * env + knock, False)
    return _normalize_buf(buf)


def _gen_hex_flips(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = _new_buf(max(0.75, dur))
    # Quick stone edge lift scrape
    noise_burst(buf, 0.01, 0.085, 650.0, 1650.0, 1.8, 0.012, 0.055, rng, amp=0.38)
    # Weighty thick stone tile landing on packed earth
    t_land = rng.uniform(0.075, 0.105)
    membrane_hit(buf, t_land, rng.uniform(58.0, 68.0), 0.75, 0.036, 0.18, 0.38, rng, shell_amp=0.3, amp=1.0)
    modal_hit(buf, t_land, [rng.uniform(170, 215), rng.uniform(430, 540), rng.uniform(960, 1180)], [0.065, 0.035, 0.018], [0.65, 0.42, 0.28], 9.0, 1080, rng, exc_amp=0.72, amp=0.8)
    pebble_scatter(buf, t_land + 0.035, 0.36, rng.randint(7, 11), 1150.0, 3800.0, rng, amp=0.32)
    return _normalize_buf(buf)


def _gen_territory_ripple(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = _new_buf(max(0.42, dur))
    # Single dry warm kalimba tine + gourd body
    f0 = rng.uniform(375.0, 415.0)
    modal_hit(buf, 0.012, [f0, f0 * 0.5, f0 * 2.91, f0 * 5.42], [0.22, 0.14, 0.045, 0.014], [1.0, 0.28, 0.26, 0.1], 4.0, 2100, rng, exc_amp=0.36, attack_ms=1.1, amp=0.95)
    return _normalize_buf(buf)


def _gen_camera_dive(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = _new_buf(max(0.82, dur))
    noise_burst(buf, 0.01, 0.62, rng.uniform(1750, 2150), rng.uniform(220, 290), 1.45, 0.065, 0.38, rng, amp=0.9, shape="arch")
    noise_burst(buf, 0.03, 0.56, rng.uniform(720, 920), rng.uniform(120, 165), 1.1, 0.08, 0.34, rng, amp=0.58, shape="arch")
    # Soft cushioned landing puff
    t_land = rng.uniform(0.50, 0.58)
    membrane_hit(buf, t_land, rng.uniform(72, 86), 0.45, 0.04, 0.14, 0.22, rng, shell_amp=0.2, amp=0.46)
    noise_burst(buf, t_land, 0.18, 420.0, 180.0, 1.0, 0.015, 0.08, rng, amp=0.35)
    return _normalize_buf(buf)


def _gen_camera_out(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = _new_buf(max(0.88, dur))
    noise_burst(buf, 0.01, 0.72, rng.uniform(210, 280), rng.uniform(1950, 2400), 1.35, 0.16, 0.35, rng, amp=0.88, shape="hann")
    noise_burst(buf, 0.06, 0.78, rng.uniform(480, 620), rng.uniform(2800, 3600), 1.05, 0.22, 0.4, rng, amp=0.44, shape="hann")
    return _normalize_buf(buf)


def _gen_cloud_clears(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = _new_buf(max(1.05, dur))
    noise_burst(buf, 0.01, 0.76, rng.uniform(820, 1020), rng.uniform(2150, 2750), 1.25, 0.14, 0.42, rng, amp=0.72, shape="hann")
    # One gentle distant bell resonance near the end
    f_bell = rng.uniform(740.0, 810.0)
    modal_hit(buf, rng.uniform(0.56, 0.64), [f_bell, f_bell * 2.0, f_bell * 2.756, f_bell * 4.07], [0.46, 0.25, 0.16, 0.08], [0.55, 0.25, 0.14, 0.06], 3.0, f_bell * 2.2, rng, exc_amp=0.14, attack_ms=5.0, amp=0.68)
    return _normalize_buf(buf)


def _gen_dial_turn(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = _new_buf(max(0.28, dur))
    # Heavy brass safe dial ratchet notch
    _brass_click(buf, 0.012, rng.uniform(1850, 2200), rng, amp=0.95)
    modal_hit(buf, 0.014, [rng.uniform(780, 920), rng.uniform(1480, 1720)], [0.045, 0.025], [0.55, 0.3], 4.0, 1300, rng, exc_amp=0.55, amp=0.75)
    # Subtle heavy detent settle
    _brass_click(buf, 0.012 + rng.uniform(0.018, 0.026), rng.uniform(1180, 1360), rng, amp=0.35)
    return _normalize_buf(buf)


def _gen_dial_locks(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = _new_buf(max(0.45, dur))
    # Pin drop transient
    _brass_click(buf, 0.012, rng.uniform(2600, 3100), rng, amp=0.7)
    # Heavy brass cylinder clunk
    t2 = 0.012 + rng.uniform(0.014, 0.022)
    f0 = rng.uniform(285.0, 340.0)
    modal_hit(buf, t2, [f0, f0 * 2.48, f0 * 4.12, f0 * 6.05], [0.11, 0.065, 0.036, 0.018], [0.95, 0.55, 0.32, 0.16], 5.5, 1150, rng, exc_amp=0.65, amp=0.95)
    return _normalize_buf(buf)


def _gen_dial_rattles(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = _new_buf(max(0.45, dur))
    count = rng.randint(5, 7)
    t = 0.012
    for i in range(count):
        f = rng.uniform(1450.0, 3400.0)
        _brass_click(buf, t, f, rng, amp=rng.uniform(0.45, 0.95) * (1.0 - 0.1 * i))
        t += rng.uniform(0.032, 0.068)
    return _normalize_buf(buf)


def _gen_vault_opens(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = _new_buf(max(1.85, dur))
    # 3 heavy iron bolts retracting
    bolt_times = [0.02, 0.24 + rng.uniform(-0.03, 0.03), 0.46 + rng.uniform(-0.03, 0.03)]
    for idx, bt in enumerate(bolt_times):
        f_b = rng.uniform(210.0, 290.0) * (1.0 + 0.08 * idx)
        modal_hit(buf, bt, [f_b, f_b * 2.32, f_b * 4.6], [0.09, 0.05, 0.028], [0.85, 0.5, 0.28], 8.0, 1100, rng, exc_amp=0.72, amp=0.88)
        noise_burst(buf, bt + 0.02, 0.14, 900.0, 1800.0, 2.5, 0.01, 0.08, rng, amp=0.35)
    # Deep low door gear rumble
    rumble = render_noise_bed(1.2, f"anoisesrc=color=brown:seed={seed}:r={SR}:d=1.8,lowpass=f=180,highpass=f=32", seed, overlap_s=0.1)
    for i, x in enumerate(rumble):
        u = i / max(1, len(rumble) - 1)
        env = math.sin(math.pi * u) ** 1.2
        _add(buf, int(0.48 * SR) + i, x * env * 1.15, False)
    stick_slip_creak(buf, 0.55, 0.72, 18.0, 11.0, rng.uniform(180, 230), 3.0, rng, amp=0.45)
    # Pressurized air release hiss
    noise_burst(buf, 0.88, 0.82, rng.uniform(2600, 3400), rng.uniform(950, 1300), 0.9, 0.04, 0.42, rng, amp=0.62)
    return _normalize_buf(buf)


def _gen_hand_raised(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = _new_buf(max(0.28, dur))
    noise_burst(buf, 0.012, rng.uniform(0.16, 0.22), rng.uniform(980, 1300), rng.uniform(2600, 3300), 1.4, 0.025, 0.09, rng, amp=0.9, shape="hann")
    noise_burst(buf, 0.04, rng.uniform(0.1, 0.15), 2200.0, 3900.0, 2.0, 0.02, 0.07, rng, amp=0.35, shape="hann")
    return _normalize_buf(buf)


def _gen_many_hands(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = _new_buf(max(1.1, dur))
    # Non-speech agreement bustle: cloth shifts, wooden bleacher creaks, soft scattered claps, warm noise swell
    noise_burst(buf, 0.02, 0.98, 420.0, 680.0, 1.1, 0.18, 0.5, rng, amp=0.55, shape="hann")
    noise_burst(buf, 0.08, 0.88, 1200.0, 1900.0, 1.6, 0.2, 0.45, rng, amp=0.28, shape="hann")
    for _ in range(rng.randint(10, 15)):
        t = rng.uniform(0.05, 0.85)
        noise_burst(buf, t, rng.uniform(0.08, 0.16), rng.uniform(1100, 1900), rng.uniform(2200, 3400), 1.8, 0.015, 0.06, rng, amp=rng.uniform(0.18, 0.34), shape="hann")
    for _ in range(rng.randint(5, 8)):
        t = rng.uniform(0.12, 0.78)
        _footstep_wood(buf, t, rng, amp=rng.uniform(0.12, 0.24))
    # Soft muted palm-clap taps (no vocal speech)
    for _ in range(rng.randint(6, 10)):
        t = rng.uniform(0.16, 0.86)
        noise_burst(buf, t, 0.028, rng.uniform(950, 1750), rng.uniform(700, 1300), 1.5, 0.002, 0.014, rng, amp=rng.uniform(0.22, 0.38))
    return _normalize_buf(buf)


def _gen_nobody(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = _new_buf(max(2.9, dur))
    # Intentional hushed stadium air before eruption (~0.42-0.52s)
    hush_end = rng.uniform(0.42, 0.52)
    hush = render_noise_bed(hush_end + 0.2, f"anoisesrc=color=pink:seed={seed}:r={SR}:d={hush_end + 0.8:.3f},bandpass=f=320:w=280,lowpass=f=900", seed, overlap_s=0.1)
    for i in range(min(len(buf), int((hush_end + 0.1) * SR))):
        _add(buf, i, hush[i] * 0.055, False)

    # Massive non-speech stadium roar eruption: wide layered wind/crowd-rush noise + wooden bleacher stomps
    roar_len = len(buf) / SR - hush_end
    roar_low = render_noise_bed(roar_len, f"anoisesrc=color=brown:seed={seed + 1}:r={SR}:d={roar_len + 0.6:.3f},bandpass=f=240:w=220", seed + 1, overlap_s=0.2)
    roar_mid = render_noise_bed(roar_len, f"anoisesrc=color=pink:seed={seed + 2}:r={SR}:d={roar_len + 0.6:.3f},bandpass=f=760:w=900", seed + 2, overlap_s=0.2)
    roar_air = render_noise_bed(roar_len, f"anoisesrc=color=white:seed={seed + 3}:r={SR}:d={roar_len + 0.6:.3f},bandpass=f=2100:w=1800,lowpass=f=4200", seed + 3, overlap_s=0.2)
    start = int(hush_end * SR)
    n_roar = len(roar_mid)
    for i in range(n_roar):
        u = i / max(1, n_roar - 1)
        atk = min(1.0, (i / (0.14 * SR)) ** 0.7)
        swell = 0.72 + 0.28 * math.sin(math.pi * min(1.0, u * 1.15))
        tail = 1.0 if u < 0.78 else max(0.0, (1.0 - u) / 0.22)
        env = atk * swell * tail
        val = roar_low[i] * 1.45 + roar_mid[i] * 1.05 + roar_air[i] * 0.55
        _add(buf, start + i, val * env, False)

    # Distant bleacher wooden stomps & banner flutter
    for k in range(18):
        t = hush_end + 0.04 + k * rng.uniform(0.08, 0.14)
        if t < len(buf) / SR - 0.1:
            membrane_hit(buf, t, rng.uniform(52, 78), 0.35, 0.04, 0.15, 0.2, rng, amp=rng.uniform(0.18, 0.36))
    for _ in range(28):
        t = hush_end + rng.uniform(0.05, roar_len - 0.25)
        noise_burst(buf, t, rng.uniform(0.025, 0.055), rng.uniform(1100, 2600), rng.uniform(800, 1800), 1.4, 0.002, 0.02, rng, amp=rng.uniform(0.14, 0.26))
    return _normalize_buf(buf)


def _gen_stretching(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = _new_buf(max(0.85, dur))
    n = int(0.86 * SR)
    start = int(0.015 * SR)
    # Rising elastic rubber tension tone (gritty damped vibration, not a pure beep)
    f0 = rng.uniform(115.0, 138.0)
    f1 = rng.uniform(240.0, 290.0)
    ph = 0.0
    bp = Biquad.bandpass(360.0, 2.2, SR)
    for i in range(n):
        u = i / max(1, n - 1)
        f = f0 * ((f1 / f0) ** (u ** 0.9)) * (1.0 + 0.018 * math.sin(TWO_PI * 19.0 * u))
        ph += TWO_PI * f / SR
        env = math.sin(math.pi * u) ** 0.85
        raw = math.tanh(1.5 * math.sin(ph) + 0.35 * math.sin(2.0 * ph)) + 0.28 * rng.uniform(-1.0, 1.0)
        if (i & 63) == 0:
            bp.set_bandpass(f * 2.2, 2.2, SR)
        _add(buf, start + i, bp.step(raw) * env * 0.72, False)
    stick_slip_creak(buf, 0.08, 0.72, 28.0, 56.0, rng.uniform(260, 320), 3.4, rng, amp=0.58)
    return _normalize_buf(buf)


def _gen_object_lands(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = _new_buf(max(0.85, dur))
    membrane_hit(buf, 0.012, rng.uniform(50.0, 58.0), 0.95, 0.048, 0.28, 0.55, rng, shell_amp=0.35, amp=1.0)
    noise_burst(buf, 0.012, 0.36, 680.0, 160.0, 0.9, 0.005, 0.16, rng, amp=0.72)
    pebble_scatter(buf, 0.04, 0.45, rng.randint(10, 16), 900.0, 3600.0, rng, amp=0.28)
    return _normalize_buf(buf)


def _gen_parachute(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = _new_buf(max(0.68, dur))
    # Sudden canvas air-trap pop
    membrane_hit(buf, 0.012, rng.uniform(82, 104), 0.9, 0.025, 0.12, 0.65, rng, shell_amp=0.25, amp=0.85)
    # Taut sailcloth snap + rapid wind flutter
    noise_burst(buf, 0.012, 0.18, 2200.0, 480.0, 1.3, 0.003, 0.085, rng, amp=1.0)
    noise_burst(buf, 0.11, 0.48, 720.0, 360.0, 1.5, 0.02, 0.26, rng, amp=0.62, amp_mod_hz=rng.uniform(13, 18), amp_mod_depth=0.65)
    return _normalize_buf(buf)


def _gen_pin_lands(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = _new_buf(max(0.32, dur))
    # Firm dual-heel boot thump on turf + short grass crush
    membrane_hit(buf, 0.012, rng.uniform(92, 112), 0.65, 0.024, 0.085, 0.35, rng, shell_amp=0.25, amp=0.95)
    membrane_hit(buf, 0.012 + rng.uniform(0.022, 0.036), rng.uniform(104, 126), 0.55, 0.022, 0.07, 0.28, rng, shell_amp=0.2, amp=0.62)
    noise_burst(buf, 0.012, 0.14, 1800.0, 950.0, 1.3, 0.004, 0.06, rng, amp=0.52)
    return _normalize_buf(buf)


def _gen_distance_line(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = _new_buf(max(0.75, dur))
    zip_d = rng.uniform(0.46, 0.56)
    noise_burst(buf, 0.012, zip_d, rng.uniform(2200, 2600), rng.uniform(5200, 6200), 2.8, 0.018, 0.42, rng, amp=0.68, shape="hann")
    # Rapid metallic tape teeth clicks
    t = 0.018
    while t < zip_d:
        _brass_click(buf, t, rng.uniform(3400, 5200), rng, amp=0.22)
        t += rng.uniform(0.016, 0.028)
    # Sharp brass lock stop
    _brass_click(buf, zip_d, rng.uniform(1950, 2350), rng, amp=1.0)
    modal_hit(buf, zip_d, [rng.uniform(480, 560), rng.uniform(1180, 1360)], [0.055, 0.03], [0.55, 0.3], 4.0, 1600, rng, exc_amp=0.6, amp=0.8)
    return _normalize_buf(buf)


def _gen_rope_circle(dur: float, rng: random.Random, seed: int) -> list[float]:
    # Tight exact 1.5s seamless circular lasso spin (2 Doppler swings per loop)
    loop_d = 1.5
    buf = _new_buf(loop_d)
    n = len(buf)
    base = render_noise_bed(loop_d, f"anoisesrc=color=pink:seed={seed}:r={SR}:d={loop_d + 0.6:.3f},bandpass=f=680:w=520", seed, overlap_s=0.25)
    whis = render_noise_bed(loop_d, f"anoisesrc=color=white:seed={seed + 1}:r={SR}:d={loop_d + 0.6:.3f},bandpass=f=1900:w=1100", seed + 1, overlap_s=0.25)
    ph_off = rng.uniform(0.0, TWO_PI)
    bp = Biquad.bandpass(700.0, 2.0, SR)
    for i in range(n):
        u = i / n
        cyc = 0.5 + 0.5 * math.cos(TWO_PI * 2.0 * u + ph_off)
        env = 0.22 + 0.78 * (cyc ** 1.65)
        if (i & 63) == 0:
            bp.set_bandpass(420.0 + 780.0 * cyc, 2.1, SR)
        buf[i] = (bp.step(base[i]) * 1.1 + whis[i] * 0.28 * cyc) * env
    return _normalize_buf(_clamp_loop_edges(buf))


def _gen_rope_tightens(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = _new_buf(max(0.45, dur))
    stick_slip_creak(buf, 0.012, 0.24, 34.0, 82.0, rng.uniform(520, 680), 2.8, rng, amp=0.58)
    # Crisp leather/fiber snap
    t_snap = 0.22 + rng.uniform(-0.02, 0.02)
    noise_burst(buf, t_snap, 0.048, 2800.0, 950.0, 1.5, 0.001, 0.02, rng, amp=1.0)
    modal_hit(buf, t_snap, [rng.uniform(240, 300), rng.uniform(680, 840)], [0.055, 0.025], [0.7, 0.35], 5.0, 1450, rng, exc_amp=0.65, amp=0.8)
    return _normalize_buf(buf)


def _gen_rope_breaks(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = _new_buf(max(0.58, dur))
    # Fiber strain tear
    stick_slip_creak(buf, 0.012, 0.14, 48.0, 110.0, rng.uniform(860, 1080), 2.4, rng, amp=0.45)
    # Sharp whip crack
    t_crack = rng.uniform(0.11, 0.15)
    noise_burst(buf, t_crack, 0.06, 4200.0, 800.0, 1.0, 0.0005, 0.024, rng, amp=1.0)
    modal_hit(buf, t_crack, [rng.uniform(180, 230), rng.uniform(520, 640)], [0.06, 0.022], [0.65, 0.3], 4.5, 2200, rng, exc_amp=0.75, amp=0.72)
    # Recoiling rope slap
    t_recoil = t_crack + rng.uniform(0.09, 0.14)
    noise_burst(buf, t_recoil, 0.16, 1500.0, 420.0, 1.4, 0.01, 0.08, rng, amp=0.5)
    _wood_clack(buf, t_recoil + 0.06, rng.uniform(260, 340), rng, amp=0.36)
    return _normalize_buf(buf)


def _gen_line_draws(dur: float, rng: random.Random, seed: int) -> list[float]:
    # Tight exact 1.0s seamless chalk-on-slate granular friction loop
    loop_d = 1.0
    buf = _new_buf(loop_d)
    n = len(buf)
    grit = render_noise_bed(loop_d, f"anoisesrc=color=white:seed={seed}:r={SR}:d={loop_d + 0.6:.3f},bandpass=f=2800:w=2200,highpass=f=1200", seed, overlap_s=0.45)
    dust = render_noise_bed(loop_d, f"anoisesrc=color=pink:seed={seed + 1}:r={SR}:d={loop_d + 0.6:.3f},bandpass=f=1450:w=900", seed + 1, overlap_s=0.45)
    ph = rng.uniform(0.0, TWO_PI)
    for i in range(n):
        u = i / n
        stroke = 0.84 + 0.16 * math.sin(TWO_PI * u + ph)
        micro = 0.88 + 0.12 * math.sin(TWO_PI * 19.0 * u + ph * 0.5)
        buf[i] = (grit[i] * 0.72 + dust[i] * 0.45) * stroke * micro
    return _normalize_buf(_clamp_loop_edges(buf))


def _gen_catapult_loads(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = _new_buf(max(0.88, dur))
    # Wooden ratchet pawl clicks cranking back + strained rope/timber creak
    stick_slip_creak(buf, 0.02, 0.82, 16.0, 29.0, rng.uniform(210, 265), 3.1, rng, amp=0.56)
    t = 0.03
    for i in range(rng.randint(5, 7)):
        _wood_clack(buf, t, rng.uniform(310, 390) + i * 18.0, rng, amp=0.72 + 0.04 * i)
        t += rng.uniform(0.11, 0.145)
    return _normalize_buf(buf)


def _gen_catapult_fires(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = _new_buf(max(0.88, dur))
    # Heavy timber arm release slam + taut rope twang + heavy stone whoosh
    membrane_hit(buf, 0.012, rng.uniform(86, 102), 0.78, 0.035, 0.16, 0.5, rng, shell_amp=0.5, amp=0.95)
    _wood_clack(buf, 0.012, rng.uniform(240, 310), rng, amp=0.95)
    # Rope release twang (damped elastic snap)
    modal_hit(buf, 0.018, [rng.uniform(140, 168), rng.uniform(295, 345)], [0.22, 0.11], [0.55, 0.25], 6.0, 620, rng, exc_amp=0.35, amp=0.65)
    # Heavy stone projectile air whoosh receding away
    noise_burst(buf, 0.025, 0.74, rng.uniform(1350, 1650), rng.uniform(240, 320), 1.35, 0.04, 0.42, rng, amp=0.88, shape="arch")
    return _normalize_buf(buf)


def _gen_wall_hit(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = _new_buf(max(1.15, dur))
    # Boulder smashing masonry
    membrane_hit(buf, 0.012, rng.uniform(52, 62), 1.1, 0.048, 0.34, 0.65, rng, shell_amp=0.45, amp=1.0)
    noise_burst(buf, 0.012, 0.34, 1650.0, 320.0, 0.9, 0.004, 0.16, rng, amp=0.88)
    modal_hit(buf, 0.015, [rng.uniform(160, 210), rng.uniform(410, 520), rng.uniform(1020, 1280)], [0.12, 0.065, 0.032], [0.75, 0.5, 0.32], 12.0, 1300, rng, exc_amp=0.75, amp=0.9)
    pebble_scatter(buf, 0.05, 0.88, rng.randint(18, 26), 650.0, 3400.0, rng, amp=0.44, decay_range=(0.01, 0.045))
    return _normalize_buf(buf)


def _gen_wall_falls(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = _new_buf(max(2.85, dur))
    # Structural crack -> sustained stone avalanche rumble -> heavy falling boulders -> dust tail
    modal_hit(buf, 0.012, [rng.uniform(140, 180), rng.uniform(390, 480)], [0.18, 0.09], [0.85, 0.55], 16.0, 1250, rng, exc_amp=0.8, amp=0.9)
    rumble = render_noise_bed(2.6, f"anoisesrc=color=brown:seed={seed}:r={SR}:d=3.2,lowpass=f=210,highpass=f=28", seed, overlap_s=0.15)
    dust = render_noise_bed(2.6, f"anoisesrc=color=pink:seed={seed + 1}:r={SR}:d=3.2,bandpass=f=900:w=1200", seed + 1, overlap_s=0.15)
    for i in range(min(len(buf) - int(0.05 * SR), len(rumble))):
        u = i / max(1, len(rumble) - 1)
        env = min(1.0, u / 0.08) * ((1.0 - u) ** 1.15)
        _add(buf, int(0.05 * SR) + i, (rumble[i] * 1.4 + dust[i] * 0.48) * env, False)
    for k in range(rng.randint(8, 12)):
        t = 0.08 + (k / 11.0) ** 1.2 * 1.65 + rng.uniform(0.0, 0.14)
        membrane_hit(buf, t, rng.uniform(44, 68), 0.7, 0.04, 0.24, 0.42, rng, amp=rng.uniform(0.32, 0.78) * (1.0 - 0.05 * k))
    pebble_scatter(buf, 0.1, 2.35, rng.randint(42, 56), 520.0, 3200.0, rng, amp=0.42, decay_range=(0.012, 0.055))
    return _normalize_buf(buf)


def _gen_shield(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = _new_buf(max(0.55, dur))
    # Thick braced oak-plank thump + subtle iron boss ring
    membrane_hit(buf, 0.012, rng.uniform(106, 124), 0.62, 0.032, 0.16, 0.48, rng, shell_amp=0.45, amp=1.0)
    modal_hit(buf, 0.012, [rng.uniform(255, 305), rng.uniform(620, 740)], [0.11, 0.065], [0.75, 0.42], 8.0, 820, rng, exc_amp=0.55, amp=0.85)
    modal_hit(buf, 0.012, [rng.uniform(1180, 1420), rng.uniform(2420, 2780)], [0.095, 0.05], [0.24, 0.12], 3.5, 2100, rng, exc_amp=0.3, amp=0.45)
    return _normalize_buf(buf)


def _gen_hex_under_attack(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = _new_buf(max(1.38, dur))
    # Distant single-note low war horn (calm urgent warning, steady single pitch, no tune)
    f0 = rng.uniform(106.0, 114.0)  # ~A2
    n = int(1.28 * SR)
    start = int(0.02 * SR)
    ph = 0.0
    lp = Biquad.lowpass(560.0, 1.4, SR)
    hp = Biquad.highpass(80.0, 0.707, SR)
    for i in range(n):
        u = i / max(1, n - 1)
        # Slow organic breath swell + tiny pitch warmth
        f = f0 * (1.0 - 0.012 * math.exp(-i / (0.09 * SR)) + 0.004 * math.sin(TWO_PI * 3.8 * u))
        ph += TWO_PI * f / SR
        brass = (
            0.78 * math.sin(ph)
            + 0.46 * math.sin(2.0 * ph)
            + 0.28 * math.sin(3.0 * ph)
            + 0.16 * math.sin(4.0 * ph)
            + 0.09 * math.sin(5.0 * ph)
            + 0.05 * rng.uniform(-1.0, 1.0)
        )
        env = min(1.0, u / 0.16) * (1.0 if u < 0.62 else max(0.0, (1.0 - u) / 0.38) ** 1.35)
        if (i & 63) == 0:
            lp.set_lowpass(420.0 + 380.0 * env, 1.25, SR)
        _add(buf, start + i, hp.step(lp.step(math.tanh(brass * 1.1))) * env, False)
    return _normalize_buf(buf)


def _gen_level_up(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = _new_buf(max(1.42, dur))
    # Soft warm foundation drum + three rising warm wooden bell bars (percussive strikes, not a tune)
    membrane_hit(buf, 0.012, rng.uniform(78, 88), 0.55, 0.04, 0.34, 0.25, rng, amp=0.65)
    bases = [rng.uniform(388, 398), rng.uniform(488, 498), rng.uniform(582, 594)]
    times = [0.025, 0.24, 0.46]
    for idx, (t, f) in enumerate(zip(times, bases)):
        modal_hit(
            buf, t,
            freqs=[f, f * 2.756, f * 4.02, f * 6.8],
            decays=[0.52 + 0.18 * idx, 0.22, 0.11, 0.05],
            amps=[0.85, 0.28, 0.14, 0.06],
            exc_noise_ms=5.0,
            exc_bp_hz=f * 2.4,
            rng=rng,
            exc_amp=0.35,
            attack_ms=1.8,
            amp=0.72 + 0.12 * idx,
        )
    return _normalize_buf(buf)


def _gen_siege_drums(dur: float, rng: random.Random, seed: int) -> list[float]:
    """Strictly nonmelodic 8.0s 4-bar 120 BPM tribal war-drum loop with circular wrap.

    Downbeat starts 35 ms past sample 0 (imperceptible on play start) so the loop
    boundary crosses the continuous drum-decay / shaker bed rather than slicing
    the initial skin transient (prevents MP3 pre-echo clicks across the wrap).
    """
    loop_d = dur if dur <= 12.0 else 8.0
    # Keep exact 120 BPM grid (0.5s beat = 2.0s bar)
    bars = max(2, int(round(loop_d / 2.0)))
    loop_d = bars * 2.0
    buf = _new_buf(loop_d)
    step_s = 0.25  # 8th note at 120 BPM
    steps = int(round(loop_d / step_s))
    phase_offset_s = 0.035

    f_deep = rng.uniform(62.0, 68.0)
    f_mid = rng.uniform(122.0, 134.0)
    f_rim = rng.uniform(420.0, 480.0)

    # Subtle continuous low war-room air/drumhead bed keeps boundary RMS continuous.
    bed = render_noise_bed(loop_d, f"anoisesrc=color=brown:seed={seed}:r={SR}:d={loop_d + 0.6:.3f},lowpass=f=220,highpass=f=45", seed, overlap_s=0.4)
    _mix_in(buf, bed, gain=0.14)

    for s in range(steps):
        bar = s // 8
        pos = s % 8
        t = phase_offset_s + s * step_s + (0.0 if pos == 0 else rng.uniform(-0.004, 0.004))
        # Smooth cyclic arc instead of a hard reset at the loop seam.
        tension = 0.88 + 0.12 * (0.5 - 0.5 * math.cos(TWO_PI * (s / steps)))

        # Deep war drum pattern (driving pulse, subtle tension swell mid-cycle)
        if pos in (0, 3, 6):
            a = (0.98 if pos == 0 else 0.74 if pos == 3 else 0.62) * tension
            membrane_hit(buf, t, f_deep, 0.68, 0.036, 0.24, 0.34, rng, amp=a, wrap=True)
        if bar == bars - 1 and pos == 7:
            membrane_hit(buf, t, f_deep * 1.06, 0.6, 0.03, 0.19, 0.38, rng, amp=0.68 * tension, wrap=True)

        # Mid skin tom counter-rhythm (nonmelodic rhythmic drive)
        if pos in (2, 5) or (bar >= 1 and pos == 7):
            membrane_hit(buf, t, f_mid, 0.48, 0.025, 0.13, 0.42, rng, amp=0.52 * tension, wrap=True)

        # Dry wood rim click
        if pos in (4,) or (bar % 2 == 1 and pos == 1):
            _wood_clack(buf, t, f_rim + rng.uniform(-18, 18), rng, amp=0.36 * tension, wrap=True)

        # Dry seed-shaker 8th-note pulse
        sh_amp = (0.16 if pos % 2 == 0 else 0.09) * tension
        noise_burst(buf, t, 0.055, rng.uniform(4400, 5600), rng.uniform(3400, 4400), 1.8, 0.004, 0.025, rng, amp=sh_amp, wrap=True)

    return _normalize_buf(_clamp_loop_edges(buf))


def _gen_sky(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = render_noise_bed(dur, f"anoisesrc=color=pink:seed={seed}:r={SR}:d={dur + 0.6:.3f},bandpass=f=480:w=520,lowpass=f=1800", seed, overlap_s=0.6)
    gust = render_noise_bed(dur, f"anoisesrc=color=brown:seed={seed + 1}:r={SR}:d={dur + 0.6:.3f},lowpass=f=320,highpass=f=60", seed + 1, overlap_s=0.6)
    n = len(buf)
    ph = rng.uniform(0.0, TWO_PI)
    for i in range(n):
        u = i / n
        swell = 0.72 + 0.28 * math.sin(TWO_PI * u + ph)
        buf[i] = buf[i] * 0.62 * swell + gust[i] * 0.55 * (1.0 - 0.18 * swell)
    # Soft distant bird puffs
    for _ in range(rng.randint(3, 5)):
        t = rng.uniform(0.6, dur - 0.8)
        f0 = rng.uniform(2200.0, 3100.0)
        _swept_bell_chirp(buf, t, rng.uniform(0.09, 0.16), f0, f0 * rng.uniform(1.12, 1.32), rng, amp=0.055, wrap=True)
    # Faint wooden windmill creak
    stick_slip_creak(buf, rng.uniform(1.4, 3.0), 0.48, 12.0, 18.0, rng.uniform(210, 260), 3.6, rng, amp=0.14, wrap=True)
    stick_slip_creak(buf, rng.uniform(6.0, 7.8), 0.42, 16.0, 10.0, rng.uniform(195, 240), 3.6, rng, amp=0.12, wrap=True)
    return _normalize_buf(_clamp_loop_edges(buf))


def _gen_night(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = render_noise_bed(dur, f"anoisesrc=color=brown:seed={seed}:r={SR}:d={dur + 0.6:.3f},bandpass=f=260:w=240,lowpass=f=680", seed, overlap_s=0.6)
    air = render_noise_bed(dur, f"anoisesrc=color=pink:seed={seed + 1}:r={SR}:d={dur + 0.6:.3f},bandpass=f=680:w=600", seed + 1, overlap_s=0.6)
    _mix_in(buf, air, gain=0.22)
    _cricket_chirps(buf, dur, rng, voices=3, amp=0.085)
    _campfire_crackle(buf, dur, rng, count=rng.randint(14, 20), amp=0.16)
    return _normalize_buf(_clamp_loop_edges(buf))


def _gen_land_nobody(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = render_noise_bed(dur, f"anoisesrc=color=pink:seed={seed}:r={SR}:d={dur + 0.6:.3f},bandpass=f=360:w=380,lowpass=f=1100", seed, overlap_s=0.6)
    # Soft restless cloth shifts & wooden bleacher footsteps (NO speech)
    for _ in range(rng.randint(8, 12)):
        t = rng.uniform(0.0, dur)
        noise_burst(buf, t, rng.uniform(0.14, 0.28), rng.uniform(950, 1650), rng.uniform(1800, 2900), 1.6, 0.04, 0.14, rng, amp=rng.uniform(0.08, 0.15), shape="hann", wrap=True)
    for _ in range(rng.randint(6, 9)):
        _footstep_wood(buf, rng.uniform(0.0, dur), rng, amp=rng.uniform(0.1, 0.18), wrap=True)
    return _normalize_buf(_clamp_loop_edges(buf))


def _gen_land_lockpick(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = render_noise_bed(dur, f"anoisesrc=color=brown:seed={seed}:r={SR}:d={dur + 0.6:.3f},lowpass=f=220,highpass=f=40", seed, overlap_s=0.6)
    # Steady heavy 1.0s pendulum tick-tock inside quiet vault
    beats = int(round(dur))
    for b in range(beats):
        t = b * 1.0 + 0.08
        hi = (b % 2 == 0)
        _wood_clack(buf, t, rng.uniform(340, 385) if hi else rng.uniform(270, 310), rng, amp=0.22, wrap=True)
        _brass_click(buf, t + 0.004, rng.uniform(1800, 2100) if hi else rng.uniform(1450, 1680), rng, amp=0.14, wrap=True)
    # Distant velvet-damped brass cog ratchet clicks
    for _ in range(rng.randint(5, 8)):
        _brass_click(buf, rng.uniform(0.2, dur - 0.2), rng.uniform(950, 1650), rng, amp=0.1, wrap=True)
    return _normalize_buf(_clamp_loop_edges(buf))


def _gen_land_scale(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = render_noise_bed(dur, f"anoisesrc=color=pink:seed={seed}:r={SR}:d={dur + 0.6:.3f},bandpass=f=1200:w=1400,lowpass=f=3600", seed, overlap_s=0.6)
    low = render_noise_bed(dur, f"anoisesrc=color=brown:seed={seed + 1}:r={SR}:d={dur + 0.6:.3f},lowpass=f=380", seed + 1, overlap_s=0.6)
    n = len(buf)
    ph = rng.uniform(0.0, TWO_PI)
    for i in range(n):
        u = i / n
        rustle = 0.65 + 0.35 * math.sin(TWO_PI * 2.0 * u + ph)
        buf[i] = buf[i] * 0.48 * rustle + low[i] * 0.32
    for _ in range(rng.randint(4, 7)):
        t = rng.uniform(0.2, dur - 0.4)
        f0 = rng.uniform(2400, 3600)
        _swept_bell_chirp(buf, t, rng.uniform(0.07, 0.13), f0, f0 * rng.uniform(0.84, 1.24), rng, amp=0.06, wrap=True)
    return _normalize_buf(_clamp_loop_edges(buf))


def _gen_land_touchdown(dur: float, rng: random.Random, seed: int) -> list[float]:
    surf = render_noise_bed(dur, f"anoisesrc=color=pink:seed={seed}:r={SR}:d={dur + 0.6:.3f},bandpass=f=420:w=560,lowpass=f=1450", seed, overlap_s=0.6)
    foam = render_noise_bed(dur, f"anoisesrc=color=white:seed={seed + 1}:r={SR}:d={dur + 0.6:.3f},bandpass=f=1600:w=1800,lowpass=f=3800", seed + 1, overlap_s=0.6)
    buf = _new_buf(dur)
    n = len(buf)
    ph = rng.uniform(0.0, TWO_PI)
    for i in range(n):
        u = i / n
        wave_env = 0.42 + 0.58 * (0.5 + 0.5 * math.sin(TWO_PI * 2.0 * u + ph)) ** 1.5
        buf[i] = surf[i] * wave_env + foam[i] * 0.22 * (wave_env ** 1.8)
    # Overhead canvas breeze snaps
    for _ in range(rng.randint(3, 5)):
        noise_burst(buf, rng.uniform(0.3, dur - 0.6), rng.uniform(0.18, 0.34), rng.uniform(520, 760), rng.uniform(340, 480), 1.6, 0.04, 0.16, rng, amp=0.2, shape="hann", wrap=True)
    return _normalize_buf(_clamp_loop_edges(buf))


def _gen_land_lasso(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = render_noise_bed(dur, f"anoisesrc=color=pink:seed={seed}:r={SR}:d={dur + 0.6:.3f},bandpass=f=880:w=900,lowpass=f=2400", seed, overlap_s=0.6)
    sand = render_noise_bed(dur, f"anoisesrc=color=white:seed={seed + 1}:r={SR}:d={dur + 0.6:.3f},bandpass=f=3200:w=2200", seed + 1, overlap_s=0.6)
    n = len(buf)
    ph = rng.uniform(0.0, TWO_PI)
    for i in range(n):
        u = i / n
        gust = 0.6 + 0.4 * math.sin(TWO_PI * u + ph)
        buf[i] = buf[i] * 0.72 * gust + sand[i] * 0.18 * (gust ** 1.4)
    # Quiet dry rope creak + brushy tumbleweed rustle
    stick_slip_creak(buf, rng.uniform(1.0, 2.5), 0.46, 16.0, 24.0, rng.uniform(340, 420), 3.0, rng, amp=0.18, wrap=True)
    noise_burst(buf, rng.uniform(5.2, 7.6), 0.7, 1400.0, 2600.0, 1.5, 0.18, 0.35, rng, amp=0.2, shape="hann", wrap=True)
    return _normalize_buf(_clamp_loop_edges(buf))


def _gen_land_line(dur: float, rng: random.Random, seed: int) -> list[float]:
    buf = render_noise_bed(dur, f"anoisesrc=color=brown:seed={seed}:r={SR}:d={dur + 0.6:.3f},lowpass=f=320,highpass=f=50", seed, overlap_s=0.6)
    # Workshop paper rustles, light chalk strokes, slow wooden gears
    for _ in range(rng.randint(5, 8)):
        noise_burst(buf, rng.uniform(0.0, dur), rng.uniform(0.16, 0.34), rng.uniform(1400, 2200), rng.uniform(2600, 3800), 1.5, 0.04, 0.14, rng, amp=0.18, shape="hann", wrap=True)
    for _ in range(rng.randint(3, 5)):
        noise_burst(buf, rng.uniform(0.0, dur), rng.uniform(0.28, 0.55), rng.uniform(2100, 2900), rng.uniform(2400, 3400), 2.0, 0.06, 0.2, rng, amp=0.14, shape="hann", wrap=True)
    beats = int(round(dur / 0.8))
    for b in range(beats):
        _wood_clack(buf, b * 0.8 + rng.uniform(-0.02, 0.02), rng.uniform(280, 360), rng, amp=0.12, wrap=True)
    return _normalize_buf(_clamp_loop_edges(buf))


def _gen_land_perfect(dur: float, rng: random.Random, seed: int) -> list[float]:
    stream = render_noise_bed(dur, f"anoisesrc=color=pink:seed={seed}:r={SR}:d={dur + 0.6:.3f},bandpass=f=1150:w=1350,lowpass=f=3200", seed, overlap_s=0.6)
    buf = render_noise_bed(dur, f"anoisesrc=color=brown:seed={seed + 1}:r={SR}:d={dur + 0.6:.3f},lowpass=f=420", seed + 1, overlap_s=0.6)
    n = len(buf)
    ph = rng.uniform(0.0, TWO_PI)
    for i in range(n):
        u = i / n
        babble = 0.78 + 0.22 * math.sin(TWO_PI * 7.0 * u + ph)
        buf[i] = buf[i] * 0.4 + stream[i] * 0.55 * babble
    # Delicate sparse glass stems touching gently
    for _ in range(rng.randint(4, 6)):
        t = rng.uniform(0.5, dur - 0.5)
        f = rng.uniform(2900.0, 4600.0)
        modal_hit(buf, t, [f, f * 2.38], [0.28, 0.11], [0.3, 0.1], 1.5, f, rng, exc_amp=0.12, attack_ms=1.5, amp=0.35, wrap=True)
    return _normalize_buf(_clamp_loop_edges(buf))


def _gen_land_top(dur: float, rng: random.Random, seed: int) -> list[float]:
    wind = render_noise_bed(dur, f"anoisesrc=color=pink:seed={seed}:r={SR}:d={dur + 0.6:.3f},bandpass=f=640:w=700,lowpass=f=2200", seed, overlap_s=0.6)
    fall = render_noise_bed(dur, f"anoisesrc=color=brown:seed={seed + 1}:r={SR}:d={dur + 0.6:.3f},bandpass=f=280:w=360,lowpass=f=1050", seed + 1, overlap_s=0.6)
    pine = render_noise_bed(dur, f"anoisesrc=color=white:seed={seed + 2}:r={SR}:d={dur + 0.6:.3f},bandpass=f=2400:w=1800", seed + 2, overlap_s=0.6)
    buf = _new_buf(dur)
    n = len(buf)
    ph = rng.uniform(0.0, TWO_PI)
    for i in range(n):
        u = i / n
        gust = 0.68 + 0.32 * math.sin(TWO_PI * u + ph)
        buf[i] = fall[i] * 0.72 + wind[i] * 0.58 * gust + pine[i] * 0.15 * gust
    return _normalize_buf(_clamp_loop_edges(buf))


SynthFn = Callable[[float, random.Random, int], list[float]]

SYNTH_REGISTRY: dict[str, SynthFn] = {
    "button": _gen_button,
    "back": _gen_back,
    "score-tick": _gen_score_tick,
    "score-lands": _gen_score_lands,
    "good-hit": _gen_good_hit,
    "great-hit": _gen_great_hit,
    "miss": _gen_miss,
    "hex-flips": _gen_hex_flips,
    "territory-ripple": _gen_territory_ripple,
    "camera-dive": _gen_camera_dive,
    "camera-out": _gen_camera_out,
    "cloud-clears": _gen_cloud_clears,
    "dial-turn": _gen_dial_turn,
    "dial-locks": _gen_dial_locks,
    "dial-rattles": _gen_dial_rattles,
    "vault-opens": _gen_vault_opens,
    "hand-raised": _gen_hand_raised,
    "many-hands": _gen_many_hands,
    "nobody": _gen_nobody,
    "stretching": _gen_stretching,
    "object-lands": _gen_object_lands,
    "parachute": _gen_parachute,
    "pin-lands": _gen_pin_lands,
    "distance-line": _gen_distance_line,
    "rope-circle": _gen_rope_circle,
    "rope-tightens": _gen_rope_tightens,
    "rope-breaks": _gen_rope_breaks,
    "line-draws": _gen_line_draws,
    "catapult-loads": _gen_catapult_loads,
    "catapult-fires": _gen_catapult_fires,
    "wall-hit": _gen_wall_hit,
    "wall-falls": _gen_wall_falls,
    "shield": _gen_shield,
    "hex-under-attack": _gen_hex_under_attack,
    "level-up": _gen_level_up,
    "siege-drums": _gen_siege_drums,
    "sky": _gen_sky,
    "night": _gen_night,
    "land-nobody": _gen_land_nobody,
    "land-lockpick": _gen_land_lockpick,
    "land-scale": _gen_land_scale,
    "land-touchdown": _gen_land_touchdown,
    "land-lasso": _gen_land_lasso,
    "land-line": _gen_land_line,
    "land-perfect": _gen_land_perfect,
    "land-top": _gen_land_top,
}


def synthesize_take(sound_id: str, spec: dict[str, Any], take_idx: int, *, offline_loop_seconds: float = 10.0, full_loop_duration: bool = False) -> list[float]:
    if sound_id not in SYNTH_REGISTRY:
        raise KeyError(f"No physical synthesis generator registered for sound ID '{sound_id}'")
    rng, seed = _rng_for(sound_id, take_idx)
    raw_sec = max(0.5, float(spec["seconds"]))
    if spec.get("loop", False):
        if sound_id == "siege-drums":
            dur = raw_sec if full_loop_duration else min(raw_sec, 8.0)
        elif raw_sec <= 2.0:
            dur = raw_sec
        else:
            dur = raw_sec if full_loop_duration else min(raw_sec, offline_loop_seconds)
    else:
        dur = raw_sec
    return SYNTH_REGISTRY[sound_id](dur, rng, seed)
