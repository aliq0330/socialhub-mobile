#!/usr/bin/env python3
"""Builds assets/avatars/staff.glb: the movements of the people who work in the venues (the café's barista; the club's bartender, DJ and doorman). Read only by a room that has such a person.

    v/bin/python tools/avatars/build_staff.py --source <folder of SeedeXR/fbx-animations-curated> [--out <folder for a look>]

Whole movements come from the owner's motion repository like all others (docs/ANIMATIONS.md). Nobody there wipes a glass or carries a tray, so for those the
body and the legs are a clip of the repository and the arms are led to where the hands must be: a hand's way is a function of the clip's own time.
Places are in metres on the finished 1.78 m man, x to his left, y up, z ahead. The app knows the same places: `src/features/world/rendering/three/crewKit.ts`.
"""
import argparse
import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import build_clips as B  # noqa: E402

R, A = B.R, B.A
SIZE = 1.78 / 1.9
TAU = 2 * np.pi


def soft(a, b, t):
    k = np.clip((t - a) / (b - a), 0, 1)
    return k * k * (3 - 2 * k)


def way(t, *stops):
    """From place to place, softly: (second, (x, y, z)), ..."""
    p = np.array(stops[0][1], float)
    out = np.broadcast_to(p, (len(t), 3)).copy()
    for (a, p), (b, q) in zip(stops, stops[1:]):
        out += soft(a, b, t)[:, None] * (np.array(q, float) - np.array(p, float))
    return out


def circle(t, middle, rx, ry, rz, turns, length):
    w = TAU * turns * t / length
    return np.array(middle, float) + np.stack([rx * np.cos(w), ry * np.sin(w), rz * np.sin(w)], -1)


def wiping(t, n):
    """Round and round in the glass; while it is held up to the light the cloth hangs down."""
    rests = (soft(n * .60, n * .68, t) - soft(n * .86, n * .95, t))[:, None]
    return circle(t, (-.025, 1.20, .30), .035, .02, .03, round(n / .75), n) * (1 - rests) + np.array((-.17, 1.02, .27)) * rests


TRAY = (.25, 1.10, .33)
SERVE = 2.6  # seconds: takes the cup at .75, lets go of it at 1.6
MACHINE = .47
BEAT = .5  # the club's clips are made at 120 beats a minute; the app plays them in time with the track
LISTEN = A + 'dance/hip-hop/hip-hop-just-listening-dancing-variation'


def beats(t, down=.35):
    """0..1, once a beat: quickly down, softly up again."""
    p = (t / BEAT) % 1
    return np.where(p < down, np.sin(p / down * np.pi / 2), np.cos((p - down) / (1 - down) * np.pi / 2)) ** 2


def shaking(t, n):
    """The shaker beside the ear: to and fro three times a second, with a wide swing over it."""
    w = TAU * round(n * 3.2) * t / n
    k = (soft(0, .5, t) - soft(n - .55, n - .05, t))[:, None]
    up = np.stack([-.16 + .012 * np.sin(w * .5), 1.42 + .035 * np.sin(w), .24 + .085 * np.cos(w)], -1)
    return np.array((-.05, 1.14, .34)) * (1 - k) + up * k


def on_deck(t, n, x, y, z, size):
    """A hand on a turning record: to and fro in the half of the beat, still in the other."""
    p = (t / BEAT) % 4
    k = (soft(0, .25, p) - soft(.45, .7, p) + soft(1, 1.25, p) - soft(1.45, 1.7, p) + soft(3, 3.2, p) - soft(3.7, 3.95, p))[:, None]
    return np.array((x, y, z)) + np.array((size, 0, -size * .5)) * k

