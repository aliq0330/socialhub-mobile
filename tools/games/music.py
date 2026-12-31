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


def organ(n, d, v=1.0):
    """Drawbar organ with a slow rotating speaker."""
    t = t_(d + 0.05)
    f = hz(n)
    x = sum(a * np.sin(2 * np.pi * f * k * t + 0.25 * np.sin(2 * np.pi * 6.1 * t) * k ** 0.4) for k, a in ((0.5, .5), (1, 1), (1.5, .45), (2, .6), (3, .3), (4, .22), (6, .1)))
    return x * adsr(len(t), 0.012, 0.05, 0.85, 0.05) * v * 0.16


def pool():
    """The hall after midnight: a lazy twelve-bar shuffle in F for organ, muted guitar and upright bass. 104 bpm, 24 bars, swung."""
    s = Track(104, 24)
    prog = ['F7', 'Bb7', 'F7', 'F7', 'Bb7', 'Bb7', 'F7', 'D7', 'Gm', 'C7', 'F7', 'C7'] * 2
    walk = {'F7': ('F2 A2 C3 D3', 'Eb3 D3 C3 A2'), 'Bb7': ('Bb1 D2 F2 G2', 'Ab2 G2 F2 D2'), 'D7': ('D2 F#2 A2 C3', 'D2 F#2 A2 C3'), 'Gm': ('G2 Bb2 D3 F3', 'G2 Bb2 D3 F3'), 'C7': ('C2 E2 G2 Bb2', 'C3 Bb2 G2 E2')}
    comp = {'F7': ['A3', 'Eb4', 'G4'], 'Bb7': ['Ab3', 'D4', 'G4'], 'D7': ['F#3', 'C4', 'F4'], 'Gm': ['F3', 'Bb3', 'D4'], 'C7': ['E3', 'Bb3', 'D4']}
    for i, c in enumerate(prog):
        at = i * 4
        for k, n in enumerate(walk[c][i % 2].split()):
            s.add(upright(n, 0.5, 0.95 if k % 2 == 0 else 0.8), at + k, 0.95)
        for e, d, v in ((0.66, .3, .8), (2, .25, .55), (2.66, .7, .85)):
            for n in comp[c]:
                s.add(organ(n, d * s.beat, v), at + e, 0.5, -0.3, 0.35)
    for b in range(96):
        s.add(hat(0.8 if b % 2 else 0.5), b, 0.45, 0.35)
        s.add(hat(0.45), b + 0.66, 0.4, 0.35)
    s.beatline(kick, 'x.o.', 1, 0, 24, gain=0.6)
    s.beatline(snare, '.x.x', 1, 0, 24, gain=0.3, wet=0.25)
    s.line(pluck, '-:.66 C5:.34 D5:.66 F5:.34 Ab5:.66 A5:.34 F5:1 D5:.66 F5:.34 Ab5:1 G5:.66 F5:.34 D5:1 C5:.66 A4:.34 C5:1 -:2 -:2 -:.66 C5:.34 Eb5:.66 E5:.34 F5:1 D5:.66 F5:.34 Bb5:1.5 Ab5:.5 F5:.66 D5:.34 F5:1 -:2 C5:.66 A4:.34 F4:1 A4:1 C5:1 F#5:.66 A5:.34 C6:1 A5:1 F#5:1 G5:1.5 Bb5:.5 D5:1 F5:1 E5:.66 G5:.34 Bb5:1 G5:.66 E5:.34 C5:1 F5:2 -:2 -:.66 G4:.34 Bb4:.66 B4:.34 C5:1 E5:1', 0, 0.8, 0.2, 0.35, bright=0.4)
    s.line(organ, '[C5,F5]:1.5 [A4,Eb5]:.5 [C5,F5]:2 [D5,Ab5]:1 [D5,G5]:1 [Bb4,F5]:2 [A4,C5]:3 -:1 -:2 [C5,Eb5]:.66 [C5,E5]:.34 [C5,F5]:1 [D5,F5]:2 [D5,Ab5]:2 [Bb4,F5]:3 -:1 [A4,F5]:1 [C5,G5]:1 [C5,A5]:2 [C5,F#5]:3 [C5,A5]:1 [Bb4,G5]:2 [D5,Bb5]:2 [Bb4,E5]:1 [D5,G5]:1 [E5,Bb5]:2 [C5,A5]:1 [C5,F5]:3 [Bb4,E5]:3 -:1', 48, 0.5, 0.1, 0.45)
    s.line(pluck, '-:3 A5:.5 C6:.5 -:3 Ab5:.5 F5:.5 -:4 -:2 C6:.66 A5:.34 F5:1 -:4 -:2 Bb5:.66 Ab5:.34 F5:1 -:4 -:2 F#5:1 C6:1 -:4 -:2 Bb5:1 G5:1 -:4 -:4', 48, 0.6, 0.4, 0.4, bright=0.45)
    return s.finish(0.36, 1.6, 9000)


def whistle(n, d, v=1.0):
    """Someone whistling, with a little breath."""
    t = t_(d + 0.06)
    vib = 1 + 0.006 * np.sin(2 * np.pi * 5.6 * t) * np.clip((t - 0.12) / 0.15, 0, 1)
    ph = 2 * np.pi * np.cumsum(hz(n) * vib * (1 - 0.03 * np.exp(-t * 45))) / SR
    return (np.sin(ph) + 0.05 * np.sin(2 * ph) + 0.05 * lowpass(noise(d + 0.06)[:len(t)], 4000)) * adsr(len(t), 0.035, 0.05, 0.9, 0.06) * v * 0.42


def golf():
    """Holiday course: a sunny bossa in D major for a whistler, nylon strings and a triangle. 132 bpm, 32 bars."""
    s = Track(132, 32)
    prog = ['D', 'D', 'B7', 'B7', 'Em', 'A7', 'D', 'A7', 'D', 'D', 'B7', 'B7', 'Em', 'A7', 'D', 'D7', 'G', 'Gm', 'D', 'B7', 'E7', 'E7', 'A7', 'A7', 'D', 'D', 'B7', 'B7', 'Em', 'A7', 'D', 'A7']
    notes = {'D': ('D2', 'A2', ['F#3', 'A3', 'C#4', 'E4']), 'B7': ('B1', 'F#2', ['D#3', 'A3', 'C#4', 'F#4']), 'Em': ('E2', 'B2', ['G3', 'B3', 'D4', 'F#4']), 'A7': ('A1', 'E2', ['G3', 'C#4', 'E4', 'F#4']), 'D7': ('D2', 'A2', ['F#3', 'C4', 'E4', 'A4']), 'G': ('G2', 'D2', ['F#3', 'B3', 'D4', 'A4']), 'Gm': ('G2', 'D2', ['F3', 'Bb3', 'D4', 'A4']), 'E7': ('E2', 'B2', ['G#3', 'D4', 'F#4', 'B4'])}
    for i, c in enumerate(prog):
        a, b, ch = notes[c]
        at = i * 4
        for n, e, v in ((a, 0, .95), (b, 1.5, .6), (b, 2, .85), (a, 3.5, .6)):
            s.add(upright(n, 0.4, v), at + e, 0.75)
        for e in ((0, 1, 2.5) if i % 2 == 0 else (0.5, 1.5, 3)):
            for k, n in enumerate(ch):
                s.add(pluck(n, 0.3, 0.75, 0.35), at + e + k * 0.012, 0.5, -0.35, 0.25)
    s.beatline(shaker, 'xooxooxo', 0.5, 0, 32, gain=0.5, pan=0.4)
    s.beatline(woodblock, 'x..x..x...x..x..', 0.5, 0, 16, gain=0.32, pan=-0.45)
    s.beatline(kick, 'x..xx..x', 0.5, 0, 32, gain=0.38)
    tune = 'F#5:1.5 E5:.5 D5:1 A5:1 C#6:1.5 B5:.5 A5:2 A5:1.5 F#5:.5 D#5:1 F#5:1 B5:3 -:1 G5:1.5 F#5:.5 E5:1 B5:1 C#6:1 B5:.5 A5:.5 G5:1 E5:1 F#5:3 -:1 -:4 '
    s.line(whistle, tune, 0, 0.75, 0.1, 0.45)
    s.line(whistle, 'F#5:1.5 E5:.5 D5:1 A5:1 D6:1.5 C#6:.5 A5:2 B5:1.5 A5:.5 F#5:1 D#5:1 B5:3 -:1 D6:1.5 B5:.5 G5:1 E5:1 A5:1 G5:.5 F#5:.5 E5:1 C#5:1 D5:3 -:1 -:2 D5:.5 E5:.5 F#5:.5 A5:.5', 32, 0.75, 0.1, 0.45)
    s.line(bow, 'B5:3 A5:1 Bb5:3 G5:1 A5:2 F#5:2 D#5:2 F#5:2 G#5:3 B5:1 D6:2 B5:2 A5:4 G5:2 E5:2', 64, 0.42, -0.1, 0.5)
    s.line(mallet, '-:.5 D6:.5 B5:.5 D6:.5 F#6:2 -:.5 D6:.5 Bb5:.5 D6:.5 G6:2 -:.5 A5:.5 D6:.5 F#6:.5 E6:1 D6:1 C#6:.5 D#6:.5 F#6:1 A6:2 -:.5 B5:.5 E6:.5 G#6:.5 B6:2 A6:1 G#6:1 E6:2 C#6:.5 E6:.5 G6:1 E6:2 A5:.5 C#6:.5 E6:.5 G6:.5 A6:2', 64, 0.42, 0.35, 0.35)
    s.line(whistle, tune, 96, 0.7, 0.1, 0.45)
    for b in range(0, 128, 4):
        s.add(bell('A6', 0.1, 0.25)[:9000], b + 3, 0.18, 0.55, 0.3)
    return s.finish(0.26, 1.2, 12000)


def sub808(n, d, v=1.0):
    t = t_(d + 0.1)
    f = hz(n) * (1 + 0.9 * np.exp(-t * 55))
    return np.tanh(np.sin(2 * np.pi * np.cumsum(f) / SR) * 1.7) * np.exp(-t * 2.2) * np.clip((d + 0.1 - t) / 0.05, 0, 1) * v * 0.62


def hoops():
    """Friday night on the street court: a heavy half-time beat in E minor, brass stabs, a siren lead and the crowd clapping. 94 bpm, 16 bars."""
    s = Track(94, 16)
    low = ['E1', 'E1', 'G1', 'A1', 'E1', 'E1', 'C2', 'B1'] * 2
    for i, r in enumerate(low):
        at = i * 4
        for e, d in ((0, .9), (1.75, .3), (2.5, .8), (3.5, .35)):
            s.add(sub808(r, d * s.beat, 0.95), at + e, 0.85)
    s.beatline(kick, 'x......x..x...o.', 0.25, 0, 16, gain=1.0)
    s.beatline(snare, '....x.......x...', 0.25, 0, 16, gain=0.75, wet=0.25)
    s.beatline(clap, '....x.......x..o', 0.25, 0, 16, gain=0.6, wet=0.3)
    s.beatline(hat, 'x.o.x.oox.o.xoxo', 0.25, 0, 16, gain=0.42, pan=0.3)
    s.line(keys, ' '.join(['[E4,G4,B4]:.5 -:1 [E4,G4,B4]:.25 -:.25 [D4,G4,A4]:.5 -:1.5', '[E4,G4,B4]:.5 -:1 [E4,G4,B4]:.25 -:.25 [D4,F#4,A4]:.5 -:1.5', '[D4,G4,B4]:.5 -:1 [D4,G4,B4]:.25 -:.25 [D4,G4,B4]:.5 -:1.5', '[E4,A4,C5]:.5 -:1 [E4,A4,C5]:.25 -:.25 [D#4,F#4,B4]:.5 -:1.5'] * 4), 0, 0.5, -0.25, 0.3)
    s.line(brass, '[E4,B4,E5]:.5 -:3.5 -:2 [E4,B4,E5]:.25 -:.25 [G4,B4,D5]:.5 [A4,D5]:1 [G4,B4,G5]:.5 -:3.5 [A4,C5,E5]:1 [G4,C5]:.5 [F#4,B4,D#5]:2.5', 16, 0.6, 0.1, 0.35)
    s.line(brass, '[E4,B4,E5]:.5 -:3.5 -:2 [E4,B4,E5]:.25 -:.25 [G4,B4,D5]:.5 [A4,D5]:1 [E4,G4,C5]:.5 -:3.5 [F#4,B4,D#5]:1 -:.5 [F#4,B4,D#5]:.5 [A4,B4,F#5]:2', 48, 0.6, 0.1, 0.35)
    s.line(lead, 'E5:.75 G5:.75 B5:.5 A5:.5 G5:.5 E5:1 -:1 D5:.5 E5:.5 G5:.5 A5:.5 B5:1 D6:.75 B5:.75 G5:.5 A5:.5 B5:.5 G5:1 C6:.75 B5:.75 A5:.5 F#5:1 D#5:1', 32, 0.4, 0.2, 0.4, cut=3200)
    s.line(lead, 'E6:.75 D6:.75 B5:.5 A5:.5 B5:.5 G5:1 -:1 E5:.5 G5:.5 A5:.5 B5:.5 D6:1 C6:.75 B5:.75 G5:.5 E5:.5 G5:.5 C6:1 B5:1.5 A5:.5 F#5:.5 D#5:.5 B4:1', 48, 0.4, 0.2, 0.4, cut=3200)
    for b in (62, 62.5, 63, 63.25, 63.5, 63.75):
        s.add(clap(0.9), b, 0.5, 0, 0.4)
    return s.finish(0.3, 1.2, 12500)


def saw(n, d, v=1.0, cut=2200):
    """Three detuned saw voices, the wide synthesiser of the arcade years."""
    t = t_(d + 0.04)
    f = hz(n)
    x = sum(2 * ((f * k * t + p) % 1) - 1 for k, p in ((1, 0), (1.007, .33), (0.993, .71)))
    return lowpass(x, cut) * adsr(len(t), 0.008, 0.12, 0.65, 0.05) * v * 0.13


def hockey():
    """The arcade at midnight: driving synthwave in F# minor, octave bass, gated chords and a neon lead. 126 bpm, 32 bars."""
    s = Track(126, 32)
    prog = [('F#1', ['F#3', 'A3', 'C#4']), ('D2', ['F#3', 'A3', 'D4']), ('A1', ['E3', 'A3', 'C#4']), ('E2', ['E3', 'G#3', 'B3'])] * 6 + [('B1', ['F#3', 'B3', 'D4']), ('D2', ['F#3', 'A3', 'D4']), ('C#2', ['F3', 'G#3', 'C#4']), ('C#2', ['F3', 'B3', 'C#4'])] * 2
    for i, (b, ch) in enumerate(prog):
        at = i * 4
        n = midi(b)
        for k in range(8):
            s.add(bass(n + (12 if k % 2 else 0), 0.36 * s.beat, 0.95 if k % 4 == 0 else 0.75, 0.5), at + k * 0.5, 0.62)
        for e in (0, 0.75, 1.5, 2.25, 3, 3.5):
            for c in ch:
                s.add(saw(c, 0.22 * s.beat, 0.8, 1900), at + e, 0.55, -0.3 if e % 1.5 == 0 else 0.3, 0.3)
        for c in ch:
            s.add(pad(c, 4 * s.beat, 0.7, 1300), at, 0.55, RNG.uniform(-.5, .5), 0.5)
    s.beatline(kick, 'x...x...x...x...', 0.25, 0, 32, gain=0.95)
    s.beatline(snare, '....x.......x...', 0.25, 8, 30, gain=0.62, wet=0.45)
    s.beatline(hat, '..x...x...x...x.', 0.25, 0, 32, gain=0.55, pan=0.25)
    s.beatline(hat, 'x.oxx.oxx.oxx.ox', 0.25, 64, 16, gain=0.28, pan=-0.35)
    s.line(lambda n, d, v: saw(n, d, v, 4200), 'C#5:1.5 A4:.5 F#4:1 A4:1 D5:1.5 C#5:.5 A4:2 E5:1.5 C#5:.5 A4:1 C#5:1 B4:3 G#4:1 C#5:1.5 A4:.5 F#4:1 C#5:1 F#5:1.5 E5:.5 D5:1 A4:1 C#5:1 E5:1 A5:1 G#5:.5 E5:.5 B4:3 -:1', 16, 0.8, 0.12, 0.5)
    s.line(lambda n, d, v: saw(n, d, v, 4200), 'F#5:.75 F#5:.75 E5:.5 C#5:1 A4:1 F#5:.75 F#5:.75 A5:.5 F#5:1 D5:1 E5:.75 E5:.75 C#5:.5 E5:1 A5:1 G#5:1.5 E5:.5 B4:2 F#5:.75 F#5:.75 E5:.5 C#5:1 F#5:1 A5:.75 A5:.75 B5:.5 A5:1 F#5:1 C#6:1.5 B5:.5 A5:1 E5:1 G#5:2 B5:2', 48, 0.8, -0.1, 0.5)
    arp = {'F#1': 'F#5 C#5 A5 C#5', 'D2': 'F#5 D5 A5 D5', 'A1': 'E5 C#5 A5 C#5', 'E2': 'E5 B4 G#5 B4', 'B1': 'F#5 D5 B5 D5', 'C#2': 'F5 C#5 G#5 C#5'}
    s.line(pluck, ' '.join(f'{n}:.25' for b, _ in prog[20:] for n in arp[b].split() * 4), 80, 0.42, 0.4, 0.45, bright=0.7)
    s.line(lambda n, d, v: saw(n, d, v, 3600), 'D5:2 F#5:1 B5:1 A5:2 F#5:2 G#5:1.5 F5:.5 C#5:1 G#5:1 B5:2 F5:2 D5:1 F#5:1 B5:1 D6:1 C#6:2 A5:2 G#5:1 F5:1 G#5:1 B5:1 C#6:4', 96, 0.75, 0, 0.6)
    s.beatline(lambda v=1.0: tom('A2', v), 'x.x.x.xxx.xxxxxx', 0.25, 124, 1, gain=0.55, wet=0.4)
    return s.finish(0.34, 1.6, 13000)


