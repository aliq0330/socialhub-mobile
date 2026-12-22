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


PIECES = {f.__name__: f for f in (battleship, ludo, categories)}

if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for name in sys.argv[1:] or PIECES:
        x = PIECES[name]()
        save(x, OUT / f'{name}.m4a')
        print(name, f'{x.shape[1] / SR:.1f} s', f'{(OUT / f"{name}.m4a").stat().st_size // 1024} KB')
