"""Race sounds: engine layers, electric motor, tyres, wind, nitro, gear shift and crash.

python3 -I tools/racing/make_sounds.py <dir with loop_0.wav .. loop_5_0.wav> <out dir>     (needs ffmpeg for the .m4a files)
The loops are recordings of a real engine (OpenGameArt "racing car engine sound loops" by domasx2, CC0). An engine layer is that recording at the layer's
revs plus modelled firing pulses through a fixed set of exhaust resonances, so the pitch rises but the body of the car does not
shrink. Every loop is made and filtered in a circle (whole number of engine cycles, FFT filters): its end runs into its start.
"""
import sys, wave, subprocess, os
import numpy as np
SRC, OUT = sys.argv[1:3]
R = 44100
rng = np.random.default_rng(7)

def load(n):
    w = wave.open(f'{SRC}/{n}.wav'); a = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(float) / 32768
    return a[::w.getnchannels()] - a.mean()
def shape(a, fn):
    F = np.fft.rfft(a); f = np.fft.rfftfreq(len(a), 1 / R); return np.fft.irfft(F * fn(np.maximum(f, 1e-3)), len(a))
lp = lambda fc, o=2: lambda f: 1 / np.sqrt(1 + (f / fc) ** (2 * o))
hp = lambda fc, o=2: lambda f: 1 / np.sqrt(1 + (fc / f) ** (2 * o))
peak = lambda fc, q, g: lambda f: 1 + (g - 1) / (1 + (q * (f / fc - fc / f)) ** 2)
def chain(*fs):
    return lambda f: np.prod([g(f) for g in fs], axis=0)
noise = lambda n: rng.standard_normal(n)
norm = lambda a, p=.9: a / (np.abs(a).max() + 1e-9) * p
rms = lambda a: np.sqrt((a * a).mean()) + 1e-12
def slow(n, hz):   # smooth random curve around 0, circular
    return norm(shape(noise(n), lp(hz, 3)), 1)
