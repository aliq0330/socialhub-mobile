"""A small synthesiser for the arcade games' music and effects (numpy only). Everything here is made by this code: no samples, no downloads,
so the sounds belong to the project. Used by tools/games/music.py and tools/games/effects.py."""
import subprocess
import tempfile
import wave

import numpy as np

SR = 44100
RNG = np.random.default_rng(7)
NAMES = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def midi(n):
    """'A4' / 'Bb3' / 'F#5' or a number -> midi number."""
    if not isinstance(n, str):
        return n
    k = NAMES[n[0]]
    i = 1
    while n[i] in '#b':
        k += 1 if n[i] == '#' else -1
        i += 1
    return k + 12 * (int(n[i:]) + 1)


def hz(n):
    return 440.0 * 2 ** ((midi(n) - 69) / 12)


def t_(d):
    return np.arange(int(d * SR)) / SR


def adsr(n, a, d, s, r):
    """Envelope over n samples; the release is inside the length."""
    a, d, r = int(a * SR) + 1, int(d * SR) + 1, int(r * SR) + 1
    e = np.full(n, s, float)
    a = min(a, n)
    e[:a] = np.linspace(0, 1, a)
    m = min(d, n - a)
    if m > 0:
        e[a:a + m] = np.linspace(1, s, m)
    r = min(r, n)
    e[n - r:] *= np.linspace(1, 0, r) ** 1.5
    return e


def lowpass(x, cut):
    """Smooth low-pass in the frequency domain (offline, no phase shift)."""
    n = len(x)
    f = np.fft.rfftfreq(n, 1 / SR)
    return np.fft.irfft(np.fft.rfft(x) / (1 + (f / cut) ** 4), n)


def highpass(x, cut):
    return x - lowpass(x, cut)


def bandpass(x, lo, hi):
    return highpass(lowpass(x, hi), lo)


def noise(d):
    return RNG.uniform(-1, 1, int(d * SR))


# ---- instruments: (note, seconds, velocity) -> mono signal ----
def pluck(n, d, v=1.0, bright=0.5):
    """Plucked string (oud, guitar, harp): decaying harmonics."""
    f = hz(n)
    L = max(d, 0.25) + 0.7
    t = t_(L)
    out = np.zeros(len(t))
    for k in range(1, 15):
        if f * k > 15000:
            break
        amp = (1 / k ** (1.7 - bright)) * abs(np.sin(np.pi * k * 0.19))
        out += amp * np.sin(2 * np.pi * f * k * (1 + 0.0002 * k * k) * t + k) * np.exp(-t * (1.6 + 1.1 * k * (1.3 - bright)))
    click = noise(0.012) * np.linspace(1, 0, int(0.012 * SR))
    out[:len(click)] += click * 0.25
    return out * v * 0.5 * np.minimum(1, (L - t) / 0.08)


def mallet(n, d, v=1.0, wood=True):
    """Marimba (wood) or vibraphone / glockenspiel."""
    f = hz(n)
    L = 1.0 if wood else 2.4
    t = t_(L)
    parts = [(1, 1, 6 if wood else 1.8), (3.98 if wood else 4.0, .32, 16 if wood else 4), (9.6, .12, 34 if wood else 11)]
    out = sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t * k) for r, a, k in parts if f * r < 16000)
    if not wood:
        out *= 1 + 0.12 * np.sin(2 * np.pi * 5 * t)
    return out * v * 0.6 * np.minimum(1, (L - t) / 0.05)


def bell(n, d, v=1.0):
    f = hz(n)
    t = t_(3.0)
    out = sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t * k) for r, a, k in [(1, 1, 1.5), (2.01, .5, 2.2), (2.76, .35, 3.1), (5.4, .2, 5)] if f * r < 16000)
    return out * v * 0.4 * np.minimum(1, (3 - t) / 0.1)


def keys(n, d, v=1.0):
    """Electric piano."""
    f = hz(n)
    L = d + 0.5
    t = t_(L)
    m = np.sin(2 * np.pi * f * 14 * t) * np.exp(-t * 9) * 0.35 * v
    out = np.sin(2 * np.pi * f * t + np.sin(2 * np.pi * f * t) * 0.9 * np.exp(-t * 2.5) + m)
    return out * np.exp(-t * 0.9) * adsr(len(t), 0.004, 0.1, 0.9, 0.35) * v * 0.5


def piano(n, d, v=1.0):
    f = hz(n)
    L = d + 0.9
    t = t_(L)
    out = np.zeros(len(t))
    for k in range(1, 11):
        fk = f * k * np.sqrt(1 + 0.0004 * k * k)
        if fk > 14000:
            break
        out += np.sin(2 * np.pi * fk * t + k * 1.3) * (0.95 / k ** 1.45) * (0.7 * np.exp(-t * (1.1 + 0.5 * k)) + 0.3 * np.exp(-t * 0.6 * k))
    return out * adsr(len(t), 0.003, 0.05, 1, 0.6) * v * 0.45


