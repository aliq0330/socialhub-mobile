"""The arcade games' sound effects, made by synth.py. Usage: python3 tools/games/effects.py [name ...] -> assets/games/audio/fx_<name>.m4a"""
import pathlib
import sys

from synth import *  # noqa: F403

OUT = pathlib.Path(__file__).resolve().parents[2] / 'assets/games/audio'


def fade(x, a=0.002, r=0.03):
    n = len(x)
    e = np.ones(n)
    k = max(1, int(a * SR)); e[:k] = np.linspace(0, 1, k)
    k = max(1, int(r * SR)); e[-k:] *= np.linspace(1, 0, k)
    return x * e


def mix(*parts):
    """(signal, seconds) pairs."""
    n = max(int(at * SR) + len(x) for x, at in parts)
    out = np.zeros(n)
    for x, at in parts:
        i = int(at * SR)
        out[i:i + len(x)] += x
    return out


def room(x, wet=0.25, decay=0.7):
    L = int(decay * SR)
    ir = np.random.default_rng(3).normal(0, 1, L) * np.exp(-np.arange(L) / SR * 6.9 / decay)
    ir /= np.sqrt((ir ** 2).sum())
    n = len(x) + L
    return np.append(x, np.zeros(L)) + lowpass(np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(ir, n), n), 5000) * wet


def tap(): return fade(woodblock(0.7, 1250)[:3000])
def tick(): return fade(woodblock(0.5, 2100)[:2400])
def turn(): return room(mix((mallet('E5', .2, .6, False)[:22000], 0), (mallet('B5', .2, .7, False)[:26000], .09)), .2)
def swap(): t = t_(.16); return fade(bandpass(noise(.16), 800, 5000) * np.sin(np.pi * t / .16) ** 1.5 * .5)


def place():
    """A wooden piece set down on a wooden board."""
    t = t_(.22)
    return room(fade(np.sin(2 * np.pi * 210 * t) * np.exp(-t * 34) + .7 * np.sin(2 * np.pi * 535 * t) * np.exp(-t * 55) + bandpass(noise(.22), 1200, 5000) * np.exp(-t * 120) * .8), .15, .3)


def slide():
    t = t_(.3)
    return fade(bandpass(noise(.3), 500, 2600) * np.sin(np.pi * t / .3) * (1 + .4 * np.sin(2 * np.pi * 47 * t)) * .5)


def dice():
    """Two dice tumbling over wood until they lie still."""
    parts = []
    at, gap = 0.0, .045
    g = np.random.default_rng(5)
    while at < .95:
        f = g.uniform(1500, 3300)
        t = t_(.05)
        v = (1 - at) ** 1.1 + .15
        parts.append(((np.sin(2 * np.pi * f * t) * np.exp(-t * 130) + .5 * np.sin(2 * np.pi * 330 * t) * np.exp(-t * 90) + highpass(noise(.05), 2500) * np.exp(-t * 170) * .6) * v * .7, at))
        at += gap * g.uniform(.7, 1.4)
        gap *= 1.13
    return room(mix(*parts), .15, .3)


def capture():
    """A pawn is thrown out."""
    t = t_(.4)
    f = 700 * np.exp(-t * 5) + 90
    return room(fade(mix((np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 6) * .8, .02), (place()[:9000], 0))), .2)


def home(): return room(mix(*[(mallet(n, .2, .8, False)[:40000], i * .075) for i, n in enumerate(['G5', 'B5', 'D6', 'G6'])]), .3)
def good(): return room(mix((mallet('C6', .2, .8, False)[:30000], 0), (mallet('G6', .2, .8, False)[:40000], .08)), .25)
def bad(): t = t_(.34); return fade((np.sign(np.sin(2 * np.pi * 150 * t)) * .25 + np.sin(2 * np.pi * 112 * t) * .5) * np.exp(-t * 7))


def win():
    p = [(brass(n, d, .9), at) for n, d, at in [('C5', .13, 0), ('C5', .13, .15), ('C5', .13, .3), ('E5', .3, .45), ('G5', .13, .78), ('C6', .9, .93), ('G5', .9, .93), ('E5', .9, .93)]]
    p += [(mallet(n, .2, .5, False), .95 + i * .06) for i, n in enumerate(['C6', 'E6', 'G6', 'C7'])] + [(kick(.8), .93), (snare(.5), .93)]
    return room(mix(*p), .35, 1.3)


def lose(): return room(mix(*[(bow(n, d, .8), at) for n, d, at in [('G4', .28, 0), ('F#4', .28, .32), ('F4', .28, .64), ('E4', .9, .96)]]), .35, 1)


def cannon():
    t = t_(.9)
    return room(fade(np.tanh((np.sin(2 * np.pi * np.cumsum(38 + 90 * np.exp(-t * 18)) / SR) * np.exp(-t * 5) * 1.4 + lowpass(noise(.9), 900) * np.exp(-t * 9) * 1.6) * 1.4) * .8), .35, 1.2)


def splash():
    t = t_(.95)
    drops = mix(*[(np.sin(2 * np.pi * np.cumsum(f * (1 + 1.4 * t_(.07) / .07)) / SR) * np.exp(-t_(.07) * 45) * .22, at) for f, at in [(700, .25), (950, .33), (620, .42), (1200, .5), (820, .62), (1050, .74)]])
    body = bandpass(noise(.95), 350, 4500) * np.exp(-t * 5.5) * np.minimum(1, t / .018) + lowpass(noise(.95), 260) * np.exp(-t * 9) * 1.6
    return room(fade(mix((body * .7, 0), (drops, 0))), .2)


def boom():
    t = t_(1.3)
    x = np.sin(2 * np.pi * np.cumsum(32 + 110 * np.exp(-t * 14)) / SR) * np.exp(-t * 3.6) * 1.5 + lowpass(noise(1.3), 1500) * np.exp(-t * 5) * 1.5 + bandpass(noise(1.3), 2000, 7000) * np.exp(-t * 16) * .8
    crackle = highpass(noise(1.3), 3000) * (RNG.random(len(t)) > .9985) * np.exp(-t * 2)
    return room(fade(np.tanh(x * 1.5) * .85 + lowpass(np.repeat(crackle[::20], 20)[:len(t)] * 3, 6000) * .4), .35, 1.5)


def sink():
    t = t_(2.0)
    groan = np.sin(2 * np.pi * np.cumsum(95 - 32 * t + 6 * np.sin(2 * np.pi * 3.1 * t)) / SR) * np.exp(-t * 1.3) * .5
    groan += bandpass(noise(2.0), 180, 700) * np.exp(-t * 1.6) * .6
    bubbles = mix(*[(np.sin(2 * np.pi * np.cumsum(f * (1 + t_(.09) * 9)) / SR) * np.sin(np.pi * t_(.09) / .09) * .3, at) for f, at in zip(np.random.default_rng(2).uniform(260, 620, 22), np.sort(np.random.default_rng(4).uniform(.4, 1.85, 22)))])
    return room(fade(mix((groan, 0), (bubbles, 0), (boom()[:30000] * .8, 0))), .3, 1.2)


def sonar():
    t = t_(1.5)
    return room(fade(np.sin(2 * np.pi * 1240 * t) * np.exp(-t * 4.2) * .6), .8, 1.6)


def pen():
    t = t_(.13)
    return fade(bandpass(noise(.13), 2600, 7500) * (np.sin(2 * np.pi * 9 * t) ** 2) * .5)


def stamp():
    t = t_(.3)
    return room(fade(np.sin(2 * np.pi * 95 * t) * np.exp(-t * 22) + lowpass(noise(.3), 1800) * np.exp(-t * 45)), .15, .3)


def schoolbell():
    t = t_(1.5)
    hits = sum(np.where(t >= k * .062, np.exp(-(t - k * .062) * 30), 0) for k in range(15))
    x = sum(a * np.sin(2 * np.pi * f * t) for f, a in ((1950, .5), (2480, .4), (3320, .3), (5100, .15)))
    return room(fade(x * (hits * .6 + .15 * np.exp(-t * 2)) * np.minimum(1, (1.5 - t) / .5) * .5, r=.2), .3)


def spin():
    """A letter wheel clicking to a stop."""
    parts, at, gap = [], 0.0, .035
    while at < 1.25:
        parts.append((woodblock(.6, 1500)[:2600], at))
        at += gap
        gap *= 1.12
    return mix(*parts, (mallet('C6', .3, .8, False)[:40000], at))