def headball():
    """Match day: a stadium samba in Bb major, whistles, big drums, brass and a tune the stands can sing. 138 bpm, 32 bars."""
    s = Track(138, 32)
    prog = ['Bb', 'Bb', 'Eb', 'F', 'Bb', 'Gm', 'Cm', 'F'] * 2 + ['Eb', 'F', 'Dm', 'Gm', 'Cm', 'F', 'Bb', 'Bb7'] + ['Eb', 'F', 'Bb', 'Gm', 'Cm', 'F', 'Bb', 'F']
    notes = {'Bb': ('Bb1', 'F2', ['Bb3', 'D4', 'F4']), 'Eb': ('Eb2', 'Bb1', ['Bb3', 'Eb4', 'G4']), 'F': ('F2', 'C2', ['A3', 'C4', 'F4']), 'Gm': ('G2', 'D2', ['Bb3', 'D4', 'G4']), 'Cm': ('C2', 'G2', ['C4', 'Eb4', 'G4']), 'Dm': ('D2', 'A2', ['A3', 'D4', 'F4']), 'Bb7': ('Bb1', 'F2', ['Ab3', 'D4', 'F4'])}
    for i, c in enumerate(prog):
        a, b, ch = notes[c]
        at = i * 4
        for n, e, v in ((a, 0, 1), (a, 1.5, .7), (b, 2, .9), (b, 3.5, .7)):
            s.add(bass(n, 0.4 * s.beat, v, 0.35), at + e, 0.7)
        for e in (0.5, 1, 1.75, 2.5, 3.25):
            for k, n in enumerate(ch):
                s.add(pluck(n, 0.12, 0.7, 0.8), at + e + k * 0.01, 0.5, 0.35)
        s.add(tom('F2', 1.0), at + 1, 0.75, -0.1, 0.25)
        s.add(tom('Bb1', 1.0), at + 3, 0.95, -0.1, 0.25)
    s.beatline(shaker, 'xoxxxoxxxoxxxoxx', 0.25, 0, 32, gain=0.6, pan=0.4)
    s.beatline(snare, 'x..x..x.o.x.x..o', 0.25, 0, 32, gain=0.3, wet=0.15)
    s.beatline(kick, 'x...x...x...x...', 0.25, 0, 32, gain=0.55)
    s.beatline(woodblock, 'x.x..x.x.x..x.x.', 0.25, 0, 32, gain=0.4, pan=-0.45)
    s.beatline(clap, '....x...x...x.x.', 0.25, 64, 16, gain=0.5, wet=0.35)
    sing = 'F5:1 F5:.5 D5:.5 F5:1 Bb5:1 G5:.5 F5:.5 D5:1 F5:2 G5:1 G5:.5 Eb5:.5 G5:1 Bb5:1 A5:.5 G5:.5 F5:1 C5:2 F5:1 F5:.5 D5:.5 F5:1 Bb5:1 D6:.5 C6:.5 Bb5:1 G5:2 Eb5:.5 G5:.5 C6:1 Bb5:.5 G5:.5 Eb5:1 F5:1 A5:1 C6:1 -:1 '
    s.line(brass, sing, 0, 0.7, -0.05, 0.35)
    s.line(brass, sing, 32, 0.6, -0.05, 0.35)
    s.line(brass, ' '.join('D5:1 D5:.5 Bb4:.5 D5:1 F5:1 Eb5:.5 D5:.5 Bb4:1 D5:2 Eb5:1 Eb5:.5 Bb4:.5 Eb5:1 G5:1 F5:.5 Eb5:.5 C5:1 A4:2 D5:1 D5:.5 Bb4:.5 D5:1 F5:1 G5:.5 G5:.5 D5:1 Bb4:2 C5:.5 Eb5:.5 G5:1 G5:.5 Eb5:.5 C5:1 C5:1 F5:1 A5:1 -:1'.split()), 32, 0.45, 0.3, 0.35)
    s.line(lambda n, d, v: mallet(n, d, v, False), 'G5:.5 Bb5:.5 Eb6:1 D6:.5 Bb5:.5 G5:1 A5:.5 C6:.5 F6:1 Eb6:.5 C6:.5 A5:1 F5:.5 A5:.5 D6:1 C6:.5 A5:.5 F5:1 G5:.5 Bb5:.5 D6:1 G6:1 D6:1 Eb6:.5 C6:.5 G5:1 C6:.5 Eb6:.5 G6:1 F6:.5 C6:.5 A5:1 C6:1 F6:1 D6:1 Bb5:.5 D6:.5 F6:2 D6:.5 Bb5:.5 Ab5:.5 F5:.5 D5:2', 64, 0.55, 0.25, 0.35)
    s.line(brass, '[Eb4,Bb4]:.5 -:1 [Eb4,Bb4]:.5 -:2 [F4,C5]:.5 -:1 [F4,C5]:.5 -:2 [D4,A4]:.5 -:1 [D4,A4]:.5 -:2 [G4,D5]:.5 -:1 [G4,D5]:.5 -:2 [G4,Eb5]:.5 -:1 [G4,Eb5]:.5 -:2 [A4,F5]:.5 -:1 [A4,F5]:.5 -:2 [Bb4,F5]:1 [Bb4,D5]:1 [F4,Bb4]:2 [Ab4,D5]:3 -:1', 64, 0.5, -0.2, 0.3)
    s.line(brass, 'G5:1.5 Bb5:.5 Eb6:2 F5:1.5 A5:.5 C6:2 D6:1 C6:.5 Bb5:.5 F5:2 G5:1 Bb5:.5 D6:.5 G5:2 Eb5:1 G5:.5 C6:.5 Eb6:2 D6:.5 C6:.5 A5:1 F5:1 A5:1 Bb5:1 Bb5:.5 C6:.5 D6:1 Bb5:1 C6:2 -:2', 96, 0.7, 0, 0.4)
    for b in (30, 31, 62, 63, 126, 126.5, 127):
        t = t_(0.22)
        s.add(np.sin(2 * np.pi * (2350 + 120 * np.sin(2 * np.pi * 32 * t)) * t) * np.clip(t / .02, 0, 1) * np.clip((.22 - t) / .05, 0, 1) * 0.2, b, 0.45, 0.3, 0.4)
    return s.finish(0.26, 1.2, 12500)


def ney(n, d, v=1.0):
    """A reed flute: a soft tone wrapped in breath, the pitch arrives from a little below."""
    f = hz(n)
    L = d + 0.18
    t = t_(L)
    ph = 2 * np.pi * np.cumsum(f * (1 - 0.018 * np.exp(-t * 22) + 0.005 * np.sin(2 * np.pi * 5.1 * t) * np.minimum(1, t / 0.5))) / SR
    out = np.sin(ph) + 0.42 * np.sin(2 * ph + .4) + 0.2 * np.sin(3 * ph) + 0.07 * np.sin(4 * ph)
    air = bandpass(noise(L)[:len(t)], f * 0.9, f * 3.2) * (0.35 + 0.9 * np.exp(-t * 14))
    return (out * 0.8 + air * 0.55) * adsr(len(t), 0.07, 0.12, 0.85, 0.2) * v * 0.34


def zil(v=1.0):
    """Finger cymbals."""
    t = t_(0.9)
    return sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t * k) for f, a, k in ((3120, 1, 6), (4730, .6, 8), (7210, .4, 12))) * v * 0.16


def korebe():
    """An afternoon in the palace: a light nine-eight (2+2+2+3) in nikriz on G for kanun, oud and ney, bendir and finger cymbals. 28 bars."""
    s = Track(204, 28, 9)
    low = {'G': ('G2', 'D3'), 'Cm': ('C3', 'G2'), 'D': ('D3', 'A2'), 'Bb': ('Bb2', 'F3'), 'F': ('F2', 'C3')}
    tri = {'G': ['G4', 'Bb4', 'D5'], 'Cm': ['A4', 'C#5', 'E5'], 'D': ['A4', 'D5', 'F5'], 'Bb': ['Bb4', 'D5', 'F5'], 'F': ['A4', 'C5', 'F5']}
    prog = ['G', 'G', 'Cm', 'G', 'D', 'Bb', 'Cm', 'G'] * 2 + ['Bb', 'F', 'D', 'G', 'Bb', 'F', 'Cm', 'G'] + ['G', 'G', 'D', 'G']
    for i, c in enumerate(prog):
        at = i * 9
        a, b = low[c] if c != 'Cm' else ('A2', 'E3')
        s.add(pluck(a, 0.5, 0.95, 0.3), at, 0.72, -0.1, 0.25)
        s.add(pluck(b, 0.4, 0.7, 0.3), at + 4, 0.6, -0.1, 0.25)
        s.add(pluck(a, 0.4, 0.75, 0.3), at + 6, 0.6, -0.1, 0.25)
        x, y, z = tri[c]
        for e, n in zip((1, 2, 3, 5, 7, 8), (x, y, z, y, z, x)):
            s.add(pluck(midi(n) + 12, 0.12, 0.5 + 0.12 * (e == 2), 0.95), at + e, 0.3, 0.45, 0.45)
        if i >= 8:
            for n, p in ((x, -.45), (z, .45)):
                s.add(pad(midi(n) - 12, 9 * s.beat, 0.7, 900), at, 0.5, p, 0.55)
        s.add(dum(0.9), at, 0.5, 0, 0.25)
        s.add(dum(0.6), at + 4, 0.42, 0, 0.25)
        s.add(dum(0.75), at + 6, 0.45, 0, 0.25)
        for e, v in ((2, .7), (3, .35), (5, .4), (7, .45), (8, .7)):
            s.add(tek(v), at + e, 0.34, 0.2, 0.25)
        if i % 2 == 1:
            s.add(zil(0.9), at + 6, 0.5, -0.4, 0.5)
            s.add(zil(0.6), at + 8, 0.45, -0.4, 0.5)
        if i >= 16:
            s.beatline(shaker, 'xoxoxoxoo', 1, at, gain=0.3, pan=0.5)
    A = 'D5:2 C#5:1 D5:1 E5:1 D5:1 C#5:1 Bb4:2 A4:1 Bb4:1 C#5:2 Bb4:2 A4:1 G4:2 A4:2 C#5:1 E5:1 D5:1 C#5:1 Bb4:1 A4:2 Bb4:2 A4:1 Bb4:1 G4:3 -:2 '
    B = 'D5:1 E5:1 F5:2 E5:1 D5:1 F5:1 E5:1 D5:1 F5:2 D5:1 C5:1 Bb4:2 C5:1 D5:2 E5:2 C#5:1 D5:1 E5:1 D5:1 C#5:1 Bb4:1 A4:1 Bb4:1 G4:1 A4:1 G4:4 -:2 '
    s.line(pluck, A + B, 0, 0.78, -0.15, 0.4, bright=0.6)
    s.line(ney, 'D5:6 -:3 G5:4 F5:2 E5:3 E5:4 C#5:2 A4:3 G4:7 -:2 '.replace(' ', ' '), 72, 0.55, 0.12, 0.7)
    s.line(ney, B, 108, 0.62, 0.12, 0.65)
    s.line(pluck, A + B, 72, 0.5, -0.25, 0.4, bright=0.6)
    C = 'F5:2 G5:1 F5:1 D5:2 Bb4:3 C5:2 D5:1 C5:1 A4:2 F4:3 A4:1 D5:1 F5:2 E5:1 D5:1 E5:1 F5:1 E5:1 D5:6 -:3 F5:2 G5:1 A5:1 Bb5:2 A5:1 G5:1 F5:1 A5:2 G5:1 F5:1 C5:2 F5:3 E5:1 D5:1 C#5:2 E5:2 D5:1 C#5:1 A4:1 G4:7 -:2 '
    s.line(ney, C, 144, 0.68, 0.1, 0.7)
    s.line(lambda n, d, v: pluck(midi(n) + 12, d, v, 0.9), C, 144, 0.3, 0.35, 0.5)
    s.line(pluck, 'D5:1 C#5:1 D5:1 E5:1 D5:2 Bb4:3 A4:1 Bb4:1 C#5:1 Bb4:1 A4:2 G4:3 A4:1 D5:1 F5:1 E5:1 D5:1 C5:1 Bb4:1 A4:2 G4:4 D4:2 G4:3', 216, 0.75, -0.15, 0.45, bright=0.6)
    return s.finish(0.42, 2.0, 9500)


def bowling():
    """Saturday night at the neon lanes: disco in A minor, a chopping guitar, octave bass, strings and brass. 120 bpm, 32 bars."""
    s = Track(120, 32)
    prog = ['Am', 'D', 'G', 'C', 'F', 'Bdim', 'E7', 'E7'] * 2 + ['F', 'G', 'Em', 'Am', 'F', 'G', 'Am', 'Am'] + ['Am', 'D', 'G', 'C', 'F', 'Bdim', 'E7', 'E7']
    ch = {'Am': ('A1', ['A4', 'C5', 'E5', 'G5']), 'D': ('D2', ['A4', 'C5', 'D5', 'F#5']), 'G': ('G1', ['G4', 'B4', 'D5', 'E5']), 'C': ('C2', ['G4', 'B4', 'C5', 'E5']), 'F': ('F1', ['A4', 'C5', 'E5', 'F5']), 'Bdim': ('B1', ['A4', 'B4', 'D5', 'F5']), 'E7': ('E1', ['G#4', 'B4', 'D5', 'E5']), 'Em': ('E1', ['G4', 'B4', 'D5', 'E5'])}
    for i, c in enumerate(prog):
        at = i * 4
        low, up = ch[c]
        n = midi(low)
        for k in range(8):
            s.add(bass(n + (12 if k % 2 else 0), 0.3 * s.beat, 0.95 if k % 2 == 0 else 0.75, 0.35), at + k * 0.5, 0.62)
        for e, v in ((0, .5), (0.5, .9), (0.75, .5), (1.5, .85), (2, .5), (2.5, .9), (3, .5), (3.25, .7), (3.5, .85)):
            for k, m in enumerate(up[1:]):
                s.add(pluck(m, 0.09, v, 0.85), at + e + k * 0.008, 0.36, -0.45, 0.15)
        for m in up[:3]:
            s.add(pad(m, 4 * s.beat, 0.55, 1900), at, 0.42, RNG.uniform(-.6, .6), 0.5)
    s.beatline(kick, 'x...x...x...x...', 0.25, 0, 32, gain=0.95)
    s.beatline(snare, '....x.......x...', 0.25, 0, 32, gain=0.5, wet=0.3)
    s.beatline(clap, '....x.......x...', 0.25, 32, 24, gain=0.5, wet=0.3)
    s.beatline(hat, '..x...x...x...x.', 0.25, 0, 32, gain=0.55, pan=0.3)
    s.beatline(shaker, 'xoxoxoxoxoxoxoxo', 0.25, 32, 24, gain=0.3, pan=-0.4)
    s.line(bow, 'E5:1.5 G5:.5 A5:1 G5:1 F#5:1.5 A5:.5 D6:2 B5:1.5 A5:.5 G5:1 B5:1 G5:3 E5:1 A5:1.5 G5:.5 F5:1 A5:1 F5:1 A5:1 B5:1 D6:1 B5:2 G#5:2 E5:3 -:1', 0, 0.42, 0.1, 0.5)
    s.line(brass, '-:3 [E5,A5]:.5 [G5,C6]:.5 -:3 [F#5,A5]:.5 [F#5,D6]:.5 -:3 [D5,G5]:.5 [D5,B5]:.5 -:3 [E5,G5]:.5 [E5,C6]:.5 -:3 [C5,F5]:.5 [C5,A5]:.5 -:3 [D5,F5]:.5 [F5,B5]:.5 [E5,G#5]:.5 -:.5 [E5,G#5]:.5 -:.5 [G#5,B5]:1 [G#5,D6]:1 [G#5,E6]:1.5 -:2.5', 32, 0.5, 0.2, 0.35)
    s.line(lead, 'A5:.75 E5:.75 G5:.5 A5:1 C6:1 A5:.75 F#5:.75 A5:.5 D6:2 B5:.75 G5:.75 A5:.5 B5:1 D6:1 E6:1.5 D6:.5 C6:2 A5:.75 F5:.75 G5:.5 A5:1 C6:1 B5:.75 F5:.75 A5:.5 B5:2 G#5:1 B5:1 D6:1 E6:1 E6:3 -:1', 32, 0.42, 0.15, 0.4, cut=3000)
    s.line(bow, 'C6:2 A5:2 B5:2 D6:2 G5:2 B5:2 A5:4 C6:2 F6:2 D6:2 B5:2 C6:2 E6:2 A5:4', 64, 0.42, 0, 0.55)
    s.line(keys, '-:.5 [C5,F5,A5]:.5 -:1 [C5,F5,A5]:.5 -:1.5 -:.5 [B4,D5,G5]:.5 -:1 [B4,D5,G5]:.5 -:1.5 -:.5 [B4,E5,G5]:.5 -:1 [B4,E5,G5]:.5 -:1.5 -:.5 [C5,E5,A5]:.5 -:1 [C5,E5,A5]:.5 -:1.5 ' * 2, 64, 0.45, -0.2, 0.35)
    s.line(lead, 'A5:.75 E5:.75 G5:.5 A5:1 C6:1 A5:.75 F#5:.75 A5:.5 D6:2 B5:.75 G5:.75 A5:.5 B5:1 D6:1 E6:1.5 D6:.5 C6:2 A5:.5 C6:.5 F6:.5 C6:.5 A5:1 C6:1 B5:.5 D6:.5 F6:.5 D6:.5 B5:2 G#5:.5 B5:.5 D6:.5 E6:.5 G#6:2 E6:2 -:2', 96, 0.42, 0.15, 0.4, cut=3400)
    s.line(brass, '[E5,A5]:.5 -:3.5 [F#5,A5]:.5 -:3.5 [D5,G5]:.5 -:3.5 [E5,G5]:.5 -:3.5 [F5,A5]:.5 -:3.5 [F5,B5]:.5 -:3.5 [E5,G#5]:.5 -:1.5 [G#5,B5]:2 [G#5,E6]:1 -:3', 96, 0.5, 0.3, 0.35)
    s.beatline(lambda v=1.0: tom('G2', v), 'x.xxx.x.xxxxxxxx', 0.25, 124, 1, gain=0.5, wet=0.4)
    return s.finish(0.3, 1.4, 12500)


