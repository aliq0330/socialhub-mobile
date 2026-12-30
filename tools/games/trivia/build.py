"""Questions of Bil Bakalım out of facts.json (Wikidata) and hand.txt; tools/games/content.py calls rows() and writes questions.ts.

A row: category, question tr, question en, four choices tr, four choices en, place of the answer, level 1..3, kind. The kind says which sort of question it is ("capital", "film"):
a match never asks two of a kind while another is left. The wrong answers come from the same table and are chosen by the name of the question, so a new run gives the same file.
What is wrong, doubtful or gives itself away in the facts is corrected or left out here, by hand (FIX, SAY, DROP).
"""
import json
import pathlib
import random
import re

HERE = pathlib.Path(__file__).resolve().parent
FACTS = json.loads((HERE / "facts.json").read_text("utf8"))

bare = lambda s: re.sub(r"\s*\((?!I Can|Are|Put|This)[^)]*\)$", "", s or "").strip()

# Better names for an answer: what Wikidata says -> (tr, en)
SAY = {
    "People's Republic of China": ("Çin", "China"), "Republic of Ireland": ("İrlanda", "Ireland"), "Kingdom of the Netherlands": ("Hollanda", "Netherlands"), "West Germany": ("Almanya", "Germany"), "England": ("Birleşik Krallık", "United Kingdom"),
    "United States": ("ABD", "United States"), "Raphael": ("Raffaello", "Raphael"), "Johann Wolfgang von Goethe": ("Goethe", "Goethe"), "Nikolai Gogol": ("Nikolay Gogol", "Nikolai Gogol"), "Ivan Turgenev": ("İvan Turgenyev", "Ivan Turgenev"),
    "Mikhail Bulgakov": ("Mihail Bulgakov", "Mikhail Bulgakov"), "Andrei Tarkovsky": ("Andrey Tarkovski", "Andrei Tarkovsky"), "Modest Petrovich Mussorgsky": ("Modest Mussorgski", "Modest Mussorgsky"), "Sergei Prokofiev": ("Sergey Prokofyev", "Sergei Prokofiev"),
    "Pyotr Ilyich Tchaikovsky": ("Çaykovski", "Tchaikovsky"), "Johann Strauss I": ("Johann Strauss (baba)", "Johann Strauss I"), "Johann Strauss II": ("Johann Strauss (oğul)", "Johann Strauss II"), "Дмитрий Менделеев": ("Dmitri Mendeleyev", "Dmitri Mendeleev"),
    "富士山": ("Fuji Dağı", "Mount Fuji"), "Psy": ("PSY", "PSY"), "Miley": ("Miley Cyrus", "Miley Cyrus"), "Sia": ("Sia", "Sia"), "Apple Inc.": ("Apple", "Apple"), "Imagine Dragons+": ("Imagine Dragons", "Imagine Dragons"), "Amazon": ("Amazon", "Amazon"),
    "Meta Platforms": ("Meta (Facebook)", "Meta (Facebook)"), "Nintendo Research & Development 1": ("Nintendo", "Nintendo"), "Nintendo Entertainment Analysis & Development": ("Nintendo", "Nintendo"), "Google Brain": ("Google", "Google"), "IBM Research": ("IBM", "IBM"),
    "Sony Interactive Entertainment": ("Sony", "Sony"), "Valve Corporation": ("Valve", "Valve"), "Ubisoft Montréal": ("Ubisoft", "Ubisoft"), "Ubisoft Montreal": ("Ubisoft", "Ubisoft"), "Square": ("Square (Square Enix)", "Square (Square Enix)"), "Prince and the Revolution": ("Prince", "Prince"),
    "Oracle Corporation": ("Oracle", "Oracle"), "Google DeepMind": ("DeepMind", "DeepMind"), "Mount Kibo": ("Kilimanjaro", "Kilimanjaro"), "Mount Elbrus": ("Elbruz Dağı", "Mount Elbrus"), "Joseph John Thomson": ("J. J. Thomson", "J. J. Thomson"),
    "Dennis M. Ritchie": ("Dennis Ritchie", "Dennis Ritchie"), "Halid Ziya Uşaklıgil": ("Halit Ziya Uşaklıgil", "Halit Ziya Uşaklıgil"), "Nâmık Kemâl": ("Namık Kemal", "Namık Kemal"), "Sami Frashëri": ("Şemsettin Sami", "Şemsettin Sami"), "İbrahim Şinasi": ("Şinasi", "Şinasi"),
    "Mahmud al-Kashgari": ("Kaşgarlı Mahmud", "Mahmud al-Kashgari"), "Abbas Sayar": ("Abbas Sayar", "Abbas Sayar"), "Lütfi Ömer Akad": ("Lütfi Ömer Akad", "Lütfi Ömer Akad"), "Hans Holbein the Younger": ("Hans Holbein", "Hans Holbein the Younger"), "Khaled Hosseini": ("Khaled Hosseini", "Khaled Hosseini"),
    "L. L. Zamenhof": ("L. L. Zamenhof", "L. L. Zamenhof"), "Denali": ("Denali", "Denali"), "Teide": ("Teide", "Teide"), "Zugspitze": ("Zugspitze", "Zugspitze"), "Akira Kurosawa": ("Akira Kurosawa", "Akira Kurosawa"), "South Africa": ("Güney Afrika", "South Africa"),
    "Dniester Lyman": ("Karadeniz", "Black Sea"), "Dnieper Estuary": ("Karadeniz", "Black Sea"), "Gdańsk Bay": ("Baltık Denizi", "Baltic Sea"), "Thracian Sea": ("Ege Denizi", "Aegean Sea"), "Gulf of Cádiz": ("Atlas Okyanusu", "Atlantic Ocean"),
    "swimming": ("yüzme", "swimming"), "competitive swimming": ("yüzme", "swimming"), "association football": ("futbol", "football (soccer)"), "professional golf": ("golf", "golf"), "amateur wrestling": ("güreş", "wrestling"), "freestyle wrestling": ("güreş", "wrestling"),
    "Greco-Roman wrestling": ("güreş", "wrestling"), "motorcycle road racing": ("motosiklet yarışı", "motorcycle racing"), "Formula 1": ("otomobil yarışı", "car racing"), "auto racing": ("otomobil yarışı", "car racing"), "rallying": ("otomobil yarışı", "car racing"),
    "squash": ("squash", "squash"), "rugby union": ("ragbi", "rugby"), "diving": ("atlama (yüksekten suya)", "diving"), "road bicycle racing": ("bisiklet", "cycling"), "cue sports": ("bilardo", "billiards"), "snooker": ("bilardo", "billiards"), "alpine skiing": ("kayak", "skiing"),
    "cross-country skiing": ("kayak", "skiing"), "artistic gymnastics": ("jimnastik", "gymnastics"), "judo": ("judo", "judo"),
}
# Names of the things asked about, Turkish: title in facts.json -> name
FIX = {
    "Whistler's Mother": "Whistler'ın Annesi", "Portrait of Adele Bloch-Bauer I": "Adele Bloch-Bauer'in Portresi", "The Fighting Temeraire": "Savaşan Temeraire", "The Two Fridas": "İki Frida", "The Gleaners": "Başak Toplayan Kadınlar", "Campbell's Soup Cans": "Campbell Çorba Konserveleri",
    "The Card Players": "Kâğıt Oynayanlar", "Luncheon of the Boating Party": "Kayıkçıların Öğle Yemeği", "Christina's World": "Christina'nın Dünyası", "Memed, My Hawk": "İnce Memed", "Life of Pi": "Pi'nin Yaşamı", "Candide": "Candide", "Boléro": "Bolero", "Ride of the Valkyries": "Valkürlerin Uçuşu",
    "Flight of the Bumblebee": "Yaban Arısının Uçuşu", "The Planets": "Gezegenler", "Pictures at an Exhibition": "Bir Sergiden Tablolar", "Symphonie fantastique": "Fantastik Senfoni", "Finlandia": "Finlandia", "Clair de lune (Debussy)": "Clair de lune (Ay Işığı)", "Gymnopédies": "Gymnopédies",
    "The Firebird": "Ateş Kuşu", "Enigma Variations": "Enigma Çeşitlemeleri", "Also sprach Zarathustra": "Böyle Buyurdu Zerdüşt", "Adagio for Strings": "Yaylılar için Adagio", "Moai": "Moai heykelleri", "Lalibela": "Lalibela", "Blue Lagoon (geothermal spa)": "Mavi Lagün kaplıcası", "Trakai Island Castle": "Trakai Ada Kalesi",
    "Table Mountain": "Masa Dağı", "Red Star Belgrade": "Kızılyıldız", "FC Shakhtar Donetsk": "Şahtar Donetsk", "FC Dynamo Kyiv": "Dinamo Kiev", "F.C. Copenhagen": "FC Kopenhag", "FC Bayern Munich": "Bayern Münih", "PFC CSKA Sofia": "CSKA Sofya", "SK Slavia Prague": "Slavia Prag", "AC Sparta Prague": "Sparta Prag", "Legia Warsaw": "Legia Varşova",
    "Star Wars (film)": "Yıldız Savaşları (1977)", "Cyprus": "Kıbrıs Cumhuriyeti", "United States": "ABD", "South Africa": "Güney Afrika", "Kenya": "Kenya", "Al Ahly SC": "Al Ahly", "Al Hilal SFC": "Al-Hilal", "Wydad AC": "Wydad Casablanca", "Great Pyramid of Giza": "Keops Piramidi", "Fairuz": "Feyruz", "Steam (service)": "Steam",
    "Titan (moon)": "Satürn'ün uydusu Titan", "Triton (moon)": "Neptün'ün uydusu Triton", "Phobos (moon)": "Mars'ın uydusu Phobos", "Io (moon)": "Jüpiter'in uydusu Io", "Enceladus": "Satürn'ün uydusu Enceladus", "Titania (moon)": "Uranüs'ün uydusu Titania",
}
FIX_EN = {"Titan (moon)": "Saturn's moon Titan", "Triton (moon)": "Neptune's moon Triton", "Phobos (moon)": "Mars's moon Phobos", "Io (moon)": "Jupiter's moon Io", "Enceladus": "Saturn's moon Enceladus", "Titania (moon)": "Uranus's moon Titania"}
DROP = {
    "place": "Niagara-on-the-Lake;Hungarian Parliament Building", "capital": "Japan;Australia;Canada", "painting": "Mona Lisa;The Starry Night;Judith Slaying Holofernes (Artemisia Gentileschi, Florence);The Dream (Rousseau);The Scream", "work": "Romeo and Juliet (Prokofiev);Symphony No. 9 (Beethoven)",
    "found": "Oxygen;Uranium;Brownian motion;Theremin;Streptomycin;Mendelevium;Hydrogen", "peak": "Turkey;Italy;Australia;Cyprus;Kenya", "river": "Göksu;Garonne;Colorado River;Murray River;Tagus", "software": "Skype;ICQ;WebOS;Winamp;ThinkPad;BlackBerry 10;Unity (game engine);VMware Workstation;Docker (software);Blender (software);Oracle Database;IBM Watson;Google Chrome;Google Maps;Microsoft Windows;Microsoft Excel;Microsoft Teams;Adobe Photoshop;Adobe Illustrator;Adobe Premiere Pro;Opera (web browser)",
    "language": "C Sharp (programming language);BASIC;Bash (Unix shell);Delphi (software);Erlang (programming language)", "song": "One (U2 song)", "athlete": "Karch Kiraly", "trbook": "Dede Korkut Kitabı;Nutuk;Masumiyet Müzesi;Huzur (roman)", "event": "Battle of Manzikert;Proclamation of the Republic of Turkey;Fall of the Berlin Wall;Suez Crisis;Defenestrations of Prague;Diet of Worms;Wall Street crash of 1929;1755 Lisbon earthquake;1980 Turkish coup d'état;September 11 attacks",
    "company": "TikTok;Unity Technologies;TomTom;Foxconn", "band": "Tiësto", "game": "", "olympics": "1956 Summer Olympics", "film": "Titanic (1997 film);Yol;Once Upon a Time in Anatolia;Winter Sleep (film)", "book": "The Museum of Innocence;The White Castle",
}
HOSTS = {
    "2004 Summer Olympics": "Atina=Athens", "1996 Summer Olympics": "Atlanta", "1988 Summer Olympics": "Seul=Seoul", "1984 Summer Olympics": "Los Angeles", "1976 Summer Olympics": "Montréal", "1972 Summer Olympics": "Münih=Munich", "2014 Winter Olympics": "Soçi=Sochi", "2010 Winter Olympics": "Vancouver",
    "2006 Winter Olympics": "Torino=Turin", "2018 Winter Olympics": "Pyeongchang", "2022 Winter Olympics": "Pekin=Beijing", "1968 Summer Olympics": "Mexico City", "2002 Winter Olympics": "Salt Lake City", "1998 Winter Olympics": "Nagano", "1994 Winter Olympics": "Lillehammer", "1992 Winter Olympics": "Albertville",
    "1984 Winter Olympics": "Saraybosna=Sarajevo", "1972 Winter Olympics": "Sapporo", "1920 Summer Olympics": "Anvers=Antwerp",
}
CUP = {"Greece": ("Yunanistan", "Greece"), "Czechoslovakia": ("Çekoslovakya", "Czechoslovakia"), "Soviet Union": ("Sovyetler Birliği", "Soviet Union"), "Netherlands": ("Hollanda", "Netherlands"), "Denmark": ("Danimarka", "Denmark"), "England": ("İngiltere", "England"), "Portugal": ("Portekiz", "Portugal"),
       "Germany": ("Almanya", "Germany"), "Brazil": ("Brezilya", "Brazil"), "Argentina": ("Arjantin", "Argentina"), "France": ("Fransa", "France"), "Italy": ("İtalya", "Italy"), "Spain": ("İspanya", "Spain"), "Uruguay": ("Uruguay", "Uruguay")}