def check():
    """The king is attacked."""
    return room(mix((bell('A5', .3, .9)[:30000], 0), (bell('F5', .3, .9)[:42000], .11)), .35, .9)


def card():
    """A card snapped onto felt."""
    t = t_(.14)
    return room(fade(bandpass(noise(.14), 1500, 8000) * np.exp(-t * 60) * .8 + lowpass(noise(.14), 420) * np.exp(-t * 42) * 1.3), .1, .25)


def shuffle():
    """Riffle, bridge, square up."""
    g = np.random.default_rng(9)
    parts = [(bandpass(noise(.022), 1800, 8500) * np.exp(-t_(.022) * 150) * g.uniform(.35, .8), .02 + i * .0165 + g.uniform(0, .006)) for i in range(34)]
    parts += [(bandpass(noise(.016), 2500, 9000) * np.exp(-t_(.016) * 190) * .5, .72 + i * .011) for i in range(22)]
    return room(mix(*parts, (card()[:5000] * .8, 1.02)), .12, .3)


def checker():
    """A tavla man slapped down."""
    t = t_(.2)
    return room(fade(np.sin(2 * np.pi * 330 * t) * np.exp(-t * 48) * .8 + np.sin(2 * np.pi * 910 * t) * np.exp(-t * 80) * .7 + np.sin(2 * np.pi * 1730 * t) * np.exp(-t * 120) * .4 + highpass(noise(.2), 3000) * np.exp(-t * 210) * .8), .18, .3)


def pistihit():
    """Pişti: a slap and three rising bells."""
    return room(mix((card()[:6000] * 1.3, 0), *[(bell(n, .2, .8)[:36000], .06 + i * .07) for i, n in enumerate(['D6', 'F#6', 'A6'])], (clap(.8), .02)), .3, .8)


def trick():
    """Four cards swept off the table."""
    t = t_(.34)
    return fade(bandpass(noise(.34), 900, 5200) * np.sin(np.pi * t / .34) ** 2 * (1 + .5 * np.sin(2 * np.pi * 26 * t)) * .5)


def howl():
    """Night falls: a wolf far away."""
    d = 2.1
    t = t_(d)
    f = 330 + 260 * np.clip(t / .5, 0, 1) ** .7 - 170 * np.clip((t - 1.2) / .9, 0, 1) ** 1.6 + 7 * np.sin(2 * np.pi * 5.2 * t) * np.clip(t - .5, 0, 1)
    ph = 2 * np.pi * np.cumsum(f) / SR
    e = np.clip(t / .25, 0, 1) * np.clip((d - t) / .7, 0, 1)
    return room(fade((np.sin(ph) + .28 * np.sin(2 * ph) + .1 * np.sin(3 * ph)) * e * .32 + bandpass(noise(d), 300, 900) * e * .05), 1.1, 1.8)


def rooster():
    """Morning: cock-a-doodle-doo in four blasts."""
    out = []
    for at, d, a, b in ((0, .13, 620, 780), (.17, .12, 800, 760), (.32, .2, 760, 980), (.56, .75, 1050, 640)):
        t = t_(d)
        ph = 2 * np.pi * np.cumsum(np.linspace(a, b, len(t)) + 16 * np.sin(2 * np.pi * 27 * t)) / SR
        e = np.sin(np.pi * np.clip(t / d, 0, 1)) ** .5
        out.append((fade(sum(np.sin(k * ph) / k ** .8 for k in range(1, 8)) * e * .16, .01, .05), at))
    return room(mix(*out), .4, .8)


def bite():
    """Bad news at dawn: a low stab of strings and a heavy door."""
    return room(mix(*[(bow(n, 1.1, .8)[:52000] * .6, i * .012) for i, n in enumerate(['B1', 'F2', 'C3', 'F#3'])], (kick(1.0, 90, 34, .6), 0)), .7, 1.6)


def gavel():
    """The village has decided: three knocks."""
    return room(mix(*[(mix((woodblock(1.0, 420)[:9000], 0), (kick(.6, 160, 70, .12), 0)), i * .19) for i in range(3)]), .35, .6)


def bubble():
    """Somebody says something."""
    t = t_(.12)
    return fade(np.sin(2 * np.pi * np.cumsum(420 + 900 * (t / .12) ** 2) / SR) * np.exp(-t * 14) * .5)


def draw():
    """A felt pen touching paper."""
    t = t_(.11)
    return fade(bandpass(noise(.11), 1400, 5200) * np.sin(np.pi * t / .11) * .34)


def guessed():
    """Found it: a quick bright run upwards."""
    return room(mix(*[(mallet(n, .25, .8, False)[:26000], i * .06) for i, n in enumerate(['G5', 'B5', 'D6', 'G6'])]), .25, .6)


def close():
    """So close."""
    return room(mix((mallet('E5', .2, .6)[:16000], 0), (mallet('F5', .2, .6)[:16000], .1)), .2, .4)


def ring(d, *parts):
    """Struck body: (frequency, strength, how fast it dies)."""
    t = t_(d)
    return sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t * k) for f, a, k in parts)


def cue():
    """Leather on ivory: the stroke."""
    return room(fade(ring(.16, (880, .55, 60), (1720, .5, 95), (310, .6, 42)) + highpass(noise(.16), 2500) * np.exp(-t_(.16) * 230) * .5), .16, .3)


def click():
    """Two balls meet."""
    return room(fade(ring(.1, (2350, .9, 95), (4100, .55, 140), (6300, .25, 190), (1150, .25, 80)), .0006, .02), .14, .28)


def rail():
    """A ball in the cushion."""
    return room(fade(ring(.18, (128, 1.1, 30), (236, .5, 42), (520, .16, 60)) + lowpass(noise(.18), 700) * np.exp(-t_(.18) * 60) * .8), .12, .3)


def pot():
    """Down it goes: leather, a drop and a roll in the gutter."""
    t = t_(.42)
    roll = bandpass(noise(.42), 180, 900) * np.sin(np.pi * t / .42) ** 1.5 * (1 + .6 * np.sin(2 * np.pi * 17 * t)) * .45
    return room(mix((fade(ring(.22, (150, 1.1, 20), (420, .5, 34), (980, .2, 60))), 0), (fade(ring(.12, (210, .8, 34), (760, .3, 60))), .1), (fade(roll), .16)), .22, .4)


def chalk():
    """Blue chalk on the tip."""
    parts = [(bandpass(noise(.07), 2200, 6500) * np.sin(np.pi * t_(.07) / .07) * a, at) for at, a in ((0, .35), (.1, .5), (.2, .4))]
    return fade(mix(*parts))


def putt():
    """Putter on ball."""
    return room(fade(ring(.12, (1480, .7, 70), (2900, .35, 120), (520, .5, 55)) + highpass(noise(.12), 3000) * np.exp(-t_(.12) * 260) * .35), .1, .25)


def cup():
    """The ball rattles down into the cup."""
    hit = lambda a, f: fade(ring(.12, (f, .8 * a, 48), (f * 2.3, .4 * a, 80), (170, .6 * a, 36)))
    return room(mix((hit(1, 620), 0), (hit(.75, 700), .09), (hit(.55, 760), .155), (hit(.35, 810), .2), (hit(.2, 850), .23)), .25, .4)


def bump():
    """A golf ball against the boards."""
    return room(fade(ring(.12, (410, .8, 50), (930, .4, 75), (190, .5, 45))), .12, .25)


def sand():
    """Into the bunker."""
    t = t_(.3)
    return fade(bandpass(noise(.3), 900, 4200) * np.exp(-t * 14) * .7)


def bounce():
    """A basketball on the boards."""
    return room(fade(ring(.26, (92, 1.2, 17), (184, .55, 24), (610, .14, 40)) + lowpass(noise(.26), 900) * np.exp(-t_(.26) * 55) * .6), .25, .5)


def swish():
    """Nothing but net."""
    t = t_(.34)
    return room(fade(bandpass(noise(.34), 1700, 7500) * np.exp(-((t - .09) / .07) ** 2) * .8 + bandpass(noise(.34), 600, 2600) * np.exp(-((t - .18) / .06) ** 2) * .5), .25, .5)


def rim():
    """Iron."""
    return room(fade(ring(.6, (318, .7, 9), (742, .6, 11), (1190, .4, 14), (1910, .25, 20), (96, .7, 30))), .22, .6)


