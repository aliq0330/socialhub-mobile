"""The bigger word book of İsim Şehir for a game in a chat: src/features/games/games/categories/engine/atlas.ts (server only).

  python3 tools/games/words/places.py <folder>

Names: the list of people's names of Zemberek-NLP (Apache 2.0) and well-known given names of Wikidata (CC0). Cities: Wikidata, those above 100,000 people, and the
provinces and districts of Türkiye. Animals and plants: written for this app, below. In a chat nobody sits together to judge a word, so more of them must be known.
Credits: ASSET_CREDITS.md. After a change: npm run referee:build.
"""
import json
import pathlib
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[3]
OUT = ROOT / "src" / "features" / "games" / "games" / "categories" / "engine" / "atlas.ts"
HERE = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/words")
ZEMBEREK = "https://raw.githubusercontent.com/ahmetaa/zemberek-nlp/master/morphology/src/main/resources/tr/"

ASK = {
    "cities": """SELECT DISTINCT ?en ?tr WHERE { VALUES ?k { wd:Q515 wd:Q1549591 wd:Q1637706 wd:Q5119 wd:Q200250 wd:Q174844 wd:Q133442 wd:Q747074 wd:Q484170 wd:Q1093829 wd:Q3957 wd:Q2264924 }
      ?c wdt:P31 ?k; wdt:P1082 ?n. FILTER(?n > 100000) ?c rdfs:label ?en. FILTER(LANG(?en) = "en") OPTIONAL { ?c rdfs:label ?tr. FILTER(LANG(?tr) = "tr") } }""",
    "türkiye": """SELECT DISTINCT ?en ?tr WHERE { VALUES ?k { wd:Q1147395 wd:Q48336 } ?c wdt:P31 ?k. ?c rdfs:label ?tr. FILTER(LANG(?tr) = "tr") OPTIONAL { ?c rdfs:label ?en. FILTER(LANG(?en) = "en") } }""",
    "names": """SELECT DISTINCT ?en WHERE { VALUES ?k { wd:Q12308941 wd:Q11879590 wd:Q3409032 } ?c wdt:P31 ?k; wikibase:sitelinks ?s. FILTER(?s > 7) ?c rdfs:label ?en. FILTER(LANG(?en) = "en") }""",
}
ANIMAL_TR = """ağaçkakan ahtapot akbaba akrep albatros alabalık alageyik alpaka anakonda angut antilop arı arı kuşu armadillo aslan at ateş böceği atmaca ayı babun balina barakuda barbun bıldırcın bit bizon boa bonobo böcek bukalemun buldok buzağı bülbül
camgöz ceylan cırcır böceği cırlak civciv çakal çaylak çekirge çıngıraklı yılan çıyan çipura çita çoban köpeği çulluk çupra dağ keçisi dana danaburnu deniz atı denizanası denizayısı deniz kestanesi deniz yıldızı deve deve kuşu dinozor doğan domuz dülger balığı
ebabil ejderha emu engerek eşek eşek arısı fare fil fok gazal gelincik geko gergedan geyik gibon goril guguk kuşu gümüş balığı güve güvercin hamamböceği hamsi hamster hindi hipopotam horoz hüthüt ibis ibibik iguana inek ipek böceği ishak ispinoz istakoz istiridye istavrit ıstakoz
jaguar japon balığı kaplan kaplumbağa karabatak karaca karga karınca karıncayiyen karides kartal katır kaya balığı kaz keçi kedi keklik keler kelebek kene kertenkele kırkayak kırlangıç kısrak kıvırcık kirpi koala koç kokarca kolibri kopekbalığı köpek köpek balığı köpekbalığı köstebek koyun kuğu kumru kunduz kurbağa kurt kuzgun kuzu
lama lemur leopar leylek levrek lüfer makak manda mamut martı maymun mercan mersin balığı mezgit midilli midye mirket mors muhabbet kuşu mürekkep balığı nandu narval oğlak okapi orangutan orka orkinos ornitorenk öküz ördek örümcek özek palamut panda pandispanya panter papağan pars pavyan pelikan penguen pervane pire pisi balığı piton porsuk puma
rakun ren geyiği ringa ringa balığı saka saksağan salyangoz samur sansar sardalya sarıkız sazan semender serçe sıçan sığır sığırcık sırtlan sincap sinek sivrisinek som balığı somon sombalığı su aygırı su samuru sülük sülün şahin şebek şempanze şinşilla
tahtakurusu tapir tarantula tavşan tavuk tavus kuşu tay tazı teke tembel hayvan termit tilki timsah tırtıl ton balığı toy turna turna balığı turaç uğur böceği uskumru uzun eşek uyuz böceği vaşak vatoz varan veli kuşu yaban arısı yaban domuzu yaban keçisi yak yarasa yaban ördeği yayın balığı yengeç yılan yılan balığı yunus yunus balığı yusufçuk zargana zebra zürafa üveyik ünlem balığı üzüm güvesi""".replace(" pandispanya", "").replace(" ünlem balığı", "").replace(" sarıkız", "").replace(" uzun eşek", "").replace(" özek", "").replace(" veli kuşu", "").replace(" pavyan", "")
# The most common names, which the big lists miss because they are ordinary words too.
NAME_TR = """abdullah abdurrahman abidin adem adnan ahmet akif akın alara alp alparslan alper alperen ali alihan alican alim aliye altan altuğ alya anıl arda aras arif arzu armağan asaf aslan aslı aslıhan asena asil asım asya asude atakan atilla ata atalay ateş atlas aybars aybike ayça ayda aydan aydın ayfer aygül aygün ayhan aykut ayla aylin aynur aysel aysun ayşe ayşegül ayşen ayşenur ayten ayaz aytaç azra azize azim
bade bahadır bahar bahri baki baran barış bartu başak batuhan batu bayram bedia bedir bedirhan bedri begüm behçet behiye behzat bekir belgin belma belkıs bengü bengisu beren beril berat berfin berk berkay berke berkant berna berrak berra berrin besim beste betül beyazıt beyza bilal bilge bilgin bilgehan billur binnaz binnur birgül birol birsen bora buğra burak burcu burçin burhan buse busenur bülent büşra buket burç
cafer can canan canberk candan caner cansu celal celil cem cemal cemil cemile cemre cenk cengiz cengizhan ceren cevat cevdet ceyda ceyhan ceylan ceyhun cihan cihat civan coşkun cumali cüneyt cuma çağan çağatay çağdaş çağla çağlar çağrı çelik çetin çiçek çiğdem çınar çolpan
damla damlasu davut defne demet demir demirhan deniz denizhan derin derya devran devrim didem dilan dilara dilek dilruba dila dilay dinçer doğa doğan doğukan doruk duru duygu dursun duman durmuş dündar
ebru ece ecem ecrin ecenur eda edip edanur efe efekan ege egemen ekin ekrem ela elçin elif elifnur elmas elvan emel emin emine emir emirhan emrah emre emrullah enes engin ender enis enver eray ercan ercüment erdal erdem erdinç erdoğan eren ergin ergün erhan erkan erkin erol ersin ertan ertuğrul esat esen eser eslem esma esra ethem evren evrim eylem eylül eymen eyüp ezgi ezel esin ertan
fadime fahrettin fahri faik faruk fatih fatma fatmagül fatoş fazıl fehmi ferdi ferhat ferhan ferit ferruh fethi feride feridun ferda feyza feyyaz fevzi fidan figen fikret fikriye filiz firdevs fuat fulya funda furkan füsun
galip gamze gaye gazi gencay gizem gonca gökalp gökay gökçe gökhan gökmen göksel göktuğ gönül görkem gözde gül gülay gülbahar gülben gülcan gülçin gülden gülhan gülizar gülnur gülsüm gülşah gülşen gülten gün günay gündüz güner güneş güney güngör gürkan güven güzide güray gülin
habibe hacer hakan hakkı haldun hale halil halide halime halit haluk hamdi hamit hamza handan hande hanife harun hasan hasret hatice havva haydar hayati hayri hayriye hazal hazan helin hicran hıdır hilal hikmet hilmi hira hulusi hüma hümeyra hülya hürrem hürriyet hüsamettin hüseyin hüsnü huriye hüsniye hızır haktan
ibrahim idil idris ihsan ilayda ilhami ilhan ilker ilkay ilknur ilyas ilke imran inci ipek irem irfan ishak iskender ismail ismet isa isra israfil itır izel izzet ırmak ışık ışıl ışılay ışın ıtır ılgın ilgın ılgaz
jale jülide kaan kader kadir kadriye kadri kağan kamil kamuran kazım kenan kemal kerem kerim kerime kerimcan kıvanç kıymet koray korhan korkut köksal kubilay kudret kuzey kübra kürşat kumru kutay kutlu kemalettin koçak
lale lara latife levent leyla lina lokman lütfi lütfü lütfiye leman mahir mahmut makbule manolya masal mansur maya medine mehmet melahat melek melih melike melis melisa meltem memduh menekşe meral mert mertcan merve meryem mesut mete metehan metin mevlüt mina mine miraç miray mirza mithat muammer muhammed muhammet muharrem muhsin muhittin mukaddes murat musa mustafa mutlu muzaffer muazzez müge müjde müjdat müjgan münevver münir mürsel müslüm müzeyyen müşerref mükerrem
nadide nadir nadire nail naile naim nalan namık nazan nazım nazife nazlı nazmi nazmiye naz necati necdet necip necla nedim nehir nejat neriman nermin neslihan neslişah neşe neşet nevin nevzat nezih nida nihal nihan nihat nil nilay nilgün nilsu nilüfer nimet nisa nisan nur nuran nuray nurcan nurdan nurettin nurgül nurhan nuri nursel nurten nurullah nurşen niyazi noyan
oğulcan oğuz oğuzhan okan oktay olcay olgun onat onur orçun orhan osman orkun ozan oya oylum ozanberk ömer ömür önder öner önem örsan öykü özay özcan özden özen özer özge özgü özgün özgür özkan özlem özlenen öznur öztürk övünç övgü
pakize papatya pelin pelinsu perihan pertev petek pınar pırıl piraye polat poyraz pamir rabia rafet ragıp rahime rahmi ramazan rana rasim raşit recai recep refik refika remzi remziye resul reşat reyhan rezzan rıdvan rıfat rıza ruhi rukiye rümeysa rüstem rüya rüzgar rüveyda ruşen rojda
saadet sabahat sabiha sabri sacit sadık sadi saim sait sakine salih saliha salim sami samet samim sanem sare sarp savaş seda sedat sedef sefa selahattin selami selcan selçuk selda selen selim selin selma selman selvi sema semih semiha semra sena senem serap seray serdar serhat serkan serra serpil sertaç servet sevda sevgi sevil sevilay sevim sevinç seval sevtap seyfi seyhan seyit sezai sezen sezer sezgin sıla sibel sinan sinem simay simge soner songül su sude sudenaz suat suna süheyla süleyman sümeyye süreyya suzan süha sıdıka şaban şadi şafak şahin şahika şakir şebnem şefik şemsettin şenay şener şengül şenol şerafettin şeref şerif şerife şevket şevval şeyda şeyma şule şükran şükrü şükriye şirin şermin
tacettin tahir tahsin talat talha tamer taner tarık tarkan taylan tayyip tayfun tekin tevfik tezcan timur tijen tolga tolgahan toprak tuana tufan tuğba tuğçe tuğrul tuna tunahan tuncay tunç turan turgay turgut turhan tülay tülin tümay türkan türker toygar tayyar türkay
ufuk uğur uğurcan ulaş uluğ umay umut umutcan ulviye ulvi utku uras uzay ümit ümmü ümran ünal üstün ülkü ülker ünsal ümmühan üzeyir vahap vahit vakkas valide vedat vefa vehbi veli veysel vicdan vildan volkan vural vuslat veda verda
yağız yağmur yahya yakup yalçın yalın yaman yaprak yaren yasemin yaşar yasin yavuz yekta yelda yeliz yener yeşim yetkin yıldıray yıldırım yıldız yılmaz yiğit yiğithan yonca yunus yusuf yusra yurdagül yüksel yücel yüce yunusemre zafer zahide zarife zehra zeki zekeriya zekiye zeliha zeren zerrin zeynel zeynep zeyno ziya ziynet zuhal zübeyde züleyha zülal zümra zümrüt zeycan"""
PLANT_TR = """açelya acı biber adaçayı ağaç akasya akçaağaç akdiken alıç altınotu ananas anason andız ardıç armut arpa arpacık asma aslanağzı aspir atkestanesi avokado ayçiçeği aynısefa ayrık otu ayva badem bakla balkabağı bambu bamya barbunya begonya begonvil bezelye biber biberiye böğürtlen börülce brokoli buğday burçak
canavarotu ceviz cam güzeli çakır dikeni çam çavdar çay çemen çilek çimen çınar çiğdem çuha çiçeği çörek otu dağ çileği defne dereotu deve dikeni devetabanı domates dut ebegümeci eğrelti otu ekinezya elma enginar erik erguvan fasulye fesleğen fındık fıstık frenk üzümü frezya funda
gelincik gardenya greyfurt gül güllük gürgen haşhaş hanımeli havuç hatmi hardal hindiba hindistan cevizi hurma huş hünnap hüsnüyusuf ıhlamur ısırgan ısırgan otu ıspanak ıtır iğde incir iris isırgan ilgın ılgın
jojoba japon gülü kabak kaktüs kakao kahve kamış kamelya karabiber karaağaç karabaş otu karahindiba karanfil kardelen karnabahar karpuz kasımpatı kavak kavun kayın kayısı kaynana dili kekik kenevir kereviz kestane keten kına kiraz kızılcık kızılağaç kimyon kişniş kivi kocayemiş köknar krizantem kuşburnu kuşkonmaz küpe çiçeği
ladin lahana lale lavanta leylak limon lotus mandalina manolya mantar marul maydanoz melisa menekşe mercimek mersin meşe mısır mimoza muz muşmula nane nar narenciye nergis nilüfer nohut okaliptüs orkide ökse otu ortanca oya ağacı ot palmiye pamuk pancar papatya patates patlıcan pazı pelin petunya pırasa pirinç portakal
reyhan rezene roka safran salatalık salkım söğüt sardunya sarımsak sarmaşık sedir sekoya semizotu servi sığla soğan soya söğüt sumak susam sümbül süpürge otu süsen şakayık şalgam şebboy şeftali şeker kamışı şeker pancarı şerbetçi otu şimşir tarçın tarhun tere tırfıl turp turunç tütün
üvez üzüm üzerlik uşkun unutmabeni ünlü vanilya venüs çiçeği vişne yaban mersini yabangülü yasemin yer elması yer fıstığı yılan yastığı yonca yosun yulaf yıldız çiçeği zakkum zambak zencefil zerdali zerdeçal zeytin zerrin""".replace(" ünlü", "")
ANIMAL_EN = """aardvark albatross alligator alpaca anaconda ant anteater antelope ape armadillo baboon badger barracuda bat bear beaver bee beetle bison blackbird boar bobcat buffalo bull butterfly buzzard calf camel canary capybara caribou carp cat caterpillar catfish chameleon cheetah chicken chimpanzee chinchilla chipmunk clam cobra cockatoo cockroach cod condor cougar cow coyote crab crane cricket crocodile crow cuckoo
deer dingo dinosaur dodo dog dolphin donkey dormouse dove dragonfly duck eagle earwig echidna eel elephant elk emu ermine falcon ferret finch firefly flamingo flea fly fox frog gazelle gecko gerbil gibbon giraffe gnat gnu goat goldfish goose gorilla grasshopper grouse guinea pig gull hamster hare hawk hedgehog hen heron herring hippo hippopotamus hornet horse hummingbird hyena ibex ibis iguana impala insect
jackal jackdaw jaguar jay jellyfish kangaroo kingfisher kite kitten kiwi koala komodo dragon krill lamb lark lemming lemur leopard lion lizard llama lobster locust louse lynx macaw magpie mammoth manatee mandrill mantis meerkat mink mole mongoose monkey moose mosquito moth mouse mule narwhal newt nightingale ocelot octopus okapi opossum orangutan orca ostrich otter owl ox oyster
panda panther parrot partridge peacock pelican penguin pheasant pig pigeon piranha platypus polar bear pony porcupine porpoise puffin puma puppy python quail rabbit raccoon ram rat rattlesnake raven reindeer rhinoceros rhino robin rooster salamander salmon sardine scorpion seahorse seal shark sheep shrew shrimp skunk sloth slug snail snake sparrow spider squid squirrel starfish starling stork swallow swan swordfish
tapir tarantula termite tiger toad tortoise trout tuna turkey turtle urchin viper vole vulture wallaby walrus warthog wasp weasel whale wildcat wolf wolverine wombat woodpecker worm wren yak yellowjacket zebra""".replace("\n", " ")
PLANT_EN = """acacia almond aloe anemone apple apricot artichoke ash asparagus aspen aubergine avocado azalea bamboo banana barley basil bay bean beech beet begonia birch blackberry blueberry bluebell bramble broccoli buttercup cabbage cactus camellia carnation carrot cauliflower cedar celery chard cherry chestnut chives chrysanthemum clover cocoa coconut coffee coriander corn cotton courgette cranberry crocus cucumber cypress
daffodil dahlia daisy dandelion date dill dogwood edelweiss elder elm eucalyptus fennel fern fig fir flax foxglove freesia fuchsia gardenia garlic geranium ginger ginseng gladiolus gorse grape grapefruit grass hawthorn hazel heather hemlock hemp hibiscus holly honeysuckle hops horseradish hyacinth hydrangea iris ivy jasmine juniper jute kale kiwi kumquat
larch laurel lavender leek lemon lentil lettuce lilac lily lime linden lotus magnolia mahogany maize mango maple marigold marjoram melon mimosa mint mistletoe moss mulberry mushroom mustard narcissus nasturtium nettle nutmeg oak oat oats okra oleander olive onion orange orchid oregano palm pansy papaya parsley parsnip pea peach peanut pear peony pepper petunia pine pineapple plum pomegranate poplar poppy potato primrose pumpkin
quince quinoa radish raspberry redwood reed rhubarb rice rose rosemary rowan rubber tree rye saffron sage seaweed sequoia sesame shallot snapdragon snowdrop soybean spinach spruce squash strawberry sugar cane sunflower sweet pea sycamore tarragon tea thistle thyme tobacco tomato tulip turmeric turnip umbrella plant upland cotton vanilla venus flytrap vine violet walnut watercress water lily watermelon wheat willow wisteria witch hazel yam yarrow yew yucca""".replace("\n", " ")
# Entries of two words above, so that they are not taken apart.
PAIRS = """çıngıraklı yılan|çoban köpeği|dağ keçisi|deniz atı|deniz kestanesi|deniz yıldızı|deve kuşu|dülger balığı|eşek arısı|guguk kuşu|gümüş balığı|ipek böceği|japon balığı|kaya balığı|köpek balığı|mersin balığı|muhabbet kuşu|mürekkep balığı|pisi balığı|ren geyiği|ringa balığı|som balığı|su aygırı|su samuru|tavus kuşu|tembel hayvan|ton balığı|turna balığı|uğur böceği|uyuz böceği|yaban arısı|yaban domuzu|yaban keçisi|yaban ördeği|yayın balığı|yılan balığı|yunus balığı|cırcır böceği|ateş böceği|arı kuşu|üzüm güvesi|acı biber|ayrık otu|cam güzeli|çakır dikeni|çuha çiçeği|çörek otu|dağ çileği|deve dikeni|eğrelti otu|frenk üzümü|hindistan cevizi|ısırgan otu|japon gülü|karabaş otu|kaynana dili|küpe çiçeği|ökse otu|oya ağacı|salkım söğüt|süpürge otu|şeker kamışı|şeker pancarı|şerbetçi otu|venüs çiçeği|yaban mersini|yer elması|yer fıstığı|yılan yastığı|yıldız çiçeği|guinea pig|komodo dragon|polar bear|rubber tree|sugar cane|sweet pea|umbrella plant|upland cotton|venus flytrap|water lily|witch hazel""".split("|")