MONEY = {"United States": "dolar=dollar", "United Kingdom": "sterlin=pound", "Japan": "yen", "Germany": "euro", "Russia": "ruble=rouble", "China": "yuan (renminbi)", "India": "rupi=rupee", "Switzerland": "frank=franc", "Mexico": "peso", "South Korea": "won", "Azerbaijan": "manat", "Poland": "zloti=zloty", "Hungary": "forint",
         "Czech Republic": "koruna", "Sweden": "kron=krona", "Israel": "şekel=shekel", "Brazil": "real", "Ukraine": "grivna=hryvnia", "Romania": "ley=leu", "Thailand": "baht", "Vietnam": "dong", "South Africa": "rand", "Morocco": "dirhem=dirham", "Georgia (country)": "lari", "Armenia": "dram", "Albania": "lek", "Indonesia": "rupiah",
         "Malaysia": "ringgit", "Peru": "sol", "Mongolia": "tugrik", "Nigeria": "naira", "Bangladesh": "taka", "Kazakhstan": "tenge"}
SEAS = [["Atlantic Ocean", "Gulf of Guinea", "Gulf of Mexico", "English Channel", "North Sea", "Baltic Sea"], ["Indian Ocean", "Bay of Bengal", "Andaman Sea", "Arabian Sea"], ["Mediterranean Sea", "Adriatic Sea", "Tyrrhenian Sea", "Aegean Sea"],
        ["East China Sea", "South China Sea", "Sea of Okhotsk", "Bohai Sea", "Bering Sea"], ["Black Sea", "Sea of Azov"], ["Beaufort Sea"], ["Caspian Sea"], ["Dead Sea"]]