def board():
    """Glass."""
    return room(fade(ring(.3, (148, 1, 20), (402, .55, 28), (890, .25, 40)) + highpass(noise(.3), 2500) * np.exp(-t_(.3) * 160) * .3), .22, .5)


def throw():
    """A ball leaves the hands."""
    t = t_(.2)
    return fade(bandpass(noise(.2), 500, 2600) * np.sin(np.pi * t / .2) ** 1.6 * .5)


def buzzer():
    """Time."""
    t = t_(1.0)
    return room(fade(sum(np.sign(np.sin(2 * np.pi * f * t)) for f in (233, 311, 349)) * .16 * np.clip(t / .02, 0, 1), .01, .06), .3, .8)


def cheer():
    """The stands wake up."""
    d = 1.9
    t = t_(d)
    g = np.random.default_rng(5)
    crowd = sum(bandpass(noise(d), f, f * 1.5) * (1 + .5 * np.sin(2 * np.pi * g.uniform(2, 6) * t + g.uniform(0, 6))) for f in (420, 720, 1150, 1900))
    return fade(crowd * np.clip(t / .25, 0, 1) * np.clip((d - t) / 1.2, 0, 1) * .3, .02, .1)


def fire():
    """Three in a row: the ball catches fire."""
    t = t_(.6)
    return room(fade(lowpass(noise(.6), 1500) * np.clip(t / .12, 0, 1) * np.exp(-t * 5) * 1.5 + np.sin(2 * np.pi * np.cumsum(140 + 420 * t / .6) / SR) * np.exp(-t * 5) * .35), .25, .6)


def puck():
    """A mallet meets the puck: hard plastic."""
    return fade(ring(.12, (1950, .9, 60), (3100, .6, 80), (820, .8, 45)) + highpass(noise(.12), 3000) * np.exp(-t_(.12) * 220) * .5)


def boards():
    """The puck at the rail."""
    return room(fade(ring(.16, (620, .9, 38), (1240, .5, 50), (290, .7, 30))), .12, .3)


def horn():
    """Goal on the neon table: a horn and a falling siren."""
    t = t_(1.1)
    siren = np.sin(2 * np.pi * np.cumsum(900 + 420 * np.sign(np.sin(2 * np.pi * 7 * t))) / SR) * np.exp(-t * 1.6) * .28
    return room(fade(sum(2 * ((f * t) % 1) - 1 for f in (220, 277, 330, 440)) * .12 * np.exp(-t * 1.8) + siren, .01, .1), .35, .9)


def power():
    """Something special is picked up."""
    return room(mix(*[(lead(n, .1, .9), i * .055) for i, n in enumerate(['A4', 'C#5', 'E5', 'A5', 'C#6'])]), .3)


def ice():
    """Frozen."""
    g = np.random.default_rng(9)
    return room(mix(*[(bell(int(88 + g.integers(0, 20)), .1, .5)[:16000], float(g.uniform(0, .22))) for _ in range(9)]), .35)


def whistle():
    """The referee."""
    t = t_(.55)
    return room(fade(np.sin(2 * np.pi * np.cumsum(2300 + 160 * np.sin(2 * np.pi * 34 * t)) / SR) * .4 + bandpass(noise(.55), 1800, 3200) * .12, .012, .08), .2, .5)


def kickball():
    """A boot hits a football."""
    t = t_(.24)
    return fade(np.sin(2 * np.pi * np.cumsum(70 + 150 * np.exp(-t * 40)) / SR) * np.exp(-t * 18) + bandpass(noise(.24), 700, 3200) * np.exp(-t * 70) * .7)


def bonk():
    """A header."""
    return fade(ring(.18, (330, 1, 30), (505, .5, 38), (720, .4, 50)))


def bar():
    """The crossbar."""
    return room(fade(ring(.7, (840, .8, 7), (1310, .6, 9), (2230, .4, 12), (420, .5, 8))), .25, .7)


def jump():
    t = t_(.16)
    return fade(np.sin(2 * np.pi * np.cumsum(240 + 380 * t / .16) / SR) * np.exp(-t * 12) * .5)


def roar():
    """Goal: the whole stand."""
    d = 2.6
    t = t_(d)
    g = np.random.default_rng(12)
    crowd = sum(bandpass(noise(d), f, f * 1.6) * (1 + .4 * np.sin(2 * np.pi * g.uniform(2, 6) * t + g.uniform(0, 6))) for f in (300, 480, 760, 1150, 1800))
    return fade(crowd * np.clip(t / .12, 0, 1) * np.clip((d - t) / 1.9, 0, 1) * .4, .02, .15)


def handclap():
    """Two quick claps in a tiled hall."""
    g = np.random.default_rng(21)
    def one(v):
        d = .09
        x = np.zeros(int(d * SR))
        for off in (0, .006, .013):
            n = g.normal(0, 1, int((d - off) * SR)) * np.exp(-np.arange(int((d - off) * SR)) / SR * 75)
            x[len(x) - len(n):] += n
        return bandpass(x, 750, 4800) * v
    return room(fade(mix((one(1), 0), (one(.85), .17))), .45, .6)


def giggle():
    """Somebody cannot hold it: five short, falling syllables."""
    parts = []
    for i, f in enumerate((520, 590, 545, 490, 440)):
        d = .085
        t = t_(d)
        ph = 2 * np.pi * np.cumsum(f * (1.16 - .3 * t / d)) / SR
        voice = sum(np.sin(ph * k) / k ** .8 * np.exp(-((f * k - c) / 420) ** 2) for k in range(1, 9) for c in (850, 1750, 2900))
        breath = bandpass(noise(d), 1500, 6000) * np.exp(-t * 60) * .5
        parts.append(((voice * np.sin(np.pi * t / d) ** .7 * .5 + breath) * (1 - i * .13), i * .115))
    return room(fade(mix(*parts)), .3, .5)


def whoosh():
    t = t_(.3)
    return fade((bandpass(noise(.3), 350, 1800) * (1 - t / .3) + bandpass(noise(.3), 1200, 4200) * t / .3) * np.sin(np.pi * (t / .3) ** .6) ** 2 * .6)


def gong():
    """The big one by the door: a slow, warm bloom."""
    t = t_(3.2)
    g = np.random.default_rng(4)
    x = sum(a * np.sin(2 * np.pi * f * (1 + .004 * np.exp(-t * 3)) * t + g.uniform(0, 6)) * np.exp(-t * k) * np.minimum(1, t / r) for f, a, k, r in ((92, 1, 1.0, .004), (147, .8, 1.2, .01), (231, .7, 1.4, .03), (318, .55, 1.7, .06), (447, .4, 2.1, .1), (613, .32, 2.6, .14), (871, .2, 3.4, .18)))
    return room(fade(x * .4 + bandpass(noise(3.2), 300, 1200) * np.exp(-t * 30) * .3, .001, .4), .3, 1.2)


def lokum():
    """A sweet found: three notes of the kanun."""
    return room(fade(mix((pluck('G5', .1, .7, .95), 0), (pluck('Bb5', .1, .7, .95), .07), (pluck('D6', .2, .85, .95), .14))[:int(.9 * SR)], .001, .2), .3)


def heart():
    """Two dull beats: a hand is close."""
    def one(v):
        t = t_(.16)
        return np.sin(2 * np.pi * np.cumsum(46 + 40 * np.exp(-t * 40)) / SR) * np.exp(-t * 20) * v
    return fade(mix((one(1), 0), (one(.7), .17)))


def footstep():
    """A slipper on old boards."""
    t = t_(.12)
    return fade(np.sin(2 * np.pi * 135 * t) * np.exp(-t * 48) * .7 + np.sin(2 * np.pi * 310 * t) * np.exp(-t * 70) * .3 + bandpass(noise(.12), 700, 2600) * np.exp(-t * 85) * .35)


def seized():
    """Caught: hands close, the drum answers."""
    return room(mix((whoosh()[:int(.14 * SR)] * .8, 0), (dum(1.0), .1), (tek(.9), .24), (tek(.7), .32), (dum(1.0), .42)), .35, .6)