# name: (file, options, {side: (way of the hand, turn about the forearm in degrees, 'open' | 'grip')}, how far the back bends (degrees over the time))
STAFF = {
    'Staff_greet': (A + 'gestures/greeting/greeting-while-standing', {'start': 1.2, 'end': 4.4}, {}, None),
    'Staff_thanks': (A + 'gestures/greeting/being-thankful-while-standing', {}, {}, None),
    'Staff_talk': (A + 'gestures/conversation/general-conversation', {'end': 7}, {}, None),
    'Staff_wipe': (A + 'idle/general/male-standing-idle-01', {}, {
        'Left': (lambda t, n: way(t, (0, (.09, 1.13, .29)), (n * .62, (.09, 1.13, .29)), (n * .70, (.13, 1.36, .34)), (n * .84, (.13, 1.36, .34)), (n * .93, (.09, 1.13, .29))), 60, 'grip'),
        'Right': (lambda t, n: wiping(t, n), 40, 'grip'),
    }, None),
    'Staff_brew': (A + 'idle/general/male-standing-idle-01', {}, {
        'Left': (lambda t, n: way(t, (0, (.11, 1.16, MACHINE - .03)), (n * .55, (.11, 1.16, MACHINE - .03)), (n * .65, (.16, 1.22, MACHINE - .1)), (n * .88, (.16, 1.22, MACHINE - .1)), (n * .98, (.11, 1.16, MACHINE - .03))), 60, 'grip'),
        'Right': (lambda t, n: way(t, (0, (-.12, 1.30, MACHINE)), (n * .12, (-.02, 1.27, MACHINE)), (n * .24, (-.14, 1.30, MACHINE)), (n * .5, (-.14, 1.30, MACHINE)), (n * .62, (-.2, 1.40, MACHINE - .02)), (n * .8, (-.2, 1.34, MACHINE - .02)), (n * .98, (-.12, 1.30, MACHINE))), 20, 'grip'),
    }, lambda t, n: 7 + 0 * t),
    'Staff_carry': (A + 'idle/general/male-standing-idle-01', {}, {'Left': (lambda t, n: way(t, (0, TRAY)), 165, 'open')}, None),
    'Staff_carry_walk': (A + 'locomotion/walk/male-hurried-walk', {'place': 'trend'}, {'Left': (lambda t, n: way(t, (0, TRAY)), 165, 'open')}, None),
    'Staff_serve': (A + 'idle/general/male-standing-idle-01', {'end': SERVE, 'loop': False}, {
        'Left': (lambda t, n: way(t, (0, TRAY), (.7, TRAY), (1.5, (.34, 1.02, .22)), (1.8, (.34, 1.02, .22)), (2.5, TRAY)), 165, 'open'),
        'Right': (lambda t, n: way(t, (0, (-.27, .93, .10)), (.65, (.16, 1.19, .33)), (.85, (.13, 1.25, .36)), (1.5, (-.02, .87, .60)), (1.75, (-.05, .92, .55)), (2.5, (-.27, .93, .10))), 40, 'grip'),
    }, lambda t, n: 24 * (soft(.8, 1.5, t) - soft(1.75, 2.45, t))),
    # the night club (docs/PLACES.md §11): who mixes the drinks, who plays, who is on the door
    'Staff_shake': (A + 'idle/general/male-standing-idle-01', {'end': 5}, {
        'Right': (lambda t, n: shaking(t, n) + np.array((-.012, -.075, 0)), 40, 'grip'),
        'Left': (lambda t, n: shaking(t, n) + np.array((.02, .085, .01)), -30, 'grip'),
    }, lambda t, n: -5 * (soft(0, .5, t) - soft(n - .55, n, t))),
    'Staff_pour': (A + 'idle/general/male-standing-idle-01', {'end': 4}, {
        'Right': (lambda t, n: way(t, (0, (-.16, 1.16, .34)), (.7, (-.05, 1.42, .40)), (2.9, (-.05, 1.47, .40)), (3.6, (-.16, 1.16, .34))), 75, 'grip'),
        'Left': (lambda t, n: way(t, (0, (.12, 1.13, .40))), 60, 'grip'),
    }, lambda t, n: 9 * (soft(.2, .8, t) - soft(3, 3.7, t))),
    'Staff_dj': (LISTEN, {'end': 8, 'place': 'lock'}, {
        'Left': (lambda t, n: on_deck(t, n, .47, 1.15, .50, .06), 95, 'open'),
        'Right': (lambda t, n: way(t, (0, (-.10, 1.17, .50)), (2, (-.10, 1.17, .56)), (4, (-.16, 1.17, .52)), (6, (-.47, 1.15, .50)), (7, (-.47, 1.15, .50)), (7.9, (-.10, 1.17, .50))), 95, 'open'),
    }, lambda t, n: 9 + 5 * beats(t)),
    'Staff_dj_ear': (LISTEN, {'end': 8, 'place': 'lock'}, {
        'Left': (lambda t, n: way(t, (0, (.47, 1.15, .50)), (.9, (.13, 1.56, .07)), (6.8, (.13, 1.56, .07)), (7.8, (.47, 1.15, .50))), 20, 'open'),
        'Right': (lambda t, n: on_deck(t, n, -.47, 1.15, .50, -.06), 95, 'open'),
    }, lambda t, n: 9 + 5 * beats(t)),
    'Staff_dj_up': (LISTEN, {'end': 4, 'place': 'lock'}, {
        'Left': (lambda t, n: way(t, (0, (.47, 1.15, .50))), 95, 'open'),
        'Right': (lambda t, n: np.array((-.34, 1.80, .22)) + np.array((0, .14, .05)) * (1 - beats(t))[:, None], 10, 'open'),
    }, lambda t, n: 2 + 4 * beats(t)),
    'Staff_guard': (A + 'idle/general/male-standing-idle-01', {}, {
        'Left': (lambda t, n: way(t, (0, (.035, .93, .19))), 60, 'grip'),
        'Right': (lambda t, n: way(t, (0, (-.05, .95, .235))), 60, 'open'),
    }, None),
    'Staff_ear': (A + 'idle/general/male-standing-idle-01', {'end': 5}, {
        'Left': (lambda t, n: way(t, (0, (.035, .93, .19)), (4.9, (.035, .93, .19))), 60, 'grip'),
        'Right': (lambda t, n: way(t, (0, (-.05, .95, .235)), (.8, (-.125, 1.56, .08)), (3.9, (-.125, 1.56, .08)), (4.8, (-.05, .95, .235))), 20, 'open'),
    }, None),
    'Staff_groove': (A + 'dance/general/timid-dancing', {'end': 8, 'place': 'lock'}, {}, None),
    'Staff_welcome': (A + 'gestures/taunt-misc/happy-forward-hand-gesture', {'loop': False}, {}, None),
}


