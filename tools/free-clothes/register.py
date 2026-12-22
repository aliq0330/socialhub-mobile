"""Copies the 80 built pieces into assets/avatars/clothes/ and registers them (ids, slots, files, both languages, licences).
Usage: python3 register.py <folder with the built pieces>   (idempotent: it rewrites the same rows)"""
import glob, os, re, shutil, sys
from catalog import C
from common import REPO
from fitlib import find

SRC = sys.argv[1]
CL = f'{REPO}/assets/avatars/clothes'
A = f'{REPO}/src/features/avatar/creator3d'
IDS = [c[3] for c in C]
assert len(IDS) == len(set(IDS)) == 80
for i in IDS:
    for e in ('.glb', '_base.jpg', '_normal.jpg'):
        shutil.copyfile(f'{SRC}/{i}{e}', f'{CL}/{i}{e}')
    a = f'{SRC}/{i}_alpha.png'
    if os.path.exists(a): shutil.copyfile(a, f'{CL}/{i}_alpha.png')
    elif os.path.exists(f'{CL}/{i}_alpha.png'): os.remove(f'{CL}/{i}_alpha.png')

def edit(path, rx, fn):
    t = open(path, encoding='utf8').read(); m = re.search(rx, t, re.S); assert m, path
    open(path, 'w', encoding='utf8').write(t[:m.start(1)] + fn(m.group(1)) + t[m.end(1):])
mine = lambda line: any(re.search(rf'\b{i}\b', line) for i in IDS)
edit(f'{A}/engine/types.ts', r'export const CLOTH_IDS = \[([^\]]*)\] as const;',
     lambda b: '\n' + ''.join(f"  '{x}',\n" for x in [y for y in re.findall(r"'([^']+)'", b) if y not in IDS] + IDS))
edit(f'{A}/engine/clothes.ts', r'export const CLOTHES: readonly ClothDef\[\] = \[\n(.*?)\n\];',
     lambda b: '\n'.join([x for x in b.split('\n') if not mine(x)] + [f"  {{ id: '{i}', slot: '{l}', sex: '{s}' }}," for s, l, _, i, *_ in C]))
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

# ---- licences: read from the source file's own header, else from its pack (which holds one licence)
NICE = {'MRT': 'MRT (toigo)', 'Mindfront (Sweden)': 'Mindfront', '': None}
rows = []
for s, l, n, i, _, en, o in C:
    p = find(n) if glob.glob(f'{os.path.dirname(find(n + "*"))}') and os.path.basename(os.path.dirname(find(n + '*'))) == n else find(n + '*')
    d = os.path.dirname(p); pack = d.split('/')[-3]; name = os.path.basename(d); t = open(p, errors='ignore').read(3000)
    lic = ' '.join(re.findall(r'# *licen[sc]e:? *(.*)', t)); who = ' '.join(re.findall(r'# *author:? *(.*)', t)).strip()
    assert 'GPL' not in lic.upper(), (name, lic)
    v = re.search(r'BY *(\d\.\d)', lic.replace('-', ' '))
    if pack.startswith('makehuman_system'): lic, who = 'CC0 1.0', 'MakeHuman team'; assert 'released as CC0' in t, name
    elif re.search(r'CC[ _-]*BY', lic, re.I): lic = f'CC BY {v.group(1)}' if v else 'CC BY 4.0'
    else: assert 'cc0' in pack and re.fullmatch(r'(CC-?0)?', lic.strip()), (name, pack, lic); lic = 'CC0 1.0'
    who = NICE.get(who, who) or name.split('_')[0]
    rows.append(f'| `clothes/{i}.*` | {en} | `{name}` ({pack}) | {who} | {lic} |')
txt = '\n'.join(['<!-- free-clothes:start (written by tools/free-clothes/register.py) -->',
    '| Files (`.glb`, `_base.jpg`, `_normal.jpg`, some `_alpha.png`) | Piece | Source asset (pack) | Author | Licence |', '| --- | --- | --- | --- | --- |', *rows, '<!-- free-clothes:end -->'])
f = f'{REPO}/assets/avatars/THIRD_PARTY.md'; t = open(f, encoding='utf8').read()
t = re.sub(r'<!-- free-clothes:start.*?free-clothes:end -->', lambda _: txt, t, flags=re.S) if 'free-clothes:start' in t else t.replace('**What the build changed:**', 'FREE_CLOTHES_INTRO\n\n' + txt + '\n\n**What the build changed:**', 1)
open(f, 'w', encoding='utf8').write(t)
print(len(IDS), 'registered;', sorted({r.split('|')[4].strip() + ' / ' + r.split('|')[5].strip() for r in rows}))
