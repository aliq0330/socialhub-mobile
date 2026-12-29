"""Sounds of the venues made by our own code (no samples, no downloads), with the synthesiser of the games:
  public/media/arcade/hall.m4a        the machines of the arcade playing for themselves somewhere in the hall (loops without a gap)
  assets/venues/sounds/popcorn.m4a    corn popping in the machine
Usage: python3 tools/venues/sounds.py"""
import pathlib
import subprocess
import sys
import tempfile
import wave

import numpy as np

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools/games'))
from synth import SR, bandpass, hz, lowpass, noise, t_  # noqa: E402

R = np.random.default_rng(21)
LONG = 48


def save(x, path, peak, rate):
    path.parent.mkdir(parents=True, exist_ok=True)
    x = x / np.abs(x).max() * peak
    with tempfile.NamedTemporaryFile(suffix='.wav') as f:
        with wave.open(f.name, 'wb') as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes((x * 32767).astype('<i2').tobytes())
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f.name, '-c:a', 'aac', '-b:a', rate, '-movflags', '+faststart', str(path)], check=True)


def blip(n, d, duty=.5):
    t = t_(d)
    return np.where((t * hz(n)) % 1 < duty, 1., -1.) * np.exp(-t * 5 / d)


def put(out, at, x):
    """Goes round the end of the loop, so it has no seam."""
    out[(int(at * SR) + np.arange(len(x))) % len(out)] += x


def hall():
    out = np.zeros(LONG * SR)
    penta = [0, 2, 4, 7, 9, 12, 14, 16]
    # five machines, each with its own little tune, tempo and distance (how dull and how quiet it is)
    for base, beat, cut, loud in ((60, .16, 1500, .5), (67, .21, 1100, .4), (55, .13, 1900, .35), (72, .27, 900, .45), (48, .19, 1300, .4)):
        one = np.zeros(len(out))
        at = R.uniform(0, 4)
        while at < LONG - 1:
            motif = R.choice(penta, 6)
            for _ in range(int(R.integers(1, 4))):
                for n in motif:
                    if R.random() < .82:
                        put(one, at, blip(base + int(n), beat * .9, .25 if base > 60 else .5))
                    at += beat
            at += R.uniform(1.2, 5)
        out += lowpass(one, cut) * loud
    # a coin, a ball on wood, the hum of many machines and voices
    for _ in range(7):
        at = R.uniform(0, LONG)
        put(out, at, lowpass(blip(83, .09), 3000) * .35)
        put(out, at + .09, lowpass(blip(88, .4), 3000) * .35)
    for _ in range(16):
        t = t_(.16)
        put(out, R.uniform(0, LONG), np.sin(2 * np.pi * 95 * t) * np.exp(-t * 30) * .8)
    # a second longer than the loop: what follows its end is laid under its beginning
    n = LONG * SR
    bed = bandpass(noise(LONG + 1), 120, 520)
    fade = np.linspace(0, 1, SR)
    bed[:SR] = bed[:SR] * np.sqrt(fade) + bed[n:n + SR] * np.sqrt(1 - fade)
    bed = bed[:n] * (1 + .3 * np.sin(2 * np.pi * np.arange(n) / n * 5))
    out += bed / np.abs(bed).max() * .5
    # the room itself: a few dull echoes
    for d, g in ((.031, .4), (.047, .33), (.083, .26), (.127, .18)):
        out += np.roll(lowpass(out, 1400), int(d * SR)) * g
    return out


def popcorn():
    d = 3.4
    out = lowpass(noise(d), 700) * .05 * np.sin(np.pi * np.linspace(0, 1, int(d * SR))) ** .5
    # few at first, then many, then few again
    for at in np.clip(R.normal(1.6, .62, 46), .1, d - .15):
        n = int(.05 * SR)
        x = bandpass(noise(.05), R.uniform(500, 900), R.uniform(2200, 4200))[:n] * np.exp(-np.arange(n) / SR * R.uniform(90, 160))
        i = int(at * SR)
        out[i:i + n] += x * R.uniform(.35, 1)
    return out


if __name__ == '__main__':
    save(hall(), ROOT / 'public/media/arcade/hall.m4a', .7, '64k')
    save(popcorn(), ROOT / 'assets/venues/sounds/popcorn.m4a', .8, '64k')