PLATES = "Adana;Adıyaman;Afyonkarahisar;Ağrı;Amasya;Ankara;Antalya;Artvin;Aydın;Balıkesir;Bilecik;Bingöl;Bitlis;Bolu;Burdur;Bursa;Çanakkale;Çankırı;Çorum;Denizli;Diyarbakır;Edirne;Elazığ;Erzincan;Erzurum;Eskişehir;Gaziantep;Giresun;Gümüşhane;Hakkâri;Hatay;Isparta;Mersin;İstanbul;İzmir;Kars;Kastamonu;Kayseri;Kırklareli;Kırşehir;Kocaeli;Konya;Kütahya;Malatya;Manisa;Kahramanmaraş;Mardin;Muğla;Muş;Nevşehir;Niğde;Ordu;Rize;Sakarya;Samsun;Siirt;Sinop;Sivas;Tekirdağ;Tokat;Trabzon;Tunceli;Şanlıurfa;Uşak;Van;Yozgat;Zonguldak;Aksaray;Bayburt;Karaman;Kırıkkale;Batman;Şırnak;Bartın;Ardahan;Iğdır;Yalova;Karabük;Kilis;Osmaniye;Düzce".split(";")
REGIONS = {
    "Marmara=Marmara": "İstanbul;Edirne;Kırklareli;Tekirdağ;Kocaeli;Sakarya;Yalova;Bursa", "Ege=Aegean": "İzmir;Aydın;Muğla;Manisa;Denizli;Uşak", "Akdeniz=Mediterranean": "Antalya;Mersin;Adana;Hatay;Osmaniye;Isparta;Burdur",
    "Karadeniz=Black Sea": "Trabzon;Rize;Samsun;Ordu;Giresun;Sinop;Zonguldak;Artvin;Kastamonu;Bartın", "İç Anadolu=Central Anatolia": "Ankara;Konya;Kayseri;Eskişehir;Nevşehir;Niğde;Kırşehir;Yozgat;Aksaray;Karaman",
    "Doğu Anadolu=Eastern Anatolia": "Erzurum;Van;Kars;Ağrı;Iğdır;Ardahan;Muş;Bitlis;Malatya;Elazığ;Tunceli;Hakkâri", "Güneydoğu Anadolu=Southeastern Anatolia": "Gaziantep;Şanlıurfa;Diyarbakır;Mardin;Batman;Kilis;Adıyaman;Siirt",
}
THE = {"Netherlands", "Philippines", "United Kingdom", "United States", "Czech Republic", "Dominican Republic", "Federated States of Micronesia", "British Indian Ocean Territory"}
CARS = {"Toyota", "BMW", "Volkswagen", "Mercedes-Benz", "Ferrari", "IKEA", "Renault", "Volvo", "Adidas", "Nike, Inc.", "Peugeot", "Fiat", "Škoda Auto", "Dacia", "Lego", "Nestlé", "Zara (retailer)", "H&M", "Rolex", "Kia", "Honda", "Lamborghini", "Porsche", "SEAT", "Tata Motors"}

