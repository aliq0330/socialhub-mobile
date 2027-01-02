# Catpa: bütün bileşenler (2 Ocak 2027 dökümü)

Koddan çıkarılmış envanter; o günün fotoğrafıdır, kendiliğinden güncellenmez. "Var" = kodu yazılı ve sunucuya bağlı demektir; planlı bir telefon testi hiçbir bölümde yapılmadı (`docs/KNOWN_LIMITATIONS.md`).

Özet: 39 oyun, 39 mağaza, 616 mağaza görünümü ve 114 zafer şovu, 197 kıyafet ve saç (renkleriyle), 258 ev eşyası, 5 mekân.

## Bölümler

### Ana sayfa (var)
Uygulama sokağınla açılır: evin, arkadaşlarının evleri, altında akış. Kod: `core/screens, features/map/street`
- **Sokağım:** Kendi evim ve en çok sekiz arkadaşın evi · Kim çevrimiçi, kim bir mekânda, kim evinde · İçeri gir, kapı çal, yanına git düğmeleri · Açık temada gündüz, koyu temada gece
- **Bölümler:** İlk adımlar kartı (avatar, oyun, arkadaş) · Gönderi akışı · Yaklaşan etkinlikler · Oyun davetleri · Günlük ödül şeridi · Popüler oyunlar · Ziyarete açık evler
- **Üst çubuk:** Bildirim zili · Keşfet (pusula) · Oluştur (artı)

