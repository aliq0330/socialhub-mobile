"""Takes the built garments into the app: files, ids, the list, the names in both languages and the licence table.

  python3 tools/avatars/modern/register.py <folder build.py wrote> [--check]

A garment of an id the app already has takes its place (its colours too). Run again after every build; afterwards `node tools/packs.mjs` and
`node tools/avatars/pictures/make.mjs`.
"""
import re
import shutil
import sys
from pathlib import Path

import cv2

from wardrobe import GARMENTS, SHOES, full

ROOT = Path(__file__).resolve().parents[3]
APP = ROOT / 'src/features/avatar/creator3d'
CLOTHES = ROOT / 'assets/avatars/clothes'

COLOURS = dict(blue=('Blue', 'Mavi'), white=('White', 'Beyaz'), green=('Green', 'Yeşil'), yellow=('Yellow', 'Sarı'), grey=('Grey', 'Gri'), burgundy=('Burgundy', 'Bordo'), black=('Black', 'Siyah'), catpa=('Catpa', 'Catpa'),
               pink=('Pink', 'Pembe'), cream=('Cream', 'Krem'), lilac=('Lilac', 'Lila'), sage=('Sage', 'Adaçayı'), navy=('Navy', 'Lacivert'), khaki=('Khaki', 'Haki'), camel=('Camel', 'Deve tüyü'), red=('Red', 'Kırmızı'), beige=('Beige', 'Bej'))
THINGS = dict(chunky_sneakers=('chunky sneakers', 'kalın tabanlı spor ayakkabı'), tee=('tee', 'tişört'), hoodie=('hoodie', 'kapüşonlu'), sweatshirt=('sweatshirt', 'sweatshirt'), shirt=('shirt', 'gömlek'), baggy_jeans=('baggy jeans', 'bol jean'), cargo=('cargo pants', 'kargo pantolon'),
              shorts=('shorts', 'şort'), varsity_jacket=('varsity jacket', 'kolej ceketi'), track_pants=('track pants', 'çizgili eşofman'), joggers=('sweatpants', 'eşofman'), blazer=('blazer', 'blazer'), leather_jacket=('leather jacket', 'deri ceket'),
              fitted_crop=('fitted top', 'dar üst'), wide_trousers=('wide trousers', 'bol pantolon'), trousers=('wide trousers', 'bol pantolon'), sweater=('sweater', 'kazak'), knit=('sweater', 'kazak'),
              cable_knit=('sweater', 'kazak'))
OWN = dict(chunky_sneakers=('White chunky sneakers', 'Beyaz kalın tabanlı spor ayakkabı'), varsity_jacket=('Varsity jacket', 'Kolej ceketi'), check_shirt=('Red check shirt', 'Kırmızı ekose gömlek'), baggy_jeans=('Blue baggy jeans', 'Mavi bol jean'), leather_jacket=('Black leather jacket', 'Siyah deri ceket'),
           fitted_crop=('Black fitted top', 'Siyah dar üst'), sky_plaid_skirt=('Blue pleated skirt', 'Mavi pilili etek'),
           bridal_gown=('Tiered wedding dress', 'Katlı gelinlik'), pearl_gown=('Pearl wedding dress', 'İnci gelinlik'), champagne_gown=('Champagne wedding dress', 'Şampanya gelinlik'),
           rose_gown=('Rose evening gown', 'Gül abiye'), emerald_gown=('Emerald evening gown', 'Zümrüt abiye'), midnight_gown=('Midnight evening gown', 'Gece mavisi abiye'),
           groom_suit=('Groom’s jacket', 'Damatlık ceket'), black_tuxedo=('Black tuxedo', 'Siyah smokin'), wine_tuxedo=('Burgundy tuxedo', 'Bordo smokin'), emerald_tuxedo=('Emerald tuxedo', 'Zümrüt smokin'), dinner_jacket=('White dinner jacket', 'Beyaz smokin ceketi'),
           floral_dress=('Floral dress', 'Çiçekli elbise'), male_sweater_taupe_knit=('Taupe sweater', 'Vizon kazak'), charcoal_sweater=('Charcoal sweater', 'Füme kazak'))