def lane():
    """A heavy ball rolls away over the boards; the rumble gets softer and lower with the distance."""
    d = 2.1
    t = t_(d)
    g = np.random.default_rng(12)
    x = lowpass(noise(d), 260) * 1.6 + bandpass(noise(d), 260, 700) * .5 * (1 + .6 * np.sin(2 * np.pi * np.cumsum(9 - 2 * t / d) / SR))
    for at in np.arange(.12, d - .3, .115):
        i = int(at * SR); k = t_(.05); x[i:i + len(k)] += np.sin(2 * np.pi * g.uniform(150, 190) * k) * np.exp(-k * 80) * .34 * (1 - at / d)
    thump = np.sin(2 * np.pi * np.cumsum(70 + 60 * np.exp(-t * 40)) / SR) * np.exp(-t * 16) * 1.1
    return room(fade((x * np.clip(t / .06, 0, 1) * (1 - .55 * t / d) + thump) * .5, .002, .5), .3, 1.1)


def _pin(g, v=1.0, d=.2):
    """One hollow maple pin."""
    f = g.uniform(900, 1250)
    return ring(d, (f, .8 * v, 34), (f * 1.52, .55 * v, 46), (f * 2.63, .35 * v, 70), (f * .37, .35 * v, 30)) + bandpass(noise(d), 1500, 6000) * np.exp(-t_(d) * 170) * .5 * v


def clack():
    """One pin is touched."""
    return room(fade(_pin(np.random.default_rng(3), .9)), .22, .6)


def pins():
    """The ball goes through the rack: a crack, then wood everywhere."""
    g = np.random.default_rng(9)
    parts = [(_pin(g, 1.0), .0), (_pin(g, 1.0), .012), (np.sin(2 * np.pi * 88 * t_(.3)) * np.exp(-t_(.3) * 16) * 1.1, 0)]
    parts += [(_pin(g, g.uniform(.35, .85)), float(a)) for a in np.sort(g.exponential(.17, 21))[:20]]
    return room(fade(mix(*parts), .001, .1), .34, 1.1)


def gutter():
    """The ball drops into the channel and rolls on in it."""
    d = 1.2
    t = t_(d)
    return room(fade(np.sin(2 * np.pi * 96 * t) * np.exp(-t * 14) + ring(d, (310, .4, 9), (455, .2, 13)) + bandpass(noise(d), 180, 900) * np.clip(t / .1, 0, 1) * np.exp(-t * 2.4) * .8, .001, .3), .3, .8)


def machine():
    """The rack comes down behind the lanes: a motor, and ten pins on their spots."""
    d = 1.5
    t = t_(d)
    g = np.random.default_rng(2)
    hum = lowpass(np.sign(np.sin(2 * np.pi * np.cumsum(62 + 26 * np.clip(t / .5, 0, 1)) / SR)), 420) * np.sin(np.pi * t / d) ** .6 * .26 + bandpass(noise(d), 900, 2400) * np.sin(np.pi * t / d) * .07
    return room(fade(mix((hum, 0), *[(_pin(g, .22), 1.12 + .018 * i) for i in range(8)]), .02, .1), .28, .9)


def strike():
    """All ten: a rising neon fanfare."""
    p = [(brass(n, d, .8), at) for n, d, at in [('A4', .1, 0), ('C#5', .1, .09), ('E5', .1, .18), ('A5', .7, .27), ('C#6', .7, .27), ('E6', .7, .27)]]
    p += [(bell(n, .5, .5)[:40000], .27 + .06 * i) for i, n in enumerate(['A6', 'C#7', 'E7', 'A7'])]
    return room(fade(mix(*p)[:int(1.8 * SR)], .001, .3), .35, 1.1)


def spare():
    return room(fade(mix((brass('E5', .12, .7), 0), (brass('A5', .4, .7), .13), (brass('C#6', .4, .6), .13), (bell('E6', .4, .4)[:30000], .15))[:int(1.1 * SR)], .001, .2), .3, .8)


def gust():
    """The wind takes a turn away."""
    d = .75
    t = t_(d)
    x = sum(bandpass(noise(d), f, f * 1.35) * np.exp(-((t - c) / .16) ** 2) for f, c in ((420, .18), (800, .3), (1500, .4), (900, .52)))
    return room(fade(x * .8 + np.sin(2 * np.pi * np.cumsum(500 + 500 * np.sin(np.pi * t / d)) / SR) * np.exp(-((t - .36) / .15) ** 2) * .12, .02, .2), .25, .7)


def whirl():
    """Everything turns round."""
    d = .8
    t = t_(d)
    k = .5 + .5 * np.sin(2 * np.pi * (3 * t + 6 * t * t))
    return room(fade(bandpass(noise(d), 500, 2600) * k * np.sin(np.pi * t / d) * .7 + np.sin(2 * np.pi * np.cumsum(300 + 700 * (t / d) ** 2) / SR) * k * np.sin(np.pi * t / d) * .25, .02, .1), .25, .6)


def hail():
    """Ice on a table."""
    g = np.random.default_rng(6)
    parts = []
    for at in np.sort(g.uniform(0, .6, 17)):
        f = g.uniform(2300, 4600)
        parts.append((ring(.09, (f, .5, 60), (f * 1.7, .25, 90)) + highpass(noise(.09), 4000) * np.exp(-t_(.09) * 200) * .35, float(at)))
    return room(fade(mix(*parts), .001, .05), .25, .6)


def thunder():
    """A crack close by and the long roll behind it."""
    d = 2.2
    t = t_(d)
    g = np.random.default_rng(8)
    roll = lowpass(noise(d), 170) * 2.6 * sum(a * np.exp(-((t - c) / w) ** 2) for a, c, w in ((1, .12, .16), (.7, .5, .22), (.5, .95, .3), (.3, 1.5, .3)))
    crack = highpass(noise(d), 1200) * np.exp(-t * 26) * .8 + bandpass(noise(d), 300, 1600) * np.exp(-t * 11) * (.6 + .4 * (g.uniform(0, 1, len(t)) > .4)) * .8
    return room(fade(roll + crack, .001, .5), .35, 1.4)


def last():
    """One card left, and it was said."""
    return room(fade(mix((mallet('G5', .15, .8, False)[:16000], 0), (mallet('C6', .15, .8, False)[:16000], .08), (mallet('E6', .2, .9, False)[:36000], .16), (brass('C5', .3, .6), .16), (brass('G5', .3, .6), .16))[:int(.9 * SR)], .001, .2), .3)


def caught():
    """Nobody said it: a slide down and a drum."""
    t = t_(.5)
    wah = np.sin(2 * np.pi * np.cumsum(620 * np.exp(-t * 2.4)) / SR + 1.2 * np.sin(2 * np.pi * np.cumsum(620 * np.exp(-t * 2.4)) / SR)) * np.sin(np.pi * np.clip(t / .5, 0, 1)) ** .5 * .5
    return room(fade(mix((wah, 0), (dum(1.0), .42), (tek(.8), .42)), .002, .1), .25)


def slam():
    """A big rubber stamp comes down on a poster."""
    t = t_(.42)
    return room(fade(np.sin(2 * np.pi * np.cumsum(62 + 130 * np.exp(-t * 55)) / SR) * np.exp(-t * 13) * 1.2 + bandpass(noise(.42), 250, 2600) * np.exp(-t * 48) * 1.1 + ring(.42, (412, .3, 28), (690, .2, 40)), .001, .08), .28, .6)


def buzz():
    """The wrong word."""
    t = t_(.55)
    return room(fade(sum(np.sign(np.sin(2 * np.pi * f * t)) for f in (98, 104, 147)) * .2 * np.where((t > .16) & (t < .22), 0, 1), .004, .05), .18, .4)


def steal():
    """The other team wakes up: two quick alarms and a rise."""
    t = t_(.5)
    up = np.sin(2 * np.pi * np.cumsum(330 * 2 ** (t / .5 * 1.5)) / SR) * np.clip(t / .3, 0, 1) * .3
    return room(fade(mix((brass('D5', .09, .8), 0), (brass('G#5', .09, .8), .11), (brass('D5', .09, .8), .22), (brass('G#5', .16, .9), .33), (up, .1)), .002, .08), .28)


def freeze():
    """Somebody turns to ice: a rush of cold air, then crystals that grow and crack."""
    g = np.random.default_rng(8); t = t_(.7)
    parts = [(bandpass(noise(.7), 1800, 9000) * np.sin(np.pi * np.clip(t / .5, 0, 1)) ** 2 * .5, 0)]
    for i in range(16): f = g.uniform(2400, 6800); u = t_(.22); parts.append((np.sin(2 * np.pi * f * u) * np.exp(-u * g.uniform(18, 40)) * .28, .16 + i * .035 + g.uniform(0, .02)))
    for a in (.2, .36, .5): u = t_(.05); parts.append((highpass(noise(.05), 2000) * np.exp(-u * 160) * .9, a))
    u = t_(.5); parts.append((np.sin(2 * np.pi * np.cumsum(90 - 50 * u) / SR) * np.exp(-u * 9) * .8, .12))
    return room(fade(mix(*parts), .003, .1), .4, 1.1)


