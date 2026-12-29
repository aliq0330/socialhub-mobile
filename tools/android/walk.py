#!/usr/bin/env python3
"""Walks through the app on an Android emulator and says what broke (docs/ANDROID-EMULATOR.md).

  python3 tools/android/walk.py <app.apk> <out folder> start venue:cafe game:hockey ...

Every place is opened in a freshly started app without an account (the APK is built without Supabase: the offline demo). For each one it keeps a
picture and the phone's log, and calls it broken when the app died, the way there was not found, or the 3D picture is one plain colour.
It proves that screens open on Android. It proves nothing about speed: the emulator draws without a graphics chip.
"""
import json
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET
from pathlib import Path

from PIL import Image, ImageStat

APP = 'app.socialhub.mobile'
GUEST = r'Hesapsız gez|Browse without an account'
OPEN_ROOM = r'Odayı aç|Open (the )?room'
PLAY = r'(Başla|Oyna|Maçı başlat|Start|Play).*'
LOADING = r'hazırlanıyor|[Pp]reparing|Getting .* ready|Yükleniyor|Loading'
FAILED = r'Yeniden dene|Tekrar dene|Try again'


# rounds of 5 seconds and more; without a graphics chip a big scene takes minutes
PATIENCE = 40
FLAT = 0.6


class Broken(Exception):
    pass


def adb(*args, binary=False, timeout=60):
    out = subprocess.run(['adb', *args], capture_output=True, timeout=timeout).stdout
    return out if binary else out.decode('utf8', 'replace')


