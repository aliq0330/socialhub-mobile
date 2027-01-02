# Sesli sohbet (oyun odaları)

Eklendi 2026-12-25 (sahibin isteği: "komple hepsinde ses sistemini Cloudflare Realtime SFU kur … konuşma olmazsa istek gitmesin, herkes zaten kapalı başlasın, açıksa da ses gelince gitsin …
her oyunun kuralı farklı, onları da hesaba kat"). Bütün oyunların odalarında çalışır: bekleme odası, maç ve sonuç ekranı boyunca aynı konuşma sürer.

What is **written** during a match follows the same words (`talk()`), kept in the database: `docs/MATCH-TALK.md` §3.

## 1. Kurallar
- **Herkes kapalı başlar.** Her odada mikrofon kapalıdır; ilk dokunuşa kadar izin bile sorulmaz.
- **Kimsenin mikrofonu açık değilse** ses sunucusuna hiçbir istek ve hiçbir veri gitmez; bağlantı bile kurulmaz.
- **Mikrofon açık ama konuşan yoksa** neredeyse hiçbir şey gitmez (§5).
- Uygulama arka plana geçince ve 5 dakika hiç konuşulmayınca mikrofon kapanır (grupta 5 dakika kuralı yoktur: §10).
- Aynı kişi ikinci telefondan girerse birincisi susar.
- Konuşmalar kaydedilmez. Kişi susturma, sesi kapatma ve şikâyet kişi listesindedir. Birbirini engelleyenler birbirini duymaz; sohbette yazması yasaklanan konuşamaz.

## 2. Hangi oyunda kim kimi duyar
Kuralı oyunun kendi motoru söyler (`talk`, tipler `src/features/voice/talk/ears.ts`), manifestinde `voice: 'judged'` yazar:

| Oyun | Kural |
| --- | --- |
| Vampir Köylü | gündüz herkes; gece yalnız vampirler kendi arasında; ölenler herkesi duyar, onları yalnız ölenler duyar |
| Gemideki Hain | görevdeyken konuşulmaz; toplantıda herkes; oyundan çıkanlar yalnız kendi arasında (toplantıyı dinler) |
| Yasak Kelime | anlatan kişi yazarak anlattığı için tur bitene kadar duyulmaz, herkesi duyar |
| Çiz ve Tahmin Et | kelimeyi bilenleri (çizen ve bulanlar) yalnız bilenler duyar; kelime açılınca herkes |
| Hangisi Sahte?, Dev Top, Yakan Top, Hırsız Polis, Balon Savaşı | maçta yalnız kendi takımı; maçtan sonra herkes |
| Öbür bütün oyunlar | herkes herkesi; izleyiciler maç bitene kadar yalnız dinler |

Kural telefonda değil sunucuda uygulanır: telefon, duymaması gereken sesi **hiç almaz**. Kuralı olan bir oyunda oyun sunucusundan söz gelmeden kimse kimseyi duymaz. Mikrofonunun açık olduğu da
yalnız duyabilecek kişilere söylenir (gece vampirleri ele vermesin).

## 3. Parçalar
| Ne | Nerede |
| --- | --- |
| Kim kimi duyar, saf kod (Cloudflare'dan habersiz) | `src/features/voice/talk/hall.ts` (`Hall`), mesajlar `talk/wire.ts` |
| Sunucu | `server/voice/`: Worker `socialhub-voice`, oda başına bir nesne (`VoiceHall`); boşken uyur |
| Oyun sunucusunun sözü | `talk/teller.ts` → özel bağlantı `VOICE` (`TalkRules`); internette adresi yok |
| Veritabanı | `20270210000000_voice.sql`: `voice_access` (kişinin kendi girişiyle: odada mı, hangi maç, konuşabilir mi, kimle engelli) |
| Telefon | `voice/live/call.ts` (`VoiceCall`), WebRTC `rtc.ts` (web) ve `rtc.native.ts` (uygulama), ekran `VoiceDock.tsx`, `VoiceSheet.tsx` |
| Telefonun ses ayarı | `src/core/audio/mode.ts`: oyun sesi ve müzik telefonun ses kipini yalnız buradan ister; konuşma sürerken mikrofonu kesemezler |

## 4. Akış
1. Oda ekranı sunucuya bir hat açar (`/voice/<oda>`, Supabase girişiyle). Hat yalnız kimin burada olduğunu ve mikrofonları taşır.
2. Mikrofon açılınca telefon sesini SFU'ya gönderir (tek bağlantı, kaç kişi dinlerse dinlesin).
3. Sunucu, duyabilecek her telefona o sesi SFU'dan verir. Biri susunca, takım değişince, gece olunca geri alır.
4. SFU'nun anahtarı yalnız sunucudadır; telefon oturum ve kanal adlarını hiç görmez.
5. Kopma: hat koparsa sesler sürer; ses bağlantısı koparsa telefon kendisi yeniden kurar (yerel ölçüm 14–16 sn).

## 5. Kalite ve veri
Opus, tek kanal, 32 kbit/s, kayıp düzeltme (FEC), 40 ms'lik paketler, yankı ve gürültü engelleme. Yerel ölçüm (`tools/voice/live.mjs`, gerçek WebRTC, paket zarfı dahil):

| | Paket/sn | kbit/s |
| --- | --- | --- |
| Mikrofon kapalı | 0 | 0 |
| Açık, konuşan yok | 5 | 2,6 |
| Konuşurken | 25 | 42 |

Bir saniyelik kelime 0,14 sn sonra duyuldu, başı kesilmedi. Sessizliği telefonda kodlayıcının kendisi yapar (DTX). Bilgisayar tarayıcısında kodlayıcı ilk sözden önce gürültüyü de
gönderdiği için orada ayrıca bir ses kapısı vardır (`rtc.ts`, `listen`).
Fiyat: çıkan verinin GB'ı 0,05 $, ayda ilk 1.000 GB ücretsiz; telefondan giden veri ücretsiz ([kaynak](https://developers.cloudflare.com/realtime/sfu/pricing/)).

## 6. Ekran
Kenarda duran küçük bir tutamaç: üstte mikrofon, altta kişiler. Kenar boyunca istenen yere sürüklenir ve orada kalır. Yanında konuşanların adı, oyun kuralı değişince de kısa bir cümle çıkar.
Oyun odasının sayfasında tutamaç yerine başlıktaki mikrofon düğmesi durur; kişiler çark menüsünde (`live/knob.ts`).
Ses sunucusu hazır değilse, Expo Go'da veya odada yalnızken düğme hiç görünmez.

## 7. Kurulum
- **Sunucu:** `deploy.yml` içindeki `voice` işi yükler. SFU uygulamasını ve TURN anahtarını ilk seferde `tools/workers/link-sfu.mjs` kendisi açar ve gizli değerleri doğrudan Worker'a koyar.
- **Bağlandı (2026-12-26):** SFU ve TURN açık. Jetonda **Account → Realtime → Edit** izni olmalı; yoksa yayın durmaz, yalnız ilk bağlama yapılamaz ve düğme görünmez.
- Elle bağlamak: `NODE_USE_ENV_PROXY=1 CLOUDFLARE_ACCOUNT_ID=<hesap id> CLOUDFLARE_API_TOKEN=proxy-injected node tools/workers/link-sfu.mjs server/voice https://socialhub-voice.aliq0330.workers.dev`
  Bakmak için: `https://socialhub-voice.aliq0330.workers.dev/status` → `"ready": true`.
- **Uygulama:** `react-native-webrtc` yerel kod içerir. **Expo Go'da ses yoktur**; kendi derlememiz (EAS build, iPhone için ücretli Apple geliştirici hesabı) gerekir. Web sürümünde çalışır.
- Adres değişirse: `EXPO_PUBLIC_VOICE_URL`.

## 8. Testler
- `node --test "src/features/voice/talk/__tests__/*.test.ts" src/features/games/games/__tests__/talk.test.ts` (kurallar, sunucu mantığı)
- `node supabase/verification/local_voice.mjs voice`
- `node tools/voice/live.mjs <veritabanı> sound|trouble|rules`: gerçek workerd, gerçek Postgres, gerçek Chromium sayfaları; SFU yerine `tools/voice/sfu.mjs` (aynı HTTPS çağrıları, gerçek WebRTC). Kimin kimi
  duyduğu, seslerin tonundan ölçülür.
- `node tools/voice/app-live.mjs`: uygulamanın kendisi, üç telefon ekranı.
- Cloudflare'ın gerçek SFU'sunda (2026-12-26, geçici bir uygulamayla, sonra silindi): oturum, yayın, alma, cevap, bırakma ve TURN çağrıları kabul edildi. Orada öğrenilen: bir ses ancak ilk
  paketi gelince alınabilir (servis beklemez, "not_found_track_error" der) ve yeni bağlantıda ses gelmese de bir teklif döner. `Hall` buna göre çabuk yeniden sorar ve gelen teklifi cevaplatır.
- **Denenmedi:** gerçek SFU üzerinden duyulan ses (buranın ağı UDP'yi geçirmez), gerçek telefon, iPhone'un hoparlör/kulaklık yönü, TURN gerektiren ağlar.

## 9. Yeni bir oyun eklerken
Herkes herkesi duyabilirse yapılacak bir şey yok. Duyamazsa: motora `talk` yaz, tanımına `voice: 'judged'` koy, aynı işareti bir migration ile `games.manifest`'e ekle. `talk.test.ts` üçünün aynı olduğunu denetler.

## 10. Mekânlar ve grup (2026-12-28)
- Tek ses kuralı: telefonda aynı anda bir konuşma vardır (`voice/live/turn.ts`): oyun, mekân, sonra grup. Oyuna girince grubun sesi susar, çıkınca geri gelir.
- **Mekân** (`room:<oda>`): yalnız konuşma koltuğunda oturanlar konuşur, izleyiciler dahil herkes duyar. Ev ziyaretinde herkes konuşur. Kimin konuşabileceğini veritabanı söyler (`voice_access`), koltuk değişince sunucu yeniden sorar; telefon yalnız gösterir (`world/components/useRoomTalk.tsx`).
  Nikâh töreninde yalnız çift ve şahitler; "Koltukları sustur" herkesi keser. Engellenenler birbirini duymaz. Oda sesi kapatılmış ya da uygulama arka plandaysa ses gönderilmez.
- **Grup** (`crew:<grup>`): herkes konuşur; 5 dakika kuralı yoktur, arka planda yine kapanır.
- Mekânda ses sunucusu yoksa (Expo Go) mikrofon düğmesi görünür, dokununca "Ses bağlantısı şu an yok" der; koltuklar çalışmaya devam eder.
- Yakınlığa göre ses, masaya özel ses ve sinemada fısıltı bilerek yapılmadı.