def save(name, a, kb=96):
    a = np.clip(a, -1, 1); p = f'{OUT}/{name}.wav'
    w = wave.open(p, 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(R); w.writeframes((a * 32000).astype(np.int16).tobytes()); w.close()
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', p, '-c:a', 'aac', '-b:a', f'{kb}k', '-movflags', '+faststart', f'{OUT}/{name}.m4a'], check=True)
    print(name, round(len(a) / R, 2), 's rms', round(rms(a), 3), os.path.getsize(f'{OUT}/{name}.m4a') // 1024, 'KB')

def repeat_to(a, ratio, n):
    """The recorded loop played `ratio` times faster, going round for n samples and closing on itself."""
    k = max(1, round(n * ratio / len(a))); ph = np.arange(n) / n * k * len(a) % len(a)
    i = ph.astype(int); t = ph - i; return a[i] * (1 - t) + a[(i + 1) % len(a)] * t

def engine(name, fire, sample, base, roar, seconds=6.0, cyl=6):
    n = int(R * seconds); cycles = round(fire / cyl * seconds)            # one cycle = every cylinder fires once
    wob = slow(n, 3) * .0022 * seconds * fire / cyl * .2                    # tiny drift of the revs
    ph = (np.arange(n) / n * cycles + wob) * cyl                            # in firings
    k = np.floor(ph).astype(int) % cyl; x = ph % 1
    amp = 1 + .22 * rng.standard_normal(cyl)[k]
    pulse = amp * (np.exp(-x * 7) - .55 * np.exp(-((x - .33) / .12) ** 2)) * (1 - np.exp(-x * 60))
    burn = noise(n) * np.exp(-x * 5) * (1 - np.exp(-x * 40)) * amp
    body = chain(peak(95, 2.2, 2.6), peak(210, 2.5, 2.3), peak(430, 3, 2.0), peak(980, 2.2, 1.7 + roar), peak(2300, 1.8, 1.2 + roar * .8), lp(3600 + 2600 * roar, 2), hp(38, 2))
    p = shape(pulse - pulse.mean(), body); b = shape(burn, chain(body, hp(180, 1)))
    s = shape(repeat_to(load(sample), fire / base, n), chain(lp(5200, 2), hp(45, 2), peak(210, 2, 1.5)))
    mix = p / rms(p) * .62 + b / rms(b) * (.2 + .16 * roar) + s / rms(s) * .5
    mix = np.tanh(mix * (.75 + .5 * roar)); mix *= 1 + .05 * slow(n, 5)
    mix = shape(mix, chain(lp(8500, 2), hp(34, 2)))
    save(name, norm(mix / rms(mix) * .2, .9) * (.2 / rms(norm(mix)) if rms(norm(mix)) > .28 else 1))

# Firing rate of each layer (Hz): audio/mix.ts ENGINE_LAYERS.
engine('engine_idle', 34, 'loop_0', 42.8, .0)
engine('engine_low', 78, 'loop_1_0', 60, .25)
engine('engine_mid', 138, 'loop_4_0', 73, .6)
engine('engine_high', 215, 'loop_5_0', 76.4, 1.0)

n = R * 6
def tone(hz, depth=.0):
    k = round(hz * 6); return np.sin(2 * np.pi * (np.arange(n) / n * k + depth * slow(n, 4)))
ev = sum(a * tone(h, .25) for h, a in ((180, .5), (362, .34), (905, .30), (1810, .17), (2715, .07), (724, .12))) * (1 + .1 * slow(n, 7))
ev += shape(noise(n), chain(peak(900, 4, 5), lp(4000), hp(120))) * .10
save('motor_ev', norm(np.tanh(ev * .8), .55))

# Tyres: a few unstable squeal notes over rubbing noise.
sk = np.zeros(n)
for hz, a in ((610, .5), (742, .8), (905, .6), (1180, .35), (1484, .35), (2230, .14)):
    k = round(hz * 6); am = np.clip(.55 + .6 * slow(n, 6), 0, None)
    sk += a * am * np.sin(2 * np.pi * (np.arange(n) / n * k) + 9 * slow(n, 5) + 1.4 * slow(n, 45))
rub = shape(noise(n), chain(peak(850, 1.2, 4), hp(260), lp(4200))); rub *= 1 + .5 * slow(n, 14)
save('skid', norm(np.tanh(sk * .5 + rub / rms(rub) * .30), .7))

w = shape(noise(n), chain(lambda f: (120 / (f + 120)) ** .9, peak(420, .8, 2.2), hp(70), lp(5200))); w *= 1 + .22 * slow(n, 2.5)
save('wind', norm(w, .7), 64)

# Nitro: burner roar with a pressure hiss on top, and its ignition.
def burner(m):
    lo = shape(noise(m), chain(peak(70, 1.5, 6), lp(260, 2), hp(35))); mid = shape(noise(m), chain(peak(520, 1, 3), hp(200), lp(2400))); hi = shape(noise(m), chain(hp(3200, 2), lp(9500)))
    crackle = np.abs(slow(m, 40)) ** 1.6
    return lo / rms(lo) * .5 * (1 + .5 * slow(m, 11)) + mid / rms(mid) * .42 * (.6 + crackle) + hi / rms(hi) * .16
save('nitro', norm(np.tanh(burner(n) * .9), .75))
m = int(R * 1.1); t = np.arange(m) / R
boom = np.sin(2 * np.pi * (95 * t - 38 * t * t)) * np.exp(-t * 5.5); whoosh = burner(m) * (1 - np.exp(-t * 30)) * np.exp(-t * 3.2)
sweep = shape(noise(m), chain(hp(1500), lp(8000))) * np.exp(-((t - .09) / .07) ** 2)
save('nitro_start', norm(np.tanh(boom * 1.3 + whoosh * .8 + sweep * .5) * np.minimum(1, (1.1 - t) * 6), .9))

# Upshift: a short gas cut, a pop from the exhaust and the turbo's sigh.
m = int(R * .55); t = np.arange(m) / R
pop = shape(noise(m) * (np.exp(-t * 45) + .55 * np.exp(-np.clip(t - .07, 0, None) * 60) * (t > .07)), chain(peak(160, 1.2, 5), peak(620, 1.5, 2.5), lp(3000), hp(60)))
sigh = shape(noise(m), chain(peak(2600, 1.5, 3), hp(1300), lp(7500))) * np.exp(-((t - .13) / .10) ** 2) * (1 + .35 * np.sin(2 * np.pi * 27 * t))
save('shift', norm(pop / rms(pop) * .6 + sigh / rms(sigh) * .22, .85) * np.minimum(1, (.55 - t) * 12))

# Crash: body thud, sheet metal, glass and gravel.
m = int(R * 1.0); t = np.arange(m) / R
thud = np.sin(2 * np.pi * (78 * t - 40 * t * t)) * np.exp(-t * 11) + shape(noise(m) * np.exp(-t * 38), lp(420)) * 9
metal = sum(np.sin(2 * np.pi * f * t + rng.random() * 6) * np.exp(-t * d) * a for f, d, a in ((317, 14, .5), (468, 17, .5), (731, 20, .42), (1093, 24, .32), (1689, 28, .25), (2517, 34, .16)))
crunch = shape(noise(m), chain(peak(1500, 1, 3), hp(400), lp(7000))) * (np.exp(-t * 16) + .3 * (np.abs(slow(m, 60)) ** 2) * np.exp(-t * 5))
save('impact', norm(np.tanh(thud * 1.2 + metal * .55 + crunch / rms(crunch[:R // 8]) * .5), .95) * np.minimum(1, (1 - t) * 8))