def colorstorm():
    """A game of cards while the weather turns: marimba riffs, frame drums and pizzicato in D minor, a sunny middle in F. 128 bpm, 32 bars."""
    s = Track(128, 32)
    prog = ['Dm', 'Dm', 'Bb', 'A7', 'Dm', 'Gm', 'A7', 'Dm'] * 2 + ['F', 'C', 'Gm', 'Bb', 'F', 'C', 'A7', 'A7'] + ['Dm', 'Dm', 'Bb', 'A7', 'Dm', 'Gm', 'A7', 'Dm']
    ch = {'Dm': ('D2', ['D4', 'F4', 'A4']), 'Bb': ('Bb1', ['D4', 'F4', 'Bb4']), 'A7': ('A1', ['C#4', 'G4', 'A4']), 'Gm': ('G1', ['D4', 'G4', 'Bb4']), 'F': ('F1', ['C4', 'F4', 'A4']), 'C': ('C2', ['C4', 'E4', 'G4'])}
    for i, c in enumerate(prog):
        at = i * 4
        low, up = ch[c]
        for e, v in ((0, .95), (1.5, .7), (2.5, .8), (3.5, .55)):
            s.add(upright(low, 0.42, v), at + e, 0.85)
        for e in (0.5, 1, 2, 3):
            for k, m in enumerate(up):
                s.add(pluck(m, 0.12, 0.7, 0.4), at + e + k * 0.01, 0.42, -0.4, 0.2)
        if 8 <= i:
            for m in up:
                s.add(pad(m, 4 * s.beat, 0.6, 1200), at, 0.45, RNG.uniform(-.6, .6), 0.5)
    s.beatline(dum, 'x..x..x.x..x.x..', 0.25, 0, 32, gain=0.62, wet=0.2)
    s.beatline(tek, '..x..x....x.x.xo', 0.25, 0, 32, gain=0.4, pan=0.35, wet=0.2)
    s.beatline(shaker, 'xooxooxooxooxoxo', 0.25, 32, 24, gain=0.36, pan=-0.4)
    s.beatline(kick, 'x...x...x...x...', 0.25, 64, 16, gain=0.55)
    s.beatline(clap, '....x.......x...', 0.25, 64, 16, gain=0.36, wet=0.3)
    riff = 'D5:.5 F5:.25 A5:.25 D6:.5 A5:.5 F5:.5 A5:.5 D5:1 D5:.5 F5:.25 A5:.25 E6:.5 D6:.5 C6:.5 A5:.5 F5:1 D5:.5 F5:.25 Bb5:.25 D6:.5 Bb5:.5 F5:.5 D5:.5 F5:1 E5:.5 G5:.25 A5:.25 C#6:.5 A5:.5 G5:.5 E5:.5 C#5:1 D5:.5 F5:.25 A5:.25 D6:.5 A5:.5 F6:.5 D6:.5 A5:1 G5:.5 Bb5:.25 D6:.25 G6:.5 D6:.5 Bb5:.5 G5:.5 Bb5:1 A5:.5 C#6:.25 E6:.25 G6:.5 E6:.5 C#6:.5 A5:.5 G5:.5 E5:.5 D5:1 A5:1 D6:1 -:1 '
    s.line(mallet, riff, 0, 0.72, 0.15, 0.25)
    s.line(mallet, riff, 32, 0.68, 0.15, 0.25)
    s.line(bow, 'A5:3 F5:1 D5:2 A5:2 Bb5:3 F5:1 G5:2 E5:2 A5:2 D6:2 Bb5:2 G5:2 C#6:2 E6:2 D6:3 -:1', 32, 0.42, -0.1, 0.5)
    s.line(whistle, 'A5:1 C6:1 F6:1.5 E6:.5 G5:1 C6:1 E6:2 D6:1.5 Bb5:.5 G5:1 Bb5:1 D6:3 C6:1 A5:1 C6:1 F6:1 A6:1 G6:1.5 E6:.5 C6:2 C#6:1 E6:1 A5:1 C#6:1 E6:3 -:1', 64, 0.62, 0.1, 0.45)
    s.line(mallet, '[A5,C6]:.5 -:.5 [A5,C6]:.5 -:.5 [F5,A5]:1 -:1 [G5,C6]:.5 -:.5 [G5,C6]:.5 -:.5 [E5,G5]:1 -:1 [G5,Bb5]:.5 -:.5 [G5,Bb5]:.5 -:.5 [D5,G5]:1 -:1 [F5,Bb5]:.5 -:.5 [F5,Bb5]:.5 -:.5 [D5,F5]:1 -:1 ' * 2, 64, 0.42, 0.4, 0.3)
    s.line(mallet, riff, 96, 0.72, 0.15, 0.25)
    s.line(whistle, '-:4 -:3 D6:1 F6:1.5 D6:.5 Bb5:2 C#6:1 E6:1 A5:2 F6:1.5 E6:.5 D6:2 D6:1 G6:1 F6:1 D6:1 E6:1 C#6:1 A5:2 D6:3 -:1', 96, 0.55, -0.15, 0.45)
    s.beatline(lambda v=1.0: tom('D2', v), 'x..x..x.xxx.xxxx', 0.25, 92, 1, gain=0.5, wet=0.4)
    return s.finish(0.3, 1.3, 12000)


def forbidden():
    """The quiz that must not be answered: a sly walking bass, finger snaps, muted stabs and an organ that knows the word. 116 bpm, 24 bars, swung."""
    s = Track(116, 24)
    prog = ['Cm', 'Cm', 'Fm', 'Cm', 'Ab', 'G7', 'Cm', 'G7'] * 2 + ['Eb', 'Bb', 'Ab', 'G7', 'Cm', 'D7', 'G7', 'G7']
    walk = {'Cm': ('C2 Eb2 F2 F#2', 'G2 F2 Eb2 B1'), 'Fm': ('F2 Ab2 C3 D3', 'F2 Ab2 C3 D3'), 'Ab': ('Ab1 C2 Eb2 F#2', 'Ab1 C2 Eb2 F#2'), 'G7': ('G1 B1 D2 F2', 'G2 F2 D2 B1'), 'Eb': ('Eb2 G2 Bb2 C3', 'Eb2 G2 Bb2 C3'), 'Bb': ('Bb1 D2 F2 A2', 'Bb1 D2 F2 A2'), 'D7': ('D2 F#2 A2 C3', 'D2 F#2 A2 C3')}
    comp = {'Cm': ['Eb4', 'Bb4', 'D5'], 'Fm': ['Eb4', 'Ab4', 'D5'], 'Ab': ['F#4', 'C5', 'Eb5'], 'G7': ['F4', 'B4', 'Eb5'], 'Eb': ['D4', 'G4', 'Bb4'], 'Bb': ['D4', 'Ab4', 'C5'], 'D7': ['F#4', 'C5', 'E5']}
    for i, c in enumerate(prog):
        at = i * 4
        for k, n in enumerate(walk[c][i % 2].split()):
            s.add(upright(n, 0.46, 0.95 if k % 2 == 0 else 0.8), at + k, 0.95)
        for e, d, v in ((1.66, .16, .75), (3, .2, .6)) if i % 2 == 0 else ((0.66, .16, .6), (2.66, .3, .8)):
            for n in comp[c]:
                s.add(organ(n, d, v), at + e, 0.42, -0.3, 0.35)
    for b in range(96):
        if b % 2:
            s.add(clap(0.5), b, 0.3, 0.3, 0.3)
        s.add(hat(0.4), b, 0.3, -0.3)
        s.add(hat(0.3), b + 0.66, 0.3, -0.3)
    s.beatline(brush, 'x.x.', 1, 32, 16, gain=0.4)
    s.beatline(kick, 'x.o.', 1, 32, 16, gain=0.45)
    s.line(pluck, 'C5:.66 Eb5:.34 G5:1 -:.66 F#5:.34 F5:.66 Eb5:.34 C5:1 -:2 -:1 F5:.66 Ab5:.34 C6:1 -:.66 B5:.34 Bb5:.66 Ab5:.34 G5:1 Eb5:1 -:2 Ab5:.66 C6:.34 Eb6:1 D6:.66 C6:.34 Ab5:1 B5:.66 D6:.34 F6:1 Eb6:.66 D6:.34 B5:1 C6:1 -:1 G5:.66 F#5:.34 F5:.66 Eb5:.34 D5:1 B4:1 -:2', 0, 0.7, 0.15, 0.3, bright=0.5)
    s.line(brass, '-:3 [G4,C5,Eb5]:.3 -:.7 -:4 -:3 [Ab4,C5,F5]:.3 -:.7 -:4 -:3 [C5,Eb5,F#5]:.3 -:.7 -:3 [B4,D5,F5]:.3 -:.7 [C5,Eb5,G5]:.3 -:3.7 [B4,F5,G5]:.3 -:.7 [B4,F5,G5]:.3 -:2.7', 32, 0.42, 0.35, 0.3)
    s.line(mallet, 'G5:.66 Ab5:.34 G5:.66 Eb5:.34 C5:1 -:1 -:.66 Eb5:.34 F5:.66 F#5:.34 G5:1 -:1 Ab5:.66 Bb5:.34 Ab5:.66 F5:.34 C5:1 -:1 G5:.66 Eb5:.34 C5:1 -:2 C6:.66 Bb5:.34 Ab5:.66 F#5:.34 Eb5:1 -:1 D5:.66 F5:.34 B5:1 G5:1 -:1 C6:.66 B5:.34 C6:.66 G5:.34 Eb5:1 C5:1 D5:1 B4:1 -:2', 32, 0.62, -0.1, 0.3)
    s.line(whistle, 'Bb5:1.66 G5:.34 Eb5:1 G5:1 F5:1.66 D5:.34 Bb5:2 C6:1.66 Ab5:.34 Eb5:1 Ab5:1 G5:3 -:1 Eb6:1 D6:.66 C6:.34 G5:2 F#5:1 A5:1 C6:1 D6:1 B5:1.66 G5:.34 B5:1 D6:1 F6:2 -:2', 64, 0.5, 0.1, 0.45)
    s.line(organ, '[G4,Bb4]:4 [F4,Bb4]:4 [Eb4,Ab4]:4 [F4,B4]:4 [Eb4,G4]:4 [F#4,A4]:4 [F4,B4]:4 [F4,B4]:2 -:2', 64, 0.4, -0.35, 0.5)
    return s.finish(0.28, 1.3, 10500)


def starship():
    """Night shift far from home: a slow pulse in D minor at 92, glassy fifths, a low doubt under it, one lonely line. 28 bars."""
    s = Track(92, 28, 4)
    prog = ['Dm', 'Dm', 'Bb', 'A', 'Dm', 'Gm', 'Bb', 'A'] * 3 + ['Gm', 'Bb', 'A', 'Dm']
    low = {'Dm': 'D2', 'Bb': 'Bb1', 'A': 'A1', 'Gm': 'G1'}
    tri = {'Dm': ['D4', 'F4', 'A4'], 'Bb': ['D4', 'F4', 'Bb4'], 'A': ['C#4', 'E4', 'A4'], 'Gm': ['D4', 'G4', 'Bb4']}
    for i, c in enumerate(prog):
        at = i * 4; full = i >= 8
        for k in range(8):
            v = (1, .45, .65, .45, .9, .45, .65, .55)[k]
            s.add(bass(low[c] if k not in (3, 6) else midi(low[c]) + 12, .26, v, .22), at + k * .5, 0.52, 0, 0.12)
        for n, p in zip(tri[c], (-.5, .1, .5)): s.add(pad(midi(n) - (0 if i % 2 else 12), 4 * s.beat, 0.8, 1100 if full else 750), at, 0.55, p, 0.6)
        x, y, z = tri[c]
        for e, n in zip((0, .75, 1.5, 2.25, 3), (z, x, y, z, y)): s.add(mallet(midi(n) + 12, .5, .5 + .2 * (e == 0), False), at + e, 0.26, 0.42 * (-1) ** int(e * 4), 0.6)
        s.add(kick(0.7), at, 0.42, 0, 0.08)
        if full:
            s.add(kick(0.5), at + 2.5, 0.36, 0, 0.08)
            s.add(clap(0.35), at + 2, 0.3, 0.1, 0.45)
            s.beatline(hat, '..o...o.', .5, at, gain=0.24, pan=0.3)
        if i % 4 == 3: s.add(tom('A2', .8), at + 3, 0.4, -.3, 0.4); s.add(tom('D2', .9), at + 3.5, 0.45, .3, 0.4)
        if i % 8 == 0: s.add(bell('D6', 3, .5), at, 0.24, -0.3, 0.8)
    s.line(lead, '-:2 A5:2 F5:3 E5:1 D5:4 C#5:3 -:1 -:2 D5:1 F5:1 G5:3 A5:1 Bb5:2 A5:1 G5:1 A5:3 -:1', 32, 0.3, 0.15, 0.7)
    s.line(lead, 'D6:3 C6:1 A5:4 Bb5:3 A5:1 E5:4 F5:3 E5:1 D5:2 Bb5:2 A5:2 G5:1 F5:1 E5:3 -:1', 64, 0.32, -0.15, 0.7)
    s.line(lead, '-:1 G5:1 Bb5:2 D6:3 C6:1 C#6:2 A5:2 D6:3 -:1', 96, 0.32, 0.1, 0.75)
    return s.finish(0.36, 2.2, 9000)


def giantball():
    """The street before kick-off: a broken beat at 164, a growling bass that slides, neon chords and a tune for four voices to shout. F minor, 48 bars."""
    s = Track(164, 48)
    prog = ['Fm', 'Fm', 'Db', 'Eb', 'Fm', 'Ab', 'Db', 'C'] * 6
    low = {'Fm': 'F1', 'Db': 'Db2', 'Eb': 'Eb2', 'Ab': 'Ab1', 'C': 'C2'}
    tri = {'Fm': ['Ab4', 'C5', 'F5'], 'Db': ['Ab4', 'Db5', 'F5'], 'Eb': ['G4', 'Bb4', 'Eb5'], 'Ab': ['Ab4', 'C5', 'Eb5'], 'C': ['G4', 'C5', 'E5']}
    for i, c in enumerate(prog):
        at = i * 4; part = i // 8  # 0 opening, 1 beat, 2 tune, 3 breath, 4 tune, 5 everything
        n = low[c]
        if part != 3:
            for e, up, v in ((0, 0, 1), (.75, 0, .7), (1.5, 12, .75), (2.5, 0, .95), (3.25, 7, .7)): s.add(bass(midi(n) + up, .3, v, .75), at + e, .62, 0, .06)
        else:
            s.add(sub808(n, 3.6 * s.beat, .8), at, .6)
        for k, m in enumerate(tri[c]):
            for e in ((.5, 1.25, 2, 3.5) if part % 2 else (0, 1.5, 3)): s.add(saw(m, .16 if part != 3 else .5, .6, 3000 if part > 1 else 1700), at + e, .2, (-.5, .1, .5)[k], .45)
            s.add(pad(midi(m) - 12, 4 * s.beat, .7, 1500), at, .32, (.4, 0, -.4)[k], .6)
        if part in (1, 2, 4, 5):
            for e in (0, 2.5): s.add(kick(1.0, 150, 46, .26), at + e, .85, 0, .05)
            if i % 2: s.add(kick(.8, 150, 46, .22), at + 1.75, .7, 0, .05)
            for e in (1, 3): s.add(snare(1.0, .17), at + e, .55, .05, .22); s.add(clap(.6), at + e, .3, -.1, .3)
        elif part == 0:
            s.add(kick(.9, 150, 46, .26), at, .7); s.add(tom('F2', .9), at + 2.5, .5, .2, .3)
        if i % 8 == 7:
            for k in range(8): s.add(snare(.3 + .08 * k, .1), at + 2 + k * .25, .45, 0, .2)
        if i % 8 == 0: s.add(bell('F6', 2.5, .5), at, .2, .3, .8)
    s.beatline(hat, 'x.xox.xxx.xox.xo', .25, 32, 64, gain=.34, pan=.3)
    s.beatline(hat, 'x.xox.xxx.xox.xo', .25, 128, 64, gain=.36, pan=.3)
    s.beatline(shaker, 'x.x.x.x.', .5, 0, 192, gain=.3, pan=-.4)
    a = 'F5:1.5 Ab5:.5 C6:1 Bb5:1 Ab5:1.5 F5:.5 G5:1 Ab5:1 F5:1.5 Ab5:.5 Db6:1 C6:1 Bb5:1.5 G5:.5 Eb5:2 F5:1.5 Ab5:.5 C6:1 Eb6:1 C6:1.5 Bb5:.5 Ab5:2 Db6:1 C6:1 Bb5:1 Ab5:1 G5:1 E5:1 C5:2'
    for at, g in ((64, .42), (128, .42), (160, .46)): s.line(lead, a, at, g, .1, .4)
    s.line(brass, 'C5:1.5 F5:.5 Ab5:1 G5:1 F5:1.5 C5:.5 Eb5:1 F5:1 Db5:1.5 F5:.5 Ab5:1 Ab5:1 G5:1.5 Eb5:.5 Bb4:2 C5:1.5 F5:.5 Ab5:1 C6:1 Ab5:1.5 G5:.5 Eb5:2 F5:1 Ab5:1 Db5:1 F5:1 E5:1 C5:1 G4:2', 160, .4, -.25, .35)
    s.line(lambda n, d, v: mallet(n, d, v, False), 'C6:.5 F6:.5 C6:.5 Ab5:.5 C6:2 -:2 Ab5:.5 C6:.5 F6:1 Db6:.5 F6:.5 Db6:.5 Ab5:.5 Db6:2 Bb5:.5 Eb6:.5 Bb5:.5 G5:.5 Bb5:2 C6:.5 F6:.5 C6:.5 Ab5:.5 F6:2 Ab5:.5 C6:.5 Eb6:.5 C6:.5 Ab5:2 F6:1 Db6:1 Ab5:2 G5:.5 C6:.5 E6:.5 G6:.5 C6:2', 96, .4, 0, .6)
    return s.finish(.24, 1.1, 13500)