def nodes():
    """What stands on the screen: (words, centre). Empty while the screen does not hold still long enough to be read."""
    adb('shell', 'rm', '-f', '/sdcard/ui.xml')
    adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml', timeout=40)
    text = adb('exec-out', 'cat', '/sdcard/ui.xml')
    if '<hierarchy' not in text:
        return []
    found = []
    for n in ET.fromstring(text[text.index('<hierarchy'):]).iter('node'):
        a, b, c, d = map(int, re.findall(r'-?\d+', n.get('bounds', '[0,0][0,0]')))
        for words in {n.get('text', ''), n.get('content-desc', '')} - {''}:
            if c > a and d > b:
                found.append((words, ((a + c) // 2, (b + d) // 2)))
    return found


def alive():
    return bool(adb('shell', 'pidof', APP).strip())


def boot():
    """Another one after the phone itself restarted; empty while it is not there."""
    return adb('shell', 'cat', '/proc/sys/kernel/random/boot_id').strip()


def awake():
    """Waits until a phone that restarted is ready again."""
    end = time.time() + 300
    while time.time() < end:
        if boot() and adb('shell', 'getprop', 'sys.boot_completed').strip() == '1' and APP in adb('shell', 'pm', 'list', 'packages', APP):
            time.sleep(20)
            return
        time.sleep(3)
    sys.exit('the phone did not come back after it restarted')


def visit(name, out):
    """A phone that restarts (its kernel stopped) says nothing about the app: that place is tried once more, and the report says so. Twice at one place is broken."""
    before = boot()
    result = open_place(name, out)
    if result['ok'] or boot() == before:
        return result
    log = out / f'{name.replace(":", "-")}.log'
    log.rename(log.with_suffix('.restart.log'))
    awake()
    before = boot()
    result = open_place(name, out)
    result['why'] = '; '.join(filter(None, ['the phone itself restarted, tried again', result['why'], '' if boot() == before else 'and it restarted here again']))
    return result


def tap(pattern, seconds):
    end = time.time() + seconds
    seen = []
    while time.time() < end:
        if not alive():
            raise Broken('the app died')
        seen = nodes() or seen
        hits = [at for words, at in seen if re.fullmatch(pattern, words.strip(), re.S)]
        if hits:
            adb('shell', 'input', 'tap', *map(str, hits[-1]))
            return
        time.sleep(1.5)
    raise Broken(f'"{pattern}" not found; on the screen: {" | ".join(w for w, _ in seen)[:400] or "(could not be read)"}')


def picture(file):
    file.write_bytes(adb('exec-out', 'screencap', '-p', binary=True))
    return Image.open(file).convert('RGB')


def spread(image):
    """How different the points of the middle of the picture are; a black or plain one is near 0. Buttons stand at the edges."""
    w, h = image.size
    return max(ImageStat.Stat(image.crop((w // 5, h // 4, w * 4 // 5, h * 3 // 4)).resize((64, 64))).stddev)


def flat(image):
    """The share of the middle that is one colour. A loading screen is one colour with a few words on it; a drawn scene never is."""
    w, h = image.size
    middle = image.crop((w // 5, h // 4, w * 4 // 5, h * 3 // 4)).resize((64, 64))
    return max(n for n, _ in middle.quantize(16).getcolors()) / 4096


def open_place(name, out):
    kind, _, which = name.partition(':')
    file = out / f'{name.replace(":", "-")}.png'
    adb('shell', 'am', 'force-stop', APP)
    adb('logcat', '-c')
    result = {'name': name, 'ok': False, 'why': '', 'seconds': 0, 'spread': 0}
    began = time.time()
    try:
        adb('shell', 'monkey', '-p', APP, '-c', 'android.intent.category.LAUNCHER', '1')
        time.sleep(4)
        tap(GUEST, 120)
        time.sleep(4)
        if kind != 'start':
            to = f'world/create/{which}' if kind == 'venue' else f'games/solo/{which}'
            adb('shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', f'socialhub://{to}', APP)
            tap(OPEN_ROOM if kind == 'venue' else PLAY, 60)
            began = time.time()
        # 3D: until a scene is drawn and no loading words are left. The words cannot be read while the screen moves, so the picture decides too
        words = []
        for _ in range(PATIENCE):
            time.sleep(5)
            if not alive():
                raise Broken('the app died')
            image = picture(file)
            result['spread'] = round(spread(image), 1)
            result['flat'] = round(flat(image), 2)
            read = [w for w, _ in nodes()]
            words = read or words
            if kind != 'start' and any(re.search(FAILED, w) for w in words):
                raise Broken(f'the app says: {" | ".join(words)[:400]}')
            if result['spread'] > 6 and (kind == 'start' or result['flat'] < FLAT) and not any(re.search(LOADING, w) for w in read):
                break
        else:
            raise Broken('no scene was drawn in the time given: still loading, or one plain colour')
        time.sleep(8)
        if not alive():
            raise Broken('the app died after the scene was drawn')
        result['spread'] = round(spread(picture(file)), 1)
        result['words'] = ' | ' .join(words)[:600]
        result['ok'] = True
    except (Broken, subprocess.TimeoutExpired, OSError, ET.ParseError) as e:
        result['why'] = str(e)
        try:
            picture(file)
        except (OSError, subprocess.TimeoutExpired):
            pass
    result['seconds'] = round(time.time() - began)
    log = adb('logcat', '-d')
    (out / f'{name.replace(":", "-")}.log').write_text(log)
    lines = [l for l in log.splitlines() if re.search(r'FATAL EXCEPTION|Fatal signal|ReactNativeJS.*(Error|Unhandled)|E ReactNativeJS|Shader Error', l)]
    result['errors'] = list(dict.fromkeys(l[31:331] for l in lines))[:8]
    return result


def main():
    apk, out, names = sys.argv[1], Path(sys.argv[2]), sys.argv[3:]
    out.mkdir(parents=True, exist_ok=True)
    said = adb('install', '-r', '-g', apk, timeout=400)
    if APP not in adb('shell', 'pm', 'list', 'packages', APP):
        sys.exit(f'the app could not be installed: {said}')
    adb('shell', 'cmd', 'locale', 'set-app-locales', APP, '--locales', 'tr-TR')
    results = []
    for name in names:
        results.append(visit(name, out))
        r = results[-1]
        print('ok    ' if r['ok'] else 'BROKEN', name, f'{r["seconds"]} s, spread {r["spread"]}', r['why'], *r['errors'], sep='\n       ' if r['errors'] else ' ', flush=True)
    (out / 'report.json').write_text(json.dumps(results, ensure_ascii=False, indent=1))
    cell = lambda s: s.replace('|', '/').replace('\n', ' ')
    (out / 'report.md').write_text('| Place | Result | What was seen |\n| --- | --- | --- |\n' + ''.join(
        f'| {r["name"]} | {"opened" if r["ok"] else "**broken**"} | {cell("; ".join(filter(None, [r["why"], *r["errors"]])))} |\n' for r in results))
    sys.exit(0 if all(r['ok'] for r in results) else 1)


if __name__ == '__main__':
    main()