def pad(n, d, v=1.0, cut=1400):
    """Warm strings: detuned saws, slow attack."""
    f = hz(n)
    L = d + 0.8
    t = t_(L)
    out = np.zeros(len(t))
    for det in (-0.004, -0.0013, 0.0017, 0.0042):
        for k in range(1, 9):
            if f * k > 9000:
                break
            out += np.sin(2 * np.pi * f * (1 + det) * k * t + det * 900 * k) / k
    return lowpass(out, cut) * adsr(len(t), min(0.45, d * 0.4), 0.2, 0.85, 0.8) * v * 0.12


def bow(n, d, v=1.0):
    """A solo bowed / reed voice with vibrato (kemençe, clarinet-like)."""
    f = hz(n)
    L = d + 0.15
    t = t_(L)
    ph = 2 * np.pi * np.cumsum(f * (1 + 0.006 * np.sin(2 * np.pi * 5.4 * t) * np.minimum(1, t / 0.35))) / SR
    out = sum(np.sin(ph * k) / k ** 1.3 * (1.0 if k % 2 else 0.55) for k in range(1, 9))
    return lowpass(out, 3400) * adsr(len(t), 0.06, 0.1, 0.85, 0.15) * v * 0.32


def brass(n, d, v=1.0):
    f = hz(n)
    L = d + 0.12
    t = t_(L)
    swell = np.minimum(1, t / 0.09)
    out = sum(np.sin(2 * np.pi * f * k * t) / k * swell ** (0.4 * k) for k in range(1, 12) if f * k < 11000)
    return lowpass(out, 3000) * adsr(len(t), 0.03, 0.12, 0.75, 0.12) * v * 0.3


def lead(n, d, v=1.0, cut=2600):
    """Soft square lead (arcade)."""
    f = hz(n)
    L = d + 0.08
    t = t_(L)
    ph = 2 * np.pi * f * t + 0.05 * np.sin(2 * np.pi * 5.5 * t)
    out = sum(np.sin(ph * k) / k for k in range(1, 14, 2) if f * k < 12000)
    return lowpass(out, cut) * adsr(len(t), 0.008, 0.08, 0.7, 0.07) * v * 0.32


def bass(n, d, v=1.0, grit=0.3):
    f = hz(n)
    L = d + 0.06
    t = t_(L)
    out = np.sin(2 * np.pi * f * t) + grit * np.sin(4 * np.pi * f * t) + grit * 0.5 * np.sin(6 * np.pi * f * t)
    return np.tanh(out * 1.3) * adsr(len(t), 0.006, 0.18, 0.7, 0.05) * v * 0.55


def upright(n, d, v=1.0):
    return lowpass(pluck(n, d, v, 0.25), 900) * 1.7


# ---- drums ----
def kick(v=1.0, f0=120, f1=46, d=0.34):
    t = t_(d)
    ph = 2 * np.pi * np.cumsum(f1 + (f0 - f1) * np.exp(-t * 32)) / SR
    return np.sin(ph) * np.exp(-t * 9) * v * 0.95


def snare(v=1.0, d=0.2):
    t = t_(d)
    return (highpass(noise(d), 1500) * np.exp(-t * 20) * 0.5 + np.sin(2 * np.pi * 190 * t) * np.exp(-t * 26) * 0.5) * v * 0.7


def brush(v=1.0, d=0.18):
    t = t_(d)
    return bandpass(noise(d), 2500, 9000) * np.exp(-t * 17) * np.minimum(1, t / 0.012) * v * 0.45


def hat(v=1.0, d=0.05):
    t = t_(d)
    return highpass(noise(d), 7000) * np.exp(-t * 70 * 0.05 / d) * v * 0.33


def shaker(v=1.0):
    d = 0.09
    t = t_(d)
    return highpass(noise(d), 5500) * np.sin(np.pi * t / d) ** 2 * v * 0.22


def clap(v=1.0):
    d = 0.2
    t = t_(d)
    e = sum(np.where(t >= o, np.exp(-(t - o) * 90), 0) for o in (0, 0.011, 0.023)) + np.where(t > 0.03, np.exp(-(t - 0.03) * 22), 0)
    return bandpass(noise(d), 900, 5000) * e * v * 0.38


def dum(v=1.0):
    """Darbuka low stroke."""
    t = t_(0.4)
    return (np.sin(2 * np.pi * (92 * t + 14 * (1 - np.exp(-t * 30)) / 30)) * np.exp(-t * 11) + lowpass(noise(0.4), 500) * np.exp(-t * 60) * 0.5) * v * 0.8


def tek(v=1.0):
    """Darbuka rim stroke."""
    t = t_(0.13)
    return (np.sin(2 * np.pi * 820 * t) * np.exp(-t * 55) * 0.5 + highpass(noise(0.13), 2500) * np.exp(-t * 65) * 0.45) * v * 0.55