# table: category, Turkish, English; {x} the thing asked about
TEXTS = {
    "capital": ("geography", "{x} ülkesinin başkenti neresidir?", "What is the capital of {x}?"), "place": ("geography", "“{x}” hangi ülkededir?", "In which country would you find “{x}”?"),
    "river": ("geography", "{x} nereye dökülür?", "Into which sea does this river flow: {x}?"), "peak": ("geography", "{x} ülkesinin en yüksek noktası hangisidir?", "What is the highest point of {x}?"),
    "domain": ("technology", "{x} ülkesinin internet alan adı uzantısı hangisidir?", "What is the internet country code of {x}?"), "painting": ("art", "“{x}” tablosunu kim yapmıştır?", "Who painted “{x}”?"), "book": ("art", "“{x}” adlı eserin yazarı kimdir?", "Who wrote “{x}”?"),
    "trbook": ("art", "“{x}” adlı eser kimindir?", "Who is the author of the Turkish work “{x}”?"), "film": ("cinema", "“{x}” filminin yönetmeni kimdir?", "Who directed “{x}”?"), "trfilm": ("cinema", "“{x}” filmini kim yönetmiştir?", "Who directed the Turkish film “{x}”?"),
    "work": ("music", "“{x}” adlı eserin bestecisi kimdir?", "Who composed “{x}”?"), "song": ("music", "“{x}” şarkısını kim seslendirmiştir?", "Who recorded the song “{x}”?"), "band": ("music", "“{x}” hangi ülkenin sanatçısı ya da grubudur?", "Which country is the artist or band “{x}” from?"),
    "game": ("entertainment", "“{x}” oyununu hangi stüdyo geliştirmiştir?", "Which studio developed the video game “{x}”?"), "club": ("sports", "“{x}” futbol kulübü hangi ülkededir?", "In which country does the football club “{x}” play?"), "company": ("general", "“{x}” hangi ülkede doğmuş bir markadır?", "In which country was the brand “{x}” born?"),
    "software": ("technology", "“{x}” hangi şirketin ürünüdür?", "Which company is behind “{x}”?"), "language": ("technology", "“{x}” kimin eseridir?", "Who created “{x}”?"), "found": ("science", "“{x}” kimin buluşu ya da keşfidir?", "Who invented or discovered “{x}”?"),
    "athlete": ("sports", "{x} hangi spor dalıyla ünlüdür?", "Which sport is {x} famous for?"), "olympics": ("sports", "{x} hangi şehirde düzenlenmiştir?", "Which city hosted the {x}?"), "cup": ("sports", "{x} sonunda hangi ülke şampiyon olmuştur?", "Which country won the {x}?"),
}


