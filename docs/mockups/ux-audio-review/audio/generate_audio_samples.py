"""
Generate two restrained, original Basque-inspired acoustic music samples
for Etxeak (#113) using pure Python stdlib synthesis.
Provenance: 100% original procedural acoustic synthesis authored in-repo (CC0 / project-owned).
"""

import math
import random
import struct
import wave
from pathlib import Path

SR = 22050
OUT_DIR = Path(__file__).resolve().parent


def note_freq(midi: int) -> float:
    return 440.0 * (2.0 ** ((midi - 69) / 12.0))


def write_wav(path: Path, samples: list[float]) -> None:
    peak = max((abs(x) for x in samples), default=1.0)
    scale = min(1.0, 0.85 / max(peak, 1e-6))
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        frames = bytearray()
        for x in samples:
            v = max(-1.0, min(1.0, x * scale))
            frames.extend(struct.pack("<h", int(v * 32767)))
        wf.writeframes(bytes(frames))


def add_txistu_note(buf: list[float], start_s: float, dur_s: float, midi: int, amp: float, rng: random.Random) -> None:
    freq = note_freq(midi)
    start_i = max(0, int(start_s * SR))
    n = int(dur_s * SR)
    end_i = min(len(buf), start_i + n)
    att = max(1, int(0.08 * SR))
    rel = max(1, int(0.24 * SR))
    prev_noise = 0.0
    for idx in range(start_i, end_i):
        i = idx - start_i
        t = i / SR
        if i < att:
            env = (i / att) ** 1.4
        elif i > n - rel:
            env = max(0.0, (n - i) / rel) ** 1.3
        else:
            env = 1.0 - 0.12 * ((i - att) / max(1, n - att - rel))
        vib = 1.0 + 0.0032 * math.sin(2.0 * math.pi * 4.6 * t) * min(1.0, t / 0.25)
        ph = 2.0 * math.pi * freq * vib * t
        tone = 0.78 * math.sin(ph) + 0.18 * math.sin(2.0 * ph) + 0.04 * math.sin(3.0 * ph)
        # Soft breath onset puff
        raw_n = rng.uniform(-1.0, 1.0)
        prev_noise = 0.75 * prev_noise + 0.25 * raw_n
        breath_env = math.exp(-t * 9.0) * 0.22 + 0.03
        buf[idx] += amp * env * (tone + breath_env * prev_noise)


def add_plucked_string(buf: list[float], start_s: float, dur_s: float, midi: int, amp: float, brightness: float = 0.45) -> None:
    freq = note_freq(midi)
    start_i = max(0, int(start_s * SR))
    n = int(dur_s * SR)
    end_i = min(len(buf), start_i + n)
    for idx in range(start_i, end_i):
        t = (idx - start_i) / SR
        att = min(1.0, t / 0.012)
        decay1 = math.exp(-t * 2.1)
        decay2 = math.exp(-t * 4.6)
        decay3 = math.exp(-t * 8.2)
        sig = (
            0.70 * math.sin(2.0 * math.pi * freq * t) * decay1
            + brightness * 0.42 * math.sin(2.0 * math.pi * 2.0 * freq * t) * decay2
            + brightness * 0.18 * math.sin(2.0 * math.pi * 3.0 * freq * t) * decay3
        )
        buf[idx] += amp * att * sig


def add_tabor_tap(buf: list[float], start_s: float, amp: float) -> None:
    start_i = max(0, int(start_s * SR))
    n = int(0.28 * SR)
    end_i = min(len(buf), start_i + n)
    for idx in range(start_i, end_i):
        t = (idx - start_i) / SR
        f = 105.0 - 28.0 * min(1.0, t / 0.06)
        env = math.exp(-t * 16.0) * min(1.0, t / 0.006)
        buf[idx] += amp * env * (0.85 * math.sin(2.0 * math.pi * f * t) + 0.15 * math.sin(2.0 * math.pi * 1.6 * f * t))


def add_warm_reed_swell(buf: list[float], start_s: float, dur_s: float, midi: int, amp: float) -> None:
    freq = note_freq(midi)
    start_i = max(0, int(start_s * SR))
    n = int(dur_s * SR)
    end_i = min(len(buf), start_i + n)
    for idx in range(start_i, end_i):
        u = (idx - start_i) / max(1, n)
        t = (idx - start_i) / SR
        env = math.sin(math.pi * u) ** 1.7
        ph = 2.0 * math.pi * freq * t
        tone = 0.68 * math.sin(ph) + 0.22 * math.sin(2.0 * ph) + 0.08 * math.sin(3.0 * ph)
        buf[idx] += amp * env * tone


def add_gentle_air_bed(buf: list[float], dur_s: float, amp: float, rng: random.Random, swell_hz: float = 0.14) -> None:
    lp1 = 0.0
    lp2 = 0.0
    for idx in range(min(len(buf), int(dur_s * SR))):
        t = idx / SR
        fade = min(1.0, t / 1.5) * min(1.0, max(0.0, (dur_s - t) / 2.5))
        n = rng.uniform(-1.0, 1.0)
        lp1 = 0.96 * lp1 + 0.04 * n
        lp2 = 0.97 * lp2 + 0.03 * lp1
        swell = 0.45 + 0.55 * (0.5 + 0.5 * math.sin(2.0 * math.pi * swell_hz * t - 0.8))
        buf[idx] += amp * fade * swell * lp2 * 3.5


