/** The words of "Çiz ve Tahmin Et": Turkish, English, how hard (1..3), and the drawing category when the computer knows it. Pure data. */
export interface Word { tr: string; en: string; level: 1 | 2 | 3; art?: string }

const LIST = `
uçak|airplane|1|airplane
çalar saat|alarm clock|2|alarm clock
melek|angel|2|angel
karınca|ant|2|ant
elma|apple|1|apple
balta|axe|2|axe
sırt çantası|backpack|2|backpack
muz|banana|1|banana
sepet|basket|2|basket
yarasa|bat|2|bat
küvet|bathtub|2|bathtub
ayı|bear|2|bear
yatak|bed|1|bed
arı|bee|2|bee
bisiklet|bicycle|1|bicycle
dürbün|binoculars|3|binoculars
kuş|bird|1|bird
doğum günü pastası|birthday cake|2|birthday cake
kitap|book|1|book
papyon|bow tie|2|bowtie
ekmek|bread|2|bread
köprü|bridge|2|bridge
brokoli|broccoli|2|broccoli
süpürge|broom|2|broom
kova|bucket|2|bucket
otobüs|bus|1|bus
kelebek|butterfly|1|butterfly
kaktüs|cactus|1|cactus
takvim|calendar|3|calendar
deve|camel|2|camel
kamera|camera|2|camera
kamp ateşi|campfire|2|campfire
mum|candle|1|candle
top arabası|cannon|3|cannon
araba|car|1|car
havuç|carrot|1|carrot
kale|castle|2|castle
kedi|cat|1|cat
sandalye|chair|1|chair
kilise|church|2|church
bulut|cloud|1|cloud
fincan|cup|1|cup
pusula|compass|3|compass
bilgisayar|computer|1|computer
kurabiye|cookie|2|cookie
kanepe|couch|2|couch
inek|cow|2|cow
yengeç|crab|2|crab
timsah|crocodile|2|crocodile
taç|crown|1|crown
elmas|diamond|1|diamond
köpek|dog|1|dog
yunus|dolphin|2|dolphin
kapı|door|1|door
davul|drums|2|drums
ördek|duck|2|duck
halter|dumbbell|3|dumbbell
kulak|ear|1|ear
fil|elephant|1|elephant
zarf|envelope|1|envelope
göz|eye|1|eye
gözlük|glasses|1|eyeglasses
vantilatör|fan|2|fan
tüy|feather|2|feather
şömine|fireplace|3|fireplace
itfaiye arabası|fire truck|3|firetruck
balık|fish|1|fish
flamingo|flamingo|2|flamingo
el feneri|flashlight|3|flashlight
çiçek|flower|1|flower
uçan daire|flying saucer|2|flying saucer
çatal|fork|1|fork
kurbağa|frog|2|frog
tava|frying pan|2|frying pan
zürafa|giraffe|1|giraffe
üzüm|grapes|1|grapes
gitar|guitar|1|guitar
hamburger|hamburger|1|hamburger
çekiç|hammer|2|hammer
el|hand|1|hand
arp|harp|3|harp
şapka|hat|1|hat
kulaklık|headphones|2|headphones
kirpi|hedgehog|2|hedgehog
helikopter|helicopter|2|helicopter
at|horse|2|horse
sıcak hava balonu|hot air balloon|2|hot air balloon
kum saati|hourglass|2|hourglass
ev|house|1|house
dondurma|ice cream|1|ice cream
kanguru|kangaroo|2|kangaroo
anahtar|key|1|key
bıçak|knife|1|knife
merdiven|ladder|1|ladder
yaprak|leaf|1|leaf
ampul|light bulb|1|light bulb
deniz feneri|lighthouse|2|lighthouse
şimşek|lightning|1|lightning
aslan|lion|1|lion
ruj|lipstick|2|lipstick
istakoz|lobster|3|lobster
lolipop|lollipop|1|lollipop
megafon|megaphone|3|megaphone
deniz kızı|mermaid|2|mermaid
mikrofon|microphone|2|microphone
maymun|monkey|2|monkey
ay|moon|1|moon
sivrisinek|mosquito|3|mosquito
motosiklet|motorbike|2|motorbike
dağ|mountain|1|mountain
fare|mouse|2|mouse
bıyık|moustache|1|moustache
mantar|mushroom|1|mushroom
kolye|necklace|2|necklace
ahtapot|octopus|1|octopus
soğan|onion|2|onion
baykuş|owl|2|owl
palmiye|palm tree|1|palm tree
panda|panda|2|panda
paraşüt|parachute|2|parachute
papağan|parrot|2|parrot
armut|pear|1|pear
kurşun kalem|pencil|1|pencil
penguen|penguin|1|penguin
piyano|piano|2|piano
domuz|pig|1|pig
ananas|pineapple|1|pineapple
pizza|pizza|1|pizza
polis arabası|police car|2|police car
patates|potato|3|potato
tavşan|rabbit|1|rabbit
radyo|radio|3|radio
yağmur|rain|1|rain
gökkuşağı|rainbow|1|rainbow
gergedan|rhinoceros|2|rhinoceros
lunapark treni|roller coaster|3|roller coaster
yelkenli|sailboat|1|sailboat
testere|saw|2|saw
saksafon|saxophone|3|saxophone
makas|scissors|1|scissors
akrep|scorpion|2|scorpion
tornavida|screwdriver|3|screwdriver
tahterevalli|seesaw|3|see saw
kaplumbağa|turtle|1|sea turtle
köpek balığı|shark|2|shark
koyun|sheep|2|sheep
ayakkabı|shoe|1|shoe
kürek|shovel|2|shovel
kaykay|skateboard|1|skateboard
kafatası|skull|2|skull
gökdelen|skyscraper|2|skyscraper
salyangoz|snail|1|snail
yılan|snake|1|snake
kar tanesi|snowflake|1|snowflake
kardan adam|snowman|1|snowman
futbol topu|soccer ball|1|soccer ball
çorap|sock|1|sock
örümcek|spider|1|spider
kaşık|spoon|1|spoon
sincap|squirrel|2|squirrel
yıldız|star|1|star
trafik lambası|traffic light|1|traffic light
çilek|strawberry|1|strawberry
denizaltı|submarine|2|submarine
bavul|suitcase|2|suitcase
güneş|sun|1|sun
kuğu|swan|2|swan
salıncak|swing|2|swing set
kılıç|sword|1|sword
şırınga|syringe|3|syringe
masa|table|1|table
çaydanlık|teapot|2|teapot
oyuncak ayı|teddy bear|2|teddy-bear
telefon|telephone|1|telephone
televizyon|television|1|television
çadır|tent|1|tent
Eyfel Kulesi|Eiffel Tower|1|The Eiffel Tower
kaplan|tiger|2|tiger
diş|tooth|1|tooth
diş fırçası|toothbrush|1|toothbrush
hortum|tornado|2|tornado
traktör|tractor|2|tractor
tren|train|1|train
ağaç|tree|1|tree
kamyon|truck|2|truck
trompet|trumpet|2|trumpet
şemsiye|umbrella|1|umbrella
vazo|vase|2|vase
keman|violin|2|violin
çamaşır makinesi|washing machine|2|washing machine
karpuz|watermelon|1|watermelon
balina|whale|1|whale
yel değirmeni|windmill|2|windmill
kol saati|wristwatch|1|wristwatch
zebra|zebra|2|zebra
astronot|astronaut|2|
roket|rocket|1|
robot|robot|1|
korsan|pirate|2|
hazine sandığı|treasure chest|2|
hazine haritası|treasure map|3|
kral|king|2|
cadı|witch|2|
hayalet|ghost|1|
vampir|vampire|2|
ejderha|dragon|2|
tek boynuzlu at|unicorn|2|
dinozor|dinosaur|2|
mumya|mummy|3|
piramit|pyramid|1|
volkan|volcano|2|
ada|island|1|
çöl|desert|3|
şelale|waterfall|2|
orman|forest|2|
gölge|shadow|3|
yansıma|reflection|3|
yer çekimi|gravity|3|
rüzgâr|wind|3|
gece|night|2|
sabah|morning|3|
kış|winter|2|
yaz tatili|summer holiday|3|
piknik|picnic|3|
düğün|wedding|3|
futbolcu|footballer|2|
kaleci|goalkeeper|3|
hakem|referee|3|
basketbol|basketball|1|
yüzücü|swimmer|2|
balıkçı|fisherman|2|
aşçı|cook|2|
doktor|doctor|2|
öğretmen|teacher|3|
itfaiyeci|firefighter|3|
berber|barber|3|
postacı|postman|3|
çiftçi|farmer|3|
dedektif|detective|3|
sihirbaz|magician|2|
palyaço|clown|2|
dansçı|dancer|2|
bebek|baby|2|
dede|grandfather|3|
ikizler|twins|3|
kalp|heart|1|
gülen yüz|smiley face|1|
kum kalesi|sandcastle|2|
simit|sesame ring|2|
çay bardağı|tea glass|2|
kebap|kebab|3|
baklava|baklava|3|
yumurta|egg|1|
peynir|cheese|2|
patlamış mısır|popcorn|2|
makarna|pasta|3|
sosis|sausage|2|
limon|lemon|2|
kiraz|cherry|1|
patlıcan|aubergine|2|
buzdolabı|fridge|2|
ütü|iron|3|
ayna|mirror|2|
perde|curtain|3|
halı|carpet|3|
yastık|pillow|2|
battaniye|blanket|3|
sabun|soap|3|
duş|shower|2|
musluk|tap|2|
kilit|lock|2|
zincir|chain|2|
çivi|nail|2|
mıknatıs|magnet|2|
pil|battery|2|
kumanda|remote control|2|
çöp kutusu|bin|2|
hediye|present|1|
balon|balloon|1|
uçurtma|kite|1|
satranç|chess|2|
yapboz|puzzle|2|
zar|dice|1|
oyun kolu|gamepad|2|
bayrak|flag|1|
madalya|medal|2|
kupa|trophy|2|
köy|village|3|
havaalanı|airport|3|
hastane|hospital|2|
okul|school|2|
cami|mosque|2|
stadyum|stadium|3|
tünel|tunnel|2|
otoyol|motorway|3|
ceza|penalty|3|
rüya|dream|3|
düşünce|thought|3|
kahkaha|laughter|3|
gözyaşı|tear|2|
uyku|sleep|2|
diş ağrısı|toothache|3|
alarm|alarm|3|
patlama|explosion|3|
kovboy|cowboy|2|
kılıç balığı|swordfish|3|
deniz atı|seahorse|2|
denizanası|jellyfish|2|
deniz yıldızı|starfish|1|
tavuk|chicken|2|
horoz|rooster|3|
kurt|wolf|3|
tilki|fox|2|
geyik|deer|2|
hamsi|anchovy|3|
uğur böceği|ladybird|2|
tırtıl|caterpillar|1|
örümcek ağı|spider web|1|
mızrak|spear|3|
kalkan|shield|2|
ok ve yay|bow and arrow|2|
mancınık|catapult|3|
bomba|bomb|1|
boğaz köprüsü|suspension bridge|3|
vapur|ferry|2|
tramvay|tram|3|
teleferik|cable car|3|
kepçe|digger|3|
ambulans|ambulance|2|
taksi|taxi|2|
kask|helmet|2|
eldiven|glove|2|
atkı|scarf|2|
çizme|boot|2|
etek|skirt|2|
pantolon|trousers|2|
düğme|button|2|
iğne iplik|needle and thread|3|
fotoğraf|photograph|3|
gazete|newspaper|3|
mektup|letter|3|
defter|notebook|3|
cetvel|ruler|2|
silgi|eraser|3|
boya fırçası|paintbrush|2|
teleskop|telescope|3|
mikroskop|microscope|3|
gezegen|planet|2|
kuyruklu yıldız|comet|3|
uydu|satellite|3|
uzaylı|alien|1|
`;

export const WORDS: readonly Word[] = LIST.trim().split('\n').map((line) => {
  const [tr, en, level, art] = line.split('|');
  return { tr: tr!, en: en!, level: Number(level) as 1 | 2 | 3, ...(art ? { art } : {}) };
});
