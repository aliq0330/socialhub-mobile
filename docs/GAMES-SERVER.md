# Gerçek zamanlı oyunların sunucusu (Cloudflare)

`server/games/`: adı `socialhub-games` olan Worker. On arena oyunu (Hava Hokeyi, Kafa Topu, Körebe, Gemideki Hain, Yakan Top, Dev Top, Efsane Geçitler, Hangisi Sahte?, Hırsız Polis, Balon Savaşı),
Okey ve hakemli 26 oyun (kart, tahta, kelime, bilgi, fizik: `docs/TABLE-SERVER.md`) burada oynanır; Racing ve Rüzgâr Kuryeleri'nin sonuçlarını da burası kontrol eder. Mekanların sunucusundan (`socialhub-rooms`, `docs/ROOMS-SERVER.md`) ayrıdır: bir oyunun değişmesi mekanlardaki bağlantıları kesmez.

Oyun kuralları burada yazılı değildir. Aynı ortak kod çalışır: `src/features/**/engine`, `server/arena/src/arena.ts`, `server/okey/src/connect.ts`,
`src/features/games/games/okey/room/manager.ts`. Eski Node sunucuları (`server/arena`, `server/okey`) aynı dosyaları kullanır ve geri dönüş yolu olarak durur.

| Adres | Nesne | Kim girer |
| --- | --- | --- |
| `/arena?room=<oda>` | `Arena`: oyun odası başına bir tane | jeton WebSocket protokolünde gelir; Worker nesneyi uyandırmadan önce Supabase'e sorar (`/auth/v1/user` + `game_state`) |
| `/arena/result?room=&session=` | aynı nesne | sonuç gizli değildir; hakem (`game-referee`) sorar. Sonuç saklanır, nesne uyusa da 30 dakika durur |
| `/okey`, `/okey/status` | `Okey`: tek nesne | Supabase girişi |
| `/table?room=<oda>` | `Tables`: birçok masa bir nesnede (`t0`…) | Supabase girişi + odada olmak |
| `/table/back`, `/table/status` | aynı nesne | `back`: yalnız hakem, ortak sırla; `status` herkese açık (sayılar) |
| `/race?game=racing\|subway` | `Races`: istek başına bir tane, hiçbir şey saklamaz | Supabase girişi (POST) |
| `/health` | | `ok <sürüm parmak izi>` |

- **Okey artık ortak odalarda** (2026-12-25): `/table` üzerinden oynanır. `/okey` yalnız güncellenmemiş uygulamalar içindir.
- **Sesli sohbet:** kuralı olan oyunlarda kimin konuşabileceğini bu sunucu, `VOICE` bağlantısıyla ses sunucusuna söyler (`docs/VOICE.md`).
- **Uyku:** kimse yokken saat durur, nesne uyur, ücret işlemez. Maç sürerken durum bellektedir: **yükleme veya yeniden başlama arena maçını keser** (eskisi gibi).
  Okey ve kart masaları saklanır ve kaldığı yerden sürer.
- **Kopan telefon:** Cloudflare protokol düzeyinde yoklama göndermez; telefon belli bir süre hiç ses vermezse kopmuş sayılır (arena 20 sn, Okey 30 sn).
  5 saniyedir susan telefona ara resimler gönderilmez.
- **Sınır:** bir adresten dakikada 120 bağlantı (`DOOR`). Okey tek nesne olduğu için tek işlemci çekirdeğiyle sınırlıdır; bir masada birkaç saniyede bir hamle olduğundan binlerce masaya yeter
  (hesap, ölçüm değil). Daha fazlası gerekirse masalar bölünür.

## Yarışların sonucu (Racing, Rüzgâr Kuryeleri)
Eklendi 2026-12-25 (sahibin isteği: "Onları da taşı, hiçbiri kalmasın Supabase'de"). Telefon bitirdiği yarışın bandını (bastığı tuşlar) gönderir; sunucu bandı oyunun kendi motoruyla yeniden oynatır ve
**kendi bulduğu** süreyi yazar, telefonun söylediğini değil. Kurallar `src/features/games/games/raceJudge.ts`, kapı `server/games/src/races.ts`, telefon tarafı `services/sendRun.ts`.
1. `race_open` (`20270207000000_race_judge.sql`) oyuncunun kendi girişiyle sorulur: kim, bu yarış hâlâ bitirilebilir mi, hangi pist/ayar/sıra. Hız sınırı da oradadır.
2. Band yeniden oynatılır (10–40 ms işlemci). Bu iş bir nesnede yapılır, çünkü ücretsiz planda Worker'ın kendisi istek başına yalnız 10 ms düşünebilir, nesne 30 saniye.
3. Sonuç `okey-bank` üzerinden yazılır (`racing_submit_record`, `subway_submit_record`). Reddedilirse yalnız bizim kodlarımız (`too_fast` gibi) telefona döner.

