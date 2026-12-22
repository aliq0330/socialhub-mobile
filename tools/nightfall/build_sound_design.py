#!/usr/bin/env python3
"""NIGHTFALL sound design: weight, room and music on top of the plain clips.

    python3 tools/nightfall/build_sound_design.py <folder with the clips build_audio.py wrote> assets/nightfall/audio

The CC0 recordings (THIRD_PARTY.md) get a low body, a sharp start and the echo of a wet street; steps get weight, cloth and gear; the
explosion gets a deep wave and falling debris. Hit and kill confirmations, body hits, heartbeat, ear ringing, bullets passing by and
the music (menu, tension, round start) are synthesised here from scratch: original work of this project, no samples.
Always start from build_audio.py's output, never from this script's own. Needs numpy and ffmpeg.
"""
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

SR = 44100
SRC, DST = Path(sys.argv[1]), Path(sys.argv[2])
rng = np.random.default_rng(11)
PAN = {"l": (0.95, 0.31), "c": (0.707, 0.707), "r": (0.31, 0.95)}


def load(name):
    p = SRC / f"{name}_c.m4a"
    p = p if p.exists() else SRC / f"{name}.m4a"
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", p, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], check=True, capture_output=True).stdout
    x = np.frombuffer(raw, np.float32).astype(np.float64)
    return x / max(1e-6, np.abs(x).max())


def t(sec):
    return np.arange(int(sec * SR)) / SR


def mix(*parts):
    n = max(len(p) + int(at * SR) for p, at in parts)
    out = np.zeros(n)
    for p, at in parts:
        i = int(at * SR)
        out[i : i + len(p)] += p
    return out


def filt(x, lo=None, hi=None):
    """Smooth band filter in the frequency domain."""
    n = len(x) + SR // 4
    f = np.fft.rfftfreq(n, 1 / SR)
    g = np.ones_like(f)
    if hi:
        g *= 1 / np.sqrt(1 + (f / hi) ** 6)
    if lo:
        g *= 1 / np.sqrt(1 + (lo / np.maximum(f, 1e-3)) ** 6)
    return np.fft.irfft(np.fft.rfft(x, n) * g, n)[: len(x)]


def conv(x, h):
    n = len(x) + len(h) - 1
    m = 1 << (n - 1).bit_length()
    return np.fft.irfft(np.fft.rfft(x, m) * np.fft.rfft(h, m), m)[:n]


def street(sec, hi=3200, seed=1):
    """Echo of a street between buildings: a few hard slaps, then a soft tail."""
    r = np.random.default_rng(seed)
    x = r.normal(size=int(sec * SR)) * np.exp(-t(sec) * 6.2 / sec) * np.minimum(1, t(sec) / 0.03)
    x = filt(x, 140, hi) * 0.05
    for d, g in ((0.043, 0.5), (0.081, 0.36), (0.127, 0.27), (0.196, 0.17), (0.31, 0.1)):
        k = int(d * SR)
        if k + 90 < len(x):
            x[k : k + 90] += r.normal(size=90) * np.hanning(90) * g * 0.13
    return x


def sweep(f0, f1, sec, decay, bend=0.03):
    f = f1 + (f0 - f1) * np.exp(-t(sec) / bend)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t(sec) / decay)


def noise(sec, lo, hi, decay, attack=0.001):
    return filt(rng.normal(size=int(sec * SR)), lo, hi) * np.exp(-t(sec) / decay) * np.minimum(1, t(sec) / attack)


def norm(x, db=-1.0, drive=1.0):
    x = x - x.mean()
    x = np.tanh(x / max(1e-9, np.abs(x).max()) * drive) if drive > 1 else x
    return x / max(1e-9, np.abs(x).max()) * 10 ** (db / 20)


def fade(x, out=0.08, start=0.0):
    x = x.copy()
    n = min(len(x), int(out * SR))
    x[-n:] *= np.linspace(1, 0, n) ** 2
    if start:
        m = int(start * SR)
        x[:m] *= np.linspace(0, 1, m) ** 2
    return x


jobs = []


def encode(name, x, rate):
    st = np.atleast_2d(x)
    data = st.T.astype(np.float32).tobytes()
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", str(st.shape[0]), "-i", "-", "-c:a", "aac", "-b:a", rate, "-movflags", "+faststart", DST / f"{name}.m4a"], input=data, check=True)


def spatial(name, x, rate="80k"):
    for v, (l, r) in PAN.items():
        jobs.append((f"{name}_{v}", np.stack([x * l, x * r]), rate))


