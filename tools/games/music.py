"""The music of the arcade games: one original loop per game, composed here and played by synth.py. Usage: python3 tools/games/music.py [id ...]
Every piece has its own key, metre, tempo and instruments, so a game is recognised with closed eyes (RULES.md J.13)."""
import pathlib
import sys

from synth import *  # noqa: F403

OUT = pathlib.Path(__file__).resolve().parents[2] / 'assets/games/audio'


def battleship():
    """Night watch: D minor, low pulses, a sonar ping, brass and a slow string line. 92 bpm, 16 bars."""
    s = Track(92, 16)
    chords = [('D2', ['D3', 'A3', 'F4']), ('Bb1', ['D3', 'Bb3', 'F4']), ('G1', ['D3', 'G3', 'Bb3']), ('A1', ['C#3', 'A3', 'E4'])] * 4
    for i, (b, ch) in enumerate(chords):
        at = i * 4
        for k, e in enumerate((0, 0.75, 1.5, 2, 2.75, 3.5)):
            s.add(bass(b, 0.3, 0.9 if k % 3 == 0 else 0.65), at + e, 0.75)
        for n in ch:
            s.add(pad(n, 4 * s.beat, 0.9, 1100), at, 0.8, RNG.uniform(-.5, .5), 0.5)
        s.add(tom('D2', 0.9), at, 0.8, 0, 0.3)
        s.add(tom('A2', 0.5), at + 2.5, 0.6, -0.3, 0.3)
        s.beatline(hat, 'o.o.x.o.', 0.5, at, gain=0.35, pan=0.35)
        if i % 2 == 0:
            s.add(np.sin(2 * np.pi * 1180 * t_(1.6)) * np.exp(-t_(1.6) * 3.4) * 0.3, at + 1, 0.5, 0.5, 1.2)
    s.beatline(snare, '....x.......x..o', 0.25, 16, 8, gain=0.4, wet=0.25)
    s.beatline(kick, 'x.....x.x.......', 0.25, 16, 12, gain=0.8)
    s.line(brass, 'D4:1.5 F4:.5 A4:2 G4:1.5 F4:.5 D4:2 Bb3:1 D4:1 G4:2 F4:1 E4:1 C#4:2', 16, 0.75, -0.15, 0.5)
    s.line(bow, 'A4:3 G4:1 F4:3 D4:1 G4:2 A4:1 Bb4:1 A4:4', 32, 0.75, 0.25, 0.6)
    s.line(brass, '[D4,A4]:1.5 [F4,C5]:.5 [A4,D5]:2 [G4,Bb4]:1.5 [F4,A4]:.5 [D4,F4]:2 [G4,D5]:2 [G4,Bb4]:2 [A4,E5]:3 -:1', 48, 0.6, 0, 0.5)
    s.line(pluck, ' '.join(f'{n}:.5' for _ in range(2) for n in ['D5', 'A4', 'F4', 'A4', 'D5', 'A4', 'F4', 'A4', 'D5', 'Bb4', 'F4', 'Bb4', 'D5', 'Bb4', 'F4', 'Bb4', 'D5', 'Bb4', 'G4', 'Bb4', 'D5', 'Bb4', 'G4', 'Bb4', 'C#5', 'A4', 'E4', 'A4', 'C#5', 'A4', 'E4', 'A4']), 32, 0.3, 0.5, 0.5)
    return s.finish(0.5, 2.6, 7500)


