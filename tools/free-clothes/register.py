"""Copies the built pieces (catalog.py: single garments; costumes.py: themed costumes) into assets/avatars/clothes/ and registers them (ids, slots, files, both languages, licences), and writes the costume list.
Usage: python3 register.py <folder with the built pieces>   (idempotent: it rewrites the same rows)"""
import glob, os, re, shutil, sys
from catalog import C as SINGLE
from costumes import K, SETS
from common import REPO
from fitlib import find

SRC = sys.argv[1]
CL = f'{REPO}/assets/avatars/clothes'
A = f'{REPO}/src/features/avatar/creator3d'
COVERS = {i: o['covers'] for _, _, i, _, _, _, o in K if o.get('covers')}
C = SINGLE + [(s, 'top' if l == 'full' else l, None, i, tr, en, parts) for s, l, i, tr, en, parts, _ in K]
IDS = [c[3] for c in C]
assert len(IDS) == len(set(IDS))
for i in IDS:
    for e in ('.glb', '_base.jpg', '_normal.jpg'):
        shutil.copyfile(f'{SRC}/{i}{e}', f'{CL}/{i}{e}')
    a = f'{SRC}/{i}_alpha.png'
    if os.path.exists(a): shutil.copyfile(a, f'{CL}/{i}_alpha.png')
    elif os.path.exists(f'{CL}/{i}_alpha.png'): os.remove(f'{CL}/{i}_alpha.png')

def edit(path, rx, fn):
    t = open(path, encoding='utf8').read(); m = re.search(rx, t, re.S); assert m, path
    open(path, 'w', encoding='utf8').write(t[:m.start(1)] + fn(m.group(1)) + t[m.end(1):])
cov = lambda i: ', covers: [' + ', '.join(f"'{x}'" for x in COVERS[i]) + ']' if i in COVERS else ''
mine = lambda line: any(re.search(rf'\b{i}\b', line) for i in IDS)
edit(f'{A}/engine/types.ts', r'export const CLOTH_IDS = \[([^\]]*)\] as const;',
     lambda b: '\n' + ''.join(f"  '{x}',\n" for x in [y for y in re.findall(r"'([^']+)'", b) if y not in IDS] + IDS))
edit(f'{A}/engine/clothes.ts', r'export const CLOTHES: readonly ClothDef\[\] = \[\n(.*?)\n\];',
     lambda b: '\n'.join([x for x in b.split('\n') if not mine(x)] + [f"  {{ id: '{i}', slot: '{l}', sex: '{s}'{cov(i)} }}," for s, l, _, i, *_ in C]))
def files(b):
    old = [m.group(0) for m in re.finditer(r'  (\w+): \{\n.*?\n  \},', b, re.S) if m.group(1) not in IDS]; new = []
    for i in IDS:
        req = lambda f: f"require('../../../../../assets/avatars/clothes/{f}')"
        al = f"    alpha: {req(i + '_alpha.png')},\n" if os.path.exists(f'{CL}/{i}_alpha.png') else ''
        new.append(f"  {i}: {{\n    mesh: {req(i + '.glb')},\n    base: {req(i + '_base.jpg')},\n    normal: {req(i + '_normal.jpg')},\n{al}  }},")
    return '\n'.join(old + new)
edit(f'{A}/runtime/avatarAssets.ts', r'export const CLOTH_FILES: Readonly<Record<ClothId, ClothFiles>> = \{\n(.*?)\n\};', files)
for k, lang in ((4, 'tr'), (5, 'en')):
    edit(f'{REPO}/src/core/i18n/locales/{lang}/avatarCreator.ts', r'\n  cloth: \{\n(.*?)\n  \},',
         lambda b: '\n'.join([x for x in b.split('\n') if not mine(x)] + [f'    {c[3]}: "{c[k]}",' for c in C]))

# ---- the costumes: whole outfits of registered pieces
def wear(s, w):
    ids = [(l, f'{s}_{l}_{x}') for l, x in zip(('top', 'bottom', 'shoes', 'hair'), w) if x]
    for _, i in ids: assert i in IDS, i
    return ', '.join(f"{l}: '{i}'" for l, i in ids)
