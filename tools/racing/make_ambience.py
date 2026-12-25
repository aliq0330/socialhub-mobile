"""Sounds of the six racing worlds and their weather: city, future city, coast, forest, canyon, desert, waterfall, rain, thunder, tunnel.

python3 -I tools/racing/make_ambience.py <out dir>     (needs ffmpeg)
Pure synthesis with a fixed seed, no recordings. Loops are made and filtered in a circle, so the end runs into the start.
"""
import os, subprocess, sys, wave
import numpy as np
OUT = sys.argv[1]
R = 32000
S = 14                       # seconds of a loop
N = R * S
rng = np.random.default_rng(11)
F = np.fft.rfftfreq(N, 1 / R)

def shape(a, fn):
    f = np.fft.rfftfreq(len(a), 1 / R)
    return np.fft.irfft(np.fft.rfft(a) * fn(np.maximum(f, 1e-3)), len(a))
lp = lambda fc, o=2: lambda f: 1 / np.sqrt(1 + (f / fc) ** (2 * o))
hp = lambda fc, o=2: lambda f: 1 / np.sqrt(1 + (fc / f) ** (2 * o))
peak = lambda fc, q, g: lambda f: 1 + (g - 1) / (1 + (q * (f / fc - fc / f)) ** 2)
chain = lambda *fs: lambda f: np.prod([g(f) for g in fs], axis=0)
noise = lambda n=N: rng.standard_normal(n)
rms = lambda a: np.sqrt((a * a).mean()) + 1e-12
unit = lambda a: a / rms(a)
def slow(hz, n=N):
    a = shape(noise(n), lp(hz, 3))
    return a / np.abs(a).max()
pink = lambda f: 1 / np.sqrt(f + 20)
def put(track, sound, at, k=1.0):
    np.add.at(track, (int(at * R) + np.arange(len(sound))) % len(track), sound * k)
