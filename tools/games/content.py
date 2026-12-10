"""Builds supabase/migrations/20260901000001_games_content.sql (trivia questions + word game dictionary).

The questions and words were written for SocialHub (no third-party source, nothing to license). To add content, edit the lists
below and re-run `python3 tools/games/content.py`; the migration is idempotent (`on conflict do nothing`), so a later migration
with new rows can reuse the same INSERT shape.
"""
import pathlib

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / "supabase" / "migrations" / "20260901000001_games_content.sql"

# (category, tr question, en question, tr choices, en choices, answer index)
Q = [
  ("general", "Türkiye'nin başkenti neresidir?", "What is the capital of Türkiye?", ["İstanbul", "Ankara", "İzmir", "Bursa"], ["Istanbul", "Ankara", "Izmir", "Bursa"], 1),
  ("general", "Bir yılda kaç ay vardır?", "How many months are there in a year?", ["10", "11", "12", "13"], ["10", "11", "12", "13"], 2),
  ("general", "Bir haftada kaç gün vardır?", "How many days are there in a week?", ["7", "5", "6", "8"], ["7", "5", "6", "8"], 0),
  ("general", "Hangi hayvan \"çölün gemisi\" olarak bilinir?", "Which animal is known as the \"ship of the desert\"?", ["At", "Deve", "Fil", "Zürafa"], ["Horse", "Camel", "Elephant", "Giraffe"], 1),
  ("general", "Bir düzinede kaç tane vardır?", "How many are there in a dozen?", ["6", "10", "24", "12"], ["6", "10", "24", "12"], 3),
  ("general", "Trafik ışığında hangi renk \"dur\" anlamına gelir?", "Which traffic light colour means \"stop\"?", ["Yeşil", "Sarı", "Kırmızı", "Mavi"], ["Green", "Yellow", "Red", "Blue"], 2),
  ("general", "Bir saatte kaç dakika vardır?", "How many minutes are there in an hour?", ["30", "60", "90", "100"], ["30", "60", "90", "100"], 1),
  ("general", "Gökkuşağında geleneksel olarak kaç renk sayılır?", "How many colours are traditionally counted in a rainbow?", ["5", "6", "8", "7"], ["5", "6", "8", "7"], 3),
  ("general", "Hangisi bir meyvedir?", "Which of these is a fruit?", ["Havuç", "Elma", "Patates", "Soğan"], ["Carrot", "Apple", "Potato", "Onion"], 1),

  ("science", "Suyun kimyasal formülü nedir?", "What is the chemical formula of water?", ["CO2", "H2O", "O2", "NaCl"], ["CO2", "H2O", "O2", "NaCl"], 1),
  ("science", "Hangi gezegen \"Kızıl Gezegen\" olarak bilinir?", "Which planet is known as the \"Red Planet\"?", ["Jüpiter", "Venüs", "Mars", "Satürn"], ["Jupiter", "Venus", "Mars", "Saturn"], 2),
  ("science", "Güneş Sistemi'nin en büyük gezegeni hangisidir?", "Which is the largest planet in the Solar System?", ["Satürn", "Jüpiter", "Neptün", "Dünya"], ["Saturn", "Jupiter", "Neptune", "Earth"], 1),
  ("science", "Su, deniz seviyesinde kaç santigrat derecede kaynar?", "At sea level, water boils at how many degrees Celsius?", ["100", "90", "80", "120"], ["100", "90", "80", "120"], 0),
  ("science", "İnsan vücudunun en büyük organı hangisidir?", "What is the largest organ of the human body?", ["Karaciğer", "Beyin", "Deri", "Akciğer"], ["Liver", "Brain", "Skin", "Lungs"], 2),
  ("science", "Bitkiler fotosentez için havadan hangi gazı alır?", "Which gas do plants take from the air for photosynthesis?", ["Oksijen", "Karbondioksit", "Azot", "Helyum"], ["Oxygen", "Carbon dioxide", "Nitrogen", "Helium"], 1),
  ("science", "Altının kimyasal sembolü nedir?", "What is the chemical symbol of gold?", ["Ag", "Au", "Al", "Fe"], ["Ag", "Au", "Al", "Fe"], 1),
  ("science", "Dünya'ya en yakın yıldız hangisidir?", "Which star is closest to Earth?", ["Kutup Yıldızı", "Sirius", "Vega", "Güneş"], ["Polaris", "Sirius", "Vega", "The Sun"], 3),
  ("science", "Işığın boşluktaki hızına en yakın değer hangisidir?", "Which value is closest to the speed of light in a vacuum?", ["300.000 km/sn", "30.000 km/sn", "3.000 km/sn", "3.000.000 km/sn"], ["300,000 km/s", "30,000 km/s", "3,000 km/s", "3,000,000 km/s"], 0),

  ("technology", "\"WWW\" kısaltması neyi ifade eder?", "What does \"WWW\" stand for?", ["World Wide Web", "Web World Wide", "Wide World Web", "World Web Wide"], ["World Wide Web", "Web World Wide", "Wide World Web", "World Web Wide"], 0),
  ("technology", "Bilgisayarlarda \"CPU\" ne anlama gelir?", "What does \"CPU\" mean in computers?", ["Bilgisayar Güç Ünitesi", "Merkezi Program Ünitesi", "Merkezi İşlem Birimi", "Kontrol İşlem Ünitesi"], ["Computer Power Unit", "Central Program Unit", "Central Processing Unit", "Control Processing Unit"], 2),
  ("technology", "1 bayt kaç bitten oluşur?", "How many bits make one byte?", ["4", "8", "16", "32"], ["4", "8", "16", "32"], 1),
  ("technology", "İkili (binary) sayı sisteminde hangi rakamlar kullanılır?", "Which digits does the binary number system use?", ["1 ve 2", "0 ile 9 arası", "0 ve 1", "0 ile 7 arası"], ["1 and 2", "0 to 9", "0 and 1", "0 to 7"], 2),
  ("technology", "HTML en çok ne için kullanılır?", "What is HTML mainly used for?", ["Web sayfalarının yapısı", "Veritabanı", "Görüntü sıkıştırma", "Ses kaydı"], ["Structuring web pages", "Databases", "Image compression", "Sound recording"], 0),
  ("technology", "iPhone'u hangi şirket üretir?", "Which company makes the iPhone?", ["Samsung", "Apple", "Nokia", "Sony"], ["Samsung", "Apple", "Nokia", "Sony"], 1),
  ("technology", "Wi-Fi ne için kullanılır?", "What is Wi-Fi used for?", ["Pil şarjı", "Kablosuz ağ bağlantısı", "Ekran parlaklığı", "Ses yükseltme"], ["Charging batteries", "Wireless network connection", "Screen brightness", "Amplifying sound"], 1),
  ("technology", "İlk genel amaçlı elektronik bilgisayarlardan ENIAC hangi ülkede yapıldı?", "In which country was ENIAC, one of the first general-purpose electronic computers, built?", ["ABD", "İngiltere", "Almanya", "Japonya"], ["USA", "United Kingdom", "Germany", "Japan"], 0),
  ("technology", "Bir kilobayt yaklaşık kaç bayttır?", "Roughly how many bytes is one kilobyte?", ["10", "100", "1.000", "1.000.000"], ["10", "100", "1,000", "1,000,000"], 2),

  ("history", "İstanbul hangi yıl fethedildi?", "In which year was Istanbul conquered by the Ottomans?", ["1453", "1071", "1299", "1923"], ["1453", "1071", "1299", "1923"], 0),
  ("history", "Türkiye Cumhuriyeti hangi yıl ilan edildi?", "In which year was the Republic of Türkiye proclaimed?", ["1920", "1923", "1938", "1919"], ["1920", "1923", "1938", "1919"], 1),
  ("history", "Malazgirt Meydan Muharebesi hangi yıl yapıldı?", "In which year was the Battle of Manzikert fought?", ["1176", "1071", "1243", "1453"], ["1176", "1071", "1243", "1453"], 1),
  ("history", "Giza piramitleri hangi ülkededir?", "In which country are the Pyramids of Giza?", ["Meksika", "Mısır", "Peru", "Irak"], ["Mexico", "Egypt", "Peru", "Iraq"], 1),
  ("history", "1492'de Amerika kıtasına ulaşan denizci kimdir?", "Which navigator reached the Americas in 1492?", ["Vasco da Gama", "Kristof Kolomb", "Macellan", "James Cook"], ["Vasco da Gama", "Christopher Columbus", "Ferdinand Magellan", "James Cook"], 1),
  ("history", "Birinci Dünya Savaşı hangi yıl başladı?", "In which year did the First World War begin?", ["1914", "1918", "1939", "1905"], ["1914", "1918", "1939", "1905"], 0),
  ("history", "Osmanlı Devleti'nin kurucusu kimdir?", "Who founded the Ottoman state?", ["Orhan Gazi", "Osman Gazi", "Fatih Sultan Mehmet", "Yavuz Sultan Selim"], ["Orhan Gazi", "Osman Gazi", "Mehmed the Conqueror", "Selim I"], 1),
  ("history", "Ay'a ayak basan ilk insan kimdir?", "Who was the first person to walk on the Moon?", ["Yuri Gagarin", "Neil Armstrong", "Buzz Aldrin", "John Glenn"], ["Yuri Gagarin", "Neil Armstrong", "Buzz Aldrin", "John Glenn"], 1),
  ("history", "Berlin Duvarı hangi yıl yıkıldı?", "In which year did the Berlin Wall fall?", ["1989", "1991", "1961", "1975"], ["1989", "1991", "1961", "1975"], 0),

  ("geography", "Dünyanın en büyük okyanusu hangisidir?", "Which is the largest ocean on Earth?", ["Atlas Okyanusu", "Hint Okyanusu", "Büyük Okyanus (Pasifik)", "Arktik Okyanusu"], ["Atlantic Ocean", "Indian Ocean", "Pacific Ocean", "Arctic Ocean"], 2),
  ("geography", "Türkiye'nin en yüksek dağı hangisidir?", "What is the highest mountain in Türkiye?", ["Erciyes", "Ağrı Dağı", "Uludağ", "Kaçkar"], ["Erciyes", "Mount Ararat", "Uludağ", "Kaçkar"], 1),
  ("geography", "Japonya'nın başkenti neresidir?", "What is the capital of Japan?", ["Kyoto", "Osaka", "Tokyo", "Seul"], ["Kyoto", "Osaka", "Tokyo", "Seoul"], 2),
  ("geography", "Nüfusu en kalabalık kıta hangisidir?", "Which continent has the largest population?", ["Afrika", "Asya", "Avrupa", "Güney Amerika"], ["Africa", "Asia", "Europe", "South America"], 1),
  ("geography", "Tamamı Türkiye sınırları içinde olan en uzun nehir hangisidir?", "Which is the longest river entirely within Türkiye?", ["Fırat", "Sakarya", "Kızılırmak", "Dicle"], ["Euphrates", "Sakarya", "Kızılırmak", "Tigris"], 2),
  ("geography", "Avustralya'nın başkenti neresidir?", "What is the capital of Australia?", ["Kanberra", "Sidney", "Melbourne", "Perth"], ["Canberra", "Sydney", "Melbourne", "Perth"], 0),
  ("geography", "Dünyanın en büyük sıcak çölü hangisidir?", "What is the largest hot desert in the world?", ["Gobi", "Sahra", "Kalahari", "Atacama"], ["Gobi", "Sahara", "Kalahari", "Atacama"], 1),
  ("geography", "Hangi ülkenin hem Avrupa'da hem Asya'da toprakları vardır?", "Which country has land in both Europe and Asia?", ["İspanya", "Türkiye", "İtalya", "Mısır"], ["Spain", "Türkiye", "Italy", "Egypt"], 1),
  ("geography", "Kanada'nın başkenti neresidir?", "What is the capital of Canada?", ["Toronto", "Vancouver", "Ottawa", "Montreal"], ["Toronto", "Vancouver", "Ottawa", "Montreal"], 2),

  ("sports", "Bir futbol takımı sahada kaç oyuncuyla oynar?", "How many players does a football team have on the pitch?", ["9", "10", "11", "12"], ["9", "10", "11", "12"], 2),
  ("sports", "Olimpiyat bayrağında kaç halka vardır?", "How many rings are on the Olympic flag?", ["4", "5", "6", "7"], ["4", "5", "6", "7"], 1),
  ("sports", "Basketbolda üç sayı çizgisinin dışından atılan başarılı atış kaç sayıdır?", "In basketball, how many points is a basket from beyond the three-point line?", ["1", "2", "3", "4"], ["1", "2", "3", "4"], 2),
  ("sports", "Tenis skorunda sıfır puana ne denir?", "In tennis scoring, what is a score of zero called?", ["Love", "Deuce", "Ace", "Let"], ["Love", "Deuce", "Ace", "Let"], 0),
  ("sports", "Voleybolda bir takım sahada kaç oyuncuyla oynar?", "How many players does a volleyball team have on the court?", ["5", "6", "7", "8"], ["5", "6", "7", "8"], 1),
  ("sports", "Maraton koşusu yaklaşık kaç kilometredir?", "Roughly how many kilometres is a marathon?", ["21", "42", "50", "35"], ["21", "42", "50", "35"], 1),
  ("sports", "Satranç tahtasında kaç kare vardır?", "How many squares are on a chessboard?", ["32", "48", "64", "81"], ["32", "48", "64", "81"], 2),
  ("sports", "Yaz Olimpiyat Oyunları kaç yılda bir düzenlenir?", "How often are the Summer Olympic Games held?", ["4 yılda bir", "2 yılda bir", "5 yılda bir", "3 yılda bir"], ["Every 4 years", "Every 2 years", "Every 5 years", "Every 3 years"], 0),

  ("cinema", "Oscar ödülleri hangi ülkede verilir?", "In which country are the Academy Awards (Oscars) presented?", ["ABD", "Fransa", "İngiltere", "İtalya"], ["USA", "France", "United Kingdom", "Italy"], 0),
  ("cinema", "Cannes Film Festivali hangi ülkede yapılır?", "In which country is the Cannes Film Festival held?", ["İtalya", "Fransa", "İspanya", "Almanya"], ["Italy", "France", "Spain", "Germany"], 1),
  ("cinema", "1997 yapımı \"Titanik\" filminin yönetmeni kimdir?", "Who directed the 1997 film \"Titanic\"?", ["Steven Spielberg", "James Cameron", "Christopher Nolan", "Ridley Scott"], ["Steven Spielberg", "James Cameron", "Christopher Nolan", "Ridley Scott"], 1),
  ("cinema", "Sessiz sinemada \"Şarlo\" karakterini canlandıran oyuncu kimdir?", "Which silent-film actor played \"The Tramp\"?", ["Charlie Chaplin", "Buster Keaton", "Harold Lloyd", "Stan Laurel"], ["Charlie Chaplin", "Buster Keaton", "Harold Lloyd", "Stan Laurel"], 0),
  ("cinema", "Altın Portakal Film Festivali hangi şehirde yapılır?", "In which city is the Golden Orange Film Festival held?", ["İstanbul", "Antalya", "Ankara", "İzmir"], ["Istanbul", "Antalya", "Ankara", "Izmir"], 1),
  ("cinema", "\"Yıldız Savaşları\" serisini yaratan kimdir?", "Who created the \"Star Wars\" series?", ["George Lucas", "Steven Spielberg", "J. J. Abrams", "James Cameron"], ["George Lucas", "Steven Spielberg", "J. J. Abrams", "James Cameron"], 0),
  ("cinema", "Animasyon karakterlerine sesini veren kişiye ne denir?", "What do you call a person who gives their voice to an animated character?", ["Kaskadör", "Senarist", "Seslendirme sanatçısı", "Kurgucu"], ["Stunt performer", "Screenwriter", "Voice actor", "Film editor"], 2),
  ("cinema", "Berlin Film Festivali'nin büyük ödülü hangisidir?", "What is the top prize of the Berlin International Film Festival?", ["Altın Aslan", "Altın Ayı", "Altın Palmiye", "Altın Küre"], ["Golden Lion", "Golden Bear", "Palme d'Or", "Golden Globe"], 1),

  ("music", "Standart bir piyanoda kaç tuş vardır?", "How many keys does a standard piano have?", ["76", "88", "96", "100"], ["76", "88", "96", "100"], 1),
  ("music", "\"Ay Işığı Sonatı\"nın bestecisi kimdir?", "Who composed the \"Moonlight Sonata\"?", ["Mozart", "Beethoven", "Bach", "Chopin"], ["Mozart", "Beethoven", "Bach", "Chopin"], 1),
  ("music", "Standart bir gitarda kaç tel vardır?", "How many strings does a standard guitar have?", ["4", "5", "6", "7"], ["4", "5", "6", "7"], 2),
  ("music", "Do, re, mi... diye sayılan dizide kaç temel nota vardır?", "How many basic notes are in the do, re, mi... scale?", ["7", "5", "8", "6"], ["7", "5", "8", "6"], 0),
  ("music", "Bağlama hangi çalgı ailesindendir?", "Which instrument family does the bağlama belong to?", ["Telli", "Üflemeli", "Vurmalı", "Tuşlu"], ["String", "Wind", "Percussion", "Keyboard"], 0),
  ("music", "\"Türk Marşı\" (Rondo Alla Turca) kimin eseridir?", "Who composed the \"Turkish March\" (Rondo Alla Turca)?", ["Mozart", "Beethoven", "Vivaldi", "Haydn"], ["Mozart", "Beethoven", "Vivaldi", "Haydn"], 0),
  ("music", "Bir orkestrayı yöneten kişiye ne denir?", "What is the person who leads an orchestra called?", ["Solist", "Şef", "Besteci", "Korist"], ["Soloist", "Conductor", "Composer", "Chorister"], 1),
  ("music", "Davul hangi çalgı ailesindendir?", "Which instrument family does the drum belong to?", ["Telli", "Üflemeli", "Vurmalı", "Tuşlu"], ["String", "Wind", "Percussion", "Keyboard"], 2),

  ("art", "\"Mona Lisa\" tablosunu kim yaptı?", "Who painted the \"Mona Lisa\"?", ["Michelangelo", "Leonardo da Vinci", "Rafael", "Rembrandt"], ["Michelangelo", "Leonardo da Vinci", "Raphael", "Rembrandt"], 1),
  ("art", "\"Yıldızlı Gece\" tablosu hangi ressamındır?", "Who painted \"The Starry Night\"?", ["Vincent van Gogh", "Pablo Picasso", "Claude Monet", "Salvador Dalí"], ["Vincent van Gogh", "Pablo Picasso", "Claude Monet", "Salvador Dalí"], 0),
  ("art", "\"Mona Lisa\" hangi müzede sergilenir?", "In which museum is the \"Mona Lisa\" displayed?", ["Prado", "Uffizi", "Louvre", "British Museum"], ["Prado", "Uffizi", "Louvre", "British Museum"], 2),
  ("art", "Geleneksel boya teorisinde hangisi ana renk değildir?", "In traditional colour theory, which is not a primary colour?", ["Kırmızı", "Sarı", "Mavi", "Yeşil"], ["Red", "Yellow", "Blue", "Green"], 3),
  ("art", "Osman Hamdi Bey'in en ünlü tablolarından biri hangisidir?", "Which is one of Osman Hamdi Bey's most famous paintings?", ["Kaplumbağa Terbiyecisi", "Çıplak Maja", "Çığlık", "İnci Küpeli Kız"], ["The Tortoise Trainer", "The Nude Maja", "The Scream", "Girl with a Pearl Earring"], 0),
  ("art", "Mimar Sinan'ın \"ustalık eserim\" dediği cami hangisidir?", "Which mosque did Mimar Sinan call his \"masterpiece\"?", ["Süleymaniye", "Selimiye", "Şehzade", "Sultanahmet"], ["Süleymaniye", "Selimiye", "Şehzade", "Sultan Ahmed"], 1),
  ("art", "\"Çığlık\" tablosunun ressamı kimdir?", "Who painted \"The Scream\"?", ["Edvard Munch", "Gustav Klimt", "Salvador Dalí", "Claude Monet"], ["Edvard Munch", "Gustav Klimt", "Salvador Dalí", "Claude Monet"], 0),
  ("art", "Kübizm akımının öncülerinden biri hangi ressamdır?", "Which painter was one of the pioneers of Cubism?", ["Claude Monet", "Pablo Picasso", "Rembrandt", "Caravaggio"], ["Claude Monet", "Pablo Picasso", "Rembrandt", "Caravaggio"], 1),

  ("entertainment", "Jokersiz bir iskambil destesinde kaç kart vardır?", "How many cards are in a standard deck without jokers?", ["48", "52", "54", "56"], ["48", "52", "54", "56"], 1),
  ("entertainment", "3x3 Rubik küpünün her yüzünde kaç kare vardır?", "How many squares are on each face of a 3x3 Rubik's Cube?", ["6", "8", "9", "12"], ["6", "8", "9", "12"], 2),
  ("entertainment", "Satrançta hangi taş yalnızca çapraz gider?", "In chess, which piece moves only diagonally?", ["Kale", "Fil", "At", "Vezir"], ["Rook", "Bishop", "Knight", "Queen"], 1),
  ("entertainment", "Geleneksel gölge oyununda Karagöz'ün yanındaki karakter kimdir?", "In traditional Turkish shadow theatre, who is Karagöz's partner?", ["Hacivat", "Nasreddin Hoca", "Keloğlan", "İbiş"], ["Hacivat", "Nasreddin Hodja", "Keloğlan", "İbiş"], 0),
  ("entertainment", "Nasreddin Hoca fıkralarında Hoca hangi hayvana biner?", "In the Nasreddin Hodja stories, which animal does the Hodja ride?", ["At", "Eşek", "Deve", "Katır"], ["Horse", "Donkey", "Camel", "Mule"], 1),
  ("entertainment", "Tavlada kaç zar kullanılır?", "How many dice are used in backgammon?", ["1", "2", "3", "4"], ["1", "2", "3", "4"], 1),
  ("entertainment", "Standart bir zarda karşılıklı yüzlerin toplamı kaçtır?", "On a standard die, what do opposite faces add up to?", ["6", "7", "8", "12"], ["6", "7", "8", "12"], 1),
  ("entertainment", "Standart (çift altılı) domino takımında kaç taş vardır?", "How many tiles are in a standard double-six domino set?", ["24", "28", "32", "36"], ["24", "28", "32", "36"], 1),
]

