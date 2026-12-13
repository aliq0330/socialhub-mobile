#!/usr/bin/env python3
"""Makes the nitro sound of SocialHub Racing (our own: filtered noise, no third-party material).

A 1.4 s seamless loop: band-limited rushing noise with a slow flutter over a low roar; the last 0.2 s are cross-faded into the start.
Deterministic (fixed seed). Usage:
  python3 -I tools/racing/make_nitro_sound.py /tmp/nitro.wav
  ffmpeg -i /tmp/nitro.wav -ac 1 -c:a aac -b:a 48k src/features/games/games/racing/assets/sounds/nitro.m4a
Requires numpy.
"""
import sys
import wave

import numpy as np


def lowpass(sig, a):
    y = np.empty_like(sig)
    acc = 0.0
    for i, v in enumerate(sig):
        acc += a * (v - acc)
        y[i] = acc
    return y


def main():
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    sr = 44100
    n = int(sr * 1.6)
    rng = np.random.default_rng(7)
    x = rng.standard_normal(n + sr)
    band = (lowpass(x, 0.35) - lowpass(x, 0.02))[sr:]  # crude band-pass; the first second is filter warm-up
    t = np.arange(n) / sr
    flutter = 1 + 0.25 * np.sin(2 * np.pi * 11 * t) * np.sin(2 * np.pi * 0.625 * t) ** 2
    roar = lowpass(rng.standard_normal(n + sr), 0.01)[sr:] * 3
    sig = band * flutter + roar
    f = int(0.2 * sr)
    w = np.linspace(0, 1, f)
    sig[:f] = sig[:f] * w + sig[-f:] * (1 - w)
    sig = sig[:-f]
    sig = sig / np.max(np.abs(sig)) * 0.8
    with wave.open(sys.argv[1], 'wb') as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(sr)
        out.writeframes((sig * 32767).astype('<i2').tobytes())


if __name__ == '__main__':
    main()