def pair(s):
    a, _, b = s.partition("=")
    return a, b or a


def say(a):
    en = a["en"] or a["tr"]
    if en.startswith("Johann Strauss"):
        return SAY["Johann Strauss II" if en.endswith(("II", "jr.")) else "Johann Strauss I"]
    if en in SAY:
        return SAY[en]
    return bare(a["tr"] or en), bare(en)


class Made:
    def __init__(self):
        self.rows, self.seen = [], set()

    def add(self, cat, level, kind, tr, en, right, wrong):
        if tr in self.seen or len({c[0] for c in (right, *wrong)}) < 4 or len({c[1] for c in (right, *wrong)}) < 4:
            return
        self.seen.add(tr)
        r = random.Random(kind + tr)
        four = [right, *wrong]
        r.shuffle(four)
        self.rows.append((cat, tr, en, [c[0] for c in four], [c[1] for c in four], four.index(right), level, kind))


def others(key, right, pool, clash=lambda a, b: False):
    """Three wrong answers: the ones of about the same level first come from a list the caller has already narrowed."""
    r = random.Random(key)
    left = [p for p in dict.fromkeys(pool) if p[0] != right[0] and p[1] != right[1] and not clash(right, p)]
    r.shuffle(left)
    out = []
    for p in left:
        if not any(p[0] == o[0] or p[1] == o[1] or clash(o, p) for o in out):
            out.append(p)
        if len(out) == 3:
            break
    return out