TR = """
ada ağaç akşam alan anahtar armut aslan ateş ayakkabı ayna ayva ağız akıl alev altın anne araba arı armağan asker aşk at ayı ayran
ağabey ahır ahşap akrep alfabe ambar ana anı ansiklopedi arkadaş arpa aşçı atlas avize avukat ayak ayçiçeği ahtapot ayakkabıcı
akvaryum albüm alışveriş ambulans ampul anı ardıç arena arşiv asansör aşure aydınlık
baba bahçe bal balık balkon bardak barış başak bayrak bebek beyin bilgisayar bina bisiklet biber bıçak boya bulut buz börek böcek
bilet bitki bilim boncuk bot buğday bulmaca burun buzdolabı bağ bakkal baraj basamak bavul bayram beşik beton bez bilezik
badem balina banyo battaniye bere berber bezelye bilye bisküvi boru bulaşık
cadde cam cami can cep cetvel ceviz ceket cüzdan civciv cevap ceylan cila cimri cin cumba ceza cömert cüce
çay çanta çatal çiçek çocuk çorba çorap çatı çam çarşı çekiç çilek çizme çöl çuval çarşaf çadır çark çeşme çit
çakıl çakmak çamur çaydanlık çene çeyrek çığ çınar çizgi çoban çöp çukur
dağ dal deniz defter deve dere dolap domates dünya düğme duvar dalga davul dergi dilek doktor dondurma durak duman düdük
dede dans dakika damla değirmen demir dil diş dizi doğa dost dut dükkan dümen dürbün düğün
ekmek el elma ev eşek etek eldiven ekran emek erik eşya evren ezgi ekin elbise enerji engel eğitim emlak ejderha
eczane elmas erkek esnaf etiket eviye
fare fener fidan fil fincan fırın fıstık futbol fındık fiyat fırça film fikir fiş form fotoğraf fasulye fener fıçı fok fren
gemi gece göl gök gözlük güneş gül gitar gazete güvercin gömlek göz gelin gölge gümüş gurur gezi gönül gökyüzü gazoz
geyik gidon gişe gofret gondol güz
hava halı harita hastane hediye horoz hamur havuç hayat haber hırka hece hız hikaye hindi hamak hamsi harf hasır helva
heykel hilal hokka huzur
ılık ırmak ısı ışık ıspanak ızgara ıhlamur ırk ıslık ıssız
ilaç iplik inek ipek irmik iskele istasyon iğne incir isim insan ilke ikiz iklim izin işçi iz ibrik ihtiyar iklim
jeton jilet jimnastik jüri jöle jaguar jandarma
kalem kapı kar kedi kitap kuş kum kalp kaşık kavun kiraz köpek köprü kutu kuzu kale kaya kafes kahve karınca kartal kelebek
kemer kılıç koltuk kova kurbağa kule kaplumbağa kazak kabak kanepe kavanoz kayık kazan keçi kese kestane kilim kirpi
köfte köy kulak kumru kuyu
lamba lale limon lokum lastik leylek lahana lise liman lira lokanta lüle
masa mektup meyve mum müzik makas mantar marul merdiven mısır mıknatıs mimar minder mutfak mevsim maymun mağara mendil
mercimek mermer meşe misket mozaik mürekkep
nane nar nehir not nokta nine nefes nesil neşe nöbet nişan nalbur nazar nohut
oda okul orman otobüs oyun oyuncak ok ordu ocak odun omuz otel oklava orkestra otlak oya
ödev ödül öğretmen ördek örnek örümcek öykü özlem öğrenci ömür önlük örgü
para pasta patates pencere peynir pil portakal pul pamuk papatya park pazar perde pide pijama pilav pirinç pabuç palamut
pancar panter paraşüt pekmez penguen pervane pusula
radyo resim renk rüzgar ressam robot roman ruh rakam reçel rehber raf rampa reçete rota rulo
saat sabun sandalye sepet su süt soba sokak sabah saksı salata sebze sinema simit soğan sözlük sincap sınav sahil saray
sarımsak sayfa semaver sigorta silgi sis solucan sucuk sürahi
şapka şehir şeker şemsiye şarkı şiir şimşek şişe şömine şelale şahin şalgam şato şeftali şerit şövalye
tabak tahta tarla tavuk tencere tepe top tuz tren tilki tavşan telefon terzi tohum tuğla turşu tüy tabela tablo takvim tarak
tava tekne terazi testere tırtıl tiyatro toprak tören
uçak uçurtma umut un uzay ufuk uyku ulus uçurum ucuz ustura
üzüm ülke ünlü ütü üniversite üye üstat
vazo vapur valiz vagon vatan veteriner vişne vida vadi vali vergi
yağmur yaprak yastık yatak yemek yıldız yol yumurta yüzük yazar yelek yoğurt yorgan yunus yüz yağ yaka yapboz yayla yelken
yengeç yonca yufka yumak
zaman zarf zeytin zil zincir zürafa zeka zemin zafer zebra zambak zar zeybek zımba zurna
"""