def nods(name, t):
    """How far the head goes with the beat (degrees)."""
    return 9 * beats(t) - 3 if name.startswith('Staff_dj') else None


def spin(axis, deg):
    a = np.radians(deg) / 2
    return np.concatenate([np.asarray(axis) * np.sin(a)[..., None], np.cos(a)[..., None]], -1)


def lead(ways, bend, length, nod=None):
    """The arms (and the back) of a clip after its own movement is known: turns of the bones in the world."""
    def arms(sk, delta):
        frames = len(delta[sk.by['Hips']])
        t = np.linspace(0, length(frames), frames)
        n = t[-1]
        flat = lambda q: np.broadcast_to(q, (frames, 4))
        name = {i: x for x, i in sk.by.items()}
        if bend:
            deg = bend(t, n)
            for i in list(delta):
                b = name[i]
                if b == 'Hips' or any(k in b for k in ('Leg', 'Foot', 'Toe')):
                    continue
                share = {'Spine': .33, 'Spine1': .66, 'Head': .75}.get(b, 1.0)
                delta[i] = R.norm(R.qmul(spin(np.broadcast_to([1.0, 0, 0], (frames, 3)), deg * share), delta[i]))
        if nod is not None:
            for i in list(delta):
                if name[i] == 'Head':
                    delta[i] = R.norm(R.qmul(spin(np.broadcast_to([1.0, 0, 0], (frames, 3)), nod(t)), delta[i]))
        for side, sign in (('Left', 1), ('Right', -1)):
            if side not in ways:
                continue
            path, twist, kind = ways[side]
            goal = path(t, n) / SIZE
            pos = np.broadcast_to(sk.pos[sk.by['Hips']], (frames, 3)).astype(float)
            names = ['Hips', 'Spine', 'Spine1', 'Spine2', side + 'Shoulder', side + 'Arm']
            for a, b in zip(names, names[1:]):
                i, j = sk.by[a], sk.by[b]
                pos = pos + R.qrot(R.qmul(delta[i], R.qinv(flat(sk.world[i]))), np.broadcast_to(sk.pos[j] - sk.pos[i], (frames, 3)))
            up, low, hand = (sk.by[side + b] for b in ('Arm', 'ForeArm', 'Hand'))
            la, lb = np.linalg.norm(sk.pos[low] - sk.pos[up]), np.linalg.norm(sk.pos[hand] - sk.pos[low])
            to = goal - pos
            far = np.clip(np.linalg.norm(to, axis=-1, keepdims=True), .05, (la + lb) * .995)
            ahead = to / np.linalg.norm(to, axis=-1, keepdims=True)
            pole = np.array([sign * .45, -.85, -.35])
            pole = pole - ahead * (ahead @ pole)[:, None]
            pole /= np.linalg.norm(pole, axis=-1, keepdims=True)
            along = (la * la + far * far - lb * lb) / (2 * far)
            elbow = ahead * along + pole * np.sqrt(np.clip(la * la - along * along, 0, None))
            wrist = ahead * far - elbow
            fore = wrist / np.linalg.norm(wrist, axis=-1, keepdims=True)
            turn_a = np.array([R.between(sk.pos[low] - sk.pos[up], e) for e in elbow])
            turn_b = np.array([R.between(sk.pos[hand] - sk.pos[low], w) for w in wrist])
            full = np.full(frames, float(sign * twist))
            half = R.norm(R.qmul(spin(fore, full * .5), turn_b))
            whole = R.norm(R.qmul(spin(fore, full), turn_b))
            was = delta[hand].copy()
            old = {k: delta[k] for k in delta if name[k].startswith(side + 'Hand')}
            delta[up] = R.norm(R.qmul(turn_a, flat(sk.world[up])))
            delta[low] = R.norm(R.qmul(half, flat(sk.world[low])))
            for k, q in old.items():
                if kind == 'grip' and k != hand:  # the fingers stay bent as in the clip
                    delta[k] = R.norm(R.qmul(R.qmul(R.qmul(whole, flat(sk.world[hand])), R.qinv(was)), q))
                else:
                    delta[k] = R.norm(R.qmul(whole, flat(sk.world[k])))
    return arms


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--source', required=True)
    ap.add_argument('--out', default=str(B.OUT))
    args = ap.parse_args()
    sk = R.Skeleton(B.OUT / 'male.glb')
    f = R.ClipFile(sk, 'tools/avatars/build_staff.py')
    fist = R.load_fbx(Path(args.source) / (A + 'everyday/object-handling/holding-an-object-idle.fbx'))
    for name, (file, o, ways, bend) in STAFF.items():
        clip = R.load_fbx(Path(args.source) / f'{file}.fbx')
        if any(w[2] == 'grip' for w in ways.values()):
            sides = [s for s, w in ways.items() if w[2] == 'grip']
            clip = R.overlay(clip, fist, [s + 'Hand' for s in sides], B.SPINE)
        made = R.retarget(clip, sk, **o, **({'arms': lead(ways, bend, lambda n, fps=clip['fps']: (n - 1) / fps, (lambda t, name=name: nods(name, t)) if name.startswith('Staff_dj') else None)} if ways else {}))
        if name.endswith('walk'):
            made = R.left_first(sk, made)
            print(name, round(made['speed'], 3), 'm/s on the 1.9 m model')
        f.add(name, made)
        print(name, f.report[name], 's')
    print(len(STAFF), 'clips,', f.write(Path(args.out) / 'staff.glb') // 1024, 'KB')


if __name__ == '__main__':
    main()