def mono(name, x, rate="64k"):
    jobs.append((name, x, rate))


# ---------------------------------------------------------------- weapons
GUNS = {  # body Hz, body length, body level, crack level, echo level, echo seconds, brightness
    "fire_ak": (128, 0.085, 0.85, 0.5, 1.0, 0.85, 3600),
    "fire_m4": (150, 0.06, 0.6, 0.6, 0.9, 0.8, 4200),
    "fire_smg": (170, 0.045, 0.45, 0.45, 0.7, 0.6, 4200),
    "fire_glock": (165, 0.05, 0.5, 0.5, 0.75, 0.65, 4000),
    "fire_deagle": (110, 0.11, 0.95, 0.6, 1.2, 1.0, 3200),
    "fire_shotgun": (92, 0.15, 1.1, 0.5, 1.3, 1.2, 2600),
    "fire_sniper": (84, 0.18, 1.1, 0.8, 1.8, 1.7, 2600),
}
for name, (hz, dec, body, crack, echo, sec, hi) in GUNS.items():
    dry = load(name)
    dry = np.tanh(dry * 2.2) * 0.8
    shot = mix((dry, 0), (sweep(hz * 2.4, hz * 0.42, 0.45, dec) * body, 0.001), (noise(0.05, 2600, 12000, 0.006) * crack * 0.25, 0))
    wet = conv(shot[: int(0.35 * SR)], street(sec, hi, len(name)))
    x = mix((shot, 0), (wet * echo * 0.16 / max(1e-6, np.abs(wet).max()) * np.abs(shot).max() * 2.2, 0.004))
    spatial(name, norm(fade(x[: int((sec + 0.15) * SR)], 0.25), -1.0, 1.5), "88k")

# ---------------------------------------------------------------- explosion
dry = load("explosion")
deb = np.zeros(int(2.4 * SR))
for k in range(70):
    at = int((0.25 + rng.random() ** 1.6 * 1.9) * SR)
    c = noise(0.05, rng.uniform(500, 2500), rng.uniform(3500, 8000), rng.uniform(0.004, 0.016)) * rng.uniform(0.02, 0.12)
    deb[at : at + len(c)] += c[: len(deb) - at]
boom = mix((np.tanh(dry * 2.4), 0), (sweep(130, 27, 1.7, 0.42, 0.09) * 1.25, 0), (noise(2.2, 30, 240, 0.55, 0.01) * 5.0, 0.01), (noise(0.09, 1500, 9000, 0.012) * 0.4, 0), (deb, 0))
wet = conv(boom[: int(0.8 * SR)], street(2.2, 1500, 4))
x = mix((boom, 0), (wet / np.abs(wet).max() * np.abs(boom).max() * 0.4, 0.01))
spatial("explosion", norm(fade(x[: int(2.8 * SR)], 0.9), -0.6, 1.7), "96k")

# ---------------------------------------------------------------- steps, landing
for i, name in enumerate(["step_1", "step_2", "step_3", "step_4", "step_wet_1", "step_wet_2"]):
    dry = load(name)
    cloth = noise(0.16, 1800, 6500, 0.05, 0.03) * 0.09
    gear = mix(*[(np.sin(2 * np.pi * f * t(0.06)) * np.exp(-t(0.06) / 0.012) * 0.028, at) for f, at in ((3100 + i * 140, 0.045), (4300 - i * 90, 0.062), (2600 + i * 60, 0.09))])
    x = mix((dry * 0.85, 0), (sweep(150, 62, 0.13, 0.034, 0.012) * 0.75, 0.002), (cloth, 0.035), (gear, 0))
    if "wet" in name:
        x = mix((x, 0), (noise(0.24, 900, 5200, 0.07, 0.012) * 0.5, 0.01), (noise(0.1, 2500, 9000, 0.03, 0.01) * 0.2, 0.09))
    wet = conv(x, street(0.35, 2400, 20 + i))
    spatial(name, norm(fade(mix((x, 0), (wet / np.abs(wet).max() * 0.13, 0.005))[: int(0.5 * SR)], 0.1), -5.0, 1.2))