def ludo():
    """Sunday at the table: a bouncing G major tune for marimba, ukulele-like plucks and claps. 124 bpm, 24 bars, swung."""
    s = Track(124, 24)
    prog = ['G', 'G', 'C', 'G', 'Em', 'Am', 'D', 'G', 'C', 'D', 'G', 'Em', 'Am', 'D', 'G', 'G', 'Em', 'Bm', 'C', 'G', 'Am', 'G', 'D', 'D']
    notes = {'G': ('G2', 'D2', ['G3', 'B3', 'D4']), 'C': ('C2', 'G2', ['G3', 'C4', 'E4']), 'Em': ('E2', 'B2', ['G3', 'B3', 'E4']), 'Am': ('A2', 'E2', ['A3', 'C4', 'E4']), 'D': ('D2', 'A2', ['F#3', 'A3', 'D4']), 'Bm': ('B2', 'F#2', ['F#3', 'B3', 'D4'])}
    for i, c in enumerate(prog):
        r, f, ch = notes[c]
        at = i * 4
        s.add(upright(r, 0.4, 0.95), at, 0.9)
        s.add(upright(f, 0.4, 0.85), at + 2, 0.85)
        for b in (1, 3):
            for k, n in enumerate(ch):
                s.add(pluck(n, 0.15, 0.7, 0.75), at + b + k * 0.02, 0.5, -0.35)
                s.add(pluck(n, 0.1, 0.4, 0.75), at + b + 0.58, 0.4, -0.35)
    s.beatline(shaker, 'xoxo', 0.5, 0, 48, gain=0.9, pan=0.4, swing=0.09)
    s.beatline(kick, 'x...x...', 0.5, 0, 24, gain=0.55)
    s.beatline(clap, '..x...x.', 0.5, 32, 16, gain=0.5, wet=0.2)
    s.beatline(woodblock, 'x.x..x.x', 0.5, 64, 8, gain=0.4, pan=0.5)
    A = 'B4:.5 D5:.5 G5:1 F#5:.5 E5:.5 D5:1 B4:.5 C5:.5 D5:1 B4:1 G4:1 E5:.5 E5:.5 G5:1 E5:.5 C5:.5 E5:1 D5:1.5 B4:.5 D5:2 '
    B = 'G5:.5 F#5:.5 E5:1 B4:1 E5:1 C5:.5 E5:.5 A5:1 G5:.5 E5:.5 C5:1 F#5:.5 E5:.5 D5:1 E5:.5 F#5:.5 A5:1 G5:2 -:2 '
    s.line(mallet, A + B, 0, 0.8, 0.12, 0.25, swing=0.055)
    C = 'E5:1 G5:.5 E5:.5 C5:1 E5:1 F#5:1 A5:.5 F#5:.5 D5:1 F#5:1 G5:.5 B5:.5 G5:.5 D5:.5 B4:1 D5:1 E5:.5 G5:.5 B5:1 G5:2 A5:.5 G5:.5 E5:1 C5:.5 D5:.5 E5:1 F#5:.5 G5:.5 A5:1 D5:1 F#5:1 G5:1 -:.5 G5:.5 G5:1 -:1 -:4 '
    s.line(mallet, C, 32, 0.8, 0.12, 0.25, swing=0.055)
    s.line(lambda n, d, v: mallet(n, d, v, False), 'B4:3 E5:1 D5:3 B4:1 C5:3 E5:1 D5:3 B4:1 A4:2 C5:2 B4:2 D5:2 A4:4 -:4', 64, 0.45, 0.35, 0.5)
    s.line(bow, 'G4:2 B4:2 F#4:2 B4:2 G4:2 C5:2 B4:4 C5:2 E5:2 D5:2 B4:2 A4:3 B4:1 A4:4', 64, 0.4, -0.2, 0.4)
    return s.finish(0.28, 1.3, 11000)


