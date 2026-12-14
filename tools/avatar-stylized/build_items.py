"""Builds the wardrobe items of the stylized avatars (after build_body.py has written the bodies).

    python build_items.py --work /tmp/work [--sex male] [--only cargo_pants,tee]

Writes assets/avatar-stylized/<sex>/items/<id>.glb, <id>_d.png (detail), <id>_n.png (normal) and the catalogue
assets/avatar-stylized/<sex>/items.json (slots, colours, hidden body triangles)."""
import argparse
import json
import os
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'avatar-creator'))

import glbout  # noqa: E402
import itemkit  # noqa: E402
from items import catalogue  # noqa: E402

t0 = time.time()


def log(*a):
    print(f'[{time.time() - t0:6.1f}s]', *a, flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--work', required=True)
    ap.add_argument('--sex', choices=['male', 'female'])
    ap.add_argument('--only', default='')
    a = ap.parse_args()
    only = set(filter(None, a.only.split(',')))
    for sex in ([a.sex] if a.sex else ['male', 'female']):
        body = itemkit.Body(sex, a.work)
        out_dir = os.path.join(ROOT, 'assets', 'avatar-stylized', sex, 'items')
        cat_path = os.path.join(ROOT, 'assets', 'avatar-stylized', sex, 'items.json')
        old = {}
        if os.path.exists(cat_path):
            with open(cat_path) as f:
                old = {it['id']: it for it in json.load(f)['items']}
        entries = []
        for spec in catalogue.ITEMS[sex]:
            if only and spec['id'] not in only:
                if spec['id'] in old:
                    entries.append(old[spec['id']])
                continue
            log(f'{sex}/{spec["id"]}')
            parts, hidden = spec['build'](body)
            for p in parts:
                if p.weights is None:
                    p.weights = body.weights_at(p.pos, p.tri, spec.get('weight_smooth', 3))
            verts, tri, detail, normal = itemkit.bake(parts, spec.get('tex', 1024), spec['texels'], log=log)
            itemkit.write_item(body, out_dir, spec['id'], verts, tri, detail, normal, log=log)
            entry = {k: v for k, v in spec.items() if k not in ('build', 'texels', 'weight_smooth', 'tex')}
            entry['hide'] = itemkit.hide_bits(body, hidden) if hidden is not None and np.any(hidden) else ''
            entries.append(entry)
        order = [s['id'] for s in catalogue.ITEMS[sex]]
        entries.sort(key=lambda e: order.index(e['id']) if e['id'] in order else 999)
        glbout.dump_json(cat_path, {'version': 1, 'sex': sex, 'bodyTriangles': int(len(body.split_tri)), 'items': entries})
        log('catalogue', cat_path)


if __name__ == '__main__':
    main()
