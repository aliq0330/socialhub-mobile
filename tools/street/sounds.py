"""The owl's call and the sparrow's chirp, made of pure tones (own work). python3 tools/street/sounds.py  (needs numpy and ffmpeg)"""
import pathlib
import subprocess

import numpy as np

R = 32000
OUT = pathlib.Path(__file__).resolve().parents[2] / 'assets/street/sounds'
OUT.mkdir(parents=True, exist_ok=True)


def tone(freq, loud, parts):
    p = 2 * np.pi * np.cumsum(freq) / R
    return loud * sum(a * np.sin(n * p) for n, a in parts)


def note(length, f0, f1, wobble=0.0, parts=((1, 1), (2, .16), (3, .05)), soft=.06):
    t = np.arange(int(length * R)) / R
    k = t / length
    env = np.minimum(1, t / soft) * np.minimum(1, (length - t) / (soft * 2)) * (.75 + .25 * np.sin(np.pi * k))
    return tone(f0 + (f1 - f0) * k + wobble * np.sin(2 * np.pi * 5.5 * t), env, parts)


def song(name, notes, length, echo):
    x = np.zeros(int(length * R))
    for at, n in notes:
        i = int(at * R)
        x[i:i + len(n)] += n
    for d, g in echo:
        i = int(d * R)
        x[i:] += g * x[:-i].copy()
    x *= .6 / np.abs(x).max()
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(R), '-ac', '1', '-i', '-', '-c:a', 'aac', '-b:a', '48k', '-map_metadata', '-1', '-fflags', '+bitexact', str(OUT / f'{name}.m4a')], input=x.astype(np.float32).tobytes(), check=True)


song('owl', [(0, note(.34, 372, 352)), (.55, note(.72, 356, 322, 4, soft=.1))], 1.7, ((.09, .22), (.21, .12)))
chirp = lambda a, b, l=.07: note(l, a, b, parts=((1, 1), (2, .08)), soft=.012)
song('sparrow', [(0, chirp(3300, 4700)), (.13, chirp(4600, 3500)), (.3, chirp(3400, 4900)), (.42, chirp(4700, 3300, .09))], .8, ((.05, .15),))