def categories():
    """The school bell is about to ring: light funk in F with electric piano, finger snaps and a ticking hi-hat. 108 bpm, 16 bars."""
    s = Track(108, 16)
    prog = [('F2', ['A3', 'C4', 'E4', 'G4']), ('D2', ['F3', 'A3', 'C4', 'E4']), ('G2', ['F3', 'Bb3', 'D4', 'A4']), ('C2', ['E3', 'Bb3', 'D4', 'G4'])] * 4
    for i, (b, ch) in enumerate(prog):
        at = i * 4
        n = midi(b)
        for e, k, d in ((0, 0, .6), (.75, 12, .2), (1.5, 0, .3), (2.25, 7, .2), (2.75, 10, .3), (3.5, 12, .2)):
            s.add(bass(n + k, d * s.beat, 0.85, 0.45), at + e, 0.62)
        for e, d in ((0.5, .4), (1.75, .3), (3, .8)):
            for c in ch:
                s.add(keys(c, d * s.beat, 0.7), at + e, 0.33, -0.25, 0.25)
    s.beatline(hat, 'xoxoxoxoxoxoxoxo', 0.25, 0, 16, gain=0.5, pan=0.3)
    s.beatline(kick, 'x..x..x...x.....', 0.25, 0, 16, gain=0.75)
    s.beatline(clap, '....x.......x...', 0.25, 0, 16, gain=0.5, wet=0.2)
    s.beatline(woodblock, '..........x..x..', 0.25, 0, 16, gain=0.35, pan=-0.5)
    s.line(keys, '-:1 C5:.5 D5:.5 F5:.75 D5:.25 C5:1 -:1 A4:.5 C5:.5 D5:1.5 C5:.5 -:1 Bb4:.5 D5:.5 F5:.75 G5:.25 F5:1 E5:.5 D5:.5 C5:1 -:2', 16, 0.6, 0.2, 0.35)
    s.line(lambda n, d, v: mallet(n, d, v, False), 'A5:.5 G5:.5 F5:1 C5:2 F5:.5 E5:.5 D5:1 A4:2 D5:.5 F5:.5 A5:1 G5:1 F5:1 E5:.5 G5:.5 Bb5:1 G5:2', 32, 0.55, 0.25, 0.5)
    s.line(brass, '-:.5 [F4,A4]:.25 -:.25 [F4,A4]:.5 -:2.5 -:.5 [F4,A4]:.25 -:.25 [E4,A4]:.5 -:2.5 -:.5 [F4,Bb4]:.25 -:.25 [F4,Bb4]:.5 -:1.5 [G4,Bb4]:1 [G4,C5]:.5 -:.5 [Bb4,E5]:.5 -:2.5', 48, 0.5, 0, 0.3)
    s.line(keys, 'C5:1 F5:.5 G5:.5 A5:1 G5:.5 F5:.5 D5:1 F5:.5 A5:.5 C6:1 A5:1 Bb5:.5 A5:.5 G5:.5 F5:.5 D5:1 F5:1 G5:.5 E5:.5 C5:1 -:2', 48, 0.5, 0.2, 0.35)
    return s.finish(0.25, 1.2, 12000)