def save(name, a, level=.12, kb=72):
    a = np.tanh(unit(a) * level * 1.15) / 1.15
    p = f'{OUT}/{name}.wav'
    w = wave.open(p, 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(R); w.writeframes((a * 32000).astype(np.int16).tobytes()); w.close()
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', p, '-c:a', 'aac', '-b:a', f'{kb}k', '-movflags', '+faststart', f'{OUT}/{name}.m4a'], check=True)
    os.remove(p)
    print(name, round(len(a) / R, 2), 's', os.path.getsize(f'{OUT}/{name}.m4a') // 1024, 'KB')

def tone(freq, seconds, attack=.01, decay=6.0):
    t = np.arange(int(R * seconds)) / R
    f = freq(t) if callable(freq) else np.full(len(t), float(freq))
    return np.sin(2 * np.pi * np.cumsum(f) / R) * np.minimum(1, t / attack) * np.exp(-t * decay) * np.minimum(1, (seconds - t) / .02)
def gust(low, centre, high, depth=.55, hz=.35):
    """Wind: noise whose colour and loudness wander."""
    a, b = unit(shape(noise(), chain(pink, hp(low), lp(centre)))), unit(shape(noise(), chain(pink, peak(centre, 1.6, 5), hp(low * 2), lp(high))))
    g = .5 + .5 * slow(hz)
    return a * (1 - depth * .5 + depth * g) + b * g ** 2 * 1.1

# ---------------------------------------------------------------- worlds
city = unit(shape(noise(), chain(pink, peak(110, 1, 2), hp(45), lp(900)))) * (1 + .3 * slow(.5)) + .22 * unit(shape(noise(), chain(hp(700), lp(4200)))) * (.6 + .4 * slow(.8))
for at, f, k in ((1.6, 415, .5), (1.95, 415, .4), (6.4, 349, .35), (10.8, 466, .3)):      # far horns, two notes each
    h = sum(a * tone(x, .32, .02, 2.2) for x, a in ((f, 1), (f * 1.26, .8), (f * 2, .3), (f * 2.52, .22)))
    put(city, shape(np.pad(h, (0, R)), lp(1300, 2)), at, k)
for at in (3.2, 8.7, 12.4):                                                              # a car going by
    n = int(R * 2.6); t = np.linspace(-1, 1, n)
    put(city, unit(shape(noise(n), chain(peak(420, .8, 3), hp(90), lp(2200)))) * np.exp(-(t / .42) ** 2) * np.cos(t * np.pi / 2), at, .8)
save('amb_city', city, .13)

hum = sum(a * np.sin(2 * np.pi * round(f * S) / S * np.arange(N) / R + 2 * slow(.4)) for f, a in ((55, 1), (82.5, .6), (110, .5), (165, .28), (220.5, .16), (331, .1)))
neo = unit(hum) * (.75 + .25 * slow(.3)) + .55 * unit(shape(noise(), chain(pink, hp(60), lp(700)))) + .1 * unit(shape(noise(), chain(peak(2600, 4, 8), hp(1500), lp(5200)))) * (.5 + .5 * slow(2))
for at, a, b in ((2.0, 210, 520), (6.8, 640, 240), (11.1, 260, 700)):                       # something flies past
    n = int(R * 2.2); t = np.arange(n) / R; x = t / 2.2
    s = np.sin(2 * np.pi * np.cumsum(a + (b - a) * x) / R) + .5 * np.sin(2 * np.pi * np.cumsum((a + (b - a) * x) * 1.5) / R) + 1.2 * unit(shape(noise(n), chain(peak(900, 1, 4), hp(300), lp(3000))))
    put(neo, s * np.sin(np.pi * x) ** 2, at, .42)
for at, f in ((4.3, 1318), (4.48, 1760), (9.5, 1568), (9.68, 1174)):
    put(neo, tone(f, .6, .004, 7), at, .16)
save('amb_neo', neo, .13)

t = np.arange(N) / R
sea = np.zeros(N)
for at, size in ((0, 1), (4.4, .8), (8.9, 1.1)):                                          # three waves: rise, break, run back
    n = int(R * 6); x = np.arange(n) / R
    env = np.where(x < 2.2, (x / 2.2) ** 2.4, np.exp(-(x - 2.2) * .95)) * np.minimum(1, (6 - x) * 2)
    low, high = unit(shape(noise(n), chain(pink, hp(70), lp(700)))), unit(shape(noise(n), chain(hp(900), lp(7000))))
    put(sea, low * env + high * np.where(x < 2, 0, np.minimum(1, (x - 2) * 4)) * np.exp(-np.clip(x - 2.2, 0, None) * .8) * np.minimum(1, (6 - x) * 2) * .7, at, size)
sea += .3 * unit(shape(noise(), chain(pink, hp(80), lp(2500)))) + .25 * gust(60, 380, 1600)
for at in (2.7, 3.15, 3.55, 9.9, 10.3):                                                   # gulls
    put(sea, tone(lambda u: 1500 + 700 * np.exp(-((u - .1) / .07) ** 2) - 900 * u, .38, .03, 4) + .5 * tone(lambda u: 3000 + 1400 * np.exp(-((u - .1) / .07) ** 2) - 1800 * u, .38, .03, 5), at, .5)
save('amb_coast', sea, .13)

wood = .8 * gust(90, 520, 4200, .5, .5) + .22 * unit(shape(noise(), chain(hp(2500), lp(9000)))) * (.4 + .6 * np.abs(slow(1.2)))
birds = np.zeros(N)
for _ in range(26):                                                                    # four kinds of birds, near and far
    kind, at, k = rng.integers(4), rng.random() * S, .12 + .5 * rng.random() ** 2
    base = (2700, 3600, 4300, 2100)[kind] * (.95 + .1 * rng.random())
    for j in range(rng.integers(2, 7)):
        d = (.09, .06, .05, .22)[kind]
        up = (900, -1300, 1800, 260)[kind]
        put(birds, tone(lambda u: base + up * u / d + 180 * np.sin(2 * np.pi * 38 * u) * (kind == 3), d, .008, 9), at + j * (.17, .11, .085, .36)[kind], k)
save('amb_forest', wood + birds * 1.5 + shape(birds, lp(2600)) * .5, .12)

canyon = gust(45, 260, 1500, .8, .3) + .5 * unit(shape(noise(), chain(peak(610, 7, 14), hp(300), lp(1200)))) * np.clip(slow(.4), 0, 1) ** 1.5 * 2
for at in (3.0, 10.2):                                                                 # a hawk and its echoes
    cry = tone(lambda u: 2700 - 900 * u + 60 * np.sin(2 * np.pi * 30 * u), .8, .05, 2.4)
    for k, late in ((1, 0), (.4, .42), (.2, .86)):
        put(canyon, shape(np.pad(cry, (0, 800)), lp(3800 * k ** .4)), at + late, .55 * k)
save('amb_canyon', canyon, .13)

sand = unit(shape(noise(), chain(hp(2600), lp(9000)))) * np.clip(.25 + slow(.6), 0, 1) ** 1.4
desert = gust(40, 210, 1100, .75, .25) + .32 * sand
save('amb_desert', desert, .12)

# ---------------------------------------------------------------- water, weather, tunnel
fall = unit(shape(noise(), chain(pink, peak(160, .8, 2.2), hp(50), lp(5200)))) * (1 + .08 * slow(6)) + .5 * unit(shape(noise(), chain(hp(1400), lp(8000)))) * (1 + .15 * slow(9))
save('waterfall', fall, .16)
rain = unit(shape(noise(), chain(hp(900), peak(4200, .7, 2), lp(10500)))) + .45 * unit(shape(noise(), chain(pink, hp(150), lp(1200))))
drops = np.zeros(N)
for _ in range(900):
    put(drops, tone(900 + 3200 * rng.random(), .018, .001, 220), rng.random() * S, rng.random() ** 3)
save('rain', rain + drops * 2.2, .13)
hollow = unit(shape(noise(), chain(pink, peak(88, 5, 7), peak(176, 6, 5), peak(265, 6, 3.5), hp(40), lp(1500)))) * (1 + .15 * slow(1.5)) + .16 * unit(shape(noise(), chain(peak(950, 2, 4), hp(500), lp(3000))))
save('tunnel', hollow, .17)

n = R * 6; x = np.arange(n) / R
crack = unit(shape(noise(n), chain(hp(180), lp(3800)))) * np.exp(-x * 7) * np.minimum(1, x * 90)
roll = unit(shape(noise(n), chain(pink, peak(62, 1.4, 5), hp(28), lp(240)))) * np.exp(-x * .8) * np.minimum(1, x * 9) * (1 + .7 * shape(noise(n), lp(5, 3)) / .01 * 0 + .6 * slow(3.5, n))
save('thunder', (crack * .7 + roll * 1.6) * np.minimum(1, (6 - x) * .8), .2)
