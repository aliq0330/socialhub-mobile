# Oda sunucusu: mekanlarda yürüme Cloudflare'da (2026-12-23)

3D mekanlarda **hareket, ifade, "odada kim var" ve oda ipuçları** artık Supabase Realtime yerine Cloudflare'dan geçer. Neden: Supabase her alıcıyı ayrı mesaj
sayar; Cloudflare giden mesajdan ücret almaz (`docs/COST-PLAN.md`). **Mesajların kendisi, oda kaydı, üyelik ve yetki Supabase'de kalır.**

| Parça | Yer |
| --- | --- |
| Worker + oda başına bir Durable Object | `server/rooms/` → `wss://socialhub-rooms.aliq0330.workers.dev` |
| Ortak paket biçimi ve kontroller (saf TypeScript) | `src/features/world/engine/relayProtocol.ts` |
| Uygulama tarafı (`WorldTransport`) | `src/features/world/services/cloudflare/relayTransport.ts` |
| Seçim | `EXPO_PUBLIC_MOVEMENT_PROVIDER` (boş = `cloudflare`), adres `EXPO_PUBLIC_ROOMS_URL` |

## Nasıl çalışır
1. Telefon önce Supabase'de odaya katılır (eskisi gibi), sonra `/room/<oda id>?e=<epoch>` adresine `sh1, <erişim jetonu>` alt protokolleriyle bağlanır (jeton adreste yer almaz).
2. Worker jetonla `can_use_room_channel('room:<id>')` sorar: özel Realtime kanalının kuralının aynısı. Üye değilse 403, jeton geçersizse 401, Supabase'e ulaşılamazsa 503.
3. Oda nesnesi paketleri diğer üyelere iletir ve katılan/ayrılan oldukça listeyi gönderir. Boşta uyur (hibernation).

## İzleyiciler, seyrek hareket, bir kez söylenen yürüyüş (2026-12-28)
- Telefon yürürken saniyede **4** paket gönderir (önce 12,5), dururken 10 saniyede bir. Alan taraf 320 ms geriden çizer ve gecikmeye göre 120-700 ms arasında ayarlar.
- Masaya, bara ya da koltuğa dokununca **tek mesaj** gider: yolun kendisi. Her telefon aynı yürüyüşü kendisi çizer (`engine/route.ts`).
- **İzleyici** aynı hattı kullanır ama yer göndermez, listede yoktur; hareketi saniyede en çok 2 kez alır. Kişilere yalnız izleyici sayısı söylenir. İfadesi uçar, dansı yoktur.
- Kimin izleyici olduğunu `room_channel_role` söyler. Koltuklar değişince veritabanı sıra numarasını gönderir (`rev`).
- Ölçüm (`tools/rooms/crowd.mjs`, bu makinede 16 kişi + 34 izleyici, hepsi hareketli): bütün kontroller geçti. Telefon ve gerçek internet hakkında bir şey söylemez.

## Uygulamadan çıkan kişi: 60 saniye "Uzakta" (2026-12-28)
- Uygulama arka plana geçerken telefon son yerini `['w', MovePacket]` ile söyler. Sunucu bağlantıyı kapatır, karakteri `AWAY_MS` (60 sn) listede `away: true` ile tutar; adının yanında "Uzakta" yazar. Sonradan girenlere yerini sunucu söyler.
- Dönünce kaldığı yerden sürer, dönmezse silinir. "Odadan ayrıl", atılma ve bağlantının kendiliğinden kopması bekletilmez: karakter hemen gider. Aynı hesap başka cihazdan da içerideyse bekletme yoktur.
- iPhone'un `inactive` durumu (bildirim, Denetim Merkezi) çıkış sayılmaz.
- Süre, veritabanındaki 75 sn'lik üyelikten kısa kalmalıdır. 45 sn'den uzun ayrılıkta telefon önce odaya yeniden katılır. Supabase yedeğinde (`EXPO_PUBLIC_MOVEMENT_PROVIDER=supabase`) bekletme yoktur.

## Sunucunun denetledikleri
- Hareket ve ifade yalnız **gönderenin kendi adıyla** kabul edilir (Supabase kanalında bu denetlenemiyordu).
- `kicked` ve `room_closed` yalnız veritabanı da öyle diyorsa iletilir; atılan kişinin bağlantısı kesilir.
- Üyelik her kişi için en çok dakikada bir yeniden sorulur (tur başına 20 kişi); jeton 5 dakikada bir tazelenir.
- Saniyede 40 çerçeve (patlama 80), çerçeve en çok 1 KB, odada 220 bağlantı, kişi başı 3; 45 sn sessiz bağlantı kapatılır.
  Veritabanına sordurtan çerçeveler (jeton, atma, kapatma) ayrıca saniyede 0,5 (patlama 10) ile sınırlıdır.