def chess():
    """A library at night: slow A minor waltz for piano, strings and a clock that never hurries. 84 bpm, 24 bars of three."""
    s = Track(84, 24, 3)
    prog = [('A2', ['E3', 'A3', 'C4']), ('F2', ['F3', 'A3', 'C4']), ('D2', ['F3', 'A3', 'D4']), ('E2', ['E3', 'G#3', 'B3']), ('A2', ['E3', 'A3', 'C4']), ('G2', ['D3', 'G3', 'B3']), ('C3', ['E3', 'G3', 'C4']), ('E2', ['E3', 'G#3', 'D4'])] * 3
    for i, (b, ch) in enumerate(prog):
        at = i * 3
        s.add(piano(b, 2.6 * s.beat, 0.75), at, 0.62, -0.25, 0.4)
        for k in (1, 2):
            for n in ch[k - 1:k + 1]:
                s.add(piano(n, 0.9 * s.beat, 0.42), at + k, 0.5, -0.1, 0.4)
        s.add(woodblock(0.35, 1500), at, 0.35, 0.45, 0.4)
        s.add(woodblock(0.22, 1150), at + 1.5, 0.35, 0.45, 0.4)
        if i >= 8:
            for n in ch:
                s.add(pad(n, 3 * s.beat, 0.8, 1000), at, 0.62, RNG.uniform(-.5, .5), 0.6)
            s.add(upright(b, 0.8, 0.7), at, 0.55)
    s.line(piano, 'E5:2 D5:.5 C5:.5 A4:3 F4:1 A4:1 D5:1 B4:3 C5:2 B4:.5 A4:.5 B4:2 G4:1 C5:1.5 D5:.5 E5:1 D5:1 B4:2', 0, 0.62, 0.2, 0.5)
    s.line(piano, 'E5:1 A5:1.5 G5:.5 F5:2 E5:1 D5:1 F5:1 A5:1 G#5:2 E5:1 A5:1.5 G5:.5 E5:1 D5:2 B4:1 E5:1 G5:1 C6:1 B5:3', 24, 0.6, 0.2, 0.5)
    s.line(bow, 'A4:3 C5:3 D5:2 C5:1 B4:3 C5:2 E5:1 D5:3 G4:2 C5:1 B4:3', 48, 0.45, -0.2, 0.7)
    s.line(piano, 'E5:.5 C5:.5 A4:.5 C5:.5 E5:1 C5:.5 A4:.5 F4:.5 A4:.5 C5:1 D5:.5 A4:.5 F4:.5 A4:.5 D5:1 B4:.5 G#4:.5 E4:.5 G#4:.5 B4:1 C5:.5 A4:.5 E4:.5 A4:.5 C5:1 B4:.5 G4:.5 D4:.5 G4:.5 B4:1 C5:.5 G4:.5 E4:.5 G4:.5 C5:1 D5:.5 B4:.5 G#4:.5 B4:.5 E5:1', 48, 0.4, 0.3, 0.5)
    return s.finish(0.55, 2.8, 8000)


def backgammon():
    """Tea house by the harbour: D hicaz, oud, kanun and darbuka. 112 bpm, 24 bars."""
    s = Track(112, 24)
    root = ['D', 'D', 'Eb', 'D', 'G', 'D', 'Cm', 'D'] * 3
    low = {'D': ('D2', 'A2'), 'Eb': ('Eb2', 'Bb2'), 'G': ('G2', 'D2'), 'Cm': ('C2', 'G2')}
    tri = {'D': ['D4', 'F#4', 'A4'], 'Eb': ['Eb4', 'G4', 'Bb4'], 'G': ['D4', 'G4', 'Bb4'], 'Cm': ['C4', 'Eb4', 'G4']}
    for i, c in enumerate(root):
        at = i * 4
        a, b = low[c]
        s.add(upright(a, 0.6, 0.9), at, 0.85)
        s.add(upright(a, 0.3, 0.7), at + 1.5, 0.7)
        s.add(upright(b, 0.5, 0.8), at + 2.5, 0.75)
        for k, n in enumerate(tri[c] + tri[c][1:2]):
            s.add(pluck(n, 0.2, 0.5, 0.9), at + 0.5 + k, 0.32, 0.45, 0.35)
            s.add(pluck(midi(n) + 12, 0.1, 0.35, 0.9), at + 0.75 + k, 0.3, 0.45, 0.35)
        if i >= 16:
            s.add(pad(tri[c][0], 4 * s.beat, 0.8, 900), at, 0.6, -0.3, 0.5)
            s.add(pad(tri[c][2], 4 * s.beat, 0.7, 900), at, 0.6, 0.3, 0.5)
    s.beatline(dum, 'x.....x.x.......', 0.25, 0, 24, gain=0.62, wet=0.15)
    s.beatline(tek, '..x.x.o...x.x.oo', 0.25, 0, 24, gain=0.5, pan=0.25, wet=0.15)
    s.beatline(shaker, 'xoxoxoxo', 0.5, 32, 16, gain=0.6, pan=-0.4)
    A = 'A4:1 Bb4:.5 A4:.5 G4:.5 F#4:.5 Eb4:.5 F#4:.5 D4:2 F#4:.5 G4:.5 A4:1 Bb4:1 G4:.5 Bb4:.5 A4:.5 G4:.5 F#4:.5 Eb4:.5 D4:3 -:1 '
    B = 'D5:1 C5:.5 Bb4:.5 A4:.5 Bb4:.5 G4:1 A4:.5 Bb4:.5 A4:.5 G4:.5 F#4:1 A4:1 G4:.5 Eb4:.5 G4:.5 Bb4:.5 C5:.5 Bb4:.5 A4:.5 G4:.5 A4:1 F#4:.5 Eb4:.5 D4:2 '
    s.line(pluck, A + B, 0, 0.85, -0.12, 0.35, bright=0.45)
    C = 'A5:1.5 Bb5:.5 A5:.5 G5:.5 F#5:1 G5:.5 F#5:.5 Eb5:.5 D5:.5 F#5:1 A5:1 G5:1 Bb5:.5 A5:.5 G5:.5 F#5:.5 Eb5:.5 F#5:.5 D5:3 -:1 '
    s.line(bow, C, 32, 0.5, 0.15, 0.55)
    s.line(bow, 'D5:2 Bb4:1 G4:1 A4:2 F#4:2 G4:1 Bb4:1 C5:1 Eb5:1 D5:3 -:1', 48, 0.5, 0.15, 0.55)
    s.line(pluck, A + B, 64, 0.75, -0.12, 0.35, bright=0.45)
    s.line(bow, C + 'D5:2 Bb4:1 G4:1 A4:2 F#4:2 G4:1 Bb4:1 C5:1 Eb5:1 D5:3 -:1', 64, 0.32, 0.3, 0.6)
    return s.finish(0.32, 1.6, 10000)