def hideseek():
    """An old school at midnight: a music box in E minor over a walking bass on tiptoe, a clock that ticks, low strings that hold their breath, an owl far away. 96 bpm, 28 bars."""
    s = Track(96, 28)
    low = {'Em': ('E2', 'B2', 'G2', 'B2'), 'Am': ('A1', 'E2', 'C2', 'E2'), 'B': ('B1', 'F#2', 'D#2', 'F#2'), 'C': ('C2', 'G2', 'E2', 'G2'), 'F': ('F2', 'C2', 'A1', 'C2')}
    tri = {'Em': ['E3', 'G3', 'B3'], 'Am': ['E3', 'A3', 'C4'], 'B': ['F#3', 'A3', 'D#4'], 'C': ['E3', 'G3', 'C4'], 'F': ['F3', 'A3', 'C4']}
    prog = ['Em', 'Em', 'C', 'B', 'Em', 'Am', 'F', 'B'] * 2 + ['Am', 'Am', 'Em', 'Em', 'F', 'F', 'B', 'B'] + ['Em', 'C', 'F', 'B']
    for i, c in enumerate(prog):
        at = i * 4
        calm = 16 <= i < 24
        for n, p in zip(tri[c], (-.5, 0, .5)): s.add(pad(n, 4.2 * s.beat, 0.7, 700 if not calm else 950), at, 0.5, p, 0.7)
        if calm: s.add(upright(low[c][0], 0.9, .8), at, 0.75); s.add(upright(low[c][1], 0.5, .55), at + 2.5, 0.7)
        else:
            for k, n in enumerate(low[c]): s.add(upright(n, 0.3, (.9, .55, .75, .55)[k]), at + k, 0.8)
        for e in range(8): s.add(woodblock(.5 if e % 2 else .8, 1650 if e % 2 else 2050), at + e * .5, 0.1 if e % 2 else 0.14, 0.55, 0.45)
        if i % 4 == 3: s.add(tom('E2', 0.5), at + 3, 0.35, -0.2, 0.8)
        if i % 8 == 5: s.line(whistle, 'E4:.75 -:.25 E4:1.4', at + 1, 0.16, 0.7, 1.4)
        if not calm: s.beatline(brush, '..x...x.', 0.5, at, gain=0.16, pan=0.3)
    A = 'B5:.5 G5:.5 E5:1 F#5:.5 G5:.5 B5:1 A5:.5 G5:.5 F#5:.5 E5:.5 B4:2 C6:.5 B5:.5 G5:1 E5:1 G5:1 F#5:.5 A5:.5 D#6:1 B5:2 '
    B = 'B5:.5 G5:.5 E5:1 B5:.5 D6:.5 E6:1 C6:.5 B5:.5 A5:1 E5:1 -:1 F5:.5 A5:.5 C6:1 A5:.5 F5:.5 C5:1 D#5:.5 F#5:.5 B5:1 F#5:1 -:1 '
    s.line(lambda n, d, v: mallet(n, d, v, False), A + B, 0, 0.62, 0.12, 0.7)
    s.line(lambda n, d, v: mallet(n, d, v, False), A + B, 32, 0.5, 0.12, 0.7)
    s.line(pluck, A + B, 32, 0.34, -0.3, 0.5, bright=0.35)
    s.line(bow, 'A3:3 B3:1 C4:3 A3:1 G3:3 F#3:1 E3:4 F3:3 G3:1 A3:3 C4:1 B3:3 A3:1 F#3:4', 64, 0.42, -0.15, 0.8)
    s.line(lambda n, d, v: mallet(n, d, v, False), 'E6:.5 -:1.5 C6:.5 -:1.5 -:4 B5:.5 -:1.5 G5:.5 -:1.5 -:4 C6:.5 -:1.5 A5:.5 -:1.5 -:4 D#6:.5 -:1.5 B5:.5 -:1.5 -:4', 64, 0.4, 0.35, 1.0)
    s.line(lambda n, d, v: mallet(n, d, v, False), 'E5:.5 G5:.5 B5:1 -:2 E5:.5 G5:.5 C6:1 -:2 F5:.5 A5:.5 C6:1 -:2 F#5:.5 A5:.5 D#6:1 -:2', 96, 0.5, 0.12, 0.8)
    return s.finish(0.4, 2.4, 6500)


def estate():
    """Off around the country with the windows down: oud and mandolin over a maksum on the darbuka, walking bass, whistle and strings when the sea comes in sight. D, 118 bpm, 32 bars."""
    s = Track(118, 32)
    low = {'D': ('D2', 'A2', 'F#2'), 'C': ('C2', 'G2', 'E2'), 'G': ('G1', 'D2', 'B1'), 'A': ('A1', 'E2', 'C#2'), 'Bm': ('B1', 'F#2', 'D2'), 'Em': ('E2', 'B2', 'G2'), 'F#': ('F#1', 'C#2', 'A#1')}
    tri = {'D': ['F#4', 'A4', 'D5'], 'C': ['G4', 'C5', 'E5'], 'G': ['G4', 'B4', 'D5'], 'A': ['E4', 'A4', 'C#5'], 'Bm': ['F#4', 'B4', 'D5'], 'Em': ['G4', 'B4', 'E5'], 'F#': ['F#4', 'A#4', 'C#5']}
    prog = ['D', 'D', 'C', 'D', 'G', 'D', 'C', 'A'] * 2 + ['Bm', 'G', 'D', 'A', 'Bm', 'G', 'Em', 'F#'] + ['Bm', 'G', 'D', 'A', 'G', 'C', 'A', 'D']
    for i, c in enumerate(prog):
        at = i * 4
        a, b, m = low[c]
        for e, n, v in ((0, a, .95), (1.5, a, .6), (2, b, .85), (3, m, .7)):
            s.add(upright(n, 0.42, v), at + e, 0.85)
        # The off-beats of a small guitar.
        for e in (0.5, 1.5, 2.5, 3.5):
            for k, n in enumerate(tri[c]):
                s.add(pluck(n, 0.1, 0.5 + 0.1 * (e in (1.5, 3.5)), 0.85), at + e + k * 0.012, 0.34, 0.38, 0.25)
        for e, v in ((0, .95), (2, .8)):
            s.add(dum(v), at + e, 0.5, 0, 0.18)
        for e, v in ((0.5, .7), (1.5, .75), (3, .8), (2.75, .3), (3.5, .35)):
            s.add(tek(v), at + e, 0.34, 0.16, 0.2)
        s.beatline(shaker, 'xoxoxoxo', 0.5, at, gain=0.24, pan=-0.35)
        if i >= 8:
            s.add(kick(0.6), at, 0.3)
            s.add(clap(0.35), at + 1, 0.24, 0.2, 0.3)
            s.add(clap(0.45), at + 3, 0.26, 0.2, 0.3)
        if i >= 16:
            for n, p in zip(tri[c], (-.5, .1, .5)):
                s.add(pad(midi(n), 4 * s.beat, 0.8, 1500), at, 0.42, p, 0.5)
        if i % 8 == 7:
            for k in range(4):
                s.add(tek(.5 + .12 * k), at + 3 + k * 0.25, 0.36, 0.3 - k * .15, 0.2)
        if i % 8 == 0:
            s.add(zil(0.8), at, 0.5, -0.4, 0.5)
    A = 'D5:.75 E5:.25 F#5:.5 G5:.5 A5:1 F#5:.5 D5:.5 G5:.5 F#5:.5 E5:.5 F#5:.5 D5:1.5 A4:.5 C5:.75 D5:.25 E5:.5 G5:.5 F#5:.5 E5:.5 D5:.5 E5:.5 D5:2.5 -:.5 F#5:.5 A5:.5 '
    B = 'B5:.75 A5:.25 G5:.5 F#5:.5 G5:1 B5:.5 G5:.5 A5:.5 G5:.5 F#5:.5 E5:.5 F#5:1.5 D5:.5 E5:.5 G5:.5 C6:.5 B5:.5 A5:.5 G5:.5 E5:.5 G5:.5 A5:1.5 G5:.25 F#5:.25 E5:1 C#5:1 '
    s.line(pluck, A + B, 0, 0.78, -0.2, 0.3, bright=0.65)
    s.line(pluck, A + B, 32, 0.6, -0.25, 0.3, bright=0.65)
    s.line(lambda n, d, v: pluck(midi(n) + 12, d, v, 0.9), A + B, 32, 0.36, 0.3, 0.4)
    C = 'F#5:1.5 E5:.5 D5:1 B4:1 G5:1.5 F#5:.5 G5:1 B5:1 A5:2 F#5:1 D5:1 E5:3 -:1 F#5:1.5 G5:.5 F#5:1 D5:1 B5:1.5 A5:.5 G5:1 F#5:1 E5:1.5 F#5:.5 G5:1 E5:1 F#5:2 A#5:1 C#6:1 '
    D = 'D6:1.5 C#6:.5 B5:1 F#5:1 G5:1.5 A5:.5 B5:1 D6:1 A5:2 F#5:1 A5:1 E5:3 -:1 B5:1 D6:1 B5:.5 A5:.5 G5:1 E5:1 G5:1 C6:.5 B5:.5 A5:1 C#6:.75 B5:.25 A5:.5 G5:.5 F#5:1 E5:1 D5:3 -:1 '
    s.line(whistle, C + D, 64, 0.5, 0.1, 0.5)
    s.line(ney, C + D, 64, 0.3, -0.15, 0.6)
    for k in range(16):
        c = prog[16 + k]
        for e, n in zip((0, .5, 1, 1.5, 2, 2.5, 3, 3.5), (0, 1, 2, 1, 0, 1, 2, 1)):
            s.add(mallet(midi(tri[c][n]) + 12, .3, .4, False), 64 + k * 4 + e, 0.2, -0.4 + 0.1 * n, 0.4)
    return s.finish(0.3, 1.5, 11000)


def checkers():
    """An evening in the old inn: a plucked long-necked lute and a reed organ over a soft walking bass, brushes and a frame drum. A dorian, 108 bpm, 32 bars."""
    s = Track(108, 32)
    low = {'Am': ('A1', 'E2', 'C2'), 'G': ('G1', 'D2', 'B1'), 'D': ('D2', 'A1', 'F#2'), 'F': ('F1', 'C2', 'A1'), 'C': ('C2', 'G1', 'E2'), 'E': ('E2', 'B1', 'G#1'), 'Em': ('E2', 'B1', 'G1')}
    tri = {'Am': ['A3', 'C4', 'E4'], 'G': ['G3', 'B3', 'D4'], 'D': ['A3', 'D4', 'F#4'], 'F': ['A3', 'C4', 'F4'], 'C': ['G3', 'C4', 'E4'], 'E': ['G#3', 'B3', 'E4'], 'Em': ['G3', 'B3', 'E4']}
    prog = ['Am', 'G', 'D', 'Am', 'C', 'G', 'Em', 'Am'] * 2 + ['F', 'C', 'G', 'Am', 'F', 'C', 'D', 'E'] + ['Am', 'G', 'D', 'Am', 'F', 'G', 'E', 'Am']
    for i, c in enumerate(prog):
        at = i * 4
        a, b, m = low[c]
        for e, n, v in ((0, a, .9), (1, m, .55), (2, b, .75), (3.5, m, .5)):
            s.add(upright(n, .5, v), at + e, .8)
        s.beatline(brush, '..x...x.', .5, at, gain=.4, pan=.2)
        for e, v in ((0, .7), (2.5, .5)):
            s.add(dum(v), at + e, .42, 0, .25)
        for e, v in ((1, .5), (3, .55), (3.75, .25)):
            s.add(tek(v), at + e, .22, -.2, .25)
        for k, e in enumerate((0, .5, 1, 1.5, 2, 2.5, 3, 3.5)):
            s.add(pluck(tri[c][(0, 1, 2, 1)[k % 4]], .3, .42, .55), at + e, .32, .35, .3)
        if i >= 16:
            for n, q in zip(tri[c], (-.4, 0, .4)):
                s.add(organ(n, 3.8 * s.beat, .5), at, .26, q, .5)
    A = 'E5:1 D5:.5 C5:.5 A4:1 C5:1 B4:.75 C5:.25 D5:.5 B4:.5 G4:2 F#4:.5 A4:.5 D5:1 C5:.5 B4:.5 A4:.5 F#4:.5 A4:3 -:1 '
    B = 'G4:.5 C5:.5 E5:1 G5:1 E5:1 D5:.75 E5:.25 D5:.5 B4:.5 G4:2 E4:.5 G4:.5 B4:1 E5:.5 D5:.5 B4:.5 G4:.5 A4:3 -:1 '
    s.line(pluck, A + B, 0, .8, -.15, .3, bright=.7)
    s.line(pluck, A + B, 32, .72, -.2, .3, bright=.7)
    s.line(lambda n, d, v: pluck(midi(n) + 12, d, v, .85), A + B, 32, .26, .3, .45)
    C = 'A5:1.5 G5:.5 F5:1 C5:1 E5:1.5 D5:.5 C5:1 G4:1 B4:.5 C5:.5 D5:1 G5:1 D5:1 E5:3 -:1 F5:1 E5:.5 D5:.5 C5:1 A4:1 G4:.5 A4:.5 C5:1 E5:1 G5:1 F#5:1 E5:.5 D5:.5 F#5:1 A5:1 G#5:2 B5:1 G#5:1 '
    D = 'E5:1 D5:.5 C5:.5 A5:1 E5:1 D5:.75 E5:.25 D5:.5 B4:.5 G4:2 F#4:.5 A4:.5 D5:1 F#5:1 D5:1 E5:3 -:1 C5:.5 D5:.5 C5:.5 A4:.5 F5:1 C5:1 D5:.5 E5:.5 D5:.5 B4:.5 G5:1 D5:1 E5:.5 D5:.5 B4:.5 G#4:.5 B4:1 E5:1 A4:3 -:1 '
    s.line(pluck, C + D, 64, .7, -.15, .3, bright=.7)
    s.line(organ, C + D, 64, .32, .2, .5)
    return s.finish(.3, 1.5, 9500)


