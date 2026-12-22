"""Builds the costumes of costumes.py into g/ (or the ids that match a regular expression)."""
from costumes import *
def one(i):
    import traceback
    s, l, id_, _, _, parts, o = K[i]
    try: return i, costume(s, l, id_, parts, o, 'g')
    except Exception as x: return i, (None, f'FAIL {id_} {x!r} ' + ' | '.join(traceback.format_exc().splitlines()[-6:]))
if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor
    pat = sys.argv[1] if len(sys.argv) > 1 else '.'; J = []; os.makedirs('g', exist_ok=True)
    with ProcessPoolExecutor(4) as ex:
        for i, (al, msg) in ex.map(one, [i for i, c in enumerate(K) if re.search(pat, c[2])]):
            print(msg)
            if al is not None: J.append(dict(out=f'g/{K[i][2]}.png', sex=K[i][0], items=[item(f'g/{K[i][2]}')], cams=CAMS['full' if K[i][1]=='full' else K[i][1]], w=300, h=390, clip='Idle_11'))
    json.dump(J, open('jc.json', 'w'))
