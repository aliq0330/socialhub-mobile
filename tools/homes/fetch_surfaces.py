"""Downloads the 1K pictures of surfaces.json. python -I fetch_surfaces.py <download dir>"""
import concurrent.futures as cf, io, json, os, subprocess, sys, zipfile
out = sys.argv[1]
here = os.path.dirname(os.path.abspath(__file__))
os.makedirs(out, exist_ok=True)


def get(url):
    r = subprocess.run(['curl', '-sfL', '--retry', '3', '-m', '90', url], capture_output=True)
    if r.returncode:
        raise RuntimeError(f'{url}: {r.returncode}')
    return r.stdout


def one(item):
    name, t = item
    f = f'{out}/{name}'
    if t['src'] == 'own' or os.path.exists(f + '_c.jpg') and os.path.exists(f + '_n.jpg'):
        return name, 'have'
    pics = {}
    if t['src'] == 'ph':
        d = json.loads(get(f"https://api.polyhaven.com/files/{t['ref']}"))
        for key, names in {'c': ['Diffuse', 'diff', 'col_1', 'coll1', 'Color'], 'n': ['nor_gl'], 'r': ['Rough'], 'a': ['AO']}.items():
            k = next((n for n in names if n in d), None)
            if k:
                pics[key] = get(d[k]['1k']['jpg']['url'])
        if 'c' not in pics:
            return name, 'NO COLOUR ' + ','.join(d)
    else:
        z = zipfile.ZipFile(io.BytesIO(get(f"https://ambientcg.com/get?file={t['ref']}_1K-JPG.zip")))
        for n in z.namelist():
            for key, end in {'c': '_Color.jpg', 'n': '_NormalGL.jpg', 'r': '_Roughness.jpg', 'a': '_AmbientOcclusion.jpg'}.items():
                if n.endswith(end):
                    pics[key] = z.read(n)
    for key, b in pics.items():
        open(f'{f}_{key}.jpg', 'wb').write(b)
    return name, ''.join(sorted(pics))


items = [(k, v) for k, v in json.load(open(f'{here}/surfaces.json')).items() if k[0] != '_']
with cf.ThreadPoolExecutor(8) as ex:
    fs = {ex.submit(one, i): i[0] for i in items}
    for f in cf.as_completed(fs):
        try:
            r = f.result()
            if r[1] not in ('have', 'acnr', 'cnr'):
                print(*r)
        except Exception as e:
            print('FAIL', fs[f], e)