def fourup():
    """Late summer by the sea: marimba and electric piano on a light bossa, a steel-drum like bell, soft waves of the shaker. F major, 112 bpm, 32 bars."""
    s = Track(112, 32)
    low = {'F': ('F1', 'C2'), 'Dm': ('D2', 'A1'), 'Gm': ('G1', 'D2'), 'C': ('C2', 'G1'), 'Bb': ('Bb1', 'F2'), 'Am': ('A1', 'E2'), 'Eb': ('Eb2', 'Bb1')}
    tri = {'F': ['A3', 'C4', 'E4', 'G4'], 'Dm': ['F3', 'A3', 'C4', 'E4'], 'Gm': ['F3', 'Bb3', 'D4', 'A4'], 'C': ['E3', 'Bb3', 'D4', 'G4'], 'Bb': ['F3', 'A3', 'D4', 'C5'], 'Am': ['G3', 'C4', 'E4', 'B4'], 'Eb': ['G3', 'Bb3', 'D4', 'F4']}
    prog = ['F', 'Dm', 'Gm', 'C'] * 4 + ['Bb', 'Am', 'Gm', 'C', 'Bb', 'Am', 'Eb', 'C'] + ['F', 'Dm', 'Gm', 'C', 'F', 'Dm', 'Gm', 'C']
    for i, c in enumerate(prog):
        at = i * 4
        a, b = low[c]
        for e, n, v in ((0, a, .9), (1.5, b, .65), (2, b, .8), (3.5, a, .65)):
            s.add(bass(n, .45, v, .12), at + e, .72)
        for e in (0, 1.5, 3) if i % 2 == 0 else (.5, 2, 3.5):
            for k, n in enumerate(tri[c]):
                s.add(keys(n, .32, .55), at + e + k * .01, .3, -.3 + .2 * k, .3)
        s.beatline(shaker, 'xoxoxoxo', .5, at, gain=.26, pan=.35)
        for e in ((0, 1.5, 3) if i % 2 == 0 else (1, 2.5)):
            s.add(woodblock(.45, 1500)[:2600], at + e, .3, -.35, .25)
        s.add(kick(.55), at, .34)
        s.add(kick(.45), at + 2, .3)
        if i >= 16:
            for n, q in zip(tri[c], (-.5, -.1, .2, .5)):
                s.add(pad(n, 4 * s.beat, .7, 1500), at, .34, q, .5)
        if i % 8 == 7:
            for k in range(6):
                s.add(tom(('C4', 'A3', 'F3')[k // 2], .5), at + 2.5 + k * .25, .3, .3 - k * .1, .2)
    A = 'C5:.5 F5:.5 A5:1 G5:.5 F5:1 D5:.5 F5:1.5 E5:.5 D5:1 A4:1 Bb4:.5 D5:.5 G5:1 F5:.5 D5:1 Bb4:.5 C5:2.5 -:1.5 '
    B = 'C5:.5 F5:.5 A5:1 C6:.5 A5:1 F5:.5 E5:1.5 F5:.5 E5:1 D5:1 G5:.5 F5:.5 D5:.5 Bb4:.5 G4:.5 Bb4:.5 E5:1 F5:2.5 -:1.5 '
    s.line(mallet, A + B, 0, .8, -.1, .3)
    s.line(mallet, A + B, 32, .72, -.1, .3)
    s.line(lambda n, d, v: bell(midi(n), min(d, .7), v * .7), A + B, 32, .2, .3, .5)
    C = 'D6:1.5 C6:.5 Bb5:1 F5:1 C6:1.5 B5:.5 A5:1 E5:1 Bb5:1 A5:.5 G5:.5 D5:1 G5:1 E5:1 G5:1 Bb5:1 G5:1 D6:1.5 C6:.5 Bb5:1 F5:1 C6:1 E6:1 C6:1 A5:1 G5:1 Bb5:1 D6:1 F6:1 E6:2 C6:2 '
    s.line(whistle, C, 64, .42, .1, .5)
    s.line(mallet, C, 64, .4, -.2, .4)
    s.line(mallet, A + B, 96, .8, -.1, .3)
    s.line(whistle, A + B, 96, .28, .2, .5)
    return s.finish(.3, 1.4, 11000)


def mangala():
    """Glass stones falling into wood: a thumb piano in threes against fours, a reed flute far away, a deep frame drum. G pentatonic, 86 bpm, 24 bars."""
    s = Track(86, 24)
    scale = {'G': ['G3', 'B3', 'D4', 'G4', 'A4', 'D5'], 'Em': ['E3', 'B3', 'E4', 'G4', 'B4', 'D5'], 'C': ['C3', 'G3', 'E4', 'G4', 'D5', 'E5'], 'D': ['D3', 'A3', 'D4', 'F#4', 'A4', 'E5']}
    prog = ['G', 'G', 'Em', 'C', 'G', 'D', 'Em', 'C'] * 2 + ['C', 'D', 'Em', 'Em', 'C', 'D', 'G', 'G']
    for i, c in enumerate(prog):
        at = i * 4
        n = scale[c]
        # Threes over the four beats of the drum.
        for k in range(12):
            s.add(mallet(n[(0, 2, 4, 1, 3, 5, 2, 4, 1, 3, 5, 3)[k]], .5, .75 if k % 3 == 0 else .5, False), at + k / 3, .5, -.4 + (k % 6) * .16, .4)
        s.add(upright(midi(n[0]) - 12, 1.6, .7), at, .62)
        s.add(upright(midi(n[1]) - 12, .8, .5), at + 2.5, .5)
        for e, v in ((0, .7), (1.75, .35), (2.5, .5)):
            s.add(dum(v), at + e, .42, .05, .35)
        for e, v in ((1, .3), (3, .35), (3.5, .2)):
            s.add(tek(v), at + e, .18, -.25, .35)
        s.beatline(shaker, 'x.o.x.o.', .5, at, gain=.16, pan=.4)
        for m, q in zip(n[1:4], (-.5, 0, .5)):
            s.add(pad(m, 4 * s.beat, .7, 900), at, .36, q, .6)
        if i % 4 == 3:
            for k in range(5):
                s.add(bell(midi(n[5 - k]) + 12, .5, .4), at + 2.75 + k * .25, .16, .5 - k * .2, .6)
    A = 'D5:2 E5:1 D5:1 B4:3 -:1 G4:1 B4:1 D5:1.5 E5:.5 G5:2 E5:2 D5:1.5 E5:.5 D5:1 B4:1 A4:3 -:1 B4:1 D5:1 E5:1 G5:1 E5:3 -:1 '
    s.line(ney, A, 32, .42, .1, .6)
    s.line(mallet, A, 32, .36, -.2, .4)
    B = 'G5:1.5 E5:.5 D5:1 E5:1 F#5:1.5 E5:.5 D5:1 A4:1 B4:1 D5:1 E5:1 G5:1 E5:3 -:1 G5:1 A5:1 G5:1 E5:1 D5:1 E5:1 F#5:1 A5:1 G5:2 D5:1 B4:1 G4:3 -:1 '
    s.line(ney, B, 64, .5, .1, .6)
    s.line(lambda n, d, v: mallet(midi(n) + 12, d, v * .7, False), B, 64, .3, -.3, .5)
    return s.finish(.4, 1.8, 9500)


def domino():
    """Tiles slapped on a wooden table on a warm night: a son with a piano montuno, clave, walking tumbao, a muted trumpet. C minor, 104 bpm, 32 bars."""
    s = Track(104, 32)
    low = {'Cm': ('C2', 'G2'), 'Fm': ('F1', 'C2'), 'G': ('G1', 'D2'), 'Ab': ('Ab1', 'Eb2'), 'Eb': ('Eb2', 'Bb1'), 'Bb': ('Bb1', 'F2')}
    tri = {'Cm': ['C4', 'Eb4', 'G4'], 'Fm': ['C4', 'F4', 'Ab4'], 'G': ['B3', 'F4', 'G4'], 'Ab': ['C4', 'Eb4', 'Ab4'], 'Eb': ['Bb3', 'Eb4', 'G4'], 'Bb': ['Bb3', 'D4', 'F4']}
    prog = ['Cm', 'Fm', 'G', 'Cm'] * 4 + ['Ab', 'Eb', 'G', 'Cm', 'Ab', 'Bb', 'G', 'G'] + ['Cm', 'Fm', 'G', 'Cm', 'Cm', 'Fm', 'G', 'Cm']
    for i, c in enumerate(prog):
        at = i * 4
        a, b = low[c]
        ahead = low[prog[(i + 1) % len(prog)]][0]
        if i % 4 == 0:
            s.add(upright(a, .4, .9), at, .8)
        for e, n, v in ((1.5, b, .8), (3, ahead, .9)):
            s.add(upright(n, .5, v), at + e, .82)
        r, m, f = tri[c]
        for e, ns, v in ((0, (r,), .6), (.5, (m, f), .75), (1.5, (r,), .6), (2, (m, f), .7), (2.5, (r,), .55), (3, (m, f), .7), (3.5, (r,), .6)):
            for n in ns:
                s.add(piano(n, .22, v), at + e, .3, -.25, .25)
                s.add(piano(midi(n) + 12, .22, v), at + e, .24, .1, .25)
        for e in ((0, 1.5, 3) if i % 2 == 0 else (1, 2)):
            s.add(woodblock(.7, 2100)[:2600], at + e, .3, .4, .3)
        for e, v in ((1, .5), (3, .55), (3.5, .7), (.5, .25), (2, .25)):
            s.add(tek(v), at + e, .3, .15, .2)
        for e, v in ((1.5, .6), (3.5, .7), (3.75, .45)):
            s.add(dum(v), at + e, .34, .15, .2)
        s.beatline(shaker, 'xoxoxoxo', .5, at, gain=.22, pan=-.4)
        if i % 8 == 7:
            for k in range(4):
                s.add(tom(('G3', 'G3', 'D3', 'C3')[k], .6), at + 2.5 + k * .375, .34, -.2 + k * .15, .2)
    A = '-:.5 G4:.5 C5:.5 D5:.5 Eb5:1 C5:.5 D5:1.5 C5:.5 Ab4:.5 F4:1.5 -:1 B4:.5 D5:.5 F5:1 D5:.5 B4:.5 C5:2.5 -:1.5 '
    B = '-:.5 G5:.5 F5:.5 Eb5:.5 D5:.5 Eb5:.5 C5:1 F5:.5 Ab5:.5 G5:.5 F5:1.5 Eb5:.5 D5:.5 D5:.5 F5:.5 B4:.5 D5:.5 G4:1 B4:.5 C5:3 -:1 -:.5 '
    mute = lambda n, d, v: brass(midi(n), d, v * .7)
    s.line(mute, A, 16, .5, .1, .3)
    s.line(mute, B[:-5], 32, .5, .1, .3)
    s.line(pluck, A, 48, .5, -.2, .3, bright=.7)
    C = 'Eb5:1.5 C5:.5 Ab5:1 G5:1 G5:1.5 F5:.5 Eb5:1 Bb4:1 D5:1 F5:1 Ab5:1 F5:1 G5:.5 Eb5:.5 C5:3 C6:1.5 Bb5:.5 Ab5:1 Eb5:1 F5:1 Bb5:1 D5:1 F5:1 G5:.5 F5:.5 D5:.5 B4:.5 G4:1 B4:1 D5:1 F5:1 G5:2 '
    s.line(mute, C, 64, .52, .1, .35)
    s.line(lambda n, d, v: pluck(midi(n), d, v, .8), C, 64, .34, -.3, .35)
    s.line(mute, A, 96, .5, .1, .3)
    s.line(mute, B[:-5], 112, .5, .1, .3)
    return s.finish(.28, 1.3, 11000)


def king():
    """A ball at the palace: a slow Viennese waltz, strings and harp, a music box answering the violins. G minor to B flat, 138 bpm, 48 bars of three."""
    s = Track(138, 36)
    ch = {'Gm': ('G2', ['Bb3', 'D4', 'G4']), 'D7': ('D2', ['A3', 'C4', 'F#4']), 'Cm': ('C2', ['G3', 'C4', 'Eb4']), 'Bb': ('Bb1', ['Bb3', 'D4', 'F4']), 'F7': ('F2', ['A3', 'C4', 'Eb4']), 'Eb': ('Eb2', ['G3', 'Bb3', 'Eb4'])}
    prog = ['Gm', 'Gm', 'D7', 'D7', 'D7', 'D7', 'Gm', 'Gm', 'Cm', 'Cm', 'Gm', 'Gm', 'D7', 'D7', 'Gm', 'Gm'] + ['Bb', 'Bb', 'F7', 'F7', 'F7', 'F7', 'Bb', 'Bb', 'Eb', 'Eb', 'Bb', 'Gm', 'Cm', 'D7', 'Gm', 'D7'] + ['Gm', 'Gm', 'D7', 'D7', 'D7', 'D7', 'Gm', 'Gm', 'Cm', 'Cm', 'Gm', 'Gm', 'D7', 'D7', 'Gm', 'Gm']
    for i, c in enumerate(prog):
        at = i * 3
        low, tri = ch[c]
        root = midi(low) + (7 if i % 2 and c not in ('D7',) else 0)
        s.add(upright(root, 1.1, .85), at, .62, -.05)
        s.add(bow(root, .5, .5), at, .26, -.25, .4)
        # The Viennese second beat comes a little early.
        for e, v in ((.93, .7), (2, .55)):
            for k, n in enumerate(tri):
                s.add(pluck(midi(n), .4, v, .6), at + e, .26, -.35 + k * .3, .4)
                s.add(bow(midi(n), .22, v * .6), at + e, .13, .3, .45)
        if i % 4 == 3:
            for k, n in enumerate(tri + [midi(tri[0]) + 12, midi(tri[1]) + 12]):
                s.add(pluck(midi(n) + 12, .6, .5, .8), at + 1.5 + k * .25, .2, .5, .6)
        if i >= 16:
            s.add(shaker(.4), at, .12, .35)
    A = 'D5:3 G5:2 A5:1 Bb5:2 A5:1 F#5:3 D5:3 F#5:2 G5:1 A5:2 G5:1 G5:3 C6:3 Eb6:2 C6:1 Bb5:2 A5:1 G5:3 F#5:2 A5:1 D6:2 C6:1 Bb5:1 A5:1 G5:1 G5:3 '
    B = 'F5:2 Bb5:1 D6:2 Bb5:1 C6:2 A5:1 F5:3 Eb6:2 D6:1 C6:2 A5:1 D6:3 Bb5:3 G5:2 Bb5:1 Eb6:2 G6:1 F6:2 D6:1 Bb5:2 G5:1 Eb6:2 C6:1 A5:2 F#5:1 G5:3 A5:1 Bb5:1 C6:1 '
    vio = lambda n, d, v: bow(midi(n), d, v)
    box = lambda n, d, v: mallet(midi(n), min(d, .5), v, False)
    s.line(vio, A, 0, .44, -.1, .5)
    s.line(vio, B, 48, .46, -.1, .5)
    s.line(lambda n, d, v: bow(midi(n) - 12, d, v), B, 48, .26, .3, .5)
    s.line(vio, A, 96, .44, -.1, .5)
    s.line(box, A, 96, .3, .4, .55)
    s.line(box, 'D6:1 G6:1 D6:1 Bb6:1 G6:1 D6:1 ' * 2, 6, .12, .5, .6)
    return s.finish(.4, 1.8, 11000)


def rummy51():
    """The first class saloon of a steamer in the evening: a soft bossa nova, nylon guitar, vibraphone and brushed shaker. D major, 116 bpm, 32 bars."""
    s = Track(116, 32)
    ch = {'D': ('D2', 'A2', ['F#3', 'A3', 'C#4', 'E4']), 'Em': ('E2', 'B2', ['G3', 'B3', 'D4', 'F#4']), 'A': ('A1', 'E2', ['G3', 'C#4', 'F#4', 'B3']), 'Bm': ('B1', 'F#2', ['A3', 'D4', 'F#4', 'C#4']), 'G': ('G1', 'D2', ['B3', 'D4', 'F#4', 'A3']), 'F#': ('F#2', 'C#2', ['A#3', 'E4', 'G4', 'C#4']), 'Gm': ('G1', 'D2', ['Bb3', 'D4', 'E4', 'A3'])}
    prog = ['D', 'D', 'Em', 'A', 'D', 'Bm', 'Em', 'A'] + ['D', 'F#', 'Bm', 'Bm', 'G', 'Gm', 'D', 'A'] + ['G', 'Gm', 'D', 'Bm', 'Em', 'A', 'F#', 'Bm'] + ['D', 'D', 'Em', 'A', 'G', 'Gm', 'D', 'A']
    for i, c in enumerate(prog):
        at = i * 4
        a, b, tri = ch[c]
        for e, n, v in ((0, a, .8), (1.5, b, .55), (2, b, .75), (3.5, a, .5)):
            s.add(upright(n, .5 if e % 1 else 1.1, v), at + e, .7)
        hits = (0, 1, 1.5, 2.5, 3.5) if i % 2 == 0 else (.5, 1.5, 2, 3)
        for e in hits:
            for k, n in enumerate(tri):
                s.add(pluck(midi(n), .5, .55 if e % 1 else .68, .45), at + e + k * .012, .25, -.35, .25)
        s.beatline(shaker, 'xoxoxoxo', .5, at, gain=.2, pan=.4)
        for e in ((0, 1.5, 3) if i % 2 == 0 else (1, 2.5)):
            s.add(woodblock(.45, 1500)[:2200], at + e, .2, .45, .3)
    vib = lambda n, d, v: mallet(midi(n), d, v, False)
    A = '-:.5 F#5:1 E5:.5 C#5:1 D5:.5 E5:.5 F#5:1.5 A5:2 -:.5 G5:1.5 F#5:.5 D5:1 B4:1 C#5:2.5 E5:1 -:.5 F#5:1.5 E5:.5 C#5:1 A4:1 B4:1 D5:1.5 F#5:1 -:.5 G5:1 F#5:1 E5:1 D5:1 C#5:2 -:2 '
    B = '-:.5 A5:1.5 F#5:1 E5:1 G5:1.5 E5:.5 C#5:1 A#4:1 D5:2.5 F#5:1.5 B4:3 -:1 -:.5 D5:1 G5:1 B5:1.5 Bb5:1.5 A5:.5 G5:1 D5:1 F#5:2.5 E5:1.5 A4:3 -:1 '
    C = 'B5:1.5 A5:.5 G5:1 D5:1 Bb5:1.5 A5:.5 G5:1 E5:1 A5:2.5 F#5:1.5 D5:3 -:1 G5:1.5 F#5:.5 E5:1 B4:1 C#5:1.5 D5:.5 E5:1 G5:1 F#5:1.5 G5:.5 E5:1 C#5:1 D5:3 -:1 '
    s.line(vib, A, 0, .4, .15, .4)
    s.line(vib, B, 32, .4, .15, .4)
    s.line(lambda n, d, v: bow(midi(n), d, v * .8), C, 64, .34, -.15, .45)
    s.line(vib, C, 64, .22, .3, .45)
    s.line(vib, A, 96, .4, .15, .4)
    return s.finish(.3, 1.5, 11500)


def bluff():
    """A back room at midnight: tiptoe swing in E minor, walking bass, finger snaps, muted trumpet and a sly piano. 122 bpm, 32 bars."""
    s = Track(122, 32)
    walk = {'Em': ['E2', 'G2', 'B2', 'C#3'], 'Em2': ['E2', 'D2', 'B1', 'D2'], 'Am': ['A1', 'C2', 'E2', 'F#2'], 'B7': ['B1', 'D#2', 'F#2', 'A2'], 'C7': ['C2', 'E2', 'G2', 'Bb2'], 'F#': ['F#2', 'E2', 'C2', 'A1']}
    tri = {'Em': ['G3', 'B3', 'D4', 'F#4'], 'Em2': ['G3', 'B3', 'C#4', 'E4'], 'Am': ['G3', 'C4', 'E4', 'B3'], 'B7': ['A3', 'D#4', 'G4', 'C4'], 'C7': ['Bb3', 'E4', 'G4', 'D4'], 'F#': ['A3', 'C4', 'E4', 'F#4']}
    prog = ['Em', 'Em2', 'Em', 'Em2', 'Am', 'Am', 'Em', 'Em2', 'F#', 'B7', 'Em', 'B7'] + ['Am', 'Am', 'Em', 'Em2', 'C7', 'C7', 'B7', 'B7'] + ['Em', 'Em2', 'Em', 'Em2', 'Am', 'Am', 'Em', 'Em2', 'C7', 'B7', 'Em', 'Em2']
    for i, c in enumerate(prog):
        at = i * 4
        for k, n in enumerate(walk[c]):
            s.add(upright(n, .8, .8 + .12 * (k % 2)), at + k, .85)
        s.add(upright(walk[c][3], .2, .4), at + 3.67, .5)
        for e in (1, 3):
            s.add(tek(.55), at + e, .3, .3, .35)
            s.add(woodblock(.5, 2700)[:1500], at + e, .22, .35, .35)
        # Brushes with a swinging third.
        for e, v in ((0, .5), (1, .7), (1.67, .4), (2, .5), (3, .7), (3.67, .45)):
            s.add(shaker(v), at + e, .26, -.35)
        for e, v in (((1.67, .6), (3, .45)) if i % 2 == 0 else ((.67, .5), (2.67, .6))):
            for n in tri[c]:
                s.add(piano(midi(n), .18, v), at + e, .24, -.25, .3)
    mute = lambda n, d, v: brass(midi(n), d, v * .65)
    A = '-:1 B4:.67 E5:.33 G5:1 F#5:.67 E5:.33 -:.67 C#5:2.33 -:1 -:1 B4:.67 E5:.33 G5:.67 A5:.33 Bb5:.67 A5:.33 G5:1.67 E5:1.33 -:1 '
    B = '-:1 A5:.67 G5:.33 E5:1 C5:1 D5:.67 E5:1.33 A4:1 -:1 -:1 G5:.67 F#5:.33 E5:1 B4:1 C#5:2.67 -:1.33 C6:.67 B5:.33 A5:1 F#5:1 E5:1 D#5:.67 F#5:.33 A5:1 G5:1 F#5:1 E5:3 -:1 B4:1 D#5:1 F#5:1 A5:1 '
    C = 'C6:2 B5:.67 A5:.33 E5:1 -:.67 G5:.33 A5:1 B5:.67 A5:.33 E5:1 G5:2 F#5:.67 E5:.33 B4:1 -:4 Bb5:2 G5:.67 E5:.33 C5:1 D5:.67 E5:.33 G5:1 Bb5:1 A5:1 F#5:2.67 D#5:1.33 B4:2 -:2 '
    s.line(mute, A, 0, .5, .1, .35)
    s.line(mute, B, 16, .5, .1, .35)
    s.line(lambda n, d, v: piano(midi(n), d, v), C, 48, .42, .2, .35)
    s.line(lambda n, d, v: pluck(midi(n) - 12, d, v, .5), C, 48, .26, -.3, .35)
    s.line(mute, A, 80, .5, .1, .35)
    s.line(lambda n, d, v: mallet(midi(n) + 12, min(d, .4), v, False), A, 80, .16, .45, .5)
    s.line(mute, B[:B.index('C6:.67')], 96, .5, .1, .35)
    s.line(mute, 'Bb5:.67 G5:.33 E5:1 C5:1 E5:1 D#5:.67 F#5:.33 A5:1 G5:1 F#5:1 E5:3 -:1 -:4 ', 112, .5, .1, .35)
    return s.finish(.3, 1.4, 10500)


# ---- Rüzgâr Kuryeleri: one piece per world (loops of about half a minute) ----
def dragon():
    """The bridge over the fire: drums of a mountain people in twelve eight, low horns, a choir without words and a horn call that climbs with the players.
    F sharp minor with a raised sixth, 104 dotted beats, 32 bars."""
    s = Track(104, 32, 4)
    prog = ['F#m', 'F#m', 'E', 'B', 'F#m', 'A', 'E', 'F#m'] * 4
    low = {'F#m': 'F#1', 'E': 'E1', 'B': 'B1', 'A': 'A1'}
    ch = {'F#m': ['F#3', 'C#4', 'F#4', 'A4'], 'E': ['E3', 'B3', 'E4', 'G#4'], 'B': ['F#3', 'B3', 'D#4', 'F#4'], 'A': ['E3', 'A3', 'C#4', 'E4']}
    third = 1 / 3
    for i, c in enumerate(prog):
        at = i * 4; part = i // 8; calm = part == 2
        for b in range(4):
            s.add(bass(midi(low[c]) + 12, .26, 1 if b % 2 == 0 else .7, .5), at + b, .62)
            if not calm: s.add(bass(midi(low[c]) + 12 + (7 if b == 3 else 0), .12, .6, .5), at + b + 2 * third, .5)
        # big drums: one ... and-a two ...
        for e, n, v in ((0, 'F#1', 1), (1 + 2 * third, 'F#1', .7), (2, 'F#1', .95), (3, 'C#2', .7), (3 + third, 'C#2', .55), (3 + 2 * third, 'F#2', .75)):
            if not calm or e in (0, 2): s.add(tom(n, v), at + e, .95, -.12, .35)
        if part in (1, 3):
            for b in range(4):
                for k, v in ((0, .7), (1, .35), (2, .55)): s.add(tek(v), at + b + k * third, .3, .35, .2)
        for q, n in enumerate(ch[c]): s.add(pad(n, 4 * s.beat, 1, 950 if part == 0 else 1500), at, .46, (-.6, -.2, .2, .6)[q], .55)
        # the choir: an open vowel, two voices to a note
        if part >= 1:
            for q, n in enumerate(ch[c][1:]):
                w = pad(midi(n) + 12, 4 * s.beat, 1, 1900); s.add(bandpass(w, 480, 1150) * 1.8 + w * .2, at, .34 if not calm else .5, (.5, -.5, 0)[q], .8)
        if part in (1, 3):
            for e, d, v in ((0, .5, 1), (1 + 2 * third, .22, .7), (2, .5, .85)):
                for n in ch[c][:2]: s.add(brass(midi(n) - 12 if part == 3 else n, d * s.beat, v), at + e, .32, -.3, .4)
        # sparks
        if calm or part == 0:
            for k in range(6): s.add(bell(midi(ch[c][(0, 2, 3, 1, 3, 2)[k]]) + 24, .3, .5 if k % 3 else .8), at + k * 2 * third, .15, .6 * np.sin(k * 1.7 + i), .8)
    s.beatline(kick, 'x...x...x...x...', .25, 32, 24, gain=.6)
    s.beatline(kick, 'x...x...x...x...', .25, 96, 32, gain=.7)
    s.beatline(clap, '....x.......x...', .25, 96, 32, gain=.34, wet=.5)
    # the call: a horn that climbs a step with every bar, then falls back like somebody on false glass
    call = 'F#4:1 C#5:2 B4:1 A4:1 B4:1 C#5:2 E5:2 D#5:1 B4:1 D#5:3 -:1 F#4:1 C#5:2 E5:1 C#5:1 A4:1 E5:2 G#5:2 F#5:1 E5:1 F#5:3 -:1 '
    s.line(brass, call, 32, .62, -.05, .55)
    s.line(bow, 'C#6:3 A5:1 F#5:2 A5:2 B5:3 G#5:1 F#5:4 C#6:3 E6:1 C#6:2 A5:2 G#5:2 B5:2 F#5:4 ', 64, .5, .15, .8)
    s.line(brass, call, 96, .6, -.05, .5)
    s.line(lambda n, d, v: brass(midi(n) - 12, d, v), call, 96, .42, .3, .5)
    s.line(bow, 'F#5:4 A5:4 G#5:4 F#5:2 D#5:2 F#5:4 E5:2 C#5:2 B4:2 E5:2 F#5:4 ', 96, .4, .4, .7)
    return s.finish(.32, 2.2, 9500)


def wind_reef():
    """The drowned city: marimba and harp over a warm swell, a glass bell like a bubble rising. F lydian, 112 bpm, 16 bars."""
    s = Track(112, 16)
    prog = [('F2', ['A3', 'C4', 'E4']), ('G2', ['B3', 'D4', 'G4']), ('D2', ['A3', 'C4', 'F4']), ('C2', ['G3', 'C4', 'E4'])] * 4
    for i, (b, ch) in enumerate(prog):
        at = i * 4
        full = i >= 4
        for n in ch: s.add(pad(n, 4 * s.beat, 1, 1500), at, .7, RNG.uniform(-.6, .6), .6)
        for e, v in ((0, 1), (1.5, .7), (2.5, .85), (3.5, .6)): s.add(bass(b, .3 * (1 + (e == 0)), v, .15), at + e, .75)
        up = [ch[0], ch[1], ch[2], midi(ch[0]) + 12, ch[2], ch[1], midi(ch[1]) + 12, ch[2]]
        for k, n in enumerate(up): s.add(mallet(midi(n) + 12, .2, .6 + .25 * (k % 3 == 0)), at + k * .5, .42, .45 * (-1) ** k, .35)
        for k in range(16):
            if full and k % 4 != 0: s.add(pluck(midi(up[(k * 3) % 8]) + 12, .1, .5, .6), at + k * .25, .2, -.4 + .05 * k, .5)
        if i % 2 == 0: s.add(bell('E6' if i % 4 else 'C6', 2, .5), at + 3, .3, .5, .9)
    s.beatline(kick, 'x...x...x...x...', .25, 0, 16, gain=.62)
    s.beatline(shaker, 'oxoxoxoxoxoxoxox', .25, 0, 16, gain=.42, pan=.35)
    s.beatline(clap, '....x.......x...', .25, 16, 12, gain=.32, wet=.4)
    s.beatline(tom_c, '..o..o....o..x..', .25, 16, 12, gain=.3, pan=-.4, wet=.3)
    s.line(lambda n, d, v: mallet(n, d, v, False), 'C5:1.5 E5:.5 G5:2 B5:1.5 A5:.5 G5:2 A5:1.5 F5:.5 E5:1 C5:1 E5:3 -:1', 16, .55, -.1, .6)
    s.line(bow, 'E5:3 C5:1 D5:2 G5:2 F5:3 E5:1 C5:3 -:1 A5:3 G5:1 B5:2 D6:2 C6:2 A5:2 G5:3 -:1', 32, .5, .15, .7)
    return s.finish(.4, 2.4, 9500)


def tom_c(v=1.0):
    return tom('C3', v)


def wind_canyon():
    """Balloons at sunrise: oud and a fast darbuka, the bow takes the tune from the valley. D hicaz, 126 bpm, 16 bars."""
    s = Track(126, 16)
    root = ['D2', 'D2', 'G2', 'D2', 'C2', 'D2', 'G2', 'A2'] * 2
    ch = {'D2': ['A3', 'D4', 'F#4'], 'G2': ['Bb3', 'D4', 'G4'], 'C2': ['G3', 'C4', 'Eb4'], 'A2': ['A3', 'C4', 'Eb4']}
    for i, b in enumerate(root):
        at = i * 4
        for e, v in ((0, 1), (.75, .6), (1.5, .8), (2, .9), (3, .7), (3.5, .6)): s.add(bass(b if e != 3 else midi(b) + 7, .22, v, .3), at + e, .72)
        for n in ch[b]: s.add(pad(n, 4 * s.beat, .9, 1300), at, .5, RNG.uniform(-.5, .5), .5)
        for k in range(8): s.add(pluck(ch[b][(0, 2, 1, 2, 0, 1, 2, 1)[k]], .12, .8 if k % 2 == 0 else .55, .7), at + k * .5, .4, .35, .25)
    s.beatline(dum, 'x.....o.x.......', .25, 0, 16, gain=.95)
    s.beatline(tek, '..x.x.oo..x.x.oo', .25, 0, 16, gain=.55, pan=.3, wet=.15)
    s.beatline(kick, 'x...x...x...x...', .25, 16, 12, gain=.55)
    s.beatline(shaker, 'x.oxx.oxx.oxx.ox', .25, 16, 12, gain=.4, pan=-.35)
    s.beatline(clap, '....x.......x..o', .25, 32, 8, gain=.36, wet=.35)
    tune = 'D5:.5 Eb5:.5 F#5:1 G5:.5 F#5:.5 Eb5:1 F#5:.5 Eb5:.5 D5:2 -:1 G5:.5 A5:.5 Bb5:1 A5:.5 G5:.5 F#5:1 G5:.5 F#5:.5 Eb5:.5 D5:1.5 -:1 '
    s.line(lambda n, d, v: pluck(n, d, v, .75), tune, 0, .75, -.2, .3)
    s.line(lambda n, d, v: pluck(n, d, v, .75), tune, 32, .55, -.2, .3)
    s.line(bow, 'C5:1 Eb5:1 G5:1.5 F#5:.5 F#5:.5 Eb5:.5 D5:3 Bb5:1 A5:.5 G5:.5 A5:1 G5:1 A5:3 -:1', 16, .7, .15, .45)
    s.line(bow, 'D6:1.5 C6:.5 Bb5:1 A5:1 Bb5:.5 A5:.5 G5:.5 F#5:.5 A5:2 G5:1 Bb5:1 A5:.5 G5:.5 F#5:1 F#5:.5 Eb5:.5 D5:3', 32, .62, .15, .5)
    s.line(bow, 'G5:1 Eb5:1 C5:1 G5:1 F#5:1 A5:1 D5:2 Bb5:1 G5:1 D6:1 Bb5:1 A5:3 -:1', 48, .7, .15, .5)
    s.line(brass, '[C4,G4]:1.5 [C4,G4]:.5 -:2 [D4,A4]:1.5 [D4,A4]:.5 -:2 [D4,Bb4]:1.5 [D4,Bb4]:.5 -:2 [C#4,A4]:3 -:1', 48, .42, -.25, .35)
    return s.finish(.3, 1.6, 10000)


def wind_bosphorus():
    """Lights on the water: a night drive with a kanun, round synth bass and a long lead over the bridges. C minor, 118 bpm, 16 bars."""
    s = Track(118, 16)
    prog = [('C2', ['Eb4', 'G4', 'Bb4']), ('Ab1', ['Eb4', 'Ab4', 'C5']), ('F1', ['C4', 'F4', 'Ab4']), ('G1', ['D4', 'F4', 'B4'])] * 4
    for i, (b, ch) in enumerate(prog):
        at = i * 4
        for k in range(16): s.add(bass(midi(b) + (12 if k % 4 == 2 else 0), .1, 1 if k % 4 == 0 else .62, .55), at + k * .25, .5, 0, .05)
        for n in ch: s.add(pad(n, 4 * s.beat, 1, 2000), at, .62, RNG.uniform(-.7, .7), .5)
        run = [midi(ch[k % 3]) + 12 * (1 + (k // 3) % 2) for k in (0, 1, 2, 3, 4, 5, 4, 3)]
        for k, n in enumerate(run * 2): s.add(pluck(n, .08, .7 if k % 4 == 0 else .45, .95), at + k * .25, .2 if i < 8 else .28, .5 * np.sin(k * .8), .45)
    s.beatline(kick, 'x...x...x...x...', .25, 0, 16, gain=.8)
    s.beatline(snare, '....x.......x...', .25, 0, 16, gain=.5, wet=.4)
    s.beatline(clap, '....x.......x...', .25, 16, 12, gain=.35, wet=.5)
    s.beatline(hat, 'oxoxoxoxoxoxoxox', .25, 0, 16, gain=.34, pan=.3)
    s.beatline(tek, '......o..o....oo', .25, 16, 12, gain=.34, pan=-.4, wet=.3)
    air = 'G5:1.5 F5:.5 Eb5:1 D5:1 C5:2 Eb5:2 F5:1.5 Eb5:.5 D5:1 C5:1 D5:3 -:1 '
    s.line(lead, air, 16, .5, -.05, .5, cut=3400)
    s.line(lead, 'G5:1.5 Bb5:.5 C6:2 Bb5:1 Ab5:1 Eb5:2 F5:1 Ab5:1 C6:1 Ab5:1 B5:3 -:1', 32, .5, .05, .55, cut=3600)
    s.line(lead, 'Eb6:1.5 D6:.5 C6:1 Bb5:1 C6:3 Ab5:1 F5:1 Ab5:1 C6:1 D6:1 B5:2 G5:2', 48, .5, 0, .6, cut=3800)
    s.line(bow, 'Eb5:4 C5:4 Ab4:4 D5:4', 48, .4, .4, .6)
    return s.finish(.34, 1.9, 11000)


def wind_glacier():
    """Northern lights: glass bells in threes over a deep pulse, wide strings, one clear call. B minor, 134 bpm, 18 bars."""
    s = Track(134, 18)
    prog = [('B1', ['D4', 'F#4', 'B4']), ('G1', ['D4', 'G4', 'B4']), ('D2', ['D4', 'F#4', 'A4']), ('A1', ['C#4', 'E4', 'A4']), ('B1', ['D4', 'F#4', 'B4']), ('E2', ['E4', 'G4', 'B4'])] * 3
    for i, (b, ch) in enumerate(prog):
        at = i * 4
        for e, v in ((0, 1), (.75, .7), (1.5, .7), (2.25, .7), (3, .8)): s.add(bass(b, .24, v, .4), at + e, .68)
        for n in ch: s.add(pad(n, 4 * s.beat, 1, 2300), at, .66, RNG.uniform(-.7, .7), .7)
        for k in range(16): s.add(bell(midi(ch[k % 3]) + 12 + (12 if k % 5 == 4 else 0), .2, .75 if k % 3 == 0 else .45), at + k * .25, .2, .6 * np.cos(k * 1.1), .6)
    s.beatline(kick, 'x...x...x...x...', .25, 0, 18, gain=.72)
    s.beatline(hat, '..x...x...x...xo', .25, 0, 18, gain=.4, pan=.25)
    s.beatline(shaker, 'oooooooooooooooo', .25, 24, 12, gain=.32, pan=-.3)
    s.beatline(snare, '....x.......x..o', .25, 24, 12, gain=.38, wet=.55)
    s.beatline(tom_c, '..........o..o.x', .25, 24, 12, gain=.42, pan=-.3, wet=.5)
    call = 'F#5:3 B5:1 A5:2 G5:2 F#5:3 D5:1 E5:3 -:1 D5:2 F#5:2 G5:2 E5:2 '
    s.line(bow, call, 24, .62, -.1, .75)
    s.line(brass, 'B5:3 D6:1 B5:2 G5:2 A5:3 F#5:1 A5:2 C#6:2 D6:2 B5:2 G5:3 -:1', 48, .5, 0, .7)
    s.line(bow, call, 48, .35, .3, .75)
    return s.finish(.44, 2.8, 10500)


def wind_volcano():
    """The iron road over the fire: davul in seven, low brass, a zurna-like bow. E phrygian, seven eighths at 148, 24 bars."""
    s = Track(148, 24, 3.5)
    prog = ['E', 'E', 'F', 'E', 'E', 'G', 'F', 'E'] * 3
    low = {'E': 'E1', 'F': 'F1', 'G': 'G1'}
    ch = {'E': ['E3', 'B3', 'E4'], 'F': ['F3', 'C4', 'F4'], 'G': ['G3', 'D4', 'G4']}
    for i, c in enumerate(prog):
        at = i * 3.5
        # Two, two, three.
        for e, v in ((0, 1), (.5, .5), (1, .85), (1.5, .5), (2, 1), (2.5, .55), (3, .7)): s.add(bass(midi(low[c]) + 12, .14, v, .75), at + e, .6)
        for e in (0, 1, 2): s.add(tom('E2', 1), at + e, .85, -.1, .25)
        s.add(tom('B2', .7), at + 2.5, .5, .3, .25); s.add(tom('B2', .8), at + 3, .5, .3, .25)
        for n in ch[c]: s.add(pad(n, 3.5 * s.beat, 1, 1000), at, .7, RNG.uniform(-.6, .6), .4)
        if i >= 8:
            for e in (0, 1, 2):
                for n in ch[c]: s.add(brass(n, .16, .8 if e else 1), at + e, .3, -.25, .35)
    s.beatline(kick, 'x...x...x.....', .25, 0, 24, gain=.75)
    s.beatline(snare, '..o...o...x.x.', .25, 0, 24, gain=.4, wet=.2)
    s.beatline(tek, 'x.xxx.xxx.xxxx', .25, 28, 16, gain=.34, pan=.35)
    s.beatline(hat, 'x.o.x.o.x.o.o.', .25, 28, 16, gain=.36, pan=-.3)
    s.line(bow, 'E5:1 F5:1 G5:1.5 F5:.5 E5:.5 D5:1 E5:1.5 F5:1 G5:1 A5:1.5 G5:.5 F5:.5 E5:2.5 E5:1 G5:1 B5:1.5 A5:.5 G5:.5 D5:1 G5:1.5 F5:1 A5:1 G5:.5 F5:1 E5:3.5', 28, .72, .1, .4)
    s.line(bow, 'B5:1 C6:1 B5:1.5 A5:.5 G5:.5 A5:1 B5:1.5 C6:1 A5:1 F5:1.5 E5:3.5 B5:1 A5:1 G5:1.5 D6:1 B5:1 G5:1.5 A5:.5 G5:.5 F5:1 A5:1.5 E5:3.5', 56, .72, .1, .45)
    s.line(lead, 'E4:1 E4:1 G4:1.5 E4:1 D4:1 E4:1.5 F4:1 F4:1 A4:1.5 E4:3.5 E4:1 G4:1 B4:1.5 G4:1 D4:1 G4:1.5 F4:1 A4:1 C5:1.5 B4:3.5', 56, .34, -.3, .3, cut=1800)
    return s.finish(.3, 1.7, 9000)


def dodgeball():
    """The hall before a final: stomps and claps, a rubbery bass in E minor, brass shouts, a whistle tune the stands could sing. 132 bpm, 32 bars."""
    s = Track(132, 32)
    prog = ['Em', 'Em', 'C', 'D', 'Em', 'Em', 'Am', 'B'] * 2 + ['C', 'D', 'Em', 'Em', 'C', 'D', 'G', 'B'] + ['Em', 'G', 'C', 'D', 'Em', 'G', 'Am', 'B']
    low = {'Em': 'E2', 'C': 'C2', 'D': 'D2', 'Am': 'A1', 'B': 'B1', 'G': 'G1'}
    tri = {'Em': ['G4', 'B4', 'E5'], 'C': ['G4', 'C5', 'E5'], 'D': ['F#4', 'A4', 'D5'], 'Am': ['A4', 'C5', 'E5'], 'B': ['F#4', 'B4', 'D#5'], 'G': ['G4', 'B4', 'D5']}
    for i, c in enumerate(prog):
        at = i * 4; full = i >= 8; chorus = 16 <= i < 24
        # stomp, stomp, clap
        for e, v in ((0, 1), (.5, .8), (2, 1), (2.5, .8)): s.add(kick(v), at + e, .62)
        for e in (1, 3): s.add(clap(.9), at + e, .5, .12, .35)
        if full: s.beatline(hat, 'xoxoxoxoxoxoxoxo', .25, at, gain=.24, pan=-.3)
        for e, o, v in ((0, 0, 1), (.75, 0, .7), (1.5, 12, .75), (2, 0, .9), (2.75, 7, .6), (3.5, 12, .7)): s.add(bass(midi(low[c]) + o, .2, v, .7), at + e, .6, 0, .08)
        for n, p in zip(tri[c], (-.5, .1, .5)): s.add(pad(midi(n) - 12, 4 * s.beat, .7, 1000), at, .4, p, .4)
        for e in ((1.5, 3.5) if not chorus else (0, .75, 1.5, 2.5, 3)):
            for n in tri[c]: s.add(brass(n, .14, .85), at + e, .26, -.2, .3)
        if i % 8 == 7:
            for k in range(8): s.add(tom('E2' if k > 3 else 'B2', .5 + .06 * k), at + 2 + k * .25, .5, .3 - k * .08, .25)
    s.line(whistle, '-:1 E5:.5 G5:.5 B5:1 A5:.5 G5:.5 E5:2 -:1 D5:.5 E5:.5 G5:1.5 E5:.5 D5:1 E5:1 F#5:3 -:1 -:1 E5:.5 G5:.5 B5:1 A5:.5 G5:.5 E5:2 -:1 G5:.5 A5:.5 C6:1.5 B5:.5 A5:1 G5:1 F#5:1 A5:1 B5:2', 32, .42, .15, .4)
    s.line(lead, 'E5:1.5 E5:.5 G5:1 E5:1 F#5:1.5 F#5:.5 A5:1 F#5:1 G5:1.5 B5:.5 E6:2 D6:1 B5:1 G5:2 E5:1.5 E5:.5 G5:1 C6:1 A5:1.5 F#5:.5 A5:1 D6:1 B5:2 D6:1 B5:1 D#6:2 B5:1 -:1', 64, .32, -.1, .4)
    s.line(whistle, 'E6:1 D6:.5 B5:.5 G5:2 B5:1 A5:.5 G5:.5 D5:2 E5:1 G5:1 C6:1 B5:1 A5:2 F#5:2 E6:1 D6:.5 B5:.5 G5:2 B5:1 A5:.5 G5:.5 D5:2 E5:1 A5:1 C6:1 E6:1 D#6:2 B5:1 -:1', 96, .42, .15, .4)
    return s.finish(.3, 1.6, 9500)


def copsrobbers():
    """A chase through the neighbourhood, like the films of the seventies: a walking bass on tiptoe, a guitar that scratches, a sneaking clarinet and
    brass that shouts; darbuka in the breath. A minor with a hijaz turn, 142 bpm, 48 bars."""
    s = Track(142, 48)
    prog = ['Am', 'Am', 'Dm', 'Am', 'F', 'G', 'E', 'E'] * 6
    walk = {'Am': 'A1 C2 D2 E2 G2 E2 D2 C2', 'Dm': 'D2 F2 A2 F2 C3 A2 F2 E2', 'F': 'F1 A1 C2 D2 F2 D2 C2 A1', 'G': 'G1 B1 D2 E2 G2 E2 D2 B1', 'E': 'E2 E2 F2 E2 D2 B1 G#1 B1'}
    tri = {'Am': ['C4', 'E4', 'G4'], 'Dm': ['C4', 'F4', 'A4'], 'F': ['C4', 'F4', 'A4'], 'G': ['B3', 'D4', 'G4'], 'E': ['B3', 'D4', 'G#4']}
    for i, c in enumerate(prog):
        at = i * 4; part = i // 8  # 0 tiptoe, 1 chase, 2 tune, 3 breath with darbuka, 4 tune higher, 5 everything
        low = walk[c].split()
        for k, n in enumerate(low):
            if part in (0, 3):
                if k % 2 == 0: s.add(upright(n, .34, .95), at + k * .5, .95, 0, .08)
            else:
                s.add(bass(n, .24, 1 if k % 2 == 0 else .7, .55), at + k * .5, .52, 0, .05); s.add(upright(n, .2, .5), at + k * .5, .4, 0, .05)
        # the scratching guitar: short, dark, off the beat
        for k, e in enumerate((.5, .75, 1.5, 2.25, 2.5, 3.5) if part in (1, 2, 4, 5) else (1.5, 3.5)):
            for m in tri[c]: s.add(pluck(midi(m) + 12 * (k % 3 == 2), .07, .6 if k % 2 else .85, .9), at + e, .26, .45, .1)
        if part in (2, 4, 5):
            for m, w in zip(tri[c], (-.5, 0, .5)): s.add(pad(m, 4 * s.beat, .8, 1800), at, .24, w, .5)
        if part == 3:
            for m, w in zip(tri[c], (-.5, 0, .5)): s.add(pad(midi(m) - 12, 4.1 * s.beat, .8, 900), at, .5, w, .6)
            for e, f, v in ((0, dum, 1), (.75, tek, .6), (1.25, tek, .7), (2, dum, .85), (2.5, tek, .5), (2.75, tek, .6), (3.25, tek, .8), (3.75, tek, .5)): s.add(f(v), at + e, .7, -.15, .22)
        if part in (1, 2, 4, 5):
            for e, v in ((0, 1), (.75, .6), (2.25, .85), (2.75, .55)): s.add(kick(v, 135, 48, .2), at + e, .72, 0, .04)
            for e in (1, 3): s.add(snare(.95, .16), at + e, .46, .05, .16)
            for e in (1.75, 3.75): s.add(snare(.3, .08), at + e, .4, .05, .16)
        if i % 8 == 7:
            for k in range(6): s.add(tom(('A3', 'A3', 'E3', 'E3', 'C3', 'A2')[k], .8), at + 2.5 + k * .25, .5, .5 - k * .2, .2)
        if i % 8 == 0 and part: s.add(bell('A6', 1.8, .5), at, .14, -.4, .7)
    s.beatline(woodblock, 'x..x..x.', .5, 0, 8, gain=.34, pan=-.4)
    s.beatline(hat, 'x.o.x.o.', .5, 0, 8, gain=.3, pan=.3)
    for at, n in ((32, 16), (128, 16)): s.beatline(hat, 'xoxoxoxoxoxoxoxo', .25, at, n, gain=.27, pan=.3); s.beatline(shaker, '..x...x.', .5, at, n, gain=.5, pan=-.35)
    s.beatline(shaker, 'x.xox.xo', .25, 96, 16, gain=.4, pan=.4)
    sneak = 'A4:.5 -:.5 C5:.5 -:.5 E5:.5 D#5:.5 E5:.5 -:.5 A4:.5 -:.5 C5:.5 B4:.5 A4:1 -:1 D5:.5 -:.5 F5:.5 -:.5 A5:.5 G#5:.5 A5:.5 -:.5 E5:.5 D5:.5 C5:.5 B4:.5 A4:1 -:1 F4:.5 A4:.5 C5:.5 F5:.5 E5:1 C5:1 D5:.5 B4:.5 G4:.5 B4:.5 D5:1.5 -:.5 E5:.5 F5:.5 G#5:.5 F5:.5 E5:1 D5:.5 C5:.5 B4:.5 C5:.5 D5:.5 B4:.5 G#4:1 -:1'
    s.line(lambda n, d, v: bow(n, d, v), sneak, 0, .42, -.15, .35)
    s.line(brass, 'A4:1.5 C5:.5 E5:1.5 D5:.5 C5:.5 D5:.5 E5:1 A4:2 D5:1.5 F5:.5 A5:1.5 G5:.5 E5:1 C5:1 A4:2 F5:1 E5:.5 D5:.5 C5:1 F5:1 G5:1 F5:.5 E5:.5 D5:1 G5:1 G#5:1.5 F5:.5 E5:1 D5:1 E5:3 -:1', 64, .5, .1, .3)
    s.line(lambda n, d, v: bow(n, d, v), 'E5:2 F5:1 E5:1 D5:1 C5:1 A4:2 F5:2 A5:1 F5:1 E5:3 -:1 C5:2 F5:1 E5:1 D5:2 G5:1 F5:1 E5:1 F5:1 G#5:1 F5:1 E5:4', 96, .46, -.1, .6)
    s.line(brass, 'A4:1.5 C5:.5 E5:1.5 D5:.5 C5:.5 D5:.5 E5:1 A4:2 D5:1.5 F5:.5 A5:1.5 G5:.5 E5:1 C5:1 A4:2 F5:1 E5:.5 D5:.5 C5:1 F5:1 G5:1 F5:.5 E5:.5 D5:1 G5:1 G#5:1.5 F5:.5 E5:1 D5:1 E5:3 -:1', 128, .46, .15, .3)
    s.line(lambda n, d, v: mallet(n, d, v), sneak.replace('5:', '6:').replace('4:', '5:'), 128, .2, -.4, .3)
    s.line(brass, '[A4,E5]:.5 -:1 [A4,E5]:.5 -:1 [C5,G5]:1 [A4,E5]:.5 -:1 [G4,D5]:.5 [A4,E5]:2 [D5,A5]:.5 -:1 [D5,A5]:.5 -:1 [F5,C6]:1 [A4,E5]:.5 -:1 [C5,G5]:.5 [A4,E5]:2 [F4,C5]:.5 -:1 [F4,C5]:.5 [A4,F5]:2 [G4,D5]:.5 -:1 [G4,D5]:.5 [B4,G5]:2 [G#4,E5]:.5 -:1 [G#4,E5]:.5 -:1 [B4,F5]:1 [B4,E5]:3 -:1', 160, .42, .1, .3)
    s.line(lambda n, d, v: bow(n, d, v), sneak, 160, .3, -.35, .35)
    return s.finish(.2, 1.0, 12500)


def balloons():
    """A fair above the clouds: a ukulele that never sits still, a tuba that hops, a whistled tune, a marimba that answers, claps and a small brass band.
    G major, 138 bpm, 44 bars."""
    s = Track(138, 44)
    prog = ['G', 'Em', 'C', 'D', 'G', 'B7', 'C', 'D'] * 3 + ['Em', 'C', 'G', 'D', 'Em', 'C', 'Am', 'D'] + ['G', 'Em', 'C', 'D', 'G', 'B7', 'C', 'D'] + ['C', 'D', 'G', 'D']
    low = {'G': ('G1', 'D2'), 'Em': ('E2', 'B1'), 'C': ('C2', 'G1'), 'D': ('D2', 'A1'), 'B7': ('B1', 'F#2'), 'Am': ('A1', 'E2')}
    uke = {'G': ['G4', 'B4', 'D5'], 'Em': ['G4', 'B4', 'E5'], 'C': ['G4', 'C5', 'E5'], 'D': ['F#4', 'A4', 'D5'], 'B7': ['F#4', 'A4', 'D#5'], 'Am': ['A4', 'C5', 'E5']}
    for i, c in enumerate(prog):
        at = i * 4; part = min(5, i // 8)  # 0 the ukulele alone, 1 tune, 2 everything, 3 clouds go by, 4 tune with brass, 5 the way back
        calm = part == 3
        for k, (e, v) in enumerate(((0, .9), (1, .5), (1.5, .75), (2.5, .8), (3, .5), (3.5, .7)) if not calm else ((0, .7), (1.5, .5), (3, .5))):
            up = k % 2
            for j, n in enumerate(uke[c][::-1] if up else uke[c]): s.add(pluck(n, .34 if not calm else .8, v, .8), at + e + j * .018, .42, .3, .15)
        for e, k in ((0, 0), (2, 1)):
            if part > 0: s.add(upright(low[c][k], .3, .95), at + e, .9, -.05, .08); s.add(brass(low[c][k], .15, .7), at + e, .3, -.1, .15)
        if part in (1, 2, 4, 5):
            s.add(kick(.85), at, .55, 0, .06); s.add(kick(.7), at + 2, .5, 0, .06)
            for e in (1, 3): s.add(snare(.6, .12), at + e, .34, .08, .15); s.add(clap(.6), at + e, .26, -.2, .3)
        if part in (2, 4):
            for e in (1, 3):
                for n in uke[c]: s.add(brass(n, .12, .7), at + e + .5, .16, -.3, .25)
        if calm:
            for n, p in zip(uke[c], (-.5, 0, .5)): s.add(pad(n, 4.2 * s.beat, .8, 1500), at, .4, p, .7)
            for k in range(4): s.add(bell(midi(uke[c][k % 3]) + 12, 1.4, .5), at + k + .5, .13, (-.6, .6)[k % 2], .8)
        if i % 8 == 7:
            for k in range(6): s.add(woodblock(.5 + .08 * k, 700 + 140 * k), at + 2.5 + k * .25, .3, .4 - .15 * k, .2)
    s.beatline(shaker, 'x.xxx.xx', .5, 32, 16, gain=.34, pan=.45)
    s.beatline(shaker, 'x.xxx.xx', .5, 128, 12, gain=.34, pan=.45)
    a = 'D5:.5 G5:.5 B5:1 A5:.5 G5:.5 E5:1 G5:.5 A5:.5 G5:1 E5:.5 D5:.5 E5:1 C6:1 B5:.5 A5:.5 G5:1 E5:1 F#5:1 A5:.5 F#5:.5 D5:2 D5:.5 G5:.5 B5:1 D6:.5 B5:.5 G5:1 A5:.5 B5:.5 A5:1 F#5:.5 D#5:.5 F#5:1 E5:.5 G5:.5 C6:1 B5:.5 A5:.5 G5:1 A5:1 F#5:1 D5:2'
    for at, g in ((32, .46), (64, .5), (128, .5)): s.line(whistle, a, at, g, -.12, .35)
    s.line(lambda n, d, v: mallet(n, d, v), 'B5:.5 D6:.5 G6:.5 D6:.5 B5:1 G5:1 G5:.5 B5:.5 E6:.5 B5:.5 G5:2 E5:.5 G5:.5 C6:.5 G5:.5 E6:1 C6:1 D6:.5 A5:.5 F#5:.5 A5:.5 D6:2 B5:.5 D6:.5 G6:.5 D6:.5 B5:1 G5:1 B5:.5 F#5:.5 D#6:.5 B5:.5 F#5:2 C6:.5 E6:.5 G6:.5 E6:.5 C6:1 E6:1 D6:.5 C6:.5 A5:.5 F#5:.5 D5:2', 64, .34, .35, .4)
    s.line(whistle, 'E5:3 G5:1 E5:3 C5:1 D5:3 G5:1 F#5:4 E5:3 G5:1 C6:3 B5:1 A5:2 C6:2 B5:1 A5:1 F#5:2', 96, .34, 0, .7)
    s.line(brass, 'G4:1.5 B4:.5 D5:2 E5:1.5 D5:.5 B4:2 C5:1.5 E5:.5 G5:2 F#5:1 E5:1 D5:2 G4:1.5 B4:.5 D5:2 D#5:1.5 F#5:.5 B4:2 E5:1 G5:1 E5:1 C5:1 D5:1 F#5:1 A4:2', 128, .3, .2, .35)
    s.line(whistle, 'E5:1 G5:1 C6:2 D6:1 C6:.5 B5:.5 A5:2 B5:1 G5:1 D5:2 F#5:.5 A5:.5 D6:1 -:2', 160, .46, -.12, .4)
    return s.finish(.26, 1.4, 11500)


def race_day():
    """Racing by daylight: drums that run straight ahead, a driving bass in eighths, a clipped guitar-like saw and a wide open tune. E minor to G, 150 bpm, 40 bars."""
    s = Track(150, 40)
    prog = ['Em', 'Em', 'C', 'D', 'Em', 'G', 'C', 'D'] * 2 + ['G', 'D', 'Em', 'C', 'G', 'D', 'C', 'D'] + ['Em', 'C', 'G', 'D', 'Am', 'C', 'D', 'D'] + ['G', 'D', 'Em', 'C', 'G', 'D', 'C', 'D']
    low = {'Em': 'E2', 'C': 'C2', 'D': 'D2', 'G': 'G1', 'Am': 'A1'}
    tri = {'Em': ['E4', 'G4', 'B4'], 'C': ['E4', 'G4', 'C5'], 'D': ['D4', 'F#4', 'A4'], 'G': ['D4', 'G4', 'B4'], 'Am': ['E4', 'A4', 'C5']}
    for i, c in enumerate(prog):
        at = i * 4; part = i // 8  # 0 the engine starts, 1 the first tune, 2 open road, 3 a breath, 4 open road again
        calm = part == 3
        for k in range(8):
            up = 12 if k in (3, 6) and not calm else 0
            s.add(bass(midi(low[c]) + up, .2 if not calm else .3, .95 if k % 2 == 0 else .7, .55), at + k * .5, .62 if not calm else .42, 0, .05)
        for j, n in enumerate(tri[c]):
            for e in ((0, .75, 1.5, 2.5, 3.25) if not calm else (0, 2)):
                s.add(saw(n, .13 if not calm else .9, .7, 2600 if part else 1500), at + e, .2, (-.55, 0, .55)[j], .25)
            s.add(pad(midi(n) + (12 if part in (2, 4) else 0), 4 * s.beat, .7, 1900), at, .3, (.5, 0, -.5)[j], .6)
        if not calm:
            for e in (0, 1.5, 2) if i % 2 else (0, 2, 2.75): s.add(kick(1.0, 140, 48, .24), at + e, .82, 0, .04)
            for e in (1, 3): s.add(snare(1.0, .18), at + e, .55, .05, .2)
        else:
            for e in range(4): s.add(kick(.7, 130, 46, .2), at + e, .5, 0, .04)
        if i % 8 == 7:
            for k in range(8): s.add(tom(['D3', 'B2', 'A2', 'E2'][k // 2], .6 + .05 * k), at + 2 + k * .25, .55, -.5 + k * .14, .2)
        if i % 8 == 0 and i: s.add(bell('E6', 2.2, .5), at, .16, .3, .8)
    s.beatline(hat, 'x.xxx.xxx.xxx.xo', .25, 0, 96, gain=.33, pan=.35)
    s.beatline(hat, 'x.xxx.xxx.xxx.xo', .25, 128, 32, gain=.36, pan=.35)
    s.beatline(shaker, 'xoxo', .5, 32, 64, gain=.32, pan=-.4)
    s.line(lead, 'B4:1 E5:1.5 F#5:.5 G5:1 G5:.5 F#5:.5 E5:1 D5:1 B4:1 C5:1 E5:1.5 G5:.5 E5:1 F#5:1.5 E5:.5 D5:2 B4:1 E5:1.5 F#5:.5 G5:1 B5:1.5 A5:.5 G5:1 D5:1 E5:1 G5:1 C6:1 B5:1 A5:3 -:1', 32, .4, .08, .35)
    a = 'B5:2 D6:1 B5:1 A5:1.5 F#5:.5 D5:2 G5:1.5 B5:.5 E6:1 D6:1 C6:1.5 B5:.5 G5:2 B5:2 D6:1 G6:1 F#6:1.5 D6:.5 A5:2 E6:1 D6:1 C6:1 B5:1 A5:1.5 B5:.5 D6:2'
    for at, g in ((64, .42), (128, .46)): s.line(lead, a, at, g, .08, .4)
    s.line(brass, 'G4:2 B4:2 A4:2 F#4:2 G4:2 B4:2 E5:1 D5:1 C5:2 B4:2 D5:2 D5:1.5 A4:.5 F#4:2 G4:1 A4:1 C5:2 A4:1 B4:1 D5:2', 128, .34, -.3, .35)
    s.line(lambda n, d, v: mallet(n, d, v, False), 'E5:.5 G5:.5 B5:.5 E6:.5 B5:.5 G5:.5 E5:1 C5:.5 E5:.5 G5:.5 C6:.5 G5:.5 E5:.5 C5:1 D5:.5 G5:.5 B5:.5 D6:.5 B5:.5 G5:.5 D5:1 D5:.5 F#5:.5 A5:.5 D6:.5 A5:.5 F#5:.5 D5:1 C5:.5 E5:.5 A5:.5 C6:.5 A5:.5 E5:.5 C5:1 C5:.5 E5:.5 G5:.5 C6:.5 E6:1 C6:1 D5:.5 F#5:.5 A5:.5 D6:.5 F#6:2 D6:.25 A5:.25 F#5:.25 D5:.25 D6:.25 A5:.25 F#5:.25 D5:.25 D6:2', 96, .36, .25, .6)
    return s.finish(.22, 1.0, 13000)


def race_night():
    """Racing by night: a machine heart on every beat, a bass that breathes round it, glass arpeggios and a slow neon tune. A minor, 124 bpm, 32 bars."""
    s = Track(124, 32)
    prog = ['Am', 'Am', 'F', 'G', 'Am', 'Em', 'F', 'G'] * 2 + ['F', 'G', 'Em', 'Am', 'F', 'G', 'Am', 'Am'] + ['Am', 'C', 'F', 'G', 'Am', 'C', 'F', 'G']
    low = {'Am': 'A1', 'F': 'F1', 'G': 'G1', 'Em': 'E1', 'C': 'C2'}
    tri = {'Am': ['A4', 'C5', 'E5'], 'F': ['A4', 'C5', 'F5'], 'G': ['G4', 'B4', 'D5'], 'Em': ['G4', 'B4', 'E5'], 'C': ['G4', 'C5', 'E5']}
    for i, c in enumerate(prog):
        at = i * 4; part = i // 8  # 0 lights come on, 1 tune, 2 a bridge, 3 everything
        for e in range(4): s.add(kick(1.0, 128, 44, .3), at + e, .82, 0, .03)
        for e in range(4):
            for k, v in ((.25, .6), (.5, .95), (.75, .7)): s.add(bass(midi(low[c]) + (12 if k == .75 and e % 2 else 0), .17, v, .45), at + e + k, .66, 0, .04)
        if part or i > 3:
            for e in (1, 3): s.add(snare(.9, .22), at + e, .42, 0, .5); s.add(clap(.7), at + e, .3, .1, .4)
        ch = tri[c]
        for k in range(16):
            n = midi(ch[(k * 2 + k // 3) % 3]) + (12 if k % 4 > 1 else 0)
            s.add(pluck(n, .16, .55 + .3 * (k % 3 == 0), .9), at + k * .25, .24 if part != 2 else .16, .6 * np.sin(k * .8), .45)
        for j, n in enumerate(ch):
            s.add(pad(midi(n) - 12, 4 * s.beat, .85, 1300 + 500 * part), at, .42, (-.5, 0, .5)[j], .7)
            if part == 3: s.add(saw(n, 3.6 * s.beat, .35, 1900), at, .13, (.6, 0, -.6)[j], .5)
        if i % 8 == 7:
            for k in range(4): s.add(tom(['A2', 'F2', 'E2', 'A1'][k], .9), at + 2 + k * .5, .5, -.4 + k * .25, .4)
        if i % 8 == 0: s.add(bell('A5', 3, .5), at, .16, -.3, 1.0)
    s.beatline(hat, '..x...x...x...xo', .25, 16, 28, gain=.4, pan=.25)
    s.beatline(shaker, 'xoxx', .25, 32, 96, gain=.22, pan=-.4)
    a = 'E5:3 D5:1 C5:2 E5:2 A5:3 G5:1 B4:2 D5:2 E5:3 G5:1 B5:2 G5:2 A5:1.5 G5:.5 F5:1 E5:1 D5:3 -:1'
    s.line(lead, a, 32, .4, .1, .55)
    s.line(lead, 'C6:2 A5:1 C6:1 D6:2 B5:2 B5:1.5 G5:.5 E5:2 E5:1 A5:1 C6:2 A5:2 C6:1 F6:1 E6:1.5 D6:.5 B5:2 A5:6 -:2', 64, .36, .1, .6)
    s.line(lead, 'E6:3 D6:1 E6:1.5 D6:.5 C6:2 A5:3 C6:1 B5:2 D6:2 E6:3 D6:1 G6:1.5 E6:.5 C6:2 F6:1.5 E6:.5 C6:2 D6:3 -:1', 96, .36, .1, .5)
    s.line(brass, 'A4:3 G4:1 G4:2 C5:2 F4:3 A4:1 G4:2 B4:2 A4:3 B4:1 C5:2 E5:2 C5:2 A4:2 B4:3 -:1', 96, .3, -.3, .5)
    return s.finish(.34, 1.8, 12000)


def okey():
    """The coffee house at nine in the evening: G nihavent, kanun over a slow sofyan, a violin that answers. 96 bpm, 24 bars."""
    s = Track(96, 24)
    prog = ['Gm', 'Cm', 'D', 'Gm', 'Eb', 'Cm', 'D', 'Gm'] * 3
    low = {'Gm': ('G2', 'D2'), 'Cm': ('C2', 'G2'), 'D': ('D2', 'A2'), 'Eb': ('Eb2', 'Bb2')}
    tri = {'Gm': ['G3', 'Bb3', 'D4'], 'Cm': ['G3', 'C4', 'Eb4'], 'D': ['F#3', 'A3', 'D4'], 'Eb': ['G3', 'Bb3', 'Eb4']}
    for i, c in enumerate(prog):
        at = i * 4; a, b = low[c]
        s.add(upright(a, .8, .85), at, .8); s.add(upright(b, .5, .7), at + 2, .7); s.add(upright(a, .3, .6), at + 3.5, .55)
        for e in (1, 1.5, 3):
            for k, n in enumerate(tri[c]): s.add(pluck(n, .2, .45, .7), at + e + k * .02, .34, -.4, .3)
        if i >= 8:
            for k, n in enumerate(tri[c]): s.add(pad(n, 4 * s.beat, .7, 900), at, .42, (-.5, 0, .5)[k], .5)
    s.beatline(dum, 'x.......x.......', .25, 0, 24, gain=.55, wet=.15)
    s.beatline(tek, '....x.o.....x.oo', .25, 0, 24, gain=.42, pan=.25, wet=.15)
    a = 'D5:1 Eb5:.5 D5:.5 C5:.5 Bb4:.5 A4:1 C5:1.5 Bb4:.5 A4:.5 G4:.5 C5:1 A4:1 Bb4:.5 C5:.5 D5:1 F#4:1 G4:3 -:1 '
    b = 'G5:1.5 F5:.5 Eb5:1 Bb4:1 Eb5:1 D5:.5 C5:.5 G4:1 C5:1 D5:.5 C5:.5 Bb4:.5 A4:.5 F#4:1 A4:1 G4:3 -:1 '
    s.line(pluck, a + b, 0, .72, .1, .3, bright=.55)
    s.line(bow, 'G4:2 D5:2 Eb5:3 C5:1 D5:2 A4:2 Bb4:4 Bb4:2 Eb5:2 C5:3 Eb5:1 D5:1 C5:1 A4:2 G4:4', 32, .46, -.15, .6)
    s.line(pluck, a + b, 64, .7, .1, .3, bright=.55)
    s.line(bow, 'Bb4:4 G4:2 C5:2 A4:4 G4:2 Bb4:2 G4:4 Eb4:2 G4:2 F#4:4 G4:4', 64, .34, -.3, .6)
    return s.finish(.32, 1.8, 10000)


def memory():
    """The tile workshop: a music box over a harp in E, brush by brush. 88 bpm, 24 bars of three."""
    s = Track(88, 24, 3)
    prog = ['E', 'C#m', 'A', 'B', 'E', 'G#m', 'A', 'B'] * 3
    low = {'E': 'E2', 'C#m': 'C#3', 'A': 'A2', 'B': 'B2', 'G#m': 'G#2'}
    tri = {'E': ['B3', 'E4', 'G#4'], 'C#m': ['C#4', 'E4', 'G#4'], 'A': ['A3', 'C#4', 'E4'], 'B': ['B3', 'D#4', 'F#4'], 'G#m': ['B3', 'D#4', 'G#4']}
    for i, c in enumerate(prog):
        at = i * 3; ch = tri[c]
        s.add(pluck(low[c], .6, .7, .5), at, .6, -.15, .4)
        for k, n in enumerate((ch[0], ch[1], ch[2], ch[1], ch[2])): s.add(pluck(n, .3, .45, .65), at + .5 * (k + 1), .4, -.45 + k * .2, .5)
        s.add(woodblock(.25, 1700), at + 1, .26, .5, .4); s.add(woodblock(.2, 1400), at + 2, .24, .5, .4)
        if i >= 8:
            for k, n in enumerate(ch): s.add(pad(n, 3 * s.beat, .7, 1100), at, .4, (-.5, 0, .5)[k], .6)
        if i % 8 == 7: s.add(bell('B5', 2.4, .5), at + 2, .16, .3, .8)
    box = lambda n, d, v: mallet(n, d, v, False)
    s.line(box, 'B5:1 G#5:.5 E5:.5 F#5:1 E5:2 G#5:1 C#6:1 B5:.5 A5:.5 E5:1 D#5:2 F#5:1 G#5:1 B5:.5 E6:.5 D#6:1 B5:2 G#5:1 A5:1 C#6:1 A5:1 F#5:3', 0, .66, .15, .55)
    s.line(piano, 'E5:3 G#5:2 E5:1 C#5:2 E5:1 D#5:3 B4:2 E5:1 D#5:3 C#5:1 E5:1 A5:1 F#5:3', 24, .5, -.1, .5)
    s.line(box, 'E6:1 B5:1 G#5:1 C#6:1.5 B5:.5 G#5:1 A5:1 E5:1 C#6:1 B5:3 G#5:.5 B5:.5 E6:1 B5:1 D#6:1.5 B5:.5 G#5:1 A5:.5 B5:.5 C#6:1 E6:1 D#6:3', 48, .62, .15, .55)
    s.line(piano, 'G#4:3 E4:3 E4:3 F#4:3 G#4:3 G#4:3 A4:3 B4:3', 48, .4, -.2, .5)
    return s.finish(.5, 2.4, 10000)


def trivia():
    """Quiz night at the old theatre: a sneaking walk on the double bass, finger snaps, cheeky brass. B flat, 126 bpm, 24 bars, swung."""
    s = Track(126, 24)
    prog = ['Bb', 'Gm', 'Cm', 'F', 'Bb', 'Gm', 'Eb', 'F'] * 3
    walk = {'Bb': ['Bb2', 'D3', 'F3', 'F#3'], 'Gm': ['G2', 'Bb2', 'D3', 'C#3'], 'Cm': ['C3', 'Eb3', 'G2', 'E2'], 'F': ['F2', 'A2', 'C3', 'A2'], 'Eb': ['Eb3', 'G2', 'Bb2', 'E3']}
    tri = {'Bb': ['D4', 'F4', 'A4'], 'Gm': ['D4', 'F4', 'Bb4'], 'Cm': ['Eb4', 'G4', 'Bb4'], 'F': ['Eb4', 'A4', 'C5'], 'Eb': ['D4', 'G4', 'Bb4']}
    for i, c in enumerate(prog):
        at = i * 4
        for k, n in enumerate(walk[c]): s.add(upright(n, .42, .9 if k % 2 == 0 else .75), at + k, .85)
        if i >= 8:
            for e in (1.58, 3):
                for n in tri[c]: s.add(keys(n, .3 * s.beat, .65), at + e, .3, -.3, .25)
        if i % 8 == 7:
            for k in range(6): s.add(snare(.4 + .08 * k, .12), at + 2 + k / 3, .38, .1, .2)
    s.beatline(clap, '.x.x', 1, 0, 24, gain=.34, wet=.25)
    s.beatline(hat, 'x.xox.xo', .5, 0, 48, gain=.42, pan=.35, swing=.08)
    s.beatline(kick, 'x...', 1, 32, 16, gain=.5)
    s.line(lambda n, d, v: mallet(n, d, v, False), '-:.5 F5:.5 D5:.5 F5:.5 A5:1 F5:1 G5:.5 F5:.5 D5:1 -:2 -:.5 G5:.5 Eb5:.5 G5:.5 Bb5:1 G5:1 A5:.5 G5:.5 F5:1 -:2 -:.5 F5:.5 D5:.5 F5:.5 Bb5:1 A5:1 G5:.5 Bb5:.5 D6:1 -:2 Eb6:1 D6:.5 Bb5:.5 G5:1 Bb5:1 C6:1 A5:1 F5:2', 0, .6, .2, .3, swing=.055)
    s.line(brass, 'D5:1.5 F5:.5 Bb4:1 -:1 D5:.5 C#5:.5 D5:1 G4:2 Eb5:1.5 G5:.5 C5:1 -:1 Eb5:.5 D5:.5 C5:1 A4:2 D5:1.5 F5:.5 Bb5:1 A5:1 G5:.5 F5:.5 D5:1 Bb4:2 G4:1 Bb4:1 Eb5:1 G5:1 F5:3 -:1', 32, .46, -.1, .35, swing=.055)
    s.line(brass, '-:1 [D4,F4,Bb4]:.5 -:2.5 -:1 [D4,F4,Bb4]:.5 -:2.5 -:1 [Eb4,G4,C5]:.5 -:2.5 -:1 [Eb4,A4,C5]:.5 -:1.5 [Eb4,A4,C5]:.5 -:.5 -:1 [D4,F4,Bb4]:.5 -:2.5 -:1 [D4,G4,Bb4]:.5 -:2.5 [Eb4,G4,Bb4]:1 -:1 [Eb4,G4,Bb4]:1 -:1 [F4,A4,Eb5]:3 -:1', 64, .42, -.25, .3)
    s.line(keys, 'Bb5:.5 A5:.5 F5:.5 D5:.5 F5:2 G5:.5 F5:.5 D5:.5 Bb4:.5 D5:2 C5:.5 Eb5:.5 G5:.5 Bb5:.5 G5:2 A5:.5 G5:.5 Eb5:.5 C5:.5 F5:2 Bb5:.5 A5:.5 F5:.5 D5:.5 F5:2 G5:.5 A5:.5 Bb5:.5 D6:.5 Bb5:2 G5:.5 Bb5:.5 Eb6:.5 D6:.5 Bb5:2 C6:1 A5:1 F5:2', 64, .5, .25, .3, swing=.055)
    return s.finish(.26, 1.2, 11000)


def word_chain():
    """Break time in the school yard: a skipping C major tune, a whistle and hands that clap along. 112 bpm, 24 bars."""
    s = Track(112, 24)
    prog = ['C', 'Am', 'F', 'G', 'C', 'Em', 'F', 'G'] * 3
    low = {'C': ('C2', 'G2'), 'Am': ('A2', 'E2'), 'F': ('F2', 'C3'), 'G': ('G2', 'D2'), 'Em': ('E2', 'B2')}
    tri = {'C': ['G3', 'C4', 'E4'], 'Am': ['A3', 'C4', 'E4'], 'F': ['A3', 'C4', 'F4'], 'G': ['G3', 'B3', 'D4'], 'Em': ['G3', 'B3', 'E4']}
    for i, c in enumerate(prog):
        at = i * 4; a, b = low[c]
        s.add(piano(a, .8 * s.beat, .6), at, .55, -.2, .2); s.add(piano(b, .8 * s.beat, .5), at + 2, .5, -.2, .2)
        for e in (1, 2.5, 3):
            for n in tri[c]: s.add(piano(n, .4 * s.beat, .4), at + e, .36, .1, .2)
        s.add(bass(a, .4, .6, .35), at, .5); s.add(bass(b, .3, .5, .35), at + 2, .45)
    s.beatline(woodblock, 'x..x..x.', .5, 0, 24, gain=.32, pan=.45)
    s.beatline(clap, '..x...xx', .5, 32, 16, gain=.36, wet=.2)
    s.beatline(shaker, 'xoxo', .5, 32, 32, gain=.4, pan=-.4)
    a = 'E5:.5 G5:.5 G5:1 E5:.5 D5:.5 C5:1 C5:.5 E5:.5 A5:1 G5:.5 E5:.5 C5:1 F5:.5 A5:.5 A5:.5 G5:.5 F5:1 A5:1 G5:.5 F5:.5 D5:1 G5:2 '
    b = 'E5:.5 G5:.5 C6:1 B5:.5 A5:.5 G5:1 B5:1 G5:.5 E5:.5 G5:2 A5:.5 G5:.5 F5:.5 E5:.5 F5:1 A5:1 G5:1 B4:1 D5:2 '
    s.line(piano, a + b, 0, .62, .15, .25)
    s.line(whistle, 'G5:2 E5:2 A5:3 G5:1 F5:2 C5:2 D5:4 E5:2 C6:2 B5:2 G5:2 A5:1 G5:1 F5:2 D5:1 E5:1 D5:2', 32, .3, .2, .5)
    s.line(piano, a + b, 64, .55, .15, .25)
    s.line(lambda n, d, v: mallet(n, d, v, True), 'C5:1 E5:1 G5:2 A4:1 C5:1 E5:2 F5:1 C5:1 A4:2 B4:1 D5:1 G5:2 C5:1 E5:1 G5:2 E5:1 B4:1 G4:2 A4:1 C5:1 F5:2 D5:1 G5:1 B5:2', 64, .42, -.3, .3)
    return s.finish(.28, 1.3, 11500)


PIECES = {f.__name__: f for f in (okey, memory, trivia, word_chain, race_day, race_night, balloons, copsrobbers, battleship, ludo, categories, chess, backgammon, pisti, batak, vampire, sketch, pool, golf, hoops, hockey, headball, korebe, bowling, colorstorm, forbidden, starship, giantball, hideseek, estate, checkers, fourup, mangala, domino, king, rummy51, bluff, dragon, dodgeball, wind_reef, wind_canyon, wind_bosphorus, wind_glacier, wind_volcano)}

if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for name in sys.argv[1:] or PIECES:
        x = PIECES[name]()
        save(x, OUT / f'{name}.m4a', '96k' if x.shape[1] < 70 * SR else '92k' if x.shape[1] < 76 * SR else '84k')  # a long piece stays under 900 KB, too
        print(name, f'{x.shape[1] / SR:.1f} s', f'{(OUT / f"{name}.m4a").stat().st_size // 1024} KB')