edit(f'{A}/engine/costumes.ts', r'export const COSTUMES: readonly CostumeDef\[\] = \[\n(.*?)\];',
     lambda b: ''.join(f"  {{ id: '{s}_{i}', sex: '{s}', wear: {{ {wear(s, w)} }} }},\n" for s, i, _, _, *w in SETS))
for k, lang in ((2, 'tr'), (3, 'en')):
    edit(f'{REPO}/src/core/i18n/locales/{lang}/avatarCreator.ts', r'\n  costume: \{\n(.*?)  \},', lambda b: ''.join(f'    {c[0]}_{c[1]}: "{c[k]}",\n' for c in SETS))

# ---- licences: read from the source file's own header, else from its pack (which holds one licence)
NICE = {'MRT': 'MRT (toigo)', 'Mindfront (Sweden)': 'Mindfront', '': None}
def source(n):
    """Asset, pack, author and licence of one source; stops on anything that is not CC0 or CC BY."""
    p = find(n if glob.glob(f'packs/*/*/{n}/*.mhclo') else n + '*')  # the exact asset; a neighbour with a longer name may have another licence
    d = os.path.dirname(p); pack = d.split('/')[-3]; name = os.path.basename(d); t = open(p, errors='ignore').read(3000)
    lic = ' '.join(re.findall(r'# *licen[sc]ed?(?: under)?:? *(.*)', t)); who = ' '.join(re.findall(r'# *author:? *(.*)', t)).strip()
    assert not re.search(r'GPL|\bNC\b|\bND\b|\bSA\b', lic.upper().replace('-', ' ')), (name, lic)
    v = re.search(r'BY *(\d\.\d)', lic.replace('-', ' '))
    if pack.startswith('makehuman_system'): lic, who = 'CC0 1.0', 'MakeHuman team'; assert 'released as CC0' in t, name
    elif re.search(r'CC[ _-]*BY', lic, re.I): lic = f'CC BY {v.group(1)}' if v else 'CC BY 4.0'
    else: assert 'cc0' in pack and re.fullmatch(r'(CC-?0)?', lic.strip()), (name, pack, lic); lic = 'CC0 1.0'
    return name, pack, NICE.get(who, who) or name.split('_')[0], lic
uniq = lambda xs: '; '.join(dict.fromkeys(xs))
rows = []
for s, l, n, i, _, en, o in C:
    src = [source(n)] if n else [source(d['src']) for d in o if d.get('src')]; own = [] if n else ['own ' + ('cape (`tools/free-clothes/costume.py`)' if d.get('cape') else 'model (`tools/free-clothes/headwear.py`)') for d in o if not d.get('src')]
    rows.append(f"| `clothes/{i}.*` | {en} | {uniq([f'`{a}` ({b})' for a, b, _, _ in src] + own)} | {uniq([x[2] for x in src] + ['this project'] * bool(own))} | {uniq([x[3] for x in src]) or 'own work'} |")
txt = '\n'.join(['<!-- free-clothes:start (written by tools/free-clothes/register.py) -->',
    '| Files (`.glb`, `_base.jpg`, `_normal.jpg`, some `_alpha.png`) | Piece | Source asset (pack) | Author | Licence |', '| --- | --- | --- | --- | --- |', *rows, '<!-- free-clothes:end -->'])
f = f'{REPO}/assets/avatars/THIRD_PARTY.md'; t = open(f, encoding='utf8').read()
t = re.sub(r'<!-- free-clothes:start.*?free-clothes:end -->', lambda _: txt, t, flags=re.S) if 'free-clothes:start' in t else t.replace('**What the build changed:**', 'FREE_CLOTHES_INTRO\n\n' + txt + '\n\n**What the build changed:**', 1)
open(f, 'w', encoding='utf8').write(t)
print(len(IDS), 'registered;', sorted({r.split('|')[4].strip() + ' / ' + r.split('|')[5].strip() for r in rows}))
