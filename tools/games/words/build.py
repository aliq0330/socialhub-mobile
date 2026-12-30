"""The dictionary of Kelime Zinciri: src/features/games/games/word_chain/engine/dictionary.ts (server only, never in the app).

  python3 tools/games/words/build.py <folder>     the folder is made and the sources are fetched into it when they are missing (nothing of them is committed)

Turkish: the lexicon of Zemberek-NLP (Apache 2.0) and those entries of hunspell-tr (MIT) that are a word of their own made from one of them: -lı, -sız, -lık, -cı, -ca ..., the
infinitives, and -ma, -ış, -ıcı of a verb. Endings of a sentence (kitaplar, kitaptan) are left out on purpose: with them everybody would only add an ending.
English: the word lists of SCOWL up to size 70 through `wordlist-english` (free licence of SCOWL). Names, abbreviations and swear words are left out.
Credits: ASSET_CREDITS.md. After a change: npm run referee:build.
"""
import io
import json
import pathlib
import re
import sys
import tarfile
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[3]
OUT = ROOT / "src" / "features" / "games" / "games" / "word_chain" / "engine" / "dictionary.ts"
HERE = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/words")
ZEMBEREK = "https://raw.githubusercontent.com/ahmetaa/zemberek-nlp/master/morphology/src/main/resources/tr/"
PACKS = {"tr": "https://registry.npmjs.org/dictionary-tr/-/dictionary-tr-2.0.0.tgz", "en": "https://registry.npmjs.org/wordlist-english/-/wordlist-english-1.2.1.tgz"}

TR = re.compile(r"^[abcçdefgğhıijklmnoöprsştuüvyz]{2,24}$")
EN = re.compile(r"^[a-z]{2,24}$")
# Everyday words both sources miss.
MORE = "internet e-posta blog vlog hashtag emoji selfie podcast drone tablet laptop wifi modem router robotik yapayzeka çevrimiçi çevrimdışı avatar kripto influencer startup panda koala kivi avokado brokoli sushi pizza hamburger ketçap mayonez cheesecake latte espresso cappuccino smoothie".replace("e-posta", "eposta").split()
# Swear words and slurs: a word that begins like this goes, except for the innocent ones after it.
BAD_TR = "sik amcık amcığ amına amk yarrak yarak orospu piç göt ibne puşt kahpe kaltak pezevenk gavat kavat fahişe siktir taşak taşşak dalyarak sıç bok kancık yavşak dürzü ipne döl otuzbir mastürb porno zenci sürtük gerizekalı kerhane dildo vajina penis klitoris orgazm".split()
FINE_TR = "sikke sikkeli sikkesiz sikkecilik sikkeci sikatif sikl siklon siklonlu siklus siklamen siklamenli siklotron siklik siklet sikletli siklememek piçin götürmek götür götürü boks bokslu boksör boksörlük boksit bokser bokçin sıçan sıçanlı sıçrama sıçramak sıçratmak sıçrayış sıçratma sıçrayıcı sıçrantı sıçanotu sıçankuyruğu sıçankulağı yarak dölek dölyatağı döllenme döllenmek döllemek dölleme dölüt dölütçü zencir zencefil zencefilli taşaklamak".split()
FINE_START = ("götür", "boks", "sıçra", "sıçan", "siklo", "siklu", "siklam", "sikke", "siklet", "döllen", "dölle", "dölüt", "zenci̇r", "zencef", "zencir")
BAD_EN = "fuck shit cunt cock dick pussy bitch bastard slut whore nigg fag dyke retard rape rapist anus anal arse asshole twat wank jizz cum tits titt penis vagina dildo porn kike spic chink wetback coon blowjob handjob masturbat orgasm negro motherfuck bullshit horseshit".split()
FINE_EN = ("cocka", "cocked", "cocker", "cockpit", "cockroach", "cockt", "cockl", "cockat", "cockcrow", "cockne", "cocki", "cocky", "dickens", "dicker", "dickey", "analo", "analy", "analg", "cumb", "cumu", "cumin", "cummerbund", "titter", "tittle", "spice", "spicy", "spici", "spick", "coons", "retardant", "arsen", "rapesee", "whorehou", "faggot", "chinks", "dykes")


def fetch(name, url):
    p = HERE / name
    if not p.exists():
        HERE.mkdir(parents=True, exist_ok=True)
        p.write_bytes(urllib.request.urlopen(url, timeout=120).read())
    return p.read_bytes()


def member(name, url, ends):
    with tarfile.open(fileobj=io.BytesIO(fetch(name, url)), mode="r:gz") as t:
        return {m.name.split("/")[-1]: t.extractfile(m).read().decode("utf8") for m in t.getmembers() if m.name.endswith(ends)}


flat = lambda w: w.translate(str.maketrans("âîû", "aiu"))


def harmony(w):
    v = next((c for c in reversed(w) if c in "aeıioöuü"), "e")
    return {"a": "ı", "ı": "ı", "e": "i", "i": "i", "o": "u", "u": "u", "ö": "ü", "ü": "ü"}[v], "a" if v in "aıou" else "e"


