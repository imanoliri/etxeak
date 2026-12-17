"""
Generate two restrained, studio-clean Basque-inspired acoustic music samples
for Etxeak (#113) using pure Python stdlib synthesis at 44,100 Hz.
Provenance: 100% original procedural acoustic synthesis authored in-repo (CC0 / project-owned).
"""

import math
import struct
import wave
from pathlib import Path

SR = 44100
TWO_PI = 2.0 * math.pi
DURATION_S = 28.0
OUT_DIR = Path(__file__).resolve().parent


def write_wav(path: Path, samples: list[float]) -> tuple[float, float, float]:
    peak = max((abs(x) for x in samples), default=1.0)
    scale = 0.82 / max(peak, 1e-9)
    n = len(samples)
    scaled = [max(-1.0, min(1.0, x * scale)) for x in samples]

    out_peak = max((abs(x) for x in scaled), default=0.0)
    rms = math.sqrt(sum(x * x for x in scaled) / max(1, n))
    boundary_max = max(
        max((abs(x) for x in scaled[:200]), default=0.0),
        max((abs(x) for x in scaled[-200:]), default=0.0),
    )

    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        pcm = struct.pack(f"<{n}h", *(int(round(x * 32767.0)) for x in scaled))
        wf.writeframes(pcm)

    return out_peak, rms, boundary_max


def _note_envelope(i: int, n: int, att_samples: int, rel_samples: int, decay_tau_s: float) -> float:
    t = i / SR
    if i < att_samples:
        att = 0.5 * (1.0 - math.cos(math.pi * i / att_samples))
    else:
        att = 1.0
    if i >= n - rel_samples:
        rem = max(0, n - i)
        rel = 0.5 * (1.0 - math.cos(math.pi * rem / rel_samples))
    else:
        rel = 1.0
    return att * rel * math.exp(-t / decay_tau_s)


def add_celeste_flute_note(
    buf: list[float], start_s: float, dur_s: float, freq: float, amp: float
) -> None:
    """Clean, luminous wooden-flute/sine lead with strict phase integration."""
    start_i = max(0, int(round(start_s * SR)))
    n = max(1, int(round(dur_s * SR)))
    end_i = min(len(buf), start_i + n)
    att_samples = max(1, int(round(0.018 * SR)))
    rel_samples = max(1, int(round(0.045 * SR)))
    decay_tau = max(0.08, dur_s * 0.42)

    phase = 0.0
    vib_inc = TWO_PI * 4.2 / SR
    vib_phase = 0.0
    base_inc = TWO_PI * freq / SR

    for idx in range(start_i, end_i):
        i = idx - start_i
        t = i / SR
        env = _note_envelope(i, n, att_samples, rel_samples, decay_tau)

        # Ultra-gentle vibrato that blooms smoothly after 0.35s
        if t > 0.35:
            vib_ramp = min(1.0, (t - 0.35) / 0.30)
            vib_mod = 1.0 + 0.0014 * vib_ramp * math.sin(vib_phase)
        else:
            vib_mod = 1.0
        vib_phase += vib_inc
        phase += base_inc * vib_mod

        h2_weight = 0.12 * math.exp(-t * 3.2)
        h3_weight = 0.025 * math.exp(-t * 5.8)
        tone = (
            0.84 * math.sin(phase)
            + h2_weight * math.sin(2.0 * phase)
            + h3_weight * math.sin(3.0 * phase)
        )
        buf[idx] += amp * env * tone


def add_warm_pluck_note(
    buf: list[float], start_s: float, dur_s: float, freq: float, amp: float
) -> None:
    """Warm plucked triangle/harp bass fifth with odd triangle series + wooden 2nd harmonic."""
    start_i = max(0, int(round(start_s * SR)))
    n = max(1, int(round(dur_s * SR)))
    end_i = min(len(buf), start_i + n)
    att_samples = max(1, int(round(0.014 * SR)))
    rel_samples = max(1, int(round(0.050 * SR)))
    decay_tau = max(0.10, dur_s * 0.44)

    phase = 0.0
    inc = TWO_PI * freq / SR
    # True triangle harmonic coefficients: (-1)^m / k^2 for k = 1, 3, 5, 7
    tri_norm = 8.0 / (math.pi * math.pi)

    for idx in range(start_i, end_i):
        i = idx - start_i
        t = i / SR
        env = _note_envelope(i, n, att_samples, rel_samples, decay_tau)
        phase += inc

        d3 = math.exp(-t * 2.4)
        d5 = math.exp(-t * 4.5)
        d7 = math.exp(-t * 7.2)
        tri = tri_norm * (
            math.sin(phase)
            - (1.0 / 9.0) * d3 * math.sin(3.0 * phase)
            + (1.0 / 25.0) * d5 * math.sin(5.0 * phase)
            - (1.0 / 49.0) * d7 * math.sin(7.0 * phase)
        )
        wood_h2 = 0.16 * math.exp(-t * 3.0) * math.sin(2.0 * phase)
        buf[idx] += amp * env * (0.88 * tri + wood_h2)