def klaxon():
    """Red alert: two rising calls of a horn."""
    t = t_(.5); f = np.cumsum(330 + 210 * np.clip(t / .42, 0, 1)) / SR
    x = lowpass(np.tanh(2.2 * sum(np.sin(2 * np.pi * f * k) / k for k in (1, 2, 3, 5))), 3200) * np.clip(t / .02, 0, 1) * np.where(t > .44, np.clip((.5 - t) / .06, 0, 1), 1) * .5
    return room(fade(mix((x, 0), (x, .62)), .004, .05), .35, .9)


def vent():
    """A grating is pushed aside, a hollow tube behind it."""
    t = t_(.38)
    return room(fade(mix((ring(.3, (640, .5, 22), (1510, .35, 30), (2280, .2, 38)), 0), (bandpass(noise(.38), 300, 1800) * np.sin(np.pi * t / .38) * .6, .05), (ring(.22, (520, .5, 26), (1240, .3, 34)), .27)), .001, .05), .45, .8)


def jobdone():
    """A job is finished: three clean notes of the ship's computer."""
    return room(fade(mix(*[(np.sin(2 * np.pi * hz(n) * t_(.3)) * np.exp(-t_(.3) * 13) + .3 * np.sin(4 * np.pi * hz(n) * t_(.3)) * np.exp(-t_(.3) * 20), i * .085) for i, n in enumerate(('A5', 'D6', 'F#6'))]), .002, .05), .3, .6)


def meeting():
    """Everybody to the table: a deep hit and a chord that swells."""
    t = t_(1.3)
    x = np.sin(2 * np.pi * np.cumsum(48 + 90 * np.exp(-t * 30)) / SR) * np.exp(-t * 4.5) * 1.3
    c = lowpass(sum(np.sign(np.sin(2 * np.pi * hz(n) * t * (1 + d))) for n in ('D3', 'A3', 'D4', 'F4') for d in (-.002, .003)) * .07, 1900) * np.clip(t / .05, 0, 1) * np.exp(-t * 2.6)
    return room(fade(mix((x, 0), (c, 0), (brass('D4', .3, .9), .02), (brass('G#4', .5, .9), .22)), .002, .2), .4, 1.2)


def launch():
    """An escape pod leaves: bolts, then the engine."""
    t = t_(2.0); g = np.clip(t / .18, 0, 1) * np.exp(-np.clip(t - .7, 0, None) * 1.9)
    return room(fade(mix((ring(.2, (300, .8, 30), (760, .5, 40)), 0), (ring(.2, (330, .8, 30), (820, .5, 40)), .12), (lowpass(noise(2.0), 900) * g * 2.4 + bandpass(noise(2.0), 900, 5000) * g * .35, .2)), .002, .4), .3, 1.0)


def vote():
    """A switch with a small confirming tone."""
    t = t_(.16)
    return fade(mix((woodblock(.6, 900)[:2600], 0), (np.sin(2 * np.pi * 988 * t) * np.exp(-t * 26) * .5, .03)), .001, .02)


def door():
    """A heavy door locks: motor and bolt."""
    t = t_(.3)
    return room(fade(mix((bandpass(noise(.3), 200, 1400) * np.sin(np.pi * t / .3) * .7 + np.sin(2 * np.pi * np.cumsum(110 + 60 * t) / SR) * np.sin(np.pi * t / .3) * .35, 0), (ring(.25, (190, 1, 18), (430, .6, 26), (910, .3, 40)), .26)), .002, .05), .35, .7)


def blackout():
    """The power goes: a tone that sinks, relays that let go."""
    t = t_(.9); f = np.cumsum(420 * np.exp(-t * 3.4) + 34) / SR
    return room(fade(mix((lowpass(np.tanh(1.8 * (np.sin(2 * np.pi * f) + .5 * np.sin(4 * np.pi * f))), 1800) * np.exp(-t * 2.2) * .7, .03), (woodblock(.9, 500)[:3000], 0), (woodblock(.6, 420)[:3000], .17)), .002, .2), .35, .9)


def reveal():
    """Who am I? A cold swell that ends in one bell."""
    t = t_(1.1); up = np.clip(t / 1.0, 0, 1) ** 2.2
    c = sum(np.sin(2 * np.pi * hz(n) * t * (1 + d)) for n in ('D4', 'F4', 'A4', 'C#5') for d in (-.003, .003)) * .09 * up
    return room(fade(mix((c + bandpass(noise(1.1), 2500, 9000) * up * .12, 0), (bell('D5', 1.4, 1.0), 1.04), (np.sin(2 * np.pi * 55 * t_(.7)) * np.exp(-t_(.7) * 6), 1.04)), .01, .25), .4, 1.2)


def steam():
    """The valves are open: cold steam."""
    t = t_(.9)
    return fade(highpass(noise(.9), 1500) * np.clip(t / .04, 0, 1) * np.exp(-t * 3.6) * .8 + lowpass(noise(.9), 300) * np.exp(-t * 6) * .5, .003, .15)


def build():
    """Three quick hammer blows and the roof is on."""
    g = np.random.default_rng(4)
    hit = lambda v: ring(.12, (g.uniform(1700, 2100), .4, 60), (g.uniform(520, 600), .7, 40)) * v + highpass(noise(.12), 3000) * np.exp(-t_(.12) * 150) * .4 * v
    return room(fade(mix((hit(.8), 0), (hit(.9), .1), (hit(1), .2), (mallet('D5', .1, .8)[:9000], .3), (mallet('A5', .1, .9)[:12000], .38)), .001, .06), .25, .5)


def landmark():
    """The city has its landmark: a fanfare under bells."""
    p = [(brass(n, d, .85), at) for n, d, at in [('D4', .14, 0), ('D4', .1, .17), ('A4', .14, .3), ('D5', .9, .46), ('F#5', .9, .46), ('A5', .9, .46)]]
    p += [(bell(n, .6, .5)[:42000], .46 + .07 * i) for i, n in enumerate(['D6', 'F#6', 'A6', 'D7'])] + [(dum(1.0), .46), (np.sin(2 * np.pi * 73 * t_(.6)) * np.exp(-t_(.6) * 7), .46)]
    return room(fade(mix(*p)[:int(1.9 * SR)], .001, .3), .4, 1.2)


def coins():
    """A handful of coins changes hands."""
    g = np.random.default_rng(21)
    parts = []
    for i in range(11):
        f = g.uniform(3300, 5200)
        parts.append((ring(.3, (f, .5 * g.uniform(.5, 1), 22), (f * 1.48, .3, 30), (f * 2.2, .12, 45)), i * .052 + g.uniform(0, .02)))
    return room(fade(mix(*parts), .001, .1), .25, .5)


def cash():
    """The till: a lever, the drawer, one bright bell."""
    return room(fade(mix((woodblock(.7, 700)[:3000], 0), (bandpass(noise(.12), 500, 2500) * np.sin(np.pi * t_(.12) / .12) * .6, .04), (bell('E7', .5, 1.0)[:26000], .14), (bell('B7', .5, .6)[:22000], .15), (ring(.2, (240, .5, 30), (610, .3, 40)), .13)), .001, .1), .25, .6)


def plane():
    """A jet comes, passes and is gone."""
    d = 1.7
    t = t_(d)
    e = np.exp(-((t - .75) / .36) ** 2)
    turn = np.sin(2 * np.pi * np.cumsum(620 - 260 / (1 + np.exp(-(t - .8) * 9))) / SR) * .16
    return room(fade((lowpass(noise(d), 700) * 1.7 + bandpass(noise(d), 700, 3200) * .5 + turn) * e, .02, .3), .3, .9)


def crown():
    """A small crown set down: three bright bells going up and a shimmer."""
    return room(fade(mix((bell('C6', .4, .8)[:22000], 0), (bell('E6', .4, .85)[:24000], .09), (bell('G6', .6, 1.0)[:30000], .18), (bell('C7', .7, .7)[:30000], .28), (highpass(noise(.6), 6000) * np.exp(-t_(.6) * 7) * .12, .2)), .001, .2), .3, .8)