dry = load("land")
spatial("land", norm(mix((dry, 0), (sweep(120, 44, 0.3, 0.08, 0.02) * 1.1, 0), (noise(0.2, 1500, 6000, 0.05, 0.01) * 0.2, 0.02)), -3, 1.3))
dry = load("body_fall")
spatial("body_fall", norm(mix((dry, 0), (sweep(95, 40, 0.35, 0.1, 0.03) * 0.9, 0.03), (noise(0.25, 1800, 6000, 0.07, 0.02) * 0.15, 0.1)), -3, 1.3))

# ---------------------------------------------------------------- bullets on things, bullets passing by
dry = load("impact")
spatial("impact", norm(mix((dry, 0), (noise(0.09, 700, 5200, 0.018) * 0.7, 0), (sweep(260, 90, 0.08, 0.018, 0.01) * 0.6, 0), (noise(0.35, 1800, 7000, 0.09, 0.02) * 0.1, 0.03)), -4, 1.3))
for i, (a, b, sec) in enumerate(((5200, 1300, 0.26), (4300, 900, 0.3))):
    u = t(sec) / sec
    base = rng.normal(size=len(u))
    lo, hi = filt(base, 500, 1500), filt(base, 2600, 7000)
    env = np.exp(-(((u - 0.3) / 0.16) ** 2))
    f = b + (a - b) / (1 + np.exp((u - 0.32) * 26))
    tone = np.sin(2 * np.pi * np.cumsum(f * 0.55) / SR) * 0.22
    x = (hi * (1 - u) + lo * u * 1.4 + tone) * env
    spatial(f"whiz_{i + 1}", norm(mix((x, 0), (noise(0.02, 3000, 14000, 0.003) * 0.6, 0.055)), -4, 1.2))

# ---------------------------------------------------------------- what the player feels
ping = lambda f, d, g, sec=0.35: np.sin(2 * np.pi * f * t(sec)) * np.exp(-t(sec) / d) * g
mono("hit_tick", norm(mix((noise(0.05, 1400, 6000, 0.008) * 0.9, 0), (sweep(420, 150, 0.09, 0.022, 0.01), 0), (ping(1850, 0.012, 0.3, 0.08), 0)), -5, 1.3))
mono("hit_head", norm(mix((noise(0.04, 2500, 10000, 0.005) * 0.6, 0), (ping(2093, 0.085, 0.55), 0), (ping(3322, 0.06, 0.4), 0), (ping(5274, 0.035, 0.25), 0), (sweep(300, 90, 0.14, 0.035, 0.01) * 0.9, 0)), -4, 1.2))
kill = mix((sweep(170, 41, 0.6, 0.16, 0.03) * 1.2, 0), (noise(0.06, 1200, 6500, 0.01) * 0.6, 0), (ping(293.7, 0.2, 0.3, 0.7), 0.035), (ping(440, 0.22, 0.26, 0.7), 0.055), (ping(587.3, 0.2, 0.2, 0.7), 0.075), (ping(2349, 0.05, 0.1, 0.3), 0.075))
wet = conv(kill, street(0.7, 3000, 9))
mono("kill_confirm", norm(fade(mix((kill, 0), (wet / np.abs(wet).max() * 0.35, 0.01)), 0.3), -3, 1.3))
flesh = load("hit_flesh")
for i in range(2):
    mono(f"hurt_{i + 1}", norm(mix((flesh * 0.7, 0), (sweep(190 - i * 25, 48, 0.32, 0.075, 0.018) * 1.3, 0), (noise(0.07, 500, 2600, 0.016) * 0.9, 0), (filt(noise(0.35, 250, 900, 0.09, 0.03), 250, 900) * 0.6, 0.05)), -3, 1.6))
beat = mix((sweep(74, 40, 0.24, 0.07, 0.03), 0), (sweep(66, 36, 0.26, 0.08, 0.03) * 0.75, 0.22), (np.zeros(10), 0.92))
mono("heartbeat", norm(filt(beat, 20, 180), -3, 1.4))
mono("ear_ring", norm(fade((np.sin(2 * np.pi * 3650 * t(2.6)) * 0.6 + np.sin(2 * np.pi * 3687 * t(2.6)) * 0.4) * np.exp(-t(2.6) / 1.1), 0.6, 0.05), -16))

# ---------------------------------------------------------------- music (original, D minor)
NOTE = {n: i for i, n in enumerate(["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"])}
hz = lambda s: 440 * 2 ** ((NOTE[s[:-1]] + 12 * (int(s[-1]) + 1) - 69) / 12)