### Gönderiler (var)
Yazı, fotoğraf ve video paylaşımı. Kod: `features/social`
- **Yazma:** 2000 karaktere kadar yazı · En çok dört fotoğraf ya da bir video · Görünürlük: herkese açık, arkadaşlar, topluluk · Etiket (#) ve bahsetme (@)
- **Akış:** Hepsi, Arkadaşlar, Herkese açık, Topluluklar süzgeçleri · Çift dokunuşla beğeni ve kalp patlaması · Popüler etiketler ve etiket sayfası · Sohbete paylaşma
- **Gönderi sayfası:** Yorumlar: popüler, yeni, eski sıralama · Yorumlara yanıt ve beğeni · Yorum düzenleme ve silme · Tam ekran fotoğraf · Gönderi ya da yorumu şikâyet etme

### Profiller (var)
Kendi profilin ve başkalarının profil sayfası. Kod: `features/account`
- **Sayfa:** Fotoğraftan yapılan bulanık duvar · 3D avatar · Çerçeveli profil fotoğrafı · İsim, biyografi, rozet ve unvan · Üç sayılık şerit · Kişinin gönderileri · Ödül vitrini · Evime git ya da evini ziyaret et
- **Yan yana durma:** İki arkadaş birbirinin profilinde birlikte durur · İstek ve cevapla başlar, 200 bağ puanı ister · Arkadaş, nişanlı ve evli için ayrı duruş
- **Düzenleme:** Ad, kullanıcı adı, biyografi · Fotoğraf seçme ve kırpma · Kim görebilir ayarları

### Hesap ve ayarlar (var)
Giriş, kayıt, gizlilik ve uygulama ayarları. Kod: `features/account`
- **Giriş:** Karşılama ekranı · Kayıt, giriş, e-posta doğrulama · Şifremi unuttum ve yeni şifre · Demo modu
- **Ayarlar:** Tema: açık, koyu, sistem · Cam efekti · 11 dil (Türkçe, İngilizce, İspanyolca, Portekizce, Fransızca, Rusça, Arapça, Hintçe, Endonezce, Vietnamca, Tayca) · 3D grafik kalitesi · Bildirim tercihleri · Gizlilik · Anonim kullanım verisi
- **Diğer:** Hesabı silme · Kullanım şartları ve gizlilik metni (taslak)

### Arkadaşlar (var)
Kişi bulma, istek ve engelleme. Kod: `features/friends, games/engine/bond`
- **Parçalar:** Arkadaş bulma ve arama · İstek gönderme, kabul, ret · Arkadaş listesi ve çevrimiçi durumu · Engelleme
- **Bağ:** Birlikte oynanan maçlardan puan · Sekiz bağ seviyesi · İki kişinin ortak maç geçmişi

### Sohbet (var)
Birebir, grup ve topluluk kanalları aynı altyapıda. Kod: `features/chat`
- **Mesajlar:** Yazı, fotoğraf, kamera, dosya, ses kaydı, video · Konum, kişi kartı ve anket · 24 çıkartma, 15 tepki · Yanıt, düzenleme, silme, sabitleme, arama · Okundu bilgisi ve yazıyor göstergesi
- **Sohbet sayfası:** Kişisel zemin rengi ve desen · Paylaşılan medya, bağlantı ve dosyalar · Sessize alma, arşiv, okunmadı işareti · Sohbeti temizleme ve silme
- **Gruplar:** Grup kurma · Davet bağlantısı · Grup yönetimi
- **Sohbetin içinden:** 16 oyun · 7 hediye · Gönderi, etkinlik ve oyun sonucu kartları

### Topluluklar (var)
Kanalları ve gönderileri olan kalabalık gruplar. Kod: `features/communities`
- **Parçalar:** Topluluk kurma, arama, kategoriler · Açık, özel ya da yalnız davetle · Yazı, duyuru, etkinlik ve medya kanalları · Topluluk gönderileri
- **Yönetim:** Sahip, yönetici, moderatör, üye rolleri · Susturma, çıkarma, yasaklama · Katılma istekleri ve davetler
- **Eksik:** Sesli kanal yalnız görünür, ses yok

### Etkinlikler (var)
Etkinlik açma, katılma ve ajanda. Kod: `features/events`
- **Parçalar:** Keşfet: sekme, kategori, arama · Ajanda: gün, hafta, ay · Etkinlik açma ve düzenleme · Katılımcılar, bekleme listesi, davet · Roller: konuşmacı, DJ, moderatör, yardımcı

### Keşfet ve arama (var)
Her şeyi tek yerden bulma. Kod: `features/discovery`
- **Parçalar:** Mekânlar ve popüler etiketler · Kişi, topluluk, etkinlik ve mekânlarda tek arama

### Dünya haritası (var)
Adalar, mahalleler, arsalar ve evler üç boyutlu haritada. Kod: `features/map`
- **Harita:** Gündüz, akşam, gece ve hava durumu · Uzaklaş, yaklaş, döndür · Mekân listesi görünümü · Doldukça açılan yeni adalar
- **Mahalleler (ana ada):** Çınar Mahallesi · Tepe Evleri · Sahil Evleri · Zeytinlik Mahallesi · Yalı Boyu · Bulut Tepesi · Göl Evleri · Bahçeli Mahalle
- **Arsa ve bina:** Kişi başı bir arsa, ilki ücretsiz bölgeden alınabilir · Yedi kata kadar ortak apartman · Dış görünüşler: kendi evim, kır evi, villa, kuleli ev, ağaç ev, deniz feneri, kubbe, şato · Kapı çalma ve ziyaret

### Sesli sohbet (kısmen)
Oyunlarda, mekânlarda ve grupta konuşma. Kod: `features/voice`
- **Parçalar:** Oyun odalarında konuşma · Mekânlarda konuşma koltukları · Grupta uygulama boyunca süren ses · Herkes sessiz başlar
- **Sınır:** Expo Go içinde gizli; web sürümünde ve kendi derlememizde çalışır

### Görüntülü arama (yok (iskelet))
Yalnızca iskelet var. Kod: `features/video`
- **Durum:** Kodda arayüz tanımı var, çalışan bir arama yok

### Bildirimler (kısmen)
Uygulama içi zil ve telefona bildirim. Kod: `features/notifications`
- **Uygulama içinde:** Zil ve bildirim sayfası · Yeni gelen için üst şerit · Türlere göre açma kapama
- **Telefonda:** Kod hazır; Android için Firebase dosyası, iPhone için ücretli Apple hesabı gerekiyor · Expo Go içinde görünmez

### Ödüller ve ekonomi (var)
Seviye, jeton, görev ve hediyeler. Gerçek parayla satış yok. Kod: `features/rewards`
- **İlerleme:** Genel seviye ve her oyunun kendi seviyesi · XP ve jeton · Günlük giriş ödülü · Günlük, haftalık ve tek seferlik görevler · Başarımlar · Sıralama ve sezon
- **Cüzdan ve çanta:** Jeton cüzdanı ve hareketleri · Çantam: sahip olunan her şey · Vitrin: profilde gösterilenler · 17 oyunda ayrı çip bakiyesi
- **Profil çerçeveleri:** Neon · Catpa · Bahar · Buz · Alev · Altın · Şampiyon
- **Hediyeler:** Gül 10 · Kalp 20 · Kupa 50 · Pasta 80 · Yıldız 100 · Taç 250 · Roket 500 jeton

### Güvenlik ve yönetim (var)
Şikâyet, kısıtlama ve ekip paneli. Kod: `features/moderation, features/bugs`
- **Herkes için:** Şikâyet etme · Kişiyi sessize alma · Şikâyetlerim · Hesap durumu ve itiraz
- **Yönetim paneli:** Kullanıcılar · Şikâyetler · Hata bildirimleri · Odalar · Topluluklar · İtirazlar · Ekip ve roller · Ekonomi · Denetim ve güvenlik kaydı · Özellikler (modül aç, kapat) · Oyunlar (oyun aç, kapat) · Eşleşme · Ücretsiz paket kullanımı · 3D performansı · Örnek içerik
- **Hata bildirimi:** Her ekranda taşınabilir düğme · Ekran görüntüsünün üstüne işaret koyma ve not

## Mekânlar
- **Kafe** (12 kişi, 28 izleyici): Siparişi masaya getiren barista · Dört okey masası, üç tavla masası · Çay, kahve, limonata, pasta · Haftanın ustaları panosu · Gündüz, gün batımı ve akşam ışığı
- **Oyun salonu** (16 kişi, 34 izleyici): Hokey, bilardo, basket, bowling, yarış, kafa topu makineleri · Makine başına rekor panosu · Büfe ve büfeci
- **Gece kulübü** (16 kişi, 34 izleyici): DJ kabini ve DJ sırası · 10 parça, ritme uyan ışık · Barmen, kapı görevlisi, salonun DJ’i
- **Sinema** (20 kişi, 30 izleyici): Altı açık film · Özel salonda YouTube · Bilet albümü ve yıldız verme · Gişe ve büfe
- **Nikâh salonu** (20 kişi, 30 izleyici): Yüzük, nişan, tarih, iki şahit · Canlı tören: imza, öpücük, ilk dans, çiçek · Evlilik cüzdanı ve profil kartı · 14 parçalık düğün butiği

## Avatar
- **Gövde:** Kadın · Erkek
- **Yüz modelleri:** Kadın: Orijinal, Zarif, Şirin, Güçlü, Yuvarlak · Erkek: Orijinal, Sıcak, Keskin, Sakallı, İnce
- **Yüz ayarları:** Göz büyüklüğü · Göz aralığı · Göz yüksekliği · Göz eğimi · Kaş yüksekliği · Kaş açısı · Kaş kalınlığı · Ağız genişliği · Dudak dolgunluğu · Ağız yüksekliği · Yüz genişliği · Çene hattı genişliği · Çene uzunluğu · Burun genişliği · Burun büyüklüğü · Yanaklar
- **Ten:** Porselen · Açık · Şeftali · Bej · Bal · Zeytin · Bronz · Karamel · Kahve · Koyu kahve
- **Saç rengi:** Siyah · Koyu kahve · Kahverengi · Kestane · Karamel · Bal · Sarı · Platin · Bakır · Kızıl · Gümüş · Gül pembesi · Lila · Mavi · Geçişli
- **Göz rengi:** Kahverengi · Ela · Kehribar · Yeşil · Mavi · Gri · Mor · Siyah · Kızıl
- **Kaş rengi:** Siyah · Koyu kahve · Kahverengi · Kızıl kahve · Sarı · Gri
- **Dudak rengi:** Doğal · Gül · Mercan · Kırmızı · Böğürtlen · Erik · Ten rengi · Kahve
- **Kadın kostümleri:** Şövalye · Kara şövalye · Kraliçe · Prenses · Viking savaşçısı · Spartalı · Cadı · Tanrıça · Elf prensesi · Gölge ninja
- **Erkek kostümleri:** Şövalye · Kara şövalye · Kral · Kraliyet muhafızı · Viking savaşçısı · Spartalı · Büyücü · Keşiş · Gölge ninja
- **Aksesuar:** Göksel kanatlar
- **Hareketler:** Ayakta bekleme · Rahat duruş · Eller belde · Yürüme · Koşma · Oturma · Otururken alkış · Otururken gülme · El sallama · Alkış · Asker selamı · Baş selamı · Öpücük gönderme · Kahkaha · Ağlama · Zafer sevinci · Kazanan duruşu · Heyecan · Düşünme · Esneme · Macarena · Twist · YMCA · Salsa · Rumba · Samba · Oryantal · Hip hop · Robot dansı · Shuffle · K-pop dansı · Tavuk dansı · Evet deme · Diz çökme · İmza · Çiçek atma · Vals (yöneten) · Vals (eşlik eden)

### Kadın dolabı
- **Üst ve elbise:** Pembe tişört (7 renk) · Siyah dar üst (2 renk) · Siyah crop tişört · Beyaz bağcıklı bluz · Mavi çizgili gömlek · Lila kapüşonlu (3 renk) · Krem kazak (4 renk) · Gri boğazlı kazak · Desenli lacivert hırka · Kolej ceketi (2 renk) · Siyah deri ceket (2 renk) · Deve tüyü blazer (3 renk) · Lacivert puf mont · Çiçekli elbise · Katlı gelinlik (2 renk) · İnci gelinlik (2 renk) · Şampanya gelinlik (2 renk) · Şövalye zırhı · Kara şövalye zırhı · Spartalı giysisi · Ninja kıyafeti · Viking tuniği · Kraliçe elbisesi · Prenses elbisesi · Cadı elbisesi · Tanrıça elbisesi · Elf elbisesi
- **Alt:** Mavi bol jean (2 renk) · Mavi dar kot · Nakışlı kot · Haki kargo pantolon (2 renk) · Krem bol pantolon (2 renk) · Siyah tayt · Mavi pilili etek · Kot etek · Ekose pileli etek · Puantiyeli midi etek · Siyah kalem etek · Kot şort · Viking pantolonu
- **Ayakkabı:** Beyaz kalın tabanlı spor ayakkabı (2 renk) · Beyaz spor ayakkabı · Siyah koşu ayakkabısı · Mor yüksek bilekli spor · Siyah slip-on · Kahverengi tokalı ayakkabı · Siyah babet (2 renk) · Kırmızı fiyonklu babet · Mary Jane ayakkabı · Kahverengi deri bot · Krem bilek botu · Uzun savaş sandaleti · Kürklü bot · Altın sandalet
- **Saç ve başlık:** Katlı kısa · Kâküllü küt · Dalgalı küt · Uzun düz · Uzun katlı · Uzun dalgalı · Kâküllü uzun düz · Uzun perçemli · Örgü taçlı dalgalı · Elf örgüsü · Yarım topuzlu küt · Ense topuzu · Yüksek at kuyruğu · Dalgalı at kuyruğu · Uzun kalın örgü · Sarmal topuz · Tepe topuzu · Şövalye miğferi · Sorguçlu Spartalı miğferi · Ejder pulu miğfer · Boynuzlu miğfer · Kraliçe tacı · Cadı şapkası · Taçlı yan örgü · Altın taçlı topuz

### Erkek dolabı
- **Üst ve elbise:** Beyaz tişört (7 renk) · Lacivert polo · Mavi gömlek (4 renk) · Çizgili gömlek · Gri kapüşonlu (3 renk) · Adaçayı sweatshirt (5 renk) · Kolej ceketi (2 renk) · Haki ceket · Damatlık ceket (6 renk) · Şövalye zırhı · Kara şövalye zırhı · Spartalı giysisi · Ninja kıyafeti · Kral cübbesi · Kraliyet muhafızı · Viking tuniği · Büyücü cübbesi · Keşiş cübbesi
- **Alt:** Mavi bol jean (2 renk) · Mavi kot · Yıkanmış gri kot · Siyah kot · Kemerli koyu kot · Haki kargo pantolon (2 renk) · Gri eşofman (2 renk) · Bej chino · Lacivert kumaş pantolon (2 renk) · Gri yün pantolon · Haki şort (2 renk) · Viking pantolonu
- **Ayakkabı:** Beyaz kalın tabanlı spor ayakkabı (2 renk) · Beyaz spor ayakkabı · Siyah koşu ayakkabısı · Mor yüksek bilekli spor · Siyah slip-on · Outdoor ayakkabı · Kahverengi deri ayakkabı · Siyah oxford (2 renk) · Tokalı klasik ayakkabı · Koyu kahve bilek botu · Taba deri bot · Uzun savaş sandaleti · Viking botu
- **Saç ve başlık:** Kısa kâküllü · Kısa dağınık · Gür kâküllü · Kabarık yana · Pompadur · Kıvırcık · Yanlar kazılı · Geriye dalgalı · Yana dökülen · Katlı uzun · Ortadan ayrık · Dağınık bukle · Omuz dalgası · Yarım toplu uzun · Topuz · Şövalye miğferi · Sorguçlu Spartalı miğferi · Boynuzlu kara miğfer · Boynuzlu miğfer · Kral tacı · Zincir başlık · Keşiş kukuletası · Büyücü şapkası

## Evler
Hazır evler: Modern villa · Minimal ev · Şehir dairesi · Taş ev · Geleceğin evi · Malikâne · Boş arsa
- **Oturma odası (33):** İkili kanepe · Üçlü kanepe · Şezlonglu kanepe · Köşe kanepe · Kavisli kanepe · Sedir · Yuvarlak koltuk · Dinlenme koltuğu · Yuvarlak puf · Örgü puf · Mermer orta sehpa · Yuvarlak orta sehpa · Blok sehpa · Davul sehpa · İnce dresuar · TV ünitesi · Açık raf · Ayakkabılık bank · Şömine · Chester kanepe · Taba deri kanepe · Deri koltuk · Kulüp koltuğu · Klasik koltuk · Modern koltuk · Ayak pufu · Ahşap sehpa · Alçak yuvarlak sehpa · Yan sehpa · Kitaplık · Antika dolap · Ayaklı saat · Ayakkabı rafı
- **Yatak odası (12):** Yatak ucu bankı · Başlıklı yatak · Platform yatak · Cibinlik yatak · Tek kişilik yatak · Komodin · Şifonyer · İki kapılı gardırop · Dört kapılı gardırop · Açık gardırop · Boy aynası · Çerçeveli ayna
- **Mutfak (22):** Bar taburesi · Alt dolap · Çekmeceli dolap · Evyeli dolap · Ocak · Ankastre fırın · Kiler dolabı · Buzdolabı · Bulaşık makinesi · Üst dolap · Mutfak rafı · Davlumbaz · Mutfak adası · Kahve makinesi · Su ısıtıcısı · Döner bar taburesi · Bar rafı · Pirinç tencere · Emaye çaydanlık · Kesme tahtası · Muz · Fıçı
- **Yemek odası (18):** Uzun yemek masası · Yuvarlak yemek masası · Oval yemek masası · Kabuk sandalye · Döşemeli sandalye · Ahşap sandalye · Konsol büfe · Bistro sandalyesi · Bistro masası · Klasik sandalye · Chiavari sandalye · Tabure · Masif masa · Sofra takımı · Çay takımı · Kadeh · Şişeler · Oymalı sandalye
- **Banyo (7):** Klozet · Lavabo · Yuvarlak ayna · Küvet · Duş · Havluluk · Çamaşır makinesi
- **Çalışma (4):** Çalışma masası · Ofis koltuğu · Dekorlu kitaplık · Yönetici koltuğu
- **Oyun (13):** Oyuncu masası · Oyun konsolu · Armut koltuk · Oyuncu koltuğu · Bilardo masası · Langırt · Hava hokeyi · Atari makinesi · Retro atari · Çift kişilik atari · Yarış simülatörü · Disko topu · Dart tahtası
- **Sinema (4):** Sinema koltuğu · Patlamış mısır arabası · Film makinesi · Sahne ışığı
- **Çocuk odası (10):** Ranza · Beşik · Oyun çadırı · Oyuncak rafı · Yapı küpleri · Yaylı at · Oyun parkı · Peluş balina · Ördek biblosu · Basket potası
- **Elektronik (18):** 65 inç TV · Ayaklı TV · Projeksiyon perdesi · Soundbar · Kule hoparlör · Akıllı hoparlör · Bilgisayar · Bilgisayar kasası · Piyano · Sentezleyici · Bateri · Gitar · Bas gitar · Amfi · Müzik seti · Raf hoparlörü · Mikser · Dizüstü bilgisayar
- **Aydınlatma (28):** Kemerli lambader · Üç ayaklı lambader · Masa abajuru · Mantar lamba · Çalışma lambası · Kubbe sarkıt · Üçlü sarkıt · Çizgisel sarkıt · Halka sarkıt · Hasır sarkıt · Tavan lambası · Ray spot · Gömme spot · Çift yönlü aplik · Küre aplik · LED şerit · Işık halkası · Kristal avize · Büyük avize · Küre sarkıt · Fener avize · Endüstriyel sarkıt · Klasik lambader · İnce lambader · Okuma lambaderi · Metal masa lambası · Fener · Tavan vantilatörü
- **Dekor (34):** Halı · Yuvarlak halı · Yolluk · Serbest formlu halı · Post halı · Açık perde · Tül perde · Büyük tablo · Dikey tablo · Kare tablo · Üçlü tablo · Ahşap çıta panel · Döşemeli duvar paneli · Uzun vazo · Vazo seti · Kitap yığını · Mumlar · Heykel · Duvar saati · Kase · Altın vazo · Seramik vazo · Desenli vazo · Antika vazo · Çiçekli vazo · Çiçek demeti · Mermer büst · At heykeli · Şamdan · Mumluklar · Şömine saati · Kitaplar · Satranç takımı · Tavla
- **Bitkiler (9):** Uzun saksı · Deve tabanı · Kalatya · Antoryum · Para ağacı · Eğrelti otu · Salon palmiyesi · Küçük bitki · Papatyalar
- **Bahçe (37):** Şezlong · Bahçe kanepesi · Şemsiye · Ateş çukuru · Barbekü · Pergola · Jakuzi · Salıncak koltuk · Çit bitkisi · Budanmış ağaç · Bitki kasası · Bahçe lambası · Bahçe feneri · Basamak taşları · Meşe ağacı · Dişbudak ağacı · Kavak ağacı · Çiçekli ağaç · Çam ağacı · Kauçuk ağacı · Çalı · Geniş çalı · Palmiye · Yapraklı çalı · Ot öbeği · Kaya · Kayalar · Piknik masası · Hamak · Katlanır şezlong · Bahçe şemsiyesi · Kamp ateşi · Taş ateş çukuru · Çeşme · Sokak lambası · Park bankı · Plaj topu
- **Garaj (9):** Çalışma tezgâhı · Alet dolabı · Bisiklet · Bavul · Çelik raf · Çöp kutusu · Sörf tahtası · Coupé otomobil · Süper spor otomobil

## Oyunlar

### Arena
| Oyun | Kişi | Dakika | Ne | Ayrıca |
| --- | --- | --- | --- | --- |
| Balon Savaşı (`balloons`) | 2–8 | 5 | Balonlarını koru, gökyüzünde kal | 3D bekleme salonu, takımlı |
| Hırsız Polis (`copsrobbers`) | 2–8 | 7 | Dörde dört, çocukluğunun mahallesinde | 3D bekleme salonu, takımlı |
| Dev Top (`giantball`) | 2–8 | 6 | Dörde dört, ev kadar bir top; dört alan (neon sokak, kış meydanı, liman, ay üssü), üç kanca | 3D bekleme salonu, takımlı |
| Yakan Top (`dodgeball`) | 2–8 | 4 | Kaç, tut, vur; dört saha (spor salonu, kumsal, çatı, buz pisti), dört özel top | 3D bekleme salonu, takımlı |
| Hangisi Sahte? (`hideseek`) | 2–8 | 4 | Eşyaya dönüş, saklan, yakalanma; üç mekân (eski okul, gece müzesi, oyuncakçı) | 3D bekleme salonu, takımlı |
| Gemideki Hain (`starship`) | 2–8 | 12 | Aranızdan biri hain; üç mekân (uzay gemisi, kutup istasyonu, denizaltı) | 3D bekleme salonu |
| Efsane Geçitler (`dragon`) | 2–8 | 5 | Dört geçit: cam köprü ve ejderha, batık gemi ve kraken, saat kulesi ve baykuş, tapınak ve yılanlar | 3D bekleme salonu |
| Körebe (`korebe`) | 2–7 | 5 | Gözler bağlı, kulaklar açık | 3D bekleme salonu |

### Kart ve okey
| Oyun | Kişi | Dakika | Ne | Ayrıca |
| --- | --- | --- | --- | --- |
| Okey (`okey`) | 2–4 | 20 | Klasik okey ya da 101 | çip masası |
| Pişti (`pisti`) | 2–4 | 12 | Eşini at, vale ile süpür | çip masası |
| Batak (`batak`) | 2–4 | 20 | İhaleyi al, kozu seç | çip masası |
| King (`king`) | 2–4 | 20 | Rıfkı’yı alma, kozda topla | çip masası |
| 51 (`rummy51`) | 2–4 | 20 | Serini diz, 51’le aç | çip masası |
| Blöf (`bluff`) | 2–6 | 12 | Yalan söyle, yakalanma | çip masası |
| Renk Fırtınası (`colorstorm`) | 2–8 | 10 | Eşleştir, çevir, TEK! de |  |

### Masa ve tahta
| Oyun | Kişi | Dakika | Ne | Ayrıca |
| --- | --- | --- | --- | --- |
| Tavla (`backgammon`) | 2 | 15 | Zarlar şıkır şıkır, pullar şak | çip masası |
| Satranç (`chess`) | 2 | 20 | Mermer tahta, akan saat | sohbette de oynanır, çip masası |
| Dama (`checkers`) | 2 | 12 | Atla, ye, dama ol | sohbette de oynanır, çip masası |
| Kızma Birader (`ludo`) | 2–4 | 15 | Zar at, kır, eve ilk sen gir | çip masası |
| Şehrin Sahibi (`estate`) | 2–6 | 25 | Zarı at, şehri al, simgesini dik |  |
| Mangala (`mangala`) | 2 | 10 | Taşları dağıt, hazineni doldur | sohbette de oynanır, çip masası |
| Domino (`domino`) | 2–4 | 12 | Uca uyanı koy, elini bitir | çip masası |
| Dörtle (`fourup`) | 2 | 6 | Diskini bırak, dördü diz | sohbette de oynanır, çip masası |
| Amiral Battı (`battleship`) | 2 | 8 | Filonu sakla, rakibi bul | sohbette de oynanır, çip masası |

### Spor ve beceri
| Oyun | Kişi | Dakika | Ne | Ayrıca |
| --- | --- | --- | --- | --- |
| Bilardo (`pool`) | 2 | 10 | 8 top, 9 top ve gerçek fizik | sohbette de oynanır, çip masası |
| Mini Golf (`golf`) | 2–6 | 8 | On iki çılgın saha | yalnız sohbette ve salondaki makinede |
| Bowling (`bowling`) | 2–6 | 6 | Neon salon, on lobut | sohbette de oynanır |
| Basket Atışı (`hoops`) | 2–6 | 4 | Beş top, sallanan pota | yalnız sohbette ve salondaki makinede |
| Hava Hokeyi (`hockey`) | 2 | 4 | Neon masada düello | yalnız sohbette ve salondaki makinede |
| Kafa Topu (`headball`) | 2 | 3 | Koca kafalar, tek top | sohbette de oynanır, çip masası |

### Kelime, bilgi ve parti
| Oyun | Kişi | Dakika | Ne | Ayrıca |
| --- | --- | --- | --- | --- |
| Bil Bakalım (`trivia`) | 2–12 | 6 | Hızlı ve doğru cevapla | sohbette de oynanır |
| İsim Şehir (`categories`) | 2–8 | 12 | Bir harf, beş kelime, hızlı ol | sohbette de oynanır |
| Yasak Kelime (`forbidden`) | 4–8 | 12 | Söylemeden anlat | takımlı |
| Çiz ve Tahmin Et (`sketch`) | 2–8 | 12 | Kelimeyi çiz, herkes yazarak arasın | sohbette de oynanır |
| Vampir Köylü (`vampire`) | 3–12 | 15 | Aranızda vampir var. Kim? |  |
| Kelime Zinciri (`word_chain`) | 2–8 | 8 | Son harf, yeni kelime | sohbette de oynanır |
| Hafıza (`memory`) | 1–4 | 5 | Çiftleri bul | sohbette de oynanır, çip masası |

### Yarış
| Oyun | Kişi | Dakika | Ne | Ayrıca |
| --- | --- | --- | --- | --- |
| Catpa Racing (`racing`) | 2–8 | 5 | 8 sürücüye kadar, nitro ve drift |  |
| Rüzgâr Kuryeleri (`subway`) | 2–7 | 3 | 5 dünya, 7 kişiye kadar yarış |  |

## Mağazalar
Fiyat: yaygın 100, nadir 240, destansı 520, efsanevi 1200 jeton. Harf: Y, N, D, E. Bazıları jetonla değil seviye ya da başarımla gelir (`shop/catalog.ts`, `earned`).

### Balon Savaşı (24 görünüm)
- **Balonlar:** Çizgili Balonlar (Y) · Puantiyeli Balonlar (Y) · Zikzak Balonlar (N) · Yıldızlı Balonlar (N) · Kalpli Balonlar (D) · Girdap Balonlar (D) · Folyo Balonlar (E)
- **Balon Tabancaları:** Nane Tabanca (Y) · Vişne Tabanca (N) · Okyanus Tabanca (N) · Kraliyet Tabancası (D) · Altın Tabanca (E)
- **Gökyüzü:** Sabah Serinliği (N) · Gün Batımı (N) · Pamuk Şeker Göğü (D) · Yıldızlı Gece (D)
- **Patlamalar:** Konfeti Patlaması (Y) · Kar Patlaması (N) · Çiçek Patlaması (D) · Altın Patlaması (E)
- **Uçuş İzi:** Esinti İzi (Y) · Köpük İzi (N) · Yıldız Tozu (D) · Gökkuşağı İzi (E)
- **Zafer şovları:** Balon Seli · Yıldız Patlaması · Göklerin Tacı

### Hırsız Polis (31 görünüm)
- **Hırsız Forması:** Vişne Çizgili (Y) · Arı Kovanı (Y) · Denizci (N) · Nane Çizgili (N) · Şeker Çizgili (D) · Kral Hırsız (E)
- **Polis Üniforması:** Trafik Beyazı (Y) · Orman Muhafızı (N) · Bando Şefi (N) · Gök Mavisi (D) · Özel Tim (E)
- **Çuvallar:** Kadife Çuval (Y) · Gece Çuvalı (N) · Yamalı Çuval (N) · Pembe Çuval (D) · Altın Çuval (E)
- **Sis Bombaları:** Mor Sis (Y) · Yeşil Sis (N) · Pembe Sis (N) · Deniz Sisi (D) · Ateş Sisi (E)
- **Düdük Dalgası:** Limon Dalgası (Y) · Buz Dalgası (Y) · Mor Dalga (N) · Gün Batımı (D) · Altın Dalga (E)
- **Halkalar:** Ay Halkası (Y) · Limon Halkası (N) · Kristal Halka (N) · Gül Halkası (D) · Altın Halka (D)
- **Zafer şovları:** Altın Yağmuru · Rozet Töreni · Çuval Dansı

### Dev Top (26 görünüm)
- **Toplar:** Plaj Topu (Y) · Lav Topu (N) · Zehirli Top (N) · Kızıl Gezegen (N) · Şekerleme (D) · Disko Topu (D) · Mavi Gezegen (D) · Altın Ayna (E)
- **Halatlar:** Işık Halatı (Y) · Asit Halatı (Y) · Kor Halat (N) · Plazma Halatı (D) · Altın Halat (E)
- **Kanatlar:** Gece Kanadı (Y) · Nane Kanadı (Y) · Kaplan Kanadı (N) · Gül Kanadı (N) · Kraliyet Kanadı (E)
- **Gökyüzü:** Gün Batımı (N) · Fırtına (N) · Kutup Işığı (D) · Kiraz Gecesi (D)
- **Gol Patlaması:** Buz Patlaması (Y) · Altın Patlaması (N) · Neon Patlaması (D) · Gökkuşağı Patlaması (E)
- **Zafer şovları:** Top Yağmuru · Alev Topları · Kupa Töreni

### Yakan Top (26 görünüm)
- **Toplar:** Limon Top (Y) · Nane Top (N) · Böğürtlen Top (N) · Lav Topu (D) · Galaksi Topu (D) · Kraliyet Topu (E)
- **Işık İzleri:** Buz İzi (Y) · Asit İzi (N) · Alev İzi (D) · Mor Şimşek İzi (D) · Altın İz (E)
- **Vuruş Efektleri:** Su Dalgası (Y) · Gül Patlaması (N) · Limon Patlaması (N) · Güneş Patlaması (D)
- **Sahalar:** Ceviz Parke (Y) · Okyanus Parke (N) · Şeker Parke (D) · Gece Parkesi (E)
- **Salon Işığı:** Gün Batımı (Y) · Kutup Işıkları (N) · Gece Yarısı (D)
- **Halkalar:** Ay Halkası (Y) · Limon Halka (N) · Kristal Halka (N) · Altın Halka (D)
- **Zafer şovları:** Top Yağmuru · Kuyruklu Yıldızlar · Kupa Töreni

### Hangisi Sahte? (27 görünüm)
- **Dönüşüm Bulutları:** Nane Bulutu (Y) · Pamuk Şeker (N) · Ateş Bulutu (N) · Sihirli Toz (D) · Altın Duman (E)
- **Dalgalar:** Buz Dalgası (Y) · Gül Dalgası (Y) · Limon Dalgası (N) · Mor Şimşek (N) · Yakut Patlama (D)
- **Geceler:** Şafak Sökerken (Y) · Kızıl Ay (N) · Pembe Sis (N) · Mor Gece (D) · Buz Mavisi Gece (E)
- **Fener ışıkları:** Nane Fener (Y) · Gül Fener (N) · Menekşe Fener (D) · Altın Fener (E)
- **Radar renkleri:** Turkuaz Radar (Y) · Limon Radar (N) · Mor Radar (D) · Altın Radar (E)
- **Yakalama damgaları:** Yıldız Damga (Y) · Kalp Damga (N) · Şimşek Damga (D) · Taç Damga (E)
- **Zafer şovları:** Soru Yağmuru · Balon Şöleni · Arayan Gözler

### Gemideki Hain (21 görünüm)
- **Gemi Işığı:** Gün Batımı Işığı (Y) · Kutup Işığı (N) · Mor Gece Işığı (D) · Altın Işık (E)
- **Ekranlar:** Kehribar Ekran (Y) · Yeşil Terminal (N) · Şeker Ekran (D)
- **Buzlar:** Zümrüt Buz (N) · Gül Buzu (N) · Kehribar Buz (D) · Altın Buz (E)
- **Halkalar:** Ay Işığı Halkası (Y) · Neon Halkası (N) · Yıldız Tozu Halkası (D)
- **Uzay:** Kor Bulutsu (N) · Pembe Bulutsu (D) · Kraliyet Göğü (E)
- **Kapsüller:** Gece Kapsülü (Y) · Kiraz Kapsülü (N) · Şeker Kapsülü (D) · Altın Kapsül (E)
- **Zafer şovları:** Buz Yağmuru · Fırlatma · Galaksi Geçidi

### Efsane Geçitler (34 görünüm)
- **Camlar:** Gül Camı (Y) · Yeşim Camı (Y) · Ametist Cam (N) · Buz Camı (N) · Obsidyen Cam (D) · Güneş Camı (E)
- **Ejderhalar:** Zümrüt Ejderha (Y) · Safir Ejderha (N) · Gece Ejderhası (D) · İnci Ejderha (D) · Altın Ejderha (E)
- **Krakenler:** Yosun (Y) · Dipsiz (N) · Hayalet (D) · Kor (E)
- **Baykuşlar:** Bakır (Y) · Gümüş (N) · Patinalı (D) · Obsidyen (E)
- **Yılanlar:** Lapis (Y) · Güneş Taşı (N) · Mermer (D) · Lâl (E)
- **Lavlar:** Gül Lavı (N) · Zehir Lavı (N) · Mavi Alev Lavı (D) · Plazma Lavı (E)
- **Yumurtalar:** Gümüş Yumurta (Y) · Yakut Yumurta (N) · Turkuaz Yumurta (N) · Galaksi Yumurtası (D)
- **Halkalar:** İnci Halka (Y) · Buz Halkası (N) · Altın Halka (D)
- **Zafer şovları:** Kor Yağmuru · Yumurta Yağmuru · Taç Töreni

### Körebe (15 görünüm)
- **Göz Bağları:** Turkuaz İpek (Y) · Mor İpek (Y) · Gece Kadifesi (N) · Gül Şifon (N) · Altın İşleme (E)
- **Halkalar:** Ay Halkası (Y) · Limon Halka (Y) · Kristal Halka (N) · Neon Halka (N) · Altın Halka (D)
- **Fenerler:** Gül Fenerler (N) · Turkuaz Fenerler (N) · Zümrüt Fenerler (D) · Mor Fenerler (D) · Yakut Fenerler (E)
- **Zafer şovları:** Lokum Yağmuru · Dilek Fenerleri · Saray Şenliği

### Okey (18 görünüm)
- **Masa temaları:** Yeşil Çuha (Y) · Turkuaz (N) · Bordo Çuha (N) · Mor Çuha (N) · Gece Mavisi (D) · Zümrüt (D) · Siyah Çuha (D) · Altın Çuha (E)
- **Istakalar:** Kiraz Istaka (Y) · Abanoz Istaka (N) · Turkuaz Istaka (N) · Mor Istaka (D) · Altın Istaka (E)
- **Taşlar:** Kar Beyazı (N) · Nane Taşlar (N) · Gül Taşlar (N) · Gece Taşları (D) · Altın Taşlar (E)

### Pişti (13 görünüm)
- **Kart Sırtları:** İznik Lalesi (N) · Kaptan Köşkü (N) · Tavus Kuşu (D) · Alev Destesi (D) · Kraliyet Destesi (E)
- **Kart Yüzleri:** Gül Kâğıt (N) · Nane Kâğıt (N) · Osmanlı Kâğıdı (D) · Kadife Gece (E)
- **Manzaralar:** Pamuk Şeker Akşamı (N) · Kuzey Işıkları (D) · Kor Ufuk (D) · Kraliyet Gecesi (E)
- **Zafer şovları:** Kart Yağmuru · Martı Selamı · Pişti Patlaması

### Batak (14 görünüm)
- **Kart Sırtları:** Selçuklu Kafesi (N) · Defne Tacı (N) · Maça Ası (D) · Art Deko (D) · Altın Deste (E)
- **Kart Yüzleri:** Gül Kâğıt (N) · Nane Kâğıt (N) · Osmanlı Kâğıdı (D) · Kadife Gece (E)
- **Çuhalar:** Turkuaz Kulüp (Y) · Gül Kulüp (Y) · Mor Kulüp (N) · Oniks Kulüp (D) · Altın Kulüp (E)
- **Zafer şovları:** Koz Yağmuru · Fiş Patlaması · Asların Dansı

### King (17 görünüm)
- **Kart Yüzleri:** Gül Kâğıt (N) · Nane Kâğıt (N) · Osmanlı Kâğıdı (D) · Kadife Gece (E)
- **Kart Sırtları:** Defne Tacı (N) · Selçuklu Kafesi (N) · Kraliyet Destesi (D) · Tavus Kuşu (D) · Altın Deste (E)
- **Mekânlar:** Bahçe Sofrası (Y) · Şömine Başı (N) · Ahşap Han (N) · Işıklı Sirk (D)
- **Masalar:** Abanoz Masa (Y) · Zümrüt Çuha Masa (N) · Mermer Masa (D) · Siyah Mermer Masa (E)
- **Zafer şovları:** Taç Yağmuru · Rıfkı’nın Kalbi · Taht Töreni

### 51 (17 görünüm)
- **Kart Yüzleri:** Gül Kâğıt (N) · Nane Kâğıt (N) · Osmanlı Kâğıdı (D) · Kadife Gece (E)
- **Kart Sırtları:** İznik Lalesi (N) · Kaptan Köşkü (N) · Art Deko (D) · Selçuklu Kafesi (D) · Altın Deste (E)
- **Mekânlar:** Sahil Akşamı (Y) · Bahçe Sofrası (N) · Balo Salonu (N) · Konser Salonu (D)
- **Masalar:** Deri Masa (Y) · Gece Mavisi Masa (N) · Mermer Masa (D) · Siyah Mermer Masa (E)
- **Zafer şovları:** Kart Yağmuru · Martı Sürüsü · Altın Çapa

### Blöf (17 görünüm)
- **Kart Yüzleri:** Gül Kâğıt (N) · Nane Kâğıt (N) · Osmanlı Kâğıdı (D) · Kadife Gece (E)
- **Kart Sırtları:** Alev Destesi (N) · Maça Ası (N) · Tavus Kuşu (D) · Kraliyet Destesi (D) · Altın Deste (E)
- **Mekânlar:** Tarihî Çarşı (Y) · Yolcu Salonu (N) · Sahil Akşamı (N) · Konser Salonu (D)
- **Masalar:** Abanoz Masa (Y) · Gece Mavisi Masa (N) · Deri Masa (D) · Siyah Mermer Masa (E)
- **Zafer şovları:** Maskeli Balo · Yalan Rüzgârı · Bin Göz

### Renk Fırtınası (11 görünüm)
- **Desteler:** Şekerleme Destesi (N) · Neon Deste (D) · Mücevher Destesi (D) · Altın Deste (E)
- **Kart Sırtları:** Kutup Işığı (Y) · Gül Bahçesi (Y) · Ejder (N) · Kozmos (D)
- **Gökyüzleri:** Kutup Gecesi (N) · Yanardağ (D) · Uçan Adalar (E)
- **Zafer şovları:** Kart Yağmuru · Renk Pınarı · Fırtınanın Gözü

### Tavla (15 görünüm)
- **Tavlalar:** Abanoz Konak (N) · Gül Kurusu (N) · Yeşim Bahçe (D) · Lapis Hazine (D) · Sultan Tavlası (E)
- **Pullar:** Yeşim Pullar (N) · Nar Taneleri (N) · Obsidyen Pullar (D) · Altın Pullar (E)
- **Zarlar:** Yakut Zar (Y) · Gece Zarı (N) · Altın Zar (D)
- **Masalar:** Abanoz Masa (Y) · Gece Mavisi Kadife (Y) · Zümrüt Kadife (N)
- **Zafer şovları:** Zar Fırtınası · Lale Devri · Sultanın Alayı

### Satranç (13 görünüm)
- **Tahtalar:** Safir Körfez (N) · Gül Bahçesi (N) · Zümrüt Orman (D) · Gece Oniksi (D) · Kraliyet Salonu (E)
- **Taşlar:** Yeşim Ordu (N) · Yakut Alay (N) · Safir Şövalyeler (D) · Rose Gold Saray (D) · Altın Hanedan (E)
- **Masalar:** Abanoz Masa (Y) · Gece Mavisi Kadife (Y) · Zümrüt Kadife (N)
- **Zafer şovları:** Taç Yağmuru · Şövalye Hücumu · Şah Mat Gösterisi

### Dama (17 görünüm)
- **Tahtalar:** Lale Tahta (N) · Boğaz Mavisi Tahta (N) · Zümrüt Tahta (D) · Oniks Tahta (D) · Sultan Tahtası (E)
- **Taşlar:** Kehribar Taşlar (Y) · Yeşim Taşlar (N) · Gümüş ve Bakır (N) · Safir Taşlar (D) · Yakut Taşlar (D) · Altın Taşlar (E)
- **Mekânlar:** Şemsiyeli Sokak (Y) · Yolcu Salonu (N) · Konser Salonu (D)
- **Masalar:** Abanoz Masa (Y) · Deri Masa (N) · Siyah Mermer Masa (D)
- **Zafer şovları:** Lale Yağmuru · Fener Gecesi · Taç Töreni

### Kızma Birader (14 görünüm)
- **Tahtalar:** Nane Şekeri (N) · Çöl Kervanı (N) · Galaksi Yolu (D) · Neon Şehir (D) · Kraliyet Halısı (E)
- **Piyonlar:** Çan Piyon (N) · Roket Piyon (D) · Kraliçe Piyon (E)
- **Zarlar:** Yakut Zar (Y) · Gece Zarı (N) · Altın Zar (D)
- **Masalar:** Abanoz Masa (Y) · Gece Mavisi Kadife (Y) · Zümrüt Kadife (N)
- **Zafer şovları:** Şeker Yağmuru · Roket Kalkışı · Büyük Karnaval

### Şehrin Sahibi (23 görünüm)
- **Piyonlar:** Çaydanlık (Y) · Nazar Boncuğu (N) · Sokak Kedisi (N) · Sıcak Hava Balonu (D) · Kırmızı Tramvay (D) · Altın Taç (E)
- **Tahtalar:** Gül Tahta (Y) · Mermer Tahta (N) · Halı Dokuma Tahta (D) · Neon Tahta (E)
- **Denizler:** Lavanta Denizi (Y) · Mehtap Denizi (N) · Gün Batımı Denizi (N) · Altın Deniz (D)
- **Zarlar:** Yakut Zar (Y) · Gece Zarı (N) · Altın Zar (D)
- **Masalar:** Abanoz Masa (Y) · Gece Mavisi Masa (Y) · Zümrüt Masa (N)
- **İzler:** Yıldız İzi (Y) · Çiçek İzi (N) · Altın Para İzi (E)
- **Zafer şovları:** Anahtar Şöleni · Yükselen Şehir · Para Yağmuru

### Mangala (17 görünüm)
- **Tahtalar:** Abanoz Tahta (Y) · Dövme Bakır Tahta (N) · Zümrüt Tahta (N) · Gece Mermeri (D) · İznik Çinisi (E)
- **Taşlar:** Buz Taşları (Y) · İnciler (N) · Galaksi Boncukları (D) · Yakutlar (D) · Mücevherler (D) · Altın Boncuklar (E)
- **Mekânlar:** Ahşap Han (Y) · Sahil Akşamı (N) · Balo Salonu (D)
- **Masalar:** Deri Masa (Y) · Mermer Masa (N) · Zümrüt Çuha Masa (N)
- **Zafer şovları:** Çiçek Rüzgârı · Yağmur Damlaları · Hazine Sandığı

### Domino (14 görünüm)
- **Taşlar:** Lale Taşlar (Y) · Şeker Taşlar (N) · Mermer Taşlar (N) · Yeşim Taşlar (D) · Neon Taşlar (D) · Altın Taşlar (E)
- **Mekânlar:** Tarihî Çarşı (Y) · Yolcu Salonu (N) · Sahil Akşamı (N) · Işıklı Sirk (D)
- **Masalar:** Abanoz Masa (Y) · Deri Masa (N) · Gece Mavisi Masa (N) · Siyah Mermer Masa (E)
- **Zafer şovları:** Taş Yağmuru · Şömine Kıvılcımı · Altın Zincir

### Dörtle (16 görünüm)
- **Çerçeveler:** Şeker Çerçeve (Y) · Krom Çerçeve (N) · Neon Çerçeve (D) · Cam Çerçeve (D) · Altın Çerçeve (E)
- **Diskler:** Kehribar Diskler (Y) · Opal Diskler (N) · Mücevher Diskler (D) · Plazma Diskler (D) · Altın ve Gümüş (E)
- **Mekânlar:** Bahçe Sofrası (Y) · Tarihî Çarşı (N) · Konser Salonu (D)
- **Masalar:** Abanoz Masa (Y) · Deri Masa (N) · Siyah Mermer Masa (N)
- **Zafer şovları:** Deniz Köpüğü · Martı Sürüsü · Disk Yağmuru

### Amiral Battı (9 görünüm)
- **Denizler:** Tropik Lagün (N) · Kutup Denizi (D) · Lav Denizi (D) · Hazine Körfezi (E)
- **Filolar:** Kızıl Filo (N) · Çöl Filosu (N) · Hayalet Filo (D) · Korsan Filosu (D) · Altın Armada (E)
- **Zafer şovları:** Derinlerden Köpükler · Çapalar Yukarı · Batık Hazine

### Bilardo (12 görünüm)
- **Çuhalar:** Turkuaz Çuha (Y) · Gül Çuha (N) · Mor Çuha (N) · Gece Çuhası (D) · Altın Çuha (E)
- **Kenarlar:** Gül Ağacı (N) · Karbon Kasa (D) · Altın Varak (E)
- **Istakalar:** Buz Istaka (N) · Sakura Istaka (N) · Ejder Istaka (D) · Kraliyet Istakası (E)
- **Zafer şovları:** Bilye Saçılımı · Neon Gece · Büyük Vurgun

### Mini Golf (13 görünüm)
- **Dünyalar:** Kiraz Çiçeği Şafağı (N) · Çöl Vahası (N) · Kutup Işıkları (D) · Şekerler Diyarı (E)
- **Kenarlar:** Neon Kenar (N) · Mermer Kenar (D) · Altın Kenar (E)
- **Toplar:** Limon Topu (Y) · Sakız Topu (Y) · Gök Topu (Y) · Lav Topu (N) · Altın Top (D) · Galaksi Topu (D)
- **Zafer şovları:** Çimenlerin Yağmuru · Bayrak Geçidi · Parkur Havai Fişeği

### Bowling (12 görünüm)
- **Salonlar:** Şeker Salonu (N) · Galaksi Salonu (D) · Kraliyet Salonu (E)
- **Toplar:** Gezegen Topu (Y) · Karpuz Topu (N) · Lav Topu (D) · Galaksi Topu (D) · Altın Top (E)
- **Lobutlar:** Meşe Lobutlar (Y) · Şeker Lobutlar (Y) · Neon Lobutlar (N) · Altın Lobutlar (D)
- **Zafer şovları:** Lobut Yağmuru · Neon Şimşek · Şampiyon Kupası

### Basket Atışı (12 görünüm)
- **Sahalar:** Sahil Potası (N) · Galaksi Sahası (D) · Kraliyet Salonu (E)
- **Toplar:** Buz Topu (N) · Karpuz Topu (N) · Lav Topu (D) · Galaksi Topu (D) · Altın Top (E)
- **Fileler:** Okyanus Filesi (Y) · Ateş Filesi (Y) · Neon File (N) · Altın Zincir (D)
- **Zafer şovları:** Top Şöleni · Alev Aldı · All-Star Gecesi

### Hava Hokeyi (26 görünüm)
- **Masalar:** Pamuk Şeker (N) · Toksik Laboratuvar (D) · Lav Kıyısı (D) · Kraliyet Arenası (E)
- **Renkler:** Elektrik Camgöbeği (Y) · Ultraviyole (Y) · Mercan (Y) · Kutup Beyazı (N) · Asit Limon (N)
- **Tokmaklar:** Kubbe Tokmak (N) · Yıldız Tokmak (D) · Dişli Tokmak (N) · Uçan Daire (D) · Kristal Tokmak (E)
- **Diskler:** Plak (Y) · Çörek (N) · Altın Para (D) · Karpuz Dilimi (E)
- **Disk izleri:** Nane (Y) · Ateş (N) · Gökkuşağı (D) · Yıldız Tozu (E)
- **Gol ışıkları:** Buz Işığı (Y) · Gün Işığı (N) · Disko (D) · Kutup Işığı (E)
- **Zafer şovları:** Kar Fırtınası · Kıvılcım Çemberi · Süpernova

### Kafa Topu (21 görünüm)
- **Başlıklar:** Parti Şapkası (Y) · Tavşan Kulakları (N) · Viking Miğferi (D) · Robot Kaskı (D) · Kral Tacı (E)
- **Formalar:** Turuncu Forma (Y) · Pembe Forma (Y) · Turkuaz Forma (Y) · Gece Forması (N) · Altın Forma (D)
- **Stadyumlar:** Plaj Sahası (N) · Neon Stadyum (D) · Volkan Stadı (E)
- **Kaleler:** Deniz Kalesi (Y) · Şeker Kale (N) · Neon Kale (D) · Altın Kale (E)
- **Top izleri:** Böğürtlen İz (Y) · Buz İzi (N) · Gökkuşağı İz (D) · Kuyruklu Yıldız (E)
- **Zafer şovları:** Top Yağmuru · Tribün Meşaleleri · Kupa Töreni

### Bil Bakalım (15 görünüm)
- **Işıklar:** Buz Işıkları (Y) · Şeker Işıklar (N) · Zümrüt Işıklar (N) · Yakut Sahne (D) · Gökkuşağı (E)
- **Tabelalar:** Gece Mavisi (Y) · Gül Ağacı (N) · Tiyatro Perdesi (N) · Neon Tabela (D) · Kraliyet Locası (E)
- **Kürsüler:** Mermer Kürsü (Y) · Yakut Kürsü (N) · Okyanus Kürsü (N) · Galaksi Kürsü (D) · Altın Kürsü (E)
- **Zafer şovları:** Fikir Yağmuru · Soru Fırtınası · Büyük Final

### İsim Şehir (10 görünüm)
- **Defterler:** Nane Defter (Y) · Gül Defter (Y) · Gökyüzü Defteri (N) · Eski Parşömen (D) · Altın Defter (E)
- **Kalemler:** Petrol Mürekkep (Y) · Böğürtlen Mürekkep (Y) · Kiremit Mürekkep (N) · Galaksi Mürekkep (D) · Altın Mürekkep (E)
- **Zafer şovları:** Kalem Yağmuru · Kâğıt Uçaklar · Yıldızlı Pekiyi

### Yasak Kelime (10 görünüm)
- **Afişler:** Nane Afiş (Y) · Neon Afiş (N) · Uzay Afişi (D) · Gala Afişi (E)
- **Damgalar:** Güm! Damgası (Y) · Şerif Damgası (N) · Saray Mührü (D)
- **Sahneler:** Sahil Sahnesi (N) · Kadife Tiyatro (D) · Ay Kürsüsü (E)
- **Zafer şovları:** Megafon Şenliği · Damga Yağmuru · Manşet Yıldızı

### Çiz ve Tahmin Et (10 görünüm)
- **Kâğıtlar:** Yıldızlı Kâğıt (Y) · Nota Kâğıdı (Y) · Çizgi Roman (N) · Kalpli Kâğıt (N) · Saray Kâğıdı (D)
- **Şövaleler:** Abanoz Şövale (N) · Nane Şövale (N) · Pembe Şövale (N) · Neon Şövale (D) · Altın Şövale (E)
- **Zafer şovları:** Boya Damlaları · Fırça Dansı · Sergi Açılışı

### Vampir Köylü (11 görünüm)
- **Mekânlar:** Sisli Liman (N) · Unutulmuş Mezarlık (D) · Karpat Geçidi (E)
- **Aylar:** Zümrüt Ay (N) · Mor Ay (N) · Kristal Ay (D) · Kara Tutulma (E)
- **Kart Sırtları:** Yarasa Mührü (N) · Kan Gülü (N) · Gotik Pencere (D) · Kontun Mührü (E)
- **Zafer şovları:** Yarasa Sürüsü · Gül Yaprakları · Kanlı Ay Ayini

### Kelime Zinciri (15 görünüm)
- **Tahtalar:** Klasik Siyah (Y) · Gece Laciverti (N) · Mürdüm Tahta (N) · Bordo Tahta (D) · Uzay Tahtası (E)
- **Tebeşirler:** Nane Tebeşir (Y) · Mercan Tebeşir (Y) · Gök Tebeşir (N) · Neon Tebeşir (D) · Altın Tebeşir (E)
- **Çerçeveler:** Kiraz Ağacı (Y) · Lacivert Ahşap (N) · Orman Ahşabı (N) · Abanoz Çerçeve (D) · Altın Çerçeve (E)
- **Zafer şovları:** Harf Yağmuru · Uçan Kitaplar · Mezuniyet

### Hafıza (10 görünüm)
- **Çini Sırtları:** Toprak Çini (Y) · Gül Çini (N) · Zümrüt Çini (N) · Gece Göğü (D) · Altın Çini (E)
- **Duvarlar:** Kum Duvar (Y) · Tuğla Duvar (Y) · Bahçe Duvarı (N) · Mermer Duvar (D) · Saray Duvarı (E)
- **Zafer şovları:** Lale Bahçesi · Çini Rozetler · Nazar Çemberi

### Catpa Racing (9 görünüm)
- **Jantlar:** Kızıl Jantlar (N) · Bronz Jantlar (N) · Neon Jantlar (E)
- **Kaplamalar:** Damalı Bayrak (N) · Kamuflaj (D) · Galaksi Kaplama (E)
- **Neon Işıklar:** Yeşil Neon (D) · Mor Neon (D) · Altın Neon (E)
- **Zafer şovları:** Damalı Bayraklar · Nitro Patlaması · Şampanya Podyumu

### Rüzgâr Kuryeleri (11 görünüm)
- **Kıyafetler:** Nane Kurye (N) · Kiraz Kurye (N) · Kobalt Kurye (N) · Mor Fırtına (D) · Gölge Kurye (D) · Altın Kurye (E)
- **İz Işıkları:** Limon İz (Y) · Macenta İz (N) · Güneş İzi (N) · Kızıl İz (D) · Kraliyet İzi (E)
- **Zafer şovları:** Yüksek Gerilim · Işık Hızı · Altın Esinti