def pisti():
    """Last ferry, a deck of cards and a fast guitar: gypsy swing in D minor. 172 bpm, 32 bars, swung."""
    s = Track(172, 32)
    prog = ['Dm', 'Dm', 'A7', 'A7', 'A7', 'A7', 'Dm', 'Dm', 'Gm', 'Gm', 'Dm', 'Dm', 'E7', 'E7', 'A7', 'A7'] * 2
    notes = {'Dm': ('D2', 'A2', ['F3', 'A3', 'D4']), 'A7': ('A2', 'E2', ['G3', 'C#4', 'E4']), 'Gm': ('G2', 'D2', ['G3', 'Bb3', 'D4']), 'E7': ('E2', 'B2', ['G#3', 'B3', 'D4'])}
    for i, c in enumerate(prog):
        a, b, ch = notes[c]
        at = i * 4
        s.add(upright(a, 0.35, 0.95), at, 0.85)
        s.add(upright(b, 0.35, 0.85), at + 2, 0.8)
        for q in range(4):
            for k, n in enumerate(ch):
                s.add(pluck(n, 0.06 if q % 2 else 0.16, 0.85 if q % 2 else 0.5, 0.85), at + q + k * 0.015, 0.42, -0.4, 0.15)
    s.beatline(brush, 'oxox', 1, 0, 32, gain=0.7, pan=0.35)
    A = '-:.5 D5:.5 F5:.5 A5:.5 G#5:.5 A5:.5 F5:1 D5:1 -:.5 A4:.5 D5:.5 F5:.5 E5:1 C#5:.5 E5:.5 G5:.5 Bb5:.5 A5:1 G5:.5 E5:.5 C#5:1 A4:1 -:1 '
    B = 'Bb5:.5 A5:.5 G5:.5 E5:.5 C#5:1 A4:1 G5:.5 F5:.5 E5:.5 D5:.5 C#5:1 E5:1 D5:1.5 F5:.5 A5:2 D5:2 -:2 '
    C = 'G5:1 Bb5:.5 D6:.5 C6:.5 Bb5:.5 G5:1 D5:1 G5:1 Bb5:1 G5:1 A5:1 F5:.5 D5:.5 F5:1 A5:1 D5:2 -:2 '
    D = 'G#5:.5 B5:.5 D6:.5 B5:.5 G#5:1 E5:1 F5:.5 E5:.5 D5:.5 B4:.5 G#4:1 B4:1 A4:.5 C#5:.5 E5:.5 G5:.5 Bb5:1 A5:1 G5:.5 E5:.5 C#5:1 A4:1 -:1 '
    s.line(pluck, A + B + C + D, 0, 0.8, 0.15, 0.25, swing=0.05, bright=0.75)
    s.line(bow, 'D5:1.5 E5:.5 F5:1 A5:1 F5:2 D5:2 C#5:1.5 D5:.5 E5:1 G5:1 E5:3 -:1 G5:1.5 F5:.5 E5:1 C#5:1 Bb4:2 A4:2 D5:2 F5:1 A5:1 D5:3 -:1', 64, 0.52, 0.15, 0.45, swing=0.05)
    s.line(bow, 'Bb5:2 A5:1 G5:1 D5:2 G5:2 F5:1.5 E5:.5 D5:1 A4:1 F5:3 -:1 E5:1 G#5:1 B5:1 G#5:1 E5:2 D5:2 C#5:1 E5:1 G5:1 E5:1 A5:2 A4:1 -:1', 96, 0.52, 0.15, 0.45, swing=0.05)
    return s.finish(0.22, 1.0, 12000)