- Gizli anahtar yoktur: yalnız herkese açık Supabase adresi ve yayınlanabilir anahtar.

## Oyunların canlı görüntüleri (2026-12-24)
Aynı Worker'da ikinci bir oda türü: `/topic/<konu>` (`server/rooms/src/topic.ts`, konu adları `src/core/relay/topics.ts`, uygulama tarafı `src/core/relay/topicLine.ts`).

| Konu | Kim gönderir | Kim alır | Supabase'e sorulan |
| --- | --- | --- | --- |
| `game:<oda>:ghost` (Racing ve Rüzgâr Kuryeleri hayaletleri) | odadaki yarışçılar, yalnız kendi adıyla | aynı yarışçılar | `can_use_subway_ghost` |
| `game:<oda>:lobby` (3D bekleme odasında yürüme, `docs/GAME-LOBBY.md`) | odadakiler, yalnız kendi adıyla | odadakiler | `can_use_game_topic` (`game:<oda>`) |
| `game:<oda>:draw:<çizen>` (Çiz ve Tahmin Et) | yalnız çizen | odadakiler | `can_use_draw_topic` |

- Sonucu etkilemez: yarışı doğrulayıcı, çizim oyununu hakem yönetir. Hat koparsa oyun sürer; hat kendiliğinden geri gelir (0,5 sn'den 15 sn'ye uzayan aralıklarla).
- Sınırlar: hayalet paketi 4 KB, bekleme odası paketi 300 karakter (konuda 40 bağlantı, izin dakikada bir), çizim 200 KB, saniyede 25 çerçeve (patlama 60), konuda 120 bağlantı, kişi başı 3. Jeton yalnız yenilenince gönderilir. İzin 5 dakikada bir yeniden sorulur.
- Geri dönüş: `EXPO_PUBLIC_GAMES_LIVE_PROVIDER=supabase` + güncelleme (mekanlardan bağımsız). Aynı yarışta herkes aynı yolda olmalıdır; eski sürümdeki telefonun hayaleti görünmez.

## Canlı haberler: sohbet, "yazıyor…", gelen kutusu, sıra tabanlı oyunlar (2026-12-24)
"Yeni mesaj var", "oyun değişti" gibi haberleri **veritabanı yazar**; Cloudflare yalnız taşır. Mesajın kendisi Supabase'de kayıtlıdır, haber kaybolsa da mesaj kaybolmaz.

