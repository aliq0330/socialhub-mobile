# Hile denetimi

Kural: hilenin işe yaramaması. Sunucu karar verir, telefon yalnız ister. Fark edilen şeyler yönetim paneline yazılır; **kimse otomatik cezalandırılmaz**, karar sahibindir.
Birinci aşama (2026-12-31): on arena oyunu. Masa oyunları ve yarışlar sonraki aşama.

## Beş aşama ve nerede çalıştığı
| Aşama | Ne yapar | Nerede |
| --- | --- | --- |
| 1. Sahte hamle | bozuk ve imkansız girdiler, çapraz koşu, rastgele oynanan bütün maçlar | `src/features/games/kit/arena/__tests__/cheat.test.ts` (`npm test`) |
| 2. Gizli bilgi | her koltuğa ve izleyiciye gönderilen veri | aynı dosya |
| 3. Hileci maçlar | gerçek Worker (workerd), gerçek Postgres, gerçek hakem; yalan söyleyen telefonlar | `node tools/games/cheat-arena.mjs` (yaklaşık yarım dakika) |
| 4. Jeton, fiş, ödül | oynanmayan maçın ödülü, fişli masadan kaçma, veritabanının kapıları | aynı araç ve `supabase/verification/local_anti_cheat.py` |
| 5. Canlı tespit | sunucunun gördüğü işaretler Yönetim paneli → Güvenlik listesinde ("Oyunda olası hile") | `ArenaHub.signs`, `arena_signals`, `_security_scan_games` |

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

## İşaretler (`security_events`, tür `game_cheating`)
`refused` uygulamanın göndermeyeceği bir mesaj · `flooding` mesaj yağmuru · `dropping` çok sık kopan hat · `stalling` geri dönmeyip hükmen kaybeden, hattı birden çok kez kopan · `absent` maçın çoğunda yok ·
`given_away` bir günde aynı kişi hep ayrıldığı için altı ya da daha çok galibiyet · `arranged` aynı kişiler bir günde on ya da daha çok, çok kısa maç yapmış ve galibiyetler sırayla dönmüş. Kopan hat kötü internet de olabilir: tek işaret kanıt değildir, tekrarlayan işarete bakılır.

## Hâlâ mümkün olanlar (açıkça)
- **Kendi telefonunu değiştiren biri** kendi ekranına gelen bilgiyi daha iyi kullanabilir: nişan yardımı, Hırsız Polis'te bütün haritayı görmek, Hangisi Sahte?'de turda gördüğü eşyaları sonrakilerle karşılaştırmak. Bu bilgi oyunun çizilmesi için gereklidir.
- İki arkadaş telefonla konuşabilir; Körebe izleyicisi beş saniye geriden her şeyi görür.
- Maçta giyilen mağaza görünümü (kafa, forma, iz) telefonun sözüdür: satın alınmamış bir görünüm giyilebilir, oyuna etkisi yoktur.
- Anlaşmalı oyun (bilerek yenilmek) engellenemez; aynı kişilerle 10 maçtan sonra jeton yarıya, 20'den sonra sıfıra iner; arkadaş odaları günde 5 maç jeton verir ve sıralamaya girmez (`GAME-STATS.md`); `given_away` ve `arranged` gösterir.
