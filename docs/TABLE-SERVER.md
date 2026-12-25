# Ortak masa sunucusu: kart oyunları Cloudflare'da

Eklendi 2026-12-25 (sahibin isteği: "Peki diğer kart oyunlarını da Okey gibi yapmak"). Altı kart oyununun maçı artık Supabase hakeminde değil, açık bir hat üzerinden Cloudflare'da yönetilir:
**Pişti, Batak, King, 51, Blöf, Renk Fırtınası.** Odalar, davetler, hızlı eşleşme, fişler, mağaza, ödüller ve hesaplar Supabase'de aynen durur; kurallar ve ekranlar değişmedi.

## Neden
Eski yolda her hamlede bir Edge Function çağrısı, iki veritabanı çağrısı ve odadaki her telefonun durumu yeniden okuması vardır. Yeni yolda durum sunucunun belleğindedir; veritabanına maçın
başında ve sonunda birer kez gidilir. Telefon da artık her hamleden sonra veritabanını okumaz: yeni görüntü hattan gelir.

## Parçalar
| Ne | Nerede |
| --- | --- |
| Masa kuralları (saf kod, Cloudflare'dan habersiz): kim oturuyor, saat, bilgisayarın devralması, bitiş | `src/features/games/table/hub.ts` (`TableHub`) |
| Mesajlar | `table/wire.ts` · telefonun hattı `table/link.ts` (`TableLink`) · ekrandaki resme ekleme `table/overlay.ts` |
| Yedek | `table/ring.ts` |
| Cloudflare nesnesi | `server/games/src/tables.ts` (`Tables`), Worker `socialhub-games` (`docs/GAMES-SERVER.md`) |
| Hangi oyunlar | `table/wire.ts` `TABLE_GAMES`, motorlar `games/tables.ts`; veritabanında `table_games` |
| Veritabanı | `20270204000000_game_tables.sql`: `table_open`, `table_who`, `table_put`, `table_lost`, `referee_open` |

Kuralları yine oyunun tek motoru uygular (`games/<id>/engine/engine.ts`, `docs/GAME-REFEREE.md`): sunucu, eski hakem, "bilgisayara karşı" ve testler aynı dosyayı çalıştırır.

## Bir maç
1. Oda ve maç her zamanki gibi Supabase'de kurulur. Oda ekranı `wss://…/table?room=<oda>` hattını açar; jeton WebSocket protokolünde gelir, Worker kim olduğunu Supabase'e sorar.
2. Masa ilk gelen için `table_open` ile maçı alır (`game_sessions.judge = 'table'`) ve dağıtır. Herkes yalnız kendi görüntüsünü (`view()`) alır.
3. Hamle hattan gider (`{t:'act', id, a}`), sunucu motora sorar, yeni görüntüyü herkese yollar. Aynı `id` iki kez sayılmaz; saniyede 4 hamleden fazlası beklemeye alınır.
4. Süreyi sunucunun kendi saati tutar.
5. Biten maç `table_put(…, 'end')` ile bir kez yazılır: sonuç, fiş, ödül, görev, hepsi eski yolun fonksiyonlarıyla. Yazılamazsa bellekte ve yedekte durur, yeniden denenir.

## Kopma, ayrılma, boş masa
- **Hattı kopan:** 30 saniye beklenir, sonra onun yerine **bilgisayar** oynar (motorun kendi `bot`'u, orta seviye). Ekranda "… için bilgisayar oynuyor" yazar. Dönen kişi yerini hemen geri alır.
- **Odadan ayrılan:** eskisi gibi maçtan çıkar (motorun `leave` kuralı, kayıp yazılır).
- **Herkes koptu:** 3 dakika sonra maç veritabanına geri konur (`judge = 'free'`). İlk dönen onu kaldığı yerden sürdürür. Kimse dönmezse odayı Supabase'in eski temizliği kapatır.
- **Sunucu yeniden başladı** (yükleme, arıza): telefonlar yeniden bağlanır, maç yedekten sürer. En kötü durumda son 1,5 saniyenin hamlesi geri alınır.

## Bir maçın tek hakemi vardır
`game_sessions.judge`: boş (henüz kimse) · `table` (`table_at`'teki nesne) · `free` (geri kondu, ilk gelen alır) · `referee` (Edge Function, maç sonuna kadar). Satır kilidi altında değişir;
iki yol aynı anda sorarsa tam olarak biri alır.

**Geri dönüş yolu eski hakemdir** (`game-referee`), kaldırılmadı:
- Hattı hiç çalışmayan telefon (ilk görüntü 12 saniyede gelmezse, sonradan 60 saniye koparsa) ve hattı bilmeyen **eski uygulama** hamlesini hakeme gönderir. Hakem maçın masada olduğunu görür,
  masadan geri ister (`POST /table/back`, ortak sır `OKEY_BANK_SECRET`); masa durumu yazar, öbür telefonlara söyler, maç hakemde biter.
- Masaya 60 saniye ulaşılamazsa `table_lost` maçı son yazılan durumdan hakeme verir. (Maç hiç yazılmadıysa yeniden dağıtılır.)
- **Bir oyunu geri almak:** `update public.table_games set is_on = false where game_id = '…';` Yeni maçlar eski yoldan gider; uygulama güncellemesi gerekmez.

## Maliyet için alınan kararlar
- Birçok masa **tek nesnede** durur (`TABLE_OBJECTS`, bugün 1). Kalabalıkta sayı artırılır; süren maçlar olduğu nesnede kalır (`table_at`), yenileri dağılır.
- **Yedek tek satır:** 1,5 saniyede bir, değişen bütün maçlar birlikte 32 satırlık bir halkaya yazılır; silme yoktur. Sessiz maç halkadan düşmeden önce yeniden taşınır.
- Hat açıkken telefon veritabanını 5 dakikada bir sorar (odada olduğu bilinsin diye).
- Maç ve bağlı telefon yokken saat kurulmaz, nesne uyur.

## Güvenlik
- Yönetici anahtarı Cloudflare'da yoktur; `Tables` veritabanına yalnız `okey-bank` Edge Function'ının izin listesindeki üç işlevle ulaşır. `table_*` işlevlerini uygulama çağıramaz (yalnız `service_role`).
- Odada olmayan giremez; izleyici izleyici görüntüsü alır, hamle yapamaz. Başkasının eli, deste ve motorun durumu hiçbir mesajda yoktur.

## Denemeler
```bash
node --test "src/features/games/table/__tests__/*.test.ts"
# yerel Postgres (docs/TESTING_GUIDE.md): bütün migration'lar, sonra
node supabase/verification/local_referee.mjs tables none
node supabase/verification/local_game_tables.mjs tables     # kim neyi çağırabilir, tek hakem, geri dönüş (ayrı bir veritabanında: sonunda migration'ı geri alıp yeniden kurar)
node tools/games/table-live.mjs tables                      # gerçek workerd + gerçek Postgres + ayrı süreçlerde oyuncular, yaklaşık 75 sn
```