EN = """
apple arm art ant anchor angel animal answer apron arrow attic aunt autumn axe acorn actor adult advice airport album alarm
alley almond amber ankle apartment arch army atlas avenue award
baby ball bank bark basket bat beach bean bear bed bee bell bird boat book boot bottle box bread brick bridge brush bubble
bucket butter button badge bagel balloon banana barn bench blanket bowl
cake camel camera candle car carpet carrot castle cat chair cheese cherry chess chicken circle city clock cloud coat coffee
coin comb cookie corn cow crab crown cup cactus canoe cape cliff
daisy dance desert desk diamond dinner doctor dog doll dolphin donkey door dragon dream dress drum duck dust daughter deer
eagle ear earth egg elbow elephant engine envelope eye eraser evening echo energy engineer
face farm feather fence field finger fire fish flag flower fog foot forest fork fox frog fruit fountain friend
garden garlic gate ghost gift giraffe glass glove goat gold grape grass guitar game
hair hammer hand harbor hat heart helmet hill honey horse house hammock hedgehog
ice idea igloo island ink insect iron ivory
jacket jam jar jelly jewel juice jungle jeans
kangaroo kettle key king kitchen kite kitten knee knife koala
ladder lake lamp leaf lemon letter lion lizard lock lunch
magnet map market mask meadow milk mirror monkey moon mountain mouse music melon
nail napkin necklace needle nest net night nose notebook nut
oak ocean octopus office olive onion orange owl oven otter
paint palace pancake panda paper parrot peach pear pen pencil pepper piano pillow pizza planet plate pocket pumpkin puzzle
queen question quilt quiz
rabbit radio rain rainbow ring river road robot rock rocket rose ruler
salt sand school sea shell ship shoe snake snow sock spoon star stone sugar sun salad
table tail tea teacher tent tiger toast tomato tooth tower train tree truck turtle
umbrella uncle uniform unicorn universe
valley vase vegetable village violin volcano voice
wagon wall watch water whale wheel window wing wolf wood
xylophone
yacht yard yarn year yogurt yolk
zebra zero zipper zone zoo
"""