def disc():
    """A thick plastic disc lands in its frame."""
    t = t_(.2)
    return room(fade(ring(.2, (330, .8, 30), (905, .6, 44), (1720, .35, 60)) + bandpass(noise(.2), 1500, 6000) * np.exp(-t * 130) * .7, .0005, .04), .14, .25)


def spill():
    """The bolt opens and all discs pour on to the table."""
    g = np.random.default_rng(21)
    parts = [(fade(bandpass(noise(.14), 400, 2400) * np.sin(np.pi * t_(.14) / .14) * .8), 0)]
    for i in range(34):
        f = g.uniform(280, 520)
        v = g.uniform(.3, .9) * (1 - i / 60)
        parts.append((fade(ring(.14, (f, .7 * v, 34), (f * 2.7, .5 * v, 50), (f * 5.1, .25 * v, 70)), .0005, .03), .16 + (i / 34) ** 1.15 * .95 + g.uniform(0, .03)))
    return room(mix(*parts), .2, .4)


def line():
    """Four lights go on, one after another."""
    return room(mix(*[(mallet(n, .4, .8, False)[:26000], i * .11) for i, n in enumerate(('C5', 'E5', 'G5', 'C6'))], (bell('G6', .6, .4)[:26000], .44)), .3, .7)


def pebble():
    """A glass stone falls into a wooden hollow."""
    t = t_(.16)
    return room(fade(ring(.16, (1480, .5, 38), (2960, .3, 60), (4310, .2, 80)) + np.sin(2 * np.pi * 290 * t) * np.exp(-t * 60) * .6, .0005, .04), .16, .3)


def store():
    """A stone falls on the others in the treasure."""
    return room(fade(mix((ring(.2, (1760, .5, 26), (3520, .35, 40), (5270, .2, 55)), 0), (ring(.14, (2210, .3, 40), (4630, .2, 60)), .035), (ring(.12, (1890, .2, 50), (3950, .15, 70)), .07)), .0005, .05), .28, .6)


def scoop():
    """A hand takes the stones out of a hollow."""
    g = np.random.default_rng(4)
    parts = [(fade(bandpass(noise(.22), 900, 4200) * np.sin(np.pi * t_(.22) / .22) * .25), 0)]
    for i in range(9):
        f = g.uniform(1400, 2600)
        parts.append((fade(ring(.09, (f, .35, 60), (f * 2.1, .2, 80)), .0005, .03), g.uniform(0, .2)))
    return room(mix(*parts), .15, .3)


def domino():
    """A tile slapped on the table."""
    t = t_(.24)
    return room(fade(np.sin(2 * np.pi * 165 * t) * np.exp(-t * 32) * .9 + ring(.24, (1180, .7, 60), (2630, .5, 85), (4100, .3, 110)) + bandpass(noise(.24), 1800, 7000) * np.exp(-t * 170) * 1.1, .0003, .05), .18, .3)


def knock():
    """Two knocks on the table: I pass."""
    k = lambda v: fade(np.sin(2 * np.pi * 190 * t_(.16)) * np.exp(-t_(.16) * 36) * v + bandpass(noise(.16), 500, 2200) * np.exp(-t_(.16) * 80) * .6 * v, .0005, .04)
    return room(mix((k(1.0), 0), (k(.85), .17)), .16, .3)


# ---- Rüzgâr Kuryeleri ----
def sweep(d, a, b, peak=.4, width=.6):
    """Air rushing past: noise whose colour moves from a to b Hz."""
    n = noise(d); t = t_(d); k = t / d
    lo, hi = bandpass(n, a * (1 - width / 2), a * (1 + width)), bandpass(n, b * (1 - width / 2), b * (1 + width))
    e = np.where(k < peak, k / peak, (1 - k) / (1 - peak)) ** 1.6
    return (lo * (1 - k) + hi * k) * e * 2.4


def glide(d, a, b, k=5, harm=(1, .35, .12)):
    t = t_(d); ph = 2 * np.pi * np.cumsum(a * (b / a) ** (t / d)) / SR
    return sum(h * np.sin(ph * (i + 1)) for i, h in enumerate(harm)) * np.exp(-t * k)


def wind_jump(): return room(fade(mix((sweep(.34, 500, 2400, .25), 0), (glide(.26, 210, 520, 9) * .45, 0))), .2, .4)
def wind_land(): return room(fade(mix((kick(.8, 150, 60, .2), 0), (sweep(.2, 1800, 500, .1) * .6, 0))), .15, .3)
def wind_near(): return fade(sweep(.26, 3200, 900, .35, .5) * .8)
def wind_bead(): return room(mix((ring(.3, (1318.5, 1, 14), (2637, .5, 20), (3951, .2, 30)), 0), (ring(.34, (1975.5, .8, 12), (3951, .3, 20)), .045)), .25, .5)
def wind_turbo(): return room(fade(mix((sweep(.9, 400, 5200, .22), 0), (glide(.8, 95, 380, 3.2, (1, .7, .45, .25)) * .7, 0), (kick(.9, 170, 45, .4), 0))), .25, .6)
def wind_fall(): return room(fade(mix((glide(.7, 620, 90, 2.6, (1, .5, .3)) * .6, 0), (sweep(.7, 2600, 300, .15), 0), (kick(.9, 120, 38, .4), .04))), .3, .7)
def wind_back(): return room(mix((mallet('A4', .2, .6, False)[:16000] * np.linspace(1, 0, 16000), 0), (mallet('E5', .2, .7, False)[:20000] * np.linspace(1, 0, 20000), .1), (sweep(.35, 600, 2600, .6) * .4, 0)), .25, .5)
def wind_rail(): return room(fade(mix((ring(.5, (740, .9, 9), (1174, .7, 11), (2217, .4, 16), (3520, .2, 24)), 0), (sweep(.3, 1500, 4200, .3) * .5, 0))), .25, .5)
def wind_flip(): return room(fade(mix((sweep(.2, 900, 3400, .5, .4), 0), (ring(.22, (988, .6, 20), (1480, .4, 26)), .05))), .18, .3)
def wind_count(): return room(fade(mix((mallet('D5', .2, .9, False)[:15000] * np.linspace(1, 0, 15000), 0), (kick(.6, 140, 70, .14), 0))), .22, .4)
def wind_go(): return room(fade(mix((mallet('A5', .3, .9, False)[:30000] * np.linspace(1, 0, 30000), 0), (mallet('D6', .3, .8, False)[:30000] * np.linspace(1, 0, 30000), .02), (sweep(.8, 500, 4800, .3), 0), (kick(1, 160, 48, .35), 0))), .28, .6)
def wind_finish(): return room(mix(*[(brass(n, d, .8), at) for n, d, at in (('D5', .16, 0), ('F#5', .16, .16), ('A5', .16, .32), ('D6', .8, .48), ('A5', .8, .48), ('F#5', .8, .48))], *[(bell(n, 1, .5)[:50000] * np.linspace(1, 0, 50000), .48 + i * .07) for i, n in enumerate(('D6', 'A6', 'D7'))], (sweep(1.0, 700, 5200, .5) * .5, .1)), .32, .9)


# Yakan Top (docs/DODGEBALL.md)
def energy():
    """A hard throw: the arm, then a charged ball tearing through the air."""
    t = t_(.62)
    hum = np.sin(2 * np.pi * np.cumsum(120 + 520 * np.exp(-t * 5)) / SR + 3 * np.sin(2 * np.pi * 61 * t) * np.exp(-t * 4)) * np.exp(-t * 5.5) * np.minimum(1, t / .02)
    return room(fade(mix((sweep(.5, 600, 5200, .16, .5), 0), (hum * .55, .02), (kick(.7, 180, 60, .16), 0), (sweep(.34, 5200, 1500, .1, .3) * .4, .1))), .22, .5)
def smack():
    """A ball on a body: a flat slap, a short low punch, a spark on top."""
    t = t_(.2)
    slap = bandpass(noise(.2), 900, 4200) * np.exp(-t * 52) * 1.1
    return room(fade(mix((slap, 0), (kick(1, 210, 58, .26), 0), (ring(.34, (1480, .28, 16), (2960, .16, 24), (4440, .1, 30)), .004), (sweep(.32, 3600, 500, .04, .4) * .4, .01))), .3, .6)
def grab():
    t = t_(.12)
    return room(fade(mix((bandpass(noise(.12), 400, 2400) * np.exp(-t * 60), 0), (kick(.55, 240, 110, .1), 0), (mallet('E5', .1, .4, False)[:9000] * np.linspace(1, 0, 9000), .02))), .14, .25)