Supabase'e yarış başına iki istek gider (`race_open`, `okey-bank`); bandı oynatma yükü artık orada değildir. **Geri dönüş yolu:** `racing-verify` ve `subway-verify` Edge Function'ları duruyor; telefon Cloudflare'a ulaşamazsa ya da uygulama eskiyse onlar kontrol eder.
Motor değişince eskisi gibi `npm run racing:verifier` / `npm run subway:verifier` de çalıştırılır; iki yol aynı kuralı uygulamalıdır.

## Okey'in fişleri ve sonuçları
Supabase yönetici anahtarı (`service_role`) Cloudflare'a **konmaz**. Okey, `okey-bank` Edge Function'ına sorar; o yalnız on iş yapar: Okey için beş (fiş kontrolü, giriş alma, iade, sonuç yazma, hamle kaydı), ortak masalar için üç (`table_open`, `table_who`, `table_put`), yarışlar için iki (sonuç yazma).
İki tarafın ortak sırrı `OKEY_BANK_SECRET`'i yayın akışı bir kez üretir ve iki tarafa koyar (`tools/workers/share-secret.mjs`); kimse görmez, hiçbir yere yazılmaz.
Yayın akışındaki Supabase jetonunun buna yetkisi yoksa yayın durmaz, uyarı yazar: Okey oynanır ama fişli masa açılmaz ve sonuçlar kaydedilmez (`/okey/status` → `chips: false`).
Yazılamayan sonuç nesnede saklanır, 30 saniyede bir yeniden denenir (veritabanı aynı sonucu iki kez saymaz).

## Yükleme ve geri dönüş
- `main`'e birleştirmede `deploy.yml` içindeki `games` işi, yalnız kod değiştiyse yükler. Hakem ve uygulama onu bekler.
- **Plan:** ücretsiz plan birkaç kişilik denemeye yeter (hesap: günde yaklaşık 40 tane 5 kişilik arena maçı). Hak biterse o gün mekanlar, hayaletler
  ve çizim de durur; 03.00'te (Türkiye) yenilenir. Gerçek kullanıcılara açılmadan önce Workers Paid (5 $/ay) alınmalıdır; kodda değişiklik gerekmez.
- Geri dönüş (arena; Render servisinin adı eski, adresi ondan geliyor): `EXPO_PUBLIC_GAMES_URL=wss://nightfall-server-73fm.onrender.com` ile uygulama güncellemesi. Hakem yalnız **bir** sunucuya sorar
  (2026-12-31'e kadar eskisine de soruyordu: hileci orada tek başına bekleyip hükmen galibiyet alabiliyordu, `docs/ANTI-CHEAT.md`). Geri dönülürse fonksiyonun `ARENA_URL` değeri de aynı anda değiştirilir. Render sahibin onayıyla kapatılır.
- Aynı maçtaki herkes aynı sunucuda olmalıdır: eski sürümdeki telefon yeni sürümdekiyle buluşamaz.

## Denemeler
```bash
npm run typecheck --prefix server/games
CLOUDFLARE=1 node tools/games/arena-live.mjs 9 60       # on arena oyunundan (10 60 = hepsi birer maç)
CLOUDFLARE=1 node tools/okey/live-match.mjs                 # dört oyuncu; kopma, bilgisayarın devralması, geri dönüş
node tools/games/table-live.mjs tables cards                # ve board, words, sport: ortak masanın oyunları, yerel Postgres ile (docs/TABLE-SERVER.md)
node tools/games/race-live.mjs races                       # iki yarış oyununun hakemi: bütün yarışlar, hileli bantlar, geri dönüş yolu
```
`CLOUDFLARE=1`, Worker'ı Cloudflare'ın kendi çalıştırıcısıyla (workerd) bu bilgisayarda açar.

NIGHTFALL 2026-12-28'de kaldırıldı: `NightfallMatch` ve `NightfallLobby` nesneleri `wrangler.jsonc` içindeki `v4` göçüyle silinir.

**Sonuçlar (2026-12-24)**
| Nerede | Ne | Sonuç |
| --- | --- | --- |
| Yerelde, workerd | dokuz arena oyunundan (9 60 = hepsi birer maç), aynı anda | 14/14 kontrol; bir çekirdeğin %7'si |
| Yerelde, workerd | dört kişilik Okey | 17/17 kontrol (fişsiz, misafir girişiyle) |

**Doğrulanmadı:** telefon; gerçek hesaplarla arena ve Okey (Cloudflare'da); fişli Okey masası; ikiden çok maçın aynı anda gerçek Cloudflare'da oynanması.

## Who may write to whom
Beside the voice server the database is told too (`game_talk_set`, through `okey-bank`), when it changes and now and then: `docs/MATCH-TALK.md` §3.
