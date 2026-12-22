"""The music of the homes' loudspeakers (assets/homes/audio/evening.m4a): a quiet electric piano over soft bass and brushes, composed and synthesised here.
   python3 tools/homes/build_music.py      (numpy, ffmpeg; the same file every time)"""
import pathlib, subprocess
import numpy as np

OUT = pathlib.Path(__file__).resolve().parents[2] / 'assets/homes/audio/evening.m4a'
SR, BPM = 44100, 74
BEAT = 60 / BPM
rng = np.random.default_rng(7)
CHORDS = [('Dm9', 38, [53, 57, 60, 64]), ('G13', 43, [53, 57, 59, 64]), ('Cmaj9', 36, [52, 55, 59, 62]), ('A7', 45, [49, 55, 58, 61]),
          ('Dm9', 38, [53, 57, 60, 64]), ('Bb', 46, [50, 53, 57, 60]), ('Am7', 45, [52, 55, 60, 64]), ('G13', 43, [53, 57, 59, 64])]
TUNE = [[(0.5, 72, 1.4), (2, 69, 1), (3, 67, .9)], [(0.5, 71, 1.5), (2.5, 69, 1.4)], [(0, 67, 1), (1.5, 71, .8), (2.5, 74, 1.5)], [(0.5, 73, 1.6), (3, 69, .9)],
        [(0, 76, 1.5), (2, 74, 1), (3, 72, .8)], [(0.5, 74, 1), (2, 70, 1.8)], [(0, 72, 1), (1.5, 71, .6), (2, 67, 1.8)], [(1, 69, 1), (2.5, 71, 1.4)]]
N = int(SR * BEAT * 4 * len(CHORDS) * 2)
left, right = np.zeros(N + SR * 6), np.zeros(N + SR * 6)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)


def put(sound, at, pan=0.0, gain=1.0):
    i = int(at * SR)
    left[i:i + len(sound)] += sound * gain * np.cos((pan + 1) * np.pi / 4)
    right[i:i + len(sound)] += sound * gain * np.sin((pan + 1) * np.pi / 4)


def keys(m, length, vel):
    t = np.arange(int(SR * (length + 1.2))) / SR
    f = hz(m)
    bell = np.sin(2 * np.pi * f * 14 * t) * np.exp(-t * 9) * 0.25 * vel
    s = np.sin(2 * np.pi * f * t + (1.1 * vel * np.exp(-t * 2.4)) * np.sin(2 * np.pi * f * t) + bell)
    env = np.minimum(1, t / 0.006) * np.exp(-t * 0.9) * np.where(t > length, np.exp(-(t - length) * 7), 1)
    return s * env * vel * (1 + 0.14 * np.sin(2 * np.pi * 4.6 * t))


def bass(m, length):
    t = np.arange(int(SR * (length + 0.3))) / SR
    f = hz(m)
    env = np.minimum(1, t / 0.012) * np.exp(-t * 1.5) * np.where(t > length, np.exp(-(t - length) * 18), 1)
    return (np.sin(2 * np.pi * f * t) + 0.28 * np.sin(4 * np.pi * f * t) * np.exp(-t * 5)) * env


def brush(length, soft):
    n = int(SR * length)
    s = rng.standard_normal(n)
    s = np.diff(np.convolve(s, np.ones(soft) / soft, 'same'), prepend=0)
    t = np.arange(n) / SR
    return s * np.minimum(1, t / 0.02) * np.exp(-t * 14)


for r in range(2):
    for b, (_, root, notes) in enumerate(CHORDS):
        t0 = (r * len(CHORDS) + b) * 4 * BEAT
        for k, m in enumerate(notes):
            put(keys(m, 3.1 * BEAT, 0.42), t0 + k * 0.014, -0.3 + k * 0.2, 0.2)
            put(keys(m, 0.6 * BEAT, 0.3), t0 + 2.5 * BEAT + k * 0.01, -0.3 + k * 0.2, 0.13)
        put(bass(root, 1.6 * BEAT), t0, 0, 0.34)
        put(bass(root + 7 if b % 2 else root + 12, 1.1 * BEAT), t0 + 2.5 * BEAT, 0, 0.22)
        for q in range(8):
            put(brush(0.24, 3 if q % 2 else 5), t0 + (q * 0.5 + (0.09 if q % 2 else 0)) * BEAT, 0.35, 0.05 if q % 4 != 2 else 0.1)
        for at, m, ln in TUNE[b]:
            if r == 0 or b % 2 == 0:
                put(keys(m + (12 if r and b == 4 else 0), ln * BEAT, 0.55), t0 + at * BEAT + rng.uniform(-0.01, 0.012), 0.12, 0.2)
# a small room, and the tail laid over the beginning so that the loop has no seam
for ch in (left, right):
    wet = np.zeros_like(ch)
    for d, g in ((0.0297, .5), (0.0371, .45), (0.0411, .42), (0.0437, .4), (0.083, .25), (0.131, .16), (0.197, .1)):
        i = int(d * SR * (1.03 if ch is right else 1))
        wet[i:] += ch[:-i] * g
    ch += 0.3 * wet
    ch[:SR * 6] += ch[N:N + SR * 6]
mix = np.stack([left[:N], right[:N]], 1)
mix = np.tanh(mix / np.abs(mix).max() * 1.25) * 0.8
raw = (mix * 32767).astype('<i2').tobytes()
OUT.parent.mkdir(parents=True, exist_ok=True)
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'aac', '-b:a', '96k', '-map_metadata', '-1', '-fflags', '+bitexact', str(OUT)], input=raw, check=True)
print(OUT.name, round(OUT.stat().st_size / 1024), 'kB', round(N / SR, 1), 's')