def pad(f, sec, hi, seed):
    """Warm string-like chord note: detuned saws under a slow filter; left and right differ."""
    r = np.random.default_rng(seed)
    out = []
    for ch in range(2):
        x = np.zeros(int(sec * SR))
        for d in (-0.0042, -0.0013, 0.0018, 0.0047):
            ph = 2 * np.pi * f * (1 + d + ch * 0.0009) * t(sec) + r.random() * 6
            for h in range(1, max(2, min(9, int(hi / f)) + 1)):
                x += np.sin(ph * h + r.random() * 0.2) / h ** 1.35
        env = np.minimum(1, t(sec) / (sec * 0.38)) * np.minimum(1, (sec - t(sec)) / (sec * 0.42))
        out.append(x * np.sin(np.clip(env, 0, 1) * np.pi / 2) ** 1.5 / 8)
    return np.stack(out)


def bell(f, sec=3.2):
    return (ping(f, 0.9, 0.6, sec) + ping(f * 2.001, 0.5, 0.25, sec) + ping(f * 3.01, 0.22, 0.12, sec)) * np.minimum(1, t(sec) / 0.006)


def taiko(g=1.0):
    return mix((sweep(150, 47, 0.9, 0.24, 0.035) * g, 0), (noise(0.12, 200, 1800, 0.025) * 0.35 * g, 0))


class Song:
    def __init__(self, sec):
        self.a = np.zeros((2, int(sec * SR)))
        self.wet = np.zeros_like(self.a)

    def add(self, x, at, g=1.0, pan=0.0, wet=0.3):
        """Wraps round the end, so the loop has no seam."""
        x = np.atleast_2d(x)
        if x.shape[0] == 1:
            x = np.stack([x[0] * np.cos((pan + 1) * np.pi / 4), x[0] * np.sin((pan + 1) * np.pi / 4)]) * 1.2
        idx = (np.arange(x.shape[1]) + int(at * SR)) % self.a.shape[1]
        for c in range(2):
            np.add.at(self.a[c], idx, x[c] * g)
            np.add.at(self.wet[c], idx, x[c] * g * wet)

    def done(self, db, hall=2.6):
        n = self.a.shape[1]
        out = self.a.copy()
        for c in range(2):
            h = np.random.default_rng(40 + c).normal(size=int(hall * SR)) * np.exp(-t(hall) * 6 / hall)
            h = filt(h, 180, 3600)
            w = conv(self.wet[c], h / np.sqrt((h**2).sum()))
            loop = np.zeros(n)
            np.add.at(loop, np.arange(len(w)) % n, w)
            out[c] += loop * 0.9
        out = np.stack([filt(np.concatenate([o, o, o]), 28, None)[n : 2 * n] for o in out])
        return np.tanh(out / np.abs(out).max() * 1.25) / np.tanh(1.25) * 10 ** (db / 20)


# Menu: slow, wide, a lonely bell over the rain; a heartbeat of drums in the second half.
BAR = 4 * 60 / 72
song = Song(BAR * 16)
chords = [("D2", "A2", "F3", "D4", "E4"), ("D2", "Bb2", "F3", "D4", "A4"), ("Bb1", "F2", "D3", "F3", "C4"), ("Bb1", "F2", "D3", "G3", "A3"), ("G1", "D2", "Bb2", "F3", "A3"), ("G1", "D2", "Bb2", "D3", "A3"), ("A1", "E2", "A2", "D3", "E3"), ("A1", "E2", "A2", "C#3", "E3")]
tune = [("A4", 0.5), ("D5", 2.5), ("F5", 4.5), ("E5", 6.5), ("D5", 8.0), ("C5", 10.5), ("A4", 12.5), ("Bb4", 16.5), ("A4", 18.5), ("F4", 20.0), ("G4", 22.5), ("E4", 24.5), ("A4", 28.0), ("C#5", 30.0)]
for r in range(2):
    for i, ch in enumerate(chords):
        at = (r * 8 + i) * BAR
        for k, n in enumerate(ch):
            song.add(pad(hz(n), BAR * 1.55, 900 + 500 * r + 250 * (i % 2), i * 9 + k), at - BAR * 0.2, 0.34 if k else 0.5, wet=0.35)
        low = np.sin(2 * np.pi * hz(ch[0]) * t(BAR)) * np.sin(np.pi * t(BAR) / BAR) ** 0.6
        song.add(low, at, 0.42, wet=0.0)
        if r:
            for b, g in ((0, 0.8), (2.5, 0.35), (3, 0.5)):
                song.add(taiko(g), at + b * BAR / 4, 0.55, wet=0.4)
        for s in range(8):
            song.add(noise(0.04, 5000, 12000, 0.006), at + s * BAR / 8, 0.05 if s % 2 else 0.09, pan=0.4 if s % 2 else -0.4, wet=0.5)
    for n, b in tune:
        song.add(bell(hz(n)), r * 8 * BAR + b * BAR / 4, 0.3 if r == 0 else 0.36, pan=0.25, wet=0.9)
        if r:
            song.add(bell(hz(n) / 2), 8 * BAR + b * BAR / 4 + BAR / 8, 0.14, pan=-0.35, wet=1.0)