| Konu | İçerik | Kim dinler (Supabase'e sorulan) |
| --- | --- | --- |
| `chat:<sohbet>` | mesaj, tepki, okundu, üyelik, "yazıyor…" | üyeler (`can_use_chat_topic`) |
| `inbox:<kullanıcı>` | sohbet listesi, rozet, zil | yalnız sahibi (`can_use_chat_topic`) |
| `game:<oda>` | "oyun değişti" (durum her zaman `game_state` ile alınır) | odadakiler (`can_use_game_topic`) |
| `room:<oda>:chat` | mekan sohbeti: yeni ve silinen mesaj; koltuklar | odadakiler ve izleyiciler (`can_use_room_channel`) |
| `crew:<grup>` | grup sohbeti, ifade ve dans (yalnız kendi adıyla) | gruptakiler (`can_use_crew_topic`) |

1. Tetikleyiciler eskisi gibi `_emit` çağırır. Haberler `live_outbox`'ta toplanır; işlem tamamlanınca **tek istekle** (`pg_net`) Worker'ın `/push` adresine gider. İşlem geri alınırsa hiçbir şey gitmez.
   Buradaki hiçbir hata mesajın kaydını bozmaz.
2. `/push` yalnız ortak sırla açılır (`live_link.secret` = Worker'daki `LIVE_PUSH_SECRET`). Telefon bu konulara yalnız "yazıyor…" gönderebilir, o da kendi adıyla. Sahte mesaj uyduramaz.
3. Gruptan çıkarılanın bağlantısı hemen kesilir. Mekan sohbetinde birbirini engelleyenlere haber gitmez (`x` alanı; telefona hiç iletilmez).
4. **Yedek:** Worker'a 4 saniye ulaşılamazsa (yeniden başlama, günlük hak bitmesi, bağlantı kurulmamış) telefon Supabase Realtime'dan dinler, Cloudflare dönünce kendiliğinden geri geçer (`src/core/relay/live.ts`).
   Bunun için veritabanı şimdilik haberi iki yere de verir; eski sürümler de çalışmaya devam eder. Herkes yeni sürüme geçince `update live_link set supabase = false` Supabase tarafını kapatır (yedek de kapanır).
5. Açık sohbet ayrıca dakikada bir eksik mesaj var mı diye bakar.

**Bağlantının kurulması:** yayın akışındaki `tools/workers/link-live.mjs` sırrı üretir, iki tarafa yazar, veritabanına bir deneme isteği attırır ve ancak 200 gelirse açar. Olmazsa sırrı Worker'dan siler; telefonlar Supabase'de kalır.
Sır hiçbir yerde görünmez. Değiştirmek için Worker'daki `LIVE_PUSH_SECRET` silinip yayın yeniden çalıştırılır.

**Geri dönüş:** güncellemesiz, tek SQL: `update public.live_link set enabled = false` ve Worker'daki `LIVE_PUSH_SECRET`'i silmek (yalnız ilki yapılırsa telefonlar Cloudflare'a bağlı kalır ve haber gelmez).
Ya da `EXPO_PUBLIC_HINTS_PROVIDER=supabase` + güncelleme.

## Yükleme (deploy)
**Otomatik:** `main`'e birleştirmede `.github/workflows/deploy.yml` içindeki `rooms` işi, **yalnız sunucunun kodu değiştiyse** yükler (`tools/workers/deploy.mjs`: `/health` çalışan
sürümün parmak izini söyler, aynıysa atlar). Uygulama güncellemesi ondan sonra yayınlanır.
GitHub → Settings → Secrets and variables → Actions: `CLOUDFLARE_API_TOKEN` ("Edit Cloudflare Workers" şablonu) ve `CLOUDFLARE_ACCOUNT_ID`. Biri yoksa adım
uyarı verip atlar. Her yükleme açık oda bağlantılarını düşürür; telefonlar kendiliğinden yeniden bağlanır. Anahtar süresi dolunca (ilk anahtar: 2027-12-23)
yenisi aynı secret'a yazılır.

**Elle** (bulut oturumunda anahtar ağ geçidinde eklenir, `NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt`):
```bash
npm ci --prefix server/rooms
CLOUDFLARE_ACCOUNT_ID=<hesap id> CLOUDFLARE_API_TOKEN=proxy-injected node tools/workers/deploy.mjs server/rooms https://socialhub-rooms.aliq0330.workers.dev
```

## Geri dönüş
EAS `preview` ortamına `EXPO_PUBLIC_MOVEMENT_PROVIDER=supabase` ekleyip güncelleme yayınlamak yeter. Aynı odadaki herkes aynı yolda olmalıdır: eski sürümü açık
kalan bir telefon, yeni sürümdekileri odada görmez.

## Ücretsiz plan sınırı
Günde 100 bin istek (gelen 20 mesaj = 1 istek) ve 13 bin GB-s: hesaba göre günde yaklaşık 8 dolu 10 kişilik oda-saati. Aşılırsa fatura gelmez, o gün istekler hata
verir. Aynı hak hesaptaki diğer Worker'larla (Promptly) paylaşılır.

## Denemeler
- `npm test`: protokol ve bağlantı birim testleri.
- `node tools/rooms/relay-check.mjs`: gerçek Worker (`wrangler dev`) + sahte Supabase + gerçek WebSocket, 35 kontrol (mekan, uzakta bekleme, hayalet, bekleme odası, çizim; sunucu yeniden başlayınca geri bağlanma dahil).
- `node tools/rooms/live-check.mjs <boş yerel veritabanı>`: gerçek Postgres (bütün migration'lar) → gerçek Worker → uygulamanın kendi servisleri, 31 kontrol. Tek taklit parça `pg_net`'in taşımasıdır; gerçeği yayında denenir.
- `supabase/verification/local_live_hints.py`: migration, yetkiler, geri alma (42 kontrol, CI'da da çalışır).
- Mekanlar: sahip iki kişinin birbirini gördüğünü bildirdi (2026-12-24). **Doğrulanmadı:** hayaletler ve çizim gerçek telefonlarda.