def build_urumea_dawn() -> list[float]:
    dur = 20.0
    buf = [0.0] * int(dur * SR)
    rng = random.Random(110011)

    # Subtle mountain air bed
    add_gentle_air_bed(buf, dur, 0.025, rng, swell_hz=0.11)

    # Phrase 1 (0.6s -> 6.8s): gentle Basque Dorian 5/8 valley lilt in D
    melody_1 = [
        (0.8, 0.75, 74, 0.24),  # D5
        (1.6, 0.55, 72, 0.21),  # C5
        (2.2, 0.95, 69, 0.25),  # A4
        (3.3, 0.65, 71, 0.22),  # B4 (Dorian major 6th!)
        (4.0, 0.55, 69, 0.20),  # A4
        (4.6, 0.60, 67, 0.21),  # G4
        (5.25, 1.45, 65, 0.22), # F4 -> rest
    ]
    for st, d, m, a in melody_1:
        add_txistu_note(buf, st, d, m, a, rng)

    plucks_1 = [
        (0.75, 2.2, 50, 0.24),  # D3
        (1.55, 1.9, 57, 0.16),  # A3
        (3.25, 2.2, 48, 0.21),  # C3
        (4.05, 1.8, 55, 0.15),  # G3
        (5.20, 2.6, 50, 0.22),  # D3
    ]
    for st, d, m, a in plucks_1:
        add_plucked_string(buf, st, d, m, a, brightness=0.38)

    for tap_t in (0.75, 3.25, 5.20):
        add_tabor_tap(buf, tap_t, 0.11)

    # Deliberate 3.4s quiet breathing space (6.8s -> 10.2s) before Phrase 2

    # Phrase 2 (10.2s -> 16.5s): answering valley cadence settling to D4
    melody_2 = [
        (10.3, 0.70, 69, 0.22),  # A4
        (11.05, 0.55, 71, 0.21), # B4
        (11.65, 1.05, 74, 0.23), # D5
        (12.85, 0.60, 72, 0.20), # C5
        (13.50, 0.70, 69, 0.21), # A4
        (14.25, 0.60, 64, 0.19), # E4
        (14.90, 1.90, 62, 0.22), # D4
    ]
    for st, d, m, a in melody_2:
        add_txistu_note(buf, st, d, m, a, rng)

    plucks_2 = [
        (10.25, 2.3, 50, 0.22),
        (11.60, 2.0, 57, 0.15),
        (12.80, 2.2, 55, 0.19),
        (14.85, 3.4, 50, 0.24),
        (15.05, 3.2, 57, 0.14),
    ]
    for st, d, m, a in plucks_2:
        add_plucked_string(buf, st, d, m, a, brightness=0.35)

    for tap_t in (10.25, 12.80, 14.85):
        add_tabor_tap(buf, tap_t, 0.10)

    return buf


def build_kosta_sua() -> list[float]:
    dur = 20.0
    buf = [0.0] * int(dur * SR)
    rng = random.Random(110055)

    # Gentle coastal swell + hearth air
    add_gentle_air_bed(buf, dur, 0.036, rng, swell_hz=0.16)

    # Soft alboka-inspired low wooden fifth swell (only under phrases, leaving open quiet)
    add_warm_reed_swell(buf, 0.8, 5.4, 45, 0.12)   # A2
    add_warm_reed_swell(buf, 1.2, 4.8, 52, 0.07)   # E3

    # Sparse harp / acoustic guitar arpeggios in A Aeolian
    arp_1 = [
        (0.9, 3.0, 57, 0.22),  # A3
        (1.65, 2.8, 64, 0.19), # E4
        (2.45, 2.6, 60, 0.18), # C4
        (3.30, 2.8, 62, 0.17), # D4
        (4.15, 3.2, 64, 0.20), # E4
        (5.10, 3.2, 55, 0.18), # G3
    ]
    for st, d, m, a in arp_1:
        add_plucked_string(buf, st, d, m, a, brightness=0.30)

    # 3.6s open coastal quiet (7.5s -> 11.1s)

    add_warm_reed_swell(buf, 11.0, 6.2, 45, 0.11)
    add_warm_reed_swell(buf, 11.4, 5.6, 52, 0.065)

    arp_2 = [
        (11.1, 3.0, 57, 0.21),  # A3
        (11.9, 2.6, 67, 0.17),  # G4
        (12.7, 2.8, 65, 0.18),  # F4
        (13.55, 3.0, 64, 0.20), # E4
        (14.50, 2.8, 60, 0.18), # C4
        (15.40, 3.8, 57, 0.23), # A3
        (15.65, 3.6, 64, 0.14), # E4
    ]
    for st, d, m, a in arp_2:
        add_plucked_string(buf, st, d, m, a, brightness=0.28)

    return buf


def main() -> None:
    a = build_urumea_dawn()
    b = build_kosta_sua()
    p_a = OUT_DIR / "sample-a-urumea-dawn.wav"
    p_b = OUT_DIR / "sample-b-kosta-sua.wav"
    write_wav(p_a, a)
    write_wav(p_b, b)
    print(f"Generated {p_a.name} ({p_a.stat().st_size} bytes)")
    print(f"Generated {p_b.name} ({p_b.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
