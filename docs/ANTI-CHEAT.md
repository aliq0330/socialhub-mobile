# Hile denetimi

Kural: hilenin işe yaramaması. Sunucu karar verir, telefon yalnız ister. Fark edilen şeyler yönetim paneline yazılır; **kimse otomatik cezalandırılmaz**, karar sahibindir.
İki aşama da yapıldı (2026-12-31): on arena oyunu; sonra 27 masa oyunu, iki yarış ve sohbet oyunları.

## Beş aşama ve nerede çalıştığı
| Aşama | Ne yapar | Nerede |
| --- | --- | --- |
| 1. Sahte hamle | bozuk ve imkansız girdiler, çapraz koşu, rastgele oynanan bütün maçlar | `src/features/games/kit/arena/__tests__/cheat.test.ts` (`npm test`) |
| 2. Gizli bilgi | her koltuğa ve izleyiciye gönderilen veri | aynı dosya |
| 3. Hileci maçlar | gerçek Worker (workerd), gerçek Postgres, gerçek hakem; yalan söyleyen telefonlar | `node tools/games/cheat-arena.mjs` (yaklaşık yarım dakika) |
| 4. Jeton, fiş, ödül | oynanmayan maçın ödülü, fişli masadan kaçma, veritabanının kapıları | aynı araç ve `supabase/verification/local_anti_cheat.py` |
| 5. Canlı tespit | sunucunun gördüğü işaretler Yönetim paneli → Güvenlik listesinde ("Oyunda olası hile") | `ArenaHub.signs`, `arena_signals`, `_security_scan_games` |

### Masa oyunları, yarışlar
| Ne | Nerede |
| --- | --- |
| Saçma hamle, yabancı, arayı uzatma, ayrılma, gizli bilgi, uyuyarak kazanma: 27 oyunun hepsine aynı saldırılar; oyuna özel hileler | `src/features/games/referee/__tests__/cheat.test.ts` (`npm test`; `TABLE_GAMES` listesindeki her oyuna kendiliğinden uygulanır) |
| Yalan söyleyen telefonlar gerçek Worker, Postgres ve hakemle: uydurma mesaj, veritabanı kapıları, aynı hamle iki kez, hattı çekmek, hiç oynamamak, internetin gidip gelmesi (beş kısa, bir uzun), hep birlikte kopmak | `node tools/games/cheat-tables.mjs <veritabanı> [1/3]` (üç parça aynı anda çalışabilir) |
| Maç sonucu, ağır çekim, erken "bitirdim", başkasının arabası: önce açık hali, sonra kapalı hali | `supabase/verification/local_table_cheats.py`, `tools/games/race-live.mjs` |
| Yarış kaydına azar azar eklenen değerler | `games/racing/engine/__tests__/verify.test.ts` |

Yeni bir arena oyunu `cheat.test.ts` listesine yazılmazsa `npm test` kırmızı olur; yazılınca saldırılar ona da kendiliğinden uygulanır.