def batak():
    """After midnight: smoky C minor for vibraphone, muted trumpet, brushes and a walking bass. 92 bpm, 16 bars, swung."""
    s = Track(92, 16)
    prog = ['Cm', 'Cm', 'Ab', 'G7', 'Cm', 'Fm', 'Dø', 'G7'] * 2
    walk = {'Cm': 'C2 Eb2 G2 Bb2', 'Ab': 'Ab2 G2 Eb2 C2', 'G7': 'G2 F2 D2 B1', 'Fm': 'F2 Ab2 C3 Ab2', 'Dø': 'D2 F2 Ab2 C3'}
    comp = {'Cm': ['Eb4', 'G4', 'Bb4', 'D5'], 'Ab': ['C4', 'Eb4', 'G4', 'Bb4'], 'G7': ['B3', 'F4', 'Ab4', 'Eb5'], 'Fm': ['Ab3', 'C4', 'Eb4', 'G4'], 'Dø': ['C4', 'F4', 'Ab4', 'C5']}
    vib = lambda n, d, v: mallet(n, d, v, False)
    for i, c in enumerate(prog):
        at = i * 4
        for k, n in enumerate(walk[c].split()):
            s.add(upright(n, 0.55, 0.9 if k % 2 == 0 else 0.75), at + k, 0.9)
        for e, v in ((1.66, 0.5), (3, 0.35)):
            for n in comp[c]:
                s.add(keys(n, 0.5 * s.beat, v), at + e, 0.42, -0.3, 0.4)
        s.add(kick(0.4, 90), at, 0.5)
    s.beatline(brush, 'oxox', 1, 0, 16, gain=0.85, pan=0.3, wet=0.2)
    s.beatline(hat, '.x.x', 1, 0, 16, gain=0.55, pan=0.35)
    for b in range(64):
        s.add(brush(0.35), b + 0.66, 0.5, 0.3, 0.2)
    s.line(vib, 'G5:1 Eb5:.66 C5:.34 D5:1 Eb5:1 C5:2 -:1 G4:1 C5:1 Eb5:.66 G5:.34 Bb5:1 Ab5:1 G5:2 F5:1 D5:1 Eb5:1.5 D5:.5 C5:1 G4:1 Ab4:1 C5:1 F5:2 Ab5:1 F5:.66 D5:.34 C5:1 Ab4:1 B4:3 -:1', 0, 0.62, 0.22, 0.5)
    s.line(brass, '-:1 G4:.66 C5:.34 Eb5:2 D5:.66 C5:.34 Bb4:1 G4:2 Ab4:1.5 C5:.5 Eb5:1 D5:.5 C5:.5 B4:2 D5:1 -:1 Eb5:1.5 C5:.5 G4:2 F4:.66 Ab4:.34 C5:1 Ab4:2 F4:1 Ab4:1 C5:1 D5:1 G4:3 -:1', 32, 0.42, -0.1, 0.55)
    s.line(vib, '-:3 Bb5:.5 G5:.5 -:3 Eb5:.5 G5:.5 -:3 C6:.5 Ab5:.5 -:2 F5:1 -:1 -:3 G5:.5 Bb5:.5 -:3 C6:.5 Ab5:.5 -:4 -:2 D5:1 B4:1', 32, 0.4, 0.35, 0.6)
    return s.finish(0.42, 2.0, 8500)