def add_warm_swell_note(
    buf: list[float], start_s: float, dur_s: float, freq: float, amp: float
) -> None:
    """Soft low fifth drone swell with cosine fade-in/out."""
    start_i = max(0, int(round(start_s * SR)))
    n = max(1, int(round(dur_s * SR)))
    end_i = min(len(buf), start_i + n)
    fade_in = max(1, min(n // 2, int(round(0.70 * SR))))
    fade_out = max(1, min(n // 2, int(round(1.20 * SR))))

    phase = 0.0
    inc = TWO_PI * freq / SR

    for idx in range(start_i, end_i):
        i = idx - start_i
        if i < fade_in:
            env = 0.5 * (1.0 - math.cos(math.pi * i / fade_in))
        elif i >= n - fade_out:
            rem = max(0, n - i)
            env = 0.5 * (1.0 - math.cos(math.pi * rem / fade_out))
        else:
            env = 1.0
        phase += inc
        tone = 0.80 * math.sin(phase) + 0.14 * math.sin(2.0 * phase) + 0.06 * math.sin(3.0 * phase)
        buf[idx] += amp * env * tone


def apply_warm_reverb(buf: list[float], wet: float = 0.22) -> list[float]:
    """Pure-Python early reflections + 4 damped feedback comb filters for natural valley bloom."""
    n = len(buf)
    er_taps = [
        (int(0.011 * SR), 0.34),
        (int(0.017 * SR), 0.26),
        (int(0.023 * SR), 0.20),
        (int(0.031 * SR), 0.14),
    ]
    comb_specs = [
        (int(0.029 * SR), 0.43),
        (int(0.037 * SR), 0.45),
        (int(0.043 * SR), 0.46),
        (int(0.053 * SR), 0.48),
    ]
    damp = 0.35
    one_minus_damp = 1.0 - damp

    wet_buf = [0.0] * n
    # Early reflections
    for tap_d, tap_g in er_taps:
        for i in range(tap_d, n):
            wet_buf[i] += tap_g * buf[i - tap_d]

    # Damped feedback combs
    for delay_len, fb in comb_specs:
        ring = [0.0] * delay_len
        lp = 0.0
        pos = 0
        for i in range(n):
            y = ring[pos]
            lp = y * one_minus_damp + lp * damp
            ring[pos] = buf[i] + lp * fb
            wet_buf[i] += 0.25 * y
            pos += 1
            if pos == delay_len:
                pos = 0

    dry = 1.0 - 0.12 * wet
    return [dry * buf[i] + wet * wet_buf[i] for i in range(n)]


def apply_loop_boundary_fades(buf: list[float], fade_in_s: float = 0.15, fade_out_s: float = 0.80) -> None:
    n = len(buf)
    fi = min(n, int(round(fade_in_s * SR)))
    fo = min(n, int(round(fade_out_s * SR)))
    for i in range(fi):
        buf[i] *= 0.5 * (1.0 - math.cos(math.pi * i / max(1, fi)))
    for i in range(fo):
        idx = n - 1 - i
        buf[idx] *= 0.5 * (1.0 - math.cos(math.pi * i / max(1, fo)))


def build_urumea_dawn() -> list[float]:
    buf = [0.0] * int(round(DURATION_S * SR))

    # Phrase 1 (0.4s - 6.2s): Exact approved Urumea Dawn motif from mockup (D5->C5->A4->B4->A4->G4->F4)
    lead_1 = [
        (0.40, 0.72, 587.33, 0.26),  # D5
        (1.10, 0.50, 523.25, 0.23),  # C5
        (1.60, 0.85, 440.00, 0.27),  # A4
        (2.50, 0.55, 493.88, 0.24),  # B4 (Dorian 6th)
        (3.10, 0.50, 440.00, 0.22),  # A4
        (3.60, 0.55, 392.00, 0.23),  # G4
        (4.20, 1.50, 349.23, 0.25),  # F4
    ]
    for st, dur, freq, amp in lead_1:
        add_celeste_flute_note(buf, st, dur, freq, amp)

    plucks_1 = [
        (0.40, 2.00, 146.83, 0.24),  # D3
        (1.20, 1.70, 220.00, 0.19),  # A3
        (2.50, 1.90, 130.81, 0.22),  # C3
        (4.20, 2.40, 146.83, 0.24),  # D3
        (4.25, 2.00, 220.00, 0.14),  # A3
    ]
    for st, dur, freq, amp in plucks_1:
        add_warm_pluck_note(buf, st, dur, freq, amp)

    # Breathing silence: 6.6s - 9.2s

    # Phrase 2 (9.2s - 15.8s): Tender rising valley answer in D Dorian
    lead_2 = [
        (9.20, 0.65, 440.00, 0.24),   # A4
        (9.85, 0.55, 493.88, 0.23),   # B4
        (10.45, 0.90, 587.33, 0.27),  # D5
        (11.40, 0.65, 659.25, 0.24),  # E5
        (12.10, 0.75, 587.33, 0.25),  # D5
        (12.90, 0.60, 523.25, 0.22),  # C5
        (13.55, 1.80, 440.00, 0.25),  # A4
    ]
    for st, dur, freq, amp in lead_2:
        add_celeste_flute_note(buf, st, dur, freq, amp)

    plucks_2 = [
        (9.20, 2.20, 146.83, 0.23),   # D3
        (10.45, 1.80, 220.00, 0.18),  # A3
        (12.10, 1.90, 196.00, 0.20),  # G3
        (13.55, 2.50, 146.83, 0.24),  # D3
        (13.60, 2.20, 220.00, 0.14),  # A3
    ]
    for st, dur, freq, amp in plucks_2:
        add_warm_pluck_note(buf, st, dur, freq, amp)

    # Breathing silence: 16.2s - 18.6s

    # Phrase 3 (18.6s - 24.8s): Intimate return resolving home to D4 / D3+A3
    lead_3 = [
        (18.60, 0.68, 587.33, 0.25),  # D5
        (19.30, 0.50, 523.25, 0.22),  # C5
        (19.80, 0.80, 440.00, 0.25),  # A4
        (20.65, 0.60, 392.00, 0.23),  # G4
        (21.30, 0.65, 349.23, 0.22),  # F4
        (22.00, 0.70, 329.63, 0.21),  # E4
        (22.75, 2.10, 293.66, 0.26),  # D4
    ]
    for st, dur, freq, amp in lead_3:
        add_celeste_flute_note(buf, st, dur, freq, amp)

    plucks_3 = [
        (18.60, 2.00, 146.83, 0.23),  # D3
        (19.40, 1.65, 220.00, 0.18),  # A3
        (20.65, 1.90, 130.81, 0.21),  # C3
        (22.75, 2.60, 146.83, 0.25),  # D3
        (22.80, 2.40, 220.00, 0.15),  # A3
    ]
    for st, dur, freq, amp in plucks_3:
        add_warm_pluck_note(buf, st, dur, freq, amp)

    out = apply_warm_reverb(buf, wet=0.22)
    apply_loop_boundary_fades(out)
    return out


def build_kosta_sua() -> list[float]:
    buf = [0.0] * int(round(DURATION_S * SR))

    # Phrase 1 (0.4s - 7.4s): Approved Kosta eta Sua A Aeolian harp arpeggio + low A2/E3 fifth swell
    arp_1 = [
        (0.40, 2.90, 220.00, 0.24),  # A3
        (1.10, 2.50, 329.63, 0.21),  # E4
        (1.80, 2.50, 261.63, 0.21),  # C4
        (2.60, 2.50, 293.66, 0.20),  # D4
        (3.40, 2.90, 329.63, 0.22),  # E4
        (4.40, 2.90, 196.00, 0.21),  # G3
    ]
    for st, dur, freq, amp in arp_1:
        add_warm_pluck_note(buf, st, dur, freq, amp)
    add_warm_swell_note(buf, 0.50, 5.40, 110.00, 0.16)  # A2
    add_warm_swell_note(buf, 1.20, 4.60, 164.81, 0.06)  # E3

    # Coastal stillness: 7.4s - 9.8s

    # Phrase 2 (9.8s - 17.2s): Warm rising hearth figure + delicate flute echo
    arp_2 = [
        (9.80, 2.80, 174.61, 0.23),   # F3
        (10.50, 2.50, 261.63, 0.21),  # C4
        (11.20, 2.60, 329.63, 0.22),  # E4
        (12.00, 2.50, 392.00, 0.21),  # G4
        (12.80, 2.70, 329.63, 0.22),  # E4
        (13.70, 2.90, 293.66, 0.23),  # D4
    ]
    for st, dur, freq, amp in arp_2:
        add_warm_pluck_note(buf, st, dur, freq, amp)
    add_celeste_flute_note(buf, 12.05, 1.10, 523.25, 0.12)  # C5 echo
    add_celeste_flute_note(buf, 13.75, 1.80, 440.00, 0.12)  # A4 echo
    add_warm_swell_note(buf, 10.00, 5.50, 110.00, 0.14)     # A2

    # Coastal stillness: 17.2s - 19.4s

    # Phrase 3 (19.4s - 25.6s): Signature return settling warmly on A3/A2
    arp_3 = [
        (19.40, 2.80, 220.00, 0.24),  # A3
        (20.10, 2.40, 329.63, 0.21),  # E4
        (20.80, 2.40, 261.63, 0.21),  # C4
        (21.55, 2.30, 246.94, 0.20),  # B3
        (22.35, 3.00, 220.00, 0.25),  # A3
    ]
    for st, dur, freq, amp in arp_3:
        add_warm_pluck_note(buf, st, dur, freq, amp)
    add_warm_swell_note(buf, 19.50, 5.50, 110.00, 0.15)  # A2

    out = apply_warm_reverb(buf, wet=0.24)
    apply_loop_boundary_fades(out)
    return out


def goertzel_power(samples: list[float], start_s: float, end_s: float, target_hz: float) -> float:
    i0 = max(0, int(round(start_s * SR)))
    i1 = min(len(samples), int(round(end_s * SR)))
    w = TWO_PI * target_hz / SR
    coeff = 2.0 * math.cos(w)
    s_prev = 0.0
    s_prev2 = 0.0
    for idx in range(i0, i1):
        s = samples[idx] + coeff * s_prev - s_prev2
        s_prev2 = s_prev
        s_prev = s
    power = s_prev2 * s_prev2 + s_prev * s_prev - coeff * s_prev * s_prev2
    return power / max(1, (i1 - i0) ** 2)


def main() -> None:
    a = build_urumea_dawn()
    b = build_kosta_sua()
    p_a = OUT_DIR / "sample-a-urumea-dawn.wav"
    p_b = OUT_DIR / "sample-b-kosta-sua.wav"
    peak_a, rms_a, bnd_a = write_wav(p_a, a)
    peak_b, rms_b, bnd_b = write_wav(p_b, b)

    d5_pwr = goertzel_power(a, 0.45, 0.95, 587.33)
    off_lo = goertzel_power(a, 0.45, 0.95, 540.00)
    off_hi = goertzel_power(a, 0.45, 0.95, 635.00)
    ratio = d5_pwr / max(1e-12, max(off_lo, off_hi))

    print(
        f"Generated {p_a.name} ({p_a.stat().st_size} bytes) | sr={SR} dur={len(a)/SR:.1f}s "
        f"peak={peak_a:.3f} rms={rms_a:.3f} boundary={bnd_a:.5f} D5_pitch_ratio={ratio:.1f}x"
    )
    print(
        f"Generated {p_b.name} ({p_b.stat().st_size} bytes) | sr={SR} dur={len(b)/SR:.1f}s "
        f"peak={peak_b:.3f} rms={rms_b:.3f} boundary={bnd_b:.5f}"
    )


if __name__ == "__main__":
    main()
