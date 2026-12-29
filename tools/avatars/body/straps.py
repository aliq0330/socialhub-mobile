"""The woman's body as it is under a top: no straps and no band of the painted underwear where a dress leaves shoulders and back bare.

  python3 tools/avatars/body/straps.py          needs numpy, opencv; reads assets/avatars/female_{base,normal,mr}.jpg, writes female_under_{base,normal,mr}.jpg

Only what lies above the bust and on the back becomes skin; what the front of every top covers stays as it is.
"""
import sys
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / 'tools/free-clothes'))
from common import glb  # noqa: E402

A = ROOT / 'assets/avatars'
SIZE = 1024
where = np.zeros((SIZE, SIZE), np.uint8)  # the skin that may be bare
for f in ('female.glb', 'bodies/female.glb'):
    j, acc = glb(str(A / f))
    p = j['meshes'][0]['primitives'][0]
    P, T = (np.asarray(acc(p['attributes'][k]), float) for k in ('POSITION', 'TEXCOORD_0'))
    for t in np.asarray(acc(p['indices'])).reshape(-1, 3):
        x, y, z = P[t].mean(0)
        if y > 1.49 and y < 1.66 or (y > 1.33 and y < 1.66 and z < .012 and abs(x) < .24):
            cv2.fillConvexPoly(where, np.round(T[t] * SIZE * 16).astype(np.int32), 255, shift=4)
where = cv2.dilate(where, np.ones((9, 9))) > 0
base = cv2.imread(str(A / 'female_base.jpg')).astype(int)
skin = np.median(base[where & (base.min(2) > 120)], axis=0)
paint = where & (np.abs(base - skin).max(2) > 7)
paint = cv2.dilate(paint.astype(np.uint8), np.ones((7, 7))) > 0
soft = cv2.GaussianBlur((paint & where).astype(np.float32), (0, 0), 1.2)[..., None]
soft = np.maximum(soft, (paint & where)[..., None])


def save(name, to):
    im = cv2.imread(str(A / f'female_{name}.jpg')).astype(np.float32)
    k = soft if im.shape[0] == SIZE else cv2.resize(soft, im.shape[1::-1], interpolation=cv2.INTER_AREA)[..., None]
    if to is None:
        to = np.median(im[(cv2.resize(where.astype(np.uint8), im.shape[1::-1]) > 0) & (im[..., 0] < 60)], axis=0)
    cv2.imwrite(str(A / f'female_under_{name}.jpg'), np.round(im * (1 - k) + np.asarray(to) * k).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 88])


save('base', skin)
save('normal', (255, 128, 128))
save('mr', None)
print('skin', skin[::-1], 'painted', int(paint.sum()))
