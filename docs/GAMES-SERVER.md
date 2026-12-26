# Gerçek zamanlı oyunların sunucusu (Cloudflare)

`server/games/`: adı `socialhub-games` olan Worker. NIGHTFALL, dokuz arena oyunu (Hava Hokeyi, Kafa Topu, Körebe, Gemideki Hain, Yakan Top, Dev Top, Ejderha Geçidi, Hangisi Sahte?, Hırsız Polis)
Okey ve hakemli 26 oyun (kart, tahta, kelime, bilgi, fizik: `docs/TABLE-SERVER.md`) burada oynanır; Racing ve Rüzgâr Kuryeleri'nin sonuçlarını da burası kontrol eder. Mekanların sunucusundan (`socialhub-rooms`, `docs/ROOMS-SERVER.md`) ayrıdır: bir oyunun değişmesi mekanlardaki bağlantıları kesmez.

Oyun kuralları burada yazılı değildir. Aynı ortak kod çalışır: `src/features/**/engine`, `server/nightfall/src/{hub,arena}.ts`, `server/okey/src/connect.ts`,
`src/features/okey/room/manager.ts`. Eski Node sunucuları (`server/nightfall`, `server/okey`) aynı dosyaları kullanır ve geri dönüş yolu olarak durur.

| Adres | Nesne | Kim girer |
| --- | --- | --- |
| `/arena?room=<oda>` | `Arena`: oyun odası başına bir tane | jeton WebSocket protokolünde gelir; Worker nesneyi uyandırmadan önce Supabase'e sorar (`/auth/v1/user` + `game_state`) |
| `/arena/result?room=&session=` | aynı nesne | sonuç gizli değildir; hakem (`game-referee`) sorar. Sonuç saklanır, nesne uyusa da 30 dakika durur |
| `/ws` | kapı (nesne yok) | telefon ne istediğini söyler, `{t:'go', code}` alır |
| `/ws?room=<KOD>` | `NightfallMatch`: eski uygulamaların odaları | kodu bilen; hesap isteğe bağlı (eskisi gibi) |
| `/arena?room=<oda>` (NIGHTFALL odası) | `NightfallMatch`: oyun odası başına bir tane | Supabase girişi + odada olmak; sonucu `/arena/result?…&game=nightfall` ile hakem sorar |
| `/okey`, `/okey/status` | `Okey`: tek nesne | Supabase girişi |
| `/table?room=<oda>` | `Tables`: birçok masa bir nesnede (`t0`…) | Supabase girişi + odada olmak |
| `/table/back`, `/table/status` | aynı nesne | `back`: yalnız hakem, ortak sırla; `status` herkese açık (sayılar) |
| `/race?game=racing\|subway` | `Races`: istek başına bir tane, hiçbir şey saklamaz | Supabase girişi (POST) |
| `/health` | | `ok <sürüm parmak izi>` |

- **Okey ve NIGHTFALL artık ortak odalarda** (2026-12-25): Okey `/table`, NIGHTFALL `/arena` üzerinden oynanır. `/okey`, `/ws` ve NIGHTFALL lobisi yalnız güncellenmemiş uygulamalar içindir.
- **Sesli sohbet:** kuralı olan oyunlarda kimin konuşabileceğini bu sunucu, `VOICE` bağlantısıyla ses sunucusuna söyler (`docs/VOICE.md`).
- **NIGHTFALL lobisi** (`NightfallLobby`, tek nesne) yalnız herkese açık odaların listesini tutar ve birini göndermeden önce odanın kendisine sorar.
- **Uyku:** kimse yokken saat durur, nesne uyur, ücret işlemez. Maç sürerken durum bellektedir: **yükleme veya yeniden başlama arena ve NIGHTFALL maçını keser** (eskisi gibi).
  Okey ve kart masaları saklanır ve kaldığı yerden sürer.
- **Kopan telefon:** Cloudflare protokol düzeyinde yoklama göndermez; telefon belli bir süre hiç ses vermezse kopmuş sayılır (arena 20 sn, NIGHTFALL 25 sn, Okey 30 sn).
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
- **Plan:** ücretsiz plan birkaç kişilik denemeye yeter (hesap: günde yaklaşık 10 tane 8 kişilik NIGHTFALL maçı veya 40 tane 5 kişilik arena maçı). Hak biterse o gün mekanlar, hayaletler
  ve çizim de durur; 03.00'te (Türkiye) yenilenir. Gerçek kullanıcılara açılmadan önce Workers Paid (5 $/ay) alınmalıdır; kodda değişiklik gerekmez.
- Geri dönüş (arena + NIGHTFALL): `EXPO_PUBLIC_GAMES_URL=wss://nightfall-server-73fm.onrender.com` ile uygulama güncellemesi. Hakem, yeni sunucuda sonuç yoksa eskisine de sorar;
  bu sayede güncellemeyi almamış telefonların maçları da sonuçlanır. Render, sahibin onayıyla en son kapatılır; o gün `ARENA_BEFORE` da silinir.
- Aynı maçtaki herkes aynı sunucuda olmalıdır: eski sürümdeki telefon yeni sürümdekiyle buluşamaz.

## Denemeler
```bash
npm run typecheck --prefix server/games
CLOUDFLARE=1 node tools/nightfall/live-match.mjs 8 4 25     # 8 bağımsız oyuncu, tam NIGHTFALL maçı
CLOUDFLARE=1 node tools/nightfall/arena-live.mjs 9 60       # dokuz arena oyunundan (9 60 = hepsi birer maç)
CLOUDFLARE=1 node tools/okey/live-match.mjs                 # dört oyuncu; kopma, bilgisayarın devralması, geri dönüş
node tools/games/table-live.mjs tables cards                # ve board, words, sport: ortak masanın oyunları, yerel Postgres ile (docs/TABLE-SERVER.md)
node tools/games/race-live.mjs races                       # iki yarış oyununun hakemi: bütün yarışlar, hileli bantlar, geri dönüş yolu
```
`CLOUDFLARE=1`, Worker'ı Cloudflare'ın kendi çalıştırıcısıyla (workerd) bu bilgisayarda açar. Canlı sunucuya karşı: `live-match.mjs 8 4 25 wss://socialhub-games.aliq0330.workers.dev/ws`.

**Sonuçlar (2026-12-24)**
| Nerede | Ne | Sonuç |
| --- | --- | --- |
| Yerelde, workerd | 8 kişilik NIGHTFALL maçı, 13,4 dk | 7/7 kontrol; bir çekirdeğin %8,6'sı |
| Yerelde, workerd | dokuz arena oyunundan (9 60 = hepsi birer maç), aynı anda | 14/14 kontrol; bir çekirdeğin %7'si |
| Yerelde, workerd | dört kişilik Okey | 17/17 kontrol (fişsiz, misafir girişiyle) |
| **Gerçek Cloudflare** | aynı anda 8 kişilik (8,7 dk) ve 4 kişilik (11,8 dk) NIGHTFALL | ikisi de 7/7; görüntü aralığı ortanca 34 ms, %99'u 43 ms'nin altında, en uzunu 292 ms (bilerek koparılan oyuncu hariç) |

**Doğrulanmadı:** telefon; gerçek hesaplarla arena ve Okey (Cloudflare'da); fişli Okey masası; ikiden çok maçın aynı anda gerçek Cloudflare'da oynanması.