def tom(n, v=1.0):
    f = hz(n)
    t = t_(0.5)
    return np.sin(2 * np.pi * np.cumsum(f * (1 + 0.6 * np.exp(-t * 28))) / SR) * np.exp(-t * 8) * v * 0.8


def woodblock(v=1.0, f=900):
    t = t_(0.12)
    return (np.sin(2 * np.pi * f * t) + 0.4 * np.sin(2 * np.pi * f * 2.6 * t)) * np.exp(-t * 48) * v * 0.45


# ---- mixing ----
class Track:
    """A stereo loop. Notes ring over the end into the beginning, so the loop has no seam."""

    def __init__(self, bpm, bars, beats=4):
        self.beat = 60 / bpm
        self.beats = beats
        self.n = int(round(bars * beats * self.beat * SR))
        self.l = np.zeros(self.n)
        self.r = np.zeros(self.n)
        self.send = np.zeros(self.n)

    def add(self, x, at, gain=1.0, pan=0.0, wet=0.2):
        """`at` in beats, `pan` -1..1, `wet` = share sent to the room."""
        i = int(round(at * self.beat * SR)) % self.n
        x = np.asarray(x) * gain
        while len(x):
            m = min(len(x), self.n - i)
            a = (pan + 1) * np.pi / 4
            self.l[i:i + m] += x[:m] * np.cos(a) * 1.3
            self.r[i:i + m] += x[:m] * np.sin(a) * 1.3
            self.send[i:i + m] += x[:m] * wet
            x = x[m:]
            i = 0

    def line(self, inst, notes, at=0.0, gain=1.0, pan=0.0, wet=0.2, vel=0.9, swing=0.0, **kw):
        """notes: 'C4:1 E4:.5 -:1 [C4,E4,G4]:2' (beats). Returns the beat after the line."""
        for tok in notes.split():
            name, _, length = tok.rpartition(':')
            length = float(length)
            if name != '-':
                off = swing * self.beat if swing and abs((at % 1) - 0.5) < 0.01 else 0
                for k, one in enumerate(name.strip('[]').split(',')):
                    hum = float(RNG.uniform(-0.006, 0.006))
                    self.add(inst(one, length * self.beat * 0.96, vel * float(RNG.uniform(0.9, 1.05)), **kw), at + (off + hum + k * 0.006) / self.beat, gain, pan, wet)
            at += length
        return at

    def beatline(self, drum, pattern, step=0.25, at=0.0, repeat=1, gain=1.0, pan=0.0, wet=0.08, swing=0.0):
        """'x..o' : x loud, o soft, . rest."""
        L = len(pattern) * step
        for r in range(repeat):
            for i, c in enumerate(pattern):
                if c in 'xo':
                    b = at + r * L + i * step
                    off = swing if abs((b % 1) - 0.5) < 0.01 else 0
                    self.add(drum((1.0 if c == 'x' else 0.5) * float(RNG.uniform(0.9, 1.05))), b + off, gain, pan, wet)

    def finish(self, room=0.35, decay=1.8, warmth=9000):
        n = self.n
        L = int(decay * SR)
        t = np.arange(L) / SR
        spec = np.fft.rfft(self.send)
        out = []
        for ch, seed in ((self.l, 1), (self.r, 2)):
            ir = np.random.default_rng(seed).normal(0, 1, L) * np.exp(-t * 6.9 / decay)
            ir[:int(0.012 * SR)] = 0
            ir = lowpass(ir, 4200)
            ir /= np.sqrt((ir ** 2).sum())
            wrapped = np.zeros(n)
            for k in range(0, L, n):
                part = ir[k:k + n]
                wrapped[:len(part)] += part
            out.append(lowpass(ch + np.fft.irfft(spec * np.fft.rfft(wrapped), n) * room * 2.2, warmth))
        x = np.stack(out)
        x -= x.mean(axis=1, keepdims=True)
        x /= np.abs(x).max() + 1e-9
        x = np.tanh(x * 1.7)
        rms = np.sqrt((x ** 2).mean())
        x *= min(0.95 / np.abs(x).max(), 0.17 / rms)
        return x


def save(x, path, rate='96k'):
    """Mono or stereo float signal -> AAC .m4a (iOS cannot play Ogg)."""
    x = np.atleast_2d(x)
    pcm = (np.clip(x.T, -1, 1) * 32767).astype('<i2')
    with tempfile.NamedTemporaryFile(suffix='.wav') as f:
        with wave.open(f.name, 'wb') as w:
            w.setnchannels(x.shape[0])
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes(pcm.tobytes())
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', f.name, '-c:a', 'aac', '-b:a', rate, '-movflags', '+faststart', '-map_metadata', '-1', '-fflags', '+bitexact', str(path)], check=True)