def perfect():
    """The special sound of a perfect catch: the thump of the hands, then light opening upwards."""
    return room(mix((grab(), 0), *[(bell(n, .9, .55)[:46000] * np.linspace(1, 0, 46000) ** 1.4, .03 + i * .055) for i, n in enumerate(('A5', 'D6', 'F#6', 'A6'))], (sweep(.7, 900, 6400, .35) * .4, .03), (kick(.8, 120, 46, .3), .02)), .32, .9)
def flyby():
    """A ball that just missed the ear."""
    t = t_(.34)
    return fade(sweep(.34, 4200, 700, .4, .45) * .9 + np.sin(2 * np.pi * np.cumsum(620 - 900 * t) / SR) * np.exp(-((t - .13) / .06) ** 2) * .22)
def skid():
    """Rubber soles sliding on parquet."""
    t = t_(.42)
    squeak = np.sin(2 * np.pi * np.cumsum(1750 - 900 * t + 60 * np.sin(2 * np.pi * 38 * t)) / SR) * np.sin(np.pi * np.minimum(1, t / .3)) * .16
    return room(fade(mix((sweep(.42, 1800, 600, .2, .6) * .6, 0), (squeak * (t < .3), .02))), .16, .3)


def thump():
    """A ball as big as a house comes down: air pushed away, a deep skin."""
    return room(fade(mix((glide(.8, 92, 34, 5, (1, .4, .16)), 0), (kick(.9, 120, 38, .5), 0), (lowpass(noise(.5), 420) * np.exp(-t_(.5) * 9) * .8, .01))), .28, .6)


def bigkick():
    """Somebody hits it at full speed."""
    return room(fade(mix((kick(1.0, 260, 42, .5), 0), (glide(.9, 150, 40, 4.2, (1, .6, .3, .15)) * .9, 0), (sweep(.5, 4200, 500, .06) * .8, 0), (clap(.7), 0), (glide(.5, 480, 1250, 7, (1, .3)) * .22, .05))), .3, .7)


def grapple():
    """A hook on a rope: a shot of air, a line running out, a click where it holds."""
    return room(fade(mix((sweep(.2, 5200, 1400, .1, .5) * .8, 0), (glide(.2, 1900, 760, 8, (1, .5, .25)) * .28, 0), (ring(.24, (1720, .8, 24), (2710, .5, 30), (4300, .3, 40)) * .8, .15), (kick(.5, 210, 90, .1), .15))), .2, .3)


def crash():
    """A car is pushed out of the way: sheet metal, glass."""
    x = bandpass(noise(.7), 300, 5200) * np.exp(-t_(.7) * 8)
    bits = [(ring(.16, (f, .5, 26), (f * 1.51, .3, 32)) * .5, at) for f, at in zip((3100, 4200, 3700, 5100, 4600, 3300), (.08, .13, .2, .24, .33, .41))]
    return room(fade(mix((x * .8, 0), (ring(.6, (212, 1, 7), (347, .8, 8), (563, .6, 10), (911, .4, 13)), 0), (kick(.9, 170, 48, .3), 0), *bits)), .25, .5)


def glove():
    """The keeper is there: two hands on leather and a bright answer."""
    return room(fade(mix((kick(.9, 190, 62, .24), 0), (clap(.8), .005), (mallet('A5', .3, .8, False)[:30000] * np.linspace(1, 0, 30000), .07), (mallet('E6', .4, .8, False)[:36000] * np.linspace(1, 0, 36000), .15))), .28, .5)


def tackle():
    """Somebody is knocked off their feet."""
    return room(fade(mix((kick(.9, 150, 52, .22), 0), (bandpass(noise(.2), 500, 2600) * np.exp(-t_(.2) * 20) * .8, 0), (glide(.34, 640, 210, 5, (1, .3)) * .32, .03))), .18, .3)


def poof():
    """Somebody becomes a thing: a soft burst of air and a wink of small bells."""
    d = .5
    t = t_(d)
    air = (bandpass(noise(d), 300, 1500) * np.exp(-t * 9) + lowpass(noise(d), 300) * np.exp(-t * 14) * 1.3) * np.clip(t / .012, 0, 1)
    pop = np.sin(2 * np.pi * np.cumsum(520 * np.exp(-t * 9) + 130) / SR) * np.exp(-t * 15) * .7
    return room(fade(mix((air + pop, 0), *[(mallet(n, .1, .45 - i * .06, False)[:14000] * np.linspace(1, 0, 14000), .09 + i * .05) for i, n in enumerate(['E6', 'G#6', 'B6'])]), .002, .1), .25, .5)


def shock():
    """The counter-attack: a wave runs outwards."""
    d = .8
    t = t_(d)
    wave = np.sin(2 * np.pi * np.cumsum(620 * np.exp(-t * 7) + 60) / SR) * np.exp(-t * 6)
    crack = bandpass(noise(d), 1200, 7000) * np.exp(-t * 26) * .7
    return room(fade(mix((wave + crack, 0), (ring(.5, (988, .4, 9), (1480, .3, 12), (2217, .2, 16)), .02), (kick(1, 170, 44, .3), 0)), .001, .15), .3, .7)


def dazed():
    """Stars around the head: small bells that go round and get tired."""
    d = 1.5
    t = t_(d)
    wob = np.sin(2 * np.pi * np.cumsum(420 + 60 * np.sin(2 * np.pi * 5.5 * t) - 90 * t / d) / SR) * np.exp(-t * 2.2) * .28
    return room(fade(mix((wob, 0), *[(bell(n, .3, .38 * (1 - i * .09))[:20000] * np.linspace(1, 0, 20000), i * .16) for i, n in enumerate(['E6', 'C#6', 'F#6', 'D6', 'E6', 'C6', 'D#6'])]), .002, .2), .35, .9)


def dragonroar():
    """Ejderha Geçidi: a big animal, not a monster: a throat that rattles, two formants that open and close, and the cave answers."""
    d = 1.9; t = t_(d); g = np.random.default_rng(41)
    f = 74 + 58 * np.sin(np.pi * np.clip(t / 1.25, 0, 1)) ** 1.4 + 5 * np.sin(2 * np.pi * 5.1 * t)
    ph = 2 * np.pi * np.cumsum(f * (1 + .012 * np.convolve(g.normal(size=len(t)), np.ones(400) / 400, 'same') * 20)) / SR
    throat = sum(np.sin(ph * k + k * .7) / k ** .75 for k in range(1, 22)) * (.62 + .38 * np.sign(np.sin(ph * .5)) * np.clip(t / .3, 0, 1)); air = noise(d) * (.55 + .45 * np.sin(ph))
    x = throat * .5 + air * .9
    a = np.clip((t - .05) / .35, 0, 1) * np.clip((1.5 - t) / .5, 0, 1)
    x = lowpass(x, 420) * .8 + bandpass(x, 420, 900) * (.6 + a) + bandpass(x, 950, 1900) * .9 * a + highpass(x, 2400) * .16 * a
    return room(fade(np.tanh(x * 1.1) * np.clip(t / .09, 0, 1) * np.clip((d - t) / .75, 0, 1) ** 1.3, .01, .1), .42, 1.7)


def dragonfire():
    """Ejderha Geçidi: a breath of fire: it catches, rushes and flutters out."""
    d = 1.7; t = t_(d); g = np.random.default_rng(42)
    slow = np.interp(t, np.linspace(0, d, 44), g.uniform(.55, 1, 44)); body = lowpass(noise(d), 520) * 1.9 + bandpass(noise(d), 500, 1500) * .9 * slow + highpass(noise(d), 3200) * .2 * slow
    catch = np.sin(2 * np.pi * np.cumsum(48 + 120 * np.exp(-t * 16)) / SR) * np.exp(-t * 6) * 1.1
    pops = np.zeros(len(t)); [pops.__setitem__(int(q * SR), g.uniform(.4, 1)) for q in g.uniform(.2, 1.4, 26)]
    return room(fade((body * np.clip(t / .07, 0, 1) * np.clip((d - t) / .95, 0, 1) ** 1.5 + catch + np.convolve(pops, np.exp(-np.arange(500) / 60), 'same') * .5), .004, .15), .25, 1.0)