def of_noun(w):
    i, a = harmony(w)
    c = "ç" if w[-1] in "fstkçşhp" else "c"
    m = "mak" if a == "a" else "mek"
    ends = [f"l{i}k", f"{c}{i}", f"l{i}", f"s{i}z", f"{c}{i}l{i}k", f"l{i}l{i}k", f"s{i}zl{i}k", c + a, f"s{a}l", f"d{a}ş", f"c{i}k", f"{c}{i}k"]
    ends += [x + m for x in (f"l{a}", f"l{a}n", f"l{a}ş", f"l{a}t", f"l{a}şt{'ı' if a == 'a' else 'i'}r")]
    return {w + e for e in ends}


def of_verb(inf):
    s = inf[:-3]
    i, a = harmony(s)
    y = "y" if s[-1] in "aeıioöuü" else ""
    return {f"{s}m{a}", f"{s}{y}{i}ş", f"{s}{y}{i}c{i}", f"{s}g{i}n", f"{s}k{i}n"}


def turkish():
    base = set()
    for f in ("master-dictionary.dict", "non-tdk.dict"):
        for line in fetch(f, ZEMBEREK + f).decode("utf8").splitlines():
            line = line.split("#")[0].strip()
            if line and not re.search(r"Prop|Abbrv|Punc", line):
                w = flat(line.split("[")[0].strip())
                if TR.match(w):
                    base.add(w)
    spelt = {flat(line.strip().split("/")[0]) for line in member("tr.tgz", PACKS["tr"], "index.dic")["index.dic"].splitlines()}
    spelt = {w for w in spelt if TR.match(w)}
    verb = lambda w: len(w) > 4 and w.endswith(("mak", "mek"))
    not_own = re.compile(r"(mamak|memek|bilmek|[iıuü]vermek|[ae]kalmak)$")
    verbs = {w for w in base | spelt if verb(w) and (w in base or not not_own.search(w))}
    out = base | verbs | set(MORE)
    for w in base:
        if not verb(w):
            out |= of_noun(w) & spelt
    for w in verbs:
        out |= of_verb(w) & spelt
    bad = lambda w: w not in FINE_TR and not w.startswith(FINE_START) and any(w.startswith(b) for b in BAD_TR)
    return sorted(w for w in out if TR.match(w) and not bad(w))


def english():
    out = set()
    for name, text in member("en.tgz", PACKS["en"], ".json").items():
        if re.match(r"(english|american|british)-words-\d+\.json", name):
            out |= {w for w in json.loads(text) if EN.match(w)}
    # Two letters: only those everybody knows.
    two = set("ad ah am an as at ax be by do ed go ha he hi hm if in is it ma me my no of oh ok on or ow ox pa pi so to uh um up us we ye yo".split())
    bad = lambda w: not w.startswith(FINE_EN) and any(w.startswith(b) for b in BAD_EN) or w.startswith("faggot")
    return sorted(w for w in out if (len(w) > 2 or w in two) and not bad(w))


def pack(words):
    """A drawer for every two first letters: the rest of each word as a capital letter (how many letters it shares with the one before) and what follows."""
    drawers = {}
    for w in words:
        drawers.setdefault(w[:2], []).append(w[2:])
    lines = []
    for key, rests in drawers.items():
        out, last = [], ""
        for w in rests:
            n = 0
            while n < min(len(w), len(last), 25) and w[n] == last[n]:
                n += 1
            out.append(chr(65 + n) + w[n:])
            last = w
        lines.append(f"    '{key}': '{''.join(out)}',")
    return "\n".join(lines)


tr, en = turkish(), english()
if __name__ == "__main__":
    common = (OUT.parent / "words.ts").read_text("utf8")
    small = {k: re.findall(r"[a-zçğıöşü]+", " ".join(re.findall(r"'([^']*)'", part))) for k, part in zip(("tr", "en"), re.split(r"\n  en: ", common.split("export const WORDS")[1])[:2])}
    tr, en = sorted(set(tr) | {w for w in small["tr"] if len(w) > 1}), sorted(set(en) | {w for w in small["en"] if len(w) > 1})
    OUT.write_text(
        "// Generated by tools/games/words/build.py: run that file. Turkish: Zemberek-NLP (Apache 2.0) and hunspell-tr (MIT); English: SCOWL (ASSET_CREDITS.md).\n"
        "// Server only (docs/GAME-REFEREE.md). A capital letter says how many letters a word shares with the one before it in its drawer (A = none); lexicon.ts reads it.\n"
        f"export const PACKED: Readonly<Record<'tr' | 'en', Readonly<Record<string, string>>>> = {{\n  tr: {{\n{pack(tr)}\n  }},\n  en: {{\n{pack(en)}\n  }},\n}};\n", "utf8")
    print(len(tr), "Turkish,", len(en), "English;", round(OUT.stat().st_size / 1024), "KiB")