def from_tables(made):
    sea = lambda s: next((i for i, g in enumerate(SEAS) if s[1] in g), s[1])
    for name, (cat, tr, en) in TEXTS.items():
        gone = set(DROP.get(name, "").split(";"))
        rows = []
        for r in FACTS[name]:
            t = r["title"]
            if t in gone:
                continue
            a = say(r["a"])
            if name == "olympics" and t in HOSTS:
                a = pair(HOSTS[t])
            if name == "cup":
                land = "Greece" if t == "UEFA Euro 2004" else next(k for k in CUP if (r["a"]["en"] or "").startswith(k))
                a = ("Batı Almanya", "West Germany") if t[:4] in ("1954", "1974", "1990") else CUP[land]
            x_en = FIX_EN.get(t) or bare(t)
            x_tr = FIX.get(t) or bare(r["tr"])
            if name in ("band", "company", "game", "software", "language", "song"):
                x_tr = x_en = re.sub(r"(, Inc\.| Inc\.| AG| Corporation| Holding| Company)$", "", x_en)
            if name == "club":
                x_tr, x_en = (re.sub(r"\b(FC|F\.C\.|CF|SC|AFC|KV|K\.V\.|CA|CD|C\.D\.|CSD)\b\.?", "", s).strip() if s not in ("AC Milan",) else s for s in (x_tr, x_en))
            if name in ("trbook", "trfilm"):
                x_en = x_tr = bare(t)
            if name == "film" and x_tr != x_en and not x_tr.startswith(x_en):
                x_tr = f"{x_tr} ({x_en})"
            if name in ("capital", "peak", "domain") and t in THE:
                x_en = "the " + x_en
            if name == "athlete" and a[0] == "taekwondo":
                a = ("tekvando", "taekwondo")
            if name == "athlete":
                a = (a[0].lower().replace("i̇", "i") if a[0][0].isupper() else a[0], a[1])
            if x_tr and a[0] != x_tr:
                rows.append((t, x_tr, x_en, a, r["level"]))
        clash = (lambda a, b: sea(a) == sea(b)) if name == "river" else (lambda a, b: "Almanya" in a[0] and "Almanya" in b[0]) if name == "cup" else (lambda a, b: a[0].split(" (")[0] == b[0].split(" (")[0])
        for t, x_tr, x_en, a, lv in rows:
            near = [q[3] for q in rows if abs(q[4] - lv) <= 1]
            c = "technology" if name == "company" and t not in CARS else "entertainment" if t == "Rubik's Cube" else "general" if t in ("Esperanto",) else cat
            made.add(c, lv, name, tr.format(x=x_tr), en.format(x=x_en), a, others(name + t, a, near, clash))