def lower(w, lang):
    """As `fold` in chat.ts: lower case by the language's rules, and no accents but the letters Turkish has itself."""
    w = (w.replace("I", "ı").replace("İ", "i") if lang == "tr" else w).lower().translate(str.maketrans({"ø": "o", "ł": "l", "æ": "ae", "ß": "ss", "ð": "d", "’": "'"}))
    return "".join(c if lang == "tr" and c in "çğıöşü" else unicodedata.normalize("NFD", c)[0] for c in unicodedata.normalize("NFC", w)).strip()


OK = re.compile(r"^[a-zçğıöşü' .-]{2,24}$")


def split(text):
    for i, p in enumerate(PAIRS):
        text = re.sub(rf"(?<!\S){p}(?!\S)", f"@{i}@", text)
    return {PAIRS[int(w.strip("@"))] if w.startswith("@") else w for w in text.split()}


def get(name, url, data=None):
    p = HERE / name
    if not p.exists():
        HERE.mkdir(parents=True, exist_ok=True)
        req = urllib.request.Request(url, data=data, headers={"User-Agent": "word-list-builder/1.0", "Accept": "application/sparql-results+json"} if data else {})
        p.write_bytes(urllib.request.urlopen(req, timeout=90).read())
        time.sleep(1)
    return p.read_text("utf8")