## Bulunan ve kapatılan açıklar (2026-12-31)
| Açık | Ne yapılabiliyordu | Şimdi |
| --- | --- | --- |
| İkinci sunucu | Hakem, yeni sunucuda sonuç yoksa eski (hâlâ açık) sunucuya soruyordu. Hileci orada aynı odada 45 saniye tek başına bekleyip **istediği maçı hükmen kazanıyordu** (Kafa Topu'nda denenip doğrulandı; kapı on oyunun hepsine açıktı) | tek sunucuya sorulur |
| İnternet kapat-aç | geride olan her 19 saniyede bir dönerek maçı durduruyor, maç sonuçsuz bitip berabere sayılıyordu | maç boyunca toplam 30 saniye hak; bitince rakip kazanır |
| Hep birlikte çıkmak | sekiz oyunda bütün insanlar çıkınca maç duruyor, o anki skor sonuç oluyordu: öndeyken çıkan kazanıyordu | bir takımın son insanı çıkınca karşı taraf o anda kazanır; herkes aynı anda düşerse maç kimsenindir |
| Bilgisayara oynatmak | maça hiç gelmeyen ya da çoğunda olmayan kişi galibiyet ve jeton alıyordu | çıkan ya da toplam 30 saniyeden çok kopan oyundan düşer ve kaybeder, yerine bilgisayar oynamaz; kimsenin oynamadığı maç ödülsüz |
| Yabancı izleyici | herkese açık odanın maçını, odaya hiç girmeden ve "izleyici kapalı" iken izlemek; odadan ayrılanın oynamaya devam etmesi | yalnız odadaki oyuncu ve izleyici olarak girmiş kişi |
| İzleyiciden bilgi | ikinci hesap Gemideki Hain'de haini, Hangisi Sahte?'de saklananı 5 saniye geriden görüyordu | izleyiciye yalnız herkesin bildiği gönderilir |
| Geleceği bilmek | hokey ve Kafa Topu'nda sıradaki ekstranın ne olduğu, nerede ve ne zaman çıkacağı telefona gönderiliyordu; öteki oyunlarda sayılar tahmin edilebiliyordu | gönderilmez; her adıma dışarıdan rastgelelik katılır |
| Bir anda biten görev | Gemideki Hain'de bir program görevi yarım saniyede bitirebiliyordu | en az 1,5-2 saniye |

### Masa oyunları ve yarışlar (2026-12-31)
| Açık | Ne yapılabiliyordu | Şimdi |
| --- | --- | --- |
| Bilgisayara kazandırmak | hattını çeken ya da hiç oynamayan kişinin yerine bilgisayar oynuyor, kazanırsa galibiyet, jeton ve fiş onun oluyordu (sıralı oyunların çoğu) | maç bittiğinde yerinde olmayan ayrılmış sayılır; iki kişilikte 2 dakika dönmeyen kaybeder; üst üste 4 sırasını kaçıran, rakibi oynuyorsa oyundan düşer |
| Ağır çekim (Rüzgâr Kuryeleri) | oyunu yavaşlatıp ya da aynı yolu defalarca deneyip en iyi turu yollamak; hiç denetim yoktu | sunucu saatinden 10 sn + yüzde 5'ten çok geride kalan tur reddedilir |
| Erken "bitirdim" (Racing) | bitiş işaretini önceden yollayıp ağır çekim denetimini boşa çıkarmak | turun kendi süresinden önceki işaret sayılmaz; kayıt işaretten sonra 25 saniye içinde gelmeli |
| Başkasının arabası (Racing) | bekleme odasında araba seçmeden, sahip olunmayan arabayla yarışmak | yalnız kendi arabası |
| Kaydı şişirmek (Racing) | kontrol noktalarına izin verilen payı her seferinde eklemek (iki turda 0,3 sn ve 16 drift puanı) | payların toplamı da sınırlı |
| Arayı uzatmak | Pişti, Batak, Tavla: "hazırım" art arda basılınca ara uzuyordu | saat ilk halinde kalır |
| Blöf | son kağıdını atıp çıkan, eli kazanabiliyordu | çıkan kazanamaz |
| Renk Fırtınası | uyuyanın kısa süresi sıradaki dürüst oyuncuya geçiyordu | kısa süre yalnız uyuyana |
| İsim Şehir | saçma kelimelerle ilk saniyede "dur" demek; rakibin listede olan doğru kelimesini reddetmek; ayrılanın oyu; "ali" ile "ali." iki ayrı kelime sayılıyordu | sürenin dörtte biri geçmeden durdurulmaz; listedeki kelime reddedilemez; ayrılanın oyu sayılmaz; tek kelime sayılır |
| Çiz ve Tahmin Et, Yasak Kelime | programla bütün kelime listesini saniyede denemek; tek tahminde birçok kelime | art arda 6 tahmin, sonra 2,5 / 1,5 sn bekleme; Yasak Kelime'de tek tahmin tek söz |
| Çizmeden puan | sırası gelince ne kelime seçen ne çizen, harflerden bulununca puan alıyordu | seçmeyen ve çizmeyen puan almaz |
| Yasak kelimeyi gizlemek | "k1t@p", tersten yazmak, başka alfabenin harfi | hepsi yakalanır |
| Tek başına devam | Bil Bakalım ve Hafıza, herkes çıkınca tek kişiyle sürüyordu | maç biter, kalan kazanır |
| Basket Atışı | bozuk bir atış hakemi hataya düşürüyordu | reddedilir |

## İşaretler (`security_events`, tür `game_cheating`)
`refused` uygulamanın göndermeyeceği bir mesaj · `flooding` mesaj yağmuru · `dropping` çok sık kopan hat · `stalling` geri dönmeyip hükmen kaybeden, hattı birden çok kez kopan · `absent` maçın çoğunda yok ·
`given_away` bir günde aynı kişi hep ayrıldığı için altı ya da daha çok galibiyet · `arranged` aynı kişiler bir günde on ya da daha çok, çok kısa maç yapmış ve galibiyetler sırayla dönmüş. Kopan hat kötü internet de olabilir: tek işaret kanıt değildir, tekrarlayan işarete bakılır.

## Hâlâ mümkün olanlar (açıkça)
- **Kendi telefonunu değiştiren biri** kendi ekranına gelen bilgiyi daha iyi kullanabilir: nişan yardımı, Hırsız Polis'te bütün haritayı görmek, Hangisi Sahte?'de turda gördüğü eşyaları sonrakilerle karşılaştırmak. Bu bilgi oyunun çizilmesi için gereklidir.
- İki arkadaş telefonla konuşabilir; Körebe izleyicisi beş saniye geriden her şeyi görür.
- Maçta giyilen mağaza görünümü (kafa, forma, iz) telefonun sözüdür: satın alınmamış bir görünüm giyilebilir, oyuna etkisi yoktur.
- Anlaşmalı oyun (bilerek yenilmek) engellenemez; aynı kişilerle 10 maçtan sonra jeton yarıya, 20'den sonra sıfıra iner; arkadaş odaları günde 5 maç jeton verir ve sıralamaya girmez (`GAME-STATS.md`); `given_away` ve `arranged` gösterir.
- **Yarışın bitiş anında internet yoksa** telefon sonucu yaklaşık yarım dakika kendiliğinden yeniden yollar; sunucu 10 sn + yüzde 5'ten geç geleni yine de reddeder, çünkü ağır çekimden ayırt edemez.
- **Kopma payı:** 30 saniyelik kopma payı içinde biten maçta kopan kişi oynamış sayılır (kötü internet için).
- **Hep aynı sonucu veren fizik:** Bilardo, Bowling, Mini Golf, Basket Atışı'nda aynı atış hep aynı sonucu verir; bir program kusursuz atışı bulup tekrarlayabilir. Sunucu atışın kurallara uyduğunu bilir, insan eli olup olmadığını bilemez. Yarışlarda da program kusursuz bir tur yapabilir.
- **Rüzgâr Kuryeleri tek başına:** yolun numarasını telefon seçer; kolay yolu arayıp bulan listede öne geçer (hesaplanan fark 1,5 saniye kadar).
- **Satranç, Dama gibi oyunlarda** başka bir programa sorup oynamak görülemez.
- **İsim Şehir iki kişiyken** kitapta olmayan doğru bir kelimeyi rakip tek başına reddedebilir.
- **Yasak Kelime'de** kelimenin yabancı dildeki karşılığını söylemek; Vampir Köylü'de oyun dışında konuşup rolleri paylaşmak.