def rest(made):
    # Capitals the other way round, for the less known half.
    rows = [(r["tr"], bare(r["title"]), *say(r["a"]), r["level"]) for r in FACTS["capital"] if r["level"] > 1]
    for i, (tr, en, ctr, cen, lv) in enumerate(rows):
        if i % 2 == 0 and ctr != tr and cen.split()[0] != en.split()[0]:
            right = (tr, en)
            made.add("geography", lv, "capitalOf", f"{ctr} hangi ülkenin başkentidir?", f"{cen} is the capital of which country?", right, others("of" + tr, right, [(r[0], r[1]) for r in rows if abs(r[4] - lv) <= 1]))
    for r in FACTS["currency"]:
        if r["title"] in MONEY:
            a = pair(MONEY[r["title"]])
            the = "the " if r["title"] in THE else ""
            made.add("general", r["level"], "money", f"{FIX.get(r['title']) or r['tr']} hangi para birimini kullanır?", f"What is the currency of {the}{bare(r['title'])}?", a, others("money" + r["title"], a, [pair(m) for m in MONEY.values()]))
    symbols = [((r["a"], r["a"]), (r["tr"], r["en"].capitalize()), r["level"]) for r in FACTS["element"]]
    for i, (s, x, lv) in enumerate(symbols):
        first = [q[0] for q in symbols if q[0][0][0] == s[0][0]]
        pool = first if len(first) > 3 else [q[0] for q in symbols]
        if i % 2 == 0:
            made.add("science", lv, "symbol", f"{x[0]} elementinin simgesi nedir?", f"What is the chemical symbol of {x[1].lower()}?", s, others("s" + x[0], s, pool))
        else:
            made.add("science", lv, "symbolOf", f"Kimyada “{s[0]}” hangi elementin simgesidir?", f"In chemistry, which element has the symbol “{s[0]}”?", x, others("e" + x[0], x, [q[1] for q in symbols if abs(q[2] - lv) <= 1]))
    for r in FACTS["number"][:36:2]:
        n = r["a"]
        ns = [str(k) for k in (n, n + 2, n - 1 if n > 1 else n + 5, n + 7)]
        made.add("science", min(3, r["level"] + 1), "atomic", f"{r['tr']} elementinin atom numarası kaçtır?", f"What is the atomic number of {r['en'].lower()}?", (ns[0],) * 2, [(k, k) for k in ns[1:]])
    gone = set(DROP["event"].split(";"))
    for r in FACTS["event"]:
        if r["title"] in gone or not r["tr"]:
            continue
        y = r["a"] if r["a"] > 0 else r["a"] - 1
        rnd = random.Random("year" + r["title"])
        step = 2 if y > 1900 else 7 if y > 1500 else 16
        off = rnd.sample([k * step + rnd.choice((0, 1)) for k in (-3, -2, -1, 1, 2, 3)], 3)
        name = lambda v: (str(v), str(v)) if v > 0 else (f"MÖ {-v}", f"{-v} BC")
        title = bare(r["title"])
        if len(set(off)) < 3 or 0 in off:
            off = [-2 * step, step, 3 * step]
        x = bare(r["tr"])
        made.add("history", r["level"], "year", f"“{x}” hangi yılda gerçekleşmiştir?", f"In which year did this happen: {title}?", name(y), [name(y + o) for o in off])
    famous = {"Ankara", "İstanbul", "İzmir", "Antalya", "Bursa", "Adana", "Konya", "Trabzon"}
    for i, p in enumerate(PLATES):
        if (i + 1) % 4 == 3 and p not in famous:
            continue
        n = i + 1
        lv = 1 if p in famous else 2 if n < 68 else 3
        if i % 2:
            made.add("general", lv, "plate", f"{n:02d} plaka kodu hangi ile aittir?", f"In Turkey, which province has the licence plate number {n:02d}?", (p, p), others("p" + p, (p, p), [(q, q) for q in PLATES[max(0, i - 9):i + 10]]))
        else:
            made.add("general", lv, "plate", f"{p} ilinin plaka kodu kaçtır?", f"What is the licence plate number of the Turkish province {p}?", (f"{n:02d}",) * 2, others("n" + p, (f"{n:02d}",) * 2, [(f"{k:02d}",) * 2 for k in range(max(1, n - 8), min(81, n + 8) + 1)]))
    for region, ps in REGIONS.items():
        a = pair(region)
        for p in ps.split(";")[::1]:
            made.add("geography", 2 if p not in famous else 1, "region", f"{p} hangi coğrafi bölgemizdedir?", f"In which region of Turkey is {p}?", a, others("r" + p, a, [pair(k) for k in REGIONS]))


