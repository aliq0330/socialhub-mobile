# Oda sunucusu: mekanlarda yürüme Cloudflare'da (2026-12-23)

3D mekanlarda **hareket, ifade, "odada kim var" ve oda ipuçları** artık Supabase Realtime yerine Cloudflare'dan geçer. Neden: Supabase her alıcıyı ayrı mesaj
sayar; Cloudflare giden mesajdan ücret almaz (`docs/COST-PLAN.md`). **Sohbet, oda kaydı, üyelik ve yetki Supabase'de kalır.**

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

## Sunucunun denetledikleri
- Hareket ve ifade yalnız **gönderenin kendi adıyla** kabul edilir (Supabase kanalında bu denetlenemiyordu).
- `kicked` ve `room_closed` yalnız veritabanı da öyle diyorsa iletilir; atılan kişinin bağlantısı kesilir.
- Üyelik her kişi için en çok dakikada bir yeniden sorulur (tur başına 20 kişi); jeton 5 dakikada bir tazelenir.
- Saniyede 40 çerçeve (patlama 80), çerçeve en çok 1 KB, odada 220 bağlantı, kişi başı 3; 45 sn sessiz bağlantı kapatılır.
  Veritabanına sordurtan çerçeveler (jeton, atma, kapatma) ayrıca saniyede 0,5 (patlama 10) ile sınırlıdır.
- Gizli anahtar yoktur: yalnız herkese açık Supabase adresi ve yayınlanabilir anahtar.

## Yükleme (deploy)
**Otomatik:** `main`'e her birleştirmede `.github/workflows/deploy.yml` içindeki `rooms` işi sunucuyu yükler (uygulama güncellemesi ondan sonra yayınlanır).
GitHub → Settings → Secrets and variables → Actions: `CLOUDFLARE_API_TOKEN` ("Edit Cloudflare Workers" şablonu) ve `CLOUDFLARE_ACCOUNT_ID`. Biri yoksa adım
uyarı verip atlar. Her yükleme açık oda bağlantılarını düşürür; telefonlar kendiliğinden yeniden bağlanır. Anahtar süresi dolunca (ilk anahtar: 2027-12-23)
yenisi aynı secret'a yazılır.

**Elle** (bulut oturumunda anahtar ağ geçidinde eklenir, `NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt`):
```bash
npm ci --prefix server/rooms
cd server/rooms && CLOUDFLARE_ACCOUNT_ID=<hesap id> CLOUDFLARE_API_TOKEN=proxy-injected npx wrangler deploy
```

## Geri dönüş
EAS `preview` ortamına `EXPO_PUBLIC_MOVEMENT_PROVIDER=supabase` ekleyip güncelleme yayınlamak yeter. Aynı odadaki herkes aynı yolda olmalıdır: eski sürümü açık
kalan bir telefon, yeni sürümdekileri odada görmez.

## Ücretsiz plan sınırı
Günde 100 bin istek (gelen 20 mesaj = 1 istek) ve 13 bin GB-s: hesaba göre günde yaklaşık 8 dolu 10 kişilik oda-saati. Aşılırsa fatura gelmez, o gün istekler hata
verir. Aynı hak hesaptaki diğer Worker'larla (Promptly) paylaşılır.

## Denemeler
- `npm test`: protokol ve bağlantı birim testleri.
- `node tools/rooms/relay-check.mjs`: gerçek Worker (`wrangler dev`) + sahte Supabase + gerçek WebSocket, 13 kontrol.
- **Doğrulanmadı:** gerçek hesaplarla canlı Supabase üzerinden iki telefon; yalnız yüklenen Worker'ın anahtarsız ve sahte anahtarlı istekleri 401 ile reddettiği görüldü.