SOURCES = {
    'dad': ('Clunky White Dad Sneaker Shoe Scan', 'lzou', '5630902088d14774aabb7d0bc9a2d672'),
    'varsity': ('Navy Blue Casual Suit With White Jeans', 'Style3DMeta', 'aa74542541a14138b71e0a4f6f0bb040'),
    'hoodie': ('Hoodie', 'krrril_', '0fd0effa321e456cb2a7467e2899b658'),
    'cargo': ('Grey Cargo Pant', 'krrril_', 'f21ffa984ba54027abe1d564a477f5fc'),
    'sweat': ('Off-white printed hoodie', 'Style3DMeta', 'f4306b3c6b8f484a9889dfea3745cba2'),
    'cowboy': ('Cowboy Shirt', 'Style3DMeta', 'a3da546b27a34eb0a95adeb2f5921551'),
    'denim': ('Distressed Denim Suit', 'Style3DMeta', '03dab4e2504340e28a35287b0dbf0c00'),
    'teeshort': ('Khaki short-sleeved shorts sports suit', 'Style3DMeta', '85f2874cf24c4066aaf450ca9d382096'),
    'suitw2': ('Beige Business Suit with Short Skirt', 'Style3DMeta', '83652198bbf2496d8d39ff4be41ad980'),
    'leather': ('Pink Short Leather Jacket', 'Style3DMeta', 'e45bdd7dc2c84be9a0a215150052d23a'),
    'croptop': ('Black Short Tight Knit Top', 'Style3DMeta', '516d117ac5754b1ea90c5da23d2511a8'),
    'wideleg': ('Black Floor-Length Wide-Leg Pants', 'Style3DMeta', '6664e7d7fcf146679324e833ad8ba5da'),
    'jk': ('Jk School Uniform', 'Style3DMeta', '3eb53d4915ed49da94a4edd983e73d48'),
    'tiered': ('Pink backless dress', 'Style3DMeta', '8acbac3ea0e04d5da0d0870d22be928e'),
    'satin': ('Black satin spaghetti strap dress', 'Style3DMeta', '3544d49251d2465f96e84b62b0734391'),
    'halter': ('Red cross-halter dress', 'Style3DMeta', 'e20255aa8e564c349cd6c887aeec9f7c'),
    'suitm': ('Man Black Business Suit', 'Style3DMeta', '7a669a06fb954d459985ccaa98672177'),
    'sundress': ('A floral strap sundress', 'Style3DMeta', '1f48479adea649fb8d519a9669e5e1ba'),
}


def name(colour):
    if colour in OWN:
        return OWN[colour]
    first, thing = colour.split('_', 1)
    c, t = COLOURS[first], THINGS[thing]
    return f'{c[0]} {t[0]}', f'{c[1]} {t[1]}'


def between(text, a, b):
    i = text.index(a) + len(a)
    return i, text.index(b, i)