def vampire():
    """A village asleep under a full moon: church organ, music box and slow strings, a waltz in B minor. 84 bpm, 24 bars of three."""
    s = Track(84, 24, 3)
    prog = ['Bm', 'Bm', 'G', 'F#', 'Bm', 'Em', 'F#', 'F#', 'G', 'D', 'Em', 'Bm', 'C', 'G', 'F#', 'F#', 'Bm', 'Bm', 'G', 'F#', 'Em', 'C', 'F#', 'Bm']
    notes = {'Bm': ('B1', ['F#3', 'B3', 'D4']), 'G': ('G1', ['G3', 'B3', 'D4']), 'F#': ('F#1', ['F#3', 'A#3', 'C#4']), 'Em': ('E2', ['G3', 'B3', 'E4']), 'D': ('D2', ['F#3', 'A3', 'D4']), 'C': ('C2', ['G3', 'C4', 'E4'])}
    for i, c in enumerate(prog):
        low, ch = notes[c]
        at = i * 3
        s.add(bow(low, 3 * s.beat, 0.7), at, 0.6, 0, 0.5)
        for n in ch:
            s.add(pad(n, 3.2 * s.beat, 0.7, 900), at, 0.3, 0.1, 0.6)
        for q in (1, 2):
            for k, n in enumerate(ch):
                s.add(pluck(n, 0.4, 0.5, 0.35), at + q + k * 0.02, 0.34, -0.35, 0.45)
        if i % 4 == 0:
            s.add(bell(low.replace('1', '3').replace('2', '3'), 2.5, 0.5), at, 0.22, 0.3, 0.8)
    box = lambda n, d, v: mallet(n, d, v, False)
    s.line(box, 'F#5:1 B5:1 D6:1 C#6:1.5 B5:.5 A#5:1 B5:2 G5:1 F#5:3 D5:1 F#5:1 B5:1 G5:1.5 F#5:.5 E5:1 C#5:1 E5:1 G5:1 F#5:3', 0, 0.6, 0.25, 0.6)
    s.line(bow, 'B4:2 D5:1 F#5:2 E5:1 G5:1.5 F#5:.5 E5:1 D5:3 E5:1 G5:1 C6:1 B5:2 G5:1 A#5:1.5 G#5:.5 F#5:1 C#5:3', 24, 0.55, -0.15, 0.6)
    s.line(box, 'F#5:1 B5:1 D6:1 F#6:1.5 E6:.5 D6:1 B5:1 D6:1 G6:1 F#6:1 E6:1 C#6:1 G5:1 B5:1 E6:1 E6:1 C6:1 G5:1 A#5:1 C#6:1 F#6:1 B5:3', 48, 0.6, 0.25, 0.65)
    s.line(bow, 'D4:3 F#4:3 G4:3 A#4:3 B4:3 C5:3 C#5:3 B4:3', 48, 0.42, -0.3, 0.6)
    return s.finish(0.6, 2.6, 7000)