def q(s: str) -> str:
    return "'" + s.replace("'", "''") + "'"


def arr(xs):
    return "array[" + ", ".join(q(x) for x in xs) + "]"


def words(text: str):
    out = []
    for w in text.split():
        if w not in out:
            out.append(w)
    return out


def main():
    for row in Q:
        assert len(row[3]) == 4 and len(row[4]) == 4 and 0 <= row[5] <= 3, row
    tr, en = words(TR), words(EN)
    trok = set("abcçdefgğhıijklmnoöprsştuüvyz")
    for w in tr:
        assert set(w) <= trok and 2 <= len(w) <= 24, w
    for w in en:
        assert w.isascii() and w.isalpha() and w == w.lower(), w
    lines = [
        "-- Phase 7 game content: trivia questions (tr/en) and the word game dictionary. Generated by tools/games/content.py: edit that file.",
        "-- Written for SocialHub (no third-party content). Idempotent. Rollback: supabase/rollback/20260901000001_games_content.down.sql.",
        "",
        "insert into public.game_trivia_questions (category, question, choices, answer)",
        "select v.cat, jsonb_build_object('tr', v.qtr, 'en', v.qen),",
        "       (select jsonb_agg(jsonb_build_object('tr', u.t, 'en', u.e) order by u.n) from unnest(v.ctr, v.cen) with ordinality as u(t, e, n)),",
        "       v.ans",
        "from (values",
    ]
    vals = [f"  ({q(c)}, {q(a)}, {q(b)}, {arr(x)}, {arr(y)}, {n})" for c, a, b, x, y, n in Q]
    lines.append(",\n".join(vals))
    lines.append(") as v(cat, qtr, qen, ctr, cen, ans)")
    lines.append("on conflict (category, question) do nothing;")
    lines.append("")
    for lang, ws in (("tr", tr), ("en", en)):
        lines.append(f"insert into public.game_words (lang, word) select '{lang}', w from unnest(array[")
        chunk = []
        for i in range(0, len(ws), 12):
            chunk.append("  " + ", ".join(q(w) for w in ws[i:i + 12]))
        lines.append(",\n".join(chunk))
        lines.append("]) as w on conflict do nothing;")
        lines.append("")
    OUT.write_text("\n".join(lines))
    print(f"{len(Q)} questions, {len(tr)} tr words, {len(en)} en words -> {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