def main(built):
    rows = []
    for g in GARMENTS + SHOES:
        base = full(g, g['id'])
        for colour in g['dyes']:
            rows.append((g, base, full(g, colour), colour))
    ids = [r[2] for r in rows]
    assert len(set(ids)) == len(ids)
    # files: of a garment that was one of its own and is now a colour, only the colour stays
    for g, base, id, _ in rows:
        im = cv2.imread(str(built / f'{id}_base.jpg'))
        assert im is not None and (built / f'{base}.glb').exists(), id
        shutil.copy(built / f'{id}_base.jpg', CLOTHES)
        for f in (f'{id}.glb', f'{id}_normal.jpg', f'{id}_alpha.png'):
            if id == base and (built / f).exists():
                shutil.copy(built / f, CLOTHES)
            else:
                (CLOTHES / f).unlink(missing_ok=True)

    p = APP / 'engine/types.ts'
    s = p.read_text()
    i, j = between(s, 'export const CLOTH_IDS = [\n', '] as const;')
    have = set(re.findall(r"'([a-z0-9_]+)'", s[i:j]))
    p.write_text(s[:j] + ''.join(f"  '{id}',\n" for id in ids if id not in have) + s[j:])

    p = APP / 'engine/clothes.ts'
    s = p.read_text()
    for g, base, id, _ in rows:
        dye = f", dyeOf: '{base}'" if id != base else ''
        covers = ", covers: ['bottom']" if g.get('covers') else ''
        line = f"  {{ id: '{id}', slot: '{g['slot']}', sex: '{g['sex']}'{covers}{dye} }},\n"
        s, n = re.subn(rf"^  \{{ id: '{id}',.*\n", line, s, flags=re.M)
        if not n:
            _, j = between(s, 'export const CLOTHES: readonly ClothDef[] = [\n', '  // the boutique')
            s = s[:j] + line + s[j:]
    p.write_text(s)

    p = APP / 'runtime/avatarAssets.ts'
    s = p.read_text()
    for g, base, id, _ in rows:
        entry = f"  {id}: {{\n    mesh: 'clothes/{base}.glb',\n    base: 'clothes/{id}_base.jpg',\n    normal: 'clothes/{base}_normal.jpg',\n  }},\n"
        s, n = re.subn(rf'^  {id}: \{{\n(?:    .*\n)+?  \}},\n', entry, s, flags=re.M)
        if not n:
            i, j = between(s, 'export const CLOTH_FILES: Readonly<Record<ClothId, ClothFiles>> = {\n', '\n};')
            s = s[:j + 1] + entry + s[j + 1:]
    p.write_text(s)

    for k, lang in enumerate(('en', 'tr')):
        p = ROOT / f'src/core/i18n/locales/{lang}/avatarCreator.ts'
        s = p.read_text()
        for _, _, id, colour in rows:
            i, j = between(s, '\n  cloth: {\n', '\n  },')
            line = f'    {id}: "{name(colour)[k]}",'
            if re.search(rf'^    {id}: ', s[i:j], flags=re.M):
                s = s[:i] + re.sub(rf'^    {id}: .*$', line, s[i:j], flags=re.M) + s[j:]
            else:
                s = s[:j] + '\n' + line + s[j:]
        p.write_text(s)

    p = ROOT / 'assets/avatars/THIRD_PARTY.md'
    s = p.read_text()
    a, b = '<!-- modern:start -->\n', '<!-- modern:end -->\n'
    if a in s:
        s = s[:s.index(a)] + s[s.index(b) + len(b):]
        s = s.replace('\n\n\n', '\n\n')
    s = '\n'.join(l for l in s.split('\n') if not (l.startswith('| `clothes/') and any(re.search(rf'`clothes/{id}[._*]', l) for id in ids)))
    table = [a.strip(), '**Modern clothes** (`tools/avatars/modern/`, 2026-12-28, from Sketchfab): remeshed, fitted to our two bodies, folds and seams baked, dyed in our own colours; logos and prints of the sources are left out. The Catpa print is ours.', '',
             '| Files | Piece | Source | Author | Licence |', '| --- | --- | --- | --- | --- |']
    for g, base, id, colour in rows:
        dyed = '' if id == base else f'; `{base}` in another colour: only `_base.jpg` is its own'
        if g['src'] is None:
            table.append(f'| `clothes/{id}.*` | {name(colour)[0]} | our own pattern and cloth simulation (`tailor.py`){dyed} | Catpa | own work |')
            continue
        t, who, uid = SOURCES[g['src']]
        table.append(f'| `clothes/{id}.*` | {name(colour)[0]} | [{t}](https://sketchfab.com/3d-models/{uid}){dyed} | {who} | CC BY 4.0 |')
    mark = 'The plain t-shirts in more colours'
    i = s.index(mark)
    p.write_text(s[:i] + '\n'.join(table) + '\n' + b + '\n' + s[i:])
    print(len(ids), 'garments,', sum(r[1] == r[2] for r in rows), 'models')


if __name__ == '__main__':
    main(Path(sys.argv[1]).resolve())