def ask(name):
    rows = json.loads(get(f"wd-{name}.json", "https://query.wikidata.org/sparql", urllib.parse.urlencode({"query": ASK[name], "format": "json"}).encode()))["results"]["bindings"]
    return [{k: v["value"] for k, v in r.items()} for r in rows]


tidy = lambda w: re.sub(r" (Province|District|ili|ilçesi)$|\s*\(.*\)|,.*|'nun$| district$", "", w, flags=re.I).strip()
city = {"tr": set(), "en": set()}
for r in ask("cities") + ask("türkiye"):
    for lang in ("tr", "en"):
        # A city without a Turkish name of its own is called the same.
        w = r.get(lang) or r.get("en")
        if w:
            city[lang].add(lower(tidy(w), lang))
given = {lower(r["en"], "en") for r in ask("names")}
people = {lower(line.split("[")[0].strip(), "tr") for line in get("person-names.dict", ZEMBEREK + "person-names.dict").splitlines() if line.strip() and not line.startswith("#")}
book = {
    "tr": {"name": people | set(NAME_TR.split()) | {lower(r["en"], "tr") for r in ask("names")}, "city": city["tr"], "animal": split(" ".join(ANIMAL_TR.split())), "plant": split(" ".join(PLANT_TR.split()))},
    "en": {"name": given, "city": city["en"], "animal": split(ANIMAL_EN), "plant": split(PLANT_EN)},
}
lines = []
for lang, columns in book.items():
    lines.append(f"  {lang}: {{")
    for column, all_ in columns.items():
        good = sorted(w for w in all_ if OK.match(w))
        print(lang, column, len(good))
        lines.append(f"    {column}: {json.dumps('|'.join(good), ensure_ascii=False)},")
    lines.append("  },")
OUT.write_text(
    "// Generated by tools/games/words/places.py: run that file. Zemberek-NLP (Apache 2.0), Wikidata (CC0), and lists of our own (ASSET_CREDITS.md).\n"
    "// Server only (docs/CHAT-GAMES.md): what counts as a name, a city, an animal or a plant when nobody sits together to judge it. Lower case, divided by |.\n"
    "export const ATLAS: Readonly<Record<'tr' | 'en', Readonly<Record<'name' | 'city' | 'animal' | 'plant', string>>>> = {\n" + "\n".join(lines) + "\n};\n", "utf8")
print(round(OUT.stat().st_size / 1024), "KiB")