def sketch():
    """An art class on a sunny morning: ukulele, whistle-like mallets, claps and pizzicato in G major. 128 bpm, 24 bars."""
    s = Track(128, 24)
    prog = ['G', 'Em', 'C', 'D', 'G', 'B7', 'C', 'D', 'Em', 'Bm', 'C', 'G', 'Am', 'D', 'G', 'D', 'G', 'Em', 'C', 'D', 'C', 'D', 'G', 'G']
    notes = {'G': ('G2', ['G4', 'B4', 'D5', 'G5']), 'Em': ('E2', ['G4', 'B4', 'E5', 'G5']), 'C': ('C2', ['G4', 'C5', 'E5', 'G5']), 'D': ('D2', ['F#4', 'A4', 'D5', 'F#5']), 'B7': ('B1', ['F#4', 'A4', 'D#5', 'B5']), 'Bm': ('B1', ['F#4', 'B4', 'D5', 'F#5']), 'Am': ('A1', ['E4', 'A4', 'C5', 'E5'])}
    for i, c in enumerate(prog):
        low, ch = notes[c]
        at = i * 4
        s.add(upright(low, 0.5, 0.9), at, 0.8)
        s.add(upright(low, 0.3, 0.7), at + 2.5, 0.65)
        for b, v, down in ((0, .8, 1), (1, .6, 1), (1.5, .5, 0), (2.5, .6, 0), (3, .7, 1), (3.5, .5, 0)):
            for k, n in enumerate(ch if down else ch[::-1]):
                s.add(pluck(n, 0.22, v, 0.7), at + b + k * 0.03, 0.34, -0.35, 0.15)
    s.beatline(clap, '.x.x', 1, 0, 24, gain=0.4, pan=0.2, wet=0.2)
    s.beatline(shaker, 'oxox', 0.5, 0, 48, gain=0.45, pan=0.4)
    s.beatline(kick, 'x.o.', 1, 0, 24, gain=0.5)
    s.line(mallet, 'D5:.5 G5:.5 B5:1 A5:.5 G5:.5 E5:1 G5:.5 B5:.5 E6:1 D6:.5 B5:.5 G5:1 C6:1 B5:.5 C6:.5 E6:1 C6:1 A5:1.5 B5:.5 A5:1 -:1 D5:.5 G5:.5 B5:1 D6:1 B5:1 D#6:1 B5:.5 A5:.5 F#5:1 B5:1 E6:.5 D6:.5 C6:.5 B5:.5 C6:1 G5:1 F#5:1 A5:1 D6:1 -:1', 0, 0.7, 0.2, 0.3)
    s.line(pluck, 'E5:1 G5:.5 B5:.5 E6:1 B5:1 D6:1 B5:.5 F#5:.5 B5:2 C6:.5 B5:.5 G5:.5 E5:.5 G5:1 C6:1 B5:2 D5:1 G5:1 C6:1 A5:.5 E5:.5 A5:1 C6:1 B5:.5 A5:.5 F#5:.5 D5:.5 A5:2 G5:3 -:1 F#5:.5 G5:.5 A5:.5 B5:.5 C6:.5 D6:.5 E6:.5 F#6:.5', 32, 0.75, 0.1, 0.3, bright=0.6)
    s.line(mallet, 'G6:1 D6:.5 B5:.5 G5:1 B5:1 E6:1 B5:.5 G5:.5 E5:1 G5:1 C6:.5 E6:.5 G6:1 E6:.5 C6:.5 G5:1 F#6:1 D6:.5 A5:.5 F#5:1 A5:1 E6:1 C6:1 G5:.5 C6:.5 E6:1 D6:1 A5:1 F#5:.5 A5:.5 D6:1 B5:.5 D6:.5 G6:1.5 D6:.5 B5:1 G5:2 -:2', 64, 0.7, 0.2, 0.3)
    return s.finish(0.25, 1.1, 12000)


PIECES = {f.__name__: f for f in (battleship, ludo, categories, chess, backgammon, pisti, batak, vampire, sketch)}

if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for name in sys.argv[1:] or PIECES:
        x = PIECES[name]()
        save(x, OUT / f'{name}.m4a')
        print(name, f'{x.shape[1] / SR:.1f} s', f'{(OUT / f"{name}.m4a").stat().st_size // 1024} KB')