jobs.append(("music_menu", song.done(-3, 3.4), "80k"))

# Tension: exactly the forty seconds of the bomb (RULES.bombTime). Four steps, each adding a layer and a semitone; the last rushes.
BT = 0.5
song = Song(44)
bass = ["D2", "D2", "D3", "D2", "F2", "D2", "Eb2", "D2"]
for s in range(160):
    part = s // 40
    f = hz(bass[s % 8]) * 2 ** (part / 12)
    e = np.exp(-t(0.22) / (0.06 + part * 0.012)) * np.minimum(1, t(0.22) / 0.004)
    x = sum(np.sin(2 * np.pi * f * h * t(0.22)) / h for h in range(1, 7)) * e
    song.add(filt(x, 50, 420 + part * 260), s * BT / 2, 0.36 + part * 0.07, pan=0.12 * (-1) ** s, wet=0.12)
    if part >= 1:
        song.add(noise(0.03, 6000, 13000, 0.005), s * BT / 2, (0.12 if s % 2 == 0 else 0.06) * (0.7 + part * 0.2), pan=0.5 * (-1) ** s, wet=0.3)
for b in range(80):
    part = b // 20
    if b % 4 == 0 or (part == 3 and b % 2 == 0):
        song.add(taiko(1.0), b * BT, 0.5 + part * 0.13, wet=0.3)
    if part >= 1 and b % 8 in (3, 6, 7):
        song.add(taiko(0.6), (b + 0.5) * BT, 0.4 + part * 0.08, pan=0.3, wet=0.3)
    if b >= 72:
        for k in range(4):
            song.add(taiko(0.35 + (b - 72) * 0.05), (b + k / 4) * BT, 0.45, pan=-0.3 + 0.2 * k, wet=0.25)
for i, ch in enumerate([("D3", "A3"), ("Eb3", "Bb3", "D4"), ("E3", "B3", "Eb4"), ("F3", "C4", "E4", "Ab4")]):
    for k, n in enumerate(ch):
        for q in range(2):
            song.add(pad(hz(n), 6.4, 1100 + i * 450, 90 + i * 5 + k + q), i * 10 + q * 5 - (0.6 if i or q else 0), 0.24 + i * 0.05, wet=0.4)
u = t(9.6) / 9.6
song.add(filt(rng.normal(size=len(u)), 700, 7000) * u**3, 30.3, 0.22, wet=0.3)
song.add(np.sin(2 * np.pi * np.cumsum(180 * 2 ** (u * 2.2)) / SR) * u**2.5, 30.3, 0.16, wet=0.4)
jobs.append(("music_tension", song.done(-3, 1.6) * np.clip((43.6 - t(44)) / 3, 0, 1), "80k"))

# Round start: a low brass-like swell into one hit.
x = np.zeros((2, int(3.4 * SR)))
for k, n in enumerate(("D1", "D2", "A2", "D3")):
    p = pad(hz(n), 2.6, 1700, 200 + k)
    x[:, : p.shape[1]] += p * (0.7 if k else 1.0)
h = mix((taiko(1.3), 0), (sweep(120, 30, 1.4, 0.4, 0.07), 0))
x[:, int(1.05 * SR) : int(1.05 * SR) + len(h)] += h * 0.9
wet = np.stack([conv(x[c], street(1.8, 2600, 60 + c))[: x.shape[1]] for c in range(2)])
x = x + wet / np.abs(wet).max() * 0.35
jobs.append(("round_start", np.stack([norm(fade(c, 0.9, 0.02), -3, 1.5) for c in x]), "80k"))

DST.mkdir(parents=True, exist_ok=True)
with ThreadPoolExecutor(4) as ex:
    list(ex.map(lambda j: encode(*j), jobs))
print(len(jobs), "files,", sum((DST / f"{j[0]}.m4a").stat().st_size for j in jobs) // 1024, "KB")