def glasscrack():
    """Ejderha Geçidi: false glass gives: three ticks that run across it."""
    g = np.random.default_rng(43); x = lambda v, f: fade(ring(.13, (f, .8, 55), (f * 1.52, .55, 75), (f * 2.31, .4, 95)) * v + highpass(noise(.13), 4200) * np.exp(-t_(.13) * 150) * v * .9)
    return room(mix(*[(x(v, f), at) for at, v, f in ((0, 1, 2350), (.055, .7, 3100), (.09, .5, 2750), (.15, .85, 3600), (.2, .45, 4300), (.235, .6, 3300))]), .22, .6)


def shatter():
    """Ejderha Geçidi: a sheet of glass falls to pieces, and the pieces fall into the fire."""
    g = np.random.default_rng(44); d = .5; t = t_(d); hit = fade(highpass(noise(d), 1800) * np.exp(-t * 17) * 1.1 + bandpass(noise(d), 300, 900) * np.exp(-t * 34) * .9)
    bits = [(ring(.3, (f, .5, g.uniform(16, 34)), (f * 1.47, .3, 40), (f * 2.6, .2, 60)) * g.uniform(.18, .55), float(q)) for f, q in zip(g.uniform(1700, 6200, 26), np.sort(g.uniform(.01, .62, 26) ** 1.25))]
    return room(mix((hit, 0), *bits), .3, .9)


def glasschime():
    """Ejderha Geçidi: sound glass under a foot: one warm glass note, and its fifth."""
    d = .75; t = t_(d)
    return room(fade(ring(d, (740, .8, 7), (1110, .4, 9), (1482, .3, 12), (2226, .16, 17), (3334, .08, 26)) * np.clip(t / .004, 0, 1), .002, .1), .4, 1.2)


def sizzle():
    """Ejderha Geçidi: into the lava, the cartoon way: a plop and a long hiss."""
    d = 1.3; t = t_(d); g = np.random.default_rng(45)
    plop = np.sin(2 * np.pi * np.cumsum(130 + 380 * np.clip((t - .03) / .1, 0, 1) ** 2) / SR) * np.exp(-((t - .08) / .05) ** 2) * .9
    hiss = highpass(noise(d), 2600) * np.interp(t, np.linspace(0, d, 60), g.uniform(.4, 1, 60)) * np.clip((t - .09) / .05, 0, 1) * np.exp(-t * 2.9) * .75
    bub = sum(np.sin(2 * np.pi * np.cumsum(f * (1 + 2.2 * np.clip(t - q, 0, 1))) / SR) * np.exp(-((t - q - .03) / .022) ** 2) * .3 for f, q in zip(g.uniform(150, 330, 7), g.uniform(.2, .95, 7)))
    return room(fade(plop + hiss + bub, .003, .15), .2, .7)


def fizz():
    """Hırsız Polis: a bottle of gazoz is opened: the cap pops, bubbles rush up."""
    d = .9; t = t_(d); g = np.random.default_rng(51)
    x = highpass(noise(d), 3200) * np.clip(t / .03, 0, 1) * np.exp(-t * 4.2) * .6 + np.sin(2 * np.pi * np.cumsum(950 - 620 * np.clip(t / .03, 0, 1)) / SR) * np.exp(-t * 60) * .9
    for k in range(16): at = int((.06 + .7 * g.uniform() ** 1.3) * SR); n = int(.05 * SR); q = np.arange(n) / SR; f = g.uniform(900, 2100); x[at:at + n] += (np.sin(2 * np.pi * np.cumsum(f + 9000 * q) / SR) * np.exp(-q * 80) * .22)[:len(x) - at]
    return room(fade(x, .001, .2), .15, .4)


def flutter():
    """Hırsız Polis: a flock of pigeons takes off."""
    d = 1.5; t = t_(d); g = np.random.default_rng(52); x = np.zeros(len(t))
    for k in range(7):
        rate, start, near = g.uniform(11, 16), g.uniform(0, .25), g.uniform(.4, 1); u = np.clip(t - start, 0, None)
        x += bandpass(noise(d), g.uniform(350, 600), g.uniform(1900, 3400)) * np.clip(np.sin(2 * np.pi * rate * u), 0, 1) ** 3 * np.exp(-u * g.uniform(2, 3.4)) * near
    return room(fade(x, .005, .3), .2, .6)


def siren():
    """Hırsız Polis: the police car: up, down, up, down."""
    d = 1.9; t = t_(d); f = 640 + 260 * (.5 - .5 * np.cos(2 * np.pi * t / .95))
    ph = 2 * np.pi * np.cumsum(f) / SR; x = lowpass(np.tanh(1.8 * (np.sin(ph) + .35 * np.sin(2 * ph) + .2 * np.sin(3 * ph))), 3000) * np.clip(t / .05, 0, 1) * np.exp(-np.clip(t - 1.3, 0, None) * 3)
    return room(fade(x * .5, .01, .3), .3, .9)


def alarmbell():
    """Hırsız Polis: the bell over a shop door hammers away."""
    d = 1.5; x = np.zeros(int(d * SR)); hit = ring(.35, (1870, 1, 11), (2780, .7, 14), (4320, .5, 20), (5650, .3, 26), (930, .25, 9))
    for k in range(20): at = int(k * .062 * SR); n = min(len(hit), len(x) - at); x[at:at + n] += hit[:n] * (.8 + .2 * (k % 2))
    return room(fade(x, .001, .25), .25, .8)


def balloonpop():
    """Balon Savaşı: a balloon bursts: a hard crack, the air that rushes out, shreds that slap."""
    d = .34; t = t_(d); g = np.random.default_rng(21)
    crack = highpass(noise(d), 1400) * np.exp(-t * 95) * 1.6 + bandpass(noise(d), 500, 2600) * np.exp(-t * 48) * 1.3
    body = np.sin(2 * np.pi * np.cumsum(170 + 620 * np.exp(-t * 60)) / SR) * np.exp(-t * 30) * .9
    x = np.tanh((crack + body) * 1.6)
    for at in (.05, .083, .12): n = int(.02 * SR); i = int(at * SR); x[i:i + n] += bandpass(noise(.02), 900, 3600)[:n] * np.exp(-t_(.02)[:n] * 160) * g.uniform(.2, .4)
    return room(fade(x, .0005, .05), .14, .35)


def dart():
    """Balon Savaşı: the balloon gun: a round, soft puff with a rubber twang behind it."""
    d = .24; t = t_(d)
    puff = bandpass(noise(d), 260, 2100) * np.exp(-t * 34) * 1.1
    tube = np.sin(2 * np.pi * np.cumsum(240 + 520 * np.exp(-t * 26)) / SR) * np.exp(-t * 24) * .9
    twang = np.sin(2 * np.pi * np.cumsum(620 - 900 * t) / SR) * np.exp(-t * 20) * np.clip(t / .02, 0, 1) * .25
    return room(fade(puff + tube + twang, .001, .06), .1, .3)


ALL = [balloonpop, dart, fizz, flutter, siren, alarmbell, energy, smack, grab, perfect, flyby, skid, thump, bigkick, grapple, crash, glove, tackle, poof, shock, dazed, dragonroar, dragonfire, glasscrack, shatter, glasschime, sizzle, wind_jump, wind_land, wind_near, wind_bead, wind_turbo, wind_fall, wind_back, wind_rail, wind_flip, wind_count, wind_go, wind_finish, crown, disc, spill, line, pebble, store, scoop, domino, knock, build, landmark, coins, cash, plane, freeze, klaxon, vent, jobdone, meeting, launch, vote, door, blackout, reveal, steam, lane, clack, pins, gutter, machine, strike, spare, gust, whirl, hail, thunder, last, caught, slam, buzz, steal, handclap, giggle, whoosh, gong, lokum, heart, footstep, seized, puck, boards, horn, power, ice, whistle, kickball, bonk, bar, jump, roar, cue, click, rail, pot, chalk, putt, cup, bump, sand, bounce, swish, rim, board, throw, buzzer, cheer, fire, howl, rooster, bite, gavel, bubble, draw, guessed, close, check, card, shuffle, checker, pistihit, trick, tap, tick, turn, swap, place, slide, dice, capture, home, good, bad, win, lose, cannon, splash, boom, sink, sonar, pen, stamp, schoolbell, spin]

if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for f in ALL:
        if len(sys.argv) > 1 and f.__name__ not in sys.argv[1:]:
            continue
        x = f()
        save(x / np.abs(x).max() * .88, OUT / f'fx_{f.__name__}.m4a', '64k')
        print(f.__name__, f'{len(x) / SR:.2f} s')