def by_hand(made):
    """hand.txt: `# category kind`, then lines `level | tr | en | right | wrong | wrong | wrong`; a choice is `tr=en` or one word for both."""
    cat = kind = ""
    for n, line in enumerate((HERE / "hand.txt").read_text("utf8").splitlines(), 1):
        line = line.strip()
        if not line:
            continue
        if line.startswith("#"):
            cat, kind = line[1:].split()
            continue
        f = [x.strip() for x in line.split("|")]
        assert len(f) == 7, (n, line)
        before = len(made.rows)
        made.add(cat, int(f[0]), kind, f[1], f[2], pair(f[3]), [pair(x) for x in f[4:]])
        assert len(made.rows) == before + 1, ("twice or two choices alike", n, line)


def rows():
    made = Made()
    by_hand(made)
    from_tables(made)
    rest(made)
    return made.rows


if __name__ == "__main__":
    import collections
    out = rows()
    print(len(out), collections.Counter(r[0] for r in out), collections.Counter(r[7] for r in out), collections.Counter(r[6] for r in out), sep="\n")
    r = random.Random(5)
    for q in r.sample(out, 45):
        print(q[0], q[6], "|", q[1], "|", q[2], "|", " / ".join(q[3]), "|", " / ".join(q[4]), "=>", q[3][q[5]])
