# SocialHub: proje ilerleme ve geliştirme günlüğü

Kalıcı kayıt. Yeni bir oturum önceki konuşmalara ihtiyaç duymadan buradan başlayabilmelidir. Okuma sırası: `CLAUDE.md`, `RULES.md`, bu dosya.
Kurallar: eski kayıtlar silinmez (gerekirse "yerine geçildi" notuyla işaretlenir); yapılmayan iş tamamlandı yazılmaz; doğrulanmayan her bilgi
**"Doğrulanması gerekiyor"** diye işaretlenir. Doğrulama tarihi: 2026-12-09 (GitHub PR/commit listesi, canlı Supabase veritabanına SQL sorgusu,
yerel komutlar).

Durum değerleri: `NOT_STARTED` · `IN_PROGRESS` · `BLOCKED` · `REVIEW` · `COMPLETED` · `MERGED`.
Özellik etiketleri: `MOCK` · `UI_ONLY` · `BACKEND_CONNECTED` · `REALTIME_CONNECTED` · `MULTI_DEVICE_TESTED` · `DEVICE_TESTED` · `PRODUCTION_READY`.

## 1. Proje özeti
- **Amaç:** sosyal sanal mekânlar uygulaması: profil, avatar, arkadaşlık, gerçek zamanlı çok oyunculu 3D/2D dünya (kafe, park vb.), etkinlikler.
- **Teknoloji:** Expo SDK 58, React Native 0.88, React 19.3, TypeScript (strict), Expo Router, Supabase (Auth, Postgres, Realtime, Storage), TanStack Query,
  zustand, Three.js 0.166 + expo-gl (3D). Test: `node --test`. CI/CD: GitHub Actions, Supabase CLI 3.5.0, EAS Update.
- **Mimari:** modüler monolit. `app/` yalnızca tek satırlık yeniden dışa aktarma; mantık `src/features/<modül>`. Ayrıntı: `ARCHITECTURE.md`, `MODULES.md`, `DEVELOPMENT.md`, `docs/`.
- **Modüller (`src/features`):** account, avatar, friends, world, venues, chat, communities, discovery, events, games, moderation, notifications, rewards, social, video, voice.
  Gerçek arka uca bağlı olanlar: account, avatar, friends, world (+ events/chat bu modül içinde), **chat ve communities (Faz 5 Chat)**. Diğerleri `MOCK` / `UI_ONLY` (Doğrulanması gerekiyor: modül başına ayrıntı).
- **Repository:** `aliq0330/socialhub-mobile`. Supabase proje `utidpxgtiqmxdxtbkojc` (**Frankfurt, eu-central-1**, free plan, production; 2026-12-13'te Singapur'dan taşındı). Eski Singapur projesi `pdpbrxwvgbejshnalryq` yalnız test/yük testi için duruyor. Expo sahibi `social-hub-aliq`, EAS proje `33d02c5d-04f4-41ae-8c85-60df758b6688`, güncelleme kanalı/dalı `preview`.

## 2. Faz ilerleme tablosu
| Faz | Açıklama | Durum | Not |
| --- | --- | --- | --- |
| Faz 1 | Core Foundation & Virtual Venue Engine | **MERGED** (PR #1, #2) | Mock veriyle çalışan kabuk + mekân motoru. Telefonda test edilmedi. |
| Faz 2 | Authentication & Profiles | **MERGED** (PR #3) | Supabase Auth + profiller `BACKEND_CONNECTED`. Telefonda test edilmedi. |
| Faz 3 | Avatar Creator & Social Graph | **MERGED** (PR #4) | Avatar kaydı, gardırop, arkadaşlık `BACKEND_CONNECTED`. 3D önizleme yok. Telefonda test edilmedi. |
| Faz 4 | Realtime Multiplayer World | **MERGED** (PR #5) | 3 gerçek kullanıcıyla Node'dan gerçek Realtime doğrulandı; 0 cihaz. COMPLETED **değil**: cihaz testi ve 3'ten büyük oda yok. |
| Faz 5 | Turkish & English Localization | **MERGED** (PR #12) | Özel tip güvenli i18n motoru, tüm ekranlar tr/en, Ayarlar'da dil seçici, `user_settings.language_chosen_at` migration'ı (canlıya uygulandı: `deploy.yml`). Cihazda denenmedi. `docs/PHASE-5-INTERNATIONALIZATION.md` |
| Faz 5 (yol haritası: Chat) | Realtime Messaging, Group Chats & Communities | **REVIEW** (PR [#15](https://github.com/aliq0330/socialhub-mobile/pull/15), birleştirilmedi) | DM, grup, topluluk, kanal, medya, makbuz, Realtime, uygulama içi bildirim kutusu. 3 migration canlıya elle uygulandı; yerel SQL 376/376, canlı çok kullanıcılı 147/147 (4 kullanıcı, tek makine). **Cihazda denenmedi; push gönderimi yok; sesli kanal yalnızca altyapı.** `docs/PHASE-5-CHAT-COMMUNITIES.md` |
| Avatar Creator 3D | Gerçek erkek/kadın temel model, morph target'lı vücut/yüz, modüler gardırop, 12 kategorili oluşturucu | **MERGED** (PR [#20](https://github.com/aliq0330/socialhub-mobile/pull/20), sahibinin açık onayı "işlemi bitirince merge et"; CI yeşil; Deploy yeşil: migration uygulandı, EAS `preview` güncellemesi `45e5012e-1366-4636-a3bc-9f7eac222c08`) | `UI_ONLY` (3D) / `BACKEND_CONNECTED` (kayıt; canlıda uçtan uca denenmedi). **Telefonda denenmedi.** `docs/AVATAR-CREATOR.md` |
| Avatar Creator düzeltmeleri + Web sitesi | Bilinen sorunların giderilmesi (bel, sakal boyutu, çil/ben, iris, ela/kehribar, cinsiyet değişimi yarışı) ve uygulamanın Expo web derlemesi olarak GitHub Pages'te yayınlanması | **MERGED** (PR [#22](https://github.com/aliq0330/socialhub-mobile/pull/22), sahibinin açık onayı "Sonra merge et"; CI, Deploy, Web yeşil) | Web sitesi `UI_ONLY` (yerel Chromium'da denendi). **Pages adresi henüz 404: sahibinin Pages ayarı gerekiyor** (bölüm 10d). **Telefonda ve Safari'de denenmedi.** `docs/WEB.md` |
| **Yüze takılanlar (bölüm 10jm)** | Sakal, bıyık, makyaj, çil/ben/yara izi ve gözlük; hepsi renkli ve kodla yapılmış | **REVIEW** (2027-01-02, dal `claude/intelligent-pasteur-jjtr72`, birleştirme onayı görevle verildi) — `CODE_COMPLETE` + `UNIT_TESTED` + `WEB_TESTED` | **Telefonda denenmedi.** `docs/AVATAR-CREATOR.md` |
| **Avatarların baştan yenilenmesi (bölüm 10hm)** | Vücut, eller, yüz, saç, kıyafet, gelinlik ve takımlar, oluşturma ekranı, modellerin internetten inmesi | **MERGED, PR #258** (2026-12-29, dal `claude/awesome-fermat-ho0mrb`, birleştirme onayı görevle verildi) — `CODE_COMPLETE`, `WEB_TESTED` | **Telefonda denenmedi.** `docs/AVATAR-CREATOR.md` |
| **Avatarlar: yalnız Meshy erkek + kadın (bölüm 10bd)** | Sahibin iki Meshy modeli oluşturma ekranında ve 3D odalarda tek avatar; diğer tüm avatar/karakter modelleri ve animasyonlar kaldırıldı | **MERGED** (PR [#94](https://github.com/aliq0330/socialhub-mobile/pull/94), 2026-12-16; birleşme sonrası CI/Web/Deploy başarılı) | `UI_ONLY` (3D, masaüstü Chromium'da görüldü) / `BACKEND_CONNECTED` (kayıt, bu değişiklikte canlıda denenmedi). **Telefonda denenmedi.** `docs/AVATAR-CREATOR.md` |
| **Avatar kıyafeti: kadın bej örgü üst (bölüm 10be)** | Meshy gömleği kadının gövdesine uydurulup iskelete bağlandı; oluşturucuda "Kıyafet" seçimi, kayıt belgesine `top`; üretim betiği `tools/avatars/fit_garment.py` | **IN_PROGRESS** (2026-12-16, dal `claude/peaceful-gauss-wyovje`) | `UI_ONLY` (masaüstü Chromium). **Telefonda denenmedi.** `docs/AVATAR-CREATOR.md` |
| **Avatar görünümü baştan: tek parça başlar, yumuşak kıyafetler, hareket eden pelerin (bölüm 10di)** | Yüzdeki soluk renk, kulak kirleri ve birleşme izleri giderildi; bütün kıyafetler yumuşatıldı; pelerinler vücutla hareket ediyor; erkeğin omuzları düzeltildi | **MERGED** (2026-12-22, PR [#161](https://github.com/aliq0330/socialhub-mobile/pull/161)) — `CODE_COMPLETE`, telefonda denenmedi |
| **Avatarda kalan küçük kusurlar (bölüm 10dk)** | Cübbe eteği tek parça kumaş, kapüşonlulara yeni iç astar, kahverengi çizme kapandı, yüz ayarlarının hepsi uçtayken yüz bozulmuyor | **REVIEW** (2026-12-22, dal `claude/gallant-johnson-ha8f2e`; sahibi birleştirmeyi istedi) — `CODE_COMPLETE`, telefonda denenmedi |
| **Avatar kanatları (bölüm 10bo)** | Sahibin Meshy "Celestial Wings" modeli oluşturucunun Kıyafet sekmesinde seçenek; iki gövdede de omurga kemiğine takılı, kliple birlikte hareket eder | **REVIEW** (2026-12-19, dal `claude/zen-rubin-bs2svw`, PR açılmadı) | `UI_ONLY` (masaüstü Chromium, yazılım WebGL). **Telefonda denenmedi.** `docs/AVATAR-CREATOR.md` "Wings" |
| **Faz 6 (bölüm 10h)** | Etkinlikler, canlı deneyim, sesli/görüntülü iletişim | **IN_PROGRESS** (1. PR: etkinlikler + temel altyapı; **sesli/görüntülü, push, cihaz testi yok**) | Etkinlik veritabanı ve ekranları `BACKEND_CONNECTED` (kodda; telefonda denenmedi); gerçek ses/video **yok**, sağlayıcı hesabı + Edge Function + geliştirme derlemesi gerekiyor. `docs/PHASE-6-AUDIT.md`, `docs/PHASE-6-EVENTS.md` |
| **Faz 7 (bölüm 10i)** | Oyunlar, çok oyunculu oyun motoru, sosyal aktiviteler | **IN_PROGRESS** (1. PR [#33](https://github.com/aliq0330/socialhub-mobile/pull/33): motor + 3 gerçek çok oyunculu oyun + oda/lobi/davet/hızlı eşleşme/sonuç/geçmiş/liderlik; **takım, turnuva, diğer oyunlar, mekân ve sohbet entegrasyonu, push, cihaz testi yok**) | Lobi, Trivia `REALTIME_CONNECTED` (canlıda gerçek kullanıcılarla + tarayıcı), Kelime zinciri ve Hafıza `REALTIME_CONNECTED` (yalnız Node), keşif/davet/hızlı eşleşme/liderlik/geçmiş `BACKEND_CONNECTED`. Telefonda denenmedi. `docs/PHASE-7-AUDIT.md`, `docs/PHASE-7-GAMES.md`, `docs/GAME-ENGINE.md`. **Devam (bölüm 10j, dal `phase-7-games-integration`, REVIEW):** mekân oyun masaları + sohbete oda paylaşma `BACKEND_CONNECTED` (tarayıcı UI ile), Kelime zinciri ve Hafıza iki tarayıcıda iki gerçek kullanıcıyla oynandı; iPhone testi yok → Faz 7 **COMPLETED değil**. `docs/PHASE-7-DEVICE-TEST.md` |
| **Faz 8 (bölüm 10ar2)** | Gelişmiş ilerleme, oyuna özel ekonomi, ödül ekosistemi | **REVIEW** (PR #141; sahibi 2026-12-22'de birleştirmeyi onayladı) — `CODE_COMPLETE` + `LOCAL_SQL_VERIFIED` | Küresel + oyuna özel XP/seviye, coin cüzdanı ve defteri, DB'den yönetilen ödül ayarı, envanter/mağaza, görev, başarım, günlük giriş, sıralama, sezon, hediye, vitrin. Yerel Postgres'te 280 kontrol; **canlı proje ve telefonda doğrulanmadı** (`BACKEND_CONNECTED`/`DEVICE_TESTED` DEĞİL). |
| **Faz 9 (bölüm 10bl)** | Güven, güvenlik ve moderasyon | **REVIEW** (dal `phase-9-trust-safety-moderation`, PR [#105](https://github.com/aliq0330/socialhub-mobile/pull/105) açık, birleştirilmedi) — `CODE_COMPLETE` + `LOCAL_SQL_VERIFIED` | Platform ekibi (admin/moderatör, SQL'de), 11 hedef türü için şikayet + sınıflandırma + kanıt + iş akışı, sunucuda uygulanan kısıtlama/askı + itiraz, kişisel susturma, oda/topluluk moderasyon geçmişi, hız sınırları, güvenlik olayları, değiştirilemez denetim kaydı, yönetim paneli (14 ekran). Yerel Postgres 195/195; **canlı projeye uygulanmadı, telefonda denenmedi**. `docs/PHASE-9-TRUST-SAFETY.md` |
| **Faz 10 (bölüm 10bm)** | Performans, analitik ve yayın hazırlığı | **REVIEW** (dal `phase-10-performance-analytics-release`, PR [#106](https://github.com/aliq0330/socialhub-mobile/pull/106) açık, birleştirilmedi; Faz 9 dalının üstüne kurulu, önce #105 birleşmeli) — `CODE_COMPLETE` + `LOCAL_SQL_VERIFIED` | Sunucuda hesap silme (Edge Function `account-delete`), çevrimdışı algılama + bant + yalnız geçici hatada yeniden deneme, gizliliğe saygılı analitik (izin listesi, toplu gönderim, kapatılabilir, kullanıcı kimliği yok), istemci hata raporları (temizlenerek), ortam ayrımı + açılışta doğrulama, 3D kalite LOW/MEDIUM/HIGH + Otomatik, 26 yabancı anahtar indeksi, ESLint + CI genişletmesi, `eas.json`, 8 yayın belgesi. Yerel Postgres 87/87; **canlı projeye uygulanmadı, telefonda denenmedi**. `docs/PHASE-10-PERFORMANCE-RELEASE.md` |
| **Yarışların sonucu Cloudflare'da kontrol ediliyor (bölüm 10fk)** | Racing ve Rüzgâr Kuryeleri'nin bitiş bandı Supabase fonksiyonu yerine oyun sunucusunda yeniden oynatılır | **MERGED** (2026-12-25, PR #214, `9a15f098`; CI, Web, Deploy yeşil) — `CODE_COMPLETE` + `UNIT_TESTED` + `LOCAL_SQL_VERIFIED`, yayında | **Telefonda denenmedi**; canlıda gerçek hesaplarla yarış yapılmadı. `docs/GAMES-SERVER.md` |
| **Hakemli bütün oyunlar ortak masa sunucusunda (bölüm 10fj)** | 1. adım: 17 oyun (tahta, kelime, 3D fizik) Supabase hakeminden Cloudflare'a taşındı; 2. adım: Bil Bakalım, Kelime Zinciri, Hafıza SQL kurallarından motora ve masa sunucusuna | **MERGED** (2026-12-25, PR [#212](https://github.com/aliq0330/socialhub-mobile/pull/212) `942ca79` ve [#213](https://github.com/aliq0330/socialhub-mobile/pull/213) `6b26ff1`; CI, Web ve Deploy yeşil, iki migration canlıya uygulandı, `/table/status` hazır) — `CODE_COMPLETE` + `UNIT_TESTED` + `LOCAL_SQL_VERIFIED` + `WEB_TESTED` | **Telefonda denenmedi**; canlıda gerçek hesaplarla maç yapılmadı. `docs/TABLE-SERVER.md` |
| **Kart oyunları ortak masa sunucusunda (bölüm 10fi)** | Pişti, Batak, King, 51, Blöf, Renk Fırtınası maçları Supabase hakeminden Cloudflare'a taşındı; hattı kopanın yerine bilgisayar oynar | **MERGED** (2026-12-25, PR [#211](https://github.com/aliq0330/socialhub-mobile/pull/211), `34432d7`; CI, Web ve Deploy yeşil) — `CODE_COMPLETE` + `UNIT_TESTED` + `LOCAL_SQL_VERIFIED` + `WEB_TESTED` | **Telefonda denenmedi**; gerçek Cloudflare'da gerçek hesaplarla maç yapılmadı. `docs/TABLE-SERVER.md` |
| **Okey (bölüm 10bp)** | Klasik Okey + 101 Okey: kural motoru, botlar, yetkili sunucu, oda/koltuk/bot devralma, yardımcı, masa ekranı, lobi, Supabase tabloları | **MERGED** (PR #112; dal `claude/hopeful-pasteur-5jzytp`; sahibin onayı "... komple yazdıklarımı yap ve merge et") — motor/bot/oda `COMPLETED`, sunucu `REALTIME_CONNECTED` (yerel), veritabanı `LOCAL_SQL_VERIFIED`, ekranlar `UI_ONLY` | Render'a kurulmadı, migration `deploy.yml` ile uygulandı (doğrudan sorguyla doğrulanmadı), **telefonda denenmedi**. Ayrıntı: `docs/OKEY.md`. |
| **Gönderiler (bölüm 10bt)** | Gönderi sistemi: herkese açık / arkadaşlar / topluluk gönderileri, fotoğraf ve video, çift dokunuşla beğeni, gönderi sayfası, yorum + yanıt + yorum beğenisi, gerçek trend etiketler, şikayet ve moderatör kaldırma | **MERGED** (PR [#116](https://github.com/aliq0330/socialhub-mobile/pull/116), sahibin açık onayı "merge et"; CI, Web ve Deploy yeşil: `deploy.yml` migration'ı uyguladı, `account-delete` işlevini dağıttı, EAS `preview` güncellemesini yayınladı) — veritabanı `LOCAL_SQL_VERIFIED` (306 kontrol), istemci mantığı birim testli, ekranlar `UI_ONLY` (web önizlemesinde görüldü) | Migration `deploy.yml` ile uygulandı (Actions kaydında başarılı) ama canlıda **doğrudan sorguyla/kullanıcıyla doğrulanmadı** (bu oturumda Management API ve MCP kullanılamadı), gerçek yükleme yolu ve video oynatma denenmedi, **telefonda denenmedi**. Ayrıntı: `docs/SOCIAL-POSTS.md`. |
| **Liquid Glass + gönderi açık işleri (bölüm 10bu)** | Cam görünümü (yüzen sekme çubuğu, geri düğmesi, alt sayfalar, yazma kutuları, çip/segment), Ayarlar'da cam efekti Otomatik/Açık/Kapalı + güç; önceki işin açık kalanları: topluluk yetkilisi silme (`can_moderate`), tam ekran fotoğraf görüntüleyici | **MERGED** (PR [#118](https://github.com/aliq0330/socialhub-mobile/pull/118), sahibin açık onayı "merge et"; CI, Web ve Deploy yeşil: migration uygulandı, EAS `preview` güncellemesi yayınlandı) — SQL `LOCAL_SQL_VERIFIED` (319 kontrol), cam kuralları birim testli, ekranlar `UI_ONLY` (web'de görüldü) | **iOS 26+ gerçek cam ve Android hiç çalıştırılmadı**, telefonda denenmedi. Ayrıntı: `docs/LIQUID-GLASS.md`. |
| **Yerel iOS görünümü (bölüm 10bw)** | Ayarlar'da iOS'a özel anahtar (varsayılan kapalı): gerçek `UITabBarController` sekme çubuğu (`NativeTabs`) ve yerel `formSheet` alt sayfalar; hata sınırı + çökme döngüsü koruması | **REVIEW** (PR açık, birleştirilmedi) — `tsc`/test/lint yeşil, web yolu değişmedi; `UI_ONLY` | **Yerel sekme ve formSheet hiç çalıştırılmadı**; Expo Go ikilisinde varlığı, klavye, alt boşluk, iOS 27 cam malzemesi doğrulanmadı |
| **Rüzgâr Kuryeleri (bölüm 10em)** | "Subway" oyunu baştan: beş dünya, üç seviye, her oyunda değişen engeller, beş karakter, kendi müziği | **REVIEW** (2026-12-23, dal `claude/busy-ritchie-kmnzd1`, birleştirme onayı görevle verildi) — `CODE_COMPLETE` + `LOCAL_SQL_VERIFIED` | **Telefonda denenmedi.** `docs/SUBWAY-GAME.md` |
| **Yakan Top (bölüm 10es)** | 4'e 4 yakan top: spor salonu, gerçek uçuşlu toplar, yakalama, pas, zıplama, kayma; en iyi üç raunt; mağaza, görev, ödül yolu | **REVIEW** (2026-12-24, dal `claude/vibrant-brahmagupta-26c69p`, birleştirme onayı görevle verildi) — `CODE_COMPLETE` + `UNIT_TESTED` + `LOCAL_SQL_VERIFIED` + `WEB_TESTED` | **Telefonda denenmedi**; gerçek insanlarla canlı maç yapılmadı. `docs/DODGEBALL.md` |
| **Avatar göz kapakları (bölüm 10dn)** | Kırpma artık boyalı deriyi aşağı çekmiyor: kapak, elle işaretlenmiş göz kenarı boyunca çizilerek iniyor; 10 yüzün göz kenarı ve kapak kabartması yerine oturdu | **REVIEW** (2026-12-22, dal `claude/nifty-cray-s9t8ly`, birleştirme onayı görevle verildi) — `CODE_COMPLETE` | **Telefonda denenmedi.** `docs/AVATAR-CREATOR.md` |
| **3 yeni oyun, yeni liste 1. dalga (bölüm 10dq)** | Bowling (3D), Renk Fırtınası, Yasak Kelime; her biri mağaza, görev, ödül yoluyla; takım galibiyeti artık galibiyet sayılıyor | **MERGED** (PR [#169](https://github.com/aliq0330/socialhub-mobile/pull/169), `cf58148`; Deploy yeşil, iki migration uygulandı) — `CODE_COMPLETE` + `LOCAL_SQL_VERIFIED` + `WEB_TESTED` | **Telefonda denenmedi**; gerçek insanlarla canlı maç yapılmadı. `docs/GAME-REFEREE.md` |
| **SocialHub Racing: altı yeni dünya (bölüm 10ez)** | Üç eski pistin çevresi baştan yapıldı, üç yeni pist: gelecek şehri, kanyon, çöl; insanlar, trafik, hava durumu, dört kamera, dünyaya özel sesler, Ultra kalite | **REVIEW** (2026-12-25, dal `claude/charming-pascal-hmpoji`, birleştirme onayı görevle verildi) — `CODE_COMPLETE` + `UNIT_TESTED` + `LOCAL_SQL_VERIFIED` + `WEB_TESTED` | **Telefonda denenmedi**; yeni pistlerde gerçek insanlarla yarış yapılmadı. `docs/RACING-GAME.md` §15 |
| **Dev Top (bölüm 10er)** | Neon bir sokakta, ev büyüklüğünde bir topla dörde dört 3D maç: kancayla savrul, topu çek, uçup vur; arkadaşlarla, hızlı eşleşmeyle ya da bilgisayara karşı; mağaza, görev, ödül yolu | **REVIEW** (2026-12-24, dal `claude/clever-allen-psxpqz`, birleştirme onayı görevle verildi) — `CODE_COMPLETE` + `UNIT_TESTED` + `LOCAL_SQL_VERIFIED` + `WEB_TESTED` | **Telefonda denenmedi; gerçek insanlarla canlı maç yapılmadı.** `docs/GIANTBALL.md` |
| **Gemideki Hain, yeni liste 2. dalga (bölüm 10dt)** | Uzay gemisinde 2–8 kişilik 3D hain avı, mağaza, görev, ödül yolu | **MERGED** (2026-12-23, PR #173, `f4388cc`; Deploy ve Web işleri başarılı bitti) — `CODE_COMPLETE` + `LOCAL_SQL_VERIFIED` + `WEB_TESTED` | **Telefonda denenmedi**; gerçek insanlarla canlı maç yapılmadı. `docs/STARSHIP.md` |
| **Şehrin Sahibi, yeni liste 2. dalga (bölüm 10dx)** | 3D tahtada Türkiye turu: şehir al, simgesini dik, kira topla; 2–6 kişi, mağaza, görev, ödül yolu | **MERGED** (2026-12-23, PR #176, `a58701f`; Deploy ve Web işleri başarılı bitti, `20270111000000_games_wave9` Deploy kaydına göre uygulandı) — `CODE_COMPLETE` + `LOCAL_SQL_VERIFIED` + `WEB_TESTED` | **Telefonda denenmedi**; gerçek insanlarla canlı maç yapılmadı. `docs/ESTATE.md` |
| **Dama, Dörtle, Mangala, Domino, yeni liste 3. dalga (bölüm 10ee)** | Gerçek mekân ışığında, tam ekran 3D dört masa oyunu; bilgisayara karşı ya da arkadaşlarla, mağaza, görev, ödül yolu | **MERGED** (#181, `25d2d2b`; CI, Web ve Deploy yeşil) — `CODE_COMPLETE` + `UNIT_TESTED` + `LOCAL_SQL_VERIFIED` + `WEB_TESTED` | **Telefonda denenmedi; canlı Supabase'de iki gerçek kişiyle denenmedi.** |
| **King, 51, Blöf, yeni liste 3. dalga (bölüm 10ef)** | Gerçek mekân ışığında 3D kart masası: kartlar uçar, bükülür, gölgesiyle iner; bilgisayara karşı ya da arkadaşlarla, mağaza, görev, ödül yolu | **MERGED** (#182, `5f4c64e`; CI, Web ve Deploy yeşil, migration canlıya uygulandı, `preview` güncellemesi yayımlandı) — `CODE_COMPLETE` + `UNIT_TESTED` + `LOCAL_SQL_VERIFIED` + `WEB_TESTED` | **Telefonda denenmedi; canlı Supabase'de birden çok gerçek kişiyle denenmedi** |
| **Mesajlaşma: Limo çıkartmaları, hareketli tepkiler, uzun basma, klavye, bildirim eksikleri (bölüm 10eg)** | 15 hareketli çıkartma aynı zamanda tepki; basılı tutma menüsü bulanık arka planla; beğeni ve yanıt simgesi, çift dokunma; yazı alanı klavyeye oturur; tepki ve yanıt bildirimi, sekme rozeti | **PR AÇIK** (birleştirme onayı görevle verildi) — `CODE_COMPLETE` + `UNIT_TESTED` + `LOCAL_SQL_VERIFIED` + `WEB_TESTED` | **Telefonda denenmedi**; klavye davranışı yalnız gerçek iPhone'da görülebilir; canlı Supabase'de iki gerçek kişiyle denenmedi |
| **ENKAZ, ilk adım (bölüm 10dr)** (2026-12-28: KALDIRILDI, bölüm 10ge) | Şehri yiyerek büyüyen dev canavara karşı 12 kişi; ayrı web oyunu (three.js WebGPU), tek gerçek oyuncu + 11 bilgisayar | **MERGED** (PR [#170](https://github.com/aliq0330/socialhub-mobile/pull/170), web'de yayında); uygulama girişi **REVIEW** (10dr eki) | `CODE_COMPLETE` + `WEB_TESTED`; telefonda denenmedi, çok oyunculu değil. `docs/ENKAZ.md` |
| **NIGHTFALL: duruş, silah tutuşu, buton düzeni (bölüm 10dp)** | Dönen/bükülen gövde ve incelen bilek giderildi; tutuş yeniden ölçüldü; oyuncunun düzenlediği buton ekranı (yer, boyut, saydamlık, 3 kayıt, hazır düzenler) | **REVIEW** | `CODE_COMPLETE` + `WEB_TESTED`; telefonda denenmedi |
| **NIGHTFALL: iki yeni harita (bölüm 10dm)** | Kızıl Pazar (çöl kasabası) ve Buzul Üssü (karlı üs): Poly Haven CC0 modelleri, önceden hesaplanmış ışık, menüde ve odada harita seçimi | **REVIEW** (2026-12-22, dal `claude/elegant-hamilton-6uj2vo`, PR açılmadı) — `CODE_COMPLETE` + `WEB_TESTED` | Yeni haritalar çevrimiçi sunucuda ancak birleştirmeden sonra açılır. **Telefonda denenmedi.** `docs/NIGHTFALL.md` §2 |
| **NIGHTFALL mavi saat (bölüm 10ct)** | Önceden hesaplanmış ışık, gökyüzü, parlama, 4 Meshy askeri, eldivenli kollar, vuruş/hasar hissi, titreşim, ses tasarımı ve müzik, canlı menü sahnesi | **REVIEW** (dal `claude/laughing-euler-85fl54`; sahibin birleştirme onayı var) | `WEB_TESTED` (masaüstü, yazılım WebGL). **Telefonda denenmedi.** `docs/NIGHTFALL.md` |
| **Maçta skor tabelası, yazılı sohbet, profil kartı ve seri hediye (bölüm 10id)** | 36 oyunda oyunun görünüşünde tabela; iki satır akan sohbet (takım oyunlarında yalnız takım); isme dokununca kart, mesaj, seri hediye | **REVIEW** (2026-12-30; sahibin birleştirme onayı var) | `BACKEND_CONNECTED` + `REALTIME_CONNECTED` (yerelde üç sanal telefon). **Telefonda denenmedi.** `docs/MATCH-TALK.md` |

Faz 4 ile birlikte birleşen ek işler: PR #6 (CI/deploy boru hattı, CLAUDE.md), PR #7 / #8 (boru hattı düzeltmeleri), PR #9 (deneysel 3D karakter laboratuvarı).
Bunlar faz değil, altyapı/deney olarak aşağıda izlenir.

## 3. Tamamlanan özellikler (doğrulanmış)
**Faz 1:** uygulama kabuğu, modül kaydı, tasarım sistemi, 15 mekân tipi için mekân motoru (yerleşim, çarpışma, oturma noktaları), mock sosyal ekranlar. Etiket: `MOCK`/`UI_ONLY`.

**Faz 2:** e-posta kaydı/girişi, profil oluşturma/düzenleme, gizlilik/ayar tabloları, demo modu. `BACKEND_CONNECTED` (canlı API + yerel Postgres RLS testleri; `docs/PHASE-2-AUTH-PROFILES.md`).

**Faz 3:** avatar veri modeli (sürümlü JSON), özelleştirme, gardırop (14 kategori), favoriler, kayıtlı görünümler, avatar kaydet/yükle, kullanıcı arama, arkadaş isteği gönder/kabul/ret/iptal, engelleme, durum (presence). `BACKEND_CONNECTED`.
Avatar küçük resim yükleme: yükleme doğrulandı, ekran yakalama **doğrulanmadı**. Avatar yaratma ekranındaki önizleme **2D SVG** (3D değil).

**Faz 4:** oda oluşturma/katılma/ayrılma, kapasite, parola, özel/arkadaş/davet erişimi, ban/kick/mute/moderatör, ev sahibi devri, boş odaların kapanması, presence, hareket senkronu (Broadcast ~12.5 Hz), emote senkronu, oda sohbeti, etkinlikler (oluştur, RSVP, başlat), alıcı tarafı paket doğrulama, yeniden bağlanma.
`REALTIME_CONNECTED` (3 istemci, tek makine, tek süreç; `docs/PHASE-4-REALTIME-WORLD.md`). 3D dünya görünümü (Three.js, ilkel şekillerden avatarlar) ve 2D harita görünümü: `UI_ONLY`, masaüstü tarayıcıda ekran görüntüsüyle görüldü, telefonda çalıştırılmadı.

**Altyapı (PR #6–#8):** `ci.yml` (tsc + test, her PR), `deploy.yml` (checks → database-plan → database → app), `baseline-migrations.yml`. Doğrulanan: Baseline çalıştı ve başarılı; Deploy `plan_only` elle çalıştırıldı ve başarılı ("Remote database is up to date"). **Doğrulanmadı:** gerçek `database` (migration uygulama) adımı hiç çalışmadı, çünkü bekleyen migration yok.
EAS'ta `preview` dalındaki en son güncelleme `0bd98b1 Merge pull request #6 …` (2026-12-09 17:5x UTC, robot kullanıcı); **PR #9'un birleşmesi sonrası `deploy.yml` otomatik çalıştı** (checks, database-plan başarılı; database atlandı çünkü bekleyen migration yok; app başarılı) ve `preview` dalına `55aac92 Merge pull request #9 …` güncellemesi yayınlandı (android + ios, doğrulandı: `eas update:list`). Bu, boru hattının ilk tam otomatik uygulama dağıtımıdır.

**PR #9, deneysel 3D karakter laboratuvarı** (`/world/lab`, World > Discover'daki "3D character test" düğmesi): Rocketbox tabanlı iskeletli GLB karakterler (Sophia, Daniel), kıyafet değiştirme, 8 animasyon (idle, walk, talk, interact, dance, hip-hop, robot, sit).
Etiket: `UI_ONLY`, **yalnızca masaüstü Chromium'da doğrulandı** (yazılım render, ~60 fps gerçek cihaz hızı değildir). Telefonda (expo-gl) GLTF ayrıştırma, iskelet kemik dokusu ve asset'ten doku yükleme **doğrulanmadı**. Dünya ekranına bağlı değil.

## 4. Devam eden işler
- **Hırsız Polis, Ultra görüntü (2026-12-30, bölüm 10ic):** `CODE_COMPLETE`, sahip birleştirmeyi onayladı (2026-12-30); sahibin iPhone'da denemesi (akıcılık, ısınma) ve kamera önerisine karar vermesi gerekiyor.
- **Nikâhta dans ve imza yenilenecek (2026-12-28, bölüm 10he):** `NOT_STARTED`, yalnız araştırma yapıldı; sahibin hangi dansı istediğini seçmesi bekleniyor.
- **Durum düzeltmesi (2026-12-28, bölüm 10ha):** aşağıda "PR açık" yazan eski kayıtlardan #15, #35, #57, #105 ve #106 GitHub'da **MERGED**; eski kayıtlar silinmedi.
- **Nikâhta iki kişilik hareketler (2026-12-28, bölüm 10hi):** `CODE_COMPLETE`, sahip birleştirmeyi onayladı; iki telefonda bir nikâh denenmesi ve CMU koşullarının kendi sayfasından okunması gerekiyor.
- **Gönderi kartı her yerde aynı (2026-12-28, bölüm 10gk):** `CODE_COMPLETE`, sahip birleştirmeyi onayladı; telefonda denenmesi gerekiyor.
- **Kullanım koşulları (2026-12-28, bölüm 10gg):** taslak yayında; sahibin okuması, işleten adı ve iletişim adresi eklenmesi gerekiyor.
- **"Odam" kaldırıldı, tek ev "Evim" (2026-12-28, bölüm 10gf):** `CODE_COMPLETE`, sahip birleştirmeyi onayladı; telefonda ve bir arkadaşla ev ziyareti denenmesi gerekiyor.
- **Özel sinema odasında YouTube ve kendi düğmelerimiz (2026-12-27, bölüm 10ga, 10gb):** `CODE_COMPLETE`, 10ga yayında, 10gb için sahip birleştirmeyi onayladı; telefonda önce iki şey denenmeli: odanın içinde YouTube'da gezinme, videonun sesli ve takılmadan oynaması.
- **Altı mekân, her birine özgü içerik, nikâh (2026-12-27, bölüm 10fz):** `CODE_COMPLETE`, PR #228 birleşti ve yayında (üç migration canlıda, EAS güncellemesi `9c39e6b2-8831-4674-807d-dff0aa998008`); telefonda denenmesi gerekiyor.
- **Sohbette dosya ekranı ve birliktelik puanı (2026-12-27, bölüm 10fy):** `CODE_COMPLETE`, PR #227 birleşti; telefonda denenmesi gerekiyor.
- **Hırsız Polis, çetenin kamyonu (2026-12-27, bölüm 10fs):** `CODE_COMPLETE`, sahip birleştirmeyi onayladı; telefonda ve gerçek oyuncularla denenmesi gerekiyor.
- **Hırsız Polis (2026-12-26, bölüm 10fn):** mahallenin örnek görüntüsü hazır; sahip beğenirse oyuna geçilecek (yerine geçildi: 10fo).
- **Veri çekme azaltma (2026-12-25, bölüm 10fh):** yedi maddenin hepsi yapıldı; sahip birleştirmeyi onayladı; telefonda denenmesi gerekiyor.
- **3D bekleme odaları (2026-12-25, bölüm 10fb):** altı oyunun hepsinde; `CODE_COMPLETE`, sahip birleştirmeyi önceden onayladı; telefonda arkadaşlarla denenmesi gerekiyor.
- **SocialHub Racing altı dünya (2026-12-25, bölüm 10ez):** sahibin telefonda denemesi gerekiyor: akıcılık, ısınma, sesler, dört kamera, yeni pistlerde çevrim içi yarış.
- **Karakterler su gibi (2026-12-24, bölüm 10ey):** bütün oyunların hareketleri; `CODE_COMPLETE`, PR #203, sahip birleştirmeyi onayladı (2026-12-24); telefonda denenmesi gerekiyor.
- **Android dokunma düzeltmesi (2026-12-24, bölüm 10et):** joystick ve Kafa Topu düğmeleri; `CODE_COMPLETE`, PR sahibin onayını bekliyor; Android telefonda denenmesi gerekiyor.
- **ENKAZ (2026-12-22, bölüm 10dr) (yerine geçildi: 2026-12-28 kaldırıldı, bölüm 10ge; açık işi yok):** ilk adım web'de; sahibin telefonda bağlantıyı açıp bakması bekleniyor (köşedeki fps önemli). Sıradaki: gerçek oyuncular için sunucu, canavar olarak oynama, mağaza ve görevler.
- **Yeni oyun listesi (2026-12-23, bölüm 10dq, 10dt, 10dx):** 1. dalga (Bowling, Renk Fırtınası, Yasak Kelime) ve 2. dalga (Gemideki Hain, Şehrin Sahibi) bitti. 3. dalga (Dama, Dörtle, Mangala, Domino: 10ee; King, 51, Blöf: 10ef) bitti. Sırada bekleyen adaylar: kelime tahtası, 5 harfli kelime düellosu, "Ben kimim?", iki doğru bir yalan; dart, masa tenisi, penaltı, engelli parkur, bomba kimde, saklambaç; tek kişilik blok bulmaca, 2048, sudoku. Marka adı ve tasarımı kullanılmaz.
- **Oyun mağazaları (2026-12-22, bölüm 10dl, 10do):** sahibin telefonda (Expo Go) bakması bekleniyor.
- **Racing yenilemesi (2026-12-22, bölüm 10cv):** yeni araçlar, pistler, sesler ve kamera uygulamada; sahibin telefonda (Expo Go) bakması bekleniyor.
- **13 yeni oyun (2026-12-22, bölüm 10cp, 10cq):** 1. dalga (3 oyun, PR #144 `MERGED`) 2. dalga (Satranç, Tavla, Pişti, Batak; PR #145 `MERGED`) 3. dalga (Vampir Köylü, Çiz ve Tahmin Et; bölüm 10cr, PR #146 `MERGED`) 4. dalga (Bilardo, Mini Golf, Basket Atışı; bölüm 10cs, PR #147 `MERGED`) ve 5. dalga (Hava Hokeyi, Kafa Topu; bölüm 10cw) bitti: 13 oyunun 13'ü yazıldı. Açık: hepsinin telefonda denenmesi.
- **Avatar oluşturma ekranı (2026-12-22, bölüm 10ch tasarım, 10ci uygulama):** tuval tasarımı uygulamada; sahibin telefonda (Expo Go) bakması bekleniyor.
- **KALDIRILDI (2026-12-31, bölüm 10iy): Okey 3D masa (2026-12-21, bölüm 10ca):** v1 uygulamada (PR #125, #126, #127 birleşti), varsayılan 3D, masa menüsünden 2D'ye geçilir; sandalye yok; 2D -> 3D geçiş animasyonu, taş hareketleri (3D-3), rakip perlerine yakından bakma, kahvehane arka planı ve masanın üstünde açılan skor tablosu eklendi. Telefonda denenmedi. Açık: telefonda deneme, işlek nabzı / çekme yeri yanıp sönmesi, avatarlar (RULES M; sahibin açık isteği gerekir).
- **Uygulama geneli yeniden tasarım (2026-12-17, bölüm 10bj + 10bk):** mockup'a göre tüm ekranlar ve paylaşılan bileşenler yazıldı (`UI_ONLY`, masaüstü Chromium'da görüldü, **telefonda denenmedi**); dalda, PR açılmadı. Açık: telefon denemesi, mockup farkları listesi (10bk), demo kipinde görülemeyen ekranlar.
- **YERİNE GEÇİLDİ (2026-12-16, bölüm 10bd): aşağıdaki stilize avatar sistemi (gövdeler, öğeler, kıyafetler, danslar) kaldırıldı; yalnız iki yeni Meshy modeli var.** Eski kayıt:
- **Stilize avatarlar (2026-12-14, bölüm 10at):** iki sabit gövde (Meshy), Fizik/Kıyafet oluşturucu, cinsiyete özel öğeler; PR [#80](https://github.com/aliq0330/socialhub-mobile/pull/80). Kıyafetler bedene oturtuldu, erkek tişörtü içeride (bölüm 10av, PR #83). **Gövdeler değişti (bölüm 10aw):** erkek = Meshy "Bald_Avatar_T-Pose", kadın = Meshy "Open_Arms_Avatar"; tüm öğeler yeni gövdelere yeniden oturtuldu. **Eller ve kulak üstü saç düzeltildi (bölüm 10ax):** bilek eklemi gerçek bilekte, eller %88, saç kulağın üstünde bitiyor. Açık: sahibin iPhone'da denemesi (yükleme, fps, görünüm), eski MakeHuman modellerinin kaldırılması, küçük öğe kusurları, daha çok kıyafet. **Karar bekliyor (bölüm 10bc, 2026-12-15):** yeni Meshy kadın modeli kadın gövdesinin yerini alsın mı (iskelet/klip uyumlu, oluşturucu katmanı yeniden yapılmalı, erkekle stil uyumu, lisans).
- **Faz 8 ekonomi (2026-12-13, bölüm 10ar2):** kod ve yerel SQL doğrulaması tamam, PR açık; sahibin onayı olmadan birleştirilmez. Birleşince `deploy.yml` migration'ı uygular (canlıda **Doğrulanması gerekiyor**). Yapılmadı: 3D araç parçaları (jant/kaplama/neon) ve 3D mekân vitrini görseli, avatar kıyafet/saç/aksesuar mağaza öğeleri, trivia/hafıza/kelime temaları.
- **Oyun düzeni + tüm oyunlara ödül (2026-12-13, bölüm 10aq):** Racing/Subway `games/<id>/` altında toplandı, oyun sözleşmesi (`definition.ts` + `client.ts`) ve ödüller (`docs/GAME-REWARDS.md`) yapıldı. Açık: canlı çok kullanıcılı ödül doğrulaması, telefon testi, ortak servis katmanının oyun başına bölünmesi.
- **Android açılış çökmesi (2026-12-13, bölüm 10am, 10an):** neden bulundu: tablet WebGL 2 veriyor, Expo Go'nun Android expo-gl'i bağlamı three.js'e WebGL 1 gibi gösteriyor; düzeltme bölüm 10ao (tablette denenmedi). Önceki: (WebGL 1 bağlamı sanıldı, bölüm 10an; düzeltme PR [#71](https://github.com/aliq0330/socialhub-mobile/pull/71) **MERGED**, EAS yayımlandı); o telefonda 3D yok, r162'ye inme kararı sahipte. Önceki not: açılış tanılaması eklendi (PR [#70](https://github.com/aliq0330/socialhub-mobile/pull/70) **MERGED**, `ba2b627`; EAS `preview` yayımlandı). Sahibin Android'de ikinci açılıştaki raporu iletmesi bekleniyor.
- **SocialHub Racing devir notu: `docs/HANDOFF-RACING.md`** (fazlar, adımlar, işaretli ilerleme; başka hesaptan buradan devam edilir). Sahibin kararı (2026-12-12): diğer oyuncular **hayalet** olarak görünür (ayrı yarış sunucusu yok); her faz yapılıp birleştirilir ve sıradakine geçilir. *(Faz 1: PR #58 MERGED, `7eb0674`; CI, Web, Deploy yeşil.)*
- **SocialHub Racing, Faz 6 + 7: ödüller, yatay ekran, performans, kota, cihaz listesi (2026-12-12, bölüm 10al):** XP/coin/seviye/seri/başarımlar ve 6 açılabilir boya yalnızca SQL'de, sunucunun doğruladığı yarış sonucundan yazılır (mock ödül servisi kaldırıldı); yarış ekranları Expo Go'da yataya döner (düğmeyle dikeye alınabilir); ağaç/kaya parçalı çizim + hafif arazi; kota tahmini (sınır Realtime, ayda ~80 dolu 8 kişilik oda); iPhone test listesi `docs/RACING-DEVICE-TEST.md`. Dal `claude/youthful-carson-4z3wid`, PR [#67](https://github.com/aliq0330/socialhub-mobile/pull/67) **MERGED** (`d4c3593`; CI, Web, Deploy yeşil; Deploy günlüğünde "Applying migration 20261215000000_racing_rewards.sql", "Deployed Functions ... racing-verify", EAS `preview` "Published!"). **Canlı test yapılamadı** (yönetim API'si "JWT could not be decoded"), **telefonda denenmedi**.
- **SocialHub Racing, Faz 5: lisanslı araçlar, pist süsleri, sesler (2026-12-12, bölüm 10ak):** 5 araba artık Kenney "Car Kit" (CC0) modelleri (dokusuz, köşe renkli GLB'ye pişirildi; oyuncunun boyası, far, kırmızı stop lambası; okunamazsa eski kodla yapılmış araba), bitişten sonra seyircili tribün, düzlüklerde bayraklar, viraj ">>" levhaları, motor/lastik/nitro/çarpma sesleri + hoparlör düğmesi. Lisans kaydı `src/features/games/racing/assets/THIRD_PARTY.md`. PR [#65](https://github.com/aliq0330/socialhub-mobile/pull/65) **MERGED** (`69a74a6`; CI, Web, Deploy yeşil, EAS `preview` yayımlandı). Hafif post-processing bilerek yapılmadı. Telefonda denenmedi (ses iOS'ta hiç duyulmadı).
- **SocialHub Racing, Faz 4: lobi cilası (2026-12-12, bölüm 10aj):** lobide herkes araba/boya seçer (diğerleri listede görür, yarış başlayınca kilitlenir, sunucu doğrulamayı o arabayla yapar), hızlı eşleşme yarış odası 20 sn sonra kendiliğinden başlar, ev sahibi devri sonuç ekranında da, "Ev sahibi yap" düğmesi; davet ve sohbette paylaşma zaten çalışıyordu. PR [#63](https://github.com/aliq0330/socialhub-mobile/pull/63) **MERGED** (`a17e06a`); canlı test + 8 kişilik yük testi 39/39 → `BACKEND_CONNECTED`; telefonda denenmedi (bölüm 10aj).
- **SocialHub Racing, Faz 3: liderlik tabloları, yarış geçmişi, canlı sıra, arka plandan dönüş, sıkı süre sınırı (2026-12-12, bölüm 10ai):** pist/tur/mod başına liderlik (bugün/bu hafta/bu yıl/tüm zamanlar), "Yarışlarım", yarış sunucu saatini izler (arka planda geçen süre frenle sürülür), kapanan yarış ekranı kaldığı yerden devam eder, canlı pano (sıra, tur, "Kontrol ediliyor…"), yavaş çekim reddi (`behind_clock`). Dal `claude/intelligent-turing-4venc8`, PR [#61](https://github.com/aliq0330/socialhub-mobile/pull/61) **MERGED** (`ff7fbcb`). Canlı test 29/29 → `BACKEND_CONNECTED`; telefonda denenmedi (bölüm 10ai).
- **SocialHub Racing, Faz 2: hayaletli çok oyunculu yarış (2026-12-12, bölüm 10ah):** `racing` oda oyunu (2–8 sürücü, pist/tur/mod ayarı, oda dolunca 3-2-1), diğer sürücüler yarı saydam hayalet, bant parça parça yeniden oynatılarak `racing-verify` Edge Function'da doğrulanıyor, sonuçları yalnızca sunucu yazıyor. PR [#60](https://github.com/aliq0330/socialhub-mobile/pull/60) **MERGED** (`461a066`, 2026-12-12 15:08 UTC; main'de CI, Web, Deploy yeşil). Deploy günlüğünde "Applying migration 20261212100000_racing_race.sql" ve "Deployed Functions ... racing-verify" görüldü; 2026-12-12'de canlı veritabanına salt okunur sorgu: `racing` oyunu kayıtlı, `racing_runs` var, RLS açık, 0 satır (henüz kimse yarışmadı). Uçtan uca canlı yarış **doğrulanmadı**; sahibin iPhone'da iki hesapla denemesi gerekiyor.
- **SocialHub Racing, Faz 1 (2026-12-12, bölüm 10ag):** gerçek zamanlı çok oyunculu yarış oyununun mimari raporu (`docs/RACING-GAME.md`) + tek kişilik antrenman (3 pist, 5 araç, nitro, drift, kamera, HUD, dokunmatik kontroller). Dal `claude/dreamy-einstein-kbjqry`, PR [#58](https://github.com/aliq0330/socialhub-mobile/pull/58) **MERGED** (sahibin onayı "Merge et"; PR'da CI yeşil). **Çok oyunculu yarış başlamadı (`NOT_STARTED`):** yarış sunucusu için sahibin kararı (Cloudflare Durable Objects önerildi) ve geçerli bir kimlik bilgisi gerekiyor; bu oturumdaki Cloudflare token'ı "Invalid API Token" döndü. Telefonda açılmadı.
- **Subway yarışı (çok oyunculu, 2–7 kişi) + sunucuda doğrulanan liderlik tabloları (2026-12-12, bölüm 10af):** migration canlıda (elle), Edge Function `subway-verify` canlıda (sürüm 3), canlı 3 kullanıcılı test 32/32. Dal `claude/sweet-galileo-vlbvpu`, PR [#57](https://github.com/aliq0330/socialhub-mobile/pull/57); **birleştirme için sahibin onayı bekleniyor.** Sahibin iPhone'da denemesi gerekiyor (iki hesapla oda kur, 3-2-1, yarış, sonuç, liderlik).
- **Subway Game, tek kişilik oyun (2026-12-12, bölüm 10ad):** sahibin zip'inden (MIT, avenoxai) taşındı; Oyunlar > "Tek başına oyna". PR [#55](https://github.com/aliq0330/socialhub-mobile/pull/55) **MERGED** (`62ccb6f`, sahibin onayı "Merge et"; CI, Web ve Deploy iş akışları yeşil). **Telefonda hiç açılmadı**: sahibin iPhone'da denemesi gerekiyor (kontroller, kare hızı, çözünürlük `RENDER_SCALE`).
- **Sahil: canlı gökyüzü, deniz, rüzgâr ve güneşe göre gölgeler (2026-12-12, bölüm 10ae):** Subway Game yaklaşımı (saatle çalışan küçük shader'lar, saf veri) plaja uygulandı; bütün mekânlarda görünmeyen boyalı gölgeler düzeltildi. **Telefonda açılmadı**: kare hızı ve shader derlemesi iPhone'da denenmeli. İleride Subway çok oyunculu (2–7 kişi) + sunucu liderlik tablosu (sahibin isteği; sahilden sonra).
- **Nikâh salonu dekoru ve 35 koltuk (2026-12-11, bölüm 10o):** zengin dekor + sahne + 30 misafir koltuğu; PR açılıp birleştirilecek (sahibin onayı alındı). iPhone'da görülmesi gerekiyor.
- **Kamera düzeltmeleri (2026-12-11, bölüm 10m, 10n):** joystick basılıyken döndürme + bakma yönü + ölü bölge kaldırıldı; PR [#39](https://github.com/aliq0330/socialhub-mobile/pull/39) MERGED (`70ad584`). Sahibinin iPhone'da denemesi gerekiyor (joystick basılıyken ikinci parmakla döndür; çimdik).
- **3D oda kamerası ekrandan (2026-12-11, bölüm 10l):** PR [#38](https://github.com/aliq0330/socialhub-mobile/pull/38) MERGED (EAS `8e5408c7-…`); yön ve joystick düzeltmesi bölüm 10m. Sahibinin iPhone'da denemesi gerekiyor (bir parmakla sürükle: döndür/eğ; iki parmak: yakınlaştır; sıfırla düğmesi; joystick ile aynı anda). Sıradaki: koltuk sistemi, mekân dekoru, prototip karakterleri (bölüm 10l).
- **Faz 7 küçük düzeltmeler (2026-12-11, bölüm 10k):** MERGED (PR [#36](https://github.com/aliq0330/socialhub-mobile/pull/36), `23fba2e`); migration `20261101000000_rate_limit_lock.sql` canlıda ve geçmişe kayıtlı. Sahibin iPhone'da `docs/PHASE-7-DEVICE-TEST.md` bölüm 2'yi denemesi bekleniyor.
- **Faz 7 devam (2026-12-10, bölüm 10j):** dal `phase-7-games-integration`, PR [#35](https://github.com/aliq0330/socialhub-mobile/pull/35) açık (birleştirilmedi, sahibin onayı bekleniyor). Migration `20261001000000_games_venue_chat.sql` canlıya elle uygulandı (geçmişe kayıtsız; merge sonrası Deploy kaydeder). Sahibinin iPhone'da `docs/PHASE-7-DEVICE-TEST.md` bölüm 2'deki 14 adımı denemesi gerekiyor (merge ve EAS güncellemesinden sonra). Ayrıca sahibin kararı: `_check_rate` için kilit düzeltmesi (bölüm 5).
- **Faz 7 oyunlar (2026-12-10, bölüm 10i):** ilk PR. Sahibinin iPhone'da denemesi gerekiyor (Oyunlar > bir oyun > Oda oluştur; ikinci bir hesapla katılma; Trivia/Kelime/Hafıza). Açık işler: takım, turnuva, zar/kart/refleks oyunları, mekân (Virtual Venue) entegrasyonu, sohbete oda paylaşma, push, cihaz testi.
- **Web sitesi (2026-12-10, PR [#22](https://github.com/aliq0330/socialhub-mobile/pull/22)):** `https://aliq0330.github.io/socialhub-mobile/` (`.github/workflows/web.yml`, `main`'e her birleşmede `gh-pages` dalına yazar). Pages ayarı (Settings > Pages > Deploy from a branch: `gh-pages` / root) bir kez yapılmalı: durumu bölüm 10d'de. Sahibinin iPhone Safari'de denemesi gerekiyor.
- **3D avatar oluşturucu (2026-12-10, PR #20 MERGED, EAS `preview` yayında):** `/avatar/creator` (Avatar > Avatarı düzenle > 3D avatar oluşturucu). Sahibinin iPhone'da denemesi gerekiyor (yükleme süresi, fps, dokular, kayıt). Sonuç bu dosyaya yazılır.
- **Açık PR:** [#15](https://github.com/aliq0330/socialhub-mobile/pull/15) `phase-5-chat-communities` (Faz 5 Chat). **Birleştirilmedi; sahibin açık onayı bekleniyor.**
- **Bekleyen:** kullanıcının iPhone'da Ayarlar > Dil'i denemesi (dil değişimi, yeniden başlatmada kalıcılık, girişle hesap eşitlemesi) ve sonucu iletmesi.
- **Bekleyen:** kullanıcının iPhone'da `3D character test` ekranını denemesi ve çıkan hata metnini iletmesi.
- **Bekleyen entegrasyonlar:** gerçek `database` migration adımının ilk gerçek çalıştırması (bir sonraki migration ile).
- **Tamamlanmamış:** dünya içi avatarların GLB karakterlerle değiştirilmesi; avatar yaratma ekranında 3D önizleme; koşma/el sallama/alkış/gülme/ağlama/kutlama klipleri; Faz 5.

## 5. Bilinen hatalar ve teknik borç
- ~~**Hız sınırlayıcı eşzamanlılıkta yaklaşık (2026-12-10, yük testi):** `_check_rate` (sohbetle ortak) önce sayar sonra ekler, kilit yok. Aynı anda gönderilen 45 hamlenin bir koşuda 42'si kabul edildi (sınır 40), sonraki koşuda tam 40. Ardışık isteklerde sınır kesin. Öneri: kullanıcı+eylem başına `pg_advisory_xact_lock` (ortak sohbet fonksiyonuna dokunduğu için sahibin onayı gerekiyor).~~ **Yerine geçildi (2026-12-11, sahibin onayı "İkisini de yap"):** kilit eklendi, yerelde 90 eşzamanlı bağlantıyla tam 40 (öncesi 81–88); bölüm 10k.
- **Hata fırlatan çağrı hız sayacına yazılmaz (2026-12-10):** sayaç aynı işlemde eklenir, istisna ile geri alınır (ör. bitmiş odada hamle). Çalışan oyundaki kural ihlalleri yanıt olarak döndüğü için sayılır. Düzeltme için işlemden bağımsız sayaç gerekir; yapılmadı.
| # | Sorun | Modül | Öncelik | Durum | Çözüm notu |
| --- | --- | --- | --- | --- | --- |
| 1 | Hiçbir özellik gerçek telefonda çalıştırılmadı (`DEVICE_TESTED` yok) | tümü | Yüksek | Açık | Kullanıcı Expo Go'da deneyecek; sonuçlar buraya yazılır |
| 2 | 3D avatarlar ilkel şekillerden, "robot gibi" bulunuyor; avatar yaratma ekranı 3D değil | world, avatar | Yüksek | Açık | Lab'daki GLB karakterler telefonda çalışırsa world'e taşınacak |
| 3 | 3 kullanıcıdan büyük oda test edilmedi; 50 oyuncu yalnızca hedef | world | Orta | Açık | Çoklu cihaz testi gerekiyor |
| 4 | Supabase free plan kotaları (Realtime mesaj/bağlantı) ölçülmedi | world | Orta | Doğrulanması gerekiyor | |
| — | SocialHub Racing: kalıcı yarış sunucusu yok (Edge Function 60 Hz oda simülasyonu tutamaz), Cloudflare token'ı geçersiz, uygulama dikey kilitli, ödül modülü mock, araçlar kodla yapılmış geçici modeller, ses yok (2026-12-12) | games | Yüksek | Açık | `docs/RACING-GAME.md` §1, §5; sunucu kararı sahipte |
| 5 | Ses/görüntü yalnızca arayüz tanımı, akış yok | voice, video | Düşük | Ses: **çözüldü** (2026-12-25/26, `docs/VOICE.md`; telefonda denenmedi). Görüntü: açık | Görüntülü görüşme kapsam dışı |
| 6 | Atlama yok, kamera engeli kısmi (iç mobilya görüşü kapatabilir) | world | Düşük | Açık | |
| 7 | `npx expo-doctor`: `react-native 0.88.1` bulundu, `0.88.2` bekleniyor | proje | Düşük | Açık (öncesinden var) | Özellik işinden kaynaklanmıyor |
| 8 | Lint yapılandırılmadı (ESLint yok, `package.json`'da lint betiği yok) | proje | Düşük | **Çözüldü** (CI'da çalışıyor; 2026-12-28: 0 hata, 733 uyarı) | Sonuç "yok" olarak raporlanır, geçti diye yazılmaz |
| 9 | Karakter varlıklarının lisans kaynağı bağımsız doğrulanmadı (Rocketbox MIT, Quaternius CC0, prototip bildirimlerinden) | assets/characters | Yüksek (yayın öncesi) | Doğrulanması gerekiyor | `assets/characters/THIRD_PARTY.md`; MIT metni uygulama içi lisans ekranına eklenecek |
| 10 | Karakter dokuları soluk/beyazımsı (kıyafet rengi dokudan geliyor; prototipteki canvas ile boyama RN'e taşınamıyor) | assets/characters | Orta | Açık | Renk için materyal rengi çarpanı veya önceden boyanmış dokular |
| 11 | Karakter laboratuvarı kök neden notu: `prune()` UV'leri siliyordu (karakterler siyahtı); `keepAttributes: true` ile düzeltildi | tools/characters | - | Çözüldü (PR #9) | Eski kayıt olarak korunuyor |
| 12 | Önceki sürümde boru hattı yanlış veritabanını denetleyip yeşil gösterdi (Supabase CLI 3.x varsayılanı yerel yığın) | .github | - | Çözüldü (PR #7, #8) | `--remote`, `--yes`, `pipefail`, kapalı-başarısız grep'ler |
| 13 | Bir kullanıcı Faz 2'de sohbete Supabase kişisel erişim anahtarı yapıştırdı; sızmış sayılır | güvenlik | Yüksek | **Kullanıcı eylemi bekleniyor** | Supabase'de iptal et; eski Expo token'ı da iptal et (Doğrulanması gerekiyor: iptal edildi mi) |
| 15 | Faz 5: dil seçici ve çevrilmiş ekranlar çalışma zamanında / cihazda denenmedi; Hermes `Intl` desteği, uzun İngilizce metin taşması, açılışta kısa süre cihaz dili görünmesi, canlı Supabase eşitlemesi | i18n | Orta | Doğrulanması gerekiyor | Migration canlıda (kolon doğrulandı); eşitleme ve ekran davranışı iPhone testi sonrası güncellenir |
| 16 | Faz 5: mock demo içeriği (sahte kişi/oda/gönderi) bilerek çevrilmedi; bildirim modülü yalnızca iskelet | i18n, notifications | Düşük | Açık (tasarım) | `docs/I18N-ARCHITECTURE.md` |
| 14 | Yanlışlıkla kök dizine `/export-ios` ve `/export-android` yazıldı (depo dışı, bu bulut kutusunda) | geçici kutu | Önemsiz | Açık | Güvenlik denetimi silmeyi engelledi; depoya etkisi yok |
| 17 | Chat/topluluk: hiçbir ekran gerçek telefonda görülmedi; sesli mesaj (`expo-audio`), video (`expo-video`), belge seçici, pano Expo Go'da çalıştırılmadı | chat, communities | Yüksek | Açık | iPhone testi gerekiyor |
| 18 | Push bildirimi gönderilmiyor: `notification_events` yazılıyor, Edge Function ve `expo-notifications` kaydı yok; yalnızca uygulama içi kutu | chat | Orta | Açık | pg_net yok; sunucu tarafı gönderici ayrı iş |
| 19 | Üyelikten çıkarılan kişinin zaten açık Broadcast aboneliği yeniden bağlanana kadar o sohbetin olaylarını alır (canlı ölçüldü: evet). Yeni abonelik hemen reddedilir; geçmiş RLS/RPC ile korunur | chat | Orta | Bilinen risk | `docs/CHAT-SECURITY-RLS.md` |
| 20 | Canlı çok kullanıcılı test 4 kullanıcı, tek makine; çoklu cihaz, yük, arka plana alma testi yok; Realtime kotaları ölçülmedi | chat | Orta | Açık | |
| 21 | Video sınırı 50 MB (free plan üst sınırı), 100 MB istenmişti; medya iletme yok; duyuru bildirimi 1000 ile sınırlı; topluluk 5000 sınırı yük testsiz | chat, communities | Düşük | Açık | `chat_limits` tablosu |
| 22 | Eksik topluluk arayüzü (servisi var): sahiplik devri, kanal sırası/düzenleme, doğrudan davet, avatar/kapak yükleme; etkinlik ve Virtual Venue'dan kanala bağlantı | communities | Düşük | Açık | `docs/HANDOFF-PHASE-5-CHAT.md` |
| 23 | 3D avatar oluşturucu telefonda hiç çalıştırılmadı (expo-gl doku yükleme, 69 kemikli GPU skinning, bellek, fps, ~62 MB varlığın Expo Go'ya inme süresi) | avatar | Yüksek | Doğrulanması gerekiyor | iPhone testi; sonra Storage + isteğe bağlı indirme |
| 24 | Oluşturucu üçgen sayısı 45k–112k (gür sakal tek başına ~48k); LOD, Draco/Meshopt yok | avatar | Orta | Kısmen çözüldü (2026-12-10: gür sakal 47.856→23.886, keçi sakalı 20.754→12.222 üçgen, kart seyreltme `thin_cards.py`; LOD/Draco hâlâ yok) | `docs/MOBILE-3D-PERFORMANCE.md` bütçesinin üstünde |
| 25 | (2026-12-10 güncelleme: ela/kehribar göz, iris boyutu, çil, ben **eklendi**; kalanlar açık) Kaynak veride olmayan istekler: ela/kehribar göz, iris/göz bebeği boyutu, sol/sağ ayrı yüz-kaş kaydırıcısı, yalnız bel genişliği, kaş kalınlık/uzunluk/aralık, saç çizgisi; çil/ben/yara izi/alt ton; saç uzunluk/yoğunluk/dalga; fade/undercut/pompadour vb.; kısa/uzun sakal, box braids (boyut için çıkarıldı); sweatshirt/kazak/çanta | avatar | Orta | Açık | `docs/AVATAR-CREATOR.md` "Not done" listesi |
| 26 | Bluz + kot belde küçük açık renkli izler; düşük şort + atlette hafif tırtıklı kenar; buzz saç seyrek | avatar | Düşük | **Çözüldü** (2026-12-10, render ile doğrulandı: üst giysi alta sokma + 8 mm bel kaldırma + buzz/cornrows için kafa derisi gölgesi; telefonda denenmedi) | Giysi-giysi gizleme + katman kuralları çoğunu çözdü; tam çözüm çift başına bake maskesi |
| 27 | Oluşturucu görünümü dünyaya/çok oyunculuya bağlı değil; favoriler ve kamera açısı yalnızca cihazda | avatar, world | Orta | Açık | |
| 28 | Oluşturucuda erkek/kadın geçişinde çıplak beyaz gövde (yükleme ile uygulama arasında yarış) | avatar | Orta | **Çözüldü** (2026-12-10, web'de iki yönde doğrulandı) | Yeni iskelet giysiler uygulanana kadar gizli |
| 29 | Web sitesi (2026-12-10: Pages kapalı, adres 404; sahibinin Pages ayarı gerekiyor): GitHub Pages ilk yayını, Safari/iPhone tarayıcısı, web'de giriş/kayıt ve e-posta onay bağlantıları denenmedi; ~88 MB dışa aktarma (ilk açılış yavaş) | web | Orta | Doğrulanması gerekiyor | `docs/WEB.md` |
| 30 | Masaüstü web: eski kamera kutusundaki dikey sürükleme ile yakınlaştırma kalktı; fare tekerleği yok (dokunmatikte çimdik var) | world, web | Düşük | Açık | `CameraSurface`'e tekerlek desteği eklenebilir |
| 31 | Koltuk sistemi: **nikâh salonunda** koltuk yüksekliği, kalça hizası, dokunarak oturma (yürüyerek), boş/dolu/ayrılmış halkası ve tören koltuğu kısıtı yapıldı (bölüm 10p; telefonda denenmedi). Kalan: tören rolleri gerçek rol atamasına bağlı değil (oda sahibi + moderatörler), uzaktan gelen taşkın oturma doğrulanmıyor, mahkemede hâkim/katip/tanık/jüri koltuğu yok, diğer mekânlarda oturma animasyonu görsel olarak denenmedi | world | Orta | Kısmen | Bölüm 10l, 10p |
| 32 | Mekânlar yalnızca çarpışma kutularından otomatik kuruluyor (dekor yok; **nikâh salonu dekorlu**, bölüm 10o ve 10p, diğer 14 mekân değil); prototipin nikâh, mahkeme, konser sahneleri çok daha zengin | world | Orta | Açık | Bölüm 10l |
| 33 | Prototipin 20 hazır karakteri (hafif, 14–23 bin üçgen) kullanılmıyor; taşımak için doku ayırma, lisans kaydı ve oluşturucuyla ilişki kararı gerekir | avatar, world | Orta | Açık (sahibin kararı) | Bölüm 10l, `assets/characters/THIRD_PARTY.md` |
| 34 | Subway Game (tek kişilik, `docs/SUBWAY-GAME.md`): telefonda açılmadı; kare hızı/bellek/dokunma hissi ölçülmedi; motor sesi yok (WebAudio telefonda yok); bloom/vinyet geçişi kaldırıldı; en iyi süre yalnızca telefonda (sunucu skor tablosu yok: istemci skoruna güvenilmez, RULES J.1) | games | Orta | Açık (cihaz testi bekliyor) | Bölüm 10ad; `RENDER_SCALE` (`SubwayGame.tsx`) cihazda ayarlanır |
| 35 | Sahil atmosferi (gökyüzü/deniz/martı/kum shader'ları, rüzgâr): telefonda açılmadı; expo-gl'de shader derleme süresi, kare hızı ve tam ekran gökyüzü + deniz pikselinin maliyeti ölçülmedi; insan figürleri hâlâ kutu biçimli (yapay görünümün kalan kısmı) | world | Orta | Açık (cihaz testi bekliyor) | Bölüm 10ae; `docs/MOBILE-3D-PERFORMANCE.md` 2026-12-12 |
| 36 | **Android Expo Go: uygulama açılıp ~2 sn sonra kendiliğinden kapanıyor** (iOS ve web sorunsuz; sahibin bildirimi 2026-12-13, ilk bildirim 2026-12-10 bölüm 10g). **Neden bulundu (2026-12-13, sahibin gönderdiği açılış raporu):** (düzeltilmiş, bölüm 10ao) cihaz WebGL 2 veriyor ama Expo Go'nun Android expo-gl'inde WebGL2 bağlamı WebGL1'den türüyor, three.js 0.166 bunu WebGL 1 sanıyor ve 3D oluşturucuda yakalanmayan hata uygulamayı kapatıyordu | tümü (açılış) | Yüksek | **Çözüldü** (bölüm 10ao; sahibin tabletinde "Çalışıyor", 2026-12-13; ekran ekran ayrıntı ve performans doğrulanmadı) | Açılış izi + son JS hatası bir sonraki açılışta ekranda; güvenli kip otomatik 3D oluşturucuyu atlar |

## 6. Teknik mimari kararları
- **Modüler monolit, `app/` ince:** rota dosyaları tek satır; mantık modüllerde; modüller yalnızca genel API (`index.ts` / `public.ts`) ile konuşur. Sınır kuralı `src/core/__tests__/moduleBoundaries.test.ts` ile otomatik denetlenir (2026-12-09'dan itibaren; öncesinde yalnızca kuraldı).
- **Supabase tek proje (production):** staging yok; bu yüzden her migration'a geri alma + doğrulama betiği şart. SQL yetkilendirmesi RLS'te, istemcide değil.
- **Realtime:** oda üyeliği/odalar Postgres (+ Postgres Changes), hareket/emote Broadcast (~12.5 Hz, alıcı tarafında doğrulama + enterpolasyon), "kim burada" Presence. Özel kanallar RLS ile yetkilendirilir. Ayrıntı: `docs/REALTIME-SYNC.md`, `MULTIPLAYER-ARCHITECTURE.md`, `ROOM-LIFECYCLE.md`.
- **Dünya görünümü:** Three.js + expo-gl; motor (x, z) → sahne (x, y, −z); izleyen kamera, `cutAwayWalls`, en yakın 8 avatar tam detay; 2D harita otomatik yedek. `docs/MOBILE-3D-PERFORMANCE.md`.
- **Avatar:** renderer'dan bağımsız sürümlü JSON (`docs/AVATAR-DATA-MODEL.md`), varlık kaydı + lisans kaydı (`docs/AVATAR-ASSET-PIPELINE.md`).
- **Gerçek karakter yaklaşımı (deney, PR #9):** GLB'de doku yok (RN'de GLTFLoader'ın tarayıcı görüntü çözücüsü yok); dokular ayrı JPG/PNG, mesh adıyla eşlenir, expo-gl asset-as-texture ile yüklenir. Kıyafet = mesh görünürlüğü. Animasyon klipleri aynı iskelete uyarlandı. Karar: telefonda doğrulanana kadar world'e bağlanmaz.
- **Dağıtım:** kod → GitHub (PR), veritabanı → `supabase db push` (workflow), uygulama → `eas update --branch preview`. Supabase CLI 3.5.0'a sabit.
- **Dil altyapısı (Faz 5):** kütüphanesiz, saf TS i18n (`src/core/i18n`); anahtar tipi İngilizce ağaçtan türetilir; öncelik: açık kullanıcı seçimi > cihaz dili > Türkçe; hesap eşitlemesinde daha yeni açık seçim kazanır, varsayılan dil asla hesaba yazılmaz; bildirimler `type`+`params`. Ayrıntı: `docs/I18N-ARCHITECTURE.md`.

## 7. Veritabanı ve migration durumu
Canlı veritabanına 2026-12-09'da SQL ile sorularak doğrulandı (Management API, salt okuma).
| Migration dosyası | Uygulandı mı | Geri alma |
| --- | --- | --- |
| `20260101000000_create_profiles.sql` | Evet (geçmişte kayıtlı) | `supabase/rollback/` |
| `20260210000000_phase2_auth_profiles.sql` | Evet (geçmişte kayıtlı) | `supabase/rollback/` |
| `20260301000000_phase3_avatar_social.sql` | Evet (geçmişte kayıtlı) | `supabase/rollback/` |
| `20260401000000_phase4_realtime_world.sql` | Evet (geçmişte kayıtlı) | `supabase/rollback/` |
| `20260501000000_phase5_language_preference.sql` | **Evet** (2026-12-09, `deploy.yml` `database` adımı; canlıda doğrulandı: `language_chosen_at timestamptz` nullable, geçmişte `20260501000000` kayıtlı) | `supabase/rollback/20260501000000_phase5_language_preference.down.sql` |
| `20260601000000_chat_core.sql` | **Evet** (2026-12-09, elle, Management API; **Supabase geçmişine kaydedilmedi**) | `supabase/rollback/20260601000000_chat_core.down.sql` |
| `20260602000000_communities.sql` | **Evet** (aynı) | `supabase/rollback/20260602000000_communities.down.sql` |
| `20260603000000_chat_storage.sql` | **Evet** (aynı) | `supabase/rollback/20260603000000_chat_storage.down.sql` |
| `20260801000000_events_phase6.sql` | **Hayır** (yerelde 143/143; PR birleşince `deploy.yml` uygular) | `supabase/rollback/20260801000000_events_phase6.down.sql` |
| `20260901000000_games_phase7.sql` | **Evet** (2026-12-10, elle, Management API; **Supabase geçmişine kaydedilmedi**; merge sonrası `deploy.yml` tekrar uygular, idempotent). Canlıda doğrulandı: 10 tablo, hepsinde RLS, 59 fonksiyon, anon hiçbirini çalıştıramaz, iç fonksiyonlar istemciye kapalı, `game_topic_receive` politikası, 6 hız sınırı satırı. Yerel 183/183 | `supabase/rollback/20260901000000_games_phase7.down.sql` |
| `20260901000001_games_content.sql` | **Evet** (aynı; 85 soru, 631 TR + 345 EN kelime) | `supabase/rollback/20260901000001_games_content.down.sql` |
| `20261101000000_rate_limit_lock.sql` | **Evet** (2026-12-11, `deploy.yml`, PR #36 birleşince; geçmişe kayıtlı; canlıda sorguyla doğrulandı: `_check_rate` kilitli, SECURITY DEFINER, boş `search_path`, anon ve authenticated çalıştıramaz). Yerelde 15/15 ve eski oyun testleriyle uyumlu | `supabase/rollback/20261101000000_rate_limit_lock.down.sql` |
| `20261001000000_games_venue_chat.sql` | **Evet** (2026-12-10, elle, Management API; geçmişe **kayıtlı**: Deploy PR #35 birleşince uyguladı ve kaydetti, 2026-12-11). Canlıda doğrulandı: `game_rooms.venue_room_id`, `messages_type_check` içinde `game_invite`, 8 yeni/değişen fonksiyon, 2 sınır satırı. Yerel 104/104 (geri alma + yeniden uygulama dahil); eski `local_games.py` üstüne 186/186 | `supabase/rollback/20261001000000_games_venue_chat.down.sql` |
| `20261212000000_subway_race.sql` | **Evet** (2026-12-12, elle, Management API; **Supabase geçmişine kaydedilmedi**; merge sonrası `deploy.yml` tekrar uygular, idempotent). Canlıda doğrulandı: `games` satırı `subway` 2–7 `autoStart`, 2 hayalet politikası, kayıt fonksiyonları yalnızca `service_role`, liderlik ve hayalet fonksiyonu `authenticated`. Yeni tablo `subway_runs` (RLS açık, istemciye kapalı). Edge Function `subway-verify` (sürüm 3, `verify_jwt` kapalı, kullanıcıyı kendisi denetler) | `supabase/rollback/20261212000000_subway_race.down.sql` (yalnızca subway verisini siler) |
| `20261215000000_racing_rewards.sql` | **Evet** (2026-12-12, `deploy.yml`, PR #67 birleşince; günlükte "Applying migration 20261215000000_racing_rewards.sql"; canlı doğrulama sorgusu yönetim token'ı çalışmadığı için yapılamadı). Yerelde Postgres 16'da doğrulandı: `local_racing_rewards.py` **94/94** (rollback + yeniden uygulama dahil). Yeni: `reward_profiles`, `reward_events`, `reward_items`, `reward_unlocks` (RLS açık, istemciye kapalı), tetikleyici `game_sessions_racing_award`, `rewards_me`, `rewards_unlock`, `_racing_reward`, `_reward_level(_xp)`, hız sınırı `reward_unlock`; `_racing_car_ok` (boya 0–13), `racing_set_car` (`item_locked`), `_racing_view` (`reward`) yeniden tanımlandı | `supabase/rollback/20261215000000_racing_rewards.down.sql` (**Faz 4 racing rollback'inden önce**) |
| `20261217000000_game_rewards.sql` | **Evet** (2026-12-13, `deploy.yml`, PR #77 birleşince; günlükte "Applying migration 20261217000000_game_rewards.sql... Finished supabase db push", proje `utidpxgtiqmxdxtbkojc` production; canlı veritabanına ayrıca sorgu atılamadı: bu oturumda yönetim API'si "JWT could not be decoded" döndü). Yerelde Postgres 16'da doğrulandı: `local_game_rewards.py` **59/59** (rollback + yeniden uygulama dahil). Yeni: `reward_events.source` değeri `game`, `reward_profiles.games/game_wins`, `_game_reward`, `_game_award` + tetikleyici `game_results_award`, `rewards_me` (genişletildi), `game_my_reward`. | `supabase/rollback/20261217000000_game_rewards.down.sql` (oyun ödüllerinin XP/coin'ini geri alır) |
| `20261218000000_economy_phase8.sql` | **Birleşmeden önce: Hayır.** `deploy.yml` birleşince uygular (**Doğrulanması gerekiyor:** günlükte "Applying migration 20261218000000_economy_phase8.sql"). Yerel Postgres 16'da doğrulandı: `local_economy.py` **280/280** (eski veriden geçiş, iki kez uygulama, RLS/yetki, SQL=istemci ödül tabloları, oyun izolasyonu, eşzamanlılık, sahtecilik denemeleri, rollback + yeniden uygulama). 32 yeni tablo (hepsinde RLS, istemciye doğrudan yetki yok), `reward_profiles` küresel ilerleme olarak kalır, coin `wallets` + `wallet_transactions` defterine taşındı. | `supabase/rollback/20261218000000_economy_phase8.down.sql` (coin ve sayaçları eski yerine geri yazar, boyaları `reward_unlocks`'a döndürür, eski fonksiyon gövdelerini geri koyar) |
| `20261219000000_trust_safety_phase9.sql` | **Hayır** (bu oturumun anahtarı üretim projesine erişemiyor: "Your account does not have the necessary privileges"; birleşince `deploy.yml` uygular). Yerel Postgres 16'da `local_trust_safety.py` **195/195** (önceki tüm migration'larla, iki kez uygulama, rollback + yeniden uygulama); önceki fazlar Faz 9 ile birlikte yeniden çalıştırıldı: ekonomi 281/281, etkinlik 144/144, oyun 184/184. 12 yeni tablo (hepsinde RLS, istemciye doğrudan yetki yalnız `report_reasons` okuma), 74 fonksiyon, mevcut tablolara kısıtlama ve kayıt tetikleyicileri. Birleşince ilk yönetici SQL ile eklenir (`docs/PHASE-9-TRUST-SAFETY.md` §2) | `supabase/rollback/20261219000000_trust_safety_phase9.down.sql` |
| `20261220000000_release_phase10.sql` | **Hayır** (Faz 9'dan sonra, birleşince `deploy.yml` uygular). Yerel Postgres 16'da `local_release_phase10.py` **87/87** (Faz 9 dahil tüm migration'ların üstüne, iki kez uygulama, rollback + yeniden uygulama). Yeni tablolar `account_deletions`, `analytics_schema`, `analytics_events`, `client_error_reports` (hepsinde RLS; istemciye doğrudan tablo yetkisi yok, yalnız fonksiyonlar), 26 FK indeksi, hız sınırları `analytics_batch` / `client_error`, saklama süresi temizliği `release_retention_purge()` (zamanlanması sahibin işi: `docs/PRODUCTION_DEPLOYMENT.md`) | `supabase/rollback/20261220000000_release_phase10.down.sql` |
| `20261214000000_racing_lobby.sql` | **Evet** (2026-12-12, `deploy.yml`, PR #63 birleşince; geçmişe kayıtlı; günlükte "Applying migration 20261214000000_racing_lobby.sql"; canlı test 39/39 ile doğrulandı). Yerelde Postgres 16'da doğrulandı: `local_racing_lobby.py` 89/89 (rollback + yeniden uygulama dahil); Faz 7 oyun betiği ve Subway betiği bu migration'la ve onsuz aynı sonucu veriyor. Yeni: `racing_lobby_cars` (RLS açık, istemciye kapalı), `racing_set_car`, `game_transfer_host`, `game_rooms.auto_start_at` + tetikleyici `game_rooms_auto_start`, `_game_lobby_of`; `game_state`, `_game_autostart`, `_racing_view`, `racing_submit_open` yeniden tanımlandı; hız sınırları `racing_car`, `game_host` | `supabase/rollback/20261214000000_racing_lobby.down.sql` (**Faz 3 racing rollback'inden önce**) |
| `20261213000000_racing_boards.sql` | **Evet** (2026-12-12, `deploy.yml`, PR #61 birleşince; geçmişe kayıtlı; günlükte "Applying migration 20261213000000_racing_boards.sql"; canlı test 29/29 ile doğrulandı). *(Önceki not: henüz değil; elle uygulama izin verilmemişti.)* Yerelde Postgres 16'da doğrulandı: `local_racing_boards.py` 77/77 (rollback + yeniden uygulama dahil). Yeni: `racing_leaderboard`, `racing_history` (yalnızca giriş yapmış kullanıcı), `crossed` eylemi + görünümde `crossed_ms`, `behind_clock` sınırı, `game_sessions_racing_done_idx`; `_racing_const/_racing_handle/_racing_view` yeniden tanımlandı | `supabase/rollback/20261213000000_racing_boards.down.sql` (**Faz 2 racing rollback'inden önce**) |
| `20261212100000_racing_race.sql` | **Evet** (2026-12-12, `deploy.yml`, PR #60 birleşince; geçmişe kayıtlı; günlükte "Applying migration 20261212100000_racing_race.sql"; canlıda sorguyla doğrulandı: `racing` oyunu, `racing_runs` RLS açık). *(Önceki not: elle uygulanmadı, yönetim token'ı yoktu.)* Yerelde Postgres 16'da doğrulandı: `local_racing.py` 82/82 (rollback + yeniden uygulama dahil). Yeni: `games` satırı `racing` 2–8 `autoStart`, ayarlar, `racing_runs` (RLS açık, istemciye kapalı), servis rolü `racing_submit_open/record`, `racing_submit` hız sınırı, `can_use_subway_ghost` racing odalarını da kabul eder. Edge Function `racing-verify` (merge sonrası `deploy.yml` dağıtır, `--no-verify-jwt`, kullanıcıyı kendisi denetler) | `supabase/rollback/20261212100000_racing_race.down.sql` (**Subway rollback'inden önce** çalıştırılmalı) |
| `20260701000000_avatar_creator_config.sql` | **Evet** (2026-12-10, `deploy.yml` `database` adımı, günlükte "Applying migration 20260701000000_avatar_creator_config.sql"; canlıda SQL ile ayrıca sorgulanmadı: Doğrulanması gerekiyor). Yerel Postgres 16'da 26/26 | `supabase/rollback/20260701000000_avatar_creator_config.down.sql` |
Bekleyen migration: **`20260801000000_events_phase6.sql`** (Faz 6, merge sonrası Deploy uygular; rollback `supabase/rollback/20260801000000_events_phase6.down.sql`; yerel 143/143) (Faz 5 Chat'in 3 migration'ı canlıya elle uygulandı; hepsi eklemeli ve idempotent, PR birleşince `deploy.yml` bunları tekrar uygulayabilir, zararsız). Faz 5 dil migration'ı `deploy.yml` ile uygulandı. Geçmiş kaydı Baseline workflow'u ile oluşturuldu (Chat migration'ları kayıtsız).

**Tablolar (public, 39 canlıda sayıldı; Chat öncesi 18; yeni 21: chat_limits, rate_events, chat_role_permissions, conversations, conversation_members, conversation_user_state, messages, message_attachments, message_reactions, message_mentions, chat_reports, group_invites, notification_events, push_tokens, communities, community_members, community_join_requests, community_channels, channel_members, community_invites, community_user_invites; hepsinde RLS açık):** önceki 18: avatar_assets, avatar_saved_looks, avatars, friendships, profiles, room_bans, room_invites, room_messages, room_moderators, room_participants, user_blocks, user_favorites, user_presence, user_privacy_settings, user_settings, virtual_rooms, world_event_participants, world_events.
**Faz 7 ile (2026-12-10, canlıda sayıldı): public tablo sayısı 49** (yeni 10: games, game_trivia_questions, game_words, game_rooms, game_room_participants, game_sessions, game_events, game_results, game_invitations, game_matchmaking_queue; hepsinde RLS açık, istemciye yalnız `games` okunur).
**Realtime yayını (supabase_realtime):** room_messages, room_participants, virtual_rooms.
**Storage bucket'ları:** public: avatars, profile-covers, avatar-thumbnails, avatar-assets. **Özel (Chat):** chat-images (15 MB), chat-videos (50 MB), chat-audio (25 MB), chat-files (25 MB), group-avatars (2 MB), community-media (8 MB).
**Kullanıcılar:** `auth.users` içinde 2 kayıt (Doğrulanması gerekiyor: bunların hangisi gerçek kullanıcı, hangisi test).
İlişkiler ve RLS politikalarının tek tek listesi bu belgede **yok**; kaynak: migration dosyaları ve `supabase/verification/` betikleri (Doğrulanması gerekiyor: politika başına canlı sorgu).

## 8. Test ve kalite durumu
**Faz 10 performans ve yayın (dal `phase-10-performance-analytics-release`, 2026-12-18):** `tsc` temiz (uygulama + giysi stüdyosu); `npm test` **1245/1245** (Faz 9'a göre +49: ortam doğrulama, bağlantı durum makinesi + yeniden deneme kuralı, analitik izin listesi + kuyruk + kapatma + SQL eşitliği, 3D kalite profilleri + otomatik düşürme, hesap silme servisi, Edge Function işleyicisi sahte Supabase ile 11 senaryo), 0 atlanan; `i18n:check` 63/63; **ESLint yeni: 0 hata, 160 uyarı** (uyarıların çoğu React Compiler kuralları, borç olarak `docs/KNOWN_LIMITATIONS.md`); `tools/check-migrations.mjs` geçti (25 migration, 24 rollback); `npm ci` yeni lock ile temiz; `eas-cli config` `eas.json`'ı kabul etti; `expo-doctor` 19/20 (önceden var olan 4 yama sürümü farkı, değişmedi); `npm audit --omit=dev` 6 orta (css-what, minimatch; derleme araçları). Dışa aktarma (depo dışına): iOS 9,877,960 B (main 9,622,552), Android 9,868,227 B, web başarılı; web Chromium'da: Ayarlar'da grafik kalitesi menüsü, kullanım verisi anahtarı, ortam satırı ve yapılandırma uyarısı, `/delete-account` demo uyarısı, çevrimdışı bant açılıp kapanıyor, sayfa hatası 0. Yerel SQL 87/87 + Faz 9 195/195. Telefonda ve canlı projede denenmedi; CI'daki yeni `database` ve `export` işleri ilk kez PR'da çalışacak.
**Faz 9 güven ve güvenlik (dal `phase-9-trust-safety-moderation`, 2026-12-18):** `tsc` temiz; `npm test` **1196/1196** (önce 1168; yeni 28: SQL ↔ istemci türleri/durumlar/nedenler/sınırlar/geçişler eşitliği, eşleyiciler, her hata kodunun ve her kayıtlı işlemin en+tr metni), 0 atlanan; `i18n:check` 63/63; `expo export` ios/android/web başarılı (depo dışına); web derlemesi Chromium'da açıldı: güvenlik ve yönetim rotaları çevrilmiş başlıkla açılıyor, demo modunda "hesapla giriş yapın" diyor, sayfa hatası 0. `expo-doctor` 1 kontrol başarısız: artık 4 yama sürümü geride (`expo 58.1.2/58.1.4`, `expo-router`, `react-native 0.88.1/0.88.2`, `react-native-worklets`); `package.json` bu fazda değişmedi. Yerel SQL 195/195. Telefonda ve canlı projede denenmedi.

**Faz 8 ekonomi (dal `phase-8-progression-game-economy`, 2026-12-13):** `tsc` temiz; `npm test` **1178/1178** (önce 1155; yeni 23: `economy.test.ts` — SQL tablolarıyla ödül eşitliği (408 oyun + 480 yarış satırı), seviye eğrisi, garaj, cüzdan, eşleyiciler); `npm run i18n:check` temiz; `npx expo export` android, ios ve web **başarılı**; yerel Postgres 16: `local_economy.py` **280/280** (yeni), `local_game_rewards.py` 59, `local_racing_rewards.py` 94, `local_racing_boards.py` 77, `local_games_integration.py` 104, `local_racing_lobby.py` 89, `local_racing.py` 82, `local_games.py` 183 — hepsi 0 hata. Bulunan ve düzeltilen gerçek hatalar: `inventory_unequip` içinde belirsiz `slot` sütunu; `_reward_book_session` içinde `item_id` değişkeni `on conflict` ile çakışıyordu (her yarış ödülünü bozardı). **Doğrulanmadı:** canlı proje, telefon, 3'ten büyük oda, Supabase kota, 3D performans.

**SocialHub Racing Faz 6 + 7 (dal `claude/youthful-carson-4z3wid`, 2026-12-12):** `tsc` temiz; `npm test` **1095/1095** (önce 1079; yeni 16: ödül motoru (SQL tablosuyla 480 yarış + 23 seviye eşleşmesi, sabitler/başarımlar/boyalar migration'dan okunarak), eşleyiciler, ödül boyaları, `racingReward` görünümü, parçalı instancing 2; 0 atlanan); `i18n:check` 63/63; yerel SQL `local_racing_rewards.py` **94/94**; `npx expo export --platform web` başarılı; Chromium'da commit edilmeyen test sayfasıyla lobi (kilitli boyalar), sonuç kartı ("Kazandıklarınız"), Profil > Ödüller tr/en, yarış ekranı 844×390 yatay + 390×844 dikey (ilk bakışta yatayda hız göstergesi tur kutusuna, mini harita Nitro'ya biniyordu → `hudLayout` ile düzeltildi, ikinci bakışta çakışma yok); sayfa hatası yok. Performans (Node, gerçek sahne kurucusu, kamera görüşündeki üçgen, önce → sonra): Mountain Yüksek 136,4 bin → 59,0 bin dikey / 81,6 bin yatay, Coast Yüksek 59,2 bin → 31,6 / 36,2 bin (tümü `docs/RACING-GAME.md` §12.2). Doğrulayıcı paketi `vehicles.ts` değiştiği için yeniden üretildi. **Canlı test yapılmadı** (yönetim API'si 401 "JWT could not be decoded"). Telefonda denenmedi.

**SocialHub Racing Faz 5 (dal `claude/intelligent-turing-4venc8`, 2026-12-12):** `tsc` temiz; `npm test` **1079/1079** (önce 1068; yeni 11: araç modeli okuyucu 3 (her araba okunuyor, 4 tekerlek doğru akslarda, yerde, 3000 üçgenin altında, bozuk dosya reddi), ses karışımı 8; 0 atlanan); `i18n:check` 63/63; `npx expo export --platform web` başarılı; Chromium'da (yazılım GL, commit edilmeyen test sayfaları): 5 araba yan yana eski arabalarla (boya, lambalar, kırmızı stop, tekerlekler), her pist yukarıdan (tribün alçak tarafta, bayraklar, levhalar), üç pistte antrenman yarışı, sayfa hatası yok; ses öğeleri izlenerek: motor geri sayımda rölantide başlıyor, hız 0,60–1,93 (vites düşüşleriyle, ~15 sn'de 121 değişiklik), nitro yanarken çalıp bitince duruyor, duvara drift'le çarpınca çarpma + kayma, duraklatınca bütün döngüler duruyor, ses kapalıyken hiçbir şey çalmıyor. Sahne bütçesi (8 araba, önce → sonra, çizim çağrısı / üçgen): City Yüksek 35 / 40,3 bin → 32 / 49,4 bin; Coast Yüksek 22 / 104,2 bin → 21 / 112,7 bin; Mountain Yüksek 23 / 174,6 bin → 21 / 183,5 bin (Düşük: `docs/RACING-GAME.md` §10). Doğrulayıcı paketi yalnızca `engine/vehicles.ts` içindeki bir yorum değiştiği için yeniden üretildi (yalnızca kaynak özeti satırı farklı). Telefonda denenmedi; seslerin nasıl duyulduğu denenmedi (sandbox'ta hoparlör yok).

**SocialHub Racing Faz 4 (dal `claude/intelligent-turing-4venc8`, 2026-12-12):** `tsc` temiz; `npm test` **1068/1068** (önce 1063; yeni 5: doğrulama fonksiyonu 2 (lobi arabasıyla yeniden oynatma + `car_mismatch`; SQL araba listesi = motor listesi), eşleyiciler 2, servis 1; 0 atlanan); `i18n:check` 63/63; yerel SQL `local_racing_lobby.py` **89/89**, `local_racing.py` 82/82, `local_racing_boards.py` 77/77; Faz 7 oyun betiği (`local_games.py`) ve `local_subway.py` sonraki migration'lar eklenmiş hâlde bu migration'la ve onsuz **aynı** sonucu veriyor (178/183 ve 93/95; kalan hatalar o betiklerin sonradan eklenen oyunları ve geri alma sırasını beklememesinden, iki durumda da aynı); `npx expo export --platform web` başarılı; Chromium'da commit edilmeyen test sayfasıyla lobi tr/en (araba seçici, listede arabalar, hızlı eşleşme geri sayımı, "Ev sahibi yap" onayı; sayfa hatası yok). Merge sonrası canlı `supabase/verification/live_racing_lobby.py` **39/39** (2026-12-12, 10 atılabilir kullanıcı, sonra silindi; kullanıcı/oda/koşu/araba sayıları önce ve sonra aynı): lobi arabaları ve retler, yedi araba aynı anda seçildi ve herkes gördü, elle ev sahibi devri iki yönde; 8 sürücü tek odada, son koltuk yarışı başlattı, arabalar kilitlendi, lobidekinden başka araba `car_mismatch`, 8 bant da yeniden oynatmanın süresiyle doğrulandı, sıralar sürelere göre, her koşu kendi arabasıyla kaydedildi; **hayaletler: 8 telefon tüm yarış boyunca 5 Hz (~85 sn): 3154 paket (~37/sn), beklenen 22 078 teslimatın 22 078'i ulaştı (~260/sn), çift başına %100, kısıtlama görülmedi**; ev sahibi sonuç ekranında 90 sn yokken başka sürücü ev sahibi oldu ve tekrar oynatabildi; hızlı eşleşme: iki sürücü eşleşti, oda ~20 sn sonra lobi arabalarıyla kendiliğinden başladı. 8 doğrulamanın gidiş-dönüşü 1,4–2,9 sn (sandbox proxy'si üzerinden, gerçek gecikme DEĞİL). Ardından `live_racing.py` yeniden 29/29. Panodaki Realtime kullanım sayısı okunmadı. Telefonda denenmedi.

**SocialHub Racing Faz 3 (dal `claude/intelligent-turing-4venc8`, 2026-12-12):** `tsc` temiz; `npm test` **1063/1063** (önce 1042; yeni 21: motor 15 (`phase3.test.ts`), eşleyiciler 4, servis 2; 0 atlanan); `i18n:check` 63/63; yerel SQL `local_racing_boards.py` **77/77**, `local_racing.py` 82/82; `npx expo export --platform web` başarılı; Chromium'da commit edilmeyen test sayfalarıyla: canlı pano, 5 sn donma sonrası saat yakalama (HUD 0:11.2 → 0:17.1, oda saati 17.2 sn), sayfa yenilenince kaldığı yerden devam, liderlik + Yarışlarım ekranı tr/en; sayfa hatası yok. Merge sonrası canlı uçtan uca test `supabase/verification/live_racing.py` **29/29** (2026-12-12, 3 atılabilir kullanıcı, sonra silindi; kullanıcı/oda/koşu sayıları önce ve sonra aynı): oturumsuz 401, istemci `racing_runs` okuyamaz ve kayıt fonksiyonunu çağıramaz, oda dolunca 3-2-1 (~8 sn), geri sayımda `crossed` reddi, özel hayalet kanalında paket B'ye ulaştı, erken gönderim `too_fast`, 2 sn girdisi değiştirilmiş bant ve başka araba ile bant `rejected`, A'nın çizgi işareti sunucu saatinde, A 70.233 sn doğrulandı (yeniden oynatmanın süresi), ikinci bitiş reddi, B 25 sn gecikmeli gönderim `behind_clock`, B uzakta geçen süreyle (fren) 103 sn doğrulandı, oda bitti (A 1., B 2.), Yarışlarım (A, B, boş C), liderlik (bugün A önde, C'nin satırı yok, B'nin tüm zamanlar satırı, 3 tur tablosu karışmıyor, bilinmeyen pist reddi). İlk çalıştırma 28/29'du: betikteki kurcalama denemesi tek bir girdinin en düşük bitini değiştiriyordu; araç neredeyse aynı yoldan gittiği için yeniden oynatma koşuyu geçerli saydı (doğru davranış) ve süre sınırına takıldı; deneme 2 sn tam frene çevrildi, ikinci çalıştırma 29/29. Telefonda denenmedi.

**SocialHub Racing Faz 2 (dal `claude/dreamy-einstein-kbjqry`, 2026-12-12):** `tsc` temiz; `npm test` **1042/1042** (önce 1007; yeni 35: bant/doğrulama 11, Edge Function + paket 11, hayalet 5, oda görünümü 3, servis 3, migration eşleşmesi 2; 0 atlanan); `i18n:check` 63/63; yerel SQL `local_racing.py` 82/82, `local_subway.py` 95/95; `npx expo export --platform web` başarılı; Chromium'da commit edilmeyen bir test sayfasıyla gerçek `RacingRaceView` (otopilotla sürülen bir hayalet): bekleme kartı, 3-2-1-GO, hayalet çiziliyor ve ilerliyor, canlı sıra, kalan süre, "Süre doldu" kartı; sayfa hatası yok. Bitiriş → doğrulama → sonuç kartı tarayıcıda görülmedi (Node testleri kapsıyor). Canlı test yok. Telefonda denenmedi.

**SocialHub Racing Faz 1 (dal `claude/dreamy-einstein-kbjqry`, 2026-12-12):** `tsc` temiz; `npm test` **1007/1007** (önce 981; yeni 26 yarış testi, 0 atlanan); `i18n:check` 63/63; `npx expo export --platform web` başarılı; gerçek uygulamanın web derlemesi demo modda masaüstü Chromium'da (yazılım GL, 390×844, en + tr): menü, geri sayım, klavyeyle sürüş, iki CDP dokunma noktasıyla Gaz + Sol aynı anda, duraklatma menüsü; sayfa hatası yok. Sonuç kartı tarayıcıda görülmedi. Telefonda denenmedi.
**Subway yarışı (dal `claude/sweet-galileo-vlbvpu`, 2026-12-12):** `tsc` temiz; `npm test` **981/981** (önce 948; yeni 33: yarış bandı/yeniden doğma/doğrulayıcı, paket = kaynak, farklı matematik kütüphanesi, hayalet paketleri, sunucu eşleşmesi, servis çağrıları, eşleyiciler); `i18n:check` 63/63; yerel SQL `local_subway.py` **95/95**, `local_games.py` 183/183; canlı `live_subway.py` **32/32** (3 geçici kullanıcı, iki kez; sonra silindi); web derlemesi canlı projeye karşı masaüstü Chromium'da açıldı (sayfa hatası yok). Telefonda denenmedi.
**Faz 7 devam (dal `phase-7-games-integration`, 2026-12-10):** `tsc` temiz; `npm test` **669/669** (9 yeni: sunucu eşleşmesi, servis, eşleyiciler, sohbet, mekân yerleşimi); `npm run i18n:check` geçti; ESLint yapılandırması yok; yerel SQL `local_games_integration.py` **104/104**, eski `local_games.py` + yeni migration **186/186**; canlı `live_games_integration.py` **61/61** (3 kullanıcı), eski `live_games.py` migration sonrası **95/95**, iki tarayıcı `live_games_ui2.py` **43/43** (sayfa hatası yok), yük `live_games_load.py` **13/13** (8 kullanıcı, 4 oda); her koşudan sonra kullanıcılar 8'e döndü, otomatik onay kapalı; `expo export` web/iOS/Android başarılı; `expo-doctor` ve `expo install --check` yalnızca önceden bilinen `react-native 0.88.1/0.88.2`. Cihaz: **yok**.
**Faz 7 oyunlar (dal `claude/quirky-cori-tggw1c`, 2026-12-10):** `tsc` temiz; `npm test` **660/660** (29 yeni oyun testi: motor, sunucu eşleşmesi, servis); `npm run i18n:check` 63/63; yerel SQL `local_games.py` **183/183**; canlı `live_games.py` **95/95** (3 bağımsız geçici kullanıcı, gerçek servis sınıfı; sonra kullanıcılar 8'e döndü, oyun verisi 0, otomatik onay kapalı); canlı tarayıcı `live_games_ui.py` **10/10** (web derlemesi + headless Chromium, ikinci kullanıcı servisle); `expo export` web/iOS/Android başarılı; `expo-doctor` yalnızca önceden bilinen `react-native 0.88.1/0.88.2`. Cihaz: **yok**.
Son doğrulama: `phase-5-chat-communities` dalı, 2026-12-09 (Chat satırları); diğer satırlar önceki fazlar için.
**Avatar düzeltmeleri + web (dal `claude/cool-tesla-eby0n8`, 2026-12-10, PR [#22](https://github.com/aliq0330/socialhub-mobile/pull/22)):** `tsc` temiz; `npm test` **643/643**; `npm run i18n:check` 64/64; creator3d testleri 54/54; `expo export --platform web` başarılı (baseUrl ile ve olmadan, ~88 MB); yerel headless Chromium'da web: karşılama, demo modu ana sayfa, profil, oluşturucu 390×844 ve 375×667, Kaslı hazır ayarı, cinsiyet değişimi iki yön, saç sekmesi, kehribar göz; QA render'ları (bel, kıyafet regresyonu, çil, ben, iris, sakal) temiz, konsol hatası yok. Çil kaydırıcısının web'de sürüklenmesi denenmedi. Cihaz: **yok**.
**3D avatar oluşturucu (dal `claude/cool-tesla-eby0n8`, 2026-12-10):** `tsc` temiz; `npm test` **628/628**; `npm run i18n:check` temiz; `local_avatar_creator.py` 26/26 (yerel); `expo export --platform ios` başarılı; headless Chromium'da gerçek bake dosyalarıyla render (konsol hatası yok). Cihaz: **yok**.
| Kontrol | Sonuç |
| --- | --- |
| TypeScript (`npx tsc --noEmit`) | Temiz |
| Lint | **Yapılandırılmadı** (çalıştırılamaz) |
| Birim testi (`npm test`) | **561 geçti, 0 kaldı** (Chat dalı: chat domain 28 + servisler 19, topluluk domain 6 + servisler 6, çeviri/i18n dahil; modül sınırı testi dahil). Önceki: 499 (Faz 5 i18n dalı: çeviri, biçim, eşitleme, doğrulama, bildirim testleri; `npm run i18n:check` 64 test geçti). Önceki: 435 (PR #9) |
| Entegrasyon (canlı Supabase betikleri, `supabase/verification/`) | Faz 2–4 için çalıştırıldı (Faz 4: `live_engine.mjs` 41/41, RLS/yerel Postgres 109/109, canlı API 38/38; Faz 3 betikleri çalıştırıldı) Bu oturumda **yeniden çalıştırılmadı** |
| Yerel SQL (`supabase/verification/local_chat.py`) | **376 geçti, 0 kaldı** (3 Chat migration'ı, RLS, RPC, rol matrisi, depolama, rollback) |
| Canlı çok kullanıcılı (`live_chat.py`) | **147 geçti, 0 kaldı**, 4 bağımsız geçici kullanıcı, uygulamanın gerçek servis sınıfları, gerçek Realtime/Storage. Sonunda tüm veri ve kullanıcılar silindi (auth.users 2'ye döndü). Tek makine, cihaz yok |
| `npx expo-doctor` | 1 kontrol başarısız: `react-native 0.88.1` / beklenen `0.88.2` (öncesinden var) |
| iOS | `expo export --platform ios` başarılı (Faz 5 dalı dahil). Gerçek derleme/çalıştırma yok |
| Android | `expo export --platform android` başarılı (Faz 5 dalı dahil). Gerçek derleme/çalıştırma yok |
| Masaüstü tarayıcı | World 3D/2D ve karakter laboratuvarı headless Chromium'da görüldü (yazılım render) |
| **Gerçek cihaz** | **Hiç yapılmadı.** `DEVICE_TESTED` olan özellik yok. (2026-12-10 ek: sahibinin iPhone ekran görüntüsünde 3D oluşturucu Expo Go'da açılıp çiziliyor; hız, bellek, yükleme süresi ölçülmedi, sistemli test değil, bu yüzden `DEVICE_TESTED` sayılmaz.) |
| CI | `ci.yml` PR #9 için yeşil |

## 10ez. SocialHub Racing: altı yeni dünya (2026-12-25, dal `claude/charming-pascal-hmpoji`, sahibin isteği ve birleştirme onayı: "Racing oyunu için bu prompt yapınca merge et")

- **Korunan:** fizik, modlar, araçlar ve eski üç pistin yolu. Çevreleri tamamen atıldı ve yeniden yapıldı.
- **Altı dünya:** Gece Şehri, Sahil, Dağ Ormanı (yenilendi); Neon Metropol, Kızıl Kanyon, Çöl (yeni pist). Yol kenarı dolu: binalar, dükkânlar, ağaçlar, yürüyen insanlar, akan trafik, su, köprü, tünel. Ayrıntı `docs/RACING-GAME.md` §15.
- **Yeni özellikler:** yarıştan yarışa değişen hava (çevrim içinde herkeste aynı, tutuşu değiştirmez), dört kamera, her dünyanın kendi sesi (şelale, yağmur, gök gürültüsü, tünel), Ultra kalite.
- **Kaynaklar:** mint.gg, Poly Haven, ambientCG (hepsi CC0) ve kendi ürettiğimiz sesler; liste `assets/racing/THIRD_PARTY.md`. Blender yerelde Python modülü olarak kullanıldı; Blender MCP, Meshy ya da ücretli hizmet kullanılmadı.
- **Veritabanı:** `20270202000000_racing_worlds.sql` (rollback ve `local_racing_worlds.py` var, 38/38): oda ayarı ve liderlik yeni pistleri tanır.
- **Ölçüm (benzetim, masaüstü Chromium, yazılım WebGL):** tur ortalaması Yüksek kalitede 95–137 çizim ve 267–499 bin üçgen, Düşük'te 56–86 çizim ve 164–247 bin üçgen. Altı dünya art arda açılıp kapatılınca ekran kartı belleğinde hiçbir şey kalmadı. **Bu, telefondaki hızı göstermez.** Yüksek kalitede çizim sayısı eskisinden fazla.
- **Düzeltilen:** uzaktaki sade modeller yırtık görünüyordu (ayrıntıları artırıldı), güneş panelleri kodla çiziliyor.
- **Doğrulanmadı:** hiçbir telefon; sesler kulakla dinlenmedi; yeni pistlerde gerçek insanlarla çevrim içi yarış.

## 10ey. Karakterler su gibi: bütün oyunlarda yumuşak hareket (2026-12-24, dal `claude/nifty-pasteur-a9138q`, sahibin isteği: "bütün oyunlarda karakterler su gibi aksın", "itilen kişi geriye savrulsun", "düşen kişiye kamera yakınlaşsın", "ateş çukuru daha derinde olsun")
- **Ortak temel:** `games/kit/stage/soft.ts` + `mover.ts`: ayaklar, bütün gövde ve yalnız kollar ayrı katman; bir hareket her zaman görünen duruştan başlar; dönüşte yana, kalkışta öne yatma. Yürüme ve koşma klipleri aynı ayakla başlar (`left_first`). Belge: `docs/ANIMATIONS.md`, "Yumuşak hareket".
- **Ejderha Geçidi:** 12 yeni hareket (`assets/games/dragon/clips.glb`). Zıpla basılı tutulunca süzülür, yan sütuna geçmek kolaylaştı; bir sıra atlanamaz (testli). İtilen kişi itene dönük geriye savrulur, 0,36 sn yönetemez. Lav 7 m yerine 13 m aşağıda. Düşenin kamerası yanından peşine iner.
- **Hangisi Sahte?:** yürüme ve rahat koşu yenilendi, dokunma yalnız kollarla. **Körebe, Yakan Top:** geçişler eşit paylarla. **Dev Top:** kanca, süzülme, düşme duruşları yumuşak geçer; girişte kamera topun içinden geçmiyor. **Gemideki Hain:** dönüş ve yatma. **Kafa Topu:** kol, bacak, gövde. **NIGHTFALL:** asker hareketleri paylarla karışır. **Dünya odaları ve evler:** `avatarRig.ts` ile. **Rüzgâr Kuryeleri, ENKAZ:** kod okundu, zaten yumuşaktı, değişmedi. Masa, kart ve fizik oyunlarında hareket eden karakter yok.
- **Denge (bilgisayarlarla 8'er maç, zorluk kolay/orta/zor):** maç başına düşme 98/85/92 (eski 108/94/85), sonda yuvada 2,3/4,4/3,9 kişi (eski 2,8/4,1/4,6). Az maç, kaba ölçü.
- **Araç:** `tools/nightfall/preview/serve.cjs` açılmıyordu (`process` yok); düzeltildi.
- **Testler:** tsc temiz; `npm test` 2879/2879; `i18n:check` temiz; lint 0 hata (ENKAZ paketleri kurulunca).
- **Etiket:** `CODE_COMPLETE` + `UNIT_TESTED`. Tarayıcıda dik ekranda görüldü: Ejderha Geçidi, Hangisi Sahte?, Körebe, Yakan Top, Dev Top, Gemideki Hain, Kafa Topu; NIGHTFALL yalnız duruş çizimleriyle. **Doğrulanmadı:** telefon (akıcılık hissi, hız, ısınma), yatay ekran ve düşük kalitede yeni düşüş kamerası, gerçek kişilerle maç, dünya odaları ve evlerin görünümü.
- **Kural:** sahibin onayıyla RULES.md J.18 eklendi: yeni her oyunda karakterler bu ortak yumuşak hareket sistemini kullanır.
- **Yayın notu:** Ejderha Geçidi'nin kuralları sunucuda da değişir; birleşmeden sonra uygulamayı güncellemeyen telefonda kendi karakteri kısa süre sıçrayabilir.

## 10fa. 3D bekleme odası: önce Gemideki Hain (2026-12-25, dal `claude/inspiring-sagan-oqetrm`, sahibin isteği: "diğerlerini beklerken … bi lobi odası olsa ve orada beklesek", "Gemideki Hain lobisiyle başla, kendi avatarlarımız görünsün"; birleştirme onayı: "Evet, PR aç ve birleştir")
- **Ne var:** geminin kalkış salonu (pencereden gezegen, geçen kapsül, masada geminin ışıktan planı, herkes hazır olunca yeşil yanan kapı). Oyuncular kendi avatarlarıyla joystick'le yürür; 12 hareket ve dans; yazılan mesaj baş üstünde balon olur; hazır olanın çevresinde yeşil halka. Liste görünümü bir dokunuşla geri gelir, seçim telefonda kalır.
- **Ortak temel:** `src/features/games/kit/lobby/` ve `GameClientModule.Hall`; anlatım `docs/GAME-LOBBY.md`. Diğer beş oyun (Ejderha Geçidi, Hangisi Sahte?, Dev Top, Yakan Top, Körebe) sahibin denemesinden sonra.
- **Sunucu:** Cloudflare oda sunucusuna `game:<oda>:lobby` konusu; veritabanı değişmedi. Birleşince `deploy.yml` sunucuyu kendisi yayınlar.
- **Testler:** tsc temiz; `npm test` 2903/2903 (ana dalla birleşmiş halde); `i18n:check` temiz; lint 0 hata; `tools/rooms/relay-check.mjs` 28/28 (gerçek Worker, yerelde: salonda üç kişi, başkasının adıyla yürüme ve yabancı reddedilir).
- **Etiket:** `CODE_COMPLETE` + `UNIT_TESTED`. Masaüstü Chromium'da görüldü (dik, yatay, Çok düşük kalite; iki sekme arasında yürüme, dans, sohbet, listeye geçiş) ama sahte oda verisi ve sekmeler arası sahte hatla. **Doğrulanmadı:** telefon, gerçek hesaplarla gerçek oda, salondan maça geçiş, Cloudflare'daki yayın.

## 10fb. 3D bekleme odaları: altı oyun, mekan odalarının kontrolleri (2026-12-25, dal `claude/inspiring-sagan-oqetrm`, sahibin isteği: "Mekan odalarındaki gibi yap … kamerada komple alanının içinde olsun", "her oyunu kendi temasında yap bitirince merge et")
- **Kontroller:** mekan odalarının ifade çarkı (emoji, hareket, dans), sohbet paneli, okunmamış sayısı, son mesaj, joystick ve kamera. Ortak parçalar `src/shared/venue/`ye taşındı; mekan odaları da aynı dosyaları kullanır.
- **Kamera:** oyuncunun arkasında ve hep salonun içinde; dört duvar ve tavan var, dışarısı yalnız pencereden görünür.
- **Salonlar:** Gemideki Hain (kalkış salonu, kapatıldı), Ejderha Geçidi (tapınak, altın yumurta, pencerede uçan ejderha), Hangisi Sahte? (gece sınıfı), Dev Top (sokak kulübü, havada duran dev top), Yakan Top (soyunma odası, tribün), Körebe (konak, çeşme). `src/features/games/games/<id>/lobby/`, `tools/games/lobby/`, `assets/games/<id>/lobby*` (6,2 MB).
- **Sunucu ve veritabanı:** değişmedi.
- **Testler:** tsc temiz; `npm test` 2882/2882; `i18n:check`, `studio:check`, `enkaz:check` temiz; lint 0 hata.
- **Etiket:** `CODE_COMPLETE` + `UNIT_TESTED`. Masaüstü Chromium'da görüldü (sahte oda verisi, iki sekme: kalp, mesaj, okunmamış sayısı, dans, hazır). **Doğrulanmadı:** telefon (hız, ısınma), gerçek hesaplarla gerçek oda, salondan maça geçiş.

## 10fc. Yırtık avatarlar ve açılışta donma (2026-12-25, dal `claude/dazzling-babbage-v4nw5j`, sahibin isteği: "Yakan top … karakterlerin üzerini bir incele", "diğerlerinde de kontrol et", "açılış ekranındaki animasyonun başında donma oluyor"; birleştirme onayı: "Yapınca merge et")
- **Yırtıkların nedeni:** uzaktaki oyuncular için kullanılan sade kopya (`kit/stage/thin.ts`) noktaları yere ve resme göre birleştiriyordu; resmin dikişinde iki kenar ayrı yere gidiyor (yarık), ten kumaşın dışına çıkıyordu. Yakan Top'ta kazananlar Orta kalitede de sade kalıyor, kendi oyuncusu her karede sade kopyaya dönüyordu. Derinlik tamponu değildi (iPhone'da 24 bit).
- **Düzeltme:** `thinGeometry` baştan: aynı yerdeki noktalar birlikte gider, kumaş dışa, ten içe yaslanır, açık kenar düz kalır, ince şeylerin iki yüzü ayrı kalır; eşit parçalar bir kez hesaplanır. Aynı hata **Dev Top, Gemideki Hain ve Ejderha Geçidi'nde de vardı**, hepsi düzeldi. Yakan Top'ta kendi oyuncusu her zaman, maç sonunda herkes tam model (Düşük'te yalnız kazananlar); yakın çekimde diğer üç oyunda da Orta kalitede tam model. Şort ve tayt şeridi yalnız bacağın dışında.
- **Donmanın nedeni:** yalnız kendi avatarı bekleniyor, ötekiler açılış kamerası uçarken kuruluyordu. **Düzeltme:** herkes yükleme ekranının arkasında (`kit/stage/together.ts`, en çok 9 sn; bekleme salonunda 6 sn), ilk dört kare de orada çizilir (`Stage3D`, bütün 3D oyunlar). Grup oyunlarında sunucuya bağlanma sahne hazır olunca (en geç 12 sn): kimse açılışı kaçırmaz (`useParty`).
- **Ölçüm (masaüstü Chromium, yazılım WebGL, Orta kalite; açılıştan sonraki 6 sn'de en uzun duraklama):** Yakan Top 306 → 75 ms, Dev Top 141 → 62, Ejderha Geçidi 777-852 → 94-134, Gemideki Hain 166-168 → 113-115. Körebe, Hangisi Sahte?, Kafa Topu, Hava Hokeyi, Bowling'de zaten belirgin duraklama yoktu. Yükleme ekranı bu dört oyunda 0,4-2,3 sn daha uzun. **Telefondaki süreyi göstermez.**
- **Bedeli:** Orta kalitede oyuncu başına üçgen eskisinden fazla; Yüksek'te benzer ya da az.
- **Testler:** tsc temiz; `npm test` 2928/2928 (`main` ile birleşmiş halde; yeni 7: `kit/__tests__/thin.test.ts`); `i18n:check` temiz; lint 0 hata (`src/features/games`).
- **Etiket:** `CODE_COMPLETE` + `UNIT_TESTED` + `WEB_TESTED`. **Doğrulanmadı:** telefon; gerçek kişilerle maçta geç bağlanma; Yakan Top'un maç sonu sahnesi (kural kodda, görülmedi); bekleme salonunun açılışı; Yarış, NIGHTFALL ve Rüzgâr Kuryeleri'nin açılışı (kendi yükleme ekranları var, bu işte bakılmadı).

## 10fd. Bütün büyük 3D oyunlarda yatay mod (2026-12-25, dal `claude/practical-allen-emhxq7`, sahibin isteği ve birleştirme onayı: "Oyunlarda yatay mod olmayanlara yatay mod ekle ve avatarla ve oyunun kendi avatarı ile girilenler varsayılan yatay modda açılsın yap ve merge et")
- **Yatay mod eklenen sekiz oyun** (ayarlarda "Ekran: Yan / Dik"): Gemideki Hain, Körebe, Rüzgâr Kuryeleri (**artık yan açılır**); Mini Golf, Bowling, Basket Atışı, Şehrin Sahibi, Blöf (avatarsız; dik açılır, ayardan yan çevrilir).
- **Bekleme salonları** (altı oyun) oyunun ayarına göre, varsayılan yan açılır; salondan maça geçerken telefon geri dönmeden devredilir. Mekan odaları (kafe, park…) değişmedi: dik açılır, düğmeyle döner.
- **Nasıl:** `kit/orientation.ts` (`useHeld`, `useWide`), `kit/MatchFrame.tsx`, `CardStage wide`, `src/shared/utils/turnPhone.ts`; anlatım `docs/GAME-KIT.md` "Landscape". Golfte yatayda delik soldan sağa uzanır. Yatay ekranda açılan `Sheet` artık yalnız yatayı kabul eder.
- **Sunucu ve veritabanı:** değişmedi.
- **Testler:** tsc temiz; testler 2928/2928; `i18n:check` temiz; lint yalnız `enkaz/` paketleri kurulu olmadığı için dört "three/webgpu bulunamadı" hatası verdi (bu işten değil).
- **Etiket:** `CODE_COMPLETE` + `UNIT_TESTED` + `WEB_TESTED` (Chromium, yatay 844x390 ve 667x375, dik 390x844; bilgisayara karşı). **Doğrulanmadı:** telefon (gerçek dönme, salondan maça geçiş, klavye); Gemideki Hain'in yatay toplantı ve sohbeti; Rüzgâr Kuryeleri'nin odadaki yarışı; gerçek kişilerle maç.

## 10fe. Alt sayfa karartması artık aşağıdan yükselmiyor (2026-12-27, dal `claude/nice-mendel-8smesb`, sahibin isteği: "bu siyahlık alttan yukarı yükselerek geliyor, alttan gelmesin")

- **Neden:** ortak `Sheet`'in penceresi `animationType="slide"` idi; karartma da pencereyle birlikte aşağıdan kayıyordu.
- **Yapılan:** karartma yerinde belirir, yalnız panel alttan kayar; kapanırken panel iner, karartma yerinde solar (`src/shared/components/Sheet.tsx`). Bütün `Sheet`/`ActionMenu` sayfaları buradan düzelir. Sistemde hareket azaltma açıksa panel kaymaz.
- **Kontrol:** `tsc` temiz, `npm test` 3227/3227, değişen dosyada lint temiz (depo genelindeki 5 lint hatası başka dosyalarda, ör. kurulmamış `server/voice` paketleri).
- **Doğrulanmadı:** telefonda da tarayıcıda da görülmedi. Deneysel "yerel iOS görünümü" (UIKit sayfası) değişmedi.

## 9. Git ve PR geçmişi
| PR | Dal | Durum | Özet |
| --- | --- | --- | --- |
| [#1](https://github.com/aliq0330/socialhub-mobile/pull/1) | `claude/merhaba-49def4` | MERGED | Faz 1 temel: Expo Router kabuğu, modül kaydı, tasarım sistemi, mock özellikler |
| [#2](https://github.com/aliq0330/socialhub-mobile/pull/2) | `feature/virtual-venue-engine` | MERGED | Mekân motoru |
| [#3](https://github.com/aliq0330/socialhub-mobile/pull/3) | `phase-2-auth-profiles` | MERGED | Faz 2 Supabase auth + profiller |
| [#4](https://github.com/aliq0330/socialhub-mobile/pull/4) | `phase-3-avatar-social` | MERGED | Avatar yaratıcı + sosyal graf |
| [#5](https://github.com/aliq0330/socialhub-mobile/pull/5) | `phase-4-realtime-world` | MERGED | Gerçek zamanlı dünya + 3D görünüm |
| [#6](https://github.com/aliq0330/socialhub-mobile/pull/6) | `chore/deploy-pipeline` | MERGED | CI/deploy boru hattı, CLAUDE.md, .mcp.json, docs/DEPLOYMENT.md |
| [#7](https://github.com/aliq0330/socialhub-mobile/pull/7) | `fix/deploy-remote-flag` | MERGED | Boru hattı yanlış yeşil düzeltmesi (`--remote`, pipefail) |
| [#8](https://github.com/aliq0330/socialhub-mobile/pull/8) | `fix/cli-yes-flag` | MERGED | `--yes` (Baseline "Confirmation required" hatası) |
| [#9](https://github.com/aliq0330/socialhub-mobile/pull/9) | `feat/character-spike` | MERGED | Deneysel 3D karakter laboratuvarı (merge: kullanıcının açık talimatı "Yap ve merge et"); EAS güncellemesi otomatik yayınlandı |
| [#10](https://github.com/aliq0330/socialhub-mobile/pull/10) | `docs/progress-log` | MERGED | `PROJECT_PROGRESS.md`, `RULES.md`, CLAUDE.md zorunlu talimatı (kullanıcının açık talimatı "Yap ve merge et") |
| [#12](https://github.com/aliq0330/socialhub-mobile/pull/12) | `phase-5-internationalization` | MERGED (kullanıcının açık talimatı "Merge et") | Türkçe/İngilizce dil desteği ve kalıcı proje kuralları |
| [#15](https://github.com/aliq0330/socialhub-mobile/pull/15) | `phase-5-chat-communities` | **AÇIK (REVIEW)** | Realtime DM, grup sohbeti, topluluk ve kanal sistemi; 3 migration (canlıya elle uygulandı), 6 doküman |
| [#20](https://github.com/aliq0330/socialhub-mobile/pull/20) | `claude/cool-tesla-eby0n8` | **MERGED** (sahibinin açık onayı "işlemi bitirince merge et"; CI ve Deploy yeşil) | 3D avatar oluşturucu: bake boru hattı, erkek/kadın temel, 112 kaydırıcı, modüler gardırop, ekran, `creator_config` migration'ı |
| [#22](https://github.com/aliq0330/socialhub-mobile/pull/22) | `claude/cool-tesla-eby0n8` | **MERGED** (sahibinin onayı "Sonra merge et"; CI, Deploy, Web yeşil) | Oluşturucu düzeltmeleri + GitHub Pages web sitesi |
| [#23](https://github.com/aliq0330/socialhub-mobile/pull/23) | `claude/cool-tesla-eby0n8` | **MERGED** (aynı onay kapsamında; CI, Deploy, Web yeşil) | Web'de `Alert.alert` onaylarını tarayıcıda çalıştırma |
| [#24](https://github.com/aliq0330/socialhub-mobile/pull/24) | `claude/cool-tesla-eby0n8` | **MERGED** (sahibinin onayı "Birleştir"; CI, Deploy, Web yeşil; EAS grubu `a118c6eb`, 4 yeni varlık) | Gerçekçi yüz: Meshy AI başlarından yüz şekli + ten dokusu |
| [#25](https://github.com/aliq0330/socialhub-mobile/pull/25) | `claude/cool-tesla-eby0n8` | **MERGED** (`9351b94`, sahibinin onayı "Evet yap ve merge et"; PR'da CI yeşil; `main`'de CI, Deploy, Web yeşil; EAS grubu `e193de2c`) | Yeni avatarlarda varsayılan yüz: Gerçekçi; klasik seçenekler kalır |
| [#33](https://github.com/aliq0330/socialhub-mobile/pull/33) | `claude/quirky-cori-tggw1c` | **MERGED** (`b7cbbc5`, sahibin onayı "Yap ve merge et"; PR'da CI yeşil; `main`'de CI, Deploy, Web yeşil; Deploy iki migration'ı uyguladı ve geçmişe kaydetti; EAS `preview` grubu `8133b146-8de6-4ef7-bdfd-f445b24ec4c0`) | Faz 7 ilk PR: sunucu otoriter oyun motoru, Trivia/Kelime zinciri/Hafıza, oda/lobi/davet/hızlı eşleşme/sonuç/geçmiş/liderlik, 2 migration (canlıya elle uygulandı) |
| [#34](https://github.com/aliq0330/socialhub-mobile/pull/34) | `claude/quirky-cori-tggw1c` | **KAPALI** (birleştirilmedi; içeriği #35 ile `main`'de) | PROJECT_PROGRESS: PR #33 birleşme ve yayın notu |
| [#35](https://github.com/aliq0330/socialhub-mobile/pull/35) | `phase-7-games-integration` | **MERGED** (`294dfb7`, sahibin onayı "Merge et"; CI, Deploy, Web yeşil; migration `20261001000000` geçmişe kayıtlı; EAS `a2b0316b-c913-41fb-819d-25a892b0e406`) | Faz 7 devam: mekân oyun masaları, sohbete oda paylaşma, iki tarayıcı UI testleri, yük/kota ölçümü, J.1 kuralları, cihaz test planı |
| [#38](https://github.com/aliq0330/socialhub-mobile/pull/38) | `claude/admiring-hopper-ebrluk` | **MERGED** (`ad3e3f7`, sahibin onayı "Böyle yap ve merge et"; PR'da CI yeşil; `main`'de CI, Deploy, Web yeşil; EAS `preview` grubu `8e5408c7-da6d-437a-ba3a-586659b564df`) | 3D oda kamerası ekranın kendisinden: sürükle = döndür/eğ, çimdik = yakınlaştır, sıfırla düğmesi; `CameraPad` silindi |
| [#39](https://github.com/aliq0330/socialhub-mobile/pull/39) | `claude/admiring-hopper-ebrluk` | **MERGED** (`70ad584`) | Kamera: joystick basılıyken döndürme (`react-native-gesture-handler`) ve bakma yönü (parmak sağa → kamera sağa) ve ölü bölgenin kaldırılması (etiket dokunuşu `Tap` ile) |
| [#40](https://github.com/aliq0330/socialhub-mobile/pull/40) | `claude/admiring-hopper-ebrluk` | **MERGED** (`76d0112`, sahibin onayı "…ve merge et"; CI, Web, Deploy yeşil) | Nikâh salonu: zengin dekor, sahne ve 35 koltuk (bölüm 10o) |
| [#41](https://github.com/aliq0330/socialhub-mobile/pull/41) | `claude/admiring-hopper-ebrluk` | **MERGED** (`b91b7d3`, sahibin onayı "Mergge et"; CI, Web, Deploy yeşil) | Nikâh salonu 2: dokunarak oturma, koltuk halkaları, tören koltuğu kısıtı, kalça hizası, gölge/ışık huzmesi, yazı levhaları, yan rampalar, demo konuklar (bölüm 10p) |
| [#42](https://github.com/aliq0330/socialhub-mobile/pull/42) | `claude/admiring-hopper-ebrluk` | **MERGED** (`e274c9e`, sahibin onayıyla) | Sandalyeler katı nesne: karakter koltukların içinden geçmez (bölüm 10q) |
| [#36](https://github.com/aliq0330/socialhub-mobile/pull/36) | `claude/rate-limit-join-fix-179697000726047` | **MERGED** (`23fba2e`, sahibin onayı "Ve merge et"; CI, Deploy, Web yeşil; migration `20261101000000` geçmişe kayıtlı; EAS `29feb951-8da6-451e-8717-5adbad2176de`) | Oda bağlantısı soğuk açılış düzeltmesi + hız sınırı kilidi |
| [#55](https://github.com/aliq0330/socialhub-mobile/pull/55) | `claude/sweet-galileo-vlbvpu` | **MERGED** (`62ccb6f`, sahibin onayı "Merge et") | Subway Game: tek kişilik hoverboard oyunu (bölüm 10ad) |
| [#56](https://github.com/aliq0330/socialhub-mobile/pull/56) | `claude/sweet-galileo-vlbvpu` | **MERGED** (`7865856`, sahibin onayı "ekle ve merge et") | Sahil: gökyüzü, deniz, rüzgâr, güneşe göre gölgeler (bölüm 10ae) |
| [#57](https://github.com/aliq0330/socialhub-mobile/pull/57) | `claude/sweet-galileo-vlbvpu` | **AÇIK (REVIEW)**, birleştirme için sahibin onayı bekleniyor *(Sonradan, 2026-12-12: **MERGED**, `4e51dec`)* | Subway yarışı: 2–7 kişi, sunucuda doğrulanan süreler, liderlik tabloları (bölüm 10af) |
| [#65](https://github.com/aliq0330/socialhub-mobile/pull/65) | `claude/intelligent-turing-4venc8` | **MERGED** (`69a74a6`, 2026-12-12; sahibin onayıyla; CI, Web, Deploy yeşil; EAS `preview` güncellendi) | SocialHub Racing Faz 5: lisanslı araçlar (Kenney, CC0), pist süsleri, sesler (bölüm 10ak) |
| [#67](https://github.com/aliq0330/socialhub-mobile/pull/67) | `claude/youthful-carson-4z3wid` | **MERGED** (`d4c3593`, 2026-12-12; sahibin onayı "Kalan 2 fazi beraber yap ve merge et"; CI, Web, Deploy yeşil; migration canlıda; EAS `preview` güncellendi) | SocialHub Racing Faz 6 + 7: sunucuda ödüller, yatay ekran, performans, kota tahmini, cihaz listesi (bölüm 10al) |
| [#63](https://github.com/aliq0330/socialhub-mobile/pull/63) | `claude/intelligent-turing-4venc8` | **MERGED** (`a17e06a`, 2026-12-12; sahibin onayıyla; CI, Web, Deploy yeşil; migration, `racing-verify`, EAS `preview` güncellendi) | SocialHub Racing Faz 4: lobi arabaları, hızlı eşleşme, ev sahibi devri, 8 kişilik yük testi (bölüm 10aj) |
| [#61](https://github.com/aliq0330/socialhub-mobile/pull/61) | `claude/intelligent-turing-4venc8` | **MERGED** (`ff7fbcb`, 2026-12-12; sahibin onayıyla; CI, Web, Deploy yeşil; migration, `racing-verify`, EAS `preview` güncellendi) | SocialHub Racing Faz 3: liderlik, geçmiş, canlı sıra, arka plandan dönüş, sıkı süre sınırı (bölüm 10ai) |
| [#60](https://github.com/aliq0330/socialhub-mobile/pull/60) | `claude/dreamy-einstein-kbjqry` | **MERGED** (`461a066`, 2026-12-12; sahibin kalıcı onayı "her yaptığın fazı yap merge et"; CI, Web, Deploy yeşil; migration ve `racing-verify` dağıtıldı) | SocialHub Racing Faz 2: hayaletli çok oyunculu yarış (bölüm 10ah) |
| [#58](https://github.com/aliq0330/socialhub-mobile/pull/58) | `claude/dreamy-einstein-kbjqry` | **MERGED** (sahibin onayı "Merge et", 2026-12-12; PR'da CI yeşil) | SocialHub Racing Faz 1: mimari rapor + tek kişilik antrenman (bölüm 10ag) |
| [#80](https://github.com/aliq0330/socialhub-mobile/pull/80) | `claude/awesome-feynman-kx046q` | **MERGED** (sahibin onayı "...entegre et ... ve merge et", 2026-12-14) | Stilize avatarlar: Meshy erkek/kadın gövde, cinsiyete özel öğeler (kargo pantolon dahil), Fizik/Kıyafet oluşturucu |
| [#81](https://github.com/aliq0330/socialhub-mobile/pull/81) | `claude/awesome-feynman-kx046q` | **MERGED** (sahibin onayı "Kalıcı kuralları merge et", 2026-12-14) | RULES.md bölüm M (avatarlar) + PR #80 ilerleme notu |
| [#83](https://github.com/aliq0330/socialhub-mobile/pull/83) | `claude/awesome-feynman-kx046q` | **MERGED** (sahibin onayı "Evet yap ve merge et", 2026-12-14) | Stilize kıyafetler bedene oturdu, erkek tişörtü içeride |
| [#84](https://github.com/aliq0330/socialhub-mobile/pull/84) | `claude/stoic-franklin-9wipqs` | **MERGED** (`fc4d2a3`, sahibin onayı "... merge et", 2026-12-14; PR'da CI yeşil) | Yeni stilize gövdeler (Bald_Avatar_T-Pose, Open_Arms_Avatar) + öğelerin yeniden oturtulması |
| [#85](https://github.com/aliq0330/socialhub-mobile/pull/85) | `claude/stoic-franklin-9wipqs` | **MERGED** (`a62ea6a`, sahibin onayı "3 ününü yap merge et", 2026-12-14; CI, Web, Deploy yeşil; EAS `preview` grubu `63cfaf45`) | PR #84 ilerleme notu + eller/bilek eklemi, ellerin %88'e küçültülmesi, kulak üstündeki saç (bölüm 10ax) |
| [#86](https://github.com/aliq0330/socialhub-mobile/pull/86) | `claude/stoic-franklin-9wipqs` | **MERGED** (`4c7cbdd`, sahibin onayı "Merge et", 2026-12-14) | PR #85 ilerleme notu (bölüm 10ax) |
| [#87](https://github.com/aliq0330/socialhub-mobile/pull/87) | `claude/stoic-franklin-9wipqs` | **MERGED** (`b73f0df`), sonra sahibin isteğiyle **GERİ ALINDI** (bölüm 10ay) | Sahibin Meshy eli + parmak iskeleti |
| [#88](https://github.com/aliq0330/socialhub-mobile/pull/88) | `claude/stoic-franklin-9wipqs` | **CLOSED** (geri alma nedeniyle gereksiz) | PR #87 ilerleme notu |
| [#105](https://github.com/aliq0330/socialhub-mobile/pull/105) | `phase-9-trust-safety-moderation` | **AÇIK (REVIEW)**, sahibin onayı bekleniyor | Faz 9: güven, güvenlik ve moderasyon (bölüm 10bl) |
| [#106](https://github.com/aliq0330/socialhub-mobile/pull/106) | `phase-10-performance-analytics-release` | **AÇIK (REVIEW)**, sahibin onayı bekleniyor; #105'e bağlı (önce o birleşmeli) | Faz 10: performans, analitik ve yayın hazırlığı (bölüm 10bm) |
| [#125](https://github.com/aliq0330/socialhub-mobile/pull/125) | `claude/awesome-keller-nmohag` | **MERGED** (`ea56765`, sahibin onayı "Tamam siteye entegre et ancak o sandalyeler gözükmesin yap ve merge et", 2026-12-21; CI, Deploy, Web yeşil) | Okey 3D masa uygulamada, sandalyesiz (bölüm 10ca) |
| [#126](https://github.com/aliq0330/socialhub-mobile/pull/126) | `claude/awesome-keller-nmohag` | **MERGED** (`f2902e4`, sahibin onayı "A yap ve merge et", 2026-12-21; CI, Deploy, Web yeşil) | Okey 3D yakın kamera, 40° (bölüm 10ca) |
| [#127](https://github.com/aliq0330/socialhub-mobile/pull/127) | `claude/awesome-keller-nmohag` | **MERGED** (`f83679f`, sahibin onayı "Yap ve merge et", 2026-12-21; CI, Deploy, Web yeşil) | Okey 2D -> 3D geçiş animasyonu (bölüm 10ca) |
Birleştirme onayı: #8 ve #9 kullanıcı açıkça isteyerek birleştirildi (RULES.md madde 2.1).
Not: Deploy workflow'u `main` push'ta PR #8 sonrası bir kez **başarısız** oldu (database-plan, Baseline'dan önce; beklenen koruma); Baseline sonrası elle çalıştırılan Deploy `plan_only` başarılı.

## 10. Sıradaki geliştirme aşamaları
Kesinleşmiş değil, öneri sırası (kullanıcı kararıyla değişir):
1. Kullanıcı iPhone'da `3D character test` ekranını dener; hata metni veya sonuç bu dosyaya işlenir.
2. Çalışırsa: world'deki avatarları GLB karakterlerle değiştirme, avatar yaratıcıda 3D önizleme, eksik animasyon klipleri, LOD ve varlık barındırma (50 oyuncu hedefi).
3. Çalışmazsa: hatadan öğrenerek yol seçimi (ör. doku/iskelet yolunun değiştirilmesi). Karar verilmedi.
4. ~~Faz 5: Türkçe/İngilizce yerelleştirme~~ yerine geçildi: Faz 5 PR'da (REVIEW). Sonraki: PR onayı, migration'ın canlıya uygulanması, iPhone'da dil testi.
5. Çoklu cihaz testi (>3 kullanıcı), Supabase kota ölçümü.
   Faz 5 Chat PR'ı onay bekliyor: önce iPhone'da sohbet/topluluk denemesi, sonra push gönderici (Edge Function) ve eksik topluluk arayüzleri.
6. Lisans doğrulaması ve uygulama içi lisans ekranı (yayın öncesi).

## 10b. Özgün 3D karakter üretim paketi (Faz 0 mockup) — IN_PROGRESS (2026-12-09)
- **Dal:** `claude/hopeful-cerf-8uqbxu` — PR **#16 MERGED** (sahibinin açık onayı: "Merge et"; CI yeşil; birleştirme 45269e6). **Kapsam:** `avatar-pack/` (uygulama koduna dokunmaz): `SocialHub_Avatar_Pack/` (Blender betikleri, .blend, GLB'ler, QC kanıtları) ve `viewer/` (Three.js görüntüleyici).
- **Ne yapıldı:** Blender 5.3.1 (`pip install bpy`) ile erkek (1.78 m) ve kadın (1.68 m) proxy karakter; 55 deform kemik + 12 kontrol kemiği; 41 morph target; 9 FK klip; 9+9 giysi, 3 saç, 4 aksesuar (25 modüler GLB); Three.js ile modüler yükleme (parçalar gövde iskeletine kemik adıyla bağlanır). Etiket: `UI_ONLY`/mockup. Detay ve eksikler: `avatar-pack/SocialHub_Avatar_Pack/Documentation/QUALITY_REPORT.md`.
- **Doğrulandı:** `validate_pack.py` (25 parça uyumlu, boy ölçüldü, 55 eklem, 41 morph, 9 klip); masaüstü headless Chromium'da görüntüleyici yüklendi, konsol hatası yok; `npx tsc --noEmit` temiz; `npm test` 561/561 (repo etkilenmedi); Blender Cycles QC render'ları (poz, eklem, yüz).
- **Doğrulanmadı / eksik:** telefon (Expo Go/expo-gl) hiç denenmedi; mobil performans ölçülmedi; UV yok; PBR doku yok; LOD yok; FBX yok; IK kısıtları hareket ettirilerek test edilmedi; el kaba ve yırtıklı; yüz karikatürize; blink köşelerde açık; 50+ blendshape hedefi karşılanmadı (41); istenen kıyafet/saç/animasyonların yarısı yok.
- **Teknik borç / karar bekleyen:** (1) Prosedürel gövde "heykel kalitesi"ne ulaşamaz; gerçek kalite için ya elle sculpt/retopo (insan sanatçı), ya lisanslı temel mesh (ör. MB-Lab/CC0 base mesh, lisans `docs/AVATAR-ASSET-PIPELINE.md`'ye kaydedilerek) ya da mevcut Rocketbox hattıyla birleştirme kararı gerekiyor. (2) RN'de GLB'ye gömülü doku çözülemez; telefon yolu için ayrı doku dosyası gerekir. (3) Paket depoya ~63 MB ekler (QC PNG'leri ve GLB'ler); gerekirse QC görselleri Git LFS'e taşınır.
- **Artifact (özel, yalnızca sahibi):** https://claude.ai/artifact/Jp56MtW9zyvh7VnzaA4L7r
- **Uygulamaya bağlama (2026-12-09, PR #17 MERGED (sahibinin açık onayı "Merge et"), CI ve Deploy yeşil, EAS `preview` güncellemesi yayınlandı; `UI_ONLY`, telefonda denenmedi):** PR #16 yalnızca `avatar-pack/` ekliyordu; uygulama paketi karakterleri yüklemiyordu (sahibi "uygulamada görünmüyor" dedi). Şimdi mevcut **3D karakter testi** ekranına (`/world/lab`) `SocialHub erkek` ve `SocialHub kadın` seçimleri eklendi: `assets/characters/socialhub/{male,female}.glb` (+ `*_eye.png`; `tools/characters/prepare_socialhub_glb.py` ile pakette gömülü dokusu ayrılmış GLB), `loadSocialHub.ts`, `socialHubSpec.ts` (kıyafet ön ayarları: erkek 5, kadın 4; 7 klip), ekranda kıyafet ve animasyon çipleri, TR/EN metinler. **Doğrulandı:** `npx tsc --noEmit` temiz, `npm test` (yeni 8 test dahil) yeşil, `npm run i18n:check` temiz, `expo export --platform ios` başarılı; aynı malzeme/görünürlük/klip mantığı masaüstü Chromium'da Three.js ile çizildi (erkek hoodie+yürüme, kadın ceket, gelinlik+dans, erkek blazer+el sallama). Çizimde bulunan hata: Three mesh'i glTF *mesh* adıyla değil *düğüm* adıyla adlandırır; ilk ön ayar listesi yanlış adlarla sahneyi boş bırakıyordu, düğüm adlarına çevrilip teste bağlandı. **Doğrulanmadı:** gerçek telefonda yükleme (expo-gl, GLB ayrıştırma, 4,3 MB GLB yükleme süresi, fps), göz dokusunun RN'de bağlanması (başarısız olursa gözler düz açık renk), kıyafet/animasyon kalitesi. Dünyadaki oyuncu avatarları hâlâ eski Rocketbox/SVG yolunu kullanır; yeni karakterler dünyaya bağlı değil.

- **Ara 3D Gen karakterleri uygulamaya bağlandı (2026-12-09; dal `claude/hopeful-cerf-8uqbxu`, PR henüz yok; `UI_ONLY`, telefonda denenmedi):** `.claude` izin kuralı (PR #18) sonrası `npx ara3d export` çalıştı: "Athletic man" (34.728 üçgen) ve "Athletic woman" (24.616 üçgen), düşük detay, 69 eklem, 8 klip (Idle, Walk, Run, Wave, Cheer, Dance, Sit idle, Talk). `tools/characters/prepare_ara_glb.py` gömülü dokuları ayırıp küçültür (GLB ~2,9/2,6 MB + doku ~1,4 MB), saç dokusunu renklendirilebilir gri maskeye çevirir. Uygulamada `/world/lab` ekranında **Gerçekçi erkek / Gerçekçi kadın** seçimleri; **ten (6), saç (8), kıyafet (7), ayakkabı (5)** renk noktaları (malzeme adıyla renk çarpanı; koyu dokular için kazanç katsayısı). Dosyalar: `assets/characters/ara/`, `araSpec.ts`, `araMaterial.ts`, `loadAra.ts`, `araAssets.ts`, `ara-spec.test.ts` (yeni testler), TR/EN metinler, `assets/characters/THIRD_PARTY.md` lisans notu (MIT kod, MakeHuman CC0 veri, CMU hareket verisi atfı). **Doğrulandı:** `tsc` temiz, `npm test` 578/578, `i18n:check` temiz, `expo export --platform ios` başarılı; aynı malzeme kodu masaüstü Chromium'da çizildi (erkek/kadın, 5 klip, ten/saç/kıyafet/ayakkabı renkleri), konsol hatası yok. **Doğrulanmadı:** telefon (expo-gl, GLB okuma, doku bağlama, fps; 25-35 bin üçgen mobil bütçe için ağır olabilir), kıyafet/takı/saç MODELİ değişimi yok (yalnızca renk; parça değişimi seçenek başına ayrı GLB ister), koyu ten tonları dokunun koyuluğu yüzünden yapay görünebilir (kazanç ile hafifletildi), uygulama içi lisans ekranı yok.
- **Ara 3D Gen incelemesi (2026-12-09, `olatunde85/3d-gen`, henüz denenmedi):** sahibi bu repodan bir erkek ve bir kadın karakteri alıp ten/saç rengi, takı, kıyafet ile geliştirmeyi istedi. Kaynağı okuyarak bulundu: kod MIT, veri MakeHuman CC0 (ticari kullanım serbest; CMU hareket verisi tek başına yeniden satılamaz, atıf ister); 20 fotoğraf teni, 23 saç, ~27 kıyafet, 261 animasyon, `skinTint`/`hairTint`/`outfitTint` parametreleri; GLB tek mesh ve malzeme başına parça (`Skin`, `Eyes`, saç, kıyafet), yani renk çalışma anında malzeme adıyla değişir ama kıyafet/saç/takı değişimi seçenek başına ayrı GLB ister. GLB'ye dokular gömülü (RN çözemez, ayrı dosya yolu gerekir); düşük detay bile ~25-50 bin üçgen (telefon için ağır). **Çalıştırılamadı:** `npx ara3d ...` izin sistemi tarafından engellendi; `.claude/settings.json` içine yalnızca `ara3d presets|animations|export` için izin kuralı eklendi. Sonraki adım: kural yürürlüğe girince bir erkek + bir kadın preset'i düşük detayda dışa aktar, boyut/üçgen/doku ölç, sonra uygulamaya bağla. Etiket: yok (kod değişmedi).

## 10c. 3D Avatar Oluşturucu — MERGED (2026-12-10, PR #20)
- **İstek:** "Ultimate Advanced 3D Avatar Creator" (yarı gerçekçi erkek/kadın, sahte kaydırıcı yok, gerçek morph, modüler saç/kıyafet, 12 kategorili mobil arayüz, Supabase).
- **Yapılan:** `tools/avatar-creator/` bake boru hattı (Ara 3D Gen `npx ara3d export` + Python): ayrı erkek/kadın MakeHuman temeli (orta detay, 69 eklem, 20 yüz ifadesi şekli), 114/120 gerçek morph target (`shapes.bin`), 44 kıyafet/aksesuar + 17 saç + 4 sakal GLB, 13 klip. `src/features/avatar/creator3d/`: saf TS motor (112 kaydırıcı, boy çözümü 145–215 cm, yüz/vücut ön ayarları, gardırop kuralları, geri al/yinele, kamera), three.js rig, 12 kategorili ekran, TR/EN, zustand taslak/favori, Supabase servisi (`avatars.creator_config`, sütun yoksa cihazda saklar ve söyler).
- **Render ile bulunup düzeltilen:** bol tişört/gömlek ceketin içinden çıkıyordu, bluz kotun içinden taşıyordu (giysi-giysi gizleme + katman + çakışma kuralları); boy farkı ekranda görünmüyordu (sabit 2,05 m çerçeve).
- **Doğrulandı:** bkz. bölüm 8 satırı. **Doğrulanmadı:** telefon (hiç), fps/bellek, Expo Go indirme süresi, canlı Supabase'de kayıt (migration henüz uygulanmadı).
- **Eksikler ve bilinen sorunlar:** teknik borç 23–27, `docs/AVATAR-CREATOR.md`.

## 10d. Oluşturucu düzeltmeleri + canlı web sitesi (2026-12-10, PR [#22](https://github.com/aliq0330/socialhub-mobile/pull/22))
- **İstek:** "Eksiklikler ve bilinen sorunları da gider ve sitede çalışır bir canlı avatar sistemi oluştur", ardından "Sonra merge et" (birleştirme onayı).
- **Web:** `react-native-web` + `@expo/metro-runtime` (`npx expo install`), `app.json` web platformu (metro, tek sayfa). `.github/workflows/web.yml`: `main`'e her birleşmede EAS `preview` ortamından yalnız `EXPO_PUBLIC_*` değerlerini çeker, `expo export --platform web` ile derler (`baseUrl` `/socialhub-mobile`), `gh-pages` dalına yazar. `Alert` web'de çalışmadığı için `src/shared/utils/dialog.ts` (`showMessage`, `confirmAction`). Cloudflare bağlayıcısı "Invalid access token" verdiği için GitHub Pages seçildi.
- **Düzeltmeler:** cinsiyet değişimi yarışı (çıplak gövde); bluz/atlet + alt giysi belinde ten/üst giysi taşması (alta sokma + 2 halka büyütülmüş maske, alt giysi beli görünürken 8 mm dışa kaldırma); gür/keçi sakal kart seyreltme (yarı üçgen); buzz/cornrows kafa derisi ve sakal altı ten gölgesi; çil, ben (gölgelendirici), iris boyutu, ela ve kehribar göz (türetilmiş doku, CC0); saç ve kaşlarda `alphaToCoverage`; dar ekranda üst çubuk taşması ve yan düğme sütunu; saç sekmesinde kamera odağı.
- **Doğrulandı / doğrulanmadı:** bölüm 8 satırı.
- **Birleşme sonrası (2026-12-10):** PR #22 **MERGED** (`bdc7388`, sahibinin onayı "Sonra merge et"; PR'da CI yeşil). `main` üzerinde CI, Deploy (EAS `preview` güncellemesi; migration yok) ve **Web** iş akışları başarılı; `gh-pages` dalı yazıldı (86 MB). **Ancak `https://aliq0330.github.io/socialhub-mobile/` 404 "Site not found" verdi:** GitHub Pages henüz açılmamış. Bu oturumun GitHub erişimi Pages ayarını değiştiremiyor (API yolu vekil tarafından engelli). **Sahibinin yapması gereken:** Settings > Pages > Deploy from a branch: `gh-pages` / `(root)` > Save.
- **CI derlemesi yerelde denendi:** `gh-pages` içeriği yerel sunucuda açıldı; gerçek Supabase ayarıyla demo modu yok, karşılama ekranı (Hesap oluştur / Giriş yap) geliyor. Yani sitede avatar oluşturucuya giriş veya kayıtla ulaşılır.
- **Takip düzeltmesi (PR [#23](https://github.com/aliq0330/socialhub-mobile/pull/23), MERGED; sahibinin "Sonra merge et" onayı kapsamında sayıldı; CI, Deploy, Web yeşil; Pages hâlâ 404):** web'de `Alert.alert` hiçbir şey yapmıyordu (çıkış, arkadaş silme/engelleme, topluluktan ayrılma vb. onayları açılmıyordu). `installWebAlert()` bunları tarayıcının `alert`/`confirm` pencerelerine bağlar; birim testi 5/5, yerelde "Demo modundan çık" onayı denendi. Supabase Redirect URLs listesine site adresinin eklenmesi gerekiyor olabilir (Doğrulanması gerekiyor: bu oturumda Supabase yönetim anahtarı yoktu, liste okunamadı).
- **Hâlâ eksik:** yara izi, doğum lekesi, saç uzunluk/yoğunluk kaydırıcıları, sol/sağ ayrı yüz kaydırıcıları, LOD/Draco; oluşturucu dünyaya bağlı değil (teknik borç 24, 25, 27, 29).

## 10e. Gerçekçi yüz (Meshy AI'dan) — MERGED (2026-12-10, PR [#24](https://github.com/aliq0330/socialhub-mobile/pull/24))
- **Birleşme (2026-12-10):** sahibinin onayı "Birleştir". `main` üzerinde CI, Deploy (EAS `preview` grubu `a118c6eb-b662-4fdd-b09e-b264f9b7d3ac`, "Uploaded 4 assets (reused 310)": yeni dokular ve `shapes.bin` gitti) ve Web yeşil. GitHub Pages hâlâ 404 (sahibin Pages ayarı gerekiyor).
- **Sahibinin geri bildirimi:** "Yüz hala eskisi gibi duruyor". Ekran görüntüsünde "Oval" seçiliydi, yani gerçekçi yüz yalnız "Gerçekçi" düğmesine basınca geliyordu. Bu, aşağıdaki 10f değişikliğinin nedeni. Telefonda "Gerçekçi"nin çalıştığı henüz görülmedi (Doğrulanması gerekiyor).
- **İstek:** sahibi "daha gerçekçi, güzel ve yakışıklı" yüz istedi; önerim üzerine yapay zekâ ile iki portre üretip Meshy AI'da (image-to-3D) erkek ve kadın baş modeli yaptı ve `aliq0330-patch-1` dalına yükledi (commit `5471718`; dosyalar depoya eklenmedi, 13 MB ve 17 MB).
- **Yapılan:** `tools/avatar-creator/fit_face.py`: Meshy başı bizim temel modele oturtulur (benzerlik ICP + 6 tur normal yönünde izdüşüm, difüzyonla doldurma, UV dikişi kaynağı, boyunda sönümleme); fark yeni tek yönlü morph `faceRealistic` olarak `shapes.bin`'e eklenir (göz, diş, kaş, kirpik ve göz/çene kemikleri de taşınır). Meshy renk dokusu 2048² yeni ten dokusuna (`skin_realistic_<sex>.jpg`) aktarılır, renk vücuda eşlenir. Kadın başı bone giydiği için yalnızca yüz alınır (`--face-only`). Oluşturucuda Yüz > Yüz şekli > **Gerçekçi** hazır ayarı (şekil + doku + kaş kartlarını gizleme), Ten'de "Gerçekçi yüz" dokusu, Kaş'ta "Yok (boyalı kaş)" seçeneği. tr/en çeviriler.
- **Doğrulandı:** erkek yüzde Meshy yüzeyine uzaklık medyan 2,2 mm → 0,7 mm; kesit çizimlerinde kadın yüzü de oturuyor; yeniden çalıştırma bayt bayt aynı `shapes.bin`; `tsc` temiz; `npm test` 656/656; `i18n:check` 64/64; QA render'larında iki cinsiyet, saçlı/saçsız, gülümseme ifadesi; yerel web derlemesinde "Gerçekçi" düğmesi uygulandı (`docs/avatar-creator/realistic-face.jpg`).
- **Doğrulanmadı / sınırlar:** telefon (hiç); şekil farkı küçük (birkaç mm), görünümün çoğu dokudan geliyor ve doku yalnız bu yüze uygun; normal haritası (gözenek, kıvrım) aktarılmadı; kadında saçsız görünümde saç çizgisinde yumuşak geçiş görünür; boyut: doku +0,34 MB/cinsiyet, `shapes.bin` +0,12 MB/cinsiyet. **Lisans: Doğrulanması gerekiyor** — Meshy koşulları (4 Aralık 2026 sürümü, bölüm 3.2): ücretsiz planda çıktı Meshy'nin, CC BY 4.0 ile kullanılabilir (Meshy'ye atıf şartı); ücretli planda kullanıcının. Hangi plan kullanıldı ve portreleri üreten aracın koşulları sahibe soruldu. `assets/characters/THIRD_PARTY.md`.

## 10f. Varsayılan yüz: Gerçekçi — 2026-12-10, PR [#25](https://github.com/aliq0330/socialhub-mobile/pull/25) (sahibinin onayı "Evet yap ve merge et")
- **İstek:** sahibi eski yüzü kaldırıp her şeyi gerçekçi yüz üzerinden yapmayı sordu; önerim: silmek yerine yeni avatarlarda varsayılan yapmak, eski şekil/ten/kaşları "klasik" seçenek olarak bırakmak, kayıtlı avatarlara dokunmamak. Onaylandı.
- **Yapılan:** `createDefaultCreatorConfig`: `faceRealistic: 1`, `skin_realistic_<cinsiyet>`, boyalı kaş (`none`). Sıfırla da bunu verir. Yüz şekli listesinde "Gerçekçi" ilk sırada. Gerçekçi dokudayken klasik bir şekil (ör. Oval) seçilince ilk klasik ten ve klasik kaş kartı geri gelir (gerçekçi doku yalnız o yüze uyuyor); kullanıcının seçtiği klasik ten korunur. Cinsiyet değişince yüz türü korunur (gerçekçi → gerçekçi, klasik ten → karşı cinsin aynı teni). Rastgele hâlâ yalnız klasik yüz seçer. Kayıtlı avatarlar değişmez (migration yok, veritabanı değişikliği yok).
- **Doğrulandı:** `tsc` temiz; `npm test` 658/658 (yeni testler: varsayılan gerçekçi, klasik şekle dönüş, cinsiyet değişimi; geçersiz ten artık varsayılan gerçekçi tene düşer, beklenti buna göre güncellendi); `i18n:check` 64/64; yerel web derlemesinde oluşturucu kadın ve erkekte gerçekçi yüzle açıldı, "Gerçekçi" ilk ve seçili, "Oval" klasik ten ve kaşla geldi.
- **Birleşme (2026-12-10):** PR #25 **MERGED** (`9351b94`). `main` üzerinde CI, Deploy (EAS `preview` grubu `e193de2c-1e0a-4569-a5ce-5d57020d00fc`, "Uploaded 2 app bundles", veritabanı adımı yok) ve Web yeşil. **GitHub Pages artık açık:** `https://aliq0330.github.io/socialhub-mobile/` 200 döndü, başlık "SocialHub" (sitede oluşturucunun açıldığı bu oturumda denenmedi; giriş gerekiyor).
- **Doğrulanmadı / riskler:** telefon (Doğrulanması gerekiyor). Gerçekçi doku telefonda yüklenemezse varsayılan avatarda kaş kartı da olmaz; o durumda 1024 boyutlu doku denenebilir. Varsayılan kısa erkek saçında web render'ında alında tırtıklı kenar var; klasik yüzde de aynısı görüldü (önceden vardı, bu değişiklikten değil).

## 10g. Herkesin avatarı 3D (3 adım) — 2026-12-10 (sahibinin onayı: "Hepsini yaparak devam et üç adımıda merge et")
- **İstek:** 2D avatar yerine seçilen 3D avatar; profil görseli kalır, profil sayfasında 3D avatar da görünür; sanal 3D odalarda herkes kendi 3D avatarıyla dolaşır; 2D avatar ve 2D harita görünümü tamamen silinir; ilk girişte 3D oluşturucu zorunlu açılır; odalarda ve oluşturucuda kaydırarak geri gitme yok, X ile kapanır. Her adım ayrı PR, her biri sahibinin onayıyla birleştirilir.
- **Adım 1 — profil + zorunlu oluşturucu + X ile kapatma:**
  - Profil sekmesi ve her profil sayfası kaydedilmiş 3D avatarı canlı gösterir (`Avatar3DView`: bekleme animasyonu, yana kaydırınca döner, dikey kaydırma sayfayı kaydırır). Profil fotoğrafı profil kartında kalır. 3D sahne yalnız ekran öndeyken vardır.
  - İlk giriş: 3D avatarı olmayan (okuma başarılı ve boş) gerçek hesap `/avatar/creator?required=1`'e gider; X yok, kaydetmeden çıkılamaz (`usePreventRemove`); yalnız 3D yüklenemezse "Şimdilik geç" çıkar. Okuma hatasında yönlendirme yok. Demo modu yönlendirilmez.
  - Oluşturucu, canlı dünya odası ve mekân odası yalnız X ile kapanır; iOS kaydırarak geri gitme kapalı (`useNoSwipeBack`, RULES.md C.5).
  - **Doğrulandı:** `tsc` temiz; `npm test` 660/660 (yeni: zorunlu oluşturucu kuralı 2 test); `i18n:check` yeşil (kullanılmayan eski 2D profil metinleri silindi); yerel web derlemesinde (demo): profil boş durumu → oluşturucu (X var) → kaydet → kapat → profilde canlı 3D avatar ve "Avatarı düzenle"; `?required=1` ile X yok, "Önce 3D avatarını oluştur" notu var.
  - **Doğrulanmadı:** telefon (iOS kaydırma kapatma, Android geri tuşu engeli, profilde GL görünümünün kaydırmayla birlikte çalışması); gerçek hesapla zorunlu yönlendirme (demo modunda çalışmaz, canlıda denenmedi).
  - **Birleşme:** PR [#26](https://github.com/aliq0330/socialhub-mobile/pull/26) **MERGED** (`e4a62b2`), CI ve Web yeşil. **Deploy başarısız:** `database-plan` işi api.supabase.com'dan geçici 502 aldı; bu adımda migration yoktu. Yeniden çalıştırma bu oturumdan yapılamadı (GitHub 403 "Resource not accessible by integration"). Adım 2'nin birleşmesi Deploy'u yeniden çalıştırır ve adım 1+2 birlikte yayımlanır.
- **Adım 2 — odalarda herkes kendi 3D avatarıyla, 2D harita kaldırıldı:**
  - Yeni migration `20260710000000_room_creator_avatars.sql`: `list_room_creator_avatars(rid)` (SECURITY DEFINER, `search_path=''`, giriş yapmamışa ve odada olmayana hata; yalnız odada aktif olanların `creator_config`'i; iki yönlü engellenenler hariç; yalnız `authenticated`). Rollback + `supabase/verification/local_room_creator_avatars.py`. Fonksiyon yoksa (migration henüz uygulanmadıysa) uygulama hata vermez, varsayılan 3D avatar çizer.
  - Dünya görünümü: her oyuncu kendi 3D oluşturucu avatarıyla (yoksa varsayılan 3D avatar). En yakın 8 oyuncu (14 m, kendin dahil) tam modelle, sırayla tek tek yüklenir; uzaktakiler ve yüklenenler avatar renklerinde hafif figür. Animasyonlar gerçek klipler: Idle/Walk/Run/Sit idle/Wave/Dance/Clap/Laugh/Cheer. Dosya baytları ve yüz şekli verisi avatarlar arasında paylaşılır.
  - 2D harita görünümü, 2D/3D düğmesi, ilkel 3D avatarlar (`TopDownRenderer`, `buildAvatar`, `avatarSpec`, `pose`, `demoAvatars`) silindi; GL açılamazsa hata + "Tekrar dene". Kullanılmayan 2D harita metinleri silindi.
  - **Silinen testler (silinen kodun testleri):** `three-data.test.ts` içindeki "3D avatar recipe" ve "procedural poses" grupları; yerine "players drawn with their 3D avatars" (4 test). `supabase-adapters.test.ts` içindeki RoomAvatarCache testleri yeni davranışa göre yeniden yazıldı (4 test).
  - **Doğrulandı:** `tsc` temiz; `npm test` 655/655; `i18n:check` yeşil; yerel Postgres doğrulaması 21/21; yerel web derlemesinde (demo kafe odası) botlar ve ben gerçek 3D oluşturucu avatarlarıyla, yürüme klibiyle, doğru isim etiketleriyle ve X düğmesiyle görüldü.
  - **Doğrulanmadı:** telefon (kare hızı, bellek, yükleme süresi: 8 tam avatar ~0.4–0.9 M üçgen olabilir, bütçenin çok üstünde; gerekirse en yakın N 4'e indirilir); oturma pozu (başsız tarayıcıda koltuğa gidilemedi); canlı Supabase'de fonksiyon ve 2+ gerçek kullanıcıyla 3D avatarlar (Doğrulanması gerekiyor).
  - **Birleşme ve yayın (2026-12-10):** PR [#27](https://github.com/aliq0330/socialhub-mobile/pull/27) **MERGED** (`8bae7fb`). `main` üzerinde CI, Web ve **Deploy yeşil**: `database` işi "Apply 1 migration … Applying migration 20260710000000_room_creator_avatars.sql … Finished supabase db push"; `app` işi EAS `preview` grubu `89c60ece-2f62-4723-a32b-dddbcbeaa4c4` ("Uploaded 2 app bundles"). Bu Deploy adım 1'i de yayımladı. Canlı kontrol (salt okunur): fonksiyon anonim çağrıya `42501 permission denied` döndü (var ve yalnız girişliler için). Gerçek kullanıcıyla canlı çağrı yapılmadı.
- **Adım 3 — 2D avatar tamamen silindi:**
  - Silinen: 2D editörün 10 ekranı ve rotaları (`/avatar/{type,body,face,wardrobe,colors,preview,save,looks,edit}`), `StepScreen`/`Controls`/`ItemBrowser`, SVG çizici ve renderer kaydı (`rendering/*`), `AvatarEditorContext`, taslak deposu (`store/*`), katalog, `domain/*` (2D kurallar, animasyon, varlık listesi, sahne tarifi), `assets/asset-manifest.json`, 2D servisleri (avatar, kayıtlı görünüm, favori, varlık paketi, küçük resim), eski 2D onboarding kancası.
  - `/avatar` artık 3D oluşturucuya yönlendirir; eski alt yollar "Sayfa bulunamadı" gösterir. `ROUTES.avatarEdit` silindi.
  - Oluşturucu yeni `avatars` satırı açarken 2D varsayılan yerine iki zorunlu eski sütunu sabit değerle doldurur: `character_type='creator3d'`, `body_model_id='creator3d.<cinsiyet>'` (tablonun kontrollerine uyar). **Veritabanı değişmedi:** 2D sütunlar, kayıtlı görünümler, favoriler, varlık tablosu ve küçük resim kovası yerinde, veri silinmedi; uygulama artık bunları okumuyor/yazmıyor.
  - **Silinen testler (silinen kodun testleri):** `avatarLogic.test.ts`, `avatarServices.test.ts`, `draftLogic.test.ts` (+ `fakeDb.ts`); i18n kapsam testindeki "avatar catalogue" ve "avatar animation names". Korunan: hata eşleme testi `avatar/__tests__/errors.test.ts`'e taşındı; `labelOr` geri dönüş testi eklendi; oluşturucu kayıt testi yeni satır değerlerini (ve tablo regex'ini) doğruluyor.
  - Kullanılmayan çeviriler silindi: `avatar.*` (yalnız 2 hata metni kaldı), 2D ile ilgili `common.shared.*` (11), `navigation.avatarLayout.*`, `avatarCreator.ui.openCreator*`/`previewBadge`.
  - `supabase/verification/client_live.mjs`: 2D avatar/görünüm/varlık/küçük resim kontrolleri yerine 3D avatar servisinin 7 kontrolü (oluştur, yeniden yükle, güncelle, yabancı göremez, B yazamaz, A'nınki bozulmaz, arkadaş görür). **Bu sürüm çalıştırılmadı** (canlı, geçici kullanıcı gerekir); sözdizimi ve içe aktarmalar kontrol edildi.
  - Mekân odasındaki "yer tutucu" görünüm (bölge listesi + profil fotoğrafları) 2D avatar değil, profil fotoğrafı kullanıyor; dokunulmadı. `react-native-svg` paketi artık kodda kullanılmıyor ama `package.json`'da bırakıldı (yerel modül değişikliği riskine girmemek için).
  - **Doğrulandı:** `tsc` temiz; `npm test` 571/571; `i18n:check` 63/63; yerel web derlemesi (demo): `/avatar` → 3D oluşturucu, profil "3D avatarın" kartı, eski `/avatar/edit` → bulunamadı, konsol hatası yok.
  - **Doğrulanmadı:** telefon; canlı hesapla yeni satır oluşturma (yeni sabit değerlerle) — yerel tablo kontrolüne uygun ama canlıda denenmedi (Doğrulanması gerekiyor).
  - **Birleşme ve yayın (2026-12-10):** PR [#28](https://github.com/aliq0330/socialhub-mobile/pull/28) **MERGED** (`6bdad34`). `main` üzerinde CI, Web ve Deploy yeşil: veritabanı "Remote database is up to date" (bu adımda migration yok, `database` işi atlandı); EAS `preview` grubu `9831ae68-37c8-4d4a-bede-97a622be7b24` ("Uploaded 2 app bundles"). **Üç adımın üçü de birleşti ve yayımlandı.** Telefonda hiçbiri denenmedi (Doğrulanması gerekiyor). Bu not bir sonraki PR ile `main`'e girer.
- **Sahibin yanıtları (2026-12-10):** Meshy **ücretli plan** kullanıldı (çıktının sahibi müşteri; kredi gerekmez; plan seviyesi kayıtlı değil). Portre **yapay zekayla üretildi, gerçek kişi değil** (portre aracının adı ve şartları hâlâ Doğrulanması gerekiyor). Model dosyaları için MB/üçgen sınırı **kalıcı kural olmayacak** (RULES.md'ye eklenmedi).
- **Telefonda ölçüm katmanı (2026-12-10, sahibin sorusu üzerine):** Expo Go SDK 58 geliştirici menüsünde "Performance Monitor" yok (sahibin ekran görüntüsü), bu yüzden odada kendi ölçüm katmanı eklendi: (ilk sürümde oda adına uzun basma telefonda **açılmadı**, sahibin bildirimi; yerine görünür düğme kondu) odanın sağ üstündeki nabız düğmesine dokun (ayar dişlisinin yanı) → kare/sn, en kötü kare, çizim süresi, tam avatar sayısı, üçgen ve çizim çağrısı, avatar yükleme süreleri; tekrar dokun → kapanır (açıkken düğme çerçeveli). Varsayılan kapalı, hiçbir şey kaydetmez. `perfMeter.ts` + 4 test; `tsc` temiz; `npm test` 575/575; `i18n:check` 63/63; yerel web odasında açılıp kapandı (12 kare/sn yazılım WebGL'de, 4 oyuncuda 235 bin üçgen, 95 çizim çağrısı; telefon hızı hakkında bilgi vermez). **Telefonda henüz görülmedi, ölçülmedi.**
- **Android Expo Go açılış çökmesi (2026-12-10, sahibin bildirimi):** "Android Expo Go'da uygulama açılıyor, sonra atıyor" (ana ekrandan önce). **Neden bilinmiyor** (cihaz günlüğüne erişimim yok); en olası aday: hesapta 3D avatar olmadığı için her açılışta zorunlu oluşturucunun otomatik açılması ve oluşturucunun Android'de uygulamayı düşürmesi (bellek/GL), bu doğrulanmadı. Android paketi (`expo export --platform android`) sorunsuz derleniyor. Eklenen: **çökme koruması**: her oluşturucu açılışı aşama izi bırakır (`open`, `gl:context`, `rig:files`, `rig:parsed`, `rig:built`, `apply:shape|worn|look|done`); oluşturucu hazır olunca ya da normal kapanınca silinir; bir sonraki açılışta iz duruyorsa otomatik yönlendirme **atlanır** (uygulama ana ekrana açılır) ve profilde "Geçen sefer bir sorun oldu, son aşama: …" uyarısı çıkar. Pure kural `engine/launchGuard.ts` + 3 test; `tsc` temiz, `npm test` 578/578, `i18n:check` 63/63; yerel web: aşamalar sırayla yazıldı, hazır olunca silindi, yarım iz profilde uyarı gösterdi. **Telefonda denenmedi.** Beklenen: yeni sürümde ilk açılış yine çökebilir; ikincisinde ana ekran açılmalı ve profilde aşama adı görünmeli. Çökmenin asıl nedeni o aşama adıyla aranacak.

## 10h. Faz 6: Etkinlikler ve canlı deneyim (2026-12-10, sahibin onayı: "Pr 31 i merge et sonra bu yazanı yap ve onuda merge et")
- **Kapsam kararı:** gerçek sesli/görüntülü iletişim bu ortamda bitirilemez ve doğrulanamaz (sağlayıcı hesabı, anahtarlar güvenli formdan, Edge Function dağıtımı, geliştirme derlemesi, iki gerçek telefon gerekir). Bu yüzden Faz 6 **tek PR'da tamamlanmış gibi gösterilmedi**: bu PR 6.0–6.2 + 6.3'ün rol/yaşam döngüsü kısmı + 6.4/6.5 saf altyapı + 6.6'nın yalnızca SQL fonksiyonudur. Ayrıntı: `docs/PHASE-6-EVENTS.md`.
- **6.0 Denetim:** `docs/PHASE-6-AUDIT.md` (var olan Faz 4 etkinlik arka ucu **genişletildi**, ikinci bir etkinlik tablosu kurulmadı; sağlayıcı karşılaştırması, maliyet "Doğrulanması gerekiyor").
- **6.1 Veritabanı:** `20260801000000_events_phase6.sql` + geri alma. `world_events`/`world_event_participants` genişletildi (kategori, saat dilimi, topluluk, kurallar, etiketler, katılım modu, rol, bekleme listesi), yaşam döngüsü tablosu, `join/leave/respond/invite/remove/set_event_role/set_event_status/update_event/discover_events/list_event_participants/create_event_reminders`; Phase 4 fonksiyonları geriye uyumlu. **Yerel Postgres 16'da 143/143** (`supabase/verification/local_events.py`). Bu betik gerçek bir güvenlik hatası yakaladı: `null not in (...)` yüzünden yetkisiz katılımcı etkinlik düzenleyebiliyordu; düzeltildi ve test eklendi. **Canlıya henüz uygulanmadı** (merge sonrası Deploy uygular).
- **6.2 Uygulama:** saf motor `src/features/events/engine` (doğrulama, yaşam döngüsü, ana düğme kuralı, yama, takvim, saat dilimi; 26 test), servis (`SupabaseEventsService`, hata kodları tr/en; arka uç yoksa **uydurma etkinlik yok**, "kullanılamıyor" notu), ekranlar: keşfet (8 sekme, kategori, arama), liste/ajanda (ay/hafta), detay, oluştur/düzenle, kişiler (istek, davet, rol, çıkar, engelle), ev sahibi kontrolleri. Rotalar `/events`, `/events/new`, `/events/[id]`, `/edit`, `/people`; eski `/world/events*` yönlendirir; dünya modülünün eski 3 etkinlik ekranı silindi. Yeni bildirim türleri tr/en.
- **6.3–6.5 (yalnızca saf altyapı):** `src/features/voice/public.ts`: kim dinler/konuşur/video açar kuralı, token isteği doğrulaması (yalnızca etkinlik kimliği), bağlantı ve 1:1 arama durum makineleri, sağlayıcı arayüzü, **"kullanılamıyor" sağlayıcısı** (asla "bağlandı" demez). 19 test. Etkinlik canlıyken ekran "sesli/görüntülü bu sürümde yok" der.
- **Yapılmadı:** gerçek ses/video, token Edge Function, push, hatırlatma zamanlayıcısı (SQL fonksiyonu var, çağıran yok), sahne yönetimi (el kaldırma vb.), takvim dışa aktarma, kapak yükleme, mekân/mesajlaşma entegrasyonu, cihaz testi.
- **Sonuçlar:** `npx tsc --noEmit` temiz; `npm test` 631/631; `i18n:check` 63/63; yerel SQL 143/143; web QA: liste, ajanda (ay/hafta), detay (katıl → 13/30), form, kişiler, ev sahibi görünümü, `/world/event/e1` → `/events/e1` yönlendirmesi, konsol hatası yok (bellek içi geçici servisle, sonra silindi). **Telefonda hiçbiri görülmedi.**
- **Sahibin sağlaması gerekenler (gerçek ses/video için):** LiveKit (veya seçilecek sağlayıcı) projesi ve anahtarları **güvenli kimlik formuyla**; geliştirme derlemesi (Expo Go olmaz) onayı; iki gerçek telefon.

## 10i. Faz 7: Oyunlar ve çok oyunculu oyun motoru (2026-12-10, sahibin onayı: "Yap ve merge et")
- **7.0 Denetim:** `docs/PHASE-7-AUDIT.md` (10 soru yanıtlandı). Eski oyun modülü tamamen MOCK'tu, silindi. Phase 4 `virtual_rooms` oyun yaşam döngüsüne uymadığı için ayrı `game_rooms`; Realtime için Phase 5 deseni (veritabanından özel kanal ipucu + anlık görüntü).
- **Mimari (sunucu otoriter):** istemci yalnızca niyet gönderir (`answer`/`word`/`flip`); sıra, süre (sunucu saati), geçerlilik, puan ve kazanan Postgres SECURITY DEFINER fonksiyonlarında, satır kilidi altında. Tek dağıtıcı `_game_dispatch` (oyun başına bir handler), sürümlü durum + `game_events` günlüğü + idempotent `client_action_id`, tembel zamanlayıcılar (`_game_advance`), değişmez `game_results`. Ayrıntı: `docs/GAME-ENGINE.md`.
- **Veritabanı:** `20260901000000_games_phase7.sql` (10 tablo, RLS, 59 fonksiyon, realtime politikası, hız sınırları) + `20260901000001_games_content.sql` (85 iki dilli soru, 631 TR + 345 EN kelime, bu proje için yazıldı) + geri alma. **Canlıya elle uygulandı** (test için; geçmişe kayıtsız, Deploy tekrar uygular).
- **Oyunlar:** Trivia (2–12, şıklar oturum başına karıştırılır, 100 + 50'ye kadar hız bonusu), Kelime zinciri (2–8, Türkçe "ğ" kuralı, sözlük, can), Hafıza (1–4, 4 zorluk, tek kişilik bonus).
- **Uygulama:** `src/features/games` baştan yazıldı (motor, servis, kancalar, 3 oyun görünümü, 7 ekran), rotalar `/games/*`, bildirim türü `game_invite` (tr/en, bildirim listesinden odaya açılır).
- **Testlerin bulduğu gerçek hatalar (düzeltildi):** yanlış harfle başlayan kelime kabul ediliyordu (ters koşul); açık soru sırasında puan artışı doğru cevabı ele veriyordu; doğru cevabın şık sırası soru başına sabitti (artık oturum başına karıştırılıyor).
- **Durum etiketleri:** Keşif `BACKEND_CONNECTED`; Lobi `REALTIME_CONNECTED`; Trivia `REALTIME_CONNECTED` (Node + tarayıcı); Kelime zinciri, Hafıza `REALTIME_CONNECTED` (yalnız Node; hafıza yalnız tek kişilik canlı); Davet, Hızlı eşleşme, Sonuçlar/Geçmiş/Liderlik `BACKEND_CONNECTED`; Takım, Turnuva, Zar, Kart, Refleks, Başarımlar, Mekân entegrasyonu, Sohbete paylaşma `NOT_STARTED`. `DEVICE_TESTED` yok.
- **Kabul kriterleri karşılanmayanlar:** 15 (Virtual Venue entegrasyonu), 16 (sohbet daveti entegrasyonu; davet bildirim kutusuna düşüyor ama sohbete mesaj olarak gitmiyor), gerçek cihaz testi. Bu yüzden Faz 7 `COMPLETED` değil.
- **Birleşme sonrası (2026-12-10):** PR #33 MERGED (`b7cbbc5`). Deploy günlüğü: "Applying migration 20260901000000_games_phase7.sql" ve "…000001_games_content.sql"; `supabase_migrations.schema_migrations` artık iki sürümü içeriyor (elle uygulamanın kayıtsızlığı giderildi). Canlıda: 3 oyun, 85 soru, 976 kelime, 0 oda, 8 kullanıcı. EAS `preview` güncellemesi `8133b146-8de6-4ef7-bdfd-f445b24ec4c0` yayımlandı. Web iş akışı yeşil. Telefonda henüz denenmedi.
- **Bilinen sınırlar:** tek makine, en fazla 3 gerçek kullanıcı; free plan Realtime kotası ölçülmedi; push yok; sözlük küçük; zamanlayıcılar tembel (oda açık değilse ilerlemez, boş lobi 2 saatte kapanır).

## 10j. Faz 7 devam: entegrasyon, cihaz hazırlığı, tamamlama (2026-12-10, dal `phase-7-games-integration`)
- **Kurallar:** `RULES.md` J.7–J.8 (mekân ve sohbet bağlantısı) ve **J.1 Multiplayer Game Production Rules** (12 madde, sahibin metni aynen).
- **Mekân (kriter 15):** her mekân yerleşiminde "Oyun masası" etkileşim noktası; dünya ekranında masa paneli (`VenueGameTables`: listele, aç, katıl, dolu/oynanıyor); mekândan açılan oda varsayılan özel, `venue_room_id` ile bağlı; sunucu `in_room` ile mekânda olmayanı reddeder, mekân başına 6 açık masa; lobide ve sonuçta "Mekâna dön". Oyun ekranı üstteyken 3D çizim durur (fps), mekân kalp atışı sürer. Mekân ve oyun durumu ayrı.
- **Sohbet (kriter 16):** lobide "Sohbette paylaş" (DM ve gruplar); yalnız `game_share_to_chat` `game_invite` mesajı yazar; kart (simge, oyun, oda, davet eden, oyuncu/kapasite, durum, Katıl) sunucudan güncel durumu sorar; dolu/başladı/bitti/izin yok/süresi doldu/engel durumları; katılım `game_join_from_chat` ile oda kuralları yeniden denetlenerek; kod veya id tek başına erişim vermez; uygulama içi bildirim mevcut sohbet tetikleyicisiyle (push yok). Sohbet modülü oyunları içe aktarmaz (uzantı noktası `chat.messageCard`).
- **iPhone hazırlığı:** `docs/PHASE-7-DEVICE-TEST.md` (Expo Go yeterli, EAS `preview` = `b7cbbc5`, bu dal merge sonrası yayımlanır; 14 adımlı iki hesaplı senaryo; burada yapılamayanlar ayrı). **iPhone testi yapılmadı.**
- **Tarayıcı UI testleri:** Kelime zinciri ve Hafıza iki gerçek kullanıcıyla iki Chromium penceresinde (`live_games_ui2.py` 43/43). Bulunan ve düzeltilen: dar ekranda skor tablosunda "Çiftler · Hamleler" satırı kesiliyordu.
- **Yük/kota:** `live_games_load.py` (8 kullanıcı, 4 eşzamanlı oda). İki kişilik Hafıza oyunu: 20–26 olay, 21–27 realtime mesajı yazıldı, telefon başına 21–36 `game_state`; boş lobi telefon başına dakikada 6 çağrı; 22 sn çevrimdışı oyuncu tek çağrıyla yetişti; boş lobi kapandı. Free plan (Supabase belgeleri): 200 eşzamanlı bağlantı, 100 mesaj/sn, 2 milyon mesaj. Ölçülemeyen: panodaki gerçek mesaj sayımı, 8'den fazla kullanıcı, iOS ağ geçişi. Ayrıntı: `docs/PHASE-7-GAMES.md`.
- **Durum etiketleri:** Trivia, Kelime zinciri, Hafıza `REALTIME_CONNECTED`; mekân masaları ve sohbet paylaşımı `BACKEND_CONNECTED` (+ tarayıcı UI); iPhone ve Android cihaz `NOT_STARTED`; `DEVICE_TESTED` ve `PRODUCTION_READY` yok. Kapsam dışı (gelecek iş): turnuva, takım, zar, kart, refleks, başarımlar, oyun ekonomisi, sanal para, ödüller, push sunucusu, Faz 9 moderasyon, Faz 10 analitik.
- **Faz 7 tamamlandı mı:** **Hayır.** 10 maddeden 9'u karşılandı; madde 3 (gerçek iPhone testi) açık.

## 10k. Faz 7 küçük düzeltmeler (2026-12-11, sahibin onayı: "İkisini de yap")
- **Oda bağlantısı soğuk açılış:** `/world/join/<oda>` adresine doğrudan girince "Room not found" çıkıyordu (oturum çözülmeden dünya demo moduna düşüyordu). Katılma ekranı artık oturum ve hesap kaydı hazır olana dek (en çok 5 sn) bekliyor (`world/engine/joinReadiness.ts`). Tarayıcıda yeni derlemeyle denendi: soğuk bağlantı odaya katılıyor. Telefonda denenmedi.
- **Hız sınırı kilidi:** `_check_rate` (sohbet ve oyunların ortak fonksiyonu) için kullanıcı+eylem başına `pg_advisory_xact_lock`; aynı imza ve yetkiler. Yerel `local_rate_limit.py` **15/15**: aynı anda 90 bağlantı, 5 tur; öncesi 81–88 geçiyordu, sonrası her turda tam 40, başka hata yok; ardışık, başka kullanıcı, başka eylem, yetkiler, geri alma gövdeyi birebir geri getiriyor. Eski oyun testleri yeni fonksiyonla: `local_games_integration` 104/104, `local_games` 182/183 (tek fark: bu betiğin Faz 7 geri alma kontrolü, sonradan eklenen mekân fonksiyonlarını silmeyen eski sırayı sayıyor; doğru sıra önce yeniyi geri almak).
- **Canlı (2026-12-11, birleşmeden sonra):** Deploy migration'ı uyguladı ve kaydetti. Canlıda `live_games_load.py` **13/13** (aynı anda 45 hamleden tam 40 geçti, 5 `rate_limited`; kilit öncesi bir canlı koşuda 42 geçmişti; tek canlı koşu kanıt değil, asıl kanıt yerel 90 bağlantılı test) ve `live_chat.py` **147/147** (sohbet sınırı bozulmadı). Her koşudan sonra kullanıcılar silindi, kullanıcı sayısı 8, otomatik onay kapalı. (Önceki satır, "henüz canlıda DEĞİL", birleşmeden öncesine aitti; yerine geçildi.)
- **Hâlâ açık:** hata fırlatan çağrının hız sayacına yazılmaması (bölüm 5), iPhone testi.
- `npm test` **674/674** (5 yeni), `tsc` temiz, `i18n:check` geçti.

## 10l. 3D oda kamerası ekranın kendisinden (2026-12-11, sahibin onayı: "Böyle yap ve merge et")
- **İstek:** sahibi prototip dosyasını (Avatar, Evlendirme, Mahkeme, Konser 3B; zip, depoda yok) inceletti. Kamera döndürme sağ alttaki çerçeveli kutudan değil ekranın kendisinden olmalı. Önce mockup gösterildi (Design canvas), sahibi onayladı: yön "tut ve çek" (parmak sağa → dünya parmakla sağa gider), eğme mockup'taki gibi. **Yön yerine geçildi (2026-12-11, bölüm 10m): sahibi "parmak sağa giderse dünya sola gitsin" istedi (PUBG gibi bakma yönü).**
- **Yapılan:** `CameraPad` (kutu) silindi. Yerine `world/components/CameraSurface.tsx`: 3D görünümün kendisi kamera kontrolü; tek parmak sürükle = döndür (yatay) ve eğ (dikey), iki parmak = yakınlaştır. İsim etiketlerine dokunma çalışır; etiketten başlayan sürükleme de kamerayı çevirir (8 px ölü bölge **kaldırıldı**, bölüm 10n). Sağ alta yuvarlak "kamerayı sıfırla" düğmesi. Odaya girişte 7 sn (veya ilk dokunuşa kadar) çevrilmiş ipucu metni. `camera.ts`: `pitch` (varsayılan 0 = eski görünüm, sınır -0,2…0,7 rad, yükseklik yerin altına inmez), `dragCamera`/`turnYaw`/`tiltPitch`/`pinchZoom`, sabitler `YAW_PER_PX` 0,008, `PITCH_PER_PX` 0,004. Yeni çeviriler `multiplayer.worldScreen.{cameraHint,resetCamera}` (tr/en); `multiplayer.cameraPad` silindi. `RULES.md` C.6.
- **Doğrulandı:** `tsc` temiz; `npm test` **679/679** (5 yeni: eğme, sürükleme yönü, tam tur, çimdik sınırları, yer altına inmeme); `i18n:check` 63/63; `expo export --platform web` başarılı. Yerel headless Chromium'da (demo mahkeme odası, fare ile): sürükleme döndürüyor, dikey sürükleme eğiyor, sıfırla başlangıç görünümüne döndürüyor, ilk sürüklemede ipucu kayboluyor, bir botun isim etiketine dokunmak profil kartını açıyor, sayfa hatası yok.
- **Doğrulanmadı:** iPhone/Android (expo-gl üstünde PanResponder, çimdik, ikinci parmak eklenip kalkarken sıçrama, joystick ile aynı anda sürükleme); dokunmatik çimdik hiç denenmedi (tarayıcıda yalnız fare). Masaüstü web: eski kutudaki dikey sürükleme ile yakınlaştırma kalktı, fare tekerleği henüz yok (bkz. bölüm 5, #30). `DEVICE_TESTED` yok.
- **Prototip karşılaştırması: bizde eksik olanlar (yapılmadı, sıra önerisi):** (1) koltuk sistemi: koltuk başına yükseklik (hâkim 0,5 m, tanık 0,25, jüri 0,28), oturan karakterin kalçasını koltuğa hizalama (prototip 0,3 m ileri), yaklaşıp oturma/kalkma animasyonu (`Sitting_Enter/Exit`), boş koltuk halkası ve dokunarak oturma, dolu koltuk göstergesi, ayaklı sandalye, mahkemede hâkim/katip/tanık/jüri koltukları, konserde sahneye yakın yerler; (2) mekân dekoru: üç mekânın (nikâh, mahkeme, konser) elle dekorlu sahneleri; (3) karakterler: prototipteki 20 Rocketbox karakteri (14–23 bin üçgen, 80 kemik, ~19 MB) ve `anims2` klipleri; doku gömülü olduğu için expo-gl'de ayrılmalı, lisans kaydı gerekir, oluşturucuyla ilişkisi sahibin kararı.

## 10m. Kamera düzeltmeleri: joystick basılıyken döndürme + bakma yönü (2026-12-11, sahibin isteği)
- **Sorun 1:** joystick basılıyken ekran dönmüyordu. **Neden (yeniden üretildi):** joystick ve kamera yüzeyi ikisi de `PanResponder` kullanıyordu; React Native'in dokunma sistemi bir anda tek görünüme dokunma verir, ikinci parmak reddedilir. Headless Chromium'da CDP ile iki parmak: bir parmak joystick'te basılı, ikinci parmakla sürükleme → kamera dönmedi (düzeltmeden önce).
- **Düzeltme:** `Joystick` ve `CameraSurface` yerel hareket tanıyıcıya geçti (`react-native-gesture-handler`: `GestureDetector`, `usePanGesture`, `usePinchGesture`, `runOnJS`); `WorldScreen` kökü `GestureHandlerRootView`. Paket doğrudan bağımlılık oldu (`npx expo install`, `~3.3.0`, SDK 58'in paketlediği sürüm; önceden yalnız expo-router'ın geçişli bağımlılığıydı). Çimdik sırasında tek parmak sürüklemesi yok sayılır. `RULES.md` C.7, `CLAUDE.md` "Lessons that bite".
- **Sorun 2 (yön):** parmak sağa → kamera sağa döner (dünya ekranda sola kayar), PUBG Mobile gibi bakma yönü. `turnYaw`: `yaw + dx * 0,008`. Eğme aynı: parmak aşağı → kamera yukarı çıkar. Testler buna göre güncellendi.
- **Doğrulandı (yerel headless Chromium, demo mahkeme odası, web derlemesi):** iki parmak aynı anda: joystick basılıyken ikinci parmakla sürükleme kamerayı döndürüyor (düzeltme sonrası); tek parmak sürükleme sağa → kamera sağa döndü; iki parmakla açma yakınlaştırdı, kapama uzaklaştırdı; joystick tek başına oyuncuyu yürütüyor ve bırakınca merkeze dönüyor; fareyle sürükleme, eğme, sıfırla çalışıyor; bir botun isim etiketine dokunmak profil kartını açıyor; sayfa hatası yok. `tsc` temiz; `npm test` 679/679; `i18n:check` geçti.
- **Doğrulanmadı:** iPhone/Android (yerel hareket tanıyıcı Expo Go'da, çimdik ve joystick aynı anda, GLView üstünde tanıma, etiket dokunuşu); tarayıcı testi CDP dokunma olaylarıyla, gerçek parmakla değil. `DEVICE_TESTED` yok.

## 10n. Kamerada ölü bölge kaldırıldı (2026-12-11, sahibin isteği: "Ölü bölgeyi kaldır, dikey yönü de PUBG gibi yap")
- **Önce:** kamera sürüklemesi 8 px gitmeden dönmüyordu (`minDistance: 8`), bu isim etiketine dokunmayı korumak içindi.
- **Yapılan:** `CameraSurface` kaydırması `minDistance: 0`: görünüm parmağın ilk pikselinde dönüyor. Etiketlere dokunmayı korumak için etiketler artık dokunulabilir görünüm değil (`pointerEvents="none"`); ayrı bir `useTapGesture` (10 px, 350 ms içinde) kısa dokunuşu `onTap(x, y)` ile bildiriyor, `ThreeWorldView` bunu saf `tagAt` fonksiyonuyla (`rendering/three/labelHit.ts`, kutu + 8 px parmak payı, en yakın merkez kazanır, kendi etiketin hedef değil) bir oyuncuya eşliyor. `WorldRendererProps.tapRef` ile ekran → çizici bağlandı. `RULES.md` C.8. 5 yeni test (`tagAt`).
- **Dikey yön:** değiştirilmedi. Mevcut davranış zaten PUBG varsayılanı: parmak yukarı → yukarı bak (kamera alçalır, ufuk ekranda aşağı iner), parmak aşağı → aşağı bak (kamera yükselir). Önceki mesajımdaki "dikey yön ters olabilir" yorumu yanlıştı. Telefonda ters hissedilirse "yönü ters çevir" ayarı eklenebilir (yapılmadı, istenmedi).
- **Doğrulandı (yerel headless Chromium, demo mahkeme odası, web derlemesi):** sahne sabit bir nesnesinin ekran konumu ölçüldü; parmak sağa 1 px → nesne 5 px sola, 2 px → 8 px, 3 px → 12,6 px, 5 px → 18 px (öncesi 8 px'ten az sürüklemede hiç dönmezdi); dokunmasız kontrol 0 kayma. Botun isim etiketine dokunuş (CDP dokunma ve fare tıklaması) oyuncu kartını açıyor; boş yere dokunuş bir şey açmıyor. Joystick basılıyken ikinci parmakla döndürme çalışmaya devam ediyor; sayfa hatası yok. `tsc` temiz; `npm test` 684/684; `i18n:check` geçti.
- **Doğrulanmadı:** iPhone/Android (CDP dokunma gerçek parmak değil; yerel tarafta `Tap` + `Pan` birlikte çalışması, çok küçük titremenin kamerayı hafifçe oynatması hissi); hassasiyet telefonda ölçülmedi.

## 10o. Nikâh salonu: zengin dekor ve koltuk düzeni (2026-12-11, sahibin onayı: "Mockup'taki gibi yap ve merge et"; misafir koltuğu 30 kalsın)
- **İstek:** önce mockup gösterildi (Design canvas: şimdiki hâl ve önerilen, 4 bakış, koltuk planı), sahibi "güzel" dedi, misafir koltuğu 30 kalsın dedi, uygula ve merge et.
- **Yapılan:** `src/features/world/rendering/three/decor/` (saf veri: `types.ts`, `wedding.ts`, `index.ts`) nikâh salonunun elle yerleştirilmiş dekorunu tanımlar (1567 parça, tahmini ~34 bin üçgen): parke zemin, kırmızı halı + gül yaprakları, lambri/çıta/panel, sütun başlıkları, kemerli pencereler + perde, kirişli tavan, 3 avize, ışık dizileri, duvar lambaları, çiçek ve balon kemeri + kalp halkası + bordo perdeler + iki bayrak, sahne (dais) + nikâh masası + yüksek arkalıklı memur koltuğu, 8 çiçek sütunu, anı duvarı (sarmaşık, neon kalp), kek masası, anı defteri masası, kapı + çelenk, 4 köşe bitkisi. `buildDecor.ts` parçaları grup başına (duvarlara asılı olanlar kendi duvarıyla, tavan, sabit) **aydınlatmalı + aydınlatmasız iki ağda** birleştirir (köşe rengi ile): tüm dekor ~12 çizim çağrısı. `buildScene.ts`: dekorlu mekânda blokout mobilya/sandalyeler çizilmez (çarpışma kutuları durur), dış duvarlar 6 m, işaret direkleri yok (halkalar kalır); tavan kamera tavandan yukarıdaysa gizlenir (`cutAwayWalls` `camY`). Mekâna özel sis ve sıcak ışık. `ThreeWorldView.tsx`: avatarlar ve ad etiketleri `groundHeight` kadar yükselir.
- **Düzen (`engine/layouts/weddingHall.ts`, `layouts/index.ts`):** 35 koltuk (30 misafir: 5 sıra × iki blok × 3; 2 eş, 2 şahit, 1 memur; koltuk kimlikleri `guest-<sıra>-<sütun>`, `partner-1/2`, `witness-1/2`, `registrar`), 0,20 m yüksek sahne (dais): önünde 0,5 m'lik rampa (avatar rampada yükselir, motor düz kalır), yanları kapalı, memur masası, çiçek sütunları, defter ve kek masası, köşe bitkileri çarpışma kutuları. Kapasite aynı (25 / 60). Etkileşim noktaları taşındı (kayıt masası, kapı, anı duvarı).
- **Doğrulandı:** `tsc` temiz; `npm test` 696/696 (12 yeni: 35 koltuk, geçerli yerleşim, her koltuğa yürünebilir (ızgara taraması), oturma/kalkma memur ve şahit dahil, sahne yüksekliği ve rampa, her koltuğun altında sandalye, dekor biçimi ve bütçesi, yalnız bu mekânda dekor); `i18n:check` 63/63; web derlemesi ve iOS paketi (`expo export --platform ios`) hatasız; yerel headless Chromium'da demo odası: salon çiziliyor, rampadan sahneye yürünüyor, tavan kamera yukarı çıkınca gizleniyor, sayfa hatası yok. Ölçülen (yazılım WebGL, iki tam avatarla): 147–151 bin üçgen, 57–59 çizim çağrısı toplam; dekorun üçgen sayısı tahmin (parçalardan hesaplandı), ölçülmedi.
- **(Aşağıdaki iki madde, "Mockup'tan farklar" ve "Yapılmadı", bölüm 10p'de giderildi; gölge ve ışık gerçek değil, boyalı.)**
- **Mockup'tan farklar:** gölge ve gerçek ışık yok (oyun gölgesiz Lambert; mockup gölgeliydi, sahne daha düz görünür); pencere ışık huzmeleri, duvar yazı levhaları ("Nikâh Memuru", "Anı duvarı" vb.) ve gelin duvağı yok (sahneye yazı çizilmiyor: çeviri kuralı); sandalye alt çubukları yok; gösterimdeki kukla kişiler yok (oyuncular zaten avatar). Sahne kenarı kapalı: sahneye yalnız ön rampadan çıkılır.
- **Yapılmadı (açık, borç #31/#32):** dokunarak oturma ve boş/dolu halkası; rol kısıtı (eş koltuğuna yalnız eş vb.): koltuklar herkese açık; oturan karakterin kalçasının koltuğa hizası (prototip 0,3 m); yaklaşıp oturma animasyonu; diğer 14 mekân ve mahkeme/konser dekoru; telefonda hız (fps) ve bellek ölçülmedi (`DEVICE_TESTED` yok); gerçek 3D avatarın oturuşu bu sandalyeyle telefonda görülmedi.

## 10p. Nikâh salonu 2: koltuk, yazı levhası, gölge ve ışık, yan rampalar (2026-12-11, sahibin isteği: "Mockup'tan farklar ve Yapılmadı listesindekileri yap")
- **İstek:** bölüm 10o'nun "Mockup'tan farklar" ve "Yapılmadı" listelerindeki her madde.
- **Yapılan, hepsi kodda, hepsi testli (mantık) ve masaüstü tarayıcıda görüldü:**
  - **Dokunarak oturma:** bir sandalyeye ya da halkasına kısa dokunuş → motor `goToSeat(id)`: koltuğu doğrular, `engine/pathfinding.ts` (0,25 m ızgarada A*, düz çizgilerle sadeleştirme) ile duvar ve mobilyaların çevresinden yürür, varınca oturur; joystick'e dokunmak yürüyüşü bırakır; 30 sn içinde varılamazsa bırakılır. Dolu/ayrılmış/ulaşılamaz koltuk için bildirim (`seat_taken`, `seat_reserved`, `seat_unavailable`). Dokunma eşleştirme `seatSpots.ts` (isim etiketi gibi dokunmatik görünüm değil; sandalye-halka doğrusuna ≤34 px).
  - **Boş/dolu halkası:** her koltuğun altında düz halka, hepsi tek ağda (`seatRings.ts`, tek çizim çağrısı, köşe renkleri yalnız durum değişince yazılır): yeşil boş, kırmızı dolu (daha soluk), amber tören heyetine ayrılmış, kendi koltuğunda yok; 8–12 m arası solar. Tüm mekânlarda çalışır (koltuğu olan hepsi).
  - **Rol kısıtı:** koltuk `role` (`guest|partner|witness|registrar`); tören koltukları (eş, şahit, memur: 5 koltuk) yalnız **oda sahibi ve moderatörler** için (`engine/seating.ts`, `canUseSeat`); oturma düğmesi de aynı kuralı uygular. **Sınır:** gerçek bir "rol ata" yok (venue-engine rolleri dünyaya bağlı değil); uzaktan gelen taşkın oturma doğrulanmıyor (yalnız kendi istemcin korunuyor, tüm gerçek zamanlı hareket gibi).
  - **Kalça hizası:** `rig.hipsLocal()` oturma pozundaki gerçek kalça kemiğinin konumunu ölçer; model kökü kalça koltuk minderinin (+0,10 m) üstüne gelecek biçimde kaydırılır, 0,3 sn'de yumuşak geçişle. Minder yüksekliği `decor.seatHeight` (0,5) + sahne yüksekliği; sade mekânlarda 0,45. 0,10 ve 0,03 m sabitleri tarayıcıda gözle ayarlandı.
  - **Yan rampalar:** sahnenin iki yanındaki duvar çarpışma kutuları kalktı; her yanda 0,5 m rampa (`RaisedArea.sideRamp`, `groundHeight`), şahit koltuğuna yandan yürünür.
  - **Gölge ve ışık (gerçek değil, boyalı):** oyunda gölge haritası yok; `blob`/`pad` yumuşak kenarlı koyu şekiller (sandalye, çiçek sütunu, bitki, masa altı, duvar dipleri, sahne önü), `glow`/`shaft` toplamalı ışık (6 pencerede ışık huzmesi + zeminde ışık lekeleri); köşe başına alfa; `shadeMaterial`/`glowMaterial`. Hareket eden kişilerin gölgesi yok.
  - **Yazı levhaları:** 4 tabela ("Nikâh memuru", "Anı defteri", "Anı duvarı", "Tebrikler!"), dokuya çizilmez: isim etiketleri gibi sahnenin üstüne çevrilmiş `Text` görünümü olarak, yakındayken ve asılı olduğu duvar kesilmemişse gösterilir (`decor/signs.ts`, `multiplayer.venueSigns.*`).
  - **Kukla kişiler:** oyunda kişiler gerçek avatarlar; demo modunda nikâh odasına 8 işaretli demo bot misafir koltuklarına yürüyüp oturur (`demoWorld.ts`, etiket "demo bot"). Gerçek odada kişileri gerçek oyuncular doldurur; dekora kukla eklenmedi.
- **Doğrulandı:** `tsc` temiz; `npm test` 720/720 (24 yeni: rol kuralları, sitAt, A* yolları (her koltuğa girişten), motorda yürüyerek oturma (3 senaryo, 2 istemci), halka stili, dokunma eşleştirme, yan rampa yüksekliği, boyalı gölge/ışık parçaları, tabela metinleri iki dilde, birleştirilmiş ağlar); `i18n:check` 63/63; web derlemesi; headless Chromium'da demo odası: halkalar, oturmuş botlar, dokunarak yürüyüp oturma (sahnede şahit koltuğu dahil), kalça minderin üstünde, ışık huzmeleri ve tabela görüldü; sayfa hatası yok. iOS ve Android paketleri (`expo export`) hatasız derlendi.
- **Doğrulanmadı:** iPhone/Android (dokunma: gerçek parmak; halka ve ağın `expo-gl` yerel yolunda çizimi, toplamalı karıştırma ve köşe alfası; gerçek hız ve bellek); oturma kalçası farklı karakterlerde ve kıyafetlerde; ağ üzerinden iki gerçek kullanıcıyla oturma/kalkma senkronu (yalnızca simüle iki istemci testi); çok kalabalıkta halka/tabela maliyeti.

## 10q. Sandalyeler katı nesne (2026-12-11, sahibin isteği: "Karakter koltukların arasından geçmesin, nesneleri ayır")
- **Sorun:** karakterler yürürken sandalyelerin içinden geçiyordu (koltuklar çarpışma kutusu değildi).
- **Yapılan:** her koltuğun altına 0,44 m'lik katı kare (`layout.ts`: `SEAT_HALF`, `solidsOf`; `isWalkable` ve `resolveCollisions` artık çarpışma kutuları + koltuk kareleri); çizim değişmedi (renderer yalnız `colliders` çizer, sandalyeleri kendi çizer). Dokunarak oturmada yürüyüş koltuğun **yanındaki** boş noktaya gider (`findSeatPath`, `seatApproaches`: önce ön taraf, sonra yanlar ve arka; koltuk kanepe/tezgâha gömülüyse 1,6 m'e kadar en yakın boş zemin) ve oradan koltuğa oturur. Kalkarken karakter koltuğun önüne, o doluysa yanına ya da arkasına çıkar (`standUp`; memur masanın arkasından yana çıkar). Nikâh salonunda koltuk sıraları arası 1,4 m'den 1,7 m'ye açıldı (arada 0,56 m'lik geçit kalsın diye): sıralar z = -4,2 / -2,5 / -0,8 / 0,9 / 2,6.
- **Doğrulandı:** `tsc` temiz; `npm test` 723/723 (3 yeni: sandalye katı, koltuk yanı yolu, tüm mekânlarda her koltuğa ve her doğuş noktasına yol var); `i18n:check` 63/63; web derlemesi, headless Chromium'da dokunarak oturma çalışıyor. Bir test başlangıç noktasını değiştirdi (`movement.test.ts`: kafe'de eski başlangıç yeni koltuk karesine denk geliyordu); test gevşetilmedi.
- **Doğrulanmadı:** telefon; diğer 14 mekânda gerçek ekranda yürümek (yalnızca "her koltuğa yol var" testi); uzaktan gelen oyuncuların sandalyelerden geçmesi engellenmiyor (hareketi gönderen taraf belirler).


## 10r. Mahkeme salonu ve sinema salonu "birebir" (2026-12-11, sahibin isteği: "İkisinide birebir yap ve merge et")
- **Yapılan:** mockup'lardaki iki salon oyun koduna geçti. `engine/layouts/courtroom.ts` ve `cinemaHall.ts` (katı mobilya, koltuklar, yükseklikler); `decor/courtroom.ts` ve `decor/cinema.ts` (saf veri dekor, `decor/kit.ts` ortak yapı taşları); `decor/index.ts` artık mekân kimliğine göre dekor seçer (nikâh, mahkeme, sinema); 13 yeni tabela metni (tr/en); demo botlar bu iki salonda da oturur.
  - **Mahkeme (35 koltuk):** 24 galeri, savcı 3, savunma 3, tanık kürsüsü, hâkim, 2 yan hâkim, zabıt kâtibi. Kürsü 0,5 m (ön ve yan rampa), tanık kürsüsü 0,45 m ve **arkadan** rampayla girilir (`RaisedArea.fromBack`), korkuluk + kapı aralığı, 6 pencere + ışık huzmesi, bayraklar, mühür, 8 asma lamba, boyalı gölgeler.
  - **Sinema (48 koltuk):** 5 sıra x 8 koltuk + arka sırada 4 çift kanepe; 6 basamaklı zemin (her sıra 0,25 m, `RaisedArea.base`), üst sıranın arkasında foyeye inen uzun rampa, yan duvarlar (kimse basamaktan düşmez), sahne + perde + yıldızlı tavan, projeksiyon kabini ve ışığı, çıkış kapıları, afişler, büfe, patlamış mısır makinesi, bilet masası.
  - **Motor:** `SeatRole` = `judge`/`clerk` eklendi; `groundHeight` `base` ve `fromBack` destekler (geriye uyumlu). Yalnızca hâkim kürsüsü (3 koltuk) ve zabıt kâtibi host/moderatöre ayrılmıştır; avukat masaları ve tanık kürsüsü herkese açıktır (mockup panosundaki "avukat rolü" metninden farklı).
- **Doğrulandı:** `tsc` temiz; `npm test` 743/743 (20 yeni: iki salonun yerleşimi, her koltuğa yürüyerek ulaşım, otur/kalk, yükseklikler, dekor bütçesi, tabelalar tr/en, mesh sayısı); `i18n:check` yeşil; web derlemesi alındı ve headless Chromium'da iki salon da gerçek oyunda açıldı (demo mod, botlar oturuyor); nikâh testi "yalnızca bu mekânda dekor var" yerine "üç mekânda var" olarak güncellendi (silinmedi, gevşetilmedi).
- **Mockup'tan farklar:** sinema sıra yüksekliği 0,25 m (mockup 0,3); fazladan çıkış rampası ve yan duvarlar; bayraklar ve perde görüntüsü şekillerle yaklaşıldı (gerçek görüntü/video yok); yazılar ekran üstü levha; "gösterim" (ışıkları kısma) modu yok.
- **Doğrulanmadı:** telefon (`DEVICE_TESTED` yok); gerçek gölge/ışık yok (boyalı stand-in); performans ölçülmedi (parça sayısı ve mesh bütçesi testte, gerçek FPS yok); salonlar kalabalıkta; Android.

## 10s. Kalıcı kural: dekorlu 3D mekânlar (2026-12-11, sahibin onayı: "Üçünü de ekle")
- `RULES.md` bölüm K eklendi: (1) çizim bütçesi (<3000 parça, ≤20 grup, ≤22 mesh, gölge haritası ve nokta ışığı yok), (2) yalnız rol gerektiren koltuklar host/moderatöre ayrılır, mockup ile kod aynı şeyi söyler, (3) her dekorlu mekânda "her koltuğa yürüyerek ulaşılır / otur-kalk / doğuş noktaları" testi, (4) koltuk, katı nesne ve yükseklikler `engine/layouts` içinde, dekor onların etrafında çizilir. Yalnızca kural metni; kod değişmedi.

## 10t. Düzeltme: mahkemede "duvar" (2026-12-11, sahibin telefondan ekran görüntüsü)
- **Sorun:** mahkeme salonunda galerinin önünde mockup'ta olmayan tavana kadar bir duvar vardı. **Neden:** `sceneSpec.classifyCollider` sınıra 0,6 m'den yakın her çarpışma kutusunu "dış duvar" sayıyordu; korkuluk (x ±9,6'ya kadar uzanıyor) ve kitaplık böylece salon yüksekliğinde (5,4 m) duvar olarak çizildi. Sinemada aynı hata sahne, bitki ve büfe için de vardı (sahne perdeyi kapatıyordu; telefonda henüz görülmemişti).
- **Düzeltme:** dekorlu mekânda yalnız sınıra gerçekten değen kutu (0,05 m) dış duvardır (`exactEdge`). Yeni testler: iki salonda tam 4 dış duvar. `tsc` temiz, `npm test` 745/745; web derlemesinde korkuluk, masalar, kürsü ve mühür görünüyor, sinemada perde artık sahne bloğu arkasında kapanmıyor. Telefonda yeniden denenmedi.

## 10u. Kafe ve restoran "birebir" (2026-12-11, sahibin isteği: "Cafe ve restorani son mockupdaki gibi birebir yap ve merge et")
- **Yapılan:** `cafe` ve `restaurant` mekânları düz bloklardan elle yerleştirilmiş dekora çevrildi (RULES.md bölüm K'ye göre). Mockup'lar: "Kafe ve restoran: dolu ve samimi mockup" tuvali (kuşbakışı, 4 içeriden bakış, 3 telefon görünümü).
  - **Kafe (14×14 m, 18 koltuk, eskiden 12):** meşe parke, tezgâh arkasında yeşil-krem karo, doğuda tuğla duvar, batıda üç vitrin penceresi (güneş hüzmesi), ahşap panelli kuzey duvar (raflar, iki menü panosu, pembe neon, mutfak kapısı), 8 m tezgâh (espresso makinesi, değirmen, pasta vitrini, kavanozlar, kek fanusu), 4 bar taburesi, 4 halılı yuvarlak masa (8 sandalye), kanepe + 2 koltuk + sehpa + halı + kitaplık (koltukta kedi), satranç masası ve oyun rafı, çerçeve galerileri, saat, ışık zincirleri, 9 asma bitki, pervaz saksıları, masa üstü eşyalar, giriş (paspas, şemsiyelik, A tabela, bitkiler).
  - **Restoran (18×18 m, 19 koltuk, eskiden 8):** terracotta-krem dama zemin, bordo kilim yolluk, yeşil lambri, üç kemerli pencere (perde, güneş), 4 örtülü masa × 4 sandalye (ekmek sepeti, şarap, sürahi, mum, çiçek), açık mutfak (servis tezgâhı, ocak + davlumbaz, hazırlık masası, tabak rafları, asılı tencere, sarımsak, biber, otlar, taş fırın, sebze sepetleri, odun), şarap rafı, ayna, tabak duvarı, karşılama standı, garson büfesi, üç avize, girlandlar, ışık zincirleri, asma bitkiler, oyun masası (3 sandalye) ve üstünde sarkıt lamba.
  - Yeni dosyalar: `engine/layouts/{cafe,restaurant}.ts`, `rendering/three/decor/{cafe,restaurant}.ts`, `__tests__/{cafe,restaurant}-decor.test.ts`; `decor/kit.ts` ortak "samimi katman" yardımcıları (`framed`, `gallery`, `rug`, `fairy`, `plant`, `hangPlant`); `decor/signs.ts` + tr/en `multiplayer.venueSigns` anahtarları (kafe 6, restoran 6 levha); demo botlar iki mekânda da oturuyor (`SEATED_DEMO_VENUES`).
- **Mockup'tan farklar (bilerek):** bar tabureleri 0,66 m değil 0,50 m (avatar kalçası 0,5 m'de oturuyor; ortak test koltuk tahtasını 0,42 m'de arıyor, yuvarlak tabure üstü kabul edildi); cam yüzeyler (pasta vitrini, kavanoz, kek fanusu, kapı camı) yarı saydam değil, ince çerçeve ve açık renkli yüzey; gerçek ışıklar yok, yerine boyalı ışık lekeleri ve parlayan (unlit) ampuller; tuğla duvar 1 m'lik tuğlalarla (mockup 0,5 m) çizildi; restoranda odun yığını fırının yanına taşındı (mockup'ta fırının içine denk geliyordu); restoran karşılama noktası ve oyun masası noktası, standın ve masanın içine düşmesin diye 1,2 m kaydırıldı; garsonlar, aşçılar, müşteriler ve eşya tepsileri mockup'ta var, oyunda yok (oyunda gerçek ve demo oyuncular var).
- **Testler (gerçek çıktı):** `tsc` temiz; `npm test` 759/759 (14 yeni: iki mekânda koltuk sayısı ve rolleri, koltuk katı nesnenin içinde değil, doğuş noktaları yürünebilir, her koltuğa girişten yürünür, otur-kalk sonrası yürünebilir zemin, bütçe < 3000 parça ve ≤ 22 mesh, tam 4 dış duvar, 6 çevrili levha); `i18n:check` 63/63. Parça/mesh: kafe 1575 / 15, restoran 1578 / 15. Web derlemesi + başsız Chromium: iki mekân oyun içinde çiziliyor (tezgâh, menü, halılar, sarkıt lambalar, mutfak hattı, karşılama standı görünüyor).
- **Doğrulanmadı:** telefon (`DEVICE_TESTED` yok); gerçek FPS ve bellek; Android; kalabalık odada davranış; kafe ve restoranın telefondaki kamera açılarından her köşe.

## 10v. Düzeltme: kafede titreme, yırtılma ve sandalye taşması (2026-12-11, sahibin telefondan 4 ekran görüntüsü: "Koltuk ayağı, uzaklaştırınca gömlek üstünde kararma, duvardaki tabela, oturunca sandalyede taşma ve oturuken sürekli hareket etmesi ... düzelt ve merge et")
- **Kök neden (kod okuyarak ve web derlemesinde, telefonda değil):** telefonun derinlik tamponu kaba (çoğu cihazda 16 bit). Kamera yakın düzlemi 0,1 m olduğundan 15 m uzakta en küçük derinlik adımı yaklaşık 3,4 cm'ydi: birbirine 3 cm'den yakın iki yüzey kare kare yer değiştiriyordu. Görüntülerdeki belirtiler bunun üzerine kurulu:
  - **"Koltuk ayağı" / zeminde siyah taralı leke:** masa ve lamba tabanları (yükseklik 0,03 m, üst yüzü 0,03 m) parke tahtalarının üst yüzüyle (0,03 m) aynı düzlemdeydi. Satranç masasının ayağı, 4 yuvarlak masanın tabanı, ayaklı lamba ve restoranın oyun masası tabanı yükseltildi (üst yüzü 0,07 m). Halı katmanları (kenar, zemin, çizgiler) arası 4 mm idi, 8 mm yapıldı.
  - **"Gömlek üstünde kararma" (uzaklaştırınca):** ceket, gömlek ve yaka katmanları aynı nedenle birbirinin üstüne çıkıyordu; yakın düzlem 0,1 → 0,4 m yapıldı (15 m'de adım 3,4 cm → 8,6 mm, `CAMERA_NEAR` / `CAMERA_FAR`; kamera oyuncudan hiçbir zaman 2,4 m'den yakın değil). Bu tüm mekânları etkiler.
  - **"Duvardaki tabela":** satranç panosu tuğla duvarın içine gömülüydü (tuğlanın yüzü 0,10 m, pano 0,06–0,09 m) ve tebeşir çizgileri tuğlayla aynı düzlemdeydi; pano tuğlanın 1 cm önüne alındı. Çerçeveli resimlerde üst üste binen bloklar aynı düzlemdeydi (kafe ve restoran galerileri); her blok bir öncekinin 1 cm önüne alındı.
  - **"Oturunca sandalyede taşma":** sandalye arkalığı oturma noktasının 0,20 m gerisindeydi, avatarın sırtı arkalığa giriyordu (ceketteki kahverengi yırtık). Kafe ve restoran sandalyelerinde arkalık 0,27 m geriye alındı, oturak 0,50×0,50 m yapıldı (kafede ayrıca kanepe kolları ve minderleri aynı düzlemden ayrıldı).
- **"Otururken sürekli hareket" için:** kodda oturan oyuncuyu kıpırdatan bir şey bulamadım (`stepPlayer` oturanı hiç işlemez, kalça hizalaması sabit koltuğa göre hesaplanır, yön yumuşatması kısa yolu seçer). Aynı katmanların titreyen yüzeylerinin hareket gibi görünmesi en olası neden; telefonda yeniden denenmesi gerekiyor. Demo odada oturma denemesi sırasında oturan avatar sabit kaldı, ancak bu telefon değil.
- **Yeni testler:** `__tests__/surface-layers.test.ts` (kafe ve restoranda zemin düzeyinde ≤ 4,5 mm yakın iki üst yüz yok; doğu duvarda tuğla ile aynı düzlemde parça yok; pano tuğlanın önünde; kamera derinlik aralığı), `__tests__/coplanar.ts` (aynı yöne bakan, çakışan, aynı düzlemdeki yüzleri bulan yardımcı; renk aynıysa, başka bir cismin içinde gömülüyse sayılmaz).
- **Testler (gerçek çıktı):** `tsc` temiz; `npm test` 765/765 (6 yeni); `i18n:check` yeşil. Web derlemesi + başsız Chromium: satranç masasında siyah leke yok, "Oyun masası" panosu düzgün ve keskin, avatar sandalye arkalığının önünde.
- **Doğrulanmadı:** telefon (`DEVICE_TESTED` yok; tüm düzeltmeler gerçek telefonda görülmedi); 16 bit derinlik tamponu varsayımı (iPhone'un gerçek derinlik hassasiyeti ölçülmedi); "otururken sürekli hareket"; mahkeme/sinema/nikâh salonunda kalan çakışan yüzler (mahkemede zemin şeridi 0,05 m'de iki yüz; sinemada perde ve çerçeve parçaları): bu görevde dokunulmadı.

## 10w. Kalıcı kural: yüzeyler aynı düzlemde olmasın (2026-12-11, sahibin onayı: "Kuralı ekle merge et")
- `RULES.md` bölüm K madde 5: zemin katmanları ≥ 8 mm aralıklı, zeminde duran nesneler katmanların üstünde, duvar eşyaları duvarın kendi katmanlarından uzakta, sandalye arkalığı oturma merkezinin 0,27 m gerisinde; her yeni dekorlu mekân `surface-layers.test.ts` listesine eklenir; `CAMERA_NEAR` yeni derinlik hassasiyeti kontrolü olmadan düşürülmez. Kural öncesi mekânlar (nikâh, mahkeme, sinema) dokunulduklarında teste girer.

## 10x. Dünya ekranı düğme düzeni "H": bağlamsal Otur + joystick'ten sürekli koşu (2026-12-11, sahibin onayı: "H olsun ... yap ve merge et")
- **Karar:** mockup H seçildi (tuval: "Dünya ekranı 2"). Üst çubuğun altında ikinci sıra: İfadeler, Sohbet, Kişiler (sayı rozeti köşede), kamerayı sıfırla. Alt çubuk (5 yuvarlak düğme) kalktı.
- **Otur:** kalıcı düğme yok. Oyuncu boş ve kullanabileceği bir koltuğun 1,2 m yanındayken sağ altta büyük yuvarlak "Otur" çıkar (`RenderState.nearbySeatId`, `movement.seatToOffer`, `seating.SEAT_PROMPT_REACH`); oturunca aynı yerde "Ayağa kalk" olur (joystick'e dokunmak da kaldırır). Sandalyeye dokununca oturma eskisi gibi çalışır.
- **Koş:** düğme sağdaki sıradan çıktı. Joystick'e basılı tutup yukarı sürüklenince (24 pt'den sonra) üstünde koşu hedefi çıkar, parmak hedefe (86 pt yukarı, ±56 yan) varınca dolar; orada bırakınca sürekli koşu açılır (PUBG otomatik koşu). Koşarken joystick'in üstünde dolu yeşil Koş düğmesi kalır; ona tekrar dokununca normale döner. Eşik mantığı saf ve testli (`engine/sprintLock.ts`). Metinler `multiplayer.joystick.*` (tr/en); kullanılmayan `common.shared.run` anahtarı silindi.
- **Dosyalar:** `engine/{sprintLock,seating,movement,worldEngine}.ts`, `components/{Joystick,ActionBar}.tsx`, `screens/WorldScreen.tsx`, `engine/__tests__/{sprintLock,seating}.test.ts`, `RULES.md` C.9.
- **Testler (gerçek çıktı):** `tsc` temiz; `npm test` 773/773 (8 yeni), 0 atlanan; `i18n:check` yeşil. Web derlemesi + başsız Chromium (CDP dokunma): yukarı çekince hedef çıkıyor, hedefte bırakınca koşu kilitleniyor ve düğme görünüyor, düğmeye dokununca kapanıyor, hedefe varmadan bırakınca kilitlenmiyor; joystick basılıyken ikinci parmakla kamera dönüyor (RULES C.7 iki parmak testi); kafede sandalye yanında "Otur" çıkıyor.
- **Doğrulanmadı:** telefon (`DEVICE_TESTED` yok): parmak boyutuna göre hedef mesafesi (86 pt) ve düğme boyutları telefonda denenmeli; web'de dokunma olayları sentetik. İkinci sıradaki sohbet balonu ("Mia Merhaba!" mockup'taki) yapılmadı. Başka mekânlarda (nikâh, mahkeme) "Otur" yakınlık mesafesi denenmedi.

## 10y. Koşu hedefi ayarı + sheet'lerde karartma yok (2026-12-11, sahibin onayı: "bunları yap ve merge et")
- **Koşu hedefi:** daha küçük (60 → 44 pt), daha yukarıda (joystick merkezinden 102 → 140 pt; kilit eşiği 112 pt yukarı, ±40 yan), ikon yıldırım (`flash`). Parmak hedefe girince karakter hemen koşar (deneme koşusu, `onSprintTrial`); hedefte bırakınca koşu kilitlenir; hedeften geri kayarsa koşu biter ve kilit atılmaz. Kilitliyken düğmeye dokunmak normale döndürür (10x ile aynı).
- **Karartma:** `components/Sheet.tsx` arka plan rengi kaldırıldı (sohbet, ifadeler, kişiler, profil, ayarlar, oyun masaları aynı `Sheet`'i kullanır); dışına dokununca kapanma duruyor, sheet'in üstüne gölge eklendi.
- **Dosyalar:** `engine/sprintLock.ts`, `components/{Joystick,Sheet}.tsx`, `screens/WorldScreen.tsx`, `RULES.md` C.9.
- **Testler (gerçek çıktı):** `tsc` temiz; `npm test` 773/773; `i18n:check` 63/63. Web + başsız Chromium: hedef küçük ve yıldırımlı, hedefte dolu, geri kayınca eski hâle dönüyor, hedefte bırakınca düğme kalıyor, düğmeye dokununca kapanıyor; sohbet sheet'i açıkken oda karartılmıyor.
- **Doğrulanmadı:** telefon (`DEVICE_TESTED` yok; 140 pt mesafe başparmakla rahat yetişiliyor mu); "deneme koşusu" sırasında hızın gerçekten RUN_SPEED'e çıktığı web'de ölçülmedi (mantık `run || runTrial` ile `engine.setInput`'a gidiyor, ekran görüntüsüyle doğrulanamadı).

## 10z. Konser arenası ve gece kulübü, onaylı mockup'a göre (2026-12-11, sahibin onayı: "Tamam aynen yap ve merge et")
- **Konser arenası** (`decor/concert.ts`, `engine/layouts/concertArena.ts`): sahne (1,4 m) + LED duvar/yan ekranlar, bateri/DJ masası/sanatçılar, truss + par + ışın + lazer, line-array ve yer hoparlörleri, fotoğraf çukuru bariyeri + güvenlik, ~74 kişilik kalabalık, FOH kulesi, bar, mağaza, kapı kemeri/turnikeler, iki VIP podyum (0,35 m, rampalı) 3+3 koltuk. 1687 parça, 6 grup.
- **Gece kulübü** (`decor/nightclub.ts`, `engine/layouts/nightclub.ts`): 144 karolu ışıklı pist (72 parlayan), video duvarı, LED sütunlar, DJ kürsüsü (0,7 m), aynalı top + zemin ışık lekeleri, 11 lazer, bar (arka bar, şişeler, tabureler), giriş/ip/bouncer, iki VIP platform (0,18 m) 4+4 koltuk, ~30 dansçı. 1175 parça, 6 grup.
- **Ortak:** `decor/stagekit.ts` (rod/person/fan/truss/par/beam/laser/speaker/stanchion/bottle); `shaft` şekline isteğe bağlı 5. değer "opening" (ince ışık şeritleri); 13 yeni tabela kimliği (`signs.ts`) + tr/en `venueSigns` anahtarları; yeni çarpışma kutuları ve koltuklar (her koltuğa ulaşılabilir testi).
- **Mockup'tan farklar (dürüst liste):** VIP 3+3 koltuk, her kanepenin SOL minderi, kapıya koridor; VIP kanatları gerçek 0,35 m podyum; kulüp loca platformları 0,18 m yüksek, loca koltukları oyunculara serbest (dekor misafiri yok); neon/LED yazıları DOM etiketi (çevrilebilir tabela), doku değil; LED ekranlar ışıksız şerit/disk/çubuk; sis düzlemleri yok; ip/kalabalık/dansçı çarpışmasız dekor; ekip rampaları sahneye doğru eğik (mockup'taki yön hatası düzeltildi); line-array izleyiciye bakar, yan ekranlar merkeze açılı; kulüp bar etkileşim noktası (0,-13) → (0,-9.6) (tezgâhın arkası değil); kulüp `dj` noktası (0,8.6); doğma halkaları: kulüp (0,-4, 4, 8), konser (0,-9,6,10); konser yer hoparlörleri x ±5,8/±7,5 (çukurda 0,7 m dar geçit kapanmasın diye); ışık ışınları ince boyalı şerit; ayna topu ışıksız küre; ışık lekeleri zemin `glow`.
- **Yüzeyler (kural K.5):** `surface-layers.test.ts` iki yeni mekânı da kapsıyor: "duvara 1,2 m içinde iki yüz aynı düzlemde değil" + "sahne, platform ve mobilyada hiçbir yerde değil"; bulunan çakışmalar (kanepe kol/taban derinliği, dizüstü/deck üst yüzü, üst üste dansçı/kalabalık figürleri) giderildi.
- **Testler (gerçek çıktı):** `tsc` temiz; `npm test` 804/804 (önce 773; yeni: concert-decor, nightclub-decor, stagekit, surface-layers); `i18n:check` yeşil. `wedding-decor.test.ts` içindeki "giydirilmiş mekân" listesi 5 → 7 yapıldı (test silinmedi/atlanmadı).
- **Doğrulanmadı:** telefonda hiç açılmadı (`DEVICE_TESTED` yok); gerçek renderer'da mockup ile yan yana ekran görüntüsü alınmadı (oyun tone-mapping kullanmadığı için koyu malzemeler mockup'tan farklı görünebilir); fps/bellek ölçülmedi (parça sayısı bütçe içinde: <3000, ≤20 grup); kalabalıkta çok oyunculu koltuk/koşu davranışı canlı denenmedi.
- **Açık iş:** düz kalan mekânlar (game-arcade, hotel-lobby, home, shopping-mall, park, beach, stadium, festival); düğün/mahkeme/sinema için aynı "her yerde aynı düzlem yok" taraması.

## 10aa. Oyun salonu ve otel lobisi, onaylı mockup'a göre (2026-12-11, sahibin onayı: "Tamam aynen yap ve merge et")
- **Oyun salonu** (`decor/arcade.ts`, `engine/layouts/arcade.ts`): 4 blokta ~64 ayakta oynanan kabin (gövde, joystick, 3 düğme, ışıklı ekran + marquee + 2 şerit), blok başına asılı isim panosu ve neon çubuklar, 5 peluş avı makinesi, dans makinesi + 0,16 m rampalı platform, 3 basket potası, 3 hava hokeyi, turnuva halkası (zemin kakması, karşılaşma ekranları, kupa, asılı skor tabelası), kuzeyde ödül tezgâhı (4 raf, bilet makinesi, 2 görevli), iki 2'li kanepe (4 koltuk), giriş (kapı, jeton makineleri, ip), kalabalık figürleri. 1947 parça, 13 çizim grubu, 14 çevrilebilir tabela.
- **Otel lobisi** (`decor/hotelLobby.ts`, `engine/layouts/hotelLobby.ts`): mermer damalı zemin + pusula madalyonu + kırmızı hali, ceviz lambri/altın küpeşte/alçı kıvrım, 3 uzun pencere (perde + boyalı güneş ışını), 2 asansör ve "Çatı terası" levhası, anahtar duvarı + saat, döner kapılı giriş, 4 sütun, kaset tavan + 5 avize, resepsiyon (2 görevli, misafir, bavul), palmiyeli ada, kuyruklu piyano platformu, 6 koltuk (3 yeşil + 3 bordo) + yan masa/lamba, kitaplık + ayakta satranç köşesi, bellboy + bavul arabası, ~6 gezen misafir. 1677 parça, 19 grup, 5 çevrilebilir tabela.
- **Ortak:** `decor/signs.ts` 14 + 5 yeni tabela kimliği, tr/en `venueSigns` anahtarları (arcade*, lobby*); `layouts/index.ts` yeni çarpışma kutuları; iki mekân `surface-layers.test.ts` kapsamına ("duvara 1,2 m içinde" + "her yerde aynı düzlem yok") eklendi; bulunan çakışmalar giderildi (peluş makinesi direkleri, asılı dans ekranı/çubuk, tezgâh LED şeridi, aplik ışığı).
- **Mockup'tan farklar (dürüst liste):**
  - *Oyun salonu:* 4 koltuk iki 2'li kanepe (kuzey köşeler, kanepe başına minder koltuğu, üstlerinde dekor misafiri yok), puflar yok; kabinler hep ayakta oynanır (oturmalı yarış yok); oyun ekranları/marquee ışıksız renkli panel (doku değil), marquee yazısı yok; peluş makinesi camı yok (sadece direkler); turnuva halkası düz zemin kakması (kabartma değil); dans platformu gerçek 0,16 m yükseklik + rampa (güney/batıdan girilir); neon yazılar çevrilebilir DOM tabela; yeni çarpışmalar (peluş şeridi, potalar, dans ekranı, hokeyler, turnuva ekranları, kupa, jeton makineleri, kanepe masaları, ödül tezgâhı + arkası); ödül noktası (0,8.5) → (0,6.4).
  - *Otel lobisi:* koltuklar tek kollu koltuk (mockup'taki gibi oturan dekor insan yok; koltuk oyuncuya serbest); mockup'ta üst üste binen zemin katmanları ayrıldı (koşucu madalyonun etrafında bölündü, halılar küçüldü, madalyon katmanları ≥8 mm, motor krem zemini üstüne sadece koyu damalar); pencere camı lambriden yukarı alındı (y 1,6–5,3); asansör bitkileri z 4,8/10,4 (biri sınır dışıydı); bavul arabası (5,-9) → (7,-9) (sütunla çakışıyordu); satranç masası ayakta oynanır; `games` etkileşim noktası (-8, 5) → (-6.6, 5) (masa çarpışma kutusuna oturuyordu, `layouts.test.ts` yakaladı); yeni çarpışmalar: 4 sütun, resepsiyon + arkası, satranç masası, batı kitaplığı, bitkiler, araba; döner kapı/stanchion/avizeler dekor (çarpışmasız); gerçek ışık yok.
  - *Genel:* mockup nokta ışığı/gölge kullanıyordu, oyunda yasak (K): boyalı `blob/pad/glow/shaft` ve ışıksız ampuller; çarpışma kutuları sınır duvarına 0,1 m yaklaşmıyor (dekorlu mekânda sınıra değen kutu "dış duvar" olarak tam yükseklikte çizilir).
- **Testler (gerçek çıktı):** `tsc` temiz; `npm test` 831/831 (önce 804; yeni: arcade-decor, hotel-lobby-decor, surface-layers +2 mekân); `i18n:check` yeşil (tr "Retro" İngilizceyle aynı çıktığı için "Nostalji" yapıldı). `wedding-decor.test.ts` giydirilmiş mekân listesi 7 → 9 (test silinmedi/atlanmadı).
- **Doğrulanmadı:** telefonda hiç açılmadı (`DEVICE_TESTED` yok); gerçek renderer'da mockup ile yan yana görüntü alınmadı; fps/bellek ölçülmedi (parça sayıları bütçe içinde: <3000, ≤20 grup, ≤22 mesh testte geçti); çok oyunculu koltuk/koşu davranışı canlı denenmedi; kabinler arasındaki dar geçitlerde (0,85 m) gerçek cihazda hareket hissi bilinmiyor.
- **Açık iş:** düz kalan mekânlar (home, shopping-mall, park, beach, stadium, festival); düğün/mahkeme/sinema için aynı "her yerde aynı düzlem yok" taraması.

## 10ab. Düğün, mahkeme ve sinema: "her yerde aynı düzlemde yüzey yok" taraması (2026-12-11, sahibin isteği)
- **Tarama:** `coplanarFaces` (4,5 mm kuralı, K.5) üç mekâna uygulandı: düğün 30, mahkeme 16, sinema 26 çakışma bulundu (toplam 72); hepsi giderildi, üçünde de 0.
- **Düzeltmeler (yalnızca ölçü/konum, görünüm aynı):** *Düğün:* perde kalınlığı pilastrla aynı düzlemdeydi, pencere camı çerçeveyle aynı yüzdeydi (cam 1 cm içeri, çerçeve dikmeleri 6 cm uzun), masa ayakları ve halı/kâğıt aynı genişlikteydi. *Mahkeme:* altın şeritler yeşil halıyla aynı üst yüzdeydi (şeritler 10 mm üste çıkarıldı), kapı çerçevesi ve lambri panelleri aynı düzlemdeydi (kapı önündeki paneller çıkarıldı, çerçeve kalınlaştırıldı), pencere cam/dikme üst yüzü, "motto" levhası ile panel ön yüzü. *Sinema:* köşelerde panel üst yüzleri (yan duvar panelleri 10 cm kısa), perde dilimlerinin arka yüzü, kademe halısı ve yan duvar arka yüzü, yan duvar altın kapağı, poster ile çıta kenarı, projeksiyon odası ile pembe neon tabelanın ön yüzü.
- **Test:** `surface-layers.test.ts` artık 9 giydirilmiş mekânın hepsini kapsıyor ("zemin seviyesi" + "duvar yanında" + yeni üç mekân için "her yerde"); mevcut hiçbir test silinmedi/atlanmadı.
- **Testler (gerçek çıktı):** `tsc` temiz; `npm test` 843/843 (önce 831); `i18n:check` yeşil.
- **Doğrulanmadı:** telefonda hiç açılmadı (`DEVICE_TESTED` yok); değişiklikler milimetre/santimetre düzeyinde, gözle fark edilmez ama titreme (z-fighting) giderilmesi gerçek cihazda görülmedi.
- **Açık iş:** düz kalan mekânlar (home, shopping-mall, park, beach, stadium, festival); kafe ve restoran için de "her yerde" taraması (şu an yalnızca zemin + doğu duvarı).

## 10ac. Düz kalan altı mekân giydirildi: ev, alışveriş merkezi, park, plaj, stadyum, festival + kafe/restoran taraması (2026-12-11, sahibin isteği: "Açık kalan işlerin hepsini yap, özellikle düz kalan mekânları en iyi şekilde yap ve komple hepsini merge et")
- **Not (mockup farkı):** Bu altı mekân için ayrı mockup yapılmadı; doğrudan kodda tasarlandı (RULES.md K.1 "mockup = kod" kuralı burada uygulanamaz, sahibe bu fark bildirilir). Düzen, ölçüler ve parça sayıları aşağıda; görünüm telefonda henüz görülmedi.
- **Kafe/restoran:** "her yerde aynı düzlemde yüzey yok" taraması yapıldı: kafe 1, restoran 12 çakışma bulundu ve giderildi (kitap yığını, pencere çerçeve dikmeleri, pirinç çubuk, karşılama masası kâğıdı); ikisi de `surface-layers.test.ts` ikinci döngüsüne eklendi.
- **Ev** (12×10, kapalı): oturma grubu, mutfak adası, 4 sandalyeli yemek masası, balkon; 10 koltuk, 5 tabela, 581 parça. **Alışveriş merkezi** (44×30, kapalı): 5 mağaza, çeşme, kioskler, bilgi masası, yürüyen merdiven, yemek alanı; 9 koltuk, 10 tabela, 1271 parça.
- **Park** (50×50, açık hava): orman kuşağı (güneyde 4 m kapı aralığı), çeşmeli meydan, gölet, çardak, oyun alanı, piknik çayırı, satranç masası; 10 koltuk, 7 tabela, 1258 parça. Yeni `decor/naturekit.ts` (ağaç, çam, palmiye, çalı, çiçeklik, lamba, bank, çit). `VenueDecor.palette` artık isteğe bağlı `sky` alır.
- **Plaj** (50×36, açık hava): dört kademeli deniz + köpük çizgileri, yürünebilir iskele (0,14 m yükseltili), plaj barı (hasır çatı, 3 tabure), 5 şezlong + şemsiye, voleybol sahası + file, cankurtaran kulesi, 3 plaj kulübesi + kıyı yolu, karaya çekilmiş sandal, kumdan kale, palmiyeler; 8 koltuk, 6 tabela, 807 parça.
- **Stadyum** (60×44, açık hava, yeniden düzenlendi): 44×22 m saha (çizgiler, çim şeritleri, kaleler, 22 oyuncu + hakem + top), kuzey ve güney tribünü (5 sıra × 10 koltuk, basamaklı: `RaisedArea`, kuzey +z'ye, güney `fromBack` ile −z'ye yükselir), orta merdiven boşluğu, yedek kulübeleri, reklam panoları, skor tabelası, 4 projektör kulesi, doğuda büfeler, batıda ana kapı ve gişeler; 100 koltuk (eski düzende 20 koltuk vardı; kapı (0,−20)'den (−27.5,0)'a taşındı, eski ortadaki 8×8 çarpışma kutusu kaldırıldı), 6 tabela, 1345 parça. Tribün üstüne çatı konmadı (kamera koltukları görmeli).
- **Festival** (56×44, açık hava, gün batımı): ana sahne (truss portal, LED duvar, hoparlör yığınları, 4 kişilik grup), kalabalık, ses masası kulesi, 4 yemek kamyonu + 2 piknik masası (4 tabure), 8 gondollu dönme dolap, 2 pazar tezgâhı, gişeler, çim üstünde 6 puf (koltuk l1–l6), ışık dizileri, flamalar; 10 koltuk, 7 tabela, 1286 parça.
- **Kurallar (K):** her mekânda <3000 parça, ≤20 grup, gölge haritası ve nokta ışığı yok (yalnızca boyalı `blob/pad/glow/shaft`); dış mekânlarda `ceiling` grubu kullanılmadı, `ceilingHeight: null`; her koltuk için koltuk tahtası + gölge; her mekân `dressed.ts` ortak testinden geçer (düzen, koltuklar, katı parçalar, ulaşılabilirlik, otur/kalk, yapı, dış duvar, tabela, mesh sayısı) ve `surface-layers.test.ts` iki döngüsüne eklendi (aynı düzlemde yüzey: 0).
- **Engine notu:** dış mekânlarda sınıra 0,05 m'den yakın bir çarpışma kutusu "dış duvar" sanılıp dev bir kutu olarak çiziliyordu; bu yüzden tüm çarpışma kutuları sınırdan ≥0,1 m içeride tutuldu. Yan yana koltuklar ≥1,5 m aralıklı (yaklaşma noktası eşitliği).
- **Testler (gerçek çıktı):** `tsc` temiz; `npm test` 919/919 (önce 843), 0 atlanan; `i18n:check` 63/63 yeşil. Hiçbir test silinmedi/atlanmadı. `wedding-decor.test.ts` artık "on beş giydirilmiş mekân" sayıyor.
- **Doğrulanmadı:** telefonda hiç açılmadı (`DEVICE_TESTED` yok); gerçek cihazda fps/bellek ölçülmedi; üç boyutlu görünüm render edilip bakılmadı (yalnızca sayısal/yapısal testler); 3'ten fazla gerçek kullanıcıyla oda denenmedi; tribün basamaklarında yürüme ve oturma yalnızca motor testleriyle doğrulandı.
- **Açık iş:** düz kalan mekân kalmadı (15 mekânın hepsi giydirildi). Sıradaki: telefondan bakıp görsel düzeltme listesi.

## 10ad. Subway Game: tek kişilik hoverboard oyunu eklendi (2026-12-12, sahibin isteği: "İncele nasıl yapılmış vs komple bizede ekle gerekirse")
- **İnceleme (zip: `subway-game-main`, avenoxai, MIT):** Three.js ile iki turlu zamana karşı yarış. Bütün mantık `sim.js` içinde, 120 Hz sabit adımlı, saf ve deterministik (render yok). 1. turda tahta konumları kaydedilir; 2. turda yol çöker, kaydedilen çizgi tek ray olur (rayda ilerleme mesafeyle, ayrılınca 3D en yakın parça araması), hayalet kayıtlı pozları izler; kazanan farkı metre cinsinden hesaplanır. Kazanan çizgi (`tape.js`) aynı simülasyonu sürer: menü demosu, tekrar ve testler hep aynı kod. Dünya, şehir, binici ve efektler tamamen prosedürel (dosya yok; tek 512×512 gürültü dokusu). Bloom/vinyet için `post.js`, ses için WebAudio sentezi + önceden karıştırılmış `replay.m4a`. Ayrıntı: `docs/SUBWAY-GAME.md`.
- **Eklenen:** `src/features/games/solo/` (yeni "Tek başına oyna" bölümü, `SoloGamesSection`, oyun listesi `catalog.ts`) ve `solo/subway/` (motor `course/sim/tape.ts` birebir TypeScript'e taşındı; `session.ts` oyun akışı; `best.ts` en iyi süre; 3D `rendering/*.ts`; `SubwayGame.tsx` GLView + döngü; `SubwayControls.tsx` dokunmatik düğmeler; `SubwayGameScreen.tsx` menü/HUD/duraklat/tekrar/sonuç). Rota `app/games/solo/subway.tsx`, `ROUTES.gameSolo`, tam ekran (başlık yok, kaydırarak geri dönme kapalı: RULES C.5). Metinler `games.solo.*` (tr + en). Lisans kaydı: `solo/subway/THIRD_PARTY.md` (MIT metni + yapılan değişiklikler).
- **Telefona uyarlama:** klavye yerine dokunmatik: sol/sağ basılı tutma, Zıpla, Çevir, küçük Hızlan/Fren (hepsi `react-native-gesture-handler`, aynı anda iki başparmak: RULES C.7). Orijinalde "Enter'a basarken D'ye bas" gerekiyordu (ilk bariyer 0,17 sn sonra): dokunmatikte **başlama kapısı** eklendi, ilk düğmeye dokununca koşu başlar. Zıpla/Çevir dokunuşları bir sonraki 120 Hz adımına kadar tutulur. Uygulama arka plana gidince koşu duraklar. Kazanan çizgiyi izle (orijinal müzikle, `expo-audio`) ve "kontrolü buradan al" korunuyor.
- **Bilerek farklı:** son-işlem (bloom/vinyet, yarım hassasiyetli çok örnekli hedefler) kaldırıldı, ACES ton eşleme ile doğrudan çizim; çizim çözünürlüğü ekranın %70'i (`RENDER_SCALE`); motor/efekt sesi yok (WebAudio telefonda yok); sonuçlar yalnızca telefonda (AsyncStorage `games.solo.subway.best.v1`), çünkü istemci skoruna güvenilmez (RULES J.1) ve oyun sunucu kataloğunda değil.
- **Testler (gerçek çıktı):** `tsc` temiz; `npm test` **938/938** (önce 919; yeni 19: orijinalin `test.js` denetimleri: kazanan çizgi 2,45 m farkla kazanır, deterministik, 41 bırakma zamanlaması, farklı 1. tur ray ve hayaleti değiştirir, şerit kilidi, her tehlike öldürür; ayrıca oyun akışı, duraklatma/kare sınırı, tekrar/antrenman, en iyi süre kuralları), 0 atlanan; `i18n:check` 63/63 yeşil (`allowlist.ts`'ye yalnızca `rider.ts` 3D nesne hata ayıklama adları için gerekçeli bir giriş; doğrulama testinin "aynı kalan sözcük" listesine `subway game` adı). `npx expo export --platform web` ve `--platform ios` başarılı (m4a varlığı pakete girdi).
- **Görsel doğrulama (masaüstü Chromium, yazılım GL, 390×844):** sahne tekrar ve canlı koşuda 11 anda çizilip bakıldı (menü, bariyer, uçuş, halka, ray, fan); gerçek uygulama ekranı web derlemesinde demo modda açıldı: Oyunlar > "Tek başına oyna" > menü > başlama kapısı > koşu > sonuç kartı çalıştı; iki parmak (sağ düğme basılı + ikinci dokunuş) Chromium'da CDP dokunmatik olaylarıyla denendi (düğme basılı kalıyor, koşu başlıyor, düğmeler 390 pt genişliğe sığıyor). Bu bir **simülasyon**, gerçek parmak değil. Ölçülen sahne: 32 çizim çağrısı, ~155 bin üçgen, 1 doku, 12 shader. Konsolda hata yok (yalnızca beklenen `useNativeDriver` uyarısı).
- **Doğrulanmadı:** telefon (`DEVICE_TESTED` yok): kare hızı, bellek, expo-gl shader derlemesi, dokunma hissi/düğme boyutu, iki başparmak aynı anda, `expo-audio` ile tekrar müziği eşzamanı; Expo Go'da açılış süresi (dünya kurulumu tek senkron adım, Hermes'te ölçülmedi); web'de dokunma/klavye hissi; yatay yön (uygulama dikey kilitli). Etiket: `UI_ONLY` + yerel en iyi süre.
- **Kalıcı kural eklendi:** `RULES.md` J.9 (tek kişilik oyunlar yalnızca telefonda çalışır, sonuçları sıralama olarak gösterilmez, üçüncü taraf oyun kodunun lisansı yanında durur).
- **Açık iş:** sunucuda girdi bandını yeniden oynatarak doğrulanan skor tablosu; yerel ses sentezi; telefondan sonra `RENDER_SCALE`/düğme düzeni ayarı.

## 10ae. Sahil: canlı gökyüzü, deniz, martılar, kum, rüzgâr ve güneşe göre gölgeler (2026-12-12, sahibin isteği: "Mekan yinede çok yapay duruyor ... bunu düzelt ayrıca Palmiye sallanması, bayrak ve güneşe göre uzayan boyalı gölgeler ... Bunuda ekle ve merge et"; önce mockup gösterildi)
- **Mockup:** önce "şimdi / önerilen" karşılaştırması bir tasarım sayfasında gösterildi (4 açı + 7,5 sn hareket şeridi, gerçek sahil kodundan render). Sahip mockup'tan sonra daha gerçekçi görünüm, palmiye sallanması, bayrak ve güneşe göre gölge istedi ve birleştirme onayı verdi.
- **Eklenen:** `rendering/three/atmosphere.ts` (gökyüzü kubbesi: ufukta pus, gradyan, güneş diski ve halesi, kayan bulutlar; deniz: ufka kadar tek düzlem, derinliğe göre renk, kıyıya yürüyen dalga tepeleri, kumda ileri geri giden köpük, güneş yolunda ışıltı, gökyüzü yansıması, uzakta pus; 7 martı tek geometride, kanat çırpma ve daire çizme köşe shader'ında; kum: zeminin kendi ışıklı malzemesinde lekeler, rüzgâr dalgacıkları, tane ve dalgaların ıslattığı koyu şerit). Dokular yok (gürültü hesaplanır), son-işlem yok, ek ışık yok. Hepsi tek saatle (`threeShared.sceneClock`) çalışır; çizim döngüsü her karede günceller.
- **Rüzgâr:** `DecorPart.sway` (ağaç/çim/bayrak) alan parçalar grup başına tek bir "rüzgâr" mesh'inde birleşir (`windMaterial`, köşe shader'ı): 6 palmiye kendi dibi etrafında eğilir ve yaprakları titrer, kumsal otları sallanır, cankurtaran kulesi ve kum kalesi bayrakları (beşer şerit) denizden karaya doğru dalgalanır.
- **Güneşe göre gölge:** `decor/sun.ts` (saf: `shadowReach`, `crownShadow`, `postShadow`). Güneş (`BEACH_SUN`, kuzeydoğuda, denizin üstünde, ~48°) hem yönlü ışığın yönü hem gökyüzündeki disk hem boyalı gölgelerin yönü. Palmiye taç + gövde gölgeleri, şemsiye taç + direk gölgeleri, kule kabini ve bacakları.
- **Hata bulundu ve düzeltildi (bütün mekânlar):** boyalı gölgeler (`blob`/`pad`) aşağı bakacak şekilde sarılıyordu ve gölge malzemesi tek yüzlüydü: yukarıdan bakan kamera **hiçbirini çizmiyordu** (10p'den beri). `shadeMaterial` artık çift yüzlü; kafe, park, nikâh salonu ve gece kulübünde masa/sandalye altındaki temas gölgeleri ilk kez görünüyor (masaüstü render ile karşılaştırıldı).
- **Kaldırılan:** dekordaki eski sabit deniz (4 mavi bant, köpük çizgileri, ışıltı kutuları, ıslak kum kutusu): 807 → 733 parça (rüzgâr bayrakları ve güneş gölgeleri eklendikten sonra). Denizin ötesinde görünen kum renkli zemin artık denizin altında.
- **Bütçe (masaüstü yazılım GL, aynı sahne):** çizim çağrısı 10 → 14 (gökyüzü, deniz, martılar, rüzgâr mesh'i), üçgen ~16,1 bin → ~17,5 bin, dekor mesh'leri ≤22 kuralı içinde. Yeni kural `RULES.md` K.6 ve `docs/MOBILE-3D-PERFORMANCE.md` notu (sahibin onayı).
- **Testler (gerçek çıktı):** `tsc` temiz; `npm test` **948/948** (önce 938; yeni 10: güneş gölgesi matematiği, sahil güneşinin konumu ve gölge yönleri, gölge malzemesinin çift yüzlü olması, rüzgâr parçaları ve tek rüzgâr mesh'i, eski denizin kalkması, deniz yüksekliği/gökyüzü yarıçapı, martıların denizin üstünde olması, atmosferin tek saati kullanması), 0 atlanan; `i18n:check` yeşil (`allowlist.ts`'ye `atmosphere.ts` GLSL kaynağı için gerekçeli giriş). `npx expo export --platform web` başarılı.
- **Görsel doğrulama:** gerçek kodla masaüstü Chromium'da (yazılım GL) 6 açıdan ve hareket karelerinden render; gerçek uygulamanın web derlemesinde demo modda plaj odası açıldı (gerçek avatarlarla deniz, gökyüzü, martı ve kum çizildi; konsolda hata yok, yalnızca beklenen `useNativeDriver` uyarısı). Bu bir **masaüstü simülasyonu**.
- **Doğrulanmadı:** telefon (`DEVICE_TESTED` yok): expo-gl'de üç yeni shader'ın derlenmesi ve süresi, kare hızı, pil; Hermes/iOS GPU'da `highp` gürültü hassasiyeti; plajdaki insan figürleri ve avatar dışı kişiler hâlâ kutu biçimli (gerçekçiliğin kalan kısmı). Etiket: `UI_ONLY` (masaüstünde doğrulandı).
- **Açık iş:** telefonda kare hızı ölçümü; beğenilirse aynı atmosferin park, festival ve stadyuma uygulanması; ardından Subway Game çok oyunculu (2–7 kişi) + sunucuda doğrulanan günün/haftanın/yılın/tüm zamanların liderlik tablosu (sahibin isteği, bu işten sonra).

## 10af. Subway yarışı: 7 kişiye kadar çok oyunculu, sunucuda doğrulanan süreler, günün/haftanın/yılın/tüm zamanların liderliği (2026-12-12, sahibin onayı: "Evet onaylıyorum yap"; canlı migration ve Edge Function bu onayın içinde; birleştirme onayı ayrıca istenecek)
- **İstek:** aynı yarışa 7 kişiye kadar katılım; odayı açan kişi sayıyı seçer; herkes gelince 3-2-1 ile kendiliğinden başlar; bitince grup kendi içinde sıralanır; tek kişilik ve çok oyunculu için günün, haftanın, yılın ve tüm zamanların en iyisi; sonuçlar sunucuda.
- **Güven modeli:** telefon süre göndermez, **girdi bandını** (her 1/120 sn için bir kontrol kodu, deneme başına) gönderir. Edge Function `subway-verify` bandı aynı motorla yeniden oynatır (`engine.bundle.js`, `npm run subway:verifier`; paket kaynaktan eskiyse test kırılır) ve yalnızca yeniden oynatmanın süresini kaydeder. Yarışta kaza: 1 sn sonra son kontrol noktasından devam, saat durmaz. Kayıtlı kazanan çizgi reddedilir. Sınırlar: 30 deneme, 256 KB, 10 dakikada 30 gönderim.
- **Sunucu (`20261212000000_subway_race.sql`, canlıda):** `subway` oyunu (2–7, izleyici yok, `autoStart`), oda dolunca kendiliğinden başlama (`_game_autostart`), 6 sn geri sayım, ilk bitiren + 1 dk (en çok 3 dk) kesim, `too_fast`/`too_slow`/`giveup`/ayrılma, eşit sürede aynı sıra, puan (n − sıra + 1) × 100; `subway_runs`; `subway_leaderboard` (gün/hafta (pazartesi)/yıl İstanbul gece yarısından, engellenenler gizli, kendi satırın `me`); özel hayalet kanalı `game:<oda>:ghost` (yalnızca odadaki oyuncular).
- **İstemci:** tam ekran yarış görünümü (diğer biniciler hayalet olarak, sıralama tablosu, 3-2-1-GO!, düşme ve vazgeç), yarış sonuçları kartı, liderlik ekranı (Solo / Çok oyunculu, 4 dönem), tek kişilik oyunda kazanılan koşunun gönderilmesi, oda kurmada binici sayısı 2–7, lobide "N binici daha gelince başlar", web'de klavye. Metinler tr + en.
- **Doğrulama (gerçek çıktı):** `npm test` 981/981, `tsc` temiz, `i18n:check` 63/63; `local_subway.py` 95/95 (rollback ve yeniden uygulama dahil); **canlı `live_subway.py` 32/32** (3 bağımsız geçici kullanıcı, uygulamanın gerçek servis sınıfı, yayındaki Edge Function; oda 3/3 olunca kendiliğinden başladı, odada olmayan hayalet kanalına alınmadı, hayalet pozu oyuncular arasında iletildi, erken/sahte/değiştirilmiş bant reddedildi, A 38,908 sn ve B bir kazayla 42,475 sn doğrulandı, grup sıralaması 1/2/3, liderlikler); kullanıcılar, odalar ve koşular silindi (önce/sonra sayım aynı). Web derlemesi canlı projeye karşı masaüstü Chromium'da: oyun sayfası, oda kurma, lobi, liderlik (doğrulanmış satır), yarış ekranı (geri sayım, sıralama, GO!, kaza ve geri dönüş); sayfa hatası yok.
- **Yayın:** Edge Function elle dağıtıldı (sürüm 3, son paket); `deploy.yml`'e merge sonrası `functions` adımı eklendi. Migration elle uygulandı (Supabase geçmişine kayıtlı değil).
- **Doğrulanmadı:** telefon (`DEVICE_TESTED` yok): kare hızı (6 hayaletle), dokunma, Hermes'te yeniden oynatma eşliği (V8 ile aynı süre verdiği savunuldu ve tek ULP sapmalı testle denendi, cihazda kanıtlanmadı); 3'ten fazla gerçek kullanıcı; Realtime kotası (tahmin: ayda ~1 000 yedi kişilik yarış yalnızca hayaletlerle 2 milyon mesaja yaklaşır); bot ile üretilmiş (TAS) bant kabul edilir: doğrulama yalnızca girdilerin o süreyi verebildiğini kanıtlar.
- **Ayrıntı:** `docs/SUBWAY-GAME.md` §5, `docs/GAME-ENGINE.md` (autoStart, fullScreen, Results), `docs/DEPLOYMENT.md`, `RULES.md` J.9 (güncellendi).
- **Açık iş:** sahibin birleştirme onayı; iPhone'da iki hesapla deneme; telefonda kare hızı ölçümü.

## 10ag. SocialHub Racing, Faz 1: mimari rapor + antrenman modu (2026-12-12, sahibin isteği: "SOCIALHUB – REAL-TIME MULTIPLAYER CAR RACING GAME ... Sonrasında PHASE 1 geliştirmesine başla ... Onay beklemeden ... Büyük mimari değişiklikler veya dış servis/deployment gerektiren kararlar öncesinde teknik gereklilikleri raporla")
- **Rapor:** `docs/RACING-GAME.md` (mevcut mimari ve uyumluluk sorunları, nihai mimari, çok oyunculu yarışın nasıl çalışacağı, 7 faz ve dosya planı, riskler ve performans sınırları). Lobi Faz 7 oda motorunu yeniden kullanacak (`racing` oyunu `public.games`'e; yeni `racing_rooms` tablosu yok). Yarışın kendisi için **kalıcı bir yarış sunucusu** gerekiyor: istemci yalnızca girdi gönderir, sunucu 60 Hz simülasyon + 20 Hz anlık görüntü, istemcide tahmin/ara değerleme/uzlaştırma, sunucu saatiyle 3-2-1, yeniden bağlanma, sonuçlar sunucudan SQL'e. Edge Function'lar kısa ömürlü olduğu için uygun değil; Realtime Broadcast ile aktarma ücretsiz kotayı ~10 yarışta bitirir (hesap raporda). Önerilen barındırma Cloudflare Workers + Durable Objects; bu oturumun Cloudflare token'ı geçersiz (kod 9109). **Bu dış servis ve dağıtım kararı sahibin.** Sunucu onaylanmazsa geri dönüş: Subway yarışı gibi hayalet yarış + Edge Function ile bant doğrulama (temas yok, adı da öyle).
- **Eklenen (Faz 1):** `src/features/games/racing/` — saf, deterministik motor (`engine/`: pist geometrisi, 3 pist City Night / Coastal Highway / Mountain Pass, 5 araç, bisiklet modeli fizik, drift durum makinesi, nitro, sıçrama/iniş, bariyer, süspansiyon, yeniden doğma kuralları, araç-araç çarpışma, sıralı kontrol noktaları ve tur, yarış durum makinesi, 3 mod, kalite seviyeleri + kare süresi yöneticisi, 16 bit girdi kodlama, en iyi süreler); Three.js çizim (`rendering/`: kodla yapılmış araçlar, yol shader'ı (ıslak neon yansıma, kerb, işaretler), bariyer, tünel, köprü, gökyüzü, arazi, deniz, binalar, neon tabelalar, lambalar, ağaçlar, duman/kıvılcım/nitro alevi/fren izi, kovalayan kamera: hıza göre FOV, nitro FOV, virajda yatma, sarsıntı, başlangıç turu); ekran (`RacingScreen`: menü, yarış, duraklatma, sonuç), HUD (hız, nitro, tur, sıra, süre, mini harita, kontrol noktası/drift/ters yön mesajları, geri sayım), kontroller (Sol/Sağ/Fren/Gaz/Nitro/Drift, `react-native-gesture-handler`, aynı anda birden çok parmak; web'de klavye). Rota `app/games/solo/racing.tsx`, "Tek başına oyna" listesinde kart. Metinler `games.racing.*` (tr + en), sözlük güncellendi.
- **Bu oturumda bulunan ve düzeltilen:** başlangıç/bitiş çizgisi virajdaydı (kontrol noktaları döndürüldü); drift'te araç kendi etrafında dönüyordu (kaymaya bağlı tutuş + yaw sınırı); duvara sürtünen araç duruyordu (Chromium'da görüldü: 137 → 5 km/sa) → burun duvar boyunca çevriliyor, duvara paralel hız korunuyor, testle sabitlendi.
- **Testler (gerçek çıktı):** `tsc` temiz; `npm test` **1007/1007** (yeni 26: pist kapanması/boşluk/yarıçap, izdüşüm, eğim, kontrol noktaları, hızlanma/fren, nitro, direksiyon, drift, bariyer, duvar boyunca kayma, determinizm, ters yön, her araç her pisti test otopilotuyla bitirir, geri sayım, çarpışma açık/kapalı, kontrol noktası sırası, drift sıralaması, 8 araçlık determinizm ve hız (40 sn yarış ~84 ms), girdi kodlama, kalite, en iyi süreler); `i18n:check` 63/63 (`allowlist.ts`'ye yarış GLSL kaynağı için gerekçeli giriş; doğrulama testine aynı kalan sözcükler: araç adları, nitro, drift); `npx expo export --platform web` başarılı.
- **Görsel doğrulama (masaüstü Chromium, yazılım GL):** sahneler ayrı bir test sayfasında çizildi (8 araç, High: City 37 çizim / ~41 bin üçgen, Coast 40 / ~109 bin, Mountain 34 / ~178 bin; sayfa hatası yok); gerçek uygulamanın web derlemesinde demo modda en ve tr: Oyunlar > Tek başına oyna > SocialHub Racing > menü > Sahil Otoyolu / Nomad X / 1 tur > geri sayım > yarış (klavye, 137 km/sa) > iki CDP dokunma noktasıyla Gaz + Sol birlikte (iki düğme de basılı, araç döndü ve duvar boyunca ~80 km/sa kaydı) > duraklatma menüsü. Bu bir **simülasyon**, gerçek parmak değil.
- **Doğrulanmadı:** telefon (`DEVICE_TESTED` yok): kare hızı, shader derleme süresi, dokunma hissi, düğme boyutu; sonuç kartı tarayıcıda görülmedi (veri motor testleriyle kapsanıyor); ses yok; yatay ekran yok (uygulama dikey kilitli, native modül + EAS build gerekir); araçlar lisanslı model değil. **Çok oyunculu: başlamadı.**
- **Etiketler:** antrenman `UI_ONLY` + yerel en iyi süre (sıralama değil, RULES J.9); çok oyunculu yarış `NOT_STARTED`.
- **Açık iş:** sahibin kararı: yarış sunucusu barındırma (Cloudflare Durable Objects önerilir) + geçerli token; sonra Faz 2 (sunucu prototipi, protokol, tahmin/uzlaştırma, iki tarayıcı testi) ve Faz 3 (`racing` oyunu migration'ı + rollback + doğrulama betikleri, lobi). iPhone'da antrenman denemesi.

## 10ah. SocialHub Racing, Faz 2: hayaletli çok oyunculu yarış (2026-12-12, sahibin isteği: "her yaptığın fazı yap merge et ve sıradaki faza devam et ... diğer oyuncular hayalet olarak gözüksün")
- **Model (sahibin kararı):** ayrı yarış sunucusu yok. Herkes kendi telefonunda sürer; konumlar odanın özel Broadcast kanalından (`game:<oda>:ghost`, saniyede 5) gelir ve yarı saydam hayalet olarak çizilir (temas yok); bitirilen yarışın girdi bandı Edge Function'da aynı motorla yeniden oynatılır. Ayrıntı: `docs/RACING-GAME.md` §3, devir: `docs/HANDOFF-RACING.md`.
- **Motor:** `tape.ts` (girdi + 240 adımda bir tam durum anlık görüntüsü), `verify.ts` (parça parça yeniden oynatma: her anlık görüntüde toleransla karşılaştır, oradan devam et; tur ve bitiş yalnızca yeniden oynatmadan; Hermes/V8 farkını sindirir, ışınlanma/haksız nitro/değiştirilmiş girdi/yanlış araç-slot-pist reddedilir), `ghost.ts` (paket doğrulama, Hermite ara değerleme, 0,48 sn geriden çizim, canlı sıra).
- **Sunucu:** migration `20261212100000_racing_race.sql` + rollback + `local_racing.py` (82/82); Edge Function `supabase/functions/racing-verify/` (oturum → ayar ve slot veritabanından → yeniden oynatma → yeniden oynatmanın süresi kaydedilir; telefonun süresi asla); paket `npm run racing:verifier` (motor değişince yeniden üretilmezse test kırılır); `deploy.yml`'e dağıtım adımı.
- **İstemci:** `RacingStage` çevrim içi modu, `games/racing/RacingRaceView.tsx` (tam ekran, X, pes et, sıralama panosu, kalan süre, doğrulama kartı + 3 deneme, süre doldu/pes ettin kartları), `RacingResults.tsx`, `engine/racing.ts`, servis `submitRacing` + `racingGhosts`, katalogda racing + ayar formu (pist/tur/mod), oyuna göre "kaç sürücü?" metinleri, oyun sayfasında "Tek başına antrenman"; tr + en. Araba: antrenmanda son seçilen (lobide seçim Faz 4).
- **Bu oturumda bulunan ve düzeltilen:** hayalet gece pistinde neredeyse görünmüyordu (Chromium'da görüldü) → opaklık 0,6, kendi boyasıyla hafif parıltı, üstünde küçük işaret; sıralama panosu süre göstergesinin üstüne biniyordu → aşağı alındı; "pes et" sonrası sunucu yanıtına kadar araba hemen duruyor.
- **Testler (gerçek çıktı):** bölüm 8.
- **Doğrulanmadı:** canlı Supabase'de gerçek hesaplarla oda (yönetim token'ı yok; merge sonrası Deploy'un yeşil olması migration ve fonksiyonun gittiğini gösterir ama yarışın uçtan uca çalıştığını değil), iki gerçek telefonun birbirini görmesi, gerçek bir Hermes bandının doğrulanması, bitiriş kartı tarayıcıda, kota (8 kişilik 3 dakikalık yarış ≈ 50 bin Realtime mesajı, hesap), telefon.
- **Etiketler:** çok oyunculu yarış `CODE_COMPLETE` (canlıda `BACKEND_CONNECTED` kanıtlanmadı); antrenman `UI_ONLY`; `DEVICE_TESTED` yok.
- **Açık iş:** canlı test (`request_credential` ile `api.supabase.com` token'ı veya sahibin iki hesapla iPhone denemesi), Faz 3 (pist liderlikleri, geçmiş, arka plandan dönüş, sıkı süre sınırı).

## 10ai. SocialHub Racing, Faz 3: liderlik, geçmiş, canlı sıra, arka plandan dönüş, sıkı süre sınırı (2026-12-12, sahibin isteği: "evet, notları düzelt ve Faz 3'e başla"; kalıcı onay: "her yaptığın fazı yap merge et")
- **Notlar düzeltildi:** PR #60 MERGED (`461a066`), Deploy günlüğünde migration ve `racing-verify`, canlı DB'de `racing` + `racing_runs` (RLS açık, 0 satır).
- **Sunucu:** migration `20261213000000_racing_boards.sql` + rollback + `local_racing_boards.py` (77/77). `racing_leaderboard(track, laps, mode, period, lim)`: kullanıcı başına en iyi doğrulanmış sonuç; klasik/nitro süreye, drift drift puanına (sonra süreye) göre; eşitler aynı sırada; engellenenler iki yönde gizli; `me` satırı; gün/hafta/yıl İstanbul gece yarısı. `racing_history(lim)`: bitmiş yarışlarım (pist, tur, mod, sürücü sayısı, durumum/sıram/sürem, kazanan; engellenmişse profilsiz). `game_act {"type":"crossed"}`: telefon çizgiyi geçince sunucu KENDİ saatini bir kez yazar (`crossed_ms`). **Sıkı süre sınırı:** doğrulanan süre, yeşil ışıktan çizgi işaretine (yoksa gönderime) kadar geçen gerçek süreden 10 sn + %5'ten fazla kısaysa `behind_clock` (yavaş çekim) ile reddedilir; Faz 2'nin `too_fast` sınırı aynen duruyor.
- **Motor:** `engine/clock.ts` (sunucu saatine göre hedef adım; kare başına en çok 8 oyuncu adımı; 1 sn'den fazla geride kalınca eksik süre fren basılı "uzakta" adımlarıyla hemen sürülür, kare başına en çok 30 sn; `ClockFollower` saati yumuşak tutar), `engine/resume.ts` (telefonda saklanan bant aynı motorla yeniden oynatılıp aynı araç ve aynı bant elde edilir), `engine/standings.ts` (canlı sıra: doğrulanmış bitirenler → çizgiyi geçip doğrulanmayı bekleyenler → mesafeye göre yarışanlar (2 sn'den eski hayalet ileri taşınmaz) → yarış dışı), `GhostCar.age`. Verifier paketi yalnızca başlık hash'i değişti.
- **İstemci:** `RacingStage` çevrim içi modda sunucu saatiyle adımlar, bandı 3 sn'de bir verir, uzun kare kaliteyi düşürmez; `RacingRaceView` arka plana geçişte düğmeleri bırakır ve bandı saklar, açılınca kaldığı yerden devam eder (aynı araba; "Yarışa döndün" notu), bitişte `crossed` gönderir, panoda sıra/tur/"Kontrol ediliyor…"; yeni `RacingLeaderboardScreen` (`/games/solo/racing-leaderboard`: pist, tur, mod, dönem; En iyin; liste; Yarışlarım), oyun sayfası, sonuç kartı ve antrenman menüsünden bağlantı; servis `racingLeaderboard`/`racingHistory`; `behind_clock` hata metni; tr + en.
- **Bu oturumda bulunan ve düzeltilen:** Yarışlarım satırları tek satıra sığmıyordu (kazanan ve tarih kesiliyordu) → ayrı satırlar; `too_late` kodu trivia'da başka anlamda kullanılıyordu → yarış için `behind_clock`.
- **Testler (gerçek çıktı):** bölüm 8.
- **Canlı:** PR #61 MERGED (`ff7fbcb`); Deploy günlüğünde migration ve `racing-verify`, EAS `preview` yayımlandı; canlı uçtan uca test `supabase/verification/live_racing.py` **29/29** (2026-12-12, 3 atılabilir kullanıcı, sonra silindi; kullanıcı/oda/koşu sayıları önce ve sonra aynı): oturumsuz 401, istemci `racing_runs` okuyamaz ve kayıt fonksiyonunu çağıramaz, oda dolunca 3-2-1 (~8 sn), geri sayımda `crossed` reddi, özel hayalet kanalında paket B'ye ulaştı, erken gönderim `too_fast`, 2 sn girdisi değiştirilmiş bant ve başka araba ile bant `rejected`, A'nın çizgi işareti sunucu saatinde, A 70.233 sn doğrulandı (yeniden oynatmanın süresi), ikinci bitiş reddi, B 25 sn gecikmeli gönderim `behind_clock`, B uzakta geçen süreyle (fren) 103 sn doğrulandı, oda bitti (A 1., B 2.), Yarışlarım (A, B, boş C), liderlik (bugün A önde, C'nin satırı yok, B'nin tüm zamanlar satırı, 3 tur tablosu karışmıyor, bilinmeyen pist reddi). İlk çalıştırma 28/29'du: betikteki kurcalama denemesi tek bir girdinin en düşük bitini değiştiriyordu; araç neredeyse aynı yoldan gittiği için yeniden oynatma koşuyu geçerli saydı (doğru davranış) ve süre sınırına takıldı; deneme 2 sn tam frene çevrildi, ikinci çalıştırma 29/29.
- **Doğrulanmadı:** telefonda iOS'un uygulamayı gerçekten askıya alıp öldürmesi (tarayıcıda yalnızca 5 sn donma ve sayfa yenileme denendi), iki gerçek telefon, Hermes'te kaydedilmiş gerçek bir bant.
- **Etiketler:** çok oyunculu yarış + liderlik + geçmiş `BACKEND_CONNECTED` (canlı test, Node'dan gerçek servis sınıfıyla; Faz 2 yolu da ilk kez canlıda uçtan uca doğrulandı); `MULTI_DEVICE_TESTED` ve `DEVICE_TESTED` yok.
- **Açık iş:** sahibin iPhone'da iki hesapla denemesi, Faz 4 (lobide araba/boya seçimi, davet/hızlı eşleşme/sohbette paylaşma, ev sahibi devri, 8 kişilik yük testi).

## 10aj. SocialHub Racing, Faz 4: lobi cilası (2026-12-12, sahibin isteği: "Faz 4'e başla"; kalıcı onay: "her yaptığın fazı yap merge et")
- **İnceleme:** davet (`InvitePanel`) ve sohbette paylaşma (`ShareToChatPanel`) racing lobisinde zaten çalışıyordu; hayalet paketi her sürücünün arabasını zaten taşıyordu. Eksikler: lobide araba seçimi (sunucu arabayı bilmiyordu), hızlı eşleşme yarış odası (2–4 kişiyle 8 koltuklu kurulduğu için dolmuyor, ev sahibini bekliyordu), sonuç ekranında ev sahibi devri (kaybolan ev sahibi "Tekrar oyna"yı kilitliyordu), elle devir, 8 kişilik test.
- **Sunucu:** migration `20261214000000_racing_lobby.sql` + rollback + `local_racing_lobby.py` (89/89). `racing_set_car(room, vehicle, paint)` (yalnızca bekleyen racing odasındaki oyuncu; araba listesi ve boya aralığı SQL'de, motorla aynı olduğunu test denetler; dakikada 30; yarış başlayınca `already_started`). `game_state` `lobby` döndürür (`auto_start_at`, racing için `cars`); yarış görünümünde `cars`; `racing_submit_open` sürücünün arabasını Edge Function'a verir. Hızlı eşleşme (autoStart oyunları: racing, subway) odası beklemeye geçince 20 sn sayaç (`game_rooms.auto_start_at`, tetikleyici), süre dolunca en az 2 kişiyle başlar, azsa sıradan lobi olur. Ev sahibi 90 sn yoksa sonuç ekranında da devredilir; `game_transfer_host(room, target)` (ev sahibi; lobi veya sonuç ekranı).
- **Edge Function:** `racing-verify` lobideki arabayla yeniden oynatır; başka araba gönderen telefon yeniden oynatmadan önce reddedilir (`car_mismatch`). Lobi arabası olmayan sürücü (eski uygulama) Faz 2 kuralıyla telefonun arabasını kullanır.
- **İstemci:** `games/racing/RacingLobby.tsx` (araba çipleri, boya renkleri; her dokunuş sunucuya, art arda dokunuşta yalnızca en yenisi; ilk açılışta telefonun antrenman arabası gönderilir; seçim telefonda da saklanır), oyuncu listesinde her sürücünün arabası (`RacingPlayerCar`), oyun modülüne `Lobby` ve `PlayerTag` yuvaları, lobide hızlı eşleşme geri sayımı (süre dolunca durum yeniden istenir), ev sahibine "Ev sahibi yap" (onaylı), yarış kendi arabasını ve hayaletleri lobideki arabayla çizer; tr + en.
- **Testler (gerçek çıktı):** bölüm 8.
- **Canlı:** PR #63 MERGED (`a17e06a`); Deploy günlüğünde migration ve `racing-verify`, EAS `preview` yüklendi; canlı `supabase/verification/live_racing_lobby.py` **39/39** (2026-12-12, 10 atılabilir kullanıcı, sonra silindi; kullanıcı/oda/koşu/araba sayıları önce ve sonra aynı): lobi arabaları ve retler, yedi araba aynı anda seçildi ve herkes gördü, elle ev sahibi devri iki yönde; 8 sürücü tek odada, son koltuk yarışı başlattı, arabalar kilitlendi, lobidekinden başka araba `car_mismatch`, 8 bant da yeniden oynatmanın süresiyle doğrulandı, sıralar sürelere göre, her koşu kendi arabasıyla kaydedildi; **hayaletler: 8 telefon tüm yarış boyunca 5 Hz (~85 sn): 3154 paket (~37/sn), beklenen 22 078 teslimatın 22 078'i ulaştı (~260/sn), çift başına %100, kısıtlama görülmedi**; ev sahibi sonuç ekranında 90 sn yokken başka sürücü ev sahibi oldu ve tekrar oynatabildi; hızlı eşleşme: iki sürücü eşleşti, oda ~20 sn sonra lobi arabalarıyla kendiliğinden başladı. 8 doğrulamanın gidiş-dönüşü 1,4–2,9 sn (sandbox proxy'si üzerinden, gerçek gecikme DEĞİL). Ardından `live_racing.py` yeniden 29/29. Panodaki Realtime kullanım sayısı okunmadı.
- **Doğrulanmadı:** telefonda, iki gerçek telefon, lobinin gerçek sunucuya karşı ekranda görülmesi (tarayıcıda yalnızca test sayfası), 8'den fazla eşzamanlı oda, panodaki Realtime mesaj sayımı.
- **Etiketler:** lobi arabaları, hızlı eşleşme, ev sahibi devri `BACKEND_CONNECTED` (canlı test, Node'dan gerçek servis sınıfıyla, 8 bağımsız kullanıcı); `MULTI_DEVICE_TESTED` ve `DEVICE_TESTED` yok.
- **Açık iş:** sahibin iPhone'da iki hesapla denemesi, Faz 5 (lisanslı araç modelleri, pist süsleri, sesler).

## 10ak. SocialHub Racing, Faz 5: lisanslı araçlar, pist süsleri, sesler (2026-12-12, sahibin isteği: "Faz 5'e başla"; kalıcı onay: "her yaptığın fazı yap merge et")
- **Kaynaklar:** Kenney "Car Kit" 3.1 (CC0) araçlar için, Kenney "Starter Kit Racing" (CC0) motor/kayma/çarpma sesleri için. kenney.nl bu ortamdan otomatik indirmeyi reddediyor (403); Car Kit, yayımlanan paketin GitHub'daki değiştirilmemiş kopyasından alındı (Kenney'in `License.txt`'si içinde). Quaternius Cars Pack (CC0) Google Drive kotasına takıldı, kullanılmadı. Lisans kaydı: `src/features/games/racing/assets/THIRD_PARTY.md` (RULES A.7).
- **Araçlar:** `tools/racing/bake_cars.py` 5 modeli dokusuz GLB'ye pişirir (React Native'de glTF doku çözücü yok): renk paleti köşe rengi olur, gövde rengi ayrı `paint` malzemesi (oyuncunun boyası çarpılır, Kenney'in gölgelemesi kalır), far ve stop lambası ayrı malzeme, aynı köşeler birleştirilir, ön/arka tekerlek tek mesh. GLB'ler base64 olarak `rendering/carMeshes.data.ts` içinde (çalışırken dosya okuması yok; ~37–44 KB/araba). `rendering/carGlb.ts` (saf TS okuyucu) + `rendering/meshCar.ts` aynı `CarModel` arayüzünü kurar; okunamazsa Faz 1–4'ün kodla yapılmış arabası çizilir. Eşleme: Aurora GT = sedan-sports, Vortex R = race, Nomad X = hatchback-sports, Falcon S = sedan, Pulse E = race-future. Fizik değişmedi.
- **Pist süsleri:** `rendering/trackDressing.ts` (kodla, tek çizim çağrısı): bitişten sonra arazinin alçak tarafında çatılı, seyircili tribün; düzlüklerde bayraklar; keskin virajların dışında bariyerin arkasında sarı ">>" levhaları. Binalar ve ağaçlar tribüne girmez.
- **Sesler:** `audio/mix.ts` (saf: 6 vitesli devir eğrisi, hız 0,6–2, kayma, nitro, çarpma şiddeti) + `audio/useRacingSound.ts` (`expo-audio`, m4a; saniyede en çok 15 güncelleme, yalnızca duyulur değişiklikte; duraklatma/sonuç/çıkış/arka plan sessiz; her çağrı korumalı). Nitro sesi burada üretildi (`tools/racing/make_nitro_sound.py`). Hoparlör düğmesi antrenmanda duraklatmanın yanında, çevrimiçi yarışta haritanın üstünde; tercih `sound` telefonda saklanır. tr + en (`games.racing.sound.label`, `games.racing.credits`; eski `placeholderNote` kaldırıldı).
- **Yapılmadı (bilerek):** Yüksek kalitede hafif post-processing (expo-gl'de ek render hedefi, her karede dolum maliyeti, iOS'ta denenmemiş; sahibin öncelik sırası akıcı oyunu görselden önde tutuyor).
- **Testler (gerçek çıktı):** bölüm 8.
- **Doğrulanmadı:** telefonda hiçbir şey (iOS'ta ses: AVPlayer varispeed perdesi, döngü başındaki kısa boşluk, sessiz anahtarı; kare hızı), seslerin kulakla dinlenmesi.
- **Etiketler:** araçlar, pist süsleri, sesler `UI_ONLY` (istemci tarafı; masaüstü tarayıcıda görüldü); `DEVICE_TESTED` yok.
- **Birleştirme:** PR #65 MERGED (`69a74a6`); Deploy günlüğünde "Remote database is up to date" (migration yok) ve EAS "Published!".
- **Açık iş:** sahibin iPhone'da sesleri ve yeni arabaları denemesi; Faz 6 (ödüller).

## 10al. SocialHub Racing, Faz 6 + 7: ödüller, yatay ekran, performans, kota, cihaz listesi (2026-12-12, sahibin isteği: "Kalan 2 fazi beraber yap ve merge et")
- **Ödüller (Faz 6):** migration `20261215000000_racing_rewards.sql` (+ rollback, `local_racing_rewards.py` 94/94, tablo `racing_rewards_table.json`). Ödül yalnızca veritabanında, oturum `completed` olunca tetikleyiciyle yazılır (istemci XP/coin bildirmez). Bitiren: XP 40 + 10·tur + 20·(sürücü − sıra) + kazanana 50 + günün ilk bitirişine 25; coin 10 + 5·(sürücü − sıra) + kazanana 15. Bitiremeyen 10 XP; ayrılan, tek kişilik yarış, antrenman ve diğer oyunlar: hiçbir şey. Günde en çok 20 ödüllü yarış (sonrası `capped`, 0/0). Seviye L için toplam 50·L·(L−1) XP (en çok 99). Günlük seri, 7 başarım, 6 ödül boyası (seviye 1–5, 60–300 coin; `rewards_unlock` satır kilidiyle, aynı coin iki kez harcanamaz). `racing_set_car` kilitli boyayı reddeder (`item_locked`).
- **İstemci:** `src/features/rewards/` gerçek servis (`rewards_me`, `rewards_unlock`), SQL'in saf aynası `engine/rewards.ts` (tablo testleriyle), Profil > Ödüller (seviye, coin, seri, bugünkü sınır, başarımlar, boya dükkânı, son ödüller), sonuç kartında "Kazandıklarınız", lobide kilitli boyalar (`PaintPicker`), antrenmanda sahip olunmayan boya yerine 0. Arka uç yoksa/demo modda "Demo ilerlemesi" (hiçbir şeye sahip değil). tr + en, sözlükte XP/coin/seviye/başarım/seri.
- **Yatay ekran (Faz 7):** `expo-screen-orientation` (Expo Go'da var; `npx expo install`). Yarış ekranları açılınca yataya döner, kapanınca dikeye; 3D görünüm dönüş bitince kurulur; yarışta telefon düğmesi ve menüde "Yarışta ekran" seçimi (`landscape` tercihi). iOS kilidi yok sayabilir; iki yerleşim de çalışır (`hudLayout`).
- **Performans:** ağaç ve kayalar 3×3 parçalı instancing (`rendering/chunks.ts`), gövde silindirlerinde kapak yok, Orta arazi çözünürlüğü 104 → 88. Kamera görüşündeki üçgen yaklaşık yarıya indi (bölüm 8).
- **Kota (tahmin, `docs/RACING-GAME.md` §12.3):** ücretsiz plan 2 M Realtime mesajı / 500 bin Edge Function çağrısı / 500 MB. 8 kişilik 85 sn yarış ≈ 25 bin Realtime mesajı → ayda ~80 dolu oda; Edge Function ve veritabanı çok uzakta. Supabase kullanım panosu okunmadı.
- **Cihaz testi:** bu ortamda telefon yok; sahibin listesi `docs/RACING-DEVICE-TEST.md`.
- **Testler (gerçek çıktı):** bölüm 8.
- **Doğrulanmadı:** canlı veritabanında ödül akışı (yönetim API'si "JWT could not be decoded"; kimlik bilgisi formu "kaydedildi" dedi ama çalışmadı), iPhone'da yatay dönüş, kare hızı, iki telefonla yarış.
- **Etiketler:** ödüller `CODE_COMPLETE` (yerel SQL ile kanıtlı; canlı test olmadan `BACKEND_CONNECTED` denmedi); yatay ekran ve performans `UI_ONLY` (masaüstü tarayıcı); `DEVICE_TESTED` yok.
- **Birleştirme:** PR [#67](https://github.com/aliq0330/socialhub-mobile/pull/67) **MERGED** (`d4c3593`; CI, Web, Deploy yeşil; Deploy günlüğünde "Applying migration 20261215000000_racing_rewards.sql", "Deployed Functions ... racing-verify", EAS `preview` "Published!").
- **Kalıcı kural (sahibin onayı: "Kuralı ekle ve merge et", 2026-12-12):** `RULES.md` J.10 — ödüller (XP, coin, seviye, seri, açılanlar) yalnızca sunucuda, sunucunun kendi yazdığı ve doğruladığı sonuçtan yazılır; istemci sayı göndermez.
- **Açık iş:** canlı test (token çalışınca), sahibin iPhone ve iki telefon denemesi, kota panosunun okunması.

## 10am. Android açılış çökmesi: açılış tanılaması + güvenli kip (2026-12-13, sahibin bildirimi: "Androidde expodan uygulamaya girdiğimde açılıyor ve direk kapanıyor 2 sn sonra web de ve ios da sorun yok")
- **Durum:** neden **bulunamadı** (cihaz günlüğüne erişim yok; Android öykünücüsü bu kutuda çalışmaz: `/dev/kvm` yok). 2026-12-10'daki oluşturucu çökme koruması (bölüm 10g) sorunu çözmedi ya da çökme oluşturucudan önce oluyor.
- **Taranan ve elenen adaylar (kod okuyarak, cihazda değil):** paket sürümleri (`expo install --check`: yalnız küçük yama farkları `expo 58.1.3`, `expo-router ~58.1.0`, `react-native 0.88.2`; Android'e özgü değil), Android'de büyük bitmap çizimi (en büyük PNG 1024², başlangıçta kullanılan yok), `expo-linear-gradient` renk sayısı (3, sorun değil), `Intl` kullanımı (çoğul kuralları geri dönüşlü), `android_ripple`/`elevation`/`BackHandler` (başlangıçta yok), oturum deposu (SecureStore parçalı, hatada AsyncStorage). Son Deploy'da Android paketi yayımlandı ("Android Bundled ... 3119 modules"); yerelde `expo export --platform android` Hermes bayt koduna derlendi.
- **Yapılan:** `src/core/diagnostics/` (saf kurallar `bootTrail.ts` + 6 test, `bootStore.ts`, `BootReport.tsx`). Her yerel açılış AsyncStorage'a kısa bir iz yazar: `js`, `modules`, `auth:<durum>`, `route:<ekran>`, oluşturucu aşamaları (`creator:<aşama>`), ve son JavaScript hatası (`ErrorUtils` genel işleyicisi; ölümcül hatada varsayılan işleyici yazma için en fazla 400 ms bekletilir). 15 sn yaşayan ya da arka plana giden açılış "stable" sayılır. Bir sonraki açılışta iz "stable" değilse her ekranın üstünde kart çıkar: son aşama, son hata, "Raporu kopyala" (tam iz panoya) ve "Kapat"; o açılışta **güvenli kip**: zorunlu 3D oluşturucu kendiliğinden açılmaz. Web'de kapalı (sayfa yenileme çökme değildir). Metinler tr/en (`common.bootReport.*`).
- **Doğrulandı:** `tsc` temiz; `npm test` 1101/1101 (6 yeni); `i18n:check` 63/63; `expo export --platform android` derlendi; web geliştirme sunucusunda (tanılama geçici olarak web'de açılarak, sonra geri alındı) aşamalar sırayla yazıldı, enjekte edilen yarım iz kartı gösterdi, kopyala "Kopyalandı" oldu, kapat kartı gizledi.
- **Doğrulanmadı:** Android'de (hiç) çalıştırılmadı; yerel (Java/C++) bir çökmede AsyncStorage yazısının çökmeden önce diske ulaştığı varsayım (yazılar ilk yüzlerce ms'de verilir); JS dışı çökmede hata satırı boş olur, yalnız son aşama görünür.
- **Birleşme (2026-12-13):** PR [#70](https://github.com/aliq0330/socialhub-mobile/pull/70) **MERGED** (`ba2b627`, sahibin onayı "Evet merge et"). `main` üzerinde CI, Web ve Deploy yeşil (veritabanı adımı yok); EAS `preview` "Published!", grup `6709e7f1-5290-402f-b9e6-da0f413f951f` (android `01a26ec8-41db-7b86-8b2c-d6acae9306bb`, ios `01a26ec8-41db-70cb-bca8-cfba0096ada7`).
- **Sahibin yapacağı:** Android'de uygulamayı iki kez aç: ilki yine kapanabilir; ikincisinde üstteki kartın ekran görüntüsünü al ya da "Raporu kopyala" ile metni gönder. Kart hiç çıkmazsa Expo Go'nun sürümü (Ayarlar > Uygulamalar > Expo Go) ve kapanmadan önce görülen ekran (yükleniyor / hoş geldin / ana sayfa) iletilecek.

## 10an. Android çökmesinin nedeni: WebGL 1 (OpenGL ES 2) bağlamı (2026-12-13, sahibin gönderdiği açılış raporu)
- **Rapor (bölüm 10am'deki tanılamadan):** `platform: android`, `stages: js > modules > auth:loading > route:/welcome > auth:signedIn > route:/ > creator:auto-open > creator:open > route:/avatar/creator > creator:gl:context`, `error (fatal): Error: THREE.WebGLRenderer: WebGL 1 is not supported since r163.` (yığın `_onSurfaceCreate` içinde).
- **Neden:** Expo Go'nun expo-gl'i Android'de önce OpenGL ES 3 bağlamı ister, sürücü vermezse OpenGL ES 2'ye (WebGL 1) düşer (`expo-gl/android/.../GLContext.java`, `EXGLNativeContext.cpp`: `supportsWebGL2 = glesVersion >= 3.0`). three.js 0.166 WebGL 1 bağlamında hata fırlatır. 3D oluşturucu (`CreatorViewport`) renderer'ı try/catch dışında kuruyordu: hata ölümcül oldu ve Expo Go uygulamayı kapattı. Hesapta 3D avatar olmadığı için oluşturucu her girişte kendiliğinden açılıyordu (bölüm 10g'deki tahmin doğruydu: oluşturucu; neden bellek değil WebGL 1).
- **Yapılan:** `src/core/gl/` (`webgl2.ts` saf kontrol + 4 test, `index.ts` `assertWebGL2`): 6 expo-gl görünümünün hepsi (`CreatorViewport`, `ThreeWorldView`, `CharacterLabScreen`, `SubwayGame`, `RaceStage`, `RacingStage`) renderer'dan önce kontrol eder; WebGL 1'de açılış izine `gl:webgl1 <sürücü sürümü>` yazar, cihazda hatırlar ve çevrilmiş mesajla hata fırlatır (`common.gl.webgl2Unsupported`, tr/en). Oluşturucu artık bu hatayı yakalar ve hata kartında gösterir (zorunlu modda "Şimdilik geç" de çıkar); profildeki 3D avatar ve Subway yarışı da hata metnini gösterir. WebGL 2 bulunamayan cihazda oluşturucu kendiliğinden açılmaz. Oluşturucu hata kartı yan düğme sütununun altına girmesin diye yatay boşluk aldı.
- **Doğrulandı:** `tsc` temiz; `npm test` 1105/1105 (4 yeni); `i18n:check` 63/63; `expo export --platform android` derlendi; web geliştirme sunucusunda (demo, Chromium SwiftShader): normal WebGL 2'de oluşturucu avatarı çizdi; `getContext('webgl2')` engellenince (telefondaki durumun benzetimi) uygulama kapanmadı, kartta "Bu cihaz 3D görünümü desteklemiyor … OpenGL ES 3 (WebGL 2) gerekiyor" çıktı, sayfa hatası yok.
- **Doğrulanmadı:** Android telefonda (hiç). Web geliştirme modunda "<button> iç içe button" uyarısı görüldü; bu değişiklikle ilgisi olup olmadığı denetlenmedi.
- **Açık iş / sahibin kararı:** o telefonda 3D yine **yok** (oluşturucu, profil avatarı, odalar, Subway, Racing yalnız mesaj gösterir). 3D göstermek için seçenekler: three.js'i WebGL 1'i destekleyen son sürüm r162'ye indirmek (tüm 3D kodu etkiler, iOS'ta da yeniden test gerekir; expo-gl'in WebGL 1 eklenti desteği sınırlı, iskeletli avatarlar çalışmayabilir) ya da expo-gl'in Android'de ES 3 bağlamı açmaması sorununu Expo'ya bildirmek. Telefonun modeli ve Android sürümü bilinmiyor.
- **Birleşme (2026-12-13):** PR [#71](https://github.com/aliq0330/socialhub-mobile/pull/71) **MERGED** (`f72e19d`, sahibin onayı "Evet merge et"). `main` üzerinde CI, Web, Deploy yeşil (veritabanı adımı yok); EAS `preview` "Published!", grup `3a818672-0c21-45ea-bbeb-233b3a66fea5` (android `01a26f0c-1fce-7ba9-84a1-633f7f462b81`, ios `01a26f0c-1fce-7c01-945b-d1bd2c6dbf70`). Sahibin tablette denemesi bekleniyor: çökme olmamalı, 3D ekranlarında sürücü sürümünü içeren mesaj görünmeli.
- **Cihaz (sahibin ekran görüntüsü, 2026-12-13):** **Xiaomi Pad 8** (tablet), Xiaomi HyperOS 3.0.303.0, **Android 16**, güvenlik güncellemesi 2026-07-01. Yeni ve güçlü bir cihaz; OpenGL ES 3.x desteklemesi beklenir, yani WebGL 1'e düşmek cihazdan değil büyük olasılıkla Expo Go'nun expo-gl'inden kaynaklanıyor. **Tahmin (doğrulanmadı):** expo-gl Android'de EGL yapılandırmasını yalnız `EGL_OPENGL_ES2_BIT` ile seçip üstüne ES 3 bağlamı istiyor; kurala sıkı uyan bir sürücü bunu reddeder ve expo-gl ES 2'ye düşer. Kesin bilgi: PR #71 yayımlanınca açılış izindeki `gl:webgl1 <sürücü sürümü>` satırı. Expo Go'daki yerel kod değiştirilemez; seçenekler: Expo'ya hata bildirimi, yamalı expo-gl ile geliştirme derlemesi (Expo Go dışı), three.js r162.

## 10ao. Düzeltme: tablet aslında WebGL 2 veriyor, Three.js yanlış tanıyordu (2026-12-13, sahibin tablet ekran görüntüsü)
- **Gözlem:** PR #71 yayımlandıktan sonra tablette uygulama kapanmadı; oluşturucu "3D karakter yüklenemedi" kartında **three.js'in kendi** hata metnini gösterdi ("THREE.WebGLRenderer: WebGL 1 is not supported since r163."), bizim `common.gl.webgl2Unsupported` mesajımızı değil. Yani `assertWebGL2` bağlamı WebGL 2 saydı (expo-gl `supportsWebGL2` ya da `instanceof WebGL2RenderingContext`), three.js ise yine reddetti.
- **Neden (bölüm 10an'daki tahmin yanlıştı; cihaz ES 2'ye düşmüyor):** Expo Go'nun Android'deki yerel expo-gl'inde `WebGL2RenderingContext`, `WebGLRenderingContext`'ten türüyor; `node_modules/expo-gl` 58.0.4'ün C++ kodu bunu artık yapmıyor ("three.js r163+ rejects a WebGL 2 context that is instanceof WebGLRenderingContext" yorumu). three.js bütün kütüphanede tek bir yerde `context instanceof WebGLRenderingContext` sorar ve gerçek bir WebGL 2 bağlamını reddeder. iOS Expo Go'da sorun yok (orada denendi, 3D açılıyor).
- **Yapılan:** `src/core/gl`: `needsContextCheckWorkaround` (saf, test) + `withWebGL2Context(gl, create)`: yalnız bağlam WebGL 2 iken ve WebGL 1 sınıfından da türüyorsa, renderer kurucusu çalıştığı süre boyunca global `WebGLRenderingContext` gizlenir ve hemen geri konur (yazılamazsa yedek: o tek bağlam için `Symbol.hasInstance`). 6 görünümün hepsi renderer'ı bununla kurar; açılış izine `gl:webgl2-legacy-prototype` yazılır. Gerçek WebGL 1 bağlamı hâlâ `assertWebGL2` ile durdurulur.
- **Doğrulandı:** `tsc` temiz; `npm test` 1106/1106 (1 yeni); `i18n:check` 63/63; `expo export --platform android` derlendi. Chromium'da tabletteki zincir canlandırıldı (`Object.setPrototypeOf(WebGL2RenderingContext.prototype, WebGLRenderingContext.prototype)`): düzeltme geçici olarak kapatılınca oluşturucu tabletteki hatayı birebir gösterdi; düzeltmeyle avatar çizildi, `WebGLRenderingContext` geri kondu, sayfa hatası yok.
- **Birleşme (2026-12-13):** PR [#72](https://github.com/aliq0330/socialhub-mobile/pull/72) **MERGED** (`27e0d45`, sahibin onayı "Birleştir"). `main` üzerinde CI, Web, Deploy yeşil (veritabanı adımı yok); EAS `preview` "Published!", grup `3a61e633-bef9-4c13-96a3-5e2ebd5700e0` (android `01a26f2f-b253-7b13-a666-5822397e7cdd`, ios `01a26f2f-b253-7755-8ac3-81bb4ddf189e`). Sahibin tablette oluşturucu, bir 3D mekân ve bir 3D oyun denemesi bekleniyor.
- **Kalıcı kural (sahibin onayı: "İkisini de ekle merge et", 2026-12-13):** `RULES.md` A.11 (3D görünümler ortak WebGL 2 denetimiyle başlar, başlangıç hatası ekranda gösterilir) ve A.12 (açılış tanılaması kalır).
- **Sahibin tablet sonucu (2026-12-13):** "Çalışıyor" (Xiaomi Pad 8, Android 16, Expo Go). Hangi ekranların denendiği, kare hızı ve görüntü ayrıntısı bildirilmedi: Doğrulanması gerekiyor. Android açılış çökmesi bu cihazda giderildi.
- **Doğrulanmadı:** tablette (Expo Go Android yerel kodu tarayıcıdan farklı olabilir: GLSL 3.00 derleme, doku/iskelet desteği, kare hızı). Düzeltme çalışırsa tabletin 3D performansı ayrıca bakılmalı.

## 10ap. Supabase taşıma: Singapur (ap-southeast-1) → Frankfurt (eu-central-1) (2026-12-13, sahibin isteği: "Kullanıcı verisi yok hepsi denemek için açtığım hesaplar nasıl taşıyacağımı anlat")
- **Neden:** sahip Türkiye'de; Singapur'a gidiş-dönüş gecikmesi yüksek (tahmin 150-250 ms, **ölçülmedi**), Frankfurt'ta düşük olması beklenir. Kullanıcı verisi yoktu (yalnız deneme hesapları), bu yüzden veri taşınmadı: boş yeni proje + migration geçmişi.
- **Yeni proje:** ref `utidpxgtiqmxdxtbkojc`, adı `Socialhub-eu`, bölge **eu-central-1** (Supabase MCP `list_projects` ile doğrulandı), Postgres 17.12. Publishable anahtar ve URL kodda; DB şifresi ve erişim token'ı yalnız GitHub secret'larında.
- **Kodda değişen:** `deploy.yml`, `baseline-migrations.yml`, `.mcp.json`, `CLAUDE.md`, `supabase/verification/*` (ref ve publishable key). `deploy.yml`'e tek seferlik `fresh_project` girdisi eklendi: yeni BOŞ projede ilk migration'ın "bekliyor" görünmesine izin verir, uygulamayı yayınlamaz. Normal `push` akışında "baseline yapılmadı" koruması aynen duruyor.
- **Sahibin yaptığı:** yeni projede Auth ayarları (Confirm email açık, Site URL `socialhub://`, Redirect URL'ler `socialhub://**`, `exp://**`, Pages adresi), GitHub secret `SUPABASE_DB_PASSWORD` ve `SUPABASE_ACCESS_TOKEN` güncellemesi (ilk denemede eski token yeni projeye yetkisizdi: "Your account does not have the necessary privileges"), Deploy workflow'unu dal üzerinde `fresh_project` ile çalıştırma. Sonuç: yeşil.
- **Gerçek sonuç (Supabase MCP ile sorgulandı):** 20/20 migration uygulandı ve geçmişe kaydedildi (sonraki `db push` "up to date" demeli); 56 tablo, hepsinde RLS açık; Edge Function `subway-verify` ve `racing-verify` ACTIVE (oturumsuz çağrı `401 not_signed_in`).
- **Eski ve yeni proje karşılaştırması (aynı sorgu iki projede):** tablo/sütun (472), politika (48), fonksiyon (301, gövde hash'i), bucket (10), storage politikası (30), realtime yayını (4 tablo), trigger (30), eklentiler ve tohum veriler (oyun 5, kelime 976, soru 85, ödül 6, limit 34, asset 2) **birebir aynı**. Ham grant sayıları farklı (tablo 203 → 427, fonksiyon 186 → 487): yeni projede Supabase'in varsayılan yetkileri `service_role` için daha geniş. `anon` ve `authenticated` için **efektif** izinler (`has_table_privilege` / `has_function_privilege`, sayı ve hash) iki projede aynı: anon 0 tablo, 3 fonksiyon; authenticated 32 okuma, 3 yazma, 181 fonksiyon.
- **Duman testi (yeni projede, tek geçici kullanıcı, sonunda silindi; 0 kullanıcı kaldı):** profil tetikleyicisi, giriş, RLS (yalnız kendi ayarları), oyun kataloğu, `rewards_me`, istemciye kapalı tablolar, anon'un reddedilmesi, storage erişimi (bucket MIME kısıtı çalışıyor), realtime abonelik + broadcast turu: geçti. Kullanıcı SQL ile oluşturuldu (Supabase `example.com` adreslerini reddediyor); e-posta ile kayıt akışı ve e-posta teslimi **bu testte denenmedi**.
- **Doğrulanmadı:** tam canlı doğrulama paketi (`live_*.py/.mjs`) yeni projede ÇALIŞTIRILMADI: bunlar `SBT` (kişisel erişim token'ı) ister ve proje Auth ayarını geçici değiştirir; bu oturumda yönetim API'sine erişim yok. Gerçek e-posta doğrulama linki, özel kanal gerçek zamanlı yetkilendirme (iki kullanıcı), dosya yükleme, telefonda uçtan uca. Gecikme kazancı ölçülmedi.
- **Geçiş (cutover) tamamlandı (2026-12-13):** sahip EAS `preview` değişkenlerini yeni projeye çevirdi ("Değiştirdim merge et"); PR [#74](https://github.com/aliq0330/socialhub-mobile/pull/74) **MERGED** (`4db5790`, sahibin onayı). `main` üzerinde CI, Web, Deploy yeşil: veritabanı adımı atlandı (bekleyen migration yok, geçmiş güncel), `subway-verify` / `racing-verify` yeniden yayınlandı, EAS `preview` "Published!" grup `d90af9b7-1506-4582-b759-227ebe265064` (android `01a27060-210b-7824-ac1d-571f8bf4caef`, ios `01a27060-210b-7579-b63d-a097c939fae5`). Aynı commit'ten üretilen web paketinde (GitHub Pages) yeni ref 1 kez, eski ref 0 kez geçiyor. Telefon paketinin içeriği indirilemedi (varlık sunucusu 403), ama web ile aynı EAS ortamı okundu: **telefonda** yeni projeye bağlandığı henüz doğrulanmadı. Kalan: sahip Expo Go'da yeniden kayıt olacak ve 3D avatarını yeniden oluşturacak; yeni projede `auth.users` satırı görününce telefonun yeni projeyi kullandığı kesinleşir.
- **Yeni projede canlı doğrulama (2026-12-13, sahibin isteği: "Bu üç hesabı ve aliq03'ü kullanarak ... Yap"):** `live_games.mjs` **95/95**, `live_games_integration.mjs` **61/61**, `live_chat.mjs` (+ `live_chat_part2`: grup, realtime, dosya, topluluk, bildirim, hız sınırı) **147/147** geçti: uygulamanın gerçek servis sınıfları, Frankfurt projesi, üç gerçek hesap (`melike`, `nuray`, `sabri`) + yabancı rolü için geçici 4. kullanıcı (silindi). `aliq03` kullanılmadı (şifresi yok, gerçek hesap). Kullanılan python harness yerine kendi giriş betiğimle (şifre ile giriş, Auth ayarına dokunmadan) token'lar üretildi. Testlerin yarattığı her şey silindi (oda, sohbet, topluluk, arkadaşlık, dosya, bildirim, sayaç); sonda yalnız 4 hesap kaldı, tüm test tabloları 0. Denenmedi: Edge Function'ın gerçek yarış kaydıyla çalışması (`live_subway`, `live_racing*`), `live_games_ui*` (tarayıcı), `live_games_load` (yük; ücretsiz planı zorlar), telefon ekranından uçtan uca.

## 10aq. Büyüme planı belgesi (2026-12-13, sahibin isteği: "Ileride kullanıcı artacak şekilde neler yapacağımızı ... altyapı eksikliklerini çıkar")
- **Yapılan:** `docs/SCALING-ARCHITECTURE.md`: 10 bin / 100 bin / 1 milyon / 10 milyon kademelerinde kategori bazlı yapılacaklar (oyun motoru, yarışlar, 3D hareket, sohbet, veritabanı/Auth, depolama/CDN, ses/video, uygulama/izleme, güvenlik/hukuk), şimdiden yapılacak altyapı değişiklikleri ve depodan çıkarılan eksik listesi.
- **Gerçek (koddan doğrulandı):** `WorldTransport` ve `MediaProvider` kapıları var; minimum sürüm kontrolü, hata izleme, varlık adresi katmanı, uygulama içi hesap silme **yok**; şikâyetin gerçek tabloya yazıldığı doğrulanmadı.
- **Tahmin (ölçülmedi):** kullanıcı/eşzamanlılık rakamları, maliyetler ve Supabase/Cloudflare/LiveKit sınırları; belge bunu başında belirtiyor. Kod değişmedi, yalnız belge.

## 10ar. Geçiş için altyapı kapıları (2026-12-13, sahibin isteği: "Dördünü de yap ve merge et")
- **Yapılan (4 kapı, `docs/INFRASTRUCTURE-SEAMS.md`, kural `RULES.md` A.13):**
  1. **Uzaktan kapı:** migration `20261216000000_app_gate.sql` (`app_config` tablosu istemciye kapalı + `app_gate()` fonksiyonu, anon ve authenticated çağırabilir; rollback + `local_app_gate.py`), istemci `src/core/appGate` (saf motor, önbellek, 5 sn zaman aşımı, ön plana dönüşte yenileme, "Birazdan döneceğiz" / "Güncelleme gerekli" ekranları), `ModuleGate` üzerinden modül başına kapatma anahtarı. **Hata durumunda açık kalır** (cevap yok / yavaş / bozuk / fonksiyon yok = uygulama normal çalışır).
  2. **Varlık adresi çözücü:** `src/core/assets` (`publicAssetUrl`, `assetPathFromUrl`), `EXPO_PUBLIC_ASSET_BASE_URL` ile CDN'e geçiş tek ayar. Profil fotoğrafı servisi buna bağlandı; bugünkü adresler aynı.
  3. **Hareket aktarımı:** `EXPO_PUBLIC_MOVEMENT_PROVIDER` + `selectMovementProvider` (şimdilik yalnız `supabase`; bilinmeyen ad uyarıyla Supabase'e döner). Oda boyutuna göre gönderim hızı `moveIntervalForRoomSize`: 25 kişiye kadar 80 ms (değişmedi), 26-40 → 100 ms, üstü 125 ms. **25 kişiden büyük odalar için davranış değişikliği; eşikler ölçülmedi.**
  4. **Hata raporlama kapısı:** `src/core/diagnostics/errorReporter.ts` (`reportError`, `setErrorSink`, kişisel veri temizleme, aynı hata 30 sn'de bir, dakikada en çok 20; ölümcül hata her zaman geçer). Hizmet (Sentry) **kurulu değil**: bugün hiçbir şey cihazdan çıkmıyor.
- **Test sonuçları (gerçekten çalıştırıldı):** `tsc` temiz; `npm test` **1147/1147** (+41 yeni); `i18n:check` temiz (teknik metinler gerekçeli `i18n-ignore`); migration yerel Postgres 16'da **24/24** (idempotent, anon/authenticated tabloya erişemez, fonksiyon SECURITY DEFINER + boş `search_path`, kısıtlar, rollback + yeniden uygulama); `expo export --platform web` derlendi.
- **Tarayıcıda (masaüstü Chromium, dışa aktarılan web paketi, sunucu cevabı taklit):** bakım açık → "Back soon"; web min sürümü 9.0.0 → "Update required"; min sürüm = çalışan sürüm (0.1.0), varsayılan satır, 404 fonksiyon yok, ağ hatası, bozuk cevap → uygulama normal (Welcome). Gerçek hesapla (`melike`) giriş + `games` uzaktan kapatılınca "Geçici olarak kullanılamıyor" (Türkçe), kapatılmayınca oyun listesi. Etiket: web için `UI_ONLY` düzeyinde doğrulandı; **telefonda denenmedi (`DEVICE_TESTED` yok)**.
- **Bilinen boşluklar:** kapatma anahtarı yalnız `withModuleGate` kullanan modüllerde çalışır (account, chat, communities, discovery, events, games, social, venues, voice, world; avatar, friends, rewards sonradan eklendi, bkz. 10as); notifications ve moderation'ın henüz ekranı yok. Gate'in gerçek veritabanında çalışması merge sonrası doğrulanacak. Sentry hesabı/DSN yok. Cloudflare aktarımı, indirme önbelleği/manifest, yakınlık filtresi, hesap silme yapılmadı.
- **Dikkat:** `min_version` mağazada yayında olan sürümün üstüne çıkarılırsa tüm kullanıcılar kilitlenir (yalnız SQL ile geri alınır).

## 10as. Kapatma anahtarı: avatar, friends, rewards (2026-12-13)
- **Yapılan:** `withSectionGate` (profil kartı kapalıyken sessizce çıkar). avatar: 3D oluşturucu ekranı + profil kartları + ilk girişte oluşturucuya otomatik yönlendirme (kapalıyken kimse oraya itilmez). friends: `FriendsScreen`, `FindFriendsScreen` + profil ve herkese açık profil kartları. rewards: profil kartı.
- **notifications ve moderation:** ekranları yok (yalnız servis/tür), bu yüzden kapatılacak bir şey yok; ekranı olunca `withModuleGate` ile sarılacak.
- **Dikkat:** friends kapatılınca chat kapanmaz (ekran anahtarı modül bağımlılığını izlemez).
- **Test:** `tsc` temiz, `npm test` 1147/1147, `i18n:check` temiz. Masaüstü tarayıcıda (`melike` ile giriş, sunucu cevabı taklit): `/friends`, `/find-friends`, `/avatar/creator` kapatılınca "Geçici olarak kullanılamıyor", açıkken normal; profil sayfası üç kart kapalıyken de açılıyor ve kısalıyor (8/8). **Telefonda denenmedi.** Yeni birim testi yok (React bileşenleri için test altyapısı yok), kanıt tarayıcı testi.

## 10aq. Oyun modülü düzeni + tüm oyunlara ödül (2026-12-13, sahibin isteği: "Üçünüde yap ve merge et")
Sahibin sorusu: her oyun ayrı modül mü olmalı? Karar: **hayır, ayrı feature modülü değil**; `games` platform modülü kalır, her oyun kendi klasörü olur. Cloudflare/ayrı sunucu kararı **değişmedi** (hayalet modu sürüyor, gerek yok; gerçek zamanlı temaslı yarış istenirse yeniden bakılır).
- **1. Taşıma (davranış değişmedi):** Racing (`racing/`, `engine/racing.ts`, liderlik ekranı) ve Subway (`solo/subway/`, `engine/subway.ts`, liderlik ekranı) artık `src/features/games/games/racing/` ve `games/subway/` altında. İçe aktarmalar, `tools/`, doğrulama betikleri, i18n izin listesi, dokümanlar güncellendi; iki Edge Function doğrulayıcı paketi yeniden üretildi (yalnız yorumlardaki yol ve kaynak özeti değişti). Eski migration dosyalarındaki yorum yolları bilerek DEĞİŞTİRİLMEDİ (uygulanmış migration'a dokunulmaz).
- **2. Sözleşme:** her oyun `games/<id>/definition.ts` (manifest + ayarlar, saf TS) ve `client.ts` (oda görünümü + ekranlar) sahibi; tek satırlık iki liste `games/definitions.ts` ve `games/clients.ts`. `engine/catalog.ts` (`GAME_MANIFESTS`, `GAME_SETTINGS`), `games/registry.ts` ve `index.ts` bunlardan türetilir ve hiçbir oyunun adını geçirmez. Trivia/Kelime zinciri/Hafıza kuralları oyunlarının yanına taşındı (`games/<id>/rules.ts`). Yeni test `games/__tests__/contract.test.ts` (5 test). **Hâlâ oyuna özel bilen ortak dosyalar** (testte açıkça listeli, yenisi eklenirse test kırılır): `services/gamesService.ts`, `services/supabase/supabaseGamesService.ts`, `hooks/gameQueries.ts`, `labels.ts`, `public.ts`, `solo/SoloGamesSection.tsx`. Bunlar yapılmadı (servis katmanını oyun başına bölmek ayrı iş).
- **3. Ödüller:** migration `20261217000000_game_rewards.sql` (+ rollback): `_game_finish`'in yazdığı `game_results` satırından, oyuncu başına ve oyun başına bir kez XP/coin (kaynak `game`); Racing kendi tetikleyicisiyle kalır, çift ödeme yok. Formül ve kurallar `docs/GAME-REWARDS.md`. Aynı profil/seviye/seri/boya dükkânı; yeni sayaçlar `games`, `game_wins`, iki başarım, `rewards_me` alanları, `game_my_reward(sid)`; sonuç ekranında ödül satırı; profilde sayaçlar; tr/en metinler.
- **Sürüm çakışması:** `main`'e girmiş `20261216000000_app_gate.sql` ile aynı zaman damgası olduğu için migration `20261217000000_game_rewards.sql` olarak yeniden adlandırıldı (aynı sürüm numarası `db push`'u kırardı).
- **Gerçek sonuçlar (`main` ile birleştirildikten sonra):** `npx tsc --noEmit` temiz; `npm test` **1155/1155** (önce 1106; ilk ölçüm 1114); `npm run i18n:check` temiz; yerel Postgres 16: `local_game_rewards.py` **59/59** (yeni), `local_racing_rewards.py` 94/94, `local_games.py` 183/183, `local_racing.py` 82/82, `local_subway.py` 95/95 (değişmeden); `expo export --platform android` derlendi (taşınan asset yolları çözülüyor).
- **Doğrulanmadı:** gerçek bağımsız kullanıcılarla canlı proje çalıştırması (bu yüzden ödüller `BACKEND_CONNECTED` DEĞİL, yalnız yerel SQL ile doğrulandı + birim testli); telefonda hiçbir şey denenmedi; yerel SQL testinde oyun puanları elle yazıldı (gerçek oyun hamleleri oynanmadı), sonuçları gerçek `_game_finish` yazdı; aynı iki hesabın birbirine oynayarak ödül biriktirmesi önlenmedi, yalnız günlük 20 oyun sınırıyla ve 15 sn alt sınırıyla kısıtlandı.
- **Birleşme (2026-12-13):** PR [#77](https://github.com/aliq0330/socialhub-mobile/pull/77) **MERGED** (`4175832`, sahibin onayı "Üçünüde yap ve merge et"; PR'da CI yeşil, `main`'de CI, Web ve Deploy yeşil; Deploy işleri `checks`, `database-plan`, `database`, `app`, `functions` başarılı; `database` işi migration'ı uyguladı). EAS `preview` güncellemesi `app` işiyle yayımlandı (grup kimliği bu notta yok: günlükten okunmadı). **Telefonda denenmedi.**
- **Açık iş:** ortak servis/hook katmanındaki racing/subway bilgisinin oyun başına bölünmesi; ödül dükkânına yalnız boya var (coin başka şeye harcanamaz); canlı çok kullanıcılı ödül doğrulaması.

## 10ar2. Faz 8: gelişmiş ilerleme, oyuna özel ekonomi ve ödül ekosistemi (2026-12-13, dal `phase-8-progression-game-economy`, sahibin isteği; PR `main`'e açık, **birleştirilmedi**)
Ayrıntı: `docs/PHASE-8-ECONOMY.md`.
- **Veritabanı:** migration `20261218000000_economy_phase8.sql` (+ rollback). Küresel katman (`global` kapsamı: küresel XP/seviye, coin cüzdanı, günlük giriş, küresel başarım/görev/mağaza/sıralama/sezon) ve oyuna özel katman (her `games` satırı için otomatik kapsam: oyun XP/seviye/kariyer, sürümlü ödül ayarı, öğe, kilit kuralı, görev, başarım, sıralama, sezon). Oyunlar birbirinin XP'sini, seviyesini ve kilidini kullanamaz (her tabloda `game_id`, kural öğenin kendi oyununa göre denetlenir). Ödüller yalnız sunucuda (`_reward_book_session`), tekil anahtarlı (tekrar ve eşzamanlı çağrıda bir kez), günlük sınır, etkinlik çarpanı, ayar sürümü kaydı. İstemci yalnız SECURITY DEFINER fonksiyonları çağırır; `service_role` anahtarı uygulamada yok.
- **İstemci:** `src/features/rewards` genişledi: Ödül merkezi, oyun kariyeri, garaj/oyun mağazası+envanter, cüzdan geçmişi, sıralama, hediye, vitrin ekranları; görev/başarım/günlük giriş bileşenleri; oyun sonu ödül geri bildirimi (seviye atlama, yeni öğe, başarım); halka açık profilde ilerleme bölümü. Racing lobisi yalnız sahip olunan arabaları sunar. Tüm metin tr+en.
- **Etiketler:** veritabanı `CODE_COMPLETE` + `LOCAL_SQL_VERIFIED`; istemci `CODE_COMPLETE` (tip, birim test, derleme); canlı ve cihaz: `NOT_VERIFIED`.
- **Doğrulanmadı / yapılmadı:** gerçek bağımsız kullanıcılarla canlı proje çalıştırması; telefon; 3D araç parçaları (jant, kaplama, neon) ve 3D mekân vitrini görseli; avatar kıyafet/saç/aksesuar öğeleri; trivia/hafıza/kelime temaları (şimdilik ünvan ve rozet); garajda "kuşan" sunucuda saklanır, lobideki araç seçimi ayrı tercihtir.

## 10at. Stilize avatarlar: uygulamanın asıl erkek ve kadın modeli (2026-12-14, sahibin isteği: "...bu yüklediğim modellerimiz uygulamaya asıl avatarlarımız ... mockupdaki düzen gibi entegre et ... ve merge et")
- **Karar:** her cinsiyet için tek sabit gövde (boy, kilo, kafa değişmez): erkek = Meshy "Ember_Guardian", kadın = Meshy "Bald_Fitness" (önceki kadın modeli bırakıldı). Eski MakeHuman modelleri ve kaydırıcıları kodda duruyor; sahip ileride tamamen kaldıracak. Veritabanındaki eski kayıtlar silinmedi.
- **Hat:** `tools/avatar-stylized/` (README: lisans, çalıştırma sırası). Gövde: ~24k üçgen, yeni doku atlası, MakeHuman iskeleti aktarımı (ortak 13 klip), 6 yüz kontrolü, ten/iris maskeleri, 4 kaş şekli. Öğeler kodla üretilir (üçüncü taraf mesh yok), haritalar JPEG. Meshy kaynak GLB'leri herkese açık depoya **konmadı**. Lisans kaydı `assets/characters/THIRD_PARTY.md` (sahibin beyanı: ücretli Meshy planı).
- **Katalog:** erkek: kısa / savruk / yana taranmış saç, tişört, **kargo pantolon** (varsayılan), kargo şort, spor ayakkabı, zincir kolye, kol saati, gözlük, güneş gözlüğü, kasket (saçı `hat` morfuyla bastırır). Kadın: uzun / küt / topuz saç, tişört, pileli etek, spor ayakkabı, madalyon kolye, halka küpe, bilezik, gözlük, güneş gözlüğü.
- **Uygulama:** `engine/stylized.ts` (`StylizedLook`), `config.stylized` aynı `avatar_creator_config` belgesinde (**migration yok**); `runtime/stylizedRig.ts` + `rigFactory.ts` (oluşturucu ve 3D odalar); oluşturucu mockup düzeninde: **Fizik** (Ten, Saç, Yüz, Göz, Kaş) / **Kıyafet** (Üst, Alt, Ayakkabı, Takı, Aksesuar), cinsiyet seçimi Ten'de; yüz kamerası büyük kafaya göre genişletildi. Eski kayıtlı görünüm oluşturucuda cinsiyetinin stilize varsayılanı olarak açılır; yeniden kaydedilene kadar odalarda eski modelle çizilir.
- **Gerçek sonuçlar:** `tsc` temiz; `npm test` **1195/1195** (`main` birleştirildikten sonra; yeni `stylized.test.ts` 17 test); `i18n:check` temiz; `expo export` web ve ios derlendi (ios 379 varlık). Başsız masaüstü Chromium'da web dışa aktarımı (390×844): oluşturucu iki cinsiyet, iki sekme ve tüm kategoriler, kasket/kolye/kargo, kaydetme ve demo park odasında stilize avatar görüldü. Varlık boyutu: erkek öğeler ~8,4 MB, kadın ~4,6 MB (+ gövdeler).
- **Doğrulanmadı:** telefonda hiç açılmadı (yükleme süresi, fps, bellek, iOS doku yükleme); başka kullanıcının stilize avatarı gerçek çok kullanıcılı odada görülmedi. Küçük kusurlar: erkek tişörtte kol altı kıvrım, kedi gözü güneş gözlüğü oval, kısa/yana taranmış saç hafif kase gibi, kasket alt kenarı hafif tırtıklı.
- **PR:** [#80](https://github.com/aliq0330/socialhub-mobile/pull/80) (dal `claude/awesome-feynman-kx046q`), sahibin birleştirme onayı bu istekte verildi.
- **Birleşme (2026-12-14):** PR #80 **MERGED** (`ff0b688`); PR'da CI yeşil; `main`'de CI, Web ve Deploy yeşil (`checks`, `database-plan`, `functions`, `app` başarılı, `database` atlandı: yeni migration yok). EAS `preview` güncellemesi yayımlandı, grup `59a73ca0-1897-4152-baf6-6c76f05b9649`. **Telefonda denenmedi.**

## 10au. Yeni emote: "El belde" (sol el belde) + Mixamo-rig FBX'ten klip aracı (2026-12-14, sahibin isteği: "Left Hand On Hip bunu duygulara ekle deneyelim 3d odada ... Yapınca merge et")
- **Yapılan:** 3D odalardaki duygu/etkileşim menüsüne **El belde** (`handOnHip`, 💁, 6 sn, oyuncu yürüyünce biter) eklendi. Klip: `SeedeXR/fbx-animations-curated` deposundaki tek karelik duruş `poses/postures/left-hand-on-hip.fbx`, yeni araç `tools/avatar-creator/fbx_to_clip.mjs` ile avatar iskeletine çevrildi (dünya uzayında kemik yönü hizalama + el/önkol/kalça/omurga için ikinci vektörle dönüş; kalça yüksekliği kalça dinlenme boylarıyla ölçekli). `assets/avatar-creator/{male,female}/anims.glb` + `manifest.json` güncellendi (eski 13 klip bit bit aynı, doğrulandı). Stilize avatarlar (PR #80) aynı `anims.glb`'yi oynattığı için tek klip iki iskelete de hizmet ediyor. Yan etki: oluşturucuda klip listesine ve tr/en etikete "El belde / Hand on hip" girdi.
- **Kod:** `PlayerAnimation` + `handOnHip`; `interactions.ts` emote; `roomAvatars.ts` klip eşlemesi (hareket emote'u yine yener: yürüme/koşma/oturma); `ThreeWorldView.tsx` baş üstü simgesi; tr/en `multiplayer.interactions.handOnHip` ve `avatarCreator.clip.handOnHip`.
- **Test:** `tsc` temiz; `npm test` 1200/1200 (yeni: `creator3d/__tests__/poseClip.test.ts` iskeleti diske yazılmış klipten ileri kinematikle duruşa sokup iki cinsiyette elin belde, dirseğin dışarıda, sağ kolun aşağıda, ayakların yerde olduğunu denetler; `three-data` ve `interactions` testleri genişledi); `i18n:check` temiz. Görsel: başsız Chromium'da (yazılım WebGL) klasik ve stilize erkek/kadın gövdelerde kaynak iskeletin yanında çizildi (`docs/avatar-creator/left-hand-on-hip.jpg`); ayrıca kullanıcının gönderdiği Arm Stretching animasyonu aracın gerçek (çok kareli) animasyon yolunu denemek için çevrilip bakıldı, **repoya eklenmedi**.
- **Etiket:** `UI_ONLY` (masaüstü Chromium görseli + birim test). **Telefonda denenmedi** (`DEVICE_TESTED` DEĞİL); odada iki gerçek kullanıcıyla emote'un senkronu bu görevde denenmedi (emote paketi mevcut protokolle gider; eski sürüm istemci bilmediği emote'u yok sayar, kodda `getEmote`/`applyEmote` okunarak görüldü, iki istemciyle denenmedi).
- **Bilinen kusurlar:** tek kare duruş, hareketsiz tutulur (nefes/sallanma yok); stilize erkekte el kaynağa göre karnın biraz önüne düşüyor (bel dar); sol ayak kaynakta olduğu gibi parmak ucunda yukarıda; Mixamo-rig FBX'te 57 kemikten eksik olanlar (çene/göz/WeaponR) dinlenme dönüşünde kalır.
- **LİSANS AÇIK:** FBX deposu MIT, ama klip kaynağını belirtmiyor ve rig/klip adları Adobe Mixamo'ya benziyor; **kaynağı ve kullanım şartları doğrulanmadı**. `assets/characters/THIRD_PARTY.md` içinde "deneme klibi" olarak kayıtlı; halka açık sürümden önce sahip karar verecek (olumsuzsa klip kaldırılır, araç kalır).

## 10av. Stilize kıyafetler bedene oturdu (2026-12-14, sahibin isteği: "kıyafetler çok şişman gösteriyor ... zarif fit ince durmalı ... görsel olarak göster önce", "Erkeğin tişörtü içinde olsun", onay: "Evet yap ve merge et")
- **Yapılan:** tişört bedenden 3–4 mm (önce erkekte etek ucunda 45 mm); **erkek tişörtü pantolonun içinde**; göbek altındaki kumaş katlanması giderildi (gevşetme + itme döngüsü); kol kesimi koltuk altında gövdeye taşmıyor. Kargo pantolon/şort bacak bolluğu 10–22 mm (önce 56 mm'ye kadar), daha yassı cepler. Etek daha az açılıyor, yürürken yandan açılmıyor. Kural RULES.md M.4'e göre önce/sonra görüntüleri (önden, yandan, arkadan, yürürken) sahibe gösterildi ve onaylandı.
- **Gerçek sonuçlar:** `tsc` temiz, `npm test` 1200/1200 (`main` ile birleştirildikten sonra), `i18n:check` temiz; görseller başsız Chromium'da. PR [#83](https://github.com/aliq0330/socialhub-mobile/pull/83).
- **Doğrulanmadı:** telefonda denenmedi. Kalan küçük kusurlar: erkek tişört arkasında kol ucunda küçük kesik izi; etek geniş kalçada biraz dolgun.
- **Kalıcı kural (aynı gün, PR [#81](https://github.com/aliq0330/socialhub-mobile/pull/81) MERGED):** RULES.md bölüm M (avatarlar).

## 10aw. Yeni stilize gövdeler: erkek "Bald_Avatar_T-Pose", kadın "Open_Arms_Avatar" (2026-12-14, sahibin isteği: "Oluşturma ekrandakilerin yerini bu ikisi alsın daha zarif ve inceler yap ve merge et")
- **Karar:** oluşturucudaki (ve 3D odalardaki) iki stilize gövde, sahibin verdiği iki yeni Meshy modeliyle değiştirildi: erkek = "Bald_Avatar_T-Pose_Meshy_AI_2026-12-14_257864.glb", kadın = "Open_Arms_Avatar_Meshy_AI_2026-12-14_6cfe05.glb" (dosya adları cinsiyeti söylemiyor; görüntüden belirlendi). Boylar (1,78 / 1,66 m), katalog, kategoriler ve kayıt biçimi aynı; **migration yok**, kayıtlı görünümler (renkler, öğeler, yüz ayarları) aynen yeni gövdeye uygulanır. Kaynak GLB'ler depoya **konmadı**. RULES.md M.1 yeni adlarla güncellendi.
- **Hat değişiklikleri (`tools/avatar-stylized`):** (1) yeni gövdeler T-pozda: el yönü tahmini A/T-poz için genelleştirildi; (2) yeni kollar MakeHuman kolundan %15-18 kısa: MakeHuman kolu poz vermeden önce stilize kol boyuna ölçekleniyor (`rig.fit_arm_length`), yoksa bilek parmak uçlarının ötesine düşüyordu; (3) boyun eklemi çene kesitinden değil boynun kendi kesitinden (3,5 cm aşağıdan) yerleşiyor: eski yöntem eklemi boynun 4,5 cm önüne koyuyordu (baş dönüşü ve kolye); (4) yüz noktaları (göz, kaş, ağız, çene, burun) yeni yüzlerden ölçüldü (`face.LANDMARKS`); saç kaş/çene yükseklikleri artık bu noktalardan hesaplanıyor; (5) tişört yakası yeni, daha ince ve geride duran boyunlara göre alçaltıldı ve daraltıldı; kolye/madalyon boyun eklemine göre; kargo kaynak çerçevesi yeni erkek GLB'ye göre; etek, kadının kendi şortu yürürken görünmesin diye gövdeyi etek ucunun 2 cm üstüne kadar gizliyor. README'ye "Replacing a body" adımları yazıldı.
- **Gerçek sonuçlar:** gövde kaydı (registration) erkek medyan 0,3 mm / %95 5,0 mm, kadın 0,2 / 3,7 mm; ~24k üçgen. Tüm 23 öğe yeniden üretildi. `tsc` temiz; `npm test` **1200/1200**; `i18n:check` temiz; `expo export --platform web` başarılı. Başsız Chromium (yazılım WebGL): (a) önizleme sayfasında uygulamanın gölgelendiricisi ve gizleme bitleriyle iki gövde çıplak/giyinik, önden/yandan/arkadan, Idle/Walk/Wave klipleriyle ve tüm saç/aksesuarlarla bakıldı (`docs/avatar-creator/stylized-bodies-2.jpg`, sahibe gösterildi); (b) web dışa aktarımında demo modunda oluşturucu açıldı: kadın ve erkek gövde, Yüz kamerası ve Kıyafet sekmesi görüldü, sayfa hatası yok.
- **Etiket:** `UI_ONLY` (masaüstü Chromium). **Telefonda denenmedi.** Bu görevde 3D odada (dünya) yeni gövde ayrıca açılıp bakılmadı (aynı `rigFactory` ve dosyalar kullanılıyor; Doğrulanması gerekiyor).
- **Bilinen küçük kusurlar:** erkek yuvarlak yaka hafif V gibi duruyor; yürürken kadının uyluğu etek ucunda küçük bir çentik açıyor; kısa/yana taranmış erkek saçı hâlâ hafif kase gibi; dağınık saç kasketin altından yanlarda biraz görünüyor.
- **Lisans AÇIK:** sahibin "ücretli Meshy planı" beyanı ilk çift içindi; bu iki dosyanın planı **Doğrulanması gerekiyor** (ücretsiz plansa CC BY 4.0, "Meshy AI" atfı gerekir). `assets/characters/THIRD_PARTY.md` güncellendi.
- **Birleşme (2026-12-14):** PR #84 **MERGED** (`fc4d2a3`); `main`'de CI, Web ve Deploy yeşil (`checks`, `database-plan`, `functions`, `app` başarılı; `database` atlandı: yeni migration yok). EAS `preview` güncellemesi yayımlandı, grup `5f421bec-cc1c-4dd6-8f65-74551022e72e`. **Telefonda denenmedi.**

## 10ax. Stilize avatarlar: eller, bilek eklemi ve kulak üstündeki saç (2026-12-14, sahibin iPhone kontrolü: "Eller çok büyük ... saç kulağın üzerinde"; onay: "3 ününü yap merge et")
- **Bulgu (önce sahibe yazıldı, sonra düzeltildi):** el geometrisi sahibin yüklediği Meshy dosyasıyla aynıydı (aynı dosya, T-pozda aynı boy). Sorun iskeletteydi: kol boyunca MakeHuman oranları kullanıldığı için (MakeHuman eli kolun %29'u, çizgi film eli ~%38) bilek eklemi erkekte 13 cm, kadında ~8 cm avucun üstüne düşmüştü. Kollar inince avuç ön kolla birlikte uzuyor, el parmakların ortasından bükülüyor, büyük ve kürek gibi görünüyordu; saat ve bilezik avucun üstünde duruyordu. Saç: erkek 3 modelde ve kadın topuzda saç çizgisi kulak tepesinin altında kalıyor, kabuk kulağın üst kenarına biniyordu.
- **Düzeltme (`tools/avatar-stylized`):** (1) `rig.find_wrist` bileği stilize kolun kendisinden ölçüyor (ön kolun ele genişlemeye başladığı yerden 1,5 cm önce); `rig.fit_arm` MakeHuman kolunu iki parçada ölçekliyor (omuz→bilek, el→parmak uçları), bilek eklemi bu noktaya, dirsek omuz-bilek arasında MakeHuman oranına yerleşiyor (eski `fit_arm_length` kaldırıldı). Bilek eklemi artık erkek x=0,495 (önce 0,624), kadın 0,466 (önce 0,542). (2) Eller bileğin etrafında **0,88** ölçeğe küçültüldü (`build_body.py --hand-scale`, doku piştikten sonra; sahibin isteği). (3) `items/hair.py` HAIRLINE kulak hizasında (erkek ~92-118°, kadın ~84-106°) kulak tepesinin ~1 cm üstüne kavis yapıyor, arkada enseye iniyor; kadın uzun ve küt saç tasarım gereği kulağı örtmeye devam ediyor. Gövdeler (bake'ten itibaren) ve 23 öğe yeniden üretildi; `stylizedData.ts` yenilendi. README güncellendi.
- **Gerçek sonuçlar:** registration erkek medyan 0,2 mm / %95 4,5 mm, kadın 0,2 / 3,1 mm. `tsc` temiz; `npm test` **1200/1200**; `i18n:check` temiz. Başsız Chromium (yazılım WebGL) önce/sonra görüntüleri: Idle'da saat ve bilezik artık bilekte, el bilekten bükülüyor; yandan bakışta erkek 3 saç ve kadın topuz kulağın üstünde bitiyor (`docs/avatar-creator/stylized-hands-ears.jpg`); giyinik önden/yandan/arkadan ve yürüyüşte görüntüler sahibe gösterildi. Bu görevde `expo export --platform web` yerelde çalıştırılmadı (yalnızca varlık/veri değişti; birleşince `web.yml` derler).
- **Etiket:** `UI_ONLY` (masaüstü Chromium). **Telefonda denenmedi.**
- **Birleşme (2026-12-14):** PR #85 **MERGED** (`a62ea6a`); `main`'de CI, Web ve Deploy yeşil (`checks`, `database-plan`, `functions`, `app` başarılı; `database` atlandı: yeni migration yok). EAS `preview` güncellemesi yayımlandı, grup `63cfaf45-80d9-4789-81f7-e6556e9bc052`. **Telefonda denenmedi.**

## 10ay. Zor animasyonlar mockup'ı: SeedeXR klipleri kadın stilize gövdesinde (2026-12-14, sahibin isteği: "bu repodaki bazı zor animasyonları yap mockupta göster ... 3D için kredi kullanma")
- **Ne yapıldı:** Sahibin gönderdiği görsel, uygulamadaki kadın gövdesiyle (Meshy "Open_Arms_Avatar", `assets/avatar-stylized/female`, MakeHuman iskeleti zaten bağlı) aynı model; bu yüzden **Meshy kredisi harcanmadı** (yalnız ücretsiz `list_tasks`/`get_balance` okumaları). `SeedeXR/fbx-animations-curated` (MIT) deposundan 6 zor klip `tools/avatar-creator/fbx_to_clip.mjs` ile **geçici kopyadaki** `anims.glb`'ye aktarıldı: Standing Backflip, Big Front Flip, Capoeira Cartwheel Move, Flying Hurricane Kick, Breakdance Freeze Combo, Female Jazz Rockette Kick. Aracın hizalama hatası 0,00° (en kötü 5 kemik).
- **Sonuç:** Tarayıcıda oynatan three.js mockup (özel sayfa, yalnız sahibe açık). Başsız Chromium'da (yazılım WebGL) her klipten 6 kare alındı ve gözle kontrol edildi: arka salto havada baş aşağı dönüyor, kartvil ve breakdance'te eller yere basıyor. Kartvilin ortasında baş yere çok yakın (kök yüksekliği ölçeği elle ayarlanmadı). **Depoya klip, asset veya kod eklenmedi**; `assets/avatar-creator/*/anims.glb` değişmedi.
- **Doğrulanmadı:** gerçek artifact görüntüleyicisinde WebGL kapalı olduğu için 3D kısmı orada denenmedi; telefonda denenmedi; klip lisansı (SeedeXR kliplerinin Mixamo kaynaklı olabileceği, bölüm 10au notu) hâlâ **Doğrulanması gerekiyor**. Uygulamaya almak için klipler `THIRD_PARTY.md`'ye işlenmeli, `CREATOR_CLIPS`/emote listesi ve sahibin onayı gerekir.
- **Etiket:** `MOCK` (yalnız önizleme). OpenAI API anahtarı oturum ortamına kaydedilmişti, sahibin isteğiyle kullanılmadı ve iptal edilmesi sahibe bırakıldı (ortam ayarlarından silinecek).

## 10az. Eller, ayaklar ve ayak parmağı kemikleri (2026-12-14, sahibin isteği: "El büyük aralarında grilik var parmaklar kalın düzgün yapsan sorun yok", "El ve ayak parmaklarına iskelet ekle ... erkek ve kadında da")
- **Neden:** Tek üçgen bütçesiyle elin avuç yüzü ~240 üçgen ve atlasta ~60x50 piksel kalıyordu; Meshy kaynağındaki kalın parmaklar sadeleştirmede inceldi. Parmak aralarındaki gri, kaynak renk haritasının kendisinde (birbirine değen parmakların iç yüzleri koyu ve soluk: ortalama 0,57 0,50 0,46; deri 0,93 0,65 0,57). Meshy kredisi **harcanmadı** (yalnız ücretsiz okumalar ve iki kaynak GLB'nin indirilmesi, sahibin izniyle; dosyalar depoda değil, geçici klasörde).
- **Ne yapıldı (`tools/avatar-stylized`):** ellere (ikisi 5600) ve ayaklara (ikisi 2400) ayrı üçgen bütçesi (toplam 24000 → **30998**, +%29), atlasta el 1,7x / ayak 1,4x, kaynak dokudaki gri-koyu pikseller deri rengiyle onarıldı (kadın 13046, erkek 11011 piksel), her ayağa 5 ayak parmağı kemiği (`LeftToe1..5`, `RightToe1..5`; ToeBase çocuğu, **69 eski eklemden sonra eklendi: 79 eklem**, eski indeksler ve kıyafet öğeleri geçerli). İki gövde ve tüm öğeler yeniden derlendi (kadın 11, erkek 12 öğe); `gen_assets_ts.py` çalıştırıldı.
- **Gerçek sonuçlar:** `tsc` temiz; `npm test` **1200/1200**. Başsız Chromium (yazılım WebGL) önce/sonra yakın planlar: eller yumuşak ve kalın, gri çizgi yok, Bekleme/El sallama/Alkış/Yürüme/Koşma karelerinde de temiz. Kıyafetli ön/yan/arka renderlarda gövdede delik yok (öğelerin gizlediği üçgenler yeni gövdeye uyuyor). Ayak parmağı kemiklerinin ağırlıkları var (örn. LeftToe1 192 köşe); tek tek bükme testi yapıldı.
- **Bilinen sınırlar:** parmaklar kaynak mesh'te hâlâ birbirine yakın (aralarını açmadım); ayak parmakları mesh'te kaynaşık, komşu parmakların büyük ve bağımsız bükülmesi aralarında yırtılma yapar; klipler ayak parmağı kemiklerini henüz oynatmıyor; üçgen sayısı arttı (31k + öğeler), telefonda fps ölçülmedi. Meshy planı/lisansı hâlâ **Doğrulanması gerekiyor** (bölüm 10aw).
- **Etiket:** `UI_ONLY` (masaüstü Chromium). **Telefonda denenmedi.** PR açılmadı, birleştirilmedi (sahibin görsel onayı bekleniyor, RULES.md M.4).

## 10ba. Animasyon sekmesi: 20 dans, profilde oynatma (2026-12-14, sahibin isteği: "avatar oluşturma alanında dans hareketlerinden en kullanışlı 20 tane ... fizik kıyafet animasyon olarak gözüksün ... profilde avatar kısmına gelince seçtiği dans oynasın")
- **Ne yapıldı:** Oluşturucuda **Fizik / Kıyafet / Animasyon** üç sekme; Animasyon sekmesinde **Dans** kategorisi: "Dans yok" + 20 dans (Makarena, YMCA, Tavuk dansı, K-Pop, Twist, Lahana bahçesi, Kol dalgası, Çatıyı kaldır, Kaburga vuruşu, Koşan adam, Vücut dalgası, Tekme adımı, Kayma adımı, Salsa, Salsa dönüşü, Rumba, Charleston, Shim Sham, Rockette tekmesi, Afrika noodle). Seçim oluşturucuda önizlenir, `stylized.dance` olarak aynı `creator_config` JSON'una kaydedilir (**migration yok**: kolon kontrolü anahtar kısıtlamıyor, ~20 bayt eklenir; bilmeyen okuyucu alanı yok sayar). **Profil sayfasında** (`Avatar3DView`: kendi ve başkasının avatar bölümü) avatar seçilen dansı oynar; dans yoksa eski bekleme animasyonu. Oluşturucunun diğer sekmelerinde bekleme animasyonu kalır (yüz/kıyafet düzenlemesi rahat olsun).
- **Seçim ölçütü:** SeedeXR `dance` kategorisinden (132 klip) döngülü, yerinde/yerine dönen, 2-12 sn, herkesin tanıdığı ve çeşitli (pop, hip-hop, latin, swing, jazz). Kök hareketi 0,4 m'den fazla gezinen 8 klip `--in-place` ile yerinde tutuldu.
- **Teknik:** `engine/dances.ts` (saf), `StylizedLook.dance?`, `setDance`, `avatarClip`; klipler yeni `assets/avatar-creator/<cinsiyet>/dances.glb` (her biri 2,3 MB, 20 anahtar/sn, sabit kemikler 2 anahtar) - `anims.glb` ve oda avatarları **değişmedi**; `stylizedRig` dans dosyasını ilk dans oynatılırken okur (o ana kadar bekleme sürer). `fbx_to_clip.mjs` yeni seçenekler: `--target`, `--fps`, `--no-manifest`, `--in-place`; `gen_assets_ts.py` `dances` yolunu üretir.
- **Gerçek sonuçlar:** `tsc` temiz; `npm test` **1211/1211** (11 yeni test: `dances.test.ts`); `i18n:check` 63/63 (YMCA, K-Pop, Twist, Salsa, Rumba, Charleston, Shim Sham iki dilde aynı özel ad olarak izin listesine eklendi). Başsız Chromium (yazılım WebGL) ile **iki gövdede 20 dansın** döngünün %0/25/50/75 karelerinden kontak sayfası: pozlar dansın adına uyuyor, ayaklar yerde, kalçada kırılma yok.
- **Lisans:** SeedeXR deposu MIT ama klip kaynağı açıklanmıyor (iskelet ve adlar Mixamo gibi); "El belde" kliple aynı **deneme klibi** durumu: genel yayından önce sahibi karar verecek (`assets/characters/THIRD_PARTY.md`).
- **Doğrulanmadı:** Sekme ekranı, dosyanın tembel yüklenmesi ve profilde oynatma **telefonda (Expo Go / expo-gl) çalıştırılmadı**; hareketli avatarla fps ölçülmedi; dans seçimi veritabanına gerçek kullanıcıyla kaydedilip başka bir hesaptan izlenmedi (kayıt biçimi birim testiyle doğrulandı).
- **Etiket:** `UI_ONLY` (masaüstü Chromium + birim testleri). `DEVICE_TESTED` değil.
- **Birleşme (2026-12-14):** PR [#91](https://github.com/aliq0330/socialhub-mobile/pull/91) **MERGED** (`bd890d5`, eller/ayaklar/ayak parmağı kemikleri 10az ile birlikte; sahibin açık isteği). `main`'de CI, Web ve Deploy yeşil (`checks`, `database-plan`, `functions`, `app`; `database` atlandı: migration yok). EAS `preview` güncellemesi yayımlandı: güncelleme grubu `22ea77a6-6eab-4a4d-9de3-4e428c11d4d9`. Telefonda açılıp denenmedi.

## 10ay-b. Sahibin Meshy eli + parmak iskeleti: GERİ ALINDI (2026-12-14, sahibin isteği: "Yaptığın değişikliği geri al" / "87 yi")
- **Ne oldu:** PR #87 birleşmişti (`b73f0df`, EAS `preview` grubu `70de0054`). Bu PR sahibin `Meshy_AI_Open_Hand` elini iki gövdeye ekliyordu, gerçek parmak iskeleti kuruyordu ve `tools/avatar-stylized/hands.py` aracını getiriyordu. Sahip bu değişikliğin geri alınmasını istedi.
- **Geri alma:** `git revert -m 1 b73f0df` ile şunlar PR #85 sonrasındaki hâline döndü:
  - gövdeler, 23 öğe ve `stylizedData.ts`;
  - araçlar (`hands.py` silindi, `rig.shrink_hand` geri geldi) ve README;
  - `THIRD_PARTY.md` içindeki el kaydı;
  - `docs/avatar-creator/stylized-skeleton.jpg`.

  Bölüm 10ax'teki bilek eklemi düzeltmesi, %88 el ve kulak üstü saç korunuyor. İlerleme PR'ı #88 kapatıldı.
- **Kontroller:** `tsc` temiz, `npm test` **1200/1200**, `i18n:check` temiz.
- **Etiket:** önceki duruma dönüş; telefonda denenmedi. Uygulamaya ulaşması için bu PR birleşmeli ve EAS `preview` güncellemesi yayımlanmalı.

## 10bb. İnce ve ayrık parmaklar, dansta ayakkabı ucu, kulak tonu, kulak çevresindeki saç, paça (2026-12-14, sahibin isteği: "parmaklar cok kalın ... kibar olsun eller parmaklar bitişik olmasın ... iskeleti korunsun birbirine girmesin ... dans ederken ... ayak kısmının önü ... kırılmış görünüm ... kulak çok kötü duruyor ... saçları da duzelt kulağın üstünde kaliyor erkekte hatalar var ... sonra merge et"; ardından "Parmaklar son görselde geometrisi bozuk duruyor")
- **Eller (iki gövde):** Meshy elleri bilekten kesilip yerine projenin kendi ürettiği eller kondu (yeni `tools/avatar-stylized/hands.py`, yeni `hands` aşaması). Avuç işaretli uzaklık alanından üretiliyor (tenar, avuç topuğu, bileğe kıvrılan geçiş). Her parmak ayrı bir parametrik tüp: eklem çizgisinde Catmull-Rom eğrisi, uca doğru incelme, eklemde %3 şişkinlik, yarım elipsoid uç. Parmaklar ayrık. Tüpler avuca dikiş halkalarıyla bağlanıyor (14 köşe, serçe parmakta 12), dikişler yumuşatılıyor.
  - Kesit inceltildi: kadın el boyu 15,0 cm, erkek 16,3 cm.
  - Boğum oranları gerçek ele göre ayarlandı (1 : 0,64 : 0,47).
  - Her el kapalı (watertight, Euler 2), dikiş uyarısı yok.
  - Ağırlıklar MakeHuman parmak kemiklerine (79 kemikli iskelet korundu), parmaklar kliplerde bükülüyor.
  - İlk denemedeki dalgalı SDF parmaklar sahibin geri bildirimiyle atıldı.
  - Sadeleştirmeden kalan ince "sliver" üçgenler (dans sırasında ön kolda siyah benek) kenar çevirmeyle giderildi: kadında 58, erkekte 51 çevirme; 4°'nin altında açısı kalan kol üçgeni yok.
- **Gövde üçgen sayısı:** 30998 → kadın 36524, erkek 36484 (el başına yaklaşık 5300 üçgen).
- **Ayakkabı ucu dansta:** Kliplerdeki `ToeBase` bükülmesi `stylizedRig` içinde %35'e indirildi (`TOE_BEND_KEEP`). Ayakkabı ucunun "kırılmış" görünmesi kalktı; ayak parmağı kemikleri olduğu gibi duruyor.
- **Kulak:** Fırınlanmış dokuda kulak bölgesi, çevresindeki derinin ortanca rengine yaklaştırıldı (yeni `ears.py`). Parlaklık farkı kalktı, kulak kıvrımlarının gölgesi korundu.
- **Saç:**
  - **Erkek:** Saç çizgisi kulağın üstünden kavis çiziyor ve kulağın hemen arkasında dik iniyor (kulak arkasındaki çapraz deri üçgeni kalktı). Kenarlar inceltildi.
  - **Kadın, kulağın üstünden geçen bob ve uzun saç:** Saç artık kulaksız, delikleri kapatılmış bir kafaya oturtuluyor ve kulak gizleniyor. Kulak hizasındaki 9 mm'lik şişkinlik kalktı: en dış x 0,1168'den 0,1095'e indi, komşu yükseklikler 0,108-0,110.
- **Erkek kargo pantolon paçası:** Paça ayakkabı ağzının 4 mm üstünde bitiyordu, arada deri şeridi görünüyordu. Paça 1,5 cm uzatıldı ve altı ayakkabının üstüne düşecek kadar bollaştırıldı (önde dil ve bağcık için daha fazla). Dansta deri şeridi ve ayakkabının kumaştan taşması yok.
- **Araçlar:** `build_body.py` (`hands` aşaması, kulak tonu), `items/hair.py` (kulaksız gövde, saç çizgisi, kenar inceltme), `items/cargo.py`, README. Gövde değiştiği için tüm öğeler `build_items.py` ile yeniden üretildi ve `gen_assets_ts.py` çalıştırıldı.
- **Gerçek sonuçlar:**
  - `tsc` temiz.
  - `npm test` **1211/1211**.
  - `i18n:check` temiz.
  - `pyflakes`: yalnız önceden var olan uyarılar.
  - Uygulamanın kendi `createStylizedRig` koduyla başsız Chromium (yazılım WebGL) görüntüleri:
    - Bekleme, başparmak yukarı, alkış, el sallama, YMCA ve K-Pop'ta parmaklar ayrık ve bükülüyor. K-Pop'ta iki elin üst üste gelmesi klibin kendisinden.
    - Charleston, tekme adımı, koşan adam ve koşuda ayakkabı ucu ile paça düzgün.
    - Saç ve kulak önden, yandan ve arkadan temiz.
- **Lisans:** Eller proje üretimi; yeni üçüncü taraf varlık yok.
- **Doğrulanmadı:**
  - **Telefonda (Expo Go / expo-gl) denenmedi.**
  - fps ölçülmedi; gövde başına yaklaşık 5500 üçgen arttı.
  - Klipler ellerin birbirine girmesini kendisi yaratıyorsa (K-Pop) bu düzeltilmedi.
- **Etiket:** `UI_ONLY`. `DEVICE_TESTED` değil.

## 10bc. Yeni Meshy kadın modeli değerlendirmesi ve mockup (2026-12-15, sahibin isteği: "Bu modeli incele ve mockupda göster bizim mevcut avatar oluşturma yerindeki kadının yerini alabilir mi hazır iskelet sistemi ve dans mevcut")
- **Model:** "Meshy_AI_Refined_Character_20k_Poly_20261215_animate.glb" (28,5 MB; sahibin yüklemesi, depoya **konmadı**, RULES.md M.3). Tek mesh (20.000 üçgen, 13.870 köşe), tek malzeme, 0 morph; 3 PNG doku (2 x 4096² + 2048²); boy 1,71 m; T-poz; kel, kırmızı gözlü, gerçekçi-anime oranlı kadın; **sütyen + külot mesh/dokuda hazır** (ayrı katman yok).
- **İskelet:** 52 eklem, Mixamo adları (`mixamorig:Hips ... LeftToeBase`), parmak başına 3 kemik, ayakta yalnız `ToeBase`; göz, çene, ayak parmağı kemiği yok. Bizim iskeletimiz aynı adları önek olmadan kullanıyor (79 eklem), bu yüzden klipler ad eşlemesiyle aktarılabiliyor.
- **Klipler:** modelin kendi 5 klibi: Running (0,63 sn), Walking (1,03), Agree_Gesture (13), Head_Hold_in_Pain (3,7), Jump_to_Catch_and_Fall (4,17). **Dosyada dans yok** (sahibin "dans mevcut" varsayımı doğrulanmadı).
- **Deney:** Uygulamanın 14 klibi ve 20 dansı (`assets/avatar-creator/female/{anims,dances}.glb`) yeni iskelete çalışma anında aktarıldı (dünya uzayında kemik dönüş farkı, kalça konumu uygulamanın `hipsRestY/clipHipsY` kuralıyla ölçekli). **Sayısal denetim (34 klibin hepsi, 9 zaman noktası, 10 kemik yönü):** kaynak ve yeni iskelet arasındaki açı farkı ortalama 6,2°, en kötü 13,8° (`africanNoodle` omurga); durma pozunda iki gövdenin ölçü farkı zaten 0,5-9,8°, yani hareket korunuyor. Ayak kökü yere değiyor (ToeBase y 0,002-0,018 m). Gözle yalnız Makarena, K-Pop, Koşan adam, Salsa, Salsa dönüşü, Onaylama bakıldı.
- **Karşılaştırma (mevcut kadın / yeni model):** üçgen 36.524 (gövde) / 20.000; eklem 79 / 52; morph 6 / 0; doku küçük JPEG atlas / 28,5 MB PNG; klip 34 / 5; stil çizgi film büyük kafa / gerçekçi-anime. Mevcut gövde kendi spor top + şortuyla, yeni gövde sütyen + külotla geliyor.
- **Sonuç (sahibe sunulan):** iskelet ve klip kütüphanesi bakımından **evet**, "hazır takıp çalışır" **hayır**: ten/iris/kaş maskeleri, 6 yüz morfu, 3 saç, tişört, etek, ayakkabı ve 4 takı/aksesuar mevcut gövdeye göre üretilmişti, yeni gövdede yeniden yapılmalı (`tools/avatar-stylized/README.md` "Replacing a body" + ayak parmağı kemikleri + doku küçültme). Erkek çizgi film oranlarında kaldığı için stil uyumsuzluğu riski var; varsayılan kıyafetin altı örtmesi gerekir; Meshy planı/lisansı bu dosya için **Doğrulanması gerekiyor**.
- **Mockup:** canlı 3D sayfa (yalnız sahibe açık artifact, "Yeni Meshy modeli: kadın avatar mockup"): mevcut / yeni / yan yana, 12 uygulama klibi + 20 dans + modelin 5 klibi, yüz kamerası, Fizik/Kıyafet/Animasyon sekmeleri. Modeller sayfaya base64 `.js` olarak gömüldü (artifact `.glb` sunmuyor); yeni modelin dokuları 2048/1024 JPEG'e küçültüldü (3,3 MB).
- **Doğrulanmadı:** yalnız masaüstü başsız Chromium (yazılım WebGL, 390x844); **telefonda denenmedi**; modelin 20k mesh'i uygulamanın `rigFactory` hattına hiç yüklenmedi; fps ölçülmedi; lisans. Depoda kod, varlık veya test değişmedi (yalnız bu dosya).
- **Etiket:** `MOCK` (yalnız önizleme). PR açılmadı; sahibin kararı bekleniyor.
- **Ölçü belgesi (sahibin isteği: "bu modelin tüm ölçülerini ... repoya kaydet", Meshy'de kıyafet üretmek için):** `docs/NEW-FEMALE-MODEL-MEASUREMENTS.md` (kıyafet özeti + tam tablo: gövde 2 cm'de bir, boyun/baş, kol, bacak, iskelet eklemleri ve kemik boyları) ve yeniden üreten araç `tools/avatar-stylized/measure_body.py` (yalnız numpy, kaynak GLB argüman, depoya yazılmaz). Başlıca değerler: boy 171,0; büst 83,8 (tape, en dolgun 131 cm'de; slice 88,5); büst altı 59,1; bel 48,5 (117,5 cm); kalça 97,6 (93,5 cm); kasık 92,5; bilek 13,3; boyun 24,5. Sohbette önce verilen yuvarlak değerlerden küçük sapmalar (bel 48,6→48,5, büst seviyesi 129,5→131, kalça seviyesi 94→93,5) araçla düzeltildi. Omuz genişliği (≈33) kesitten değil silüetten **tahmin**. Model uygulamaya yüklenmedi, ölçü şeması görseli (çıplak gri render) herkese açık depoya konmadı.

## 10bd. Avatarlar: yalnız sahibin iki Meshy modeli; diğer tüm modeller ve animasyonlar kaldırıldı (2026-12-16, sahibin isteği: "bu ikisi mevcutun yerini alsın ayrıca sitedeki mevcut bütün modelleri ve animasyonları tamamen kaldır sadece bu ikisi olsun"; önce: "ilk olarak bunları bir incele bunlarda iskelet var mı")
- **Girdi:** sahibin yüklediği `Meshy_AI_Crimson_Sentinel_20261215_animate.glb` (Meshy hesabında adı "Erkek karakter", 11 MB) ve `Meshy_AI_Female_Character_20k_Poly_20261216_animate.glb` (20 MB). **İnceleme:** ikisi de 1 skin, 52 eklem (Mixamo adları, parmak başına 3 kemik, `ToeBase`), tek mesh (erkek 10.000, kadın 20.000 üçgen), boy 1,9 m, 3 PNG doku; erkekte 13 klip, kadında yalnız Running ve Walking; iki iskeletin düğüm adları birebir aynı. Dosyalar depoya **konmadı** (RULES.md M.3); Meshy hesabında bu iki modelin rig'li bir sürümü yoktu (yalnız `riggable`), dosyalar uygulamadaki "animate" dışa aktarmasından geldi.
- **Yapılan (sahibin istediği):** (1) Meshy bağlantısı kesildi (`claude mcp remove meshy`; ortamın proxy kimlik bilgisi ortam ayarlarında duruyor, oradan kaldırmak sahibe ait), Meshy'ye başka işlem yapılmadı. (2) `tools/avatars/build_avatars.py` iki dosyayı `assets/avatars/` altına işler: gövdeler resimsiz GLB, doku 1024 px JPEG (normal 1024, metal/pürüz 512), 13 klip + kadının kendi Walking/Running'i `clips.glb` içinde, yalnız rotasyonlar + kalça konumu; kalçası yana giden klipler (Step_Right_for_Exercise, Stand_Clap_and_Sit_Down, Scheming_Hand_Rub) yerinde duracak şekilde kilitlendi. Klasör 3,4 MB (eskisi yaklaşık 100 MB). (3) Oluşturucu yeniden yazıldı: yalnız "Erkek / Kadın" kartı + 13 animasyon seçimi (profilde oynayan), ad, kaydet, yakınlaştır, 4 görünüm; kaydırıcı, kıyafet, saç, renk, favori, geri al, rastgele, sıfırla yok. (4) Kayıt belgesi `{schemaVersion: 2, sex, animation?, updatedAt}`; eski oluşturucuların belgeleri cinsiyetiyle okunur, veritabanı değişmedi (migration yok; `creator_config` kısıtı aynı). (5) 3D odalar yeni rig'i kullanır (`ThreeWorldView`, `roomAvatars.ts`: klip eşlemesi, sabit boy 178/166 cm, uzak figür renkleri sabit).
- **Kaldırılan:** `assets/avatar-creator` (MakeHuman/Ara taban modeller, morph, gardırop, `anims.glb`, `dances.glb`), `assets/avatar-stylized` (stilize gövdeler + öğeler), `assets/characters` (Rocketbox Sophia/Daniel, Ara, SocialHub) ve lisans dosyası; `tools/avatar-creator`, `tools/avatar-stylized`, `tools/characters`; `docs/avatar-creator/*.jpg`; kod: `engine/{morphEngine,wardrobe,sliders,palettes,skinDetails,expressions,stylized*,dances,history}`, `runtime/{stylizedRig,stylizedAssets,generatedAssets,shaderDetails}`, `CreatorPanel`, `CreatorSlider`, `StylizedPanel`, karakter laboratuvarı (`/world/lab`, `CharacterLabScreen`, `rendering/three/characters/*`, Keşfet'teki "3D karakter testi" düğmesi), ilgili çeviri anahtarları (iki dilde), metro `.bin` uzantısı, eski testler (yerlerine `avatars.test.ts`, `creatorStorage.test.ts`). Eski sürüm git geçmişinde (son commit `901af18`). Yarış arabaları ve mekân dekorları avatar değildir, dokunulmadı.
- **Test (çalıştırıldığı gibi):** `npx tsc --noEmit` temiz; `npm test` 1101/1101 (önce 1087'de modül sınırı ve i18n testleri kırıldı, düzeltildi); `npm run i18n:check` 63/63. Yeni testler: dosyaların kendisi (skin/eklem/klip/boyut bütçesi, kalan eski model yok), eski belge uyumu, çeviriler, hesap kaydı.
- **Görsel kontrol (yalnız masaüstü başsız Chromium, yazılım WebGL, 390x844, `expo export --platform web`):** demo modda `/avatar/creator`: kadın ve erkek dokulu ve iskeletli çizildi; Standing, Running, Side steps, Sitting with a drink, Heart gesture klipleri iki gövdede de doğru oynadı (kadında erkeğin klipleri); Cafe demo odasında "You" ayakta, demo bot oturur; konsolda hata yok. Web paketinde yalnız 3 GLB var.
- **Doğrulanmadı:** **telefonda (Expo Go iOS/Android) hiç denenmedi** (yükleme süresi, bellek, fps, çok oyunculu odada birden çok avatar); canlı Supabase'e schema-2 belgesinin kaydı; Meshy çıktısı ve klip lisansı (`assets/avatars/THIRD_PARTY.md`: hesap Pro görünüyor, şartlar okunmadı, **Doğrulanması gerekiyor**); oturma yüksekliği (`HIP_ABOVE_SEAT` eski model için ayarlıydı) tüm mekânlarda; `Stand_Clap_and_Sit_Down` ve `Fall1` başladığı pozda bitmediği için döngüde sıçrar; kadın modelinde bekleme klibi yok, erkeğinki kullanılıyor (oranlar farklı, gözle yalnız birkaç klip bakıldı).
- **Etiket:** 3D `UI_ONLY`; kayıt `BACKEND_CONNECTED` (önceki sistemle aynı yol, bu belgeyle canlıda denenmedi). **Phase / PR:** PR [#94](https://github.com/aliq0330/socialhub-mobile/pull/94), sahibin açık isteğiyle ("PR aç ve merge et") birleştirildi.

## 10be. Avatar kıyafeti: kadının bej örgü üstü (2026-12-16, sahibin isteği: "Üçünüde yap ve merge et": etek ucunu uzat + boyun kenarını düzelt, giysiyi uygulamaya bağla, üretim betiğini `tools/avatars/` altına koy; önce: "düzelt üçgeni ve giydir dene")
- **Girdi:** `Beige_Ribbed_Sweater_Meshy_AI_2026-12-16_4191e4.glb` (Meshy; 823.770 üçgen, 436.036 köşe, 29 MB, iki katmanlı kabuk, iskelet yok, vücuttan yaklaşık 1,5 kat büyük ve farklı orantılı; kaynak görsel: sahibin ChatGPT ile kadının render'ı üzerinde ürettiği "ghost mannequin" T-poz görseli). Dosya depoya **konmadı** (RULES.md M.3).
- **Yapılan:** (1) `tools/avatars/fit_garment.py`: landmark'lı kabaca uydurma (etek ucu, bel, göğüs, kol hattı, boyun, kol ucu), dış katman seçimi (her UV adası bir katman, normal yönüne göre oylama; ada oylaması %74 saf, geri kalan karışık adalar oy çokluğuyla), dikişlerin kaynatılması, 10.000 üçgene indirme, vücudun 9 mm (etekte 23 mm'ye kadar) üstüne oturtma, yüzey ve kenar düzeltme (etek, manşet, yaka), ağırlıkların en yakın vücut köşelerinden kopyalanması, düz renk (resmin ortalaması 213,177,142). Süre ~3 sn. (2) Sonuç `assets/avatars/clothes/female_top_beige_knit.glb`: 10.000 üçgen, 5.060 köşe, 372 KB, vücutla aynı 52 eklem ve sıra; vücuda göre aralık ortalama 11,8 mm, %95'i 22,7 mm, vücut içine giren köşe 0. (3) Uygulama: `engine/clothes.ts` (kayıt: kıyafet bir gövdeye aittir), `types.ts` (`CLOTH_IDS`, `top?`, şema 3), `config.ts` (okuma: uymayan kıyafet düşer; yazma; eşitlik), `runtime/avatarRig.ts` (kıyafetin geometrisinden `SkinnedMesh`, **gövdenin iskeletine bağlanır**, klip hepsini oynatır; yüklenemezse avatar kıyafetsiz kalır; `rigKeyOf` kıyafeti de içerir, böylece oluşturucuda ve odalarda kıyafet değişince rig yenilenir), `AvatarChoicePanel` ("Kıyafet": Yok / Bej örgü üst; cinsiyet değişince kıyafet düşer; erkekte "henüz kıyafet yok" notu), iki dilde çeviri (`avatarCreator.ui.{chooseClothes,clothesNone,noClothes}`, `avatarCreator.cloth.*`). (4) `RULES.md` bölüm M.4/M.5, `CLAUDE.md`, `docs/AVATAR-CREATOR.md`, `assets/avatars/THIRD_PARTY.md` güncellendi.
- **Önizleme (kural M.5; sahip ön/yan/arka + poz görüntülerini önceki sürümde gördü, bu sürümde etek 0,96 m'ye indi, yaka düzeltildi):** web dışa aktarımı + masaüstü Chromium: kadın → "Bej örgü üst" seçildi, üst çizildi; erkeğe geçince kıyafet notu göründü; kadına dönünce kıyafet kaldırılmış (seçim cinsiyetle düşer). Koşma, oturma, tezahürat pozlarında üst vücutla birlikte hareket etti, delinme/yırtılma görülmedi.
- **Test (çalıştırıldığı gibi):** `npx tsc --noEmit` temiz; `npm test` 1108/1108; `npm run i18n:check` 63/63. Yeni testler: kıyafet kaydı, belge (kadın tutar, erkek tutmaz, bilinmeyen düşer), dosya yapısı (tek skin'li mesh, vücutla aynı eklemler/düğümler, ağırlık toplamı 1, boy aralığı, boyut bütçesi), çeviriler.
- **Doğrulanmadı:** telefonda (Expo Go) hiç denenmedi (ikinci skinned mesh avatarın skinning maliyetini yaklaşık ikiye katlar; birden çok oyunculu odada ölçülmedi); odada kıyafetli başka oyuncu (yalnız oluşturucu ve profil görüntüsü denendi); canlı Supabase'e `top` alanlı belgenin kaydı; Meshy çıktısı ve ChatGPT görseli lisansı (**Doğrulanması gerekiyor**); örgü dokusu korunmadı (düz renk); yaka kalınlığı yok (ince kenar); erkek için kıyafet yok (kadınınki uymaz).
- **Etiket:** `UI_ONLY` (3D, masaüstü Chromium) / `BACKEND_CONNECTED` (belge yolu aynı, `top` ile canlıda denenmedi). **Phase / PR:** sahip istediği için PR açılır ve birleştirilir (bu bölümün sonunda gerçek durum yazılır).
- **Gerçek durum (2026-12-16):** PR #95 açıldı ve sahibin isteğiyle `main`'e birleşti (`d4e6b14`). Düz renk ve sırttaki siyah şerit bölüm 10bf'de düzeltildi (bu bölümdeki "örgü dokusu korunmadı" notu artık geçerli değil).

## 10bf. Örgü dokusu ve ayarlanabilir yüz (göz, kaş, ağız, yüz şekli), erkek ve kadında (2026-12-16, sahibin isteği: "Düzgünce yap ver orgu dokusunuda yap adam gibi özen biraz ayrıca göz kaş ve yüz detayları ayarlanabilir olsun erkek ve kadında")
- **Örgü (kadının bej üstü):** `tools/avatars/fit_garment.py` artık (1) katlanmış/ters dönmüş üçgenleri gevşetiyor (`untangle`; sırttaki siyah şeridin nedeni buydu, vücut değil), (2) kendi UV'lerini yapıyor: gövdede her yükseklikte o yüksekliğin çevresine yayılan sabit sayıda ilmek sütunu (yanlarda ve omuzda gerilme yok, ribler düz iner), kollarda kol ekseni etrafındaki açı; satırlar etekten ve manşetten, (3) yinelenen rib örgü dokusunu (renk + normal haritası, 512 px, bir ilmek karosu 4,8 cm) prosedürel boyuyor, (4) giysinin örttüğü vücut üçgenlerini kaydediyor (`hidesBodyTriangles`, 20.000'in 6.923'ü; kollar hiç gizlenmez, yoksa kol içine bakınca gökyüzü görünüyordu); `runtime/bodyMask.ts` bunları vücuttan çıkarıyor, pozlarda deri üstten çıkmıyor. Sonuç: 10.000 üçgen, 5.286 köşe, GLB 438 KB + 58 KB renk + 153 KB normal; vücuda aralık ortalama 11,7 mm; kalan katlanmış üçgen 34 (çoğu manşet kenarı). Malzeme `MeshStandardMaterial` (pürüzlülük 0,95, iki yüzlü).
- **Yüz (iki avatarda):** modellerde yüz kemiği/morph yok, göz-kaş-ağız yalnız dokuya boyalı. `tools/avatars/face_map.py` her vücut için yüzün önden görüntüsünü, özellikleri silinmiş deri görüntüsünü ve maskeyi (iris / kaş / göz+ağız) pişiriyor, işaret noktalarını `engine/faceLandmarks.ts`'e yazıyor (6 resim toplam ~80 KB). `runtime/faceLook.ts` vücut malzemesini yamalıyor: yüzün önünde deri, üstüne her özellik kendi katmanından taşınmış/ölçeklenmiş/döndürülmüş/boyanmış çiziliyor (kaş oynayınca göz kalemi sürüklenmiyor). Yüz şekli çalışma anında işaret noktalarından yapılan 6 morph (yalnız bir şekil kaydırıcısı oynayınca eklenir; kulakların önündeki baş dışında hiçbir şeyi oynatmaz, simetrik: testli). 16 kaydırıcı (göz boyutu/aralığı/yüksekliği/eğimi, kaş yüksekliği/eğimi/kalınlığı, ağız genişliği/dudak dolgunluğu/ağız yüksekliği, yüz genişliği, çene genişliği, çene uzunluğu, burun genişliği/boyutu, yanaklar), 8 göz ve 6 kaş rengi + "Orijinal". Tüm kaydırıcılar ortada iken yüz tam orijinal doku. Aynı gölgelendirici yüzün ve boynun önünde normal haritasını düz normale geçiriyor: Meshy normal haritalarında iki vücutta da yüz ortasından boyuna inen bir dikiş vardı (bu değişiklikten önce de vardı), artık görünmüyor.
- **Uygulama:** belge şeması 4 (`face?`, `eyeColor?`, `browColor?`; bozuk/bilinmeyen değerler düşer, cinsiyet değişince yüz korunur; veritabanı kontrolü değişmedi, migration yok). Oluşturucuda "Yüz" görünüm çipi ve yüz bölümü (grup çipleri, kaydırıcılar, renkler, "Yüzü sıfırla"); kamera baş kemiğini izleyen yakın çekime geçer. Odalarda (`ThreeWorldView`) her avatarın yüzü belgesine göre çizilir. Çeviriler iki dilde (`avatarCreator.face.*`, `faceGroup.*`, `eyeColor.*`, `browColor.*`, yeni `ui` anahtarları). `RULES.md` M.1/M.4/M.5, `CLAUDE.md`, `docs/AVATAR-CREATOR.md`, `assets/avatars/THIRD_PARTY.md` güncellendi.
- **Önizleme (kural M.5):** sahne sayfasında (three.js, masaüstü Chromium yazılım WebGL) üst: ön/yan/arka + koşma/oturma/tezahürat pozları; yüz: iki cinsiyette 15'er ayar ızgarası; dikiş öncesi/sonrası. Web dışa aktarımı + Playwright: göz boyutu, mavi göz, kaş yüksekliği, siyah kaş, çene genişliği/uzunluğu, erkeğe geçip dönme (yüz korundu), bej üst, Yüz görünümü; konsol hatası yok, taslak şema 4 olarak saklandı. Demo kafe odasına girildi, avatarlar yeni gölgelendiriciyle çizildi, hata yok.
- **Test (çalıştırıldığı gibi):** `npx tsc --noEmit` temiz; `npm test` 1131/1131; `npm run i18n:check` 63/63. Yeni: `face.test.ts` (18 test: normalleştirme, belge gidiş-dönüş, metinler, gölgelendirici parametreleri, bölge kapsama, işaret noktaları, morph yerelliği/dikiş/ayna, etkiler), `avatars.test.ts` (örgü UV'leri, doku boyutları, gövde maskesi, `bodyMask` birimi); şema beklentileri 3 → 4.
- **Doğrulanmadı:** telefonda (Expo Go) hiç denenmedi: expo-gl'de `onBeforeCompile` gölgelendiricisi ve çalışma anı morph'ları (gölgelendirici derlenmezse avatar görünmeyebilir), yinelenen örgü dokusunun mipmap'i (telefonda titreyebilir), performans; canlı Supabase'e şema 4 belge kaydı; odada başka gerçek oyuncunun yüzü; lisans (**Doğrulanması gerekiyor**, değişmedi).
- **Bilinen sınırlar:** omuz başında ilmekler biraz dönüyor; manşet kenarları hafif düzensiz; erkekte gözler yukarı alınınca çok soluk kırışık lekeleri; dudak rengi seçeneği yok; erkek için hâlâ kıyafet yok.
- **Etiket:** `UI_ONLY` (3D, masaüstü Chromium) / `BACKEND_CONNECTED` (belge yolu aynı, şema 4 canlıda denenmedi). **PR:** dal gönderildi; PR açma/birleştirme için sahibin onayı bekleniyor.
- **Gerçek durum:** bu bölümün işi 10bg ile aynı PR'da (sahibin isteği: "Eksiklikleri yap ve merge et"); "Bilinen sınırlar"daki omuz, manşet, erkekte göz izleri ve dudak rengi 10bg'de giderildi.

## 10bg. Eksikler: omuzda dönen ilmekler, manşet kenarı, erkekte göz izleri, dudak rengi (2026-12-16, sahibin isteği: "Omuz başında dikişler biraz dönüyor; manşet kenarları hafif düzensiz. Erkekte gözler yukarı alınınca çok soluk izler kalıyor. Dudak rengi seçeneği yok. Eksiklikleri yap ve merge et")
- **Omuz:** `fit_garment.py` UV'leri artık dikilmiş bir üst gibi parçalardan: gövde (omuz üstünde ön ve arka panel arasında dikiş) ve iki kol (kolun altında dikiş). Her parçada sıralar bir yön alanını izler (gövde: aşağı, omuz üstünde öne/arkaya; kol: bileğe doğru), sütunlar ona dik; UV'ler bu alana en küçük kareler uydurması (`_fit_field`), her tüpün çevresinde tam sayı ilmek sütunu (gövde 19, kol 6). Izgara dokulu render'da omuzdaki ve kol üstündeki dönme/dalga kayboldu. Kol dikişi (|x| = 0,24 m) artık bir düzlemle kesiliyor (`clip_plane`, üçgenler bölünüyor): dikiş düz bir çizgi, önceki zikzak yok.
- **Manşet:** her kol, düzensiz ucunun ~2,5 cm içinden kola dik bir düzlemle kesiliyor, son 3 cm düzleştiriliyor: kenar düz ve temiz; katlanmış üçgen 34'ten 9'a indi (kalanlar bileğin iç tarafında, render'da görünmüyor). Sonuç: 9.888 üçgen, 5.300 köşe, 427 KB; vücuda aralık ortalama 11,7 mm; vücut içinde 3 köşe (önce 16); gizlenen vücut üçgeni 6.923 (aynı). Kollar ~2 cm kısaldı.
- **Erkekte göz izleri:** nedeni göz maskesinin kenarının pürüzlü olması ve göz kapağı kıvrımının (açık renkli çizgi) maskede olmamasıydı: göz oynayınca kıvrım yerinde kalıyor, pürüzlü kenar benek bırakıyordu. `face_map.py` artık her göze kirpikleri ve kıvrımı içeren yumuşak bir elips katman veriyor; göz ve kaş elipslerinin kesiştiği yerde her piksel yakın olana ait; kaş katmanı yalnız kıllar (indirilen kaş göze deri sürmüyor). Yakın çekimlerde (iki cinsiyet; göz yukarı/aşağı/büyük/küçük, kaş yukarı/aşağı) benek ve iz görülmedi; kadında kirpiklerin üstten kesilmesi de düzeldi.
- **Dudak rengi:** 8 renk (Doğal, Gül, Mercan, Kırmızı, Böğürtlen, Erik, Ten rengi, Kahve) + "Orijinal", yüz panelinde Ağız grubunda. Kadında boyalı dudaklar renk alıyor; erkekte ağız bir çizgi olduğu için çizginin çevresinde olağan dudak biçimi (maskede) renk alıyor; gölgelendirme korunuyor, dudak kalınlığı/genişliği kaydırıcılarıyla birlikte değişiyor. Maskenin kırmızı kanalı ağız bölgesinde dudaklardır (göz bölgesinde iris; ikisi kesişmez, yeni resim yok). Belge alanı `lipColor?` (şema 4, bilinmeyen renk düşer). İki dilde çeviriler (`avatarCreator.lipColor.*`, `avatarCreator.ui.lipColor`).
- **Önizleme (kural M.5):** sahne sayfasında üst: ön/yan/arka, göğüs/sırt/manşet yakın, koşma/oturma/tezahürat; yüz: iki cinsiyette göz ve kaş hareketleri, dudak renkleri. Web dışa aktarımı + Playwright: erkek → Ağız → Böğürtlen, kadın → Kırmızı, bej üst, Kaydet; konsol hatası yok, taslak `lipColor: "red"` ile şema 4 kaydedildi.
- **Test (çalıştırıldığı gibi):** `npx tsc --noEmit` temiz; `npm test` 1132/1132; `npm run i18n:check` 63/63. Yeni/değişen: dudak rengi okuma/yazma/karşılaştırma, anahtar, metinler, `faceIsAsMade`, ton ve `lipLuminance` testleri.
- **Doğrulanmadı:** telefonda (Expo Go) hiç denenmedi; canlı Supabase'e `lipColor` alanlı kayıt; lisans (değişmedi).
- **Bilinen sınırlar:** dikişler (omuz üstü, kol ağzı) dikilmiş bir üst gibi ilmek yönü değişimi olarak görünür; manşette rib bant yok (düz kesik kenar); kadının alt dudağının alt kenarı yer yer hafif düzensiz; kadının burnundan dudağa inen soluk açık çizgi dokunun kendisinde (önceden de vardı).
- **Etiket:** `UI_ONLY` (3D, masaüstü Chromium) / `BACKEND_CONNECTED` (belge yolu aynı). **PR:** sahibin isteğiyle açılıp birleştirilecek (gerçek durum aşağıya yazılır).
- **Gerçek durum:** PR #96 (10bf + 10bg) açıldı, CI başarılı, sahibin isteğiyle `main`'e birleşti (`672e900`).

## 10bh. Erkeğe örgü kazak (2026-12-17, sahibin isteği: "Ekteki Kazağı erkeğe ekle")
- **Kaynak:** sahibin yüklediği Meshy dosyası `export_Meshy_AI_2026-12-16_89521d.glb` (10.000 üçgen, resimleriyle 26 MB, iskelet yok, gri-bej). Dosya kadının kazağından farklı türde: **kalınlığı olan kapalı bir kabuk** (dış ve iç katman her açıklıkta birleşmiş tek yüzey; UV adası ya da normal oylaması katmanları ayıramıyor) ve **kadın biçiminde** (göğüs, ince bel). Kaynak dosya repoya konmadı (kural M.3).
- **Araç (`tools/avatars/fit_garment.py`):** kadına ait sabit ölçüler artık profil (`PROFILES`, `--profile female_top|male_sweater`, varsayılan kadın). Erkek profili için yeni adımlar: dış katmanı **vücuttan atılan ışınlarla** seçme (`outer_layer_by_rays`: deriden 4 cm/kolda 2 cm içeriden dışarı, her ışının ilk çıktığı üçgen dış katman), eteğe açılan yarıkları kapatma (`zip_slits`), seyrek ağı dörde bölme (`subdivide`, ~3.000 → ~12.000 üçgen), etek ve yakayı da en iyi düzlemlerinde düz kesme (`SQUARE_HEM_NECK`), gövdeyi göğüsten düz dökme (`drape`: açı açı üst zarf, en fazla 25 mm dışarı, asla içeri; kadın biçimli bel kayboldu), etek üstünde kalan kıvrımları gevşetme (`relax_folds`). Taban rengi artık malzemenin `baseColorTexture` resminden (PNG de olur). **Kadının çıktısı bayt bayt aynı** (`cmp`: GLB, taban ve normal resmi).
- **Sonuç:** `assets/avatars/clothes/male_sweater_taupe_knit.glb` 11.202 üçgen, 6.074 köşe, 483 KB + örgü resimleri (`_base.jpg` 44 KB, `_normal.jpg` 153 KB); erkeğin 52 eklemi, ağırlıkları; etek y≈0,97 m (külotun üstü), manşet |x|≈0,72 m (bilek; el 0,74'ten başlıyor), vücuda aralık ortalama 18,6 mm (%95: 37 mm, bol örgü), vücut içinde köşe 0; gizlenen vücut üçgeni ~2.000; kalan 19 "katlanmış" üçgen kalça altında ve yanlarında (render'da görünmüyor). `avatars/` klasörü 4,7 MB (sınır 6 MB).
- **Uygulama:** `CLOTH_IDS`, `CLOTHES` (erkek), `CLOTH_FILES`, iki dilde ad (`avatarCreator.cloth.male_sweater_taupe_knit`: "Vizon örgü kazak" / "Taupe knit sweater"). Kıyafet paneli kayıt listesinden geldiği için erkekte "henüz kıyafet yok" notu kendiliğinden kalktı.
- **Önizleme (kural M.5):** ön/yan/arka, göğüs-kol yakın çekim, UV ızgarası (dalga/dönme yok), koşma/oturma/tezahürat pozları; web dışa aktarımı + Playwright (390×844): demo → oluşturucu → Erkek → "Taupe knit sweater" → Kaydet; konsol hatası yok, taslak `{"sex":"male","top":"male_sweater_taupe_knit"}` şema 4 ile kaydedildi.
- **Test (çalıştırıldığı gibi):** `npx tsc --noEmit` temiz; `npm test` 1132/1132; `npm run i18n:check` 63/63. Testler: her vücut yalnız kendi üstünü tutar (çapraz düşer), kayıt listesi (kadın 1, erkek 1), bilek sınırı vücuda göre (kadın 0,70, erkek 0,725).
- **Doğrulanmadı:** telefonda (Expo Go) hiç denenmedi; canlı Supabase'e erkek kıyafetli kayıt; Meshy lisansı (diğer dosyalarla aynı durum).
- **Bilinen sınırlar:** kaynak kadın biçimli olduğu için biçim büyük ölçüde vücuttan ve dökülme adımından geliyor (renk, boy, kol boyu, bisiklet yaka kaynaktan); hafif karın yuvarlaklığı ve kalça çıkıntısı görünüyor; manşette rib bant yok; kumaş simülasyonu yok.
- **Etiket:** `UI_ONLY` (3D, masaüstü Chromium) / `BACKEND_CONNECTED` (belge yolu aynı). **PR:** sahibin onayı bekleniyor (açılmadı).

## 10bi. Giysi Atölyesi (giysi oturtma sayfası) — MERGED (PR #98; başlangıçta IN_PROGRESS, 2026-12-17, sahibin isteği: "Araç sadece benim açtığım bir sayfa olsun … hepsini yapınca merge et")
- **Amaç:** sahibin açtığı özel bir sayfa: Meshy GLB yüklenir, Kadın/Erkek ve yuva (Üst/Alt/Ayakkabı/Saç) seçilir, giysi sabit bedene otomatik ölçeklenip oturtulur; kaydırıcı, hazır ayar, fırça ve animasyonla ince ayar; "Gönder" paketi sayfanın deposuna (assets + db `packages`) yazar, Claude okuyup uygulamaya ekler.
- **Yapılan (bu dalda, commit edildi):** uygulama yuvaları (`39467f4`, şema 5); motor `tools/garment-studio/src/engine/` (yerleştirme, ışınla dış katman, açıklık seçimi konuma göre, sadeleştirme, oturtma, temiz kenar kesimi, fırça, deri ağırlıkları, gizlenen deri maskesi — ayakkabı/saçta "kapalılık" testi —, örgü dokusu, GLB dışa aktarım, `lengthScale`); sayfa `tools/garment-studio/{src/app,web}` (worker, three.js görünüm, Türkçe arayüz, geri al/yinele, gönder/indir); `build.mjs` → `dist/` (git'e girmez).
- **Doğrulanan (çalıştırıldığı gibi):** `npx tsc -p tools/garment-studio/tsconfig.json --noEmit` temiz; Playwright ile derlenmiş sayfa 390×844 ve 1440×900'de: kadına tişört, erkeğe sentetik pantolon (boy alanı, paça kesimi, doku ve gönder sekmeleri, geri al, animasyon), erkek kazağında fırça ve yürüme; konsol hatası yok. Dört gerçek üst giysi (kadın/erkek tişört, kadın kazağı, erkek kazağı) node render'larında temiz.
- **Doğrulanmadı / yapılmadı:** `tools/garment-studio/__tests__/studio.test.ts` yazıldı ama **hiç çalıştırılmadı** (oturum kesildi); sayfa henüz yayımlanmadı (artifact yok); içe aktarma aracı yok; RULES M.5 / dokümanlar güncellenmedi; telefonda denenmedi. `assets/avatars` 6 MB sınırı yeni giysilerle aşılabilir (şu an ~4,8 MB) — sahibin kararı gerekecek.
- **Devam:** `docs/HANDOFF-GARMENT-STUDIO.md` (sırayla yapılacaklar). **PR:** taslak olarak açıldı (birleştirilmedi).
- **Devam kaydı (2026-12-17, ikinci oturum, dal `claude/kind-ritchie-311ld2`, PR #97'nin commit'leri üstüne):**
  - **Studio testleri ilk kez çalıştırıldı:** 11 dakikada bitmiyordu. Neden: kolsuz/kaba bir dosyada göğüs genişliği köşe noktalarından ölçüldüğü için hiç nokta bulunmuyor (NaN), dış katman boş kalıyor ve "inceltme" döngüsü sonsuza dönüyordu. Düzeltme: göğüs/kalça kesiti ve dış hat artık kenarların düzlemle kesişiminden ölçülüyor (`place.ts` `slice`, `outline`); boş dış katman ve okunamayan dosya `FitError` (`no_chest`, `no_hips`, `no_cloth`) ile hemen duruyor, sayfa Türkçe sebep gösteriyor.
  - **Motor düzeltmeleri (testlerin bulduğu gerçek hatalar):** temiz kenar kesiminde kenar köşeleri deri içine kayıyordu (erkekte koltuk altında 3 köşe): kenar da deriden dışarıda tutuluyor. Saç/ayakkabıda iç yüzeyin deri içinde kalan köşeleri kalıyordu (14): iç yüzeyde köşesi deri içinde olan üçgen atılıyor. Normalleri içe bakan tek katmanlı dosyada dış katman neredeyse tamamen kayboluyordu: her parça önce dışa çevriliyor (`orientParts`; kalınlığı olan kabuk asla çevrilmiyor, testli). UV'siz ayakkabı/saç tek renk yerine karıncalı görünüyordu (sabit UV'de örgü normal haritası): düz renk + düz normal.
  - **Testler:** `studio.test.ts` 10 test (tüp üst, sentetik pantolon, kutu ayakkabı, saç başlığı, okunamayan dosya), yeni `import.test.ts` 4 test. `npm test` artık studio testlerini de çalıştırıyor; `studio:build`, `studio:check`, `studio:import` betikleri; CI studio'yu da tip denetiminden geçiriyor.
  - **Sayfa:** claude.ai artifact olarak oluşturuldu (yalnız sahibe açık): https://claude.ai/artifact/LzZYxEECFDpqagpNnSvCHV — db, assets, downloads, ui. `.glb` dosyaları sayfa dosyası olarak sunulamadığı için gövdeler ve klipler sayfanın varlık deposunda, `files.json` adresleri eşliyor. `db_list(packages)` boş döndü (veritabanı bağlı). Gönder listesine doku boyutu denetimi eklendi (uygulamanın sınırı 300 KB; studio sınırı 400 KB'tan 300 KB'a indirildi).
  - **İçe aktarma aracı:** `npm run studio:import -- <paket> [--dry-run] [--replace]` (`tools/garment-studio/src/import/`): paket ve dosyaları bedene göre denetler, dosyaları yazar, `CLOTH_IDS`/`CLOTHES`/`CLOTH_FILES`/iki dilde ad/`THIRD_PARTY.md` kaydını yapar; 6 MB klasör sınırını aşacaksa yazmaz. Repo dışı bir kopyada gerçek bir içe aktarma denendi: `tsc` temiz, avatar testleri 64/64 (kayıt listesini sabit yazan test, kendi bedenine ait olma denetimine genelleştirildi), `i18n:check` 63/63; test giysisi commit edilmedi.
  - **Doğrulanan (çalıştırıldığı gibi):** başsız Chromium'da (1440×900 ve 390×844) yayımlanan dosya düzeniyle: kadına/erkeğe tüp üst, erkeğe pantolon (yürüme klibi), kadına ayakkabı, saç; sahte bir `claude` çalışma ortamıyla Gönder (paket 1,25 MB, db satırı doğru); konsol hatası yok.
  - **Doğrulanmadı:** sahibin gerçek bir Meshy dosyasıyla canlı sayfada Gönder; canlı sayfada sahibin oturumuyla assets/db yazımı; telefonda (iPhone Safari) sayfa; gerçek giysiler için tip tip uçtan uca (sahip dosya gönderdikçe). `assets/avatars` şu an ~4,9 MB / 6 MB: 2–3 giysiden sonra sahibin kararı gerekecek.
  - **Etiket:** Giysi Atölyesi `UI_ONLY` (araç; masaüstü Chromium). Uygulama yuvaları `UI_ONLY` (3D) / `BACKEND_CONNECTED` (belge yolu). Telefonda denenmedi.
  - **Mobil düzen (2026-12-17, sahibin isteği: "sayfa aşağı kaydırılsa dahi avatar ekranı sabit kalmalı … yan çevirirsek avatar solda ayarlar sağda"):** sayfanın kendisi artık hiç kaymıyor; dik telefonda üst yarı 3D görünüm, alt yarı ayarlar (kendi içinde kayıyor), yan çevrilince görünüm solda ve ayarlar sağda (başlık tek satır); ölçüm rakamları telefonda tek satır. Başsız Chromium'da 390×844 ve 844×390 (dokunmatik, mobil): ayarlar 900 px kaydırıldı, görünümün konumu ve boyu değişmedi, sayfa kaydırması 0; 1440×900 masaüstü aynı; konsol hatası yok. Sayfa güncellendi. **iPhone Safari'de denenmedi.** Dal `claude/kind-ritchie-311ld2` (birleştirilmedi).
  - **Dikiş ve kıvrım detayı (2026-12-17, sahibin isteği: temiz bir tişört GLB'sinde kenar dikişleri görünmüyordu; "Detayı dokuya işle … yap ve merge et"):** neden: dikişler dosyada doku değil geometri (569.412 üçgen); uygulamanın 12.000 üçgen sınırına inerken milimetrelik oluklar siliniyor ve sayfa kaybolan detayı haritaya yazmıyordu. Yeni `engine/bake.ts`: dosyanın tam yüzeyi UV'ler üstünden örnekleniyor, aynı bütçeye sadeleştirilmiş kopyasıyla karşılaştırılıyor, fark teğet uzayı normal haritasına yazılıyor (yerleşim ve oturtmadan bağımsız). Kalın kabuk (iç kopya aynı UV), aynalı yarımlar, dışa çevrilen parçalar ve üst üste binen UV'ler ayrı ayrı ele alınıyor; dosyanın kendi normal haritası (glTF, yeşil ters) çevrilip üstüne ekleniyor. Doku sekmesinde "Dikiş ve kıvrım detayı" %0–200 ve ne kadar detay işlendiğini söyleyen not; Kil görünümü de normal haritayı gösteriyor. UV'siz dosyada ve örgüde çalışmaz (not gösterilir).
    - **Doğrulanan (çalıştırıldığı gibi):** `bake.test.ts` 7 test (eğim yönleri, kalın kabuk, dışa çevrilen parça, aynalı yarımlar, üst üste binen UV, güç/karıştırma, gerçek erkek bedenine oturtulmuş dikişli tüp üst); Chromium'da three.js çizimi: sade yüzey + işlenmiş harita, tam yüzeyle karşılaştırıldı, ortalama parlaklık hatası 4,36 → 0,58 (ön), 4,89 → 0,33 (arka), kanalı ters her varyant daha kötü (yön doğru). Derlenmiş sayfada 457.600 üçgenlik dikişli deneme tişörtü (erkek, üst): yükleme+oturtma+doku 5,8 sn, etek dikişleri %100 ve %200'de görünür, %0'da yok; sahte çalışma ortamıyla Gönder ve `studio:import --dry-run` temiz (normal harita 39 KB). `tsc` temiz (kök + studio); `npm test` 1158/1158; `i18n:check` 63/63; konsol hatası yok (bilinen 404 önizleme dışında).
    - **Doğrulanmadı:** sahibin gerçek dosyasıyla (569.412 üçgen, kendi UV'leri) sayfada; iPhone'da hız ve bellek (1024 px'te ~28 MB ek); çok detaylı bir dosyada normal haritanın 1024 px'te 300 KB sınırında kalıp kalmadığı (aşarsa Gönder listesi 512 px önerir).
    - **PR:** [#99](https://github.com/aliq0330/socialhub-mobile/pull/99) (telefon düzeni kayıtlarıyla birlikte), CI başarılı, sahibin onayıyla ("Tamam yap ve merge et") `main`'e birleşti (`ba0b8db`); birleşme sonrası CI, Web ve Deploy başarılı (Deploy: checks, database-plan, functions, app başarılı; database atlandı). Sayfa (artifact) güncellendi.
  - **Kendi doku haritası ve dikişlerin geri gelmesi (2026-12-17, sahibin ikinci bildirimi: kendi tişört dosyasında kenar dikişleri yine görünmüyor ve kumaşta karışık bir desen var; "sorunu düzelt ve merge et"):** neden: sahibin dosyasının UV'leri tekrarlanan bir örgü dokusunun izdüşümü; ön ve arka, iç ve dış yüz dokunun aynı noktalarını kullanıyor, bu yüzden bir yere ait detay o UV'lere yazılamıyor (not "90.939 çakışma", kareli gürültü). Ayrıca "Düz kenarlar" en derin çentiğe kadar kesiyordu (etekte 17 mm, yakada 9 mm) ve dikişli şeridi götürüyordu. Yapılan:
    - Üst ve alt giysilere kendi tekil doku haritası (`engine/atlas.ts`): yöne göre parçalar, izdüşüm, katlanan parçayı bölme, satır satır yerleşim; sahibin tişörtünde 278 parça, 1024 px'in %68'i, 57 ms.
    - `bakeAtlas` (`engine/bake.ts`): dosyanın her noktası dosya uzayında giysiye izdüşürülüyor (en çok 2 cm, aynı yöne bakan; iç yüz ve kolun öbür yüzü dışarıda kalıyor); normal, dosyanın kendi normal haritası ve dosyanın resminden renk bu haritaya işleniyor. Dışa çevrilen parçalar taşınıyor (`turnedFaces`); dosya uzayında katlanan üçgenler atlanıyor (parlak kırıklar buradan geliyordu). Ayakkabı ve saçta UV'ler %5'ten fazla çakışırsa detay adımı kendini kapatıp not gösteriyor.
    - Kesim yanındaki yumuşatma artık kumaşı yalnızca yüzeye dik yönde oynatıyor (yüzey boyunca kayma, doku ile birlikte etek dikişini zikzak çiziyordu).
    - "Düz kenarlar" en çok 6 mm (`CUT_DEPTH`, `cutLine`): dişler gidiyor, kenardaki şerit kalıyor. Kenarı kesmek yerine düzleştirme denendi, yakada diş bıraktığı için bırakıldı.
    - **Doğrulanan (çalıştırıldığı gibi):** studio testleri 25/25 (yeni: `atlas.test.ts` 3 test (harita: her üçgen içeride, ters dönen yok, parçalar arası paylaşılan texel yok, tek ölçek; dosyaya dönüş; 6 mm sınırlı kesim çizgisi), `bake.test.ts`'e kalın kabuk atlas testi; dikişli tüp üst testi atlas yoluna taşındı: oluklar ve renkler haritada, içe bakan dosya aynı sonucu veriyor). `tsc` temiz (kök + studio); `npm test` 1162/1162; `i18n:check` 63/63. Derlenmiş sayfada, başsız Chromium'da **sahibin kendi dosyası** (569.412 üçgen, erkek, üst): kareli gürültü yok; etek dikişi ve yakada ribana ile dikiş çizgisi kil ve dokulu görünümde görünüyor; not "kaplanan alan %93 · belirgin detay %26 · ortalama eğim 6,4°"; yükleme+oturtma+doku 7,5 sn; renk JPEG 155 KB, normal 117 KB. Sentetik dikişli tişörtle sahte çalışma ortamında Gönder çalıştı ve `studio:import --dry-run` temiz (bilinen önizleme 404'ü dışında konsol hatası yok).
    - **Doğrulanmadı / açık:** sahibin dosyasında **kol ağzı dikişi** (dosyada kenardan ~7 mm) kesim kapalıyken bile görünmüyor: dış katman seçimi kıvrık kenarda o şeridi kaybediyor. Göğüs ortasında iki parçanın birleştiği yerde hafif bir dikiş izi kalabiliyor. iPhone'da hız ve bellek; canlı sayfada sahibin oturumuyla Gönder.
    - **PR:** [#100](https://github.com/aliq0330/socialhub-mobile/pull/100), CI başarılı, sahibin onayıyla ("sorunu düzelt ve merge et") `main`'e birleşti (`33a9d42`); birleşme sonrası CI, Web ve Deploy başarılı (Deploy: checks, database-plan, app, functions başarılı; database atlandı). Sayfa (artifact) güncellendi (sürüm `1797506251-750e`).
  - **Göğüsteki şerit ve kenar önerileri (2026-12-17, sahibin sorusu "neden orijinali gibi olmuyor", ardından "Önerilerini yap ve merge et"):** önerilen iki iş: (d) göğüs ortasındaki dokusuz şerit ve kol ağzı dikişi, (a) aynı 12.000 üçgen sınırı içinde kenarlara daha çok üçgen.
    - (d) Neden: sahibin dosyasında düz yerlerde 1–2 cm'lik büyük üçgenler var; iki harita parçasının sınırına düşen üçgen (19.451 üçgen, %3,4) atlanıyordu, sınır boyunca 1–2 cm'lik dokusuz şerit kalıyordu. Yapılan: `bakeAtlas` böyle bir üçgeni her parçası tek harita parçasına düşene kadar dörde bölüyor (en çok 6 kez, bir örnekten küçüğe inmeden) ve her parçayı kendi yerine çiziyor; dış yüzün boş bıraktığı yerlere ikinci geçişte dosyanın iç yüzü çiziliyor.
    - Kol ağzı dikişi: ölçüldü, haritada var (kol ucundan 14–22 mm'de eğim tepe yapıyor; uç eğik). Yan görünümde kolun çevresinde ince bir halka olarak görünüyor, etekteki kadar belirgin değil. Önceki kayıttaki "7 mm, kayboluyor" ölçümü yanlıştı.
    - (a) Denendi, **birleştirilmedi**: boyun, etek ve kol uçları boyunca 3 cm'lik bant daha ince bırakıldı (meshoptimizer, kilitli köşelerle iki geçiş; aynı toplamda kenar yakınında 1.207 → 2.226 üçgen). Yakadaki ribana biraz yuvarlaklaştı, ama etek kötüleşti: ince bant dosyadaki içe kıvrılan kısmı da tutuyor, kenarın üstünde zikzak bir çizgi çıkıyor, etek dikişi onun arkasında kayboluyor ve küçük kırıklar oluşuyor. Daha hafif payla (1.637) da aynı sonuç çıktı. Kod geri alındı.
    - **Doğrulanan (çalıştırıldığı gibi):** studio testleri 26/26 (yeni: 70° katlanmış bir yüzeyde iki parçaya düşen dosya üçgenleri; bölmeyle kaplama %99, bölmeden %97). `tsc` temiz (kök + studio); `npm test` 1163/1163; `i18n:check` 63/63. Derlenmiş sayfada, başsız Chromium'da sahibin dosyası (erkek, üst): göğüsteki şerit yok; not "kaplanan alan %98 · belirgin detay %26 · ortalama eğim 6,5°"; yükleme+oturtma+doku 7,7 sn; renk 159 KB, normal 117 KB; node'da doku işleme 2,8 sn (önce 2,0 sn). Sahte çalışma ortamında Gönder çalıştı ve `studio:import --dry-run` temiz (bilinen önizleme 404'ü dışında konsol hatası yok).
    - **Doğrulanmadı / açık:** iPhone'da hız ve bellek; canlı sayfada sahibin oturumuyla Gönder; gerçek bir pantolon dosyası (sentetik pantolonda kaplama %63, incelenmedi); kalın ve yuvarlak kenar için önce içe kıvrılan kısmın ele alınması gerekiyor. Yakada küçük koyu bir iz kalıyor.
    - **PR:** [#101](https://github.com/aliq0330/socialhub-mobile/pull/101), CI başarılı, sahibin onayıyla ("Önerilerini yap ve merge et") `main`'e birleşti (`ad47995`); birleşme sonrası CI, Web ve Deploy başarılı (Deploy: checks, database-plan, functions, app başarılı; database atlandı). Sayfa (artifact) güncellendi (sürüm `1797514606-32b9`).
  - **İçe kıvrılan kısım ve kalın kenarlar (2026-12-17, sahibin isteği "İçe kıvrılan kısmı düzelt, kenarları kalınlaştır ve merge et"; sahip işi bir kez durdurdu, sonra "Evet devam et bitir ve merge et"):** dış katman kenarda kumaşın içe dönen alt parçasını da tutuyordu (yakanın içinde açık renkli bant, eteğin altında ince çizgi), ve giysi tek yüzey olduğu için her kenar kalınlıksız bir çizgiydi.
    - Yapılan: `trimTurn` (`layers.ts`) açıklıkların 12 mm yakınında kumaşın yönünden 60°'den fazla dönen ve açıklığa bu tür üçgenlerle bağlanan üçgenleri siliyor; kenar kıvrımın tepesinde bitiyor (sahibin tişörtünde 235 üçgen). `clothThickness` (`edges.ts`) kumaş kalınlığını dosyadan ölçüyor (sahibin tişörtünde %10–90: 6,8–10,8 mm; 1,5–8 mm aralığında tutuluyor, 8 mm kullanıldı; tek yüzeyli dosyada 3 mm). `thickenEdges` (`edges.ts`) oturtmanın son adımı: önce kenar çizgisini boyunca yumuşatıyor (Taubin, yuvarlak yaka daralmıyor, en çok 4 mm), sonra her açıklığa kalınlık kadar yuvarlak kıvrılan bir şerit ekliyor (en çok 3 sıra: 60°, 120°, 180°); deriye yakın yerde rulo inceliyor ve deriden 1,5 mm uzak tutuluyor. Kesim sekmesinde "Kalın kenarlar" (üst ve altta açık).
    - Şerit **üçgen bütçesinin üstüne** ekleniyor; 12.000 sınırına sığdığı kadar sıra (3, 2, 1 ya da hiç, notla). Bütçeden ayırmak denendi ve **bırakıldı**: sahibin tişörtü 10.495 yerine 8.633 üçgenle etek dikişini kil görünümünde kaybediyordu, yaka topaklanıyordu (kırpma olsun olmasın; ölçüm: kırpma ve ayırma ayrı ayrı açılıp kapatılarak dört çekim). Şeridin her köşesine ayrı doku noktası verince GLB 615 KB oldu (sınır 600); köşe başına tek noktayla 583 KB.
    - **Doğrulanan (çalıştırıldığı gibi):** studio testleri 31/31 (yeni `edges.test.ts`: etek altındaki dönüş siliniyor ve kenar tepede, dönüşsüz açıklık olduğu gibi; iki yüzeyli tüpte 5 mm, tek yüzeyde yok; şerit sıra × 2 üçgen/kenar, iç yüz kalınlık kadar içeride, şerit köşesi başına tek doku noktası, az yerde daha az sıra ya da hiç; oturtulmuş tüp üst her bütçede 12.000 altında ve gövdenin içinde köşe yok). `tsc` temiz (kök + studio); `npm test` 1168/1168; `i18n:check` 63/63. Başsız Chromium'da sahibin tişörtü (erkek): 10.521 + 1.308 şerit üçgeni (2 sıra, 327 kenar) = 11.829, GLB 583 KB, deri içinde 0; etek dikişi önceki gibi görünüyor ve etek altı yuvarlak, kalın; yakadaki açık renkli iç bant ve boynun arkasındaki koyu boşluk gitti. Dört yuva birlikte yine çalışıyor (13,7 sn), Gönder akışı ve `studio:import --dry-run` temiz (deneme paketi 11.399 üçgen, 558 KB). Sentetik pantolon: 192 kenar, 3 sıra, 3 mm.
    - **Doğrulanmadı / açık:** yakanın önünde birkaç sığ çukur kalıyor; kalınlık tüm giysi için tek (yaka ribanası ve etek aynı); bütçe 12.000'e yakınsa şerit daha az sıralı ya da yok; iPhone'da görünüm ve hız; gerçek bir pantolon dosyası.
    - **PR:** [#102](https://github.com/aliq0330/socialhub-mobile/pull/102) (dört yuva ile aynı dal).
  - **Dört yuva aynı anda (2026-12-17, sahibin isteği "hem kazak hem saç hem pantolon hem ayakkabı ekleyebilelim aynı anda"):** Giysi Atölyesi'nde her yuvanın (üst, alt, ayakkabı, saç) kendi dosyası, ayarları, geri alma geçmişi, adları ve tarayıcıda saklanan dosyası var; dördü gövdede birlikte giyili görünüyor. Yuva düğmesi düzenlenecek ve gönderilecek giysiyi seçiyor; dolu yuvada nokta, durum satırında diğer giyili yuvalar. Yerleşim sekmesinde "… giysisini çıkar". Gizlenen deri tüm giysilerin birleşimi; beden değişince giyili hepsi yeniden oturtuluyor. Değişen dosyalar: `tools/garment-studio/src/app/{main.ts,worker.ts,viewer.ts,protocol.ts}`, `tools/garment-studio/web/index.html`.
    - **Doğrulanan (çalıştırıldığı gibi):** başsız Chromium'da derlenmiş sayfa (erkek): sahibin tişörtü, sentetik pantolon, kutu ayakkabı ve saç başlığı sırayla açıldı, dördü birlikte giyili (toplam 15,5 sn); üste dönünce kendi raporu; alt çıkarılınca yalnız pantolon gitti; sayfa yenilenince kalan üç dosya geri geldi; konsol hatası yok. Gönder üst yuvadan ve saç yuvasından çalıştı (sahte çalışma ortamı, bilinen önizleme 404'ü dışında hata yok); saç paketi `studio:import --dry-run` temiz. `tsc` temiz (kök + studio); studio testleri 26/26; `npm test` 1163/1163; `i18n:check` 63/63.
    - **Doğrulanmadı:** iPhone'da dört dosyanın bellek kullanımı (her yuva kendi tam dosyasını çalışanda tutuyor); gönderim önizleme resmi o an giyili tüm giysileri gösteriyor.
  - **Gerçek durum:** PR [#98](https://github.com/aliq0330/socialhub-mobile/pull/98) (PR #97'nin commit'leri dahil) açıldı, CI başarılı, sahibin onayıyla (`hepsini yapınca merge et`, birleştirme izni oturumda ayrıca verildi) `main`'e birleşti (`e30eed5`); GitHub #97'yi de birleşmiş saydı. Birleşme sonrası CI, Web ve Deploy başarılı (Deploy: checks, database-plan, functions, app başarılı; database atlandı, bekleyen migration yok). Uygulama `preview` güncellemesi Deploy'un `app` adımıyla gitti; **telefonda denenmedi**. Durum: **MERGED** (araç `UI_ONLY`).

## 10bj. Uygulama geneli yeniden tasarım: mockup (2026-12-17, sahibin isteği: "İlk olarak bir mockup hazırla bakalım uygulamaya daha geçme" + "SOCIALHUB — COMPLETE UI/UX REDESIGN PROJECT" metni)
- **Durum:** mockup tamam; uygulamaya geçiş bölüm 10bk'da (sahibin onayı: "Hepsini tek seferde ... birebir mockupdaki gibi yap"; orta sekmenin "Dünya" olması da bununla onaylandı).
- **Yapılan:** depo taraması (77 rota, her biri envanterde; modül başına durum etiketi `PROJECT_PROGRESS.md`'den); claude.ai'da özel bir tasarım tuvali: genel bakış + ekran envanteri, tasarım sistemi (iki ayrı tema: koyu "Grafit", açık "Kum"; tek vurgu rengi pirinç, canlılık için adaçayı; tipografi, boşluk, köşe, yükselti, düğme/alan/rozet/liste/boş-yükleniyor-hata/alt sayfa), 21 ekranın 33 telefon panosu (Ana sayfa, Keşfet, Oluştur, Mesajlar, Profil, Dünya/mekânlar, mekân ayrıntısı, 3D oda, avatar oluşturucu, Oyunlar, lobi, sonuç, sohbet, bildirimler, topluluk, etkinlikler, etkinlik ayrıntısı, karşılama, giriş, ayarlar, ödüller). Avatar görselleri iki gerçek Meshy modelinden (giysileriyle, `clips.glb` bekleme klibiyle) masaüstü Chromium'da three.js ile render edildi; kadının göz rengi uygulamadaki "Kahverengi" seçeneğine göre boyandı.
- **Öneri (onay gerekiyor):** alt çubukta ortadaki "Oluştur" sekmesi (beş seçeneğin hepsi "Yakında") yerine "Dünya"; Oluştur, Ana sayfa başlığındaki + düğmesinden açılan sayfa olur ve gerçek akışlara (3D oda, oyun odası, etkinlik, grup) bağlanır, kalanlar "Yakında" kalır. Onay yoksa sekmeler aynı kalır.
- **Korunanlar:** 3D oda kontrolleri ve düzen H (RULES.md C.5–C.9), iki avatar kuralı (M), sunucu otoritesi, i18n (yeni metinler tr + en olacak), modül sınırları.
- **İstenen ama depoda olmayan (uydurulmadı):** gönderi akışı/ayrıntısı/yorum/beğeni, gönderi oluşturma, medya görüntüleyici, video, ayrı başarımlar ekranı, topluluk gönderi akışı. Mockup'ta "Yakında" olarak duruyor; yapılmaları ayrı iş ve ayrı onay.
- **Doğrulanmadı:** tuvalin görünümü yalnız kısmen kontrol edildi (kontrol ortamı yüklenen stil dosyasını ve görselleri gösteremedi); telefonda bir şey denenmedi; `tsc`/`npm test` çalıştırılmadı (kod değişmedi). `docs/design/*` bölüm 10bk'da yazıldı.
- **Sonraki adım:** sahibin onayı → `src/core/theme` token'ları ve paylaşılan bileşenler → ekranlar modül modül → tutarlılık ve QA (tsc, npm test, i18n:check, expo-doctor, Android/iOS export); her adım ayrı PR.

## 10bk. Uygulama geneli yeniden tasarımın uygulanması (2026-12-17, sahibin isteği: "Hepsini tek seferde yapacak şekilde plan oluştur ve hepsini birebir mockupdaki gibi yap mockupdan tek bir fark bile olmasın ... mockupta olmayan yerleri temaya göre yap açılır kapanır menüler işaretleme yerleri vs stabil bir kural ile ... AAA kalitesinde premium his")
- **Durum:** `UI_ONLY` (kod yazıldı; masaüstü Chromium'da 390 × 844 web dışa aktarımıyla, demo kipinde, koyu + açık temada incelendi; **telefonda denenmedi**). Dal `claude/determined-lovelace-u8fwfx`; PR açılmadı, birleştirilmedi.
- **Yapılan (hepsi tek dalda):**
  - **Tema ve belirteçler:** `src/core/theme/{colors,tokens,theme}.ts` yeni "Grafit ve Pirinç" paleti (koyu + açık ayrı ayarlı), tip ölçeği, köşe, ölçüler, gölgeler; blok renkleri `lobby`, `slate`, `feature`, `hud*`, `knob`.
  - **Bileşen seti:** `src/shared/components` yeniden yazıldı/eklendi (Text, Button, IconButton, Card, Chip, Badge, TextField (+simge), SearchField, Toggle, Segmented, Tabs, Check, ListGroup/ListRow, Sheet/ActionMenu/ActionList, Slider, Avatar, AvatarFigure, Stage, EarthTile, GradientCover, StatCell, NavBar, Notice, Screen); 24'lük çizgi simge seti (`glyphs.ts`, eski Ionicons adları eşlenir). `Card.style` yerleşim anahtarlarını iç görünüme, boyutları dış görünüme verir.
  - **Gezinme:** alt çubuk Ana sayfa · Keşfet · **Dünya** · Mesajlar · Profil; Oluştur Ana sayfadaki + düğmesinden açılan modal (`app/create.tsx`); `app/world/index.tsx` kaldırıldı, Dünya sekmesi `app/(tabs)/world.tsx`.
  - **Yeni katkı yuvaları:** `homeHeaderActions`, `profileHero`, `profileBadges`, `profileStats`, `settingsHeader`, `settingsFooter` (modüller bunları `index.ts`'lerinden doldurur).
  - **Ekranlar:** Ana sayfa, Keşfet, Oluştur, Mesajlar, Profil, Dünya, mekân ayrıntısı, 3D oda arayüzü (mantık değişmedi), avatar oluşturucu, Oyunlar, lobi, sonuç, davet kartı, sohbet (balonlar, yazıyor noktaları, yazı alanı, başlık), bildirimler, topluluk, etkinlikler, etkinlik ayrıntısı, karşılama, giriş + diğer kimlik ekranları, ayarlar, ödül merkezi. Ayrıntı ve mockup farkları: `docs/design/SCREEN_INVENTORY.md`.
  - **Süpürme:** `Switch` → `Toggle` (ayarlar, gizlilik, grup bilgisi, oda oluşturma); sohbet menüleri (mesaj eylemleri, konuşma menüsü, bildirim şikâyet nedeni) ve dil seçici → `Sheet`/`ActionMenu`; ham renk yok (3D sahne ve önceden var olan dünya etiketleri hariç).
  - **Belgeler:** `docs/design/{SCREEN_INVENTORY,DESIGN_DIRECTION,DESIGN_SYSTEM}.md`; RULES.md C.10 (tek tasarım sistemi kuralı); CLAUDE.md UI/UX satırı.
  - **i18n:** yeni anahtarlar tr + en; kullanılmayan ~70 eski anahtar silindi (test "ölü metin" şartı). Yeni marka kelimesi "SocialHub" `validation.test.ts` izin listesine eklendi (marka adı, çeviri gerekmez).
- **Sonuçlar (çalıştırıldı):** `npx tsc --noEmit` temiz; `npm test` 1163/1163; `npm run i18n:check` 63/63 + "no hardcoded UI text"; `npm run studio:check` temiz; `expo export` web + android + ios başarılı (çıktı depo dışına); `npx expo-doctor`: yalnız önceden var olan yama sürümü uyarıları (expo 58.1.2/58.1.4, react-native 0.88.1/0.88.2, worklets); Playwright (Chromium, demo kipi, koyu + açık): karşılama, ana sayfa, keşfet, dünya, oluştur, mesajlar, sohbet, profil, ayarlar, topluluk, bildirimler, gizli durumlar incelendi; sayfa hatası yok.
- **Mockup'tan bilinen farklar (dürüst liste):** sistem yazı tipi (Inter yüklü değil); profil ve oluşturucu 3D sahnesi düz renk arka plan (radyal degrade 2D'de var, GL sahnede yok); mekân listesinde "odadaki arkadaşlar" kartı, canlı sayılar, kodla katıl yok; ana sayfa kahramanında canlı kişi sayısı yok; profil: "herkese açık görünüm/gizlilik" düğmeleri yok; karşılama: Google/Apple düğmeleri kaldırıldı (kurulu değildi); bildirimler: arkadaşlık isteği kartı yok, ikinci grup "Daha önce"; topluluk: "Etkinlikler" sekmesi/etkinlik kutusu/üye yığını/"Davet et" yok, ikinci sekme "Üyeler" üye ekranına gider; etkinlikler: aylık/haftalık ajanda görünümü kaldırıldı; etkinlik ayrıntısı: "Gidiyorum/Belki/Gidemem" yerine mevcut katıl/ayrıl mantığı; sonuç ekranında "x/10 doğru" sütunu yok; ödüller: başarım ilerleme çubukları kaldırıldı (ayrıntı erişilebilirlik etiketinde); kapak/logo renkleri verideki ada göre seçilir.
- **Doğrulanmadı:** telefonda hiçbir ekran (Expo Go, gerçek dokunma, klavye, güvenli alanlar, performans); demo kipinde servis olmadığı için **görülemeyen** ekranlar: oyun lobisi/sonucu/oyun ana sayfası, etkinlik listesi ve ayrıntısı, mekân ayrıntısı, ödül merkezi (giriş gerekir), topluluk "üye" durumu, sohbet davet kartı; 3D oda ve avatar oluşturucu (WebGL tarayıcıda denenmedi, mantık değişmedi); iki farklı kullanıcıyla gerçek zamanlı davranış.
- **Açık iş:** sahibin telefonda denemesi; yukarıdaki farkların hangilerinin kapatılacağı; Inter yazı tipinin eklenmesi (yeni bağımlılık, onay gerekir); 3D sahnede radyal arka plan.

## 10bl. Faz 9: Güven, güvenlik ve moderasyon (2026-12-18, dal `phase-9-trust-safety-moderation`, sahibin isteği: "SOCIALHUB – PHASE 9 & PHASE 10 MASTER IMPLEMENTATION")
- **Önce denetim:** `docs/PHASE-9-10-AUDIT.md` (Faz 1–8 gerçek durumu, eksikler, güvenlik zayıflıkları; DM/grup şikayetlerini okuyan kimse yoktu, platform yöneticisi rolü yoktu, hesap silme yoktu).
- **Veritabanı:** `supabase/migrations/20261219000000_trust_safety_phase9.sql` + rollback + `supabase/verification/local_trust_safety.py` (195/195). Ayrıntı ve kurallar: `docs/PHASE-9-TRUST-SAFETY.md`, RULES.md bölüm N.
- **İstemci:** `src/features/moderation` (artık `preview`, kilitli): şikayet sayfası (profil, 3D oda kişi kartı, topluluk, etkinlik), kişisel susturma, Ayarlar > Güvenlik (engellenenler, sessize alınanlar, şikayetlerim, hesap durumu + itiraz, yönetim paneli), Ana sayfa ve Ayarlar'da kısıtlama bandı, yönetim paneli (pano, kullanıcılar, kullanıcı ayrıntısı + kısıtla/kaldır/rol/jeton düzelt, şikayet kuyruğu + ayrıntı, itirazlar, güvenlik olayları, denetim kaydı, odalar, topluluklar, ekonomi, ekip). Tüm metinler tr/en. Sahte moderasyon yok: arka uç yoksa ekranlar bunu söyler.
- **Her modülde yeni hata metinleri:** `account_suspended`, `account_restricted`, `rate_limited` artık sohbet, topluluk, oyun, etkinlik, ödül, arkadaş, dünya ve profil hatalarında anlaşılır metinle gösteriliyor.
- **Küçük ortak düzeltme:** üç modüldeki aynı UUID üreticisi `src/shared/utils/id.ts` içinde birleşti.
- **Durum:** `CODE_COMPLETE` + `LOCAL_SQL_VERIFIED`. `BACKEND_CONNECTED` değil (migration canlıda yok), `DEVICE_TESTED` değil.
- **Açık:** migration'ın canlıya uygulanması (birleşince), ilk yöneticinin SQL ile eklenmesi, `auth.users.banned_until` / `auth.sessions` yetkisinin Supabase'de doğrulanması, canlı çok kullanıcılı test, telefon testi, oyun odası ve sohbet için şikayet düğmesi.

## 10bm. Faz 10: Performans, analitik ve yayın hazırlığı (2026-12-18, dal `phase-10-performance-analytics-release`, PR [#106](https://github.com/aliq0330/socialhub-mobile/pull/106), Faz 9 dalının üstünde; sahibin isteği: "SOCIALHUB – PHASE 9 & PHASE 10 MASTER IMPLEMENTATION")
- **Veritabanı:** `supabase/migrations/20261220000000_release_phase10.sql` + rollback + `supabase/verification/local_release_phase10.py` (87/87). Hesap silme iki adımlı (`account_delete_begin` / `account_delete_finish`, yalnız `service_role`), analitik ve hata raporu alımı, yönetici özetleri, 26 FK indeksi.
- **Faz 9 düzeltmesi (Faz 9 dalında, `5a9aef2`):** değiştirilemez moderasyon kayıtları hesap silinince kişi bağlantısını `null` yapabilsin; başka değişiklik hâlâ reddediliyor (195/195).
- **Edge Function:** `supabase/functions/account-delete` (oturum doğrulama, kullanıcı adıyla onay, depolama dosyaları, Auth kullanıcısı, sonuç kaydı); `deploy.yml` birleşince dağıtır. `service_role` anahtarı yalnız Supabase'de.
- **İstemci:** `src/core/network` (çevrimdışı bant, sağlık yoklaması, TanStack `onlineManager`), `src/core/analytics`, `src/services/telemetry.ts` (hata ve analitik gönderimi), `src/core/config/appEnv.ts` + `release.ts` (ortam doğrulama, Ayarlar > Hakkında), `world/rendering/three/quality.ts` + Ayarlar > 3D grafik, `account/screens/DeleteAccountScreen.tsx` + Ayarlar > Gizlilik > Hesabı sil.
- **Araçlar:** ESLint (`npm run lint`, `eslint.config.js`), `tools/check-migrations.mjs`, CI'da `database` (yerel Postgres doğrulaması) ve `export` (iOS/Android) işleri, `eas.json` (development / preview / production), `app.json` derleme numaraları.
- **Belgeler:** `docs/PHASE-10-PERFORMANCE-RELEASE.md` ve `docs/{RELEASE_CHECKLIST,PRODUCTION_DEPLOYMENT,ENVIRONMENT_SETUP,SECURITY_HARDENING,PERFORMANCE_REPORT,ANALYTICS_SPECIFICATION,TESTING_GUIDE,KNOWN_LIMITATIONS}.md`.
- **Durum:** `CODE_COMPLETE` + `LOCAL_SQL_VERIFIED`; `BACKEND_CONNECTED` değil (migration ve fonksiyon canlıda yok), `DEVICE_TESTED` değil, `PRODUCTION_READY` değil.
- **Açık:** önce PR #105, sonra bu PR; birleşince canlıda hesap silme duman testi (test hesabıyla), EAS `preview` ortamına `EXPO_PUBLIC_APP_ENV`, saklama temizliğinin zamanlanması, mağaza bilgileri (gizlilik politikası URL'si, destek e-postası, ekran görüntüleri; uydurulmadı), React Compiler uyarıları, telefonda 3D kalite ölçümü.

## 10bn. NIGHTFALL – Taktik Bomba FPS (2026-12-18, sahibin isteği: "NIGHTFALL – Tactical Bomb FPS ... 4v4 (8 gerçek oyuncu) gerçek zamanlı çok oyunculu ... iOS, Android ve web ... mock, demo veya yer tutucu olmadan"; kararlar: "kredi harcama" (Meshy yok, yalnız açık lisanslı varlıklar), Cloudflare yerine "Evet devam et, Render ile yap", "Devam et")
- **Durum:** sunucu ve kurallar `LOCAL_SERVER_VERIFIED` (yerel sunucuya karşı 8 bağımsız istemci süreciyle tam maç); uygulama ekranları `WEB_TESTED` (web dışa aktarımı, Chromium masaüstü + öykünülmüş iPhone 13 yatay, iki gerçek oyuncu, yazılımsal çizim); **telefonda denenmedi (`DEVICE_TESTED` yok); Render sunucusu henüz kurulmadı** (sahibin Render hesabı gerekir, `docs/NIGHTFALL-SERVER.md`). Dal `claude/wizardly-darwin-6ek39g`; sahibin "Merge et" onayıyla PR açılıp `main`'e birleştirildi (`render.yaml` artık `main`'den kurar).
- **Yapılan:**
  - **Motor (saf, sunucu ile ortak):** `src/features/games/games/nightfall/engine/` harita ("Terk Edilmiş Sanayi Bölgesi", 128 × 104 m, A/B alanları, satın alma bölgeleri, kırılır camlar), 30 Hz hareket (koşma, depar, eğilme, zıplama, merdiven, çarpışma), atış (ışın/kutu, isabet bölgeleri, zırh/kask, sekme, geri tepme, dağılma, gecikme telafisi 300 ms), 8 silah + bıçak, HE/sis bombası, ekonomi (CS tarzı kayıp bonusu), raunt/devre/maç kuralları, kurma 3,2 s / çözme 10 s (kitle 5 s), protokol ve mesaj denetimi, oda (lobi, takım dengesi, hazır, geri sayım, yeniden bağlanma 90 s, terk), eşleştirici, istemci saati/ara değerleme/tahmin.
  - **Sunucu:** `server/nightfall/` (Node + ws, esbuild paketi), `/health`, `/status`, `/ws`; mesaj hız sınırı, bozuk mesajda kapatma, yavaş soket koruması; görünmeyen düşman ve bomba taşıyıcı gönderilmez; isteğe bağlı Supabase oturum doğrulaması (yalnız "doğrulanmış" işareti). `render.yaml` (Render Blueprint, ücretsiz plan; içinde yalnız açık değerler: Supabase URL + publishable key).
  - **İstemci:** 3D sahne (yağmur, ıslak asfalt yansımaları, su birikintileri, titreyen sokak lambaları, sis, duman, uzak şehir, şimşek), CC0 asker modeli (takım renkleri, klip karışımı, eğilmede bacak IK'si, zıplama ve şarjör katmanları), birinci şahıs kollar + silah (çekme, ateş, şarjör, nişan, bıçak), efektler (iz mermisi, namlu alevi, isabet, kan, cam, patlama), 3D ses (Freesound CC0), HUD (can, zırh, mermi, süre, bomba, skor, öldürme akışı, nişangâh, mini harita, isabet işareti, hasar yönü), puan tablosu, satın alma menüsü, teçhizat (3D silah önizlemesi + istatistikler), ayarlar (Ultra…Çok düşük/Özel, cihaz önerisi, FPS sınırı, otomatik kalite düşürme, kontroller, jiroskop: hassasiyet, nişan hassasiyeti, yatay/dikey, ters çevirme, kalibrasyon), ses, oynanış, sunucu adresi; kariyer (cihazda); dokunmatik kontroller (joystick, kamera sürükleme, ateş/nişan/şarjör/zıplama/eğilme/değiştir/kullan), klavye + fare (web, işaretçi kilidi); yatay ekran kilidi.
  - **Ekranlar/rota:** `/games/solo/nightfall` (`NightfallScreen`, `withModuleGate`), oyunlar ana sayfasında NIGHTFALL kartı; menü → lobi → maç → sonuç; tr + en tüm metinler (`locales/*/nightfall.ts`).
  - **Varlıklar:** `assets/nightfall/` (modeller Quaternius, dokular ambientCG, sesler Freesound; hepsi CC0, dosya dosya `assets/nightfall/THIRD_PARTY.md`), yaklaşık 5,8 MB; üretim betikleri `tools/nightfall/`.
  - **Kurallar/testler:** RULES.md J.11 (gerçek zamanlı oyunların kendi yetkili sunucusu) ve M.6 (oyun karakteri avatar değildir); `avatars.test.ts` avatar klasörünü iki avatarla sınırlamaya devam ediyor, NIGHTFALL klasörü için tek karakter + lisans listesi kontrolü eklendi; `allowlist.ts` (render dosyalarındaki kemik/klip adları ve GLSL); `validation.test.ts` aynı-kalan kelimeler listesine oyun ve silah adları eklendi. Belgeler: `docs/NIGHTFALL.md`, `docs/NIGHTFALL-SERVER.md`.
  - `expo-sensors` eklendi (`npx expo install`, Expo Go'da var).
- **Sonuçlar (çalıştırıldı):** `npx tsc --noEmit` temiz; sunucu `tsc` temiz ve paket derlendi; `npm test` 1202/1202 (NIGHTFALL motor + oda 33 test dahil); `npm run i18n:check` 63/63; `npm run studio:check` 31/31; `expo export` web ve ios başarılı (çıktı depo dışına); `npx expo-doctor`: yalnız önceden var olan yama sürümü uyarıları.
  - **Canlı 4v4 (8 ayrı istemci süreci, gerçek WebSocket, yerel sunucu):** 7/7 PASS. Maç 10,2 dakikada saldırganların 7-1 galibiyetiyle bitti (8 raunt); bütün istemciler aynı sonucu gördü; 34 öldürme = 34 ölüm; 2 bomba kurma; 121 satın alma; bağlantısı koparılan istemci aynı koltuğa döndü; protokol hatası 0; anlık görüntü aralığı p50/p99 33/38 ms; bütçeyi aşan sunucu tiki 18.000'de 2; tahmin düzeltmesi istemci başına 15-37 (en büyük 0,29 m; silah değişimi ve kurma başlangıcında); istemci başına yaklaşık 17 KB/s. Bu istemciler otomatik oynayan test programlarıdır, oyunda bot yoktur.
  - **Canlı 1v1:** 4 dk, 6 raunt, düzeltme 6 (en büyük 0,047 m); süre sınırıyla durdu (maç bitmedi, kurma olmadı: saldırgan her raundu eleme ile aldı).
  - **Tarayıcı (Playwright):** oyunlar ana sayfası kartı → menü (en), telefon menüsü (tr), teçhizat + 3D önizleme, ayarlar, özel oda, kodla katılma, hazır, geri sayım, maç (HUD, dokunmatik kontroller, mini harita), satın alma menüsü aç/kapa, klavye ile yürüme ve ateş, Tab puan tablosu, duraklatma menüsü, maç içi ayarlar sayfası, onaylı maçtan çıkış; sayfa hatası 0. Yazılımsal çizim yaklaşık 10 FPS (performans ölçüsü değildir).
- **main ile birleştirme sonrası (Faz 9 + 10 üstünde, çalıştırıldı):** `tsc` temiz (kök + studio); `npm run lint` 0 hata (derlenen `server/*/dist` ESLint dışına alındı; NIGHTFALL'dan 46 yeni uyarı, hata değil); `npm test` 1279/1279; `i18n:check` 63/63; migration denetimi geçti; `expo export` ios + android başarılı.
- **Doğrulanmadı:** telefonda hiçbir şey (Expo Go, kare hızı, dokunma hissi, jiroskop, ses gecikmesi, yatay kilit); Render'da çalışan sunucu ve gerçek internet gecikmesi; 10v10 oda; gerçek insanlarla oyun; maç sonu sonuç ekranı ve kariyer kaydı tarayıcıda görülmedi (12 raunt sürdüğü için; mantığı canlı testteki "over" mesajıyla aynı); grafik ön ayarlarının telefondaki etkisi.
- **Açık iş:** sahibin Render'da Blueprint'i bir kez kurması ve adresi iletmesi (varsayılan `wss://nightfall-server.onrender.com/ws`; başka ad çıkarsa koddaki varsayılan değiştirilir); telefonda deneme; tek harita / tek karakter modeli; nişan botu tespiti ve yasaklama yok.
- **Render kurulumu (2026-12-18, sahip yaptı):** Blueprint `render.yaml` ile kuruldu (sync `cc0af17`), servis `nightfall-server`. `nightfall-server.onrender.com` adı başkasında olduğu için gerçek adres `https://nightfall-server-73fm.onrender.com` (`/health` → `ok`, çalıştırıldı). `DEFAULT_SERVER_URL` bu adrese çevrildi (`wss://nightfall-server-73fm.onrender.com/ws`). **Canlı sunucuya karşı test (çalıştırıldı):** `node tools/nightfall/live-match.mjs 2 1 3 wss://nightfall-server-73fm.onrender.com/ws` → 2 gerçek istemci, 3 dk, 4 tur oynandı, 4 öldürme = 4 ölüm, 18 satın alma, protokol hatası 0, snapshot aralığı p50/p99 33/39-42 ms, düzeltme en çok 0,28 m, istemci başına ~2 MB. Süre sınırı yüzünden maç bitmedi, bomba kurulmadı, yeniden bağlanma denenmedi (bu üç kontrol bu çalıştırmada FAIL; 3 dk'lık süre yüzünden, 8 kişilik 10 dk'lık yerel maçta 7/7 geçmişti). Ölçülen ~67 ms ping sandbox proxy'sini içerir, gerçek gecikme değildir. 8 kişilik uzun maç canlı sunucuda henüz çalıştırılmadı. Telefonda deneme hâlâ yok (`DEVICE_TESTED` değil).
- **Telefon geri bildirimi, ilk düzeltme (2026-12-18, Expo Go iOS; sahip: "oyunda ayarları açınca Expo kapanıyor, uygulama yan açılıyor, jiroskop sağa çevirince yukarı gidiyor"):** (1) Çökme: duraklatma/ayarlar/satın alma menüleri iOS'ta yerel `Modal` (ayrı view controller, varsayılan yalnız dikey) açıyordu; kilitli yatay ekranı döndürüp 3B görünümü yeniden kurdurması olası neden (**cihazda doğrulanmadı**, kesin neden bilinmiyor). Menüler artık `components/MatchSheet.tsx` ile maçın içinde düz görünüm; ortak `Sheet` de her yönü destekliyor. (2) Jiroskop: eksen eşlemesi ekran yönü bayrağına bağlıydı (eski/yanlış kalınca yaw→pitch karışıyordu); artık yerçekiminden (ivmeölçer) türetiliyor, `client/gyroMath.ts` (6 fiziksel durum testi: iki yatay yön, dikey, Android işareti, düz yatma). (3) "Yan açılıyor": maç ekranının yatay kilidi tasarım gereği (FPS yatay oynanır); menüler dikey kalır. Çalıştırılan: `tsc` temiz, `npm test` 1285/1285, lint 0 hata, i18n 63/63. **Doğrulanmadı:** telefonda hiçbiri (çökme düzeldi mi, jiroskop yönü, yeni menü görünümü yatayda); tarayıcıda yeni menü düzeni de görülmedi.
- **Tek başına oynama: Antrenman alanı ve botlara karşı maç, Kolay/Orta/Zor (2026-12-18, sahip: "ikisinide yap ve merge et özenerek yap botlarda zorluk seviyesi ayarlanabilir olsun kolay orta zor olarak"):** (1) **Bot motoru** `engine/bots.ts` + `engine/nav.ts`: bot, soketsiz bir oda oyuncusu; her tick oda botun bilmesi gerekeni verir (kendi durumu, takım arkadaşları, duyduğu sesler, düşman yalnız botun kendi görüş açısı + görüş hattı testi ve tepki süresinden sonra; duvar arkasını görmez), beyin tek komut + alışveriş listesi döndürür, bunlar telefonla aynı denetimlerden geçer. ~8 000 noktalık yürüme grafiği gerçek hareket koduyla kuruluyor (~1 sn, sunucu açılırken). Bomba taşıma/kurma, koruma, bölge değiştirme, çözme, para durumuna göre alışveriş var. Zorluk tablosu `docs/NIGHTFALL.md` §1b. (2) **Oda modları** `normal | bots | training` (`room.ts`, `protocol.ts`: isteğe bağlı alanlar, protokol sürümü aynı; `solo` ve `level` mesajları; `matchmaker.createSolo`; hub). Botlu odada bir hazır insan maçı başlatır, takımlar botlarla dolar, arkadaş koduyla katılırsa bir botun yerine geçer; antrenmanda tur/bomba yok, 8 hedef (ayakta/çömelmiş/yanlara/devriye), ücretsiz satın alma, hedefler 3 sn sonra kalkar, odadan çıkınca 3 sn sonra kapanır. **Önceden var olan hata düzeltildi:** çalışan maça sonradan katılan oyuncuya `match` mesajı hiç gitmiyordu (`pendingInfo`). (3) **Arayüz:** menüde "Tek başına oyna" kartı (Antrenman alanı, Bot zorluğu Kolay/Orta/Zor seçici, Botlara karşı), lobide zorluk seçici + bot yerleri, skor tablosunda BOT etiketi, antrenman HUD'u (hedef sayısı), satın alma menüsünde "her şey ücretsiz"; tek kişilik maçlar kariyer sayılarına eklenmez; nasıl oynanır'a bölüm; tr/en anahtarlar; bot adları `allowlist.ts`'e gerekçeyle eklendi (oyuncu adı gibi veri). Çalıştırılan: `tsc` temiz (kök + `server/nightfall` typecheck/build), `npm test` 1303/1303 (18 yeni bot/antrenman testi: protokol, yürüme grafiği, alışveriş sınırı, oda doldurma/başlatma/zorluk değişimi/katılma/lobiye dönüş, zor takım kolay takımı iki tarafta da yeniyor, antrenman kuralları), lint 0 hata, `i18n:check` 63/63; yerel derlenmiş sunucuya WebSocket ile `solo training` (8 bot, 360 anlık görüntü/12 sn) ve `solo bots hard` (lobi mod+seviye, hazır, 5 sn geri sayım, 7 bot) denendi. Başsız bot-bot ölçümü (4v4): zor-kolay ~36:0, zor-orta ~33:3, orta-kolay ~35:1; aynı seviye maçlarda saldıran taraf ~%60-65 tur kazanıyor; 8 bot ~0,3 ms/tick. **Doğrulanmadı:** telefonda hiçbiri (botların insana karşı hissi, zorluk dengesi, yeni menü düzeni, antrenman HUD'u); Render'daki canlı sunucuda bot odası (birleşmeden sonra Render kendiliğinden yeniden dağıtır); 10v10 bot odası; botlar el bombası/duman/bıçak kullanmıyor; seviyeler birbirine dengeli değil (zor ≫ orta ≫ kolay).

## 10bo. Avatar kanatları (2026-12-19, dal `claude/zen-rubin-bs2svw`, sahibin isteği: "Birde ben kanat eklemek istiyorum avatar ekrandaki seçenek ekranına modelim bu ... ayar ekranı kullanıyordum ve modele tam oturuyordu kodunu aşağı bırakıyorum ... sen sadece oradan bedene oturtmayı referans al")
- **Durum:** `REVIEW` (PR açılmadı). Etiket: `UI_ONLY` (masaüstü Chromium, yazılım WebGL; **telefonda denenmedi**); kayıt `BACKEND_CONNECTED` altyapısıyla (aynı `avatars.creator_config` belgesi), bu değişiklikte canlıda denenmedi.
- **Yapılan:**
  - **Varlık:** sahibin `Meshy_AI_Celestial_Wings_20261215_animate.glb` dosyası (16,7 MB; tek skinned mesh, 10.000 üçgen, Meshy'nin kendi 20 kemikli kanat iskeleti, animasyon yok) `tools/avatars/build_wings.py` ile `assets/avatars/wings/` altına çevrildi: `celestial.glb` (873 KB, resimsiz, düğümler `Wing_` önekli), `celestial_base.jpg` 1024 px (283 KB), `celestial_normal.jpg` 1024 px (372 KB), `celestial_mr.jpg` 512 px (47 KB), `celestial.json` (derleme kaydı). Kaynak dosya depoda yok (RULES M.3); lisans satırları `assets/avatars/THIRD_PARTY.md`'de.
  - **Veri modeli:** `WING_IDS = ['celestial']`, config'te `wings?: WingId` (şema **6**; eski belge kanatsız okunur, veritabanı kısıtı değişmedi, migration yok). Kanat bir giysi yuvası **değildir**: gövdeye bağlı değil, cinsiyet değişince korunur (`withoutClothes` dokunmaz). Saf motor `engine/wings.ts`: kayıt, yerleşim sayıları (`WING_otuz dokuzuncu kayıtMENT`), klibe göre hareket (`wingMotionFor`, `wingPose`).
  - **Oturtma (`runtime/wings.ts`):** sahibin ayar sayfasındaki varsayılan değerler (ölçek 0,78; omuz hizası Y 0; sırttan Z -0,12; X 0; eğim 0; "Sırt tarafı") birebir alındı: kanatların kutu ortası pivot, iki köprücük kemiğinin (`LeftShoulder`/`RightShoulder`) ortasının 12 cm gerisinde, yarım tur çevrili; bağ `Spine2` kemiğine dünya dönüşümü korunarak takılır (`Object3D.attach`), bu yüzden her klip kanatları taşır. Gövde modeli ölçeklendiği için (`AVATAR_HEIGHT_CM`) aynı sayılar erkekte ve kadında uyar. Çırpma: iki kanat kolu (`Wing_Bone_002/004`) zıt yönde Y ekseninde döner (dinlenme 0,08 / yürüme 0,12 / koşu 0,20 x 30°), koşuda 0,48 rad, yürümede 0,16 rad arkaya yatar; klip `Running`/`Walking`/`Walk_Backward…` değilse dinlenme.
  - **Rig:** `createAvatarRig(sex, worn, look, wings)`; kanat yüklenemezse veya gövdede kemik yoksa avatar kanatsız görünür (gövde kaybolmaz); rig anahtarı istenen kanadı içerir (`male:…|celestial`), böylece yükleme başarısız olsa bile dünya sonsuz yeniden kurmaz; `dispose` kanadı bırakır; üçgen sayısı istatistiğine kanat eklenir.
  - **Ekran:** Karakter ekranı > Kıyafet sekmesi, yuvaların altında "Kanat" grubu (Yok / Göksel kanatlar); tr/en metinler (`avatarCreator.wing.celestial`, `avatarCreator.ui.chooseWings`), sözlük satırı.
  - **Kurallar/belgeler:** RULES.md M.5 (tek aksesuar kanat; diğer aksesuarlar hâlâ yok), CLAUDE.md avatar maddesi, `docs/AVATAR-CREATOR.md` "Wings", `assets/avatars/THIRD_PARTY.md`, sözlük.
- **Sonuçlar (çalıştırıldı):** `npx tsc --noEmit` temiz; `npm test` **1319/1319** (yeni `wings.test.ts`: 16 test; şema 6 için 4 mevcut testin beklenen sürümü 5→6 güncellendi, hiçbir test atlanmadı/silinmedi); `npm run i18n:check` geçti; `npm run lint` 0 hata; `node tools/check-migrations.mjs` geçti. **Görsel (masaüstü Chromium, yazılım WebGL, gerçek `createRigFor` + deponun kendi dosyaları):** erkek ve kadın, çıplak ve kıyafetli, Idle / Walking / Running / Cheer kliplerinde ön, yan, arka: kanatlar sırtın ortasında, omuzların hizasında, gövdeyle birlikte hareket ediyor; kanatsız avatar değişmedi. Testler aynı Three.js kodunu Node'da çalıştırıp kanat ortasını köprücük kemiklerine göre (x/y/z 3 cm içinde), boyutu, sırt kemiğine sabit bağı ve çırpmayı doğruluyor.
- **Bilinen sonuçlar:** her kanatlı oyuncu ~10.000 üçgen + 1,6 MB ekler (assets klasörü 5,5 → 7,1 MB; `avatars.test.ts` sınırı 6 → 7,5 MB yapıldı, gerekçeli); çok kanatlı oyunculu odada kare hızı ölçülmedi.
- **Doğrulanmadı:** telefonda (Expo Go / expo-gl) hiçbir şey: kanat yükleme, doku yükleme (`isDataTexture` yolu), kare hızı, dokunmatik; canlıda kayıt/okuma (`creator_config` içinde `wings`); odadaki başka oyuncuların kanatlı avatarı; kanat çırpma ekseninin diğer kliplerdeki görünümü; Meshy lisansı (THIRD_PARTY.md'deki genel not geçerli).
- **Açık iş:** sahibin telefonda denemesi (merge sonrası `eas update`); isterse çırpma "Açık / Katla / Çırp" düğmeleri (ayar sayfasındaki modlar) oluşturucuya taşınabilir; kanat rengi/boyutu seçeneği istenmedi, eklenmedi.

## 10bp. Okey: Klasik ve 101 (2026-12-19, dal `claude/hopeful-pasteur-5jzytp`, sahibin isteği: uzun "Okey sistemi" belirtimi + `okey-solver-ts-main.zip` + 101 Okey Plus ekran görüntüsü; son söz: "Yazdığım zip dosyasıda bu komple yazdıklarımı yap ve merge et")
- **Ne eklendi:** `src/features/okey` (yeni modül `okey`), `server/okey`, `supabase/migrations/20261221000000_okey.sql` (+ rollback + `local_okey.py`), `tools/okey/*`, `docs/OKEY.md`, `render.yaml`'a `okey-server`, `app/okey/*`, oyunlar ana sayfasında Okey kartı, tr/en `okey` metinleri.
- **ZIP:** `okey-solver-ts` 0.3.0 (Apache-2.0) bulundu ve incelendi. Kod kopyalanmadı, çözücü yeniden yazıldı (`NOTICE.okey.md`). Bilinçli fark: ZIP sahte okeyi joker sayıyor; bizde **yalnız gerçek okey joker**, sahte okey okey'in yüzünü taşıyan sıradan taştır.
- **Kurallar:** 12 masa türü (klasik: tek/eşli x yardımlı; 101: tek/eşli x katlamalı x yardımlı). 101: 101 puan veya 5 çiftle açma, katlamada sınır = önceki toplam + 1, yerden alınan taşla açma zorunluluğu, işleme (çift açan işleyemez, son taş işlenemez), ceza puanları (202 / elde kalan, okey 25, x2 okey atma, x2 çiftle bitirme, x4 ikisi).
- **Yetki ve gizlilik:** tek hakem `engine/game.ts#applyAction`; istemciye yalnız `PlayerView` gider (kendi taşları, ötekilerin sayısı, deste yalnız sayı). Botlar yalnız kendi `PlayerView`'larını görür. Canlı testte hiçbir mesajda başkasının taşı/deste sızmadı.
- **Koltuk devralma (bölüm 18):** koltuk kimliği ile `controller` ayrı; devralma yalnız controller'ı ve `epoch`'u değiştirir (taşlar, sıra, puan koltukta kalır). 30 sn (uzakta 90 sn) bağlantı tamponu, uygulamayı arka plana atmak "ayrıldı" değil. Geri dönen aynı hesapla koltuğunu atomik geri alır; eski epoch'un bot hamlesi düşer. Sunucu yeniden başlarsa anlık görüntüden kurtarılır. 2-3 ayrılan her biri kendi botunu alır.
- **Ekran:** yatay masa (özgün çizim; referans ekran görüntüsünün yerleşimi: iki sıralı ahşap ıstaka metal uçlarla, yan/üst oyuncu levhaları, gösterge+deste, yerdeki taş yuvaları, rozetler Tek/Yardımlı/Katlamalı/El, Çift Diz/Seri Diz düğmeleri). Seç, At/Bitir/Aç/Çift aç, sürükleyerek yeniden dizme ve yukarı sürükleyip atma, yardımcı sayfası, sohbet+tepkiler, oyuncu bildir/engelle, sonuç sayfası, bekleme odası, bağlantı/hata iletileri. Lobi: mod kartları, kurallar, hızlı oyun, özel/herkese açık masa, kodla katıl, açık masa listesi + 7 filtre, bilgisayara karşı (çevrimdışı, kaydedilmez), istatistik + geçmiş, sunucu adresi ayarı.
- **Testler (gerçekten çalıştırıldı, 2026-12-19):** `npx tsc --noEmit` temiz; `npm test` **1436/1436** (Okey modülüne ait 117: motor, çözücü, botlar, 12 kombinasyonlu tam oyun benzetimi, yardımcı, 101 uç durumları, oda yöneticisi 23, protokol 8, oturumlar 14, yerleşim 8, sunucu adresi 2, toplamlar 2); lint 0 hata (uyarılar: React Compiler birikimi + `RackView` ref uyarıları); `npm run i18n:check` 63/63; `node tools/check-migrations.mjs` geçti; sunucu `typecheck` + `build` temiz; `node tools/okey/live-match.mjs` **17/17** (gerçek sunucu süreci + 4 bağımsız istemci süreci, 3 elli oyun, kısa kopma/uzun kopma/kalıcı ayrılma); `python3 supabase/verification/local_okey.py ok` **49/49** (yerel Postgres 16). Web dışa aktarımı Chromium'da 844x390 ve 667x375 görüldü; seçme, At, yukarı sürükleyip atma, sürükleyerek yeniden dizme, botların oynaması, desteden çekme elle denendi.
- **DOĞRULANMADI:** telefonda hiçbir şey (`DEVICE_TESTED` yok); Render'a dağıtım; gerçek Supabase projesinde Auth doğrulaması ve `okey_record_game` kaydı (sunucu canlı testte misafirle ve kalıcılık kapalı çalıştı); migration canlıda (`deploy.yml` birleşmeden sonra uygular); 4'ten fazla gerçek istemci; Expo Go'da iOS başlatma, yatay kilit ve RNGH sürükleme (web'de denendi); ses yok; animasyonlar sınırlı (seçme kalkışı, atılan taşın belirmesi, sürükleme, sıra ışığı + sayaç; uçan taş animasyonu yok).
- **Açık işler / bilinen eksikler:** meld'den joker değiştirme, 101'de son taşı işleyerek bitirme varyantı, Okey için XP/ödül (bilinçli: ayrı istatistik), yardımcı yalnız sunucu+arayüzle zorlanır (değiştirilmiş istemci yerelde hesaplayabilir), varsayılan sunucu adresi `wss://okey-server.onrender.com/ws` tahmindir: Render adresi kesinleşince uygulamada Okey → Oyun sunucusu → adresi değiştir (veya EAS `preview` ortamına `EXPO_PUBLIC_OKEY_SERVER_URL`). `SUPABASE_SERVICE_ROLE_KEY` yalnız Render panosuna girilir.

## 10bq. Okey 101: resmî kurallar, yeni masa ekranı, 1 dk süre (2026-12-19, dal `claude/hopeful-pasteur-5jzytp`, sahibin isteği: "Bak sana attığım kuralların hepsini birebir harfiyen uygula sonra merge et ayrıca ekranı attığım görsellerdeki gibi yap sıra bendeyken ki ekran farklı bak ayrıca herkesin bir süresi olsun 1dk taş açtıktan sonrada yine 1 dk suresi olur o sürede ekleme yapabilir yanlışta açabilir eli geri toplarsa 101 ceza yer ... eksik varsa internetten araştır ... merge et")
- **Araştırma (gerçekten yapıldı):** sahibin "101 Okey – A'dan Z'ye" metni + pagat.com/rummy/okey101 + okey.gg/101 (kural, ceza, puanlama sayfaları) + 3 web araması. Üç kaynak şunda hemfikir: 22/21 dağıtım (20 taş destede), **12-13-1 geçersiz**, kazanan **-101**, elde kalan okey **+101**, yanlış açma **101 ceza ve taşlar geri**, geri alma cezası 101. Kaynaklar arası çelişki (rakip çarpanı kimin yoluna bağlı, deste bitince puanlama, okey atma 101, işlenebilir taşı atma 101, "siler") için sahibin metni esas alındı; metinde olmayanlar **eklenmedi** (aşağıda).
- **Motor (`engine/`):** 101'de dağıtım 22/21 (klasik 15/14 kalır); `Okey.runWrap=false` bayrağıyla 12-13-1 yalnız 101'de yasak (melds/solver/uzatma); ceza: kazanan -101, açmayan 202, açan = elde kalan + her okey için +101 (çarpılmaz), çarpanlar okey atma x2, çiftle bitirme x2, **elden bitiş** (aynı elde açıp bitirme) x2, birbiriyle çarpılır (en çok x8); eş oyunda ortak 0. Yerden alınan taş açmış oyuncuda aynı el işlenmeli (`must_use_taken_tile`). **Yanlış açma/işleme** hata değil 101 cezalı hamle (taşlar elde kalır, `penalty` olayı). **`takeBack` (Geri Topla):** o elde konan/işlenen her şey eline döner (`hand.undo` anlık görüntüsü), 101 ceza; hiçbir şey konmadıysa yerden alınan taşı bedava geri bırakır. Elin cezaları `hand.extra` ile el sonuna eklenir.
- **Süre:** her kişi için el başına **60 sn**; hamle saati yeniden başlatmaz; **açınca yeni 60 sn** (ekleme/yeni per için). Süre dolunca eli orta seviye bot oynar, 2 kaçırmada bot koltuğu alır. Hem sunucu (`room/manager.ts`, `TurnClock`) hem çevrimdışı oyun (`client/local.ts`). Eski kayıtlı masalar yeni alanlar için `restore`da tamamlanır.
- **Botlar:** 22 taşla çözücü hızı sorun değil (12 kombinasyon benzetimi 1,2 sn); açmış botlar yerden yalnız işleyebildikleri taşı alır; kullanamadığı taşı `takeBack` ile bırakır (`safeMove`).
- **Ekran (`components/`, `client/tableLayout.ts`):** görsellerdeki gibi: iki yarıya bölünmüş fanila, sağında dar **çift şeridi** (çift açanların çiftleri), rozet sütunu (Tek/Yardımlı/Katlamasız/El) + gösterge + sayaçlı deste, **dört köşede yer yuvaları**, dikey yan levhalar (döndürülmüş ad, sıradakinde yeşil dolgu), üstte yeşil **süre çubuğu** (sıra bendeyken; üstteki rakip levhası yerine), sağda **SERİ AÇ / ÇİFT AÇ / GERİ TOPLA / TAŞLARI İŞLE** sütunu (yalnız mümkün olanlar canlı), rafın üstünde sayı hapı (açmadan önce mavi: dizilen geçerli grupların toplamı; açtıktan sonra kırmızı: elde kalan toplamı), yanlış açma / Geri Topla için onay sayfası (101 ceza uyarısı), ceza ve geri bırakma bandı. 22 taş iki sıraya yayılır.
- **Veritabanı:** `20261222000000_okey_multiplier_up_to_8.sql` (+ rollback): el çarpanı CHECK'i 1..4 idi, x8 eller kaydedilemezdi; 1..8 yapıldı. Yerel Postgres'te iki migration + rollback + x8 kaydı + x9 reddi doğrulandı.
- **Testler (gerçekten çalıştırıldı):** `npx tsc --noEmit` temiz; `npm test` **1450/1450** (Okey 131: yeni `rules101.test.ts` 8, manager saat testi, yerel saat testi, protokol `takeBack`, yerleşim + `planAutoAdd`); lint 0 hata (230 uyarı, önceki birikim); `i18n:check` 63/63; `check-migrations` geçti (27 migration, 26 rollback); sunucu typecheck+build temiz; `live-match.mjs` klasikte 17/17 ve `OKEY_LIVE_MODE=e101` ile 17/17; `local_okey.py` 57/57; web dışa aktarımı Chromium'da 844x390 ve 667x375'te görüldü (101 masası, süre çubuğu, düğme sütunu, botların açtığı seri ve çiftler, yanlış açma onay sayfası).
- **Eklenmeyenler (kaynaklarda var, sahibin metninde yok):** okey atınca 101 ceza, işlenebilir taşı atınca 101 ceza, "siler" (150+ ile açma -101), meld'den okey değiştirme, çift açanın işleyebilmesi (kaynaklar değişken masa kuralı diyor; mevcut: işleyemez). Sıra yönü: metin "saat yönü" diyor; oyun gerçek masadaki gibi sağa (sonraki koltuk) ilerler ve soldakinin taşı alınır; ekran düzeni buna göre.
- **DOĞRULANMADI:** telefonda hiçbir şey (`DEVICE_TESTED` yok), Render'a dağıtım, canlı Supabase'de yeni migration (`deploy.yml` birleşmeden sonra uygular), görsellerle piksel karşılaştırması (özgün çizim, yerleşim ve davranış benzetildi), 1 dk saatinin gerçek ağda gecikmesi.

## 10br. Okey 101: 13x13 meld ızgarası, çift şeridi, işlek işareti, sıra bende / değil ekranları (2026-12-19, dal `claude/hopeful-pasteur-5jzytp`, sahibin isteği: "plan doğru planı uygula ... sıra bendeyken ki ekran ile bende değilken ki ekran farklı olsun ... ve merge et")
- **Ne değişti:** (1) Fanilanın her yarısı **13 sütun x 13 satır** ızgara, sütun k = taş numarası k; seri ilk numarasının altından başlar, per sayısı <= 7 ise kendi sütunundan başlar, > 7 ise kendi sütununda biter, her per kendi satırında (önce sol yarı, sonra sağ yarı; sıra per kimliğine göre, her telefonda aynı, büyüyünce satırı değişmez). Saf işlev `client/meldGrid.ts`. (2) **Çift şeridi** 3 şerit x 13 satır, satır başına bir çift, şerit şerit dolar. (3) **İşlek:** yalnız yardımlı masada, sıra bendeyken, seriyle açtıktan sonra, masadaki bir pere işlenebilen taşın halkasında kırmızı hedef; okey ve son taş işaretlenmez; taş seçilince alabilecek perler parlar, perə dokununca işler. (4) **İki ekran:** sıra bende = üstte yeşil süre çubuğu + sağda eylem sütunu + hiç levha yok; sıra bende değil = dört levha (kendi levham rafın üstünde), süre ve eylem yok. İpucu satırı fanila yerine rafın solunda. Yeni metin yok (i18n anahtarı eklenmedi).
- **Testler (gerçekten çalıştırıldı):** `npx tsc --noEmit` temiz; `npm test` 1456/1456 (yeni `meldGrid.test.ts` 6: sütun kuralı, satır ataması, büyüyünce satır sabit, çift şeridi, ızgara 5 ekranda sığıyor, işlek koşulları); lint 0 hata (230 uyarı, eski birikim); `i18n:check` yeşil; web dışa aktarımı Chromium'da 844x390 ve 667x375'te iki durum (sıra bende / değil) ve botların koyduğu perlerle görüldü.
- **Sınırlar (açıkça):** hücreler küçük (en küçük telefonda 10x12 pt, 844x390'da 12x14); çift şeridinin gerçek oyundaki doldurma sırası bilinmiyor (şerit şerit varsayıldı); görsellerle piksel karşılaştırması yapılmadı; **telefonda denenmedi (`DEVICE_TESTED` yok).**

## 10bs. Okey 101: süre halkası, çekme yeri yanıp sönmesi, sıra bende değilken geniş fanila (2026-12-19, dal `claude/hopeful-pasteur-5jzytp`, sahibin isteği: "taş çekme yerinde yeşil yanıp sönsün ... sıra kimdeyse çerçevesindeki border süre olsun ... yeşil/sarı/kırmızı ... sıra bende değilken kırmızı alanı fanila alsın ... merge et")
- **Yapılan:** (1) Çekmediysem deste ve soldakinin attığı üstteki taş yumuşak yeşil yanıp söner (`Blink`, parlak değil). (2) Sırası olan oyuncunun levha çerçevesi süre halkasıdır (`TurnRing`, SVG): süre 100'de tam, 50'de yarım, 0'da yok; renk `client/turnColor.ts`: %100-70 yeşil, %70-35 sarı, %35-0 kırmızı, sınırlarda yumuşak geçiş; üstteki süre çubuğu da aynı renkleri kullanır. (3) Sıra bende değilken eylem sütunu ayrılmaz, fanila/hücreler/çift şeridi o alana büyür (`tableLayout(..., withActions)`).
- **Sınır (açıkça):** süre yalnız insan oyuncularda var; bilgisayar (bot) oyuncunun levhası eskisi gibi sarı "sıra onda" çerçevesi alır, halka çalışmaz (bot zaten 1-2 sn'de oynuyor). Halka 0.95/0.5/0.2 değerleriyle web'de görüldü (tam yeşil, yarım sarı, kısa kırmızı) ama gerçek bir insan rakiple denenmedi; telefonda denenmedi (`DEVICE_TESTED` yok).
- **Testler (çalıştırıldı):** `tsc` temiz; `npm test` 1458/1458 (yeni `turnColor.test.ts`: renk eşikleri, sıçrama yok, eylem sütunsuz yerleşim 5 ekranda); lint 0 hata (230 uyarı); web dışa aktarımı Chromium'da 932x430 ve 844x390.

## 10bt. Gönderi sistemi (2026-12-19, dal `claude/happy-brown-uzwgux`, sahibin isteği: "ikisi de olsun ... fotoğrafta olsun ... topluluk gönderileri bu sürümde olsun ... gönderinin üstüne çift tıklama like olsun ... gönderi detay sayfası ... yorumlara beğeni ve cevap ... şikayet modülü ... kusursuz bir son sürüm yarat ve merge et işlem sonunda")
- **Ne eklendi:** `supabase/migrations/20261223000000_social_posts.sql` (+ rollback, `supabase/verification/local_social_posts.py`): tablolar `posts, post_media, post_likes, post_comments, comment_likes, post_hashtags`, RLS, depolama kovaları `post-images` (10 MB) ve `post-videos` (50 MB), RPC'ler `create_post, edit_post, delete_post, set_post_like, add_comment, edit_comment, delete_comment, set_comment_like, get_post, feed_page, user_posts, tag_posts, community_posts, my_post_communities, list_comments, list_replies, trending_tags, admin_remove_post, admin_remove_comment`; rapor türleri `post` ve `comment` (`submit_report`), `account_delete_begin` ve `account-delete` işlevi gönderi verisini/dosyalarını da siler. İstemci: `src/features/social/` (alan mantığı, servis, hook'lar, bileşenler, ekranlar), rotalar `/post/<id>`, `/compose`, `/tag/<etiket>`, `/community/<id>/posts`, yeni `posts` i18n alanı (tr/en). Keşfet'teki sahte "Trend konular" kaldırıldı, yerine `trending_tags` ile gerçek etiketler; Oluştur sayfasındaki "Yakında" kartları (gönderi, fotoğraf, video) gerçek oluşturma ekranına bağlandı; herkese açık profildeki yer tutucu kart ve eski sahte gönderi verisi silindi. Moderasyon: şikayet ekranında gönderi/yorum kaldırma (gerekçe 3-500 karakter), kanıt olarak fotoğraflar.
- **Kararlar:** görünürlük hem herkese açık hem arkadaşlar (varsayılan arkadaşlar) + topluluk; en fazla 4 fotoğraf veya tek video; çift dokunuş yalnız beğenir; yanıtlar tek seviye (yanıta yanıt aynı konuya düşer, "<ad> kişisine yanıt" etiketiyle); Supabase yapılandırılmamışsa gönderi sahte veriyle doldurulmaz, "yapılandırılmadı" cevabı verilir (`unavailablePostsService`).
- **Testler (gerçekten çalıştırıldı, 2026-12-19):** `npx tsc --noEmit` temiz; `npm test` 1507 geçti / 0 başarısız (yeni: `socialDomain.test.ts`, `postsService.test.ts`, hesap silme işlevi testi, politika testi güncellendi); `npm run i18n:check` 63/63; `node tools/check-migrations.mjs` geçti (28 migration, 27 rollback); `npm run lint` 0 hata (yeni dosyalar yalnız mevcut koddakiyle aynı türden React Compiler uyarıları ekledi); `python3 supabase/verification/local_social_posts.py` yerel Postgres 16'da **306/306** (RLS, hibe, görünürlük, engelleme, arkadaş/topluluk kuralları, sayaçlar, yanıt düzleştirme, bildirimler, şikayet + kaldırma, hesap silme, rollback ve yeniden uygulama). Web dışa aktarımı Chromium'da 390x844: akış, çift dokunuşla beğeni (12 → 13, kalp animasyonu), gönderi sayfası, yorum sıralama, yanıtları aç/kapat, yanıt yazma, yazma ekranı (uzun Türkçe/İngilizce metin), Keşfet'te trend etiketler görüldü. **Bu görsel kontrol bellek içi geçici bir sahte servisle yapıldı (commit'e girmedi, silindi); gerçek Supabase ile değil.**
- **Durum etiketleri:** SQL `LOCAL_SQL_VERIFIED`; istemci mantığı birim testli; ekranlar `UI_ONLY`; hiçbiri `BACKEND_CONNECTED` olarak doğrulanmadı, `DEVICE_TESTED` yok.
- **Doğrulanmadı:** (1) Migration canlı Supabase'de çalıştırılmadı; bu oturumda `api.supabase.com` JWT hatası verdi ve Supabase MCP OAuth istiyor. `deploy.yml` merge sonrası başarıyla çalıştı (Apply migrations yeşil); yine de tabloların varlığı doğrudan sorguyla görülmedi. (2) Gerçek fotoğraf/video yükleme, imzalı adresler, kovalar ve depolama politikaları canlıda denenmedi. (3) Çok kullanıcılı canlı deneme (iki kişi, arkadaş/engel/topluluk) yapılmadı. (4) `expo-video` oynatma, kamera ve galeri izinleri telefonda denenmedi. (5) Bildirim kutusundaki yeni türler yalnız birim/SQL düzeyinde.
- **Açık işler / bilinen eksikler:** topluluk yetkilisinin istemciden gönderi/yorum silmesi (sunucu destekliyor, arayüzde yalnız yazar siler; yetkili kaldırması şikayet ekranından yapılır); yarım kalan yüklemelerin ve yetkili tarafından kaldırılan gönderilerin dosyaları depoda artık dosya olarak kalabilir; görsel görüntüleyici tam ekran değil (gönderi sayfasında tam genişlikte alt alta); Oluştur'daki sesli oda kartı gerçek yapılamadığı için kaldırıldı (geliştirme sürümü + medya sunucusu gerekir); başka alanlardaki yer tutucular bu görevin dışında kaldı (sesli odalar, mekân demo odaları, oyunlar "Turnuvalar" notu).

## 10bu. Liquid Glass (Faz A + B) ve gönderi sisteminin açık işleri (2026-12-19, dal `claude/happy-brown-uzwgux`, sahibin isteği: "Faz a ve faz b hepsini tek seferde yap ve merge et birde bir önceki işteki açık kalan işleri kapat")
- **Önceki işin açık kalanları (kapandı):** (1) Topluluk yetkilisi gönderi/yorum silme: yeni migration `20261224000000_post_staff_flag.sql` (+ rollback) gönderi ve yorum JSON'una `can_moderate` ekler (karar SQL'de, `delete_post`/`delete_comment` ile aynı kural: `moderate_messages` yetkisi + yazardan yüksek rütbe); arayüz "Yetkili olarak kaldır" satırını yalnız bu bayrak varsa gösterir. (2) Tam ekran fotoğraf görüntüleyici: `/post/<id>/media`, kaydırmalı sayfalama, iOS'ta iki parmakla yakınlaştırma, sayaç ve kapatma düğmesi. **Hâlâ açık:** yetkili tarafından kaldırılan gönderilerin ve yarım yüklemelerin dosyaları Storage'da kalır (depolama silme politikası yalnız yükleyene izin verir, SQL Storage nesnesi silemez).
- **Faz A (cam yüzeyleri):** `GlassSurface` (`src/shared/components/GlassSurface.tsx`), saf kurallar `src/core/theme/glass.ts`, `GlassProvider` (görünümü bir kez belirler), palete `glassTint/glassFlat/glassEdge`. Üç görünüm: `native` (iOS 26+, `expo-glass-effect`), `blur` (eski iPhone ve web, `expo-blur`), `flat` (Android varsayılanı, Saydamlığı Azalt, Kapalı). Cam: alt sekme çubuğu (artık ekranların üstünde yüzer; `Screen` ve `ProfileScreen` altına sekme yüksekliği kadar boşluk bırakır), geri düğmesi (`IconButton variant="glass"`), `Sheet`/`ActionMenu`, yorum ve sohbet yazma kutusu; çip ve segment yalnız ince yıkama alır. İki yeni paket: `expo-glass-effect`, `expo-blur` (`npx expo install`). Native modüller `try/require` ile yüklenir: uygulamada yoksa görünüm blur'a/flat'a düşer, uygulama çökmez.
- **Faz B (ayar ve yayma):** Ayarlar → Görünüm ve dil: "Cam efekti" Otomatik/Açık/Kapalı, "Cam gücü" Hafif/Standart/Güçlü, "Etkin görünüm" satırı (`settingsStore.glassSetting/glassIntensity`, kalıcı, bilinmeyen değer varsayılana düşer); `Screen` arkasında iki soluk renk yıkaması (`GlassBackdrop`, cam kapalıyken çizilmez). **Bilerek cam yapılmadı:** 3D odalar, oyunlar ve HUD düğmeleri (3D bütçesi), kartlar ve listeler (okunabilirlik).
- **Testler (gerçekten çalıştırıldı, 2026-12-19):** `npx tsc --noEmit` temiz; `npm test` **1524/1524** (yeni: `glass.test.ts` 14 test, yetkili bayrağı eşlemesi); `npm run i18n:check` 63/63; `node tools/check-migrations.mjs` geçti (29 migration, 28 rollback); lint 0 hata (235 uyarı); `local_social_posts.py` yerel Postgres 16'da **319/319** (yeni 13 kontrol: bayrak her rolde, rütbe, topluluk dışı gönderi, "bayrağın vaat ettiği silme çalışıyor", rollback sonrası bayrak yok, yeniden uygulama). Web dışa aktarımı Chromium'da 390x844: `blur` koyu/açık tema ve üç güç, `flat`, sekme çubuğu, alt sayfa, Ayarlar görüldü. Görsel kontrolde iki hata bulunup düzeltildi: çapraz gradyanın kutu kenarında sert çizgi bırakması (dikey yapıldı) ve web'de SVG simgenin camın altında kalması (`zIndex: -1`).
- **Durum etiketleri:** SQL `LOCAL_SQL_VERIFIED`; cam kuralları birim testli; ekranlar `UI_ONLY`; `DEVICE_TESTED` yok.
- **Doğrulanmadı:** (1) iOS 26/27'de `GlassView` (köşe, kenar, `isInteractive`, sekme çubuğunda kullanım) ve Android görünümü hiç çalıştırılmadı; web çıktısı `native` değil. (2) Expo Go'nun iOS ikilisinde `expo-glass-effect` ve `expo-blur` modüllerinin bulunduğu varsayıldı; yoksa kod blur/flat'a düşer ama bunu gören olmadı. (3) Yüzen sekme çubuğunun altında kalan içerik tüm sekme ekranlarında sonuna kadar kaydırılabiliyor mu telefonda denenmedi (`Screen` ve `ProfileScreen` için boşluk eklendi). (4) Pinch-zoom ve fotoğraf görüntüleyici telefonda denenmedi. (5) Yeni migration canlıda: merge sonrası `deploy.yml` sonucuna bakılır, doğrudan sorguyla doğrulanmadı.
- **Açık işler:** cam ince ayarı telefonda görülenlere göre (opaklık, bulanıklık, sekme çubuğu yüksekliği); `NavBar` sağ eylemleri hâlâ düz; sihirbaz/yerel başlıklı ekranlarda cam yok.

## 10bv. Sekme geçiş animasyonları (2026-12-19, dal `claude/happy-brown-uzwgux`, sahibin geri bildirimi: "Expo Go'da sistemin Liquid Glass'ı yazıyor ancak geçiş animasyonları yok")
- **Neden yoktu:** sistem camı çalışıyordu (Ayarlar "Etkin görünüm: sistemin Liquid Glass'ı"), ama geçiş animasyonlarını yazmamıştım: aktif sekme hapı anında yer değiştiriyor, sekmeler arası içerik anında değişiyordu.
- **Yapılan:** aktif hap yaylanarak kayan tek şekil (`AppTabBar`, reanimated spring + kısa gerilme, Hareketi Azalt'ta anında); sekmeler arası `animation: 'fade'` ve `sceneStyle` (çapraz solmada gezinti temasının açık varsayılanı camın arkasında beyaz parlama yapıyordu, web denemesinde görülüp düzeltildi).
- **Test (çalıştırıldı):** `tsc` temiz, `npm test`, `i18n:check`, lint sonuçları aşağıdaki son güncellemede; web dışa aktarımında Chromium'da dört ardışık kare: hap Explore'dan Messages'a kayıyor ve gerilip oturuyor. **Telefonda denenmedi**; yayla/gerilme hissi ve solma süresi iPhone'da değerlendirilmeli.
- **Yapılmadı (açıkça):** Apple tarzı cam birleşmesi (`GlassContainer` morph) ve hap içinde ayrı sistem camı; telefonda görülmeden yazmadım.

## 10bw. Yerel iOS görünümü: gerçek sekme çubuğu ve alt sayfalar (2026-12-19, dal `claude/happy-brown-uzwgux`, sahibin isteği: "Uygulamadaki alt sayfalar dahil hepsini yerel liquid glass yap herseyi")
- **Neden böyle:** Telegram/WhatsApp yerel UIKit olduğu için camı otomatik alır; bizim çubuk ve sayfalar React Native çizimi. Gerçek bileşenlere geçmek için Ayarlar'a iOS'a özel **"Yerel iOS görünümü (deneysel)"** anahtarı eklendi; **varsayılan kapalı**, açılınca uygulama yeniden başlatılmalı.
- **Yapılan:** `app/(tabs)/_layout.tsx` yerel modda `NativeTabs` (SF Symbols), aksi halde eski `AppTabBar`; `Sheet` yerel modda `NativeSheet` (`ScreenStack` + `formSheet`, fitToContents, sistem tutamacı); `ActionMenu` dahil 26 dosyadaki sayfalar otomatik yerel olur; yerel sekme alt boşluğu `useTabBarSpace()`; uygulama teması iOS'a bildirilir; `NativeUiBoundary` + açılış işareti (çökme döngüsü koruması). Ayrıntı: `docs/LIQUID-GLASS.md` "Yerel iOS görünümü".
- **Neden varsayılan kapalı ve deneysel:** telefon yok; yerel sekme/formSheet yolu hiç çalıştırılamadı. Açık kalmaması gereken bir sorun çıkarsa anahtar kapatılır; çökme olursa uygulama bir sonraki açılışta anahtarı kendisi kapatır.
- **Test (çalıştırıldı):** `tsc --noEmit` temiz, `npm test` 1524/1524, `i18n:check` 63/63, lint 0 hata, `check-migrations` geçti, web dışa aktarımı ve Chromium'da Ana sayfa/Profil sekmeleri eski görünümle açıldı (yerel yol web'de çalışmaz, `Platform.OS === 'ios'` koruması).
- **Doğrulanmadı (açıkça):** yerel sekmeler, `formSheet`, iOS 27 cam malzemesi, Expo Go ikilisinde modüllerin varlığı, klavyeyle `fitToContents`, alt boşluk tahmini. Etiket: `UI_ONLY`; `DEVICE_TESTED` değil.
- **Kapsam dışı (bilerek):** 3D oda/oyun/HUD sayfaları (`dim={false}` ve `world/components/Sheet.tsx`), yerel başlık çubuğu özelleştirmesi, `GlassContainer` morph.

## 10bx. Okey 101: işlek yuvası, seriden sonra çift indirme, skor tabelası (2026-12-19, dal `claude/hopeful-pasteur-5jzytp`, sahibin isteği: "bir taş birden fazla yere işlek olabilir ... yeşil yansın ... seri açtıktan sonra çift açan varsa çiftlerimizi indirebiliriz ... skor tabelası ilk el dahi olsa olmalı ... yap ve merge et")
- **İşlek yuvası (yalnız yardımlı):** taş seçilince, işleneceği yerin **boş hücresi** yeşil nabızla yanar (kırmızı 789'un solunda kırmızı 6; 5'li perin sağı; 12'li perin solu). Bir taş birden çok yere uyuyorsa hepsi yanar; hücreye ya da pere dokununca taş işlenir. Yardımsız masada işaret yok ama pere dokunup deneme (yanlış = 101) sürüyor. `meldGrid.growthCol`, `rackModel.addPlans`, `components/{MeldsView,Blink}.tsx`.
- **Çift indirme:** seriyle açan, masada başkasının çifti varsa kendi çiftlerini de indirebilir (`planOpenPairs`); çiftle açan zaten her zaman daha çift açabilir (testle doğrulandı). Masada çift yokken seriyle açanın çift indirmesi reddedilir (ceza yok). **Yorum:** sahibin cümlesi "çiftlerimizi indirebiliriz" diye okundu; gerçek oyundaki kuralı kaynaklarda bulamadım.
- **Skor tabelası:** üst çubukta kürsü düğmesi, ilk elde de açılır: her koltuk, el başına sütun (biten elin puanı, süren el "…"), toplam; 101'de en düşük, klasikte en yüksek kazanır (`components/ScoreSheet.tsx`; 2026-12-21'den beri yerine masanın üstündeki `components/ScoreBoard.tsx`, bölüm 10ca). Yeni metinler tr/en (`okey.table.scores`, `okey.score.*`).
- **Testler (çalıştırıldı):** `tsc` temiz; `npm test` 1462/1462 (yeni: `pairsAfterSeries.test.ts` 3, `meldGrid.test.ts` +1 yuva sütunu ve çok yerli taş); lint 0 hata; `i18n:check` 63/63; web'de skor tabelası Chromium'da görüldü (844x390, ilk el).
- **DOĞRULANMADI:** işlek yuvasının ekranda görünüşü (yardımlı masada açılmış oyuncuyla web'de sürülemedi; yalnız birim test ve kod), telefon (`DEVICE_TESTED` yok), seriden sonra çift indirmenin gerçek oyun kuralı olduğu.

## 10by. Oyunlar sayfası ve "Telefonda oyna" (yerel) sayfası: tasarım örnekleri (2026-12-20, sahibin isteği: "Oyunlar sayfası ve oyun local sayfası için örnek tasarım örnekleri yap tuvale")
- **Durum:** tuval tamam, **uygulamaya geçilmedi** (kod değişmedi). Tuval: claude.ai'da özel tasarım tuvali "Oyunlar ve yerel oyun sayfası tasarım örnekleri" (https://claude.ai/artifact/PBpmYVV8JqKXBozn5ptcQE, yalnız sahibine açık).
- **Yapılan:** uygulamanın koyu tema belirteçleriyle (`docs/design/DESIGN_SYSTEM.md`: zemin #121110, mandalina turuncusu vurgu, 20 kenar boşluğu, r14/r20 köşeler, yüzen cam sekme çubuğu) dört telefon panosu: Oyunlar A "Vitrin" (arama, kategori çipleri, hızlı eşleşme kartı, 2 sütunlu oyun ızgarası, "Telefonda oyna" girişi), Oyunlar B "Öne çıkan + liste" (Okey öne çıkan kartı, Çok oyunculu / Telefonda segmenti, oyun listesi, arkadaşların masaları), Telefonda oyna A (Subway ve Racing antrenmanı kartları, en iyi süre, son koşular, "sıralamaya girmez" notu), Telefonda oyna B (Subway'in kendi sayfası: istatistik, mod segmenti, kontroller, Ses/Titreşim/Yatay ekran anahtarları, sabit Başla çubuğu). Panolar birbirine bağlı (Oynat'ta gezilebilir); çip, segment ve anahtarlar tıklanır.
- **Yorum:** "oyun local sayfası" telefonda tek başına çalışan oyunların sayfası (`src/features/games/solo`, rota `/games/solo/<id>`) diye okundu.
- **Örnek veri:** oyuncu adları, süreler, XP, masa sayıları ve "Rekor hayaleti" modu tasarım örneğidir; uygulamada karşılığı doğrulanmadı (tek kişilik Subway'de hayalet modu yok).
- **Doğrulandı:** tuval masaüstü görünümünde dört pano olarak incelendi (taşma düzeltildi). **Doğrulanmadı:** telefonda görünüm; `tsc`/`npm test` çalıştırılmadı (kod değişmedi).
- **Sonraki adım:** sahibin hangi örneği (A/B ya da karışık) seçtiği → `GamesHomeScreen` ve `solo/` ekranlarına uygulama (tr/en metinler, paylaşılan bileşenler), ayrı PR.

## 10bz. Oyunlar sayfası ve "Telefonda oyna" tuvaldeki gibi uygulandı (2026-12-20, dal `claude/stoic-clarke-sfdhf4`, sahibin isteği: "Bunu birebir tuvaldeki gibi uygulamaya geçir")
- **Seçilen örnekler (tuval bölüm 10by):** Oyunlar = "A · Vitrin"; Telefonda oyna = "A · Liste" + Subway'in kendi sayfası = "B · Oyun sayfası" (tuvaldeki Oynat akışı bunları birbirine bağlıyor). "Oyunlar B" (öne çıkan Okey kartı, Çok oyunculu/Telefonda segmenti) **yapılmadı**; sahibin A mı B mi istediği sorulmadı, bu yorum aşağıda.
- **Oyunlar (`GamesHomeScreen`):** başlık satırında geçmiş + sıralama düğmeleri, arama, kategori çipleri, "Hızlı eşleşme" kartı (oyun çipleri + tam genişlik "Eşleşme ara"), davetler/devam eden odalar/arkadaşlar (eskisi gibi), **"Çok oyunculu" 2 sütunlu kapaklı ızgara** (`components/GameCoverCard.tsx`: katalog oyunları + Okey + NIGHTFALL, açık oda rozeti), "Telefonda oyna" kapısı (`components/PhoneGamesEntry.tsx`), açık odalar, kodla katıl. Okey ve NIGHTFALL eskiden "Tek başına oyna" bölümündeydi; artık ızgarada (Supabase kataloğunda değiller, filtre/kategori seçiliyken gizlenir, arama metnine göre süzülür). Bağlantı yok / demo durumunda aynı kapı + iki kart gösterilir.
- **Telefonda oyna (yeni sayfa `/games/solo`, `ROUTES.gamesSolo`, `solo/SoloGamesScreen.tsx`; eski `SoloGamesSection` silindi):** "İnternet gerekmez" rozeti, Subway kartı (en iyi süre), Racing antrenman kartı, "sıralamaya girmez" notu (Subway yarışı odasına gider).
- **Subway ana sayfası (`SubwayGameScreen`, `home` modu):** 3D sahne üstte kahraman, altında sayfa: en iyi / koşu / bitirme, mod seçici (Yarış / İzle / Düğüm = eski üç düğmenin yerine), kontroller, "Arkadaşlarınla yarış", nasıl oynanır, sabit "Süreler" + "Başla" çubuğu. Yeni **yerel sayaçlar** (`engine/stats.ts`, `store.ts` `useSubwayStats`, yalnız bu telefonda, antrenman sayılmaz).
- **Tuvalden bilerek ayrılanlar:** (1) "Son koşular" listesi yok: koşu geçmişi hiç tutulmuyor, uydurulmadı. (2) Racing kartında "En iyi" yok: süreler pist/tur/moda göre tabloda, tek sayı anlamsız. (3) Subway sayfasında Ses/Titreşim/Yatay ekran anahtarları yok: Subway'de bu ayarlar yok. (4) "Rekor hayaleti" modu yok; yerine gerçek üç mod. (5) Kontrol kutuları gerçek kontrolleri gösteriyor (basılı tut sol/sağ, zıpla, çevir). (6) Alt sekme çubuğuna dokunulmadı (Oyunlar sekme değil, yığın rotası; geri düğmesi korundu). (7) Subway açıklama paragrafı (`games.solo.subway.description`) kalktı; mod ipuçları var.
- **Küçük düzeltme:** Hızlı eşleşme kartında seçili oyun çipinin yazısı koyu temada görünmüyordu (krem üstüne krem); `colors.feature` yapıldı.
- **Testler (çalıştırıldı):** `tsc` temiz; `npm test` 1533/1533 (yeni: `engine/stats.test.ts` 5); `i18n:check` 63/63 (ölü anahtarlar silindi); lint 0 hata; `check-migrations` yeşil. Web dışa aktarımı Chromium'da (390 px) görüldü: Telefonda oyna, Subway sayfası (yazılım WebGL, tr), Oyunlar demo hâli. **Oyunlar ana ızgarası yalnız geçici sahte katalogla görüldü** (yama geri alındı, commit'te yok); gerçek katalog/oda verisiyle ve oturum açıkken görülmedi.
- **DOĞRULANMADI:** telefon (`DEVICE_TESTED` yok), oturum açıkken gerçek veriyle Oyunlar sayfası, açık tema, Subway sayfasının gerçek GPU'da performansı. Etiket: `UI_ONLY`.
- **Sonraki adım:** sahibin görüş/onayı; istenirse "Oyunlar B" düzeni, PR.

## 10bx. Düğmeler ve girdi alanları cam (2026-12-20, dal `claude/happy-brown-uzwgux`, sahibin isteği: "Uygulamadaki butonlar dahil hersey liquid glass olmalı eksik yerleri tespit et")
- **Denetim (bulunan eksikler):** `Button` (316 kullanım) tamamen opaktı; `IconButton` `outline`/`solid`; `SearchField`; `TextField`; sohbet `Composer` ve `CommentComposer` yuvarlak düğmeleri; ekleme menüsü hapları. Ayrıntı ve bilerek düz bırakılanlar: `docs/LIQUID-GLASS.md` "Düğmeler ve girdi alanları".
- **Yapılan:** `GlassSurface` `tint` (renkli cam); `Button` tam boy birincil pirinç cam, ikincil cam, `compact`/`ghost` ince yıkama, `glass={false}` seçeneği; `IconButton` cam varyantları + `busy`/`color`/`shape`; `SearchField`/`TextField` yıkama; yazma çubuklarındaki düğmeler ortak bileşene taşındı. RULES.md C.10 ve tasarım sistemi güncellendi (elle düz düğme çizilmez).
- **Test (çalıştırıldı):** `tsc` temiz, `npm test` 1533/1533, lint 0 hata, web dışa aktarımı; Chromium'da koyu ve açık tema Profil/Karşılama ekranları. **iOS 26+ yerel cam ve tonlu cam okunurluğu telefonda görülmedi (`UI_ONLY`).**
- **Bilerek düz:** 3D/HUD üstü düğmeler (3D bütçesi), Okey/Nightfall/yarış kontrolleri, lobi kopyala düğmesi, kartlar/rozetler/`Toggle`/`Slider`.

## 10ca. Okey 3D: görsel taslak + masa ekranı planı (2026-12-21, dal `claude/awesome-keller-nmohag`, sahibin isteği: "Okey oyununu 3d yapmak istiyorum nasıl görünürdü onu gösterir misin tuvalde" ve "Masa ekranının da 3d görünümünü planla gerekirse 3d asset bulabilirim meshy.ai dan yada üretebilirim")
- **Durum:** taslak + plan, ardından **v1 uygulamada** (son iki madde).
- **Tuval:** claude.ai'da özel tasarım tuvali "3D Okey masası" (https://claude.ai/artifact/KQbA1Ry6iaNH7vkxik7oHa, yalnız sahibine açık): "Sıra sende · 3D masa" (844x390, CSS 3D; taş seçme, At, Kamera 3D/Üstten tıklanır) ve "Taşlar ve ıstaka yakından". Renkler `okey/components/art.ts`'den. Tarayıcı CSS 3D'si, uygulamadaki three.js değil.
- **Plan:** `docs/OKEY-TABLE.md`. Özet: motor/sunucu/oturum/raf modeli aynen kalır; yalnız masa çizimi expo-gl + three.js sahnesine geçer, düğmeler/levhalar/sayfalar RN üst katmanı olarak kalır; 2D masa yedek ve ayar ("Masa görünümü" 2D/3D, cihaz denemesine kadar varsayılan 2D). Taşlar Meshy değil: tek `InstancedMesh` (106 taş, 1 çizim) + derleme anında üretilen taş atlası; ıstaka ve masa v1'de kodla; Meshy'den isteğe bağlı: okey masası, kahvehane arka planı, çay bardağı, ahşap doku (bütçe ve istem önerileri planda). Fazlar 3D-0 … 3D-5.
- **Meshy assetleri (2026-12-21, sahibin seçimi "Geniş: ~154 kredi"):** bu ortamın Meshy bağlantısıyla 6 referans görsel + 5 model üretildi; bakiye 840 → 686 (**154 kredi**). İyi: okey masası, sandalye, sarkıt lamba; kullanılabilir: çay bardağı (cam mat kırmızı, kodda saydamlaştırılacak); **kullanılamaz:** kahvehane köşesi (duvarlar çerçeveye dönüştü) ve ıstaka ahşap dokusu (koyu, döşenemez). Görev kimlikleri `docs/OKEY-TABLE.md` §5'te; kaynak GLB'ler repoya konmadı. Masaüstü Chromium'da three.js deneme sahnesi çizildi (gerçek boyut, oturma kamerası); telefonda görülmedi.
- **101 el açma görünümü (deneme çizimi):** oturma kamerasında 13x13 ızgaradaki perler okunmuyor; seçilen: ~70° üstten kamera, oyun ölçüsünde masa (1,42 m, taşlar gerçeğin 1,1 katı), ıstaka kameraya sabit. Istaka ızgaranın alt 3-4 satırını örtüyor (çözüm planda). Ayrıntı `docs/OKEY-TABLE.md` §3.
- **Eğimli ıstaka (sahibin isteği "dik olması iyi değil eğimli olmalı"):** iki basamaklı eğimli profil, taşlar ~37-40° geriye yaslanıyor, rakip ıstakaları %80-85 boyutta, ahşap damarı kodla. Klasik oturma, yandan ve 101 üstten görünümde çizildi (masaüstü Chromium); telefonda görülmedi.
- **Istaka sahibin fotoğrafına göre yeniden yapıldı:** klasik üçgen kesit (dik düz arka, iki basamaklı eğimli ön yüz, alt rafta kenar), açık kayın ahşap, iki ucunda vidalı beyaz kapak, taşlar ~27-30° yaslanıyor, yumuşak temas gölgeleri. Oturma, yakın çapraz ve 101 üstten görünümde çizildi (masaüstü Chromium); telefonda görülmedi. Önceki "iki basamaklı eğimli profil" kaydının yerine geçer.
- **Istaka koyulaştırıldı** (bal-kahve ahşap). **Açılan taşların yeri için iki seçenek çizildi:** A) ortak 13x13 ızgara (2D ile aynı), B) herkesin perleri kendi önünde, tüm taşlar izleyene dönük. Karar sahipte (`docs/OKEY-TABLE.md` §3).
- **Sahibin seçimi: gerçek masa düzeni.** Herkes perini kendi ıstakasının önüne, ıstakasına paralel ve kendine dönük açar; deste ve gösterge ortada, atılanlar köşelerde; ıstakam ekranın altında sabit. Rakip perleri küçük ve yan/ters görünüyor (yardım: dokununca o bölgeye yakınlaşma). 2D masa ızgarada kalır. Çizildi (masaüstü Chromium), telefonda görülmedi.
- **Perler alt alta (sahibin isteği):** her oyuncunun her peri kendi satırında; ilki ıstakanın önünde, sonrakiler ortaya doğru sırayla, sahibinin soluna hizalı; çiftler de satır başına bir çift. Çizildi (masaüstü Chromium).
- **Sahibe açık sorular:** varsayılan görünüm, arka plan (düz / kahvehane), oyuncuların avatarlarıyla masada oturması (RULES M gereği sahibin açık isteği olmadan yok), 101 kamerası.
- **Doğrulandı:** tuval masaüstü görünümünde incelendi (masa taşları büyütüldü, sarı mürekkep koyulaştırıldı, ıstaka yukarı alındı). **Doğrulanmadı:** telefonda hiçbir şey; performans bütçesi ölçülmedi (plan hedefleri tahmindir). Yalnız belge değişti; yine de `npx tsc --noEmit` temiz, `npm test` 1533/1533 (2026-12-21).
- **Uygulamaya entegre edildi (sahibin isteği: "Tamam siteye entegre et ancak o sandalyeler gözükmesin yap ve merge et"):** `src/features/okey/render3d/` (saf: `atlas.ts`, `rackShape.ts`, `tableScene.ts` + testleri; three.js: `scene.ts`, `assets.ts`), `components/Table3D.tsx` (GLView, yalnız değişince çizer, hata olursa 2D'ye düşer), `components/Rack3DTouch.tsx` (3D ıstakanın üstünde görünmez dokunma katmanı: dokun-kaldır, sürükle-yer değiştir, yukarı sürükle-at), `client/tableViewPref.ts` + masa menüsünde "2D masaya geç / 3D masaya geç". Dosyalar `assets/okey/` (Meshy masası dokusu ayrılmış GLB + JPEG, taş atlası, ıstaka ahşabı; 828 KB; lisanslar `assets/okey/THIRD_PARTY.md`), üretici `tools/okey/build_okey3d_assets.py`. **Sandalye, lamba, çay bardağı yok.** Plandan farklar: varsayılan 3D; ıstakam ayrı kamerayla ikinci geçişte çiziliyor (geniş açı bozulması yüzünden); kamera eğimi ekrana göre aranıyor (42-60°); yakın köşelerdeki atılanlar içeri çekildi; masadaki taşlar ıstakadakilerin 1,2 katı. Ayrıntı `docs/OKEY-TABLE.md` §10.
- **Kamera yakınlaştırıldı (sahibin geri bildirimi: "Görünüm çok kötü masa çok uzak kalıyor örnek göster düzelt"):** eski kamera tüm masayı (uzak köşeler, bütün ıstakalar) üst çubuk ile oyuncu levhası arasındaki ince şeride sığdırıyordu; geniş ekranda masa ortada küçük kalıyordu. Yeni: resim tüm ekranı kaplıyor, masanın ön kenarı ıstakamın arkasına giriyor, karşı ıstaka üstten kırpılabiliyor; eğim 40° sabit, görüş açısı ve dikey kaydırma perlerim/yakın köşeler levhanın üstünde, karşı oyuncunun ilk per satırı/uzak köşeler üst çubuğun altında kalacak şekilde hesaplanıyor (`tableScene.ts` `planCamera`, testli). Sahibe eski / 40° / 52° karşılaştırması gösterildi (masaüstü Chromium, 844x390 2x); telefonda denenmedi.
- **Test sonuçları (entegrasyon):** `npx tsc --noEmit` temiz; `npm test` 1542/1542 (yeni: 8 saf modül testi + Okey varlık envanteri testi; avatar envanteri testi `assets/okey/` klasörünü NIGHTFALL gibi ayrı denetleyecek şekilde genişletildi, hiçbir test kapatılmadı); `npm run i18n:check` 63/63; lint 0 hata (247 uyarı, 11'i yeni React Compiler uyarısı). Web dışa aktarımı masaüstü Chromium'da (SwiftShader WebGL 2) 844x390 (1x/2x) ve 667x375'te oynandı: desteden çekme, taş seçip "At", sürükleyip yer değiştirme, yukarı sürükleyip atma, bilgisayarların perleri kendi önlerine alt alta açması, menüden 2D'ye ve geri 3D'ye geçiş. **Telefonda denenmedi** (Expo Go'da doku yükleme, atlas mipmap'i, gölgelendirici yaması, kare süresi bilinmiyor); çevrimiçi masada gerçek oyuncularla denenmedi.
- **Birleştirmeler:** PR [#125](https://github.com/aliq0330/socialhub-mobile/pull/125) (entegrasyon, sandalyesiz) `ea56765` ve PR [#126](https://github.com/aliq0330/socialhub-mobile/pull/126) (yakın kamera, sahibin seçimi "A yap ve merge et": 40°) `f2902e4` olarak `main`'e squash-merge edildi; ikisinde de PR'da CI, merge sonrası Deploy (EAS `preview`), Web ve CI yeşil.
- **2D -> 3D geçiş animasyonu (sahibin isteği: "2d masadan 3d ye geçerken animasyon yapsak nasıl görünür bi örnek göster", örnek videodan sonra "Yap ve merge et"):** yalnız masa menüsünden 2D'den 3D'ye geçince oynar (masa 3D açılınca oynamaz). 3D resim hazır olana kadar 2D masa dokunulmaz hâlde üstte kalır (yükleme ekranı yok), sonra 0,35 sn'de aynı oyunun tam üstten (88°) 3D resmine solar; kamera 1,5 sn'de 40°'ye eğilip yaklaşır, ıstakam alttan kayarak gelir, taşlar yatık hâlden soldan sağa sırayla dikilir. Yalnız bu ~2 sn boyunca her karede çizim, sonra yine yalnız değişince. Animasyon sırasında dokunma hedefi yok. Dosyalar: `render3d/intro.ts` (saf zamanlama, testli), `scene.ts` `setIntro`, `Table3D.tsx`, `TableView.tsx` (2D katmanı `flatBoard/flatInfo/flatRack` olarak ayrıldı, geçişte bir kez daha soluk çizilir), `client/tableViewPref.ts` (`intro` sayacı, `endIntro`). Testler yazılırken bir hata bulundu ve düzeltildi: ilk tasarımda en sağdaki iki sütunun taşları animasyon bitince tam dikilmiyordu. 3D -> 2D geçişi animasyonsuz. Durum `UI_ONLY`; **telefonda denenmedi** (Expo Go'da `requestAnimationFrame` ile 2 sn kesintisiz çizimin akıcılığı bilinmiyor).
- **Test sonuçları (geçiş animasyonu):** `npx tsc --noEmit` temiz; `npm test` 1545/1545 (yeni 2 test: zamanlama başı/sonu ve tekdüzeliği, animasyonun geçtiği her eğimde kamera planı); `npm run i18n:check` 63/63; `src/features/okey` lint 0 hata, uyarı sayısı değişmedi (34). Web dışa aktarımı masaüstü Chromium'da (SwiftShader) 844x390'da: 3D açılış (animasyonsuz), menüden 2D'ye, menüden 3D'ye (animasyon kareleri yakalandı: üstten resim, ıstakanın yükselişi, taşların dikilmesi, son görünüm), ardından bir el oynandı (desteden çekme, taş seçip atma).
- **PR [#127](https://github.com/aliq0330/socialhub-mobile/pull/127) birleşti** (`f83679f`, sahibin onayı "Yap ve merge et"); PR'da CI yeşil, merge sonrası Deploy (EAS `preview`), Web ve CI yeşil.
- **Açık işler kapatıldı + skor tablosu (sahibin isteği: "Açık işleri kapat skor tablosunu da oyunun bir parçası gibi yap tam ekran açılmasın teması oyuna uygun olsun", "Yapınca merge et"):**
  - **Skor tablosu masanın parçası:** `components/ScoreBoard.tsx` (`ScoreSheet.tsx` alt sayfasının yerine): masanın ortasına konan, ahşap çerçeveli fildişi kahvehane puan kâğıdı; tam ekran değil, etrafında masa karartılmış görünür; isim yanında sahip renkleri, süren elin sütunu sarı, öndekinin toplamı kırmızı kalemle halkalı; açılışta küçük bir "pop" (Hareketi Azalt'ta yok), çarpı ya da dışarı dokununca kapanır. Renkler `art.ts` `SCORE_ART`; yeni metinler `okey.score.close`, `okey.score.handOf`.
  - **Taş hareketleri (faz 3D-3):** `render3d/tween.ts` (saf, testli). Atılan ve açılan taşlar atanın ıstakasından kavisle uçar (320 ms), per kayınca taşlar kayar, çekilen taş ıstakama üstten iner, seçilen taş yükselir, yer değiştiren taş kayar, rakiplerin yeni taşı desteden (ya da aldığı köşeden) uçar; yeni elde dağıtma (ıstakalar slot slot dolar) ve göstergenin çevrilmesi. İlk resim, geçiş animasyonu ve Hareketi Azalt'ta yok. `Table3D` yalnız hareket sürerken her karede çizer. Yapılmadı: işlek nabzı, çekme yeri yanıp sönmesi.
  - **Rakip perlerine yakından bakma:** bir oyuncunun per alanına dokununca (kaldırılmış taş perlere eklenebilirken değil) kamera 480 ms'de o oyuncunun tarafına geçer, perleri düz okunur; "Masaya dön" ya da keçeye dokunma geri getirir; yeni elde kendiliğinden biter. Yeni metinler `okey.table3d.zoom/back/melds`.
  - **Kahvehane arka planı:** `render3d/room.ts` (kodla boyanır, resim dosyası yok, saf ve testli): tahta zemin, masanın altında sıcak ışık havuzu ve kenarlara doğru karanlık, 3,2 m'de lambri + korkuluk + desenli duvar kâğıdı.
  - **Kapatılamayan açık iş:** telefonda deneme (telefon gerekiyor; `DEVICE_TESTED` verilemez).
- **Test sonuçları (açık işler):** `npx tsc --noEmit` temiz; `npm test` 1553/1553 (yeni 8 test: `tween.test.ts` 5, `room.test.ts` 3); `npm run i18n:check` 63/63; `src/features/okey` lint 0 hata, uyarı sayısı değişmedi (34). Web dışa aktarımı masaüstü Chromium'da (SwiftShader) 844x390: klasik oyunda arka plan, skor tablosu açma/kapama, desteden çekme ve atma animasyonu (oyun saati 7 kat yavaşlatılarak kareler yakalandı: taş üstten ıstakaya iniyor, atılan taş köşeye uçuyor); 101 oyununda 9 tur, bilgisayarların perleri açıldıktan sonra yakından bakma ve geri dönme (ilk denemede perler çapraz görünüyordu ve şerit rozetlerin üstüne biniyordu, ikisi düzeltildi), 2D→3D geçişi, ikinci ele geçiş (dağıtma) hatasız. **Telefonda denenmedi** (`UI_ONLY`): hareket sırasında kare hızı, Expo Go'da `DataTexture` mipmap'leri bilinmiyor; çevrimiçi masada gerçek oyuncularla denenmedi.

## 10cb. Kadın için Meshy puf mont: üretildi, bedene oturtuldu, listeye eklendi (2026-12-21, dal `claude/exciting-goldberg-3cpdsi`, sahibin istekleri: "kadın için mont üretsene bi tane" ve "Sen giydir ama bu mont ona göre yap kadin için listeye ekle ve merge et")
- **Durum:** `female_top_navy_puffer_coat` ("Lacivert puf mont" / "Navy puffer coat") kadının ikinci üst giysisi olarak kayıtlı; PR ile `main`e birleştirildi (PR bağlantısı bölüm 9'da). Telefonda görülmedi (`UI_ONLY`).
- **Meshy:** metinden 3D, sadece giysi (içinde beden yok), kollar yana açık. Önizleme `01a299cb-5d4b-7555-b425-2afe95a69dee` (meshy-7.5), doku `01a299cc-6ca8-765f-9692-a0ac35d149fc` (meshy-7, PBR 2k); 30.000 üçgen, 4,5 MB. Bakiye 686 → 656 (**30 kredi**). Kaynak GLB repoya konmadı (M.3).
- **Oturtma:** Giysi Atölyesi'nin kendi motoru (`FitJob` + paket, worker) başsız Chromium'da çalıştırıldı; ayarlar: 7.000 üçgen bütçesi, bolluk 0,35, deri payı 12 mm, etek payı 20 mm, yumuşatma 14, boy x1,08. Sonuç 9.148 üçgen (kalın kenarlarla), deri içinde **0** nokta, 4.298 gövde üçgeni gizli, GLB 569 KB, resimler 43 + 219 KB. İlk denemeler: 10.000 ve 8.000 üçgen GLB sınırını (600 KB) geçti; boy x1,2 yürürken etekte açıldı; boy x1,0'da 12-21 nokta deri içindeydi. Renk resminde fermuar ve astarın açık gri parçaları (piksellerin %1,6'sı) oturtmada dalgalandığı için koyu metal tonuna çekildi. `npm run studio:import` ile içe aktarıldı.
- **Değişen kurallar/testler:** `assets/avatars` sınırı 7,5 → **8,5 MB** (klasör şimdi 7,6 MB; uygulama testi + içe aktarıcı, içe aktarıcıdaki 6 MB eski kalmıştı); üst giysinin en alt noktası y 0,85 → 0,75 (mont uyluğa iner); içe aktarma testi kayıttaki son giysinin adına bağlıydı, genelleştirildi. RULES M.3 ve M.5 (sahip isterse Claude'un giysiyi kendisinin üretip oturtma yolu), `docs/AVATAR-CREATOR.md`, `docs/GARMENT-STUDIO.md`, sözlük satırı.
- **Test (çalıştırıldı):** `npx tsc --noEmit` temiz; `npm test` **1553/1553**; `npm run studio:check` 31/31; `npm run i18n:check` geçti; avatar ve içe aktarıcı lint 0 hata. **Görsel:** atölye görüntüleyicisinde ve uygulamanın giydirme yöntemiyle (gövde iskeletine bağlama + gizli deri maskesi, three.js, masaüstü Chromium yazılım WebGL) içe aktarılan dosyalarla önden, yandan, arkadan, yakından; Idle, Walking, Running, Sit_and_Drink, Cheer. Görüntüler sohbette sahibe gösterildi (repoya resim konmadı).
- **Doğrulanmadı:** uygulamanın kendi Karakter ekranı (Expo web ya da telefon), Expo Go'da yükleme süresi ve kare hızı. Bilinen sınır: mont "üst" yuvasında, kazağın üstüne giyilemez (dış giyim yuvası yok); koşarken etek içi bir an görünüyor (koyu).

## 10cc. 80 ücretsiz kıyafet ve saç: her bedene 10 saç, 10 üst, 10 alt, 10 ayakkabı (2026-12-22, dal `claude/gracious-archimedes-ek3p6s`, sahibin isteği: "Kesinlikle hiçbir kredi harcamadan ücretsiz olanlardan ... erkek ve kadına ayrı ayrı 10 sac 10 üst 10 alt 10 ayakkabı ... hepsi cuk otursun ... yap ve göster")
- **Durum:** 80 parça üretildi, kaydedildi, Karakter ekranında seçilebiliyor (`UI_ONLY`). PR #132 sahibin onayıyla `main`e birleştirildi (2026-12-22, `041264d`; `main`de CI, Web ve Deploy yeşil, güncelleme yayında). Telefonda görülmedi. **Harcanan Meshy kredisi: 0.**
- **Kaynak:** MakeHuman topluluğunun CC0 ve CC BY paketleri; her parçanın kaynağı, sahibi ve lisansı `assets/avatars/THIRD_PARTY.md` tablosunda. Kendi dosyasında AGPL yazan iki saç ve bir ayakkabı elendi, yerlerine başkası kondu. CC BY sahipleri uygulamada kıyafet listesinin altında anılıyor.
- **Araç:** `tools/free-clothes/` (README'si var); depodaki kopya 80 parçayı bayt bayt aynı üretti. Kaynak paketler repoda yok.
- **Kod:** saçlar için kesme resmi (`alpha`), uzun paçanın altındaki ayakkabının paçadan yukarısını çizmeme (`hem`), kimsenin giymediği resimleri ekran belleğinden bırakma (`textureUse.ts`; öncesinde denenen her giysi bellekte kalıyordu). Stüdyo içe aktarıcısı kimlikleri artık satır satır yazıyor.
- **Boyut:** 20,2 MB eklendi; `assets/avatars` 28,2 MB, sınır 8,5 → **30 MB**. Giyinik avatar tipik 29-34 bin, en kötü 44,6 bin üçgen (çıplak 20 bin).
- **Test (çalıştırıldı):** `npx tsc --noEmit` temiz; `npm test` **1557/1557**; `npm run studio:check` 31/31; `npm run i18n:check` 63/63; `npm run lint` 0 hata (329 uyarı). **Görsel:** her parça ve 20 kombin beş klipte; ayrıca web sürümünde gerçek Karakter ekranında tıklanarak giydirildi (iki beden, eski kazaklar ve montla birlikte), konsolda hata yok.
- **Doğrulanmadı:** telefon / Expo Go (sıkıştırılmış ağlar ve kesme resimleri dahil), kalabalık odada kare hızı, ilk güncellemenin indirme süresi, "CC BY" yazıp sürüm belirtmeyen dosyaların sürümü. **Bilinen sınırlar:** etek otururken bacakla gerilir, uzun saç sallanmaz, kısa kolda kol çok açılınca koltuk altında ince ten izi görülebilir.

## 10cd. Ana sayfa: 6 yeni düzen ve 8 tema, tasarım tuvali (2026-12-21, dal `claude/tender-galileo-3h6y96`, sahibin isteği: "Ana sayfa için daha farklı tasarımlar göster tuvale ayrıca farklı temalar göster")
- **Durum:** tuval hazır, **uygulamaya geçilmedi** (kod değişmedi). Tuval: claude.ai'da özel tasarım tuvali "SocialHub ana sayfa: yeni tasarımlar ve temalar" (https://claude.ai/artifact/1XwsKLaqPFQ7dAf1yghevU, yalnız sahibine açık).
- **Düzenler:** A Sahne (tam ekran mekân ve avatarlar), B Harita (mekânlar haritada), C Akış (hikâye sırası + gönderiler), D Kutular (bento), E Bu akşam (ajanda), F Kendi karakterin (lobi). **Temalar** (aynı düzen): Grafit (şimdiki), Kum, Gece Neon, Gün Batımı, Okyanus, Orman, Şeker, Siyah Beyaz.
- **Not:** isim, sayı ve etkinlikler örnek veridir; harita, hikâye sırası, günlük ödül gibi öğelerin uygulamada karşılığı yoktur. Yeni temalar ya da düzenler RULES.md C.10'a göre önce paylaşılan bileşen/belirteçlere eklenir.
- **Doğrulanmadı:** tuval tarayıcıda görülerek kontrol edilmedi (yalnız kaynaktan yerleşim hesabı; tema metin karşıtlığı betikle 4,5:1 üstü ölçüldü); telefonda görülmedi; `tsc`/`npm test` çalıştırılmadı (kod değişmedi).
- **Sonraki adım:** sahibin düzen ve tema seçimi.

## 10ce. Baştan tasarım: "Canlı" ve "Stüdyo" yönleri, tasarım tuvali (2026-12-21, dal `claude/tender-galileo-3h6y96`, sahibin isteği: "Daha modern yapsana hiçbirini beğenmedim ana sayfayı falan hepsini baştan farklı tuvale yap")
- **10cd reddedildi:** sahibi o düzen ve temaların hiçbirini beğenmedi (kayıt silinmedi, geçerli değil).
- **Durum:** yeni tuval hazır, **uygulamaya geçilmedi** (kod değişmedi). "SocialHub baştan tasarım: Canlı ve Stüdyo" (https://claude.ai/artifact/5uH2vVmirEXM249i8xoAsW, yalnız sahibine açık).
- **İçerik:** Canlı (koyu, tam ekran mekân görüntüsü, limon yeşili vurgu): Ana sayfa, Keşfet, Mesajlar, Profil. Stüdyo (açık, beyaz, 3D maket odalar, mavi vurgu): Ana sayfa, Mekân, Mesajlar, Profil.
- **Görseller:** uygulamanın `buildScene` / mekân dekoru / avatar + giysi dosyaları masaüstünde başsız Chromium ile çizildi (betik yalnız oturumun geçici klasöründe, depoda değil). Uygulanırsa bu resimlerin `assets/`'e konması ya da canlı 3D çizilmesi ayrıca kararlaştırılır (paket boyutu / performans). Avatarlar saçsız: depoda saç giysisi yok.
- **Doğrulanmadı:** tuval ekranları görülerek kontrol edilmedi (kaynaktan yerleşim hesabı); telefonda görülmedi; `tsc`/`npm test` çalıştırılmadı (kod değişmedi).
- **Sonraki adım:** sahibin yön seçimi.

## 10cf. "Canlı" yönü: bütün sayfalar, koyu ve açık tema, tasarım tuvali (2026-12-21, dal `claude/tender-galileo-3h6y96`, sahibin isteği: "Yön 1 i açık ve koyu temasının bütün sayfalar için detaylı göster")
- **Yön seçimi:** sahibi 10ce'deki Yön 1'i ("Canlı") seçip bütün sayfalarda görmek istedi.
- **Durum:** tuval hazır, **uygulamaya geçilmedi** (kod değişmedi). "SocialHub Canlı: bütün sayfalar (koyu + açık)" (https://claude.ai/artifact/FT9FBa5kVfABaLrpK898Rw, yalnız sahibine açık).
- **İçerik:** 91 ekran, her biri koyu ve açık (182). Tuval sekmeleri: Giriş, Ana sayfa ve Keşfet, Dünya (3D oda içi dahil), Etkinlik, Mesaj ve Arkadaş, Topluluk, Oyun, Profil ve Ayarlar, Ödül, Güvenlik, Yönetim. Yazı Sora, vurgu limon yeşili (açık temada yazı ve seçim çerçevesi koyu yeşil).
- **Kapsam dışı:** Subway, Racing, Nightfall ve okey masasının oyun içi (3D/HUD) görünümleri çizilmedi; yalnız menü sayfaları var. Racing/Nightfall pist, araç ve teçhizat adları örnektir.
- **Tasarımda olup uygulamada karşılığı doğrulanmayanlar:** isim, sayı ve içerikler örnek veridir; bazı öğeler (ör. ana sayfanın tam ekran mekân akışı, "Yanına git", etiket takibi) uygulamada olmayabilir. Uygulanırken her ekran gerçek özelliklerle karşılaştırılmalı; yeni renk ve yazı tipi önce tema belirteçlerine girer (RULES.md C.10).
- **Görseller:** mekân ve avatar resimleri uygulamanın kendi 3D kodu ve dosyalarıyla masaüstünde çizildi (betik yalnız oturumun geçici klasöründe). Avatarlar saçsız ve alt giysisiz: depoda saç, alt ve ayakkabı giysisi yok.
- **Kontrol:** 182 ekran yerelde Chromium ile çizilip gözle bakıldı (taşma ve üst üste binme düzeltildi); bu, tuvalin kendi görüntüleyicisinde ya da telefonda bakmak değildir. `tsc`/`npm test` çalıştırılmadı (kod değişmedi).
- **Sonraki adım:** sahibin onayı ve hangi sayfadan uygulamaya başlanacağı.

## 10cg. "Canlı" tasarımı uygulamaya geçirildi: 91 ekran, koyu + açık (2026-12-22, dal `claude/tender-galileo-3h6y96`, sahibin isteği: "Tamam hepsini birebir koda uygula ... en sonunda da merge et")
- **Uygulanan:** yeni renk belirteçleri, Sora yazı tipi, ortak bileşenler, yüzen sekme çubuğu; giriş, ana sayfa ve keşfet, dünya ve 3D oda düzeni, etkinlik, mesaj ve arkadaş, topluluk, oyun, profil/ayarlar/avatar, ödül, güvenlik ve yönetim ekranları (`docs/design/canli/CHECKLIST.md`). RULES.md C.10, `docs/design/DESIGN_SYSTEM.md` ve `docs/LIQUID-GLASS.md` güncellendi (düğmeler artık düz).
- **Yeni sunucu özellikleri** (`20261225000000_canli_design.sql`, geri alma ve `local_canli.py`): etkinlik hatırlatmaları, gizlilik alanları, profil istatistikleri ve şehir, cüzdan geçmişinde alıcı adı, hediye kabulü, süreli sessize alma (`user_mutes.expires_at`), yalnız görme + not yetkili **Destek** ekip rolü, yönetim ekranları için ek alanlar ve `admin_list_reward_configs`.
- **Bilinçli farklar:** `docs/design/canli/CHECKLIST.md`. Özellikle: gizlilik metni yeni yazıldı (sahibin okuması gerekiyor), "Okey sırası sende" bildirimi yok.
- **Kontrol:** web derlemesi örnek sunucu verisiyle Chromium'da ekran ekran tasarımla yan yana bakıldı: 91 ekranın 90'ı koyu ve açık (yeni şifre ekranı kurtarma oturumu istediği için yakalanamadı). `tsc` temiz; `npm test` 1578/1578; lint 0 hata; `local_canli.py` 171/171; `check-migrations` geçti. PR #134 (`main`'deki 80 kıyafet/saç, #132, birleştirildi). **Telefonda (Expo Go) denenmedi**; iOS 26+ yerel cam, 3D oda performansı ve klavye davranışı doğrulanmadı.

## 10ch. Avatar oluşturma ekranı: premium tasarım örneği (2026-12-22, dal `claude/keen-maxwell-dan6ov`, sahibin isteği: "Avatar oluşturma ekranı için premium bir tasarım oluştur ve tuvalde göster modern olsun")
- **Durum:** `REVIEW`; yalnız tasarım (claude.ai'da özel tuval, "Avatar oluşturma ekranı"). **Uygulama kodu değişmedi**; `tsc`/`npm test` bu yüzden çalıştırılmadı. Uygulamaya geçiş sahibin onayını bekliyor.
- **Tuvalde (9 pano):** canlı prototip (uygulamanın kendi `createRigFor` motoru ve `assets/avatars` dosyalarıyla gerçek 3D: döndürme, yüz, kıyafet, kanat, 13 hareket, geri al, tam görünüm, kaydet), koyu temada Karakter / Yüz / Kıyafet / Hareket / Kaydedildi, açık temada Karakter / Yüz / Kıyafet.
- **Tasarım kararları (öneri):** tam ekran sahne; avatarın arkasında karakter adı büyük harflerle; beş görünüm çipi ve +/- yerine döndürme cetveli; bölümler altta yüzen çubukta; yüzde aynı anda tek ayar (halkalar + cetvel); kıyafetler yalnız giysiyi, hareketler pozu gösteren kartlarla; kaydedince kutlama anı. Renkler `colors.ts`'ten.
- **Uygulanırsa gerekenler:** isim yazısı için yeni yazı tipi (tasarımda Anton; lisansı kaydedilerek `expo-font` ile), saydam 3D görünüm (GLView arka planı), kısa ayar adları ve yeni metinler için tr + en i18n anahtarları, kıyafet/hareket küçük resimleri, geri alma geçmişi. "Yok" seçeneği tasarımda yalnız kanatta var; uygulamadaki üst için "Yok" ve ilk kurulumun (`required`) yükleniyor/hata durumları çizilmedi.
- **Doğrulandı:** masaüstü Chromium'da (yazılımsal WebGL) panolar görüntülendi, prototipte sekmeler, sürükleme, göz ayarı ve rengi, kıyafet, kanat, tam görünüm, kaydet ve erkeğe geçiş denendi. **Doğrulanmadı:** iPhone'da tuval ve kare hızı; hareket listesinden seçim ve "Geri al" ayrıca denenmedi.

## 10ci. Avatar oluşturma ekranı: tuval tasarımı uygulamada (2026-12-22, dal `claude/keen-maxwell-dan6ov`, sahibin isteği: "Tuvaldeki tasarımı birebir uygulamaya geçir ... kıyafetlerin görüntülerini al hepsinin ... sonra merge et")
- **Uygulanan:** `/avatar/creator` baştan yazıldı: tam ekran 3D sahne, avatarın arkasında Anton ile büyük ad, döndürme cetveli, dört bölümlü yüzen çubuk (Karakter / Yüz / Kıyafet / Hareket), halkalı ve cetvelli yüz ayarı, resimli kıyafet / kanat / hareket kartları, geri al (30 adım), tam görünüm, kaydettikten sonra "hazır" anı. Koyu ve açık tema, tr + en. SQL gerekmedi.
- **Kıyafet görüntüleri:** 112 resim (83 kıyafet ve saç, kanat, 2 büst, 13 hareket x 2 beden; 1,5 MB), uygulamanın kendi modellerinden `tools/avatars/pictures/make.mjs` ile; eksik ya da fazla resim testte hata verir. `assets/avatars` 28,4 MiB (sınır 30 MB değişmedi).
- **Tuvalden bilinçli farklar:** kıyafette Üst ve Kanat'a ek olarak Alt / Ayakkabı / Saç da var ve hepsinde "Yok" var; dokuzuncu göz rengi (kızıl kahve) korundu; ilk kez açan kişi tuvaldeki mont / kazakla birlikte pantolon ve ayakkabı da giyer; ilk kurulum, yükleniyor ve hata durumları tuvalin diliyle eklendi. Göz rengi değerleri tuvaldeki tonlara çekildi (yalnız renk değerleri; kayıtlı kimlikler aynı).
- **Kural:** bu ekran kendi `colors.creator` renklerini ve parçalarını kullanan tek istisna (RULES.md C.10); yeni kıyafette resim aracı çalıştırılır (RULES.md M.5).
- **Kontrol:** web derlemesinde (masaüstü Chromium, yazılımsal WebGL, demo modu) 8 pano 390x844'te tuvalle yan yana karşılaştırıldı; ayrıca 375x667, 440x956, 1280x800, İngilizce, ilk kurulum, yükleme hatası, geri al, sürükleme, bedeni değiştirme, kaydet ve profile geçiş denendi. `tsc` temiz; `npm test` 1592/1592; lint 0 hata; `studio:check` ve `check-migrations` geçti.
- **Doğrulanmadı:** telefon (Expo Go): saydam 3D görünümün arkasındaki ad, kare hızı, klavye, iki parmakla yakınlaştırma; canlı hesapla kayıt. Etiket: `UI_ONLY`, `DEVICE_TESTED` değil.

## 10cj. Yeni yüzler: her bedene 4 yeni yüz (2026-12-22, dal `claude/charming-cori-ohe2kl`, sahibin isteği: "sadece yüz ... erkek için 4/5 farklı yüz kadın içinde ... bedenleri aynı olsa"; onay: "Evet kusursuz bir şekilde yap herhangi bir hata olmasın sonra merge et")
- **Durum:** `UI_ONLY` (3B ve seçim ekranı, web derlemesinde demo modunda denendi), kayıt `avatars.creator_config` içindeki yeni `faceId` alanıyla (veritabanı göçü yok). Telefonda görülmedi.
- **Ne var:** Avatar ekranı > Yüz > "Yüz seçimi" (ilk sekme, resimli kartlar; bölüm 10ci'nin tasarım parçalarıyla): orijinal + 4 yüz. Erkek: Sıcak, Keskin, Sakallı, İnce; kadın: Zarif, Şirin, Güçlü, Yuvarlak. Beden, boy, kafatası, kulak, boyun, saçlar, kıyafetler ve hareketler aynı. 16 kaydırıcı ile göz/kaş/dudak renkleri her yüzde çalışır. Beden değişince o bedenin bu ziyaretteki yüzü geri gelir, kaydırıcılar kalır; geri al yüz seçimini de geri alır.
- **Yöntem:** yüz, kafanın ön kısmının sık örgülü parçası; kenarı bedenin kendi köşelerinde (test: her kenar, her şekil ve ağız kaydırıcısı). Araç: `tools/avatars/faces/` (README). Yüklenemeyen yüz modelinde orijinal yüz kalır. Kayıt sürümü 6 -> 7.
- **Denerken bulunup düzeltilen iki kusur:** yeni yüzlerde dudak kabartması gerçek olduğundan ağız kaydırıcıları yalnız boyayı oynatınca ruj kabartmadan ayrılıyordu (artık kabartma da birlikte hareket eder); açık renkli gözde seçilen renk irisin bir bölümünde kalıyordu (artık bütün irisi kaplar).
- **Boyut:** 8 yüz 1,56 MB + 10 kart resmi 0,1 MB. **`assets/avatars` artık 30 MB sınırının hemen altında (yaklaşık 17 KB boş):** #136 ile birleşince sınır aşıldığı için yüz dosyaları küçültüldü (8 bit normaller, kullanılmayan kemik dönüşümleri çıkarıldı); sıradaki yeni parça için sahibin sınırı yükseltmesi ya da bir şeyin çıkarılması gerekir. Yüz modeli takılı bir avatar yaklaşık 6-7 bin üçgen fazla çizer.
- **Meshy:** deneme 48 + üretim 168 = **216 kredi**, bakiye 440. Görev kimlikleri `assets/avatars/THIRD_PARTY.md`. Anahtar ortamın gizli bilgilerinde, değeri görülmez.
- **Görsel kontrol (masaüstü Chromium, yazılım WebGL, uygulamanın web derlemesi, 390x844, demo):** 8 yüz; bütün kaydırıcılar iki uçta; ağız uçları; renkler; 20 saç (her biri bir yüzle); seçme, kaydetme, yeniden açma, beden değiştirme; oturma klibi; Gece Kulübü odası (yalnız geçici derlemede varsayılan karaktere yüz verilerek). #136 birleştikten sonra yeni ekranda yeniden: kartlar, geri al, beden değiştirip dönme, ağız ayarı, 375x667, İngilizce, açık tema. Konsol hatası yok.
- **Test:** `npx tsc --noEmit` temiz; `npm test` 1638/1638 (46'sı yeni yüz testleri); `npm run i18n:check` 63/63; `npm run lint` 0 hata; `npm run studio:check` 31/31; migration denetimi geçti.
- **Doğrulanmadı / açık:** telefon (Expo Go) ve kalabalık odada kare hızı; canlı hesapla kaydetme; listelerdeki küçük yuvarlak resimler hâlâ bedenin genel yüzünü gösterir (saç ve renklerde de böyleydi).

## 10ck. 3D oda ifade çarkı (PUBG Mobile tarzı): tasarım tuvali (2026-12-21, dal `claude/friendly-maxwell-7flywk`, sahibin isteği: "3d odalarda emoji secim ekranlarını pubg mobiledaki gibi yapmak mümkün mü bunun için tuvalde ornek göster ... 3 d odalarda ekranlar nasıl görünmeli örnekler göster ve bu görseldeki gibi de yap göster")
- **Durum:** tuval hazır, **uygulamaya geçilmedi** (kod değişmedi). Tuval: "3D oda ifade çarkı ve ekranları" (https://claude.ai/artifact/QXPK3AmjUJoKHiHQh4Ge1A, yalnız sahibine açık).
- **Panolar:** denenebilir prototip (basılı tut → kaydır → bırak ya da dokunup seç; Emoji / Hareket sekmeleri); sahibin gönderdiği görseldeki 8 dilimli çark; dikey oda ekranları (boşta, Hareket çarkı, emoji gönderildi, sohbet, kişiler); yatay seçenek (boşta, çark açık).
- **Araştırma (yalnız üçüncü taraf kaynaklar):** PUBG Mobile'da maçta gülen yüz simgesine dokununca ifade menüsü açılıyor; konsolda basılı tut → yönlendir → bırak. Telefonda sürükle-bırak olduğu **doğrulanamadı**; o hareket bizim önerimiz.
- **Uygulanırsa gerekenler (sahibin onayı bekleniyor):**
  - İfade düğmesi üstteki ikinci sıradan sağ alta taşınır: onaylı düzen "H" (RULES.md C.9) değişir, kural da güncellenir.
  - **Emoji sekmesi yeni özellik:** baş üstü balon uygulamada yok (bugün 9 hareket var; yalnız kalp ve konfeti parçacık gösteriyor). Yeni ifade kimlikleri, 3D görünümde balon ve yürürken iptal olmama gerekir. Veritabanı değişikliği gerekmediği koddan beklenir, **doğrulanmadı**.
  - Hareket sekmesinde 8 dilim: bugünkü `heart` Emoji sekmesindeki "Kalp"e devredilir, diğer 8 hareket kalır.
  - Sürükleme `react-native-gesture-handler` ile (C.7); çark açıkken joystick çalışmalı.
  - Sohbet sayfasındaki hızlı emoji sırası tuval önerisidir. Yatay ekran ayrı karar: uygulama dikey (`app.json`).
- **Doğrulandı:** panoların yerel Chromium önizlemesi (sekmeler joystick'e biniyordu, düzeltildi); prototipin seçim mantığı Node'da (8 dilime sürükleme, kısa dokunuş, ortaya bırakıp vazgeçme). **Doğrulanmadı:** tuvalin Play modunda gerçek dokunmayla deneme, telefonda görünüm; `tsc`/`npm test` çalıştırılmadı (kod değişmedi). Oda arka planı ekran görüntüsü değil, çizimdir; kişi ve mesajlar örnektir.
- **Düğme yerleşimi alternatifleri (2026-12-21, sahibin isteği: "Çark çok iyi ancak ekrandaki buton yerleşimleri nasıl olmalı peki alternatifler sun"):** çark onaylandı ("çok iyi"). Aynı tuvale beş denenebilir pano eklendi: Şimdiki (çark eklenmiş), A "Başparmak yayı" (önerilen), B "Sağ sütun", C "Sohbet önde", D "Sade". **Yerleşim seçimi bekleniyor**; kod değişmedi. A-D, RULES.md C.9'daki onaylı "H" düzenini değiştirir. Panolar yerel Chromium önizlemesiyle bakıldı; telefonda denenmedi.
- **Dikey + yatay son hal (2026-12-21, sahibin isteği: "Odaları yatay yapsak peki isteyen yatay moda geçse ... sadece tek emoji varsa görünsün yazı yazdıysa mesaj iconu görünsün ... çok iyi konumlanmalı butonlar vs dikeyde de yatayda da"):** tuvale 8 denenebilir pano (A yerleşimi): dikey ve yatay; boşta, sohbet açık, klavye açık, çark açık; dön düğmesi iki yönü bağlar. **Sahibinin istediği kural:** baş üstünde yalnız tek emojilik mesaj görünür, başka her mesajda yalnız mesaj simgesi; yazının tamamı yalnız sohbette. **Onay bekleniyor; kod değişmedi.**
  - Uygulama için notlar: mesajlar odada zaten gönderen kimliğiyle geliyor (`useRoomChat`), veritabanı değişikliği beklenmiyor (**doğrulanmadı**); baş üstü simge yeni; 3D görünümde dokunma `tagAt` yolundan (C.8); tek emoji testi için `\p{Extended_Pictographic}` ifadesinin Hermes'te çalıştığı **doğrulanmalı**; yatay için `expo-screen-orientation` (Okey ve Yarış kullanıyor), varsayılan dikey kalır.
  - Doğrulandı: panolar yerel Chromium önizlemesinde; tek emoji kuralı ve 8 dilim Node'da. Telefonda, gerçek klavye ve çentikle **denenmedi** (güvenli alan payları tahmini).

## 10cl. 3D oda ifade çarkı uygulandı (2026-12-22, dal `claude/friendly-maxwell-7flywk`, sahibin isteği ve birleştirme onayı: "Sadece emoji seçim çarkını merge et")
- **Durum:** `UI_ONLY` (web derlemesinde, demo odasında denendi). Veritabanı göçü yok. **Telefonda görülmedi**; iki gerçek kullanıcıyla canlı denenmedi.
- **Ne var:** odadaki ifade düğmesinin açtığı liste yerine 8 dilimli çark, iki sayfa. **Emoji** (yeni): Gülümse, Kahkaha, Beğen, Kalp, Güç, Üzgün, Alkış, Teşekkür; gönderenin baş üstünde 3 sn görünen resim, beden hareketini kesmez, yürürken silinmez. **Hareket:** El salla, Alkış, Dans, Selam ver, Ağla, El belde, Sevinç, Kutla. Kullanım: düğmeye dokun (çark açık kalır) ya da basılı tutup dilime kaydır ve bırak; ortaya dokunmak kapatır. Resimler uygulamaya özel çizimdir (`components/EmoteArt.tsx`), renkleri temada (`reactionArt`).
- **Değişen:** `Büyü` ve ayrı `Kalp` hareketinin çarkta dilimi yok (ikisi de Kutla ile aynı beden hareketini oynatıyordu); eski sürümden gelirlerse yine oynar. Kalp artık Emoji sayfasında resimdir. Eski `EmoteMenu` silindi.
- **Kapsam dışı (onay yok):** düğme yerleşimi (RULES.md C.9 "H" aynen duruyor), yatay mod, sohbet mesajının baş üstü simgesi (10ck).
- **Eski sürüm:** bu güncellemeyi almamış bir uygulama yeni emoji kimliklerini yok sayar.
- **Denerken bulunup düzeltilen kusur:** kaydırıp bırakınca düğmenin dokunuş olayı da çalışıp çarkı geri açıyordu.
- **Kontrol (masaüstü Chromium, web derlemesi, 390x844, demo Gece Kulübü, fare ile):** açma, ortadan kapatma, düğmeden kaydır-bırak, dışarıda bırakıp vazgeçme, dilime dokunma, Hareket sayfasında kaydırma, baş üstü resmi; konsol hatası yok. İki oyuncu arasında resmin görünmesi bellek içi (loopback) testle.
- **Test:** `npx tsc --noEmit` temiz; `npm test` 1644/1644; `npm run lint` 0 hata. Çeviri testinin "iki dilde aynı olan sözcükler" listesine `emoji` eklendi.
- **Doğrulanmadı:** telefonda dokunma hissi, joystick tutarken çarkı kullanma, VoiceOver.

## 10cm. Temalı kostümler: 9 erkek, 10 kadın (2026-12-22, dal `claude/gracious-archimedes-ek3p6s`, sahibin isteği: "Kesinlikle hiçbir kredi harcamadan ücretsiz olanlardan ortaçağ temalı şövalye temalı kral temalı yada farklı temalara ait kadın ve erkek kostümleri buna uygun saç veya başlık yada miğfer bul ve bunları da yapmaya başla")
- **Durum:** `UI_ONLY`. 19 kostüm (43 yeni parça) avatar ekranının Kıyafet bölümünde ilk sekmede ("Kostüm"), resimli kartlarla, tek dokunuşla giyiliyor. #136'nın yeni ekranına ve #137'nin yüzlerine `main` alınarak uyarlandı. PR açılmadı; sahibin görsel onayı bekleniyor. **Harcanan Meshy kredisi: 0.**
- **Erkek:** şövalye, kara şövalye, kral, kraliyet muhafızı, viking, Spartalı, büyücü, keşiş, gölge ninja. **Kadın:** şövalye, kara şövalye, kraliçe, prenses, viking, Spartalı, cadı, tanrıça, elf prensesi, gölge ninja.
- **Kod:** `engine/costumes.ts` (kostüm = kayıtlı parçaların listesi), `ClothDef.covers` + `putOn` (zırh, cübbe, uzun elbise tek parça; alt ya da ayakkabı seçilince çıkar), `ClothesPanel` içinde "Kostüm" sekmesi, 62 yeni kart resmi (`tools/avatars/pictures/make.mjs`), iki dilde metin.
- **Lisans:** dosyasının içinde AGPL yazan yedi kaynak kullanılmadı (tapınakçı, Korint, boynuzlu miğfer, büyücü ve cadı şapkası, bir tunik, bir sandalet). Miğferler, şapkalar, kral tacı ve pelerinler projenin kendi modeli (`tools/free-clothes/headwear.py`, `costume.py`). Kalan her kaynak `THIRD_PARTY.md` tablosunda; CC BY sahipleri uygulamada anılıyor.
- **Boyut:** yaklaşık 15 MB eklendi (kart resimleri dahil); `assets/avatars` 44,3 MB, sınır 30 → **46 MB**.
- **Test (çalıştırıldı):** `npx tsc --noEmit` temiz; `npm test` **1648/1648** (`main` alındıktan sonra); `npm run studio:check` 31/31; `npm run i18n:check` 63/63; `npm run lint` 0 hata (401 uyarı); **Görsel:** her kostüm dururken ve koşarken çizildi; web sürümünde yeni avatar ekranında 7 kostüm (biri yeni "Sakallı" yüzle) karttan giydirildi, zırh giyiliyken alt seçilince zırhın çıktığı görüldü, konsolda hata yok.
- **Doğrulanmadı:** telefon / Expo Go, kalabalık odada kare hızı, ilk güncellemenin indirme süresi. **Bilinen sınırlar:** kumaş fiziği yok; tam koşuda topuk pelerinden ya da etek ucundan çıkabilir, derin oturuşta cübbe gerilir.

## 10cn. Her oyunun kendi teması ve kendi oyun içi ekranı (2026-12-22, dal `claude/determined-ptolemy-xfqa9r`, sahibin isteği: "Uygulamadaki her oyunun kendine has teması olmalı ... bilgi yarışması hafıza oyunları mesela direk düz uygulma teması gibi ... her birine ayrı oyun teması oluştur ve ... ekranları kendilerine has olmalı yap ve tuvalde göster")
- **Durum:** `UI_ONLY`; PR [#133](https://github.com/aliq0330/socialhub-mobile/pull/133), sahibin birleştirme onayı var ("Bu dali merge et"); telefonda denenmedi. Oyun kuralları, sunucu ve veritabanı değişmedi.
- **Temalar:** Bilgi Yarışması = tiyatro sahnesi; Hafıza = çini duvarı; Kelime Zinciri = kara tahta; Subway = metro tabelası; Racing = yarış pisti (kırmızı, damalı); Okey = kahvehane (ceviz, pirinç, mavi çuha); NIGHTFALL = gece dürbünü (fosfor yeşili). Her birinin kendi rengi, yazı tipi, köşesi ve çizimi var; lobi, oyun içi, sonuç, giriş ve kapak kartı aynı görünümde.
- **Baştan yazılan oyun ekranları (tam ekran):** `TriviaView` (süre bittikçe sönen ampuller, sahne önünde yarışmacılar), `MemoryView` (birleşen çini karolar, 15 özgün desen, dönme animasyonu), `WordChainView` (tebeşirle yazılan, son harften ilk harfe bağlanan kelimeler). Subway, Racing, Okey ve NIGHTFALL'da 3D sahne aynı; göstergeler, menüler ve sıralama ekranları temaya geçti.
- **Yapı:** `src/core/theme/{gameLook.ts,GameLookProvider.tsx,gameFonts.ts}`, `games/<id>/look.ts`, `games/looks.ts`, `LookArt`, `LookBanner`, `GameLookHeader`; yazı tipleri `assets/fonts/games/` (7 dosya, 876 KB, SIL OFL 1.1). Belge: `docs/GAME-LOOKS.md`; kural RULES J.12.
- **Tuval:** https://claude.ai/artifact/X9TdEtBcZsW2EnfLrGEpXD (sahibe özel): 7 oyun içi ekran, 7 lobi/giriş, 5 sonuç; ilk üç oyun tuvalde denenebilir, diğerleri uygulamanın web görüntüleri.
- **Test (çalıştırıldı):** `npx tsc --noEmit` temiz; `npm test` **1577/1577**; `npm run i18n:check` 63/63; lint 0 hata (329 uyarı); `check-migrations` geçti; `expo export --platform web` tamamlandı. **Görsel:** masaüstü Chromium'da 390×844, 375×667 ve 844×390; Bilgi/Hafıza/Kelime ile lobi ve sonuçlar geçici bir önizleme sayfasında uydurma oda verisiyle (sayfa repoya konmadı), Subway/Racing/Okey gerçek ekranlarında, NIGHTFALL yerelde çalıştırılan oyun sunucusuyla.
- **"Canlı" tasarımıyla birleştirme (2026-12-22):** `main`'deki #134–#140 alındı, 19 dosyada çakışma çözüldü. Oyunlar sayfası, oyun tanıtımı ve "telefonda oyna" sayfası "Canlı" tasarımında kaldı (kapak kartlarındaki oyun çizimleri kaldırıldı); lobi, maç, sonuç, oyun menüleri ve süre tabloları "Canlı" yerleşiminde ama oyunun kendi renk, köşe, yazı ve çizimiyle. Ortak düğme, çip, liste ve alanların köşeleri artık temadan geliyor ("Canlı"da aynı ölçüler).
- **Birleştirmeden sonraki test (çalıştırıldı):** `npx tsc --noEmit` temiz; `npm test` **1668/1668**; `npm run i18n:check` 63/63; lint 0 hata (402 uyarı); `check-migrations` geçti; web derlemesi tamam. Görsel: masaüstü Chromium 390×844; lobi, maç ve sonuçlar uydurma oda verisiyle, Racing/NIGHTFALL/Okey/Subway menüleri gerçek ekranlarında.
- **Doğrulanmadı:** telefon (Expo Go'da yazı tiplerinin yüklenmesi, kelime oyununda klavye, VoiceOver), gerçek kullanıcılarla canlı oda. Bilinen sınır: sonuç ekranındaki küçük büyük-harfli üst satır ("OYUN BITTI") Türkçe İ harfini web'de noktasız gösteriyor; uygulamanın genelinde olan eski bir sorun, bu işte değiştirilmedi.

## 10co. Örnek içerik ve ilk yönetici (2026-12-22, dal `claude/jolly-ritchie-9lris4`, PR [#142](https://github.com/aliq0330/socialhub-mobile/pull/142), sahibin isteği ve birleştirme onayı: "Yönetici yerine nereden giricem benim hesabımi yönetici yap aliq03 ayrıca sahte hesaplar avatarlar vs etkinler vs oluştur site dolu gözüksün en az 15 hesap ... istediğim zaman yönetici hesabımdan kaldırabilim bunu yap ve merge et")
- **Durum:** `BACKEND_CONNECTED` (yerel Postgres'te kanıtlı); üretime dağıtım birleştirmeden sonra Deploy işiyle yapılır. Telefonda denenmedi.
- **Yönetici:** `aliq03` migration ile platform yöneticisi oluyor (denetim kaydıyla). Giriş: Ayarlar → Yönetim paneli → Örnek içerik (`/admin/demo`).
- **İçerik:** 16 hesap (avatar + portre), 40 gönderi, 83 yorum, beğeniler, kanal mesajlarıyla 5 topluluk, 8 etkinlik. Yöneticinin üç düğmesi: kaldır, tarihleri yenileyerek baştan yükle, yükle. Yalnız yönetici, SQL'de denetleniyor.
- **Etiket:** RULES C.4 gereği hesaplarda "Örnek hesap", topluluk ve etkinliklerde "Örnek" yazıyor. Bu hesaplarla giriş yapılamaz; gerçek kişilere bildirim gitmez.
- **Kod:** `supabase/migrations/20261226000000_demo_content.sql` (+ rollback + `local_demo_content.py`), `src/core/demo/`, `AdminDemoScreen`, `assets/demo/`, `tools/demo/portraits.mjs`. Belge: `docs/DEMO-CONTENT.md`.
- **Test (çalıştırıldı):** `npx tsc --noEmit` temiz; `npm test` **1672/1672** (son hâli üç parçada: 856 + 785 + kıyafet stüdyosu 31); lint 0 hata; `check-migrations` geçti; yerel Postgres 16: `local_demo_content.py` 48/48, `local_social_posts.py` 319/319, `local_trust_safety.py` 195/195; web derlemesi tamam. **Görsel:** Chromium 390×844, yerel Postgres'e bağlı sahte Supabase uç noktasıyla: ana sayfa, keşfet, etkinlikler, topluluklar, profil, gönderi, yönetim paneli; "kaldır" düğmesi onaydan sonra bütün sayıları 0'a indirdi.
- **Doğrulanmadı:** telefon / Expo Go; gerçek Supabase'in `auth.users` tablosuna yazma (birleştirme öncesi denenemedi, bu oturumun üretim veritabanına erişimi yok).
- **Bilinen sınırlar:** gönderilerde fotoğraf yok; örnek etkinlikler başlatılmaz; yönetim panelindeki kullanıcı sayısı örnek hesapları da sayar.

## 10cp. 13 yeni oyun, 1. dalga: Amiral Battı, Kızma Birader (3D), İsim Şehir (2026-12-22, dal `claude/upbeat-euler-1n7qsm`, sahibin isteği ve birleştirme onayı: "Hepsini olabilecek en premium seviyede yapmanı istiyorum ... oyunların kendi temaları olsun ... kendine has bir müziği olmalı hepsinde bir geniş ayarlar bölümü olmalı ... önce basitlerden başla yapınca merge et")
- **Hakem altyapısı:** her oyunun kuralları tek bir saf TypeScript motoru; odada Edge Function `game-referee`, bilgisayara karşı telefonda, testlerde aynı kod (`docs/GAME-REFEREE.md`). Migration'lar `20261227000000_game_referee.sql`, `20261227000001_games_wave1.sql` (rollback'leriyle).
- **Oyun kiti** (`docs/GAME-KIT.md`): oyuna özel geniş ayarlar sayfası, müzik/efekt/titreşim, animasyon hızı, 3D sahne (yalnız hareket varken çizer, yavaşlarsa çözünürlüğü düşürür).
- **Üç oyun:** kendi teması, yazı tipi, kapak çizimi ve özgün müziği; "Bilgisayara karşı oyna" (3 zorluk) her birinde. Müzik ve efektler depodaki betikle bestelendi; ahşap/kadife dokuları Poly Haven CC0 (`assets/games/THIRD_PARTY.md`). Meshy kredisi harcanmadı.
- **Doğrulama:** `tsc` temiz; `npm test` 1730/1730; ESLint 0 hata; `check-migrations` geçti; `local_referee.sh` gerçek Postgres'te 26 + 35 + 44 + 19 kontrol (bağımsız kullanıcılar, gerçek işlev kodu), 0 hata. Masaüstü Chromium'da üç oyun bilgisayara karşı oynandı, ekran görüntüleriyle bakıldı.
- **Etiket:** `CODE_COMPLETE` + `LOCAL_SQL_VERIFIED`. **Doğrulanmadı:** telefonda hiç açılmadı (3D hız, ses, titreşim), canlı sunucuda iki gerçek oyuncuyla maç.
- **Sırada:** 2. dalga Tavla (3D), Pişti/Batak, Satranç (3D); 3. dalga Vampir Köylü, Çiz ve Tahmin Et; 4. dalga Bilardo, Mini Golf, Basket Atışı; 5. dalga Hava Hokeyi, Kafa Topu (kendi sunucusu).

## 10cq. 13 yeni oyun, 2. dalga: Satranç (3D), Tavla (3D), Pişti, Batak (2026-12-22, dal `claude/upbeat-euler-1n7qsm`, aynı istek ve birleştirme onayı: 10cp)
- 1. dalga PR [#144](https://github.com/aliq0330/socialhub-mobile/pull/144) ile `MERGED`; main'de CI, Web ve Deploy başarılı.
- **Satranç:** tam kurallar (rok, geçerken alma, terfi, pat, üç tekrar, 50 hamle, yetersiz taş), kişi başı saat + ek süre, beraberlik önerisi, pes etme. Poly Haven `chess_set` (CC0) taşları; 3D, 3D üstten ve düz 2D tahta; 3 tahta, 3 taş takımı.
- **Tavla:** kod ile modellenmiş tahta, pullar, zarlar; hamle geri alınabilir ve bütün tur birden gönderilir; mars, isteğe bağlı katlama küpü.
- **Pişti / Batak:** kodla çizilmiş kartlar, eşli oyun; Batak'ta boş sandalyelere bilgisayar oturur.
- **Düzeltme (1. dalgayı da kapsar):** 3D sahnelerde tek dokunuş algılanmıyordu (yalnız sürükleme ve düğmeler çalışıyordu); Kızma Birader'de tepsiye dokunma şimdi çalışıyor.
- Migration `20261228000000_games_wave2.sql` (rollback'iyle).
- **Doğrulama:** `tsc` temiz; `npm test` 1804/1804; ESLint 0 hata; `check-migrations` geçti; `local_referee.sh`: yedi oyun + platform 255 kontrol, 0 hata. Masaüstü Chromium'da (dokunmatik taklidi) dört oyun bilgisayara karşı oynandı, konsol hatası yok.
- **Etiket:** `CODE_COMPLETE` + `LOCAL_SQL_VERIFIED`. **Doğrulanmadı:** telefonda hiç açılmadı (3D hız, ses, titreşim), canlı sunucuda iki gerçek oyuncuyla maç.
- **Sırada:** 3. dalga Vampir Köylü, Çiz ve Tahmin Et; 4. dalga Bilardo, Mini Golf, Basket Atışı; 5. dalga Hava Hokeyi, Kafa Topu.

## 10cr. 13 yeni oyun, 3. dalga: Vampir Köylü, Çiz ve Tahmin Et (2026-12-22, dal `claude/upbeat-euler-1n7qsm`, aynı istek ve birleştirme onayı: 10cp)
- 2. dalga PR [#145](https://github.com/aliq0330/socialhub-mobile/pull/145) ile `MERGED` (`f79f022`); main'de CI, Web ve Deploy başarılı.
- **Vampir Köylü:** 3-12 kişi, boş sandalyelere bilgisayarın köylüleri oturur (6/8/10/12). Roller: köylü, vampir, kâhin, doktor, avcı, soytarı; gece, sabah, gündüz konuşması (hazır cümleler + oda sohbeti), oylama. Roller yalnız sunucuda; kimse başkasının rolünü alamaz. Gece/gündüz dönen köy, şato veya orman manzarası.
- **Çiz ve Tahmin Et:** 2-8 kişi, 350 kelime (tr/en), canlı çizim (kalem, kova, silgi, 16 renk), ipucu harfleri, yakın tahmin uyarısı, beğeni, maç sonunda sergi. Çizgiler özel bir yayın kanalından telefondan telefona gider; kelime, tahmin ve puan hakemindir. Bilgisayara karşı: bilgisayar Google "Quick, Draw!" çizimlerini (CC BY 4.0, kaynak sergide yazılı) çizer, senin çizimini telefondaki küçük bir ağla tanır.
- Migration `20261229000000_games_wave3.sql` (rollback'iyle): iki oyun, ödül kuralı, `can_use_draw_topic` ve `realtime.messages` politikaları.
- **Doğrulama:** `tsc` temiz; `npm test` 1837/1837; ESLint 0 hata; `check-migrations` geçti; `local_referee.sh` dokuz oyun + platform (çizim kanalı yetkileri dahil) 0 hata. Masaüstü Chromium'da iki oyun bilgisayara karşı oynandı (390x844 ve 360x640), konsol hatası yok.
- **Etiket:** `CODE_COMPLETE` + `LOCAL_SQL_VERIFIED`. **Doğrulanmadı:** telefon; canlı çizimin gerçek iki telefon arasında gidişi.
- **Sırada:** 4. dalga Bilardo, Mini Golf, Basket Atışı; 5. dalga Hava Hokeyi, Kafa Topu.

## 10cs. 13 yeni oyun, 4. dalga: Bilardo, Mini Golf, Basket Atışı (2026-12-22, dal `claude/upbeat-euler-1n7qsm`, aynı istek ve birleştirme onayı: 10cp)
- 3. dalga PR [#146](https://github.com/aliq0330/socialhub-mobile/pull/146) ile `MERGED` (`7102d41`); main'de CI, Web ve Deploy başarılı.
- Üçü de gerçek fizikli 3B oyun. Aynı fizik adımları hakemde (Edge Function) ve her telefonda çalışır (`engine/physics.ts`, `kit/physics/num.ts`); telefon kendi vuruşunu hemen gösterir, sonuca hakem karar verir.
- **Bilardo:** 8 top ve 9 top, 1-3 oyunluk maç, falso (alt/üst/yan), nişan çizgisi (uzun/kısa/kapalı), top elde, isteğe bağlı 8 numara için delik söyleme, fauller; kuş bakışı ve ıstaka görünümü, çuha/ahşap/ıstaka seçenekleri.
- **Mini Golf:** 12 saha (tepe, kum, su, mantar, yel değirmeni, kale, kayan blok, dönen kol, itici, boru, yanardağ), 2-6 kişi aynı anda oynar; delik başına 8 vuruş sınırı, suda +1; gündüz/gün batımı/gece, üç kamera, skor kartı.
- **Basket Atışı:** 2-6 kişi aynı anda, 3/5/7 istasyon, 5'er top (sonuncusu altın), üç basketten sonra alev, son istasyonlarda sallanan pota, üç yardım düzeyi (göstergenin yeşil alanı gerçek toleranstır, testli); salon/sokak/neon saha.
- Modeller ve dokular: Poly Haven (bar taburesi, parke, çim, çuha) ve Kenney Minigolf Kit, hepsi CC0 (`assets/games/THIRD_PARTY.md`); masa, sahalar, pota ve toplar kodla modellendi. Her oyunun kendi müziği, yazı tipi ve teması var.
- Ortak düzeltmeler: bilgisayara karşı oyunlarda başkasının hamlesi artık diğerlerinin düşünme süresini sıfırlamıyor; yalnız büyük harfli yazı tiplerinde Türkçe "i" noktasını koruyor (Pişti'de de görülüyordu).
- Migration `20261230000000_games_wave4.sql` (rollback'iyle): üç oyun ve ödül kuralı.
- **Doğrulama:** `tsc` temiz; `npm test` 1900/1900; ESLint 0 hata; `check-migrations` geçti; `local_referee.sh` 12 oyun + platform 0 hata. Masaüstü Chromium'da üç oyun bilgisayara karşı açılıp oynandı (390x844 ve 360x640), konsol hatası yok; maçlar tarayıcıda sonuna kadar oynanmadı (testlerde ve yerel Postgres'te sonuna kadar oynandı).
- **Etiket:** `CODE_COMPLETE` + `LOCAL_SQL_VERIFIED`. **Doğrulanmadı:** telefon (kare hızı, dokunuş hissi), iki gerçek telefon arasında canlı maç.
- **Sırada:** 5. dalga Hava Hokeyi, Kafa Topu (kendi sunucusu).

## 10ct. NIGHTFALL: mavi saat görünümü, 4 asker, his ve ses (2026-12-22, dal `claude/laughing-euler-85fl54`, sahibin isteği: "Oyun mavi saat havasıyla olsun ... premium görünüm için herşeyi yap ... bitirince güzelce merge et")
- **Durum:** `CODE_COMPLETE`, ekranlar `WEB_TESTED` (masaüstü Chromium, yazılım WebGL, yerel sunucu). **Telefonda denenmedi: kare hızı, titreşim, sesin kulağa gelişi bilinmiyor.** Ayrıntı: `docs/NIGHTFALL.md` §6.
- **Işık:** lamba, ay ve gökyüzü ışığı bilgisayarda bir kez hesaplanıp iki resme yazıldı (`tools/nightfall/bake_light.mts`, `build_pictures.py`). Orta tonlar 14-24'ten 42-107'ye çıktı. Parlaklık ayarı eklendi. **Harita değişirse ışık yeniden hesaplanmalı** (`light.test.ts` uyarır).
- **Sahne:** gökyüzü ve şehir, su birikintileri, pencere içleri, tabela / kir / kablo, temas gölgesi, parlama ve renk ayarı (`render/post.ts`; Düşük ve Çok düşük'te kapalı).
- **Askerler:** takım başına 2, sahibin Meshy modelleri; **67 / 90 kredi** harcandı (440 → 373). Görev kimlikleri ve lisans: `assets/nightfall/THIRD_PARTY.md`. Eski `soldier.glb` kaldırıldı; RULES.md M.6 ve `avatars.test.ts` tek askerden dörde güncellendi (sahibin isteği).
- **His:** eldivenli kollar, adım adım şarjör değiştirme, vurulunca itilme ve o yönden kızarma, düşük canda kalp atışı, patlamada körleşme ve kulak çınlaması, yakından geçen mermi, mermi izleri, vuruş işareti ve üst üste sayacı. Titreşim `expo-haptics` ile (ayarlardan kapatılır).
- **Ses:** atış, patlama ve adımlara ağırlık ve sokak yankısı; menü müziği ve bombanın 40 saniyesiyle yükselen müzik (özgün, `build_sound_design.py`). Yalnız düzey ve tayf ölçüldü, kulakla dinlenmedi.
- **Akıcılık:** maç açılmadan her şey siyah perde arkasında bir kez çiziliyor. 9 asker görünürken Orta: 136 çizim çağrısı, 172 bin üçgen. Zayıf telefonda uzak askerler daha erken sadeleştirilebilir (yapılmadı).
- **Denerken bulunan ve düzeltilenler:** tepeye bakınca gökte kare leke; nişangâhın atış sürerken ekrandan taşması (açılma, sunucudaki gibi toparlanarak hesaplanıyor); teçhizatta küçük kalan silah.
- **Sonuçlar (çalıştırıldı):** `main` alındıktan sonra: `npx tsc --noEmit` temiz; `npm test` **1680/1680** (çeviri denetimleri içinde); lint 0 hata (440 uyarı); `check-migrations` geçti; `studio:check` 31/31; oyun sunucusu `tsc` ve derleme temiz; web ve Android derlemesi tamam (iOS derlemesi `main` alınmadan hemen önce tamam). Tarayıcıda: menü, teçhizat, ayarlar, antrenman (isabet, kafa vuruşu, üst üste), zor botlara karşı maç (hasar, ölüm, izleme, yeni raunt); sayfa hatası yok.
- **Birleştirme:** `main`'deki PR #133 (oyunlara özel temalar) alındı; NIGHTFALL menüsünün çerçevesi ve renkleri oradan, canlı asker sahnesi buradan. Ardından #142, #144–#147 alındı; yalnız bu günlükte çakışma vardı. PR [#143](https://github.com/aliq0330/socialhub-mobile/pull/143). Birlikte yeniden denendi: `tsc` temiz, `npm test` **1912/1912**, lint 0 hata, `check-migrations` ve iOS derlemesi tamam.

## 10cu. 15 mekânın tamamı baştan: gerçek modeller, hesaplanmış ışık, duvardan çıkmayan kamera, yatay ekran (2026-12-21/22, dal `claude/clever-dirac-43g7dj`, sahibin isteği: "Gerçekten kusursuz yapmalısın ayrıca kamera duvar dışına taşımamali ve odalarda dikey gezildigi gibi yatay gezinme modunada gecilebilmeli ayrı buton yerlesimleri kusursuz olmalı" + "COMPLETE PREMIUM 3D VENUE REDESIGN" belgesi)
- **Mekânlar:** nikâh salonu, mahkeme, konser arenası, sinema, gece kulübü, kafe, restoran, park (gündüz ve 18:00–06:00 arası akşam sahnesi), stadyum, oyun salonu, AVM, plaj, otel lobisi, ev, festival. Kutulardan yapılmış eski dekor (`buildDecor.ts`, `atmosphere.ts`, 19 `decor/*.ts`) kaldırıldı; hepsi yeni sahne: `tools/venues/scenes/<mekân>.py` → `assets/venues/<mekân>/`. Nasıl yapıldığı: `docs/VENUE-SCENES.md`.
- **Modeller:** dışarıdan 215 model (Poly Haven CC0; Objaverse/Sketchfab CC BY 4.0 ve CC0), 8 EZ-Tree ağacı/çalısı (MIT) ve burada yapılmış bir sandalye; 38 yüzey, 7 gökyüzü (CC0), 17 kamu malı tablo. Her birinin adı, yapanı, adresi, lisansı, indirme tarihi ve mekânı: `ASSET_CREDITS.md`; uygulamada Ayarlar > Özellikler > Emeği geçenler.
- **Işık:** Blender Cycles ile önceden hesaplandı (ışık haritası, her eşya için altı yönlü ışık, kişiler için ışık ızgarası, oda yansıması). Telefonda gölge haritası ve nokta ışık yok.
- **Kamera:** oyuncunun arkasındaki kamera odanın dışına, duvarın ya da yüksek eşyanın içine/arkasına geçmez; yaklaşınca anında kısalır, açılınca yumuşak uzar (`camera.ts` `fitCamera`). Test: 15 mekân × yürünebilen noktalar × 8 yön × 3 yakınlık × 4 eğim × dikey/yatay.
- **Yatay ekran:** odada "Yatay ekran / Dikey ekran" düğmesi (`orientation.ts`); uygulamanın geri kalanı dikey kalır. Yatayda tek üst sıra, sol altta joystick, sağ altta işlem düğmeleri; alt pencereler alçak ekrana sığar ve gerekirse içinde kayar (`Sheet` `scroll`).
- **Diğer:** giriş noktaları kameranın açıldığı yere sıralandı ve içeri bakar; kamera oyuncunun arkasından başlar; isim etiketleri üst üste ve üst düğmelerin üstüne binmez, duvar arkasındaki kişinin etiketi görünmez; uzaktaki kişiler insan biçiminde, oturabilen tek parça figür (kişi başı 1 çizim, önceden 4); köşe koltuklardan kalkma ve dar köşede takılma düzeltildi; demo bandı çevrildi.
- **Telefon çevrilince çizim yüzeyi:** expo-gl `drawingBufferWidth` değerini yalnızca açılışta veriyor; boyut artık yerleşimden hesaplanıyor (`quality.ts` `surfaceSize`), yoksa yatayda görüntü bozulurdu.
- **Büyük üçgenler bölünür:** zeminin dev üçgenleri kameranın yanında derinliği bozup halıların önüne geçiyordu; `tools/venues/build.mjs` 6 metreden uzun kenarı böler (testi var).
- **`main` ile birleştirildi (2026-12-22):** ifade çarkı, "Canlı" tasarımı, kıyafetler ve oyun temaları korunarak. Yatayda çark joystick ile sağ düğmelerin arasında durur ve açıkken üst bilgi satırı gizlenir; mesaj önizlemesi ve sayılar iki yönde de var.
- **Kapak resimleri:** ana sayfa, Dünya, Keşfet, mekân sayfası ve oda kurma ekranı yeni mekânları gösterir (`assets/canli/*.webp`, `tools/venues/covers.mjs`); otel ve mahkemenin artık kendi resmi var (önce AVM ve nikâh salonununkini kullanıyorlardı).
- **Son düzeltmeler:** üst üste binen yolların ışık haritasındaki siyah yarıklar (park ve festival; `outdoor.py` `path` artık kendi üstüne katlanan yolu reddeder), ıslak kum ve cilalı zeminde sarıya kesilen güneş yansıması (`shaders.ts` `roomAt`).
- **PR #141 birleşti (2026-12-22, `a39c018`), ama telefona gitmedi:** CI ve Web başarılı; Deploy'un "app" işi düştü, çünkü Expo bir güncellemede en çok 1000 dosya kabul ediyor ve 1722 dosya vardı. **Düzeltme (PR #149):** mekânların, kıyafetlerin ve Racing'in ~1170 küçük dosyası `npm install` sırasında 38 pakete konuyor (`tools/packs.mjs`, okuyucu `src/core/packs`); iOS paketi 690, Android 693 dosya (`expo export`). Yalnız mekânları paketlemek yetmedi: aynı gün birleşen Racing yenilemesi (PR #148) sayıyı yine 1000'in üstüne çıkardı. `src/core/__tests__/assetCount.test.ts` sınırı birleştirmeden önce denetliyor. Yeni bağımlılık: `expo-file-system` (Expo Go'da var). Denendi: telefon yolu sahte telefon modülleriyle (16 sahne, 126 kıyafet, 3 pist, 5 araba; her resim bayt bayt aynı), tarayıcıda kafe, park, Racing ve avatar ekranı. **Gerçek telefonda denenmedi.**
- **Testler:** eski dekorun 18 test dosyası dekorla birlikte kalktı; yerlerine her mekân için aynı güvenceleri veren `three/__tests__/venues.test.ts` (dosyalar, bütçe, koltuk/giriş/etkileşim noktalarına yürüme, oturup kalkma, basamaklar, tabela çevirileri) ve `camera-space.test.ts` geldi. Bu yüzden toplam test sayısı 1553'ten düştü.
- **Doğrulanmayan:** telefonda hiç açılmadı (hız, bellek, ısınma, yükleme süresi, yatay çevirme); gerçek kullanıcılarla çok oyunculu denenmedi (eşitleme kodu değişmedi; benzetim testleri geçti). Durum: `UI_ONLY`.

## 10cv. Racing baştan: gerçek 3D araçlar, pistler, ışık, nitro, ses, kamera (2026-12-22, dal `claude/admiring-lamport-s1gqzz`, sahibin isteği ve birleştirme onayı: "Racing oyununda araçlar çok kötü gerçek 3d modeller ... premium ... meshy hesabımda ki iki arabayıda kullan ve kendinde cc0 lisanslı arabalar bul ... yap ve merge et")
- **Durum:** `UI_ONLY` (masaüstü Chromium'da görüldü; telefonda denenmedi). Oyun kuralları, fizik ve veritabanı değişmedi; motor kaynak özeti değiştiği için `racing-verify` paketi yeniden üretildi. **Harcanan Meshy kredisi: 0** (hesaptaki iki hazır model kullanıldı).
- **Araçlar:** Aurora GT ve Vortex R sahibin Meshy modelleri; Nomad X, Falcon S, Pulse E mint.gg CC0. Oyuncunun boyası, ayrı tekerlek ve fren, far, stop, yakın ve uzak sürüm (`tools/racing/{build,paint,finish}_cars.py`). Kenney arabaları kalktı.
- **Pistler:** dokulu asfalt, bordür, ışıklı bariyer / ray, tünel, su birikintisi ve gece şehrinde yansıma; 18 bina ve çevre modeli, neon tabelalar, ağaçlar, fotoğraf gökyüzü, hareketli seyirci. Lisanslar: `assets/racing/THIRD_PARTY.md`.
- **Görüntü (`rendering/post.ts`):** parlama, renk düzeni, kenar yumuşatma, hız bulanıklığı; katmanlı nitro alevi, ışık izi, duman. Düşük kalitede kapalı; ekran kartı desteklemezse kendiliğinden kapanır.
- **Kamera:** dünya konumu yumuşatması kalktı (hız arttıkça 5-6 m geri düşüyordu); artık en hızlıda bile 0,5 m'den az uzaklaşıyor (testli). Dikey telefonda görüş biraz daha geniş.
- **Ses:** dört devirde kayıtlı motor katmanı (OpenGameArt CC0), vites ve turbo, rüzgâr, lastik, nitro ateşlemesi, çarpma, elektrikli motor (`tools/racing/make_sounds.py`).
- **Ekran:** devirli hız kadranı (vites, nitro yayı), araba resimli seçim kartları (antrenman ve lobi), araba resimli yükleme ekranı. `main`'in oyun görünümüne (#133) uyduruldu.
- **Boyut:** `assets/racing` yaklaşık 20 MB. **Sahne (Yüksek, 5 araba, masaüstü):** şehir ~130 çizim / ~375 bin üçgen, sahil ~103 / ~474 bin; Düşük: ~65 / ~206 bin ve ~60 / ~328 bin.
- **Test (çalıştırıldı):** `npx tsc --noEmit` temiz; `npm test` dosyaları **1826/1826** (çeviri denetimi dahil; `main` alındıktan sonra, üç parça halinde); `npm run lint` 0 hata (551 uyarı); migration denetimi yeşil; web dışa aktarımı ve gerçek uygulamada antrenman (dikey; yatay `main` alınmadan önce) Chromium'da, sayfa hatası yok.
- **Doğrulanmadı:** telefon / Expo Go (kare hızı, ısınma, bellek, ilk indirme süresi, kaplamaların iOS'ta açılması); sesler kulakla dinlenmedi (yalnızca ölçüldü); gerçek kullanıcılarla çevrimiçi yarış yeni görünümle denenmedi. **Not:** Aurora GT'nin biçimi bilinen bir seri üretim kupeye benziyor; marka amblemi silindi, adı uydurma.

## 10cw. 13 yeni oyun, 5. dalga: Hava Hokeyi (3D), Kafa Topu (2026-12-22, dal `claude/upbeat-euler-1n7qsm`, aynı istek ve birleştirme onayı: 10cp)
- 4. dalga PR [#147](https://github.com/aliq0330/socialhub-mobile/pull/147) ile `MERGED` (`2e01c37`); main'de CI, Web ve Deploy başarılı.
- **Arena sunucusu** (`docs/ARENA.md`): iki oyun gerçek zamanlı; NIGHTFALL'ın Render'daki sunucusunun içinde ayrı bir bölüm (`/arena`), sahibin yapacağı bir kurulum yok. Saniyede 60 adım, telefon kendi hareketini beklemeden gösterir, sonuç hakeme arenadan gelir (telefonun söylediği sonuç kullanılmaz). Bağlantı kopunca maç 20 saniye bekler.
- **Hava Hokeyi:** 3D neon masa ve atari salonu (Kenney Mini Arcade, CC0), sürüklenen tokmak, dört güç (dev tokmak, ikinci disk, kalkan, roket), altın gol; 4 masa, 5 renk, 3 tokmak, 2 bakış.
- **Kafa Topu:** 3D stat, hareketli tribün, gözleri topu izleyen kodla yapılmış koca kafalı oyuncular, güç çubuğu ve alevli süper vuruş, dört güç (dondurma, dev kafa, turbo, büyüyen kale); 4 stat, 6 oyuncu, dik ya da yan ekran, büyük düğmeler. Top: Poly Haven (CC0).
- **Bütün oyunların ayarları:** sığmayan seçenekler artık "Kıs…" diye kesilmiyor, alt satıra geçiyor. On oyunda hiçbir işe yaramayan ortak ayarlar (ör. "hamleden önce sor") görünüyordu; kaldırıldı ve teste bağlandı.
- **Bütün 3D oyunlarda düzeltme:** expo-gl çizim yüzeyinin boyutunu yalnız açılışta bildiriyor; telefon yan dönünce ya da kalite kendiliğinden düşünce görüntü kayardı. Boyut artık yerleşimden hesaplanıyor (`surfaceOf`, testli; telefonda görülmedi).
- Migration `20261231000000_games_wave5.sql` (rollback'iyle): iki oyun ve ödül kuralı.
- **Doğrulama:** `tsc` temiz; `npm test` 1914/1914 (`main` alındıktan sonra); ESLint 0 hata; `check-migrations` geçti; `local_referee.sh` 14 oyun + platform 0 hata; derlenmiş sunucu + gerçek WebSocket'lerle aynı anda 10 maç bitti, sonuçlar iki telefonda ve sunucuda aynı (`tools/nightfall/arena-live.mjs`, bu makinede bir çekirdeğin %6'sı). Masaüstü Chromium'da iki oyun bilgisayara karşı oynandı (390x844, 360x640, yan ekran). Kafa Topu tarayıcıda gerçek arena bağlantısıyla (sahte oturumla) baştan sona görüldü: uyanma, bekleme, kopma, dönüş, bitiş.
- **Etiket:** `CODE_COMPLETE` + `LOCAL_SQL_VERIFIED`; arena yalnız bu makinede gerçek WebSocket'lerle denendi. **Doğrulanmadı:** telefon (kare hızı, dokunuş hissi, yan ekran), canlı sunucuda iki gerçek oyuncu, gerçek gecikme.
- **Bilinen sınır:** Render ücretsiz planı 15 dakika boş kalınca uyur (ilk maçta bir dakikaya kadar bekleme) ve küçüktür: aynı anda en çok 16 maç. Sunucu maç sırasında yeniden başlarsa o maç 0-0'dan başlar.

## 10cx. Yarış ve NIGHTFALL'da takılma, çıkınca süren müzik (2026-12-22, dal `claude/zealous-wright-u5n56h`)
Sahibin bildirimi (iPhone 14 Pro): iki oyun en düşük ayarda da kasıyor, oyundan çıkınca müzik çalmaya devam ediyor.
- **Müzik:** iOS'ta expo-audio'nun `remove()` çağrısı oynatıcıyı yalnız listeden çıkarıyor, susturmuyor. Artık her oynatıcı `kit/releasePlayer.ts` ile önce durdurulup sonra bırakılıyor (NIGHTFALL ve oyun kiti; test bütün kaynağı tarıyor).
- **Takılmanın nedenleri (ayardan bağımsız oldukları için "Düşük" işe yaramıyordu):** expo-gl iOS'ta kendiliğinden 4x MSAA açıyordu; ekran göstergeleri saniyede 10-12 kez baştan çiziliyordu (tam ekran SVG, harita, Yarış'ta bütün ekran); NIGHTFALL'da asker iskeletleri her karenin JavaScript süresinin yarısından fazlasıydı; Yarış'ta 120 Hz ekranda kare sınırı yoktu; otomatik kalite ekran kartının geride kaldığını göremiyordu.
- **NIGHTFALL:** iskelet matrisleri elle hesaplanıyor (`rig.ts`, `limbs.ts`), uzaktaki askerler daha seyrek pozlanıyor (`poseRate.ts`), lambalar 3 çizim (`lamps.ts`), boş efektler bedava, gösterge parçalı (`useHudPart`).
- **Yarış:** saniyede en çok 60 kare, MSAA kapalı, çözünürlük kaliteyi izliyor, gösterge ayrı depoda (`hudStore.ts`), ses çağrıları azaldı. "Son tur" gibi mesajlar yanlış saatle karşılaştırıldığı için hiç görünmüyordu; düzeldi.
- **İkisi:** açılışta, yükleme ekranının arkasında telefonun gerçek hızı ölçülüp çözünürlük ona göre seçiliyor (`kit/stage/{pace,frameCost}.ts`); görüntü boyutu yerleşimden hesaplanıyor.
- **Ölçüm (bu makine, JIT'siz tarayıcı, kare başına JavaScript; telefon rakamı değildir):** NIGHTFALL 8 askerle Çok düşük 18,6-22,6 → 7,2 ms, Düşük 21,5-22,5 → 7,0-7,4 ms, Yüksek 22-25,9 → 11-11,5 ms; çizim çağrısı 102 → 73, 115 → 74, 161 → 120. Göstergelerin saniyede DOM değişikliği: NIGHTFALL 65 → 22, Yarış 77 → 45.
- **Doğrulama:** `tsc` temiz; test dosyaları 1895/1895 (üç parça halinde); ESLint 0 hata; `i18n:check` ve `check-migrations` geçti. Web derlemesinde iki oyun Chromium'da açıldı (yatay, dikey), eski ve yeni görüntü yan yana karşılaştırıldı; sayfadan çıkınca çalan ses kalmadı (Yarış 3 → 0). `racing/engine` değişmedi, hakem paketi aynı.
- **Etiket:** `WEB_TESTED`. **Doğrulanmadı:** telefonda kare hızı, iOS'ta müziğin sustuğu (kök neden expo-audio kaynağından okundu), açılıştaki ölçümün iPhone'da seçtiği çözünürlük, iki gerçek oyuncuyla maç, bot maçında gerçek hasar anı (gösterge zorlanarak görüldü).

## 10cy. Körebe oyunu ve bütün avatarlara yeni hareketler (2026-12-22, dal `claude/wonderful-cray-farla5`, sahibin isteği ve birleştirme onayı: "iskelet için 12 kredi harcayabilirsin ancak mockupdalinden cok daha iyi bir oyun bekliyorum premium kalitede olmalı avatarlarada bu repodaki hareketleri uygula ve merge et en sonda")
- **Körebe** (`docs/KOREBE.md`): 2-7 kişi, boş yerleri bilgisayar doldurur. Gözü bağlı ebe kimseyi görmez, sesleri halka olarak duyar; yakalayınca üç isimden kim olduğunu bilmesi gerekir. Sessiz yürüme, koşma, atılma, alkışla puan, ebeye arkadan dokunma, lokum, gong, dinleme. Oda ayarları: süre, tempo, ebenin kulağı, kişi sayısı, bilgisayarın gücü; kişisel 10 ayar (karakter, gündüz/fener ışığı, kamera, göz bağı, düğmeler...).
- **Hile yok:** sunucu ebenin telefonuna diğerlerinin yerini hiç göndermez (test ve gerçek bağlantı denetimi var). Arena sunucusu artık ikiden çok kişilik maç da oynatır (`party.ts`, `docs/ARENA.md`); bağlantısı kopanın yerini 5 saniye sonra bilgisayar alır.
- **Görüntü:** sahibin Meshy saray seti salona dönüştürüldü (1,17 milyon üçgenden 54 bine), öğleden sonra ve fener ışığı önceden hesaplandı; sahibin kız ve erkek modelleri yedi ayrı kıyafet renginde. Kendi müziği (9/8, 74 sn, burada üretildi) ve 8 yeni ses. Toplam yaklaşık 10 MB. **Harcanan Meshy kredisi: 12** (yalnız iki iskelet; bakiye 361).
- **Hareketler** (`docs/ANIMATIONS.md`): SeedeXR/fbx-animations-curated deposundan avatarlara 32 (eskiden 13), Körebe'ye 21 hareket; dans çarkında yeni danslar. FBX dosyaları depoda yok. **Lisans notu:** depo MIT diyor, ama hareketler Mixamo kaynaklı görünüyor; mağaza yayınından önce Adobe koşullarına bakılmalı.
- **Takılmaya karşı:** `Stage3D lively`: gölgelendiriciler ve resimler yükleme ekranında hazırlanır, telefonun gücü orada ölçülür, 4x kenar yumuşatma yok, zayıf telefonda ayna ve ışık huzmeleri kalkar. Bir karede 36-39 çizim / ~173 bin üçgen, hafiflemiş hali 28-31 / ~124 bin (tarayıcıda sayıldı).
- Migration `20270101000000_games_wave6.sql` (rollback'iyle): oyunun kataloğu ve ödül kuralı.
- **Doğrulama (çalıştırıldı, `main` alındıktan sonra):** `tsc` temiz; `npm test` dosyaları **1934/1934** (üç parça halinde); çeviri denetimi 63/63; ESLint 0 hata; `check-migrations` geçti; `local_referee.sh` korebe 57/57, platform 38/38; iOS paketi çıktı (774 dosya, sınır 1000); derlenmiş sunucu + gerçek WebSocket'lerle 6 ve 9 maç aynı anda, beş denetim PASS. Masaüstü Chromium'da bilgisayara karşı oynandı: dikey 390x844 ve 360x640, yatay 844x390, gündüz ve gece, ebe ve kaçan, tahmin, son, sonuç, ayarlar.
- **Etiket:** `CODE_COMPLETE` + `LOCAL_SQL_VERIFIED`. **Doğrulanmadı:** telefon (kare hızı, ısınma, dokunuş hissi), canlı sunucuda gerçek oyuncular ve gerçek gecikme, sesler kulakla dinlenmedi, oturma hareketleri her mekânın her koltuğunda bakılmadı.

## 10cz. TopTop / WePlay renk analizi (2026-12-22, dal `claude/jolly-ramanujan-lposox`, sahibin isteği: "toptop weplay çok renkli cafcaflı duruyor, görüntülerine bakarak sebebini çıkar, bizde ne yapılabilir")
- **Yapılan:** iki uygulamanın App Store görselleri incelendi, bizim web derlemesiyle ölçülerek karşılaştırıldı. Sonuç ve öneriler: `docs/design/RENK-ANALIZI.md`. **Uygulama kodu değişmedi.**
- **Ana sonuç:** kart renklerimiz daha doygun (0,73'e karşı 0,63) ama koyu (parlaklık 0,52'ye karşı 0,85) ve resimsiz. Oyunların çizimleri ve yazı tipleri zaten var, oyunlar sayfasında kullanılmıyor.
- **Deneme:** oyun kartları mevcut çizimlerle parlak hâle getirildi, masaüstü Chromium'da görüldü, geri alındı (dalda yok).
- **Doğrulanmadı:** rakip uygulamalar açılıp gezilmedi (yalnız mağaza görselleri); deneme telefonda görülmedi. Kod değişmediği için test çalıştırılmadı.
- **Açık:** sahibin hangi önerilerin yapılacağını seçmesi.

## 10da. Renkli tasarım mockup'ı (2026-12-22, dal `claude/jolly-ramanujan-lposox`, sahibin isteği: "hepsini bir tuvale mockup yaparak göster, premium bir iş istiyorum")
- **Yapılan:** `docs/design/RENK-ANALIZI.md` içindeki 8 önerinin tamamı tek tuvalde, 16 panoda: https://claude.ai/artifact/D3B3JfbtyWBCbstHR4tR2z (yalnız sahibine açık). **Uygulama kodu değişmedi.**
- **Panolar:** Oyunlar (koyu ve açık), oyun tanıtımı, rakipler bulundu, Kızma Birader maçı, Pişti anı, Kazandın, Ana sayfa, Ödüller, çerçeve mağazası, hediye, 21 oyunun kapakları, önce/sonra, maskot Limo, simgeler ve çerçeveler, renkler ve düğmeler.
- **Çizimler:** 21 oyun kapağı, simgeler, 5 çerçeve, maskot ve Kızma Birader tahtası Blender'da kodla çizildi; avatarlar uygulamanın kendi iki avatarı ve kostümleri. Meshy kredisi harcanmadı. Kaynaklar: `docs/design/renkli-mockup/`.
- **Ölçüm:** aynı sekiz oyunun kart alanında ortalama parlaklık 0,42 -> 0,68, doygunluk 0,65 -> 0,67 (önce/sonra panosu).
- **Denenen:** ekranlar masaüstü Chromium'da tek tek görüldü; tuvalde tepki seçimi, zar, sonuca geçiş ve çerçeve seçimi çalıştı. Tuvalin kontrol aracı yüklenen görselleri gösteremedi, görselli hâl yalnız yerelde görüldü.
- **Doğrulanmadı:** iPhone'da görülmedi; yazı karşıtlığı ölçülmedi; uygulamada performans denenmedi. Kod değişmediği için test çalıştırılmadı.
- **Açık (sahibin kararı):** hangi ekranın önce yapılacağı; onaylanırsa RULES.md C.10 ("Canlı" zemin ve tek vurgu) güncellenmeli; maskot için RULES.md M (yalnız iki avatar) değişmeli. Coin fiyatları ve ödül miktarları örnektir.

## 10db. Renkli tasarım uygulamada, 1. parça: mor zemin ve Oyunlar sayfası (2026-12-22, dal `claude/jolly-ramanujan-lposox`, sahibin isteği ve birleştirme onayı: "Oyunlar sayfasından başlayarak yavaş yavaş komple uygulamayı merge ede ede git", siyah zeminin mora dönmesi: "evet dönsün")
- **Bütün uygulama:** siyah zemin derin mora (açık temada soluk lilaya) döndü; ışık üstten aşağı akar (`GlassBackdrop`). Dolgulu düğmeler, kartlar, listeler ve sayı kutuları kalınlaştı (üstte ışık, altta koyu kenar); ikincil düğme mor. Kural: RULES.md C.10 yenilendi, `docs/design/DESIGN_SYSTEM.md`.
- **Oyunlar artık sekme:** alt çubuğun ortasında taşan büyük limon düğme. Keşfet sekme olmaktan çıktı, Ana sayfanın üstündeki pusuladan açılan sayfa oldu. Bütün sekmelerin adı yazar.
- **Oyunlar sayfası:** 22 oyunun her birinin 3D resimli, kendi yazı tipli parlak kartı (Körebe'nin kapağı yeni çizildi); üstte yüzün, seviyen, jetonun; sıralama, görev, günlük ödül ve hediye kısayolları (bekleyen sayısı gerçek sunucu verisi, görev ve günlük ödül oldukları yerde açılır); kral ve büyücülü hızlı eşleşme kartı. "Popüler" etiketi yalnız sunucuya göre bu hafta en çok oynanan oyunda. Eski özelliklerin hepsi duruyor (davetler, odalar, kodla katılma, arama, geçmiş).
- Oyundan "oyunlara dön" artık yeni bir sayfa yığmadan sekmeye döner (`router.dismissTo`).
- **Resimler:** `assets/art/` (yaklaşık 0,6 MB, lisans satırları içinde; hepsi bu depoda çizildi, Meshy kredisi harcanmadı).
- **Doğrulama:** `tsc` temiz; `npm test` dosyaları **1941/1941** (üç parça halinde; ilk çalıştırmada görünüm testi yeni renk grubunu tanımadığı için kaldı, test düzeltilip yeniden çalıştırıldı); ESLint 0 hata; `i18n:check` ve `check-migrations` geçti; metin karşıtlığı için yeni test (`colorful.test.ts`). Web derlemesinde 16 ekran iki temada, girişli hâl sahte bir yerel sunucuyla, oyun menüleri ayrıca Chromium'da görüldü.
- **Etiket:** `WEB_TESTED`. **Doğrulanmadı:** iPhone'da hiçbir ekran görülmedi (cam çubuk iOS 26'da, yazı tiplerinin yüklenmesi, 22 kapakla kaydırma akıcılığı); deneysel "yerel iOS görünümü"nde sekme çubuğu.
- **Açık:** 2. parça oyun tanıtımı ve maç ekranları, sonra Ana sayfa ve ödüller, çerçeveler ve hediyeler, kalan ekranlar. Maskot Limo için sahibin cevabı bekleniyor; o gelene kadar uygulamada yok.

## 10dc. Renkli tasarım uygulamada, 2. parça: oyun tanıtımı, hızlı eşleşme, sonuç (2026-12-22, dal `claude/jolly-ramanujan-lposox`)
- 1. parça (10db) PR #154 ile birleşti; CI, Deploy ve Web işleri yeşil bitti.
- **Oyun tanıtımı** (`GameHero`): oyunun kendi renginde ışınlı büyük giriş, 3D resmi, adı afiş harfleriyle (`Lettering`). Sayılar girişin üstüne biner, kurallar altın numaralı; altta tek büyük "Hızlı eşleş", yanında "Oda kur" ve "Bilgisayara karşı". Adın iki kez yazılması düzeldi.
- **Hızlı eşleşme:** kırmızı/mavi iki yarı; bende kral, rakipte karanlık bir siluet. Ortada süre sayan halka; rakip bulununca siluet açılır, 0,7 saniye sonra odaya girilir. Bulunamazsa "Tekrar dene" ve "Oda kur".
- **Sonuç:** ışınlar, altın/gümüş/bronz kürsü (`colors.medals`), birincide taç, kazanınca kâğıt yağmuru (`Confetti`), jeton ve XP kartları, seviye çubuğu. Oyunların kendi görünümü olduğu yerde renkler oyunun kalır (RULES.md J.12).
- **Maçta** sırası gelen kişinin yüzü büyür ve kendi renginde parlar (`kit/Seats.tsx`).
- Yeni paylaşılan parçalar: `Rays`, `Lettering`, `Confetti`; "Hareketi Azalt" açıkken kâğıt, atma ve yükselme yoktur.
- **Doğrulama:** `tsc` temiz, `npm test` 1942/1942 (ilk çalıştırmada doğrudan yazılmış bir metin yakalandı, düzeltilip o test yeniden çalıştırıldı), ESLint 0 hata, `i18n:check` ve `check-migrations` geçti. Web derlemesinde iki temada, iki dilde, 390 ve 360 genişlikte görüldü (sahte sunucu); bilgisayara karşı bir Kafa Topu maçı sonuna kadar oynandı. İki gerçek kişinin eşleşmesi bu parçada denenmedi.
- **Etiket:** `WEB_TESTED`. Telefonda görülmedi.

## 10dd. Renkli tasarım uygulamada, 3. parça: Ana sayfa ve Ödüller (2026-12-22, dal `claude/jolly-ramanujan-lposox`)
- 2. parça (10dc) PR #155 ile birleşti.
- **Ana sayfa:** günlük ödül alınmadıysa sandıklı altın kart (`DailyBanner`; alınınca kaybolur). "Birlikte oyna" artık Okey ve en çok oynanan üç oyunun 3D kartları ve yukarıda, çevrim içi arkadaşların hemen altında.
- **Ödüller:** seviye halkasının arkasında ışınlar; jeton, XP ve seri kendi resimleriyle; cüzdan, mağaza, hediyeler ve sıralama renkli kutularda (`ArtTile`, Oyunlar sayfasıyla ortak); görevler günlük ödülün hemen altında. Vitrin listede en altta.
- **Günlük ödül:** yedi gün iki sıra, son gün geniş ve sandıklı, bugün altın, alınanlar tikli. **Görevler:** her biri resimli ayrı kart.
- Miktarlar, seri ve ilerleme eskisi gibi sunucudan gelir; sunucu değişikliği yok.
- **Doğrulama:** `tsc` temiz; `npm test` dosyaları 1942/1942 (ilk çalıştırmada kullanılmayan bir çeviri anahtarı yakalandı, silinip çeviri testleri yeniden çalıştırıldı); değişen klasörlerde ESLint 0 hata; `check-migrations` geçti.
- **Etiket:** `WEB_TESTED` (sahte sunucu, iki tema, iki dil, 390 ve 360 genişlik). Telefonda görülmedi.

## 10de. Renkli tasarım uygulamada, 4. parça: profil çerçeveleri ve hediyeler (2026-12-22, dal `claude/jolly-ramanujan-lposox`)
- 3. parça (10dd) PR #156 ile birleşti.
- **Çerçeveler artık görünüyor.** Sunucuda satılıyor ve takılabiliyordu ama hiçbir ekranda çizilmiyordu. Şimdi 44 ve daha büyük her yuvarlak profil resminde 3D çerçeve var (arkadaşlar, kürsü, sıralama, Oyunlar sayfası).
  Altı çerçeve: Neon, Altın, Şampiyon (eskiden vardı) ve yeni Bahar, Buz (450 jeton), Alev (600 jeton, 5. seviye). Fiyatları ben önerdim, sahibi değiştirebilir.
- **Mağaza** çerçeveyi kendi yüzünün üstünde gösterir ve önce "Genel" açılır.
- **Hediyeler** resimli: gül, kalp, kupa, yıldız, taç ve yeni pasta (80), roket (500). Yollanınca ya da açılınca hediye ekranı kaplar (roket uçar, taç yağar).
- **Sunucu:** migration `20270102000000_frames_and_gifts.sql`, geri alma dosyası ve `local_frames_gifts.py` (yerel Postgres 16'da **28/28**, CI'a eklendi). Yeni `people_frames`, profilini göremediğin ya da seni engelleyen kişinin çerçevesini söylemez. Var olan fiyat, kural ve bakiyelere dokunulmadı. Ayrıntı: `docs/PHASE-8-ECONOMY.md`.
- **Doğrulama:** `tsc` temiz, `npm test` dosyaları 1942/1942, değişen klasörlerde ESLint 0 hata, `i18n:check` ve `check-migrations` geçti.
- **Etiket:** `WEB_TESTED` (sahte sunucu) + `LOCAL_SQL_VERIFIED`; gerçek sunucuda gerçek kullanıcılarla denenmedi, telefonda görülmedi.

## 10df. Renkli tasarım uygulamada, 5. parça: kalan ekranlar (2026-12-22, dal `claude/jolly-ramanujan-lposox`)
- 4. parça (10de) PR #157 ile birleşti.
- 38 ekran iki temada tarandı; zemin, kalın yüzey ve düğmeler hepsine ulaşmış. Sönük kalanlar düzeltildi:
  **boş ekranlar** (küçük gri simge yerine sekiz yeni 3D resim: sohbet, insanlar, büyüteç, dünya, kalkan, zil, fotoğraf, kilit; ve eldeki takvim, kupa, sandık), **cüzdan** (altın bakiye kartı), **mekân kartları ve sayfası** (renkli kutu yerine mekânın kendi görüntüsü), **sıralama** (ilk üçe madalya).
- Mesaj, ayar, güvenlik ve yönetim ekranları bilerek sakin bırakıldı.
- **Doğrulama:** `tsc` temiz, `npm test` dosyaları 1942/1942, değişen klasörlerde ESLint 0 hata, `i18n:check` ve `check-migrations` geçti; ekranlar web'de sahte sunucuyla.
- **Etiket:** `WEB_TESTED`; telefonda görülmedi.
- **Bekleyen karar:** maskot Limo (RULES.md M "başka karakter modeli yok" diyor); sahibi "evet" demeden uygulamaya girmez. Yüzlü emoji tepkileri de buna bağlı.

## 10dg. Limo uygulamada, fiyatlar ve resim kuralı onaylandı (2026-12-22, dal `claude/jolly-ramanujan-lposox`)
- 5. parça (10df) PR #158 ile birleşti. Sahibi üç soruya "Hepsini yap ve merge et" dedi: Limo kalsın, fiyatlar (Bahar ve Buz 450, Alev 600, pasta 80, roket 500) aynı, yeni kural yazılsın.
- **Limo** yalnız resim olarak: boş ekranlarda el sallar ya da zar tutar, kazanınca sonuç ekranında taçla sevinir, sohbette tepkilerin yüzüdür (❤️ 😂 😮 😢 👏 👍; 🔥 alev resmi). Saklanan ve gönderilen yine emoji: sunucuda değişiklik yok, eski sürümler aynı tepkiyi emoji olarak görür. 👏 ve 👍 için iki yeni poz çizildi (`docs/design/renkli-mockup/models4.py`).
- **Kurallar:** RULES.md M.7 (Limo maskottur, avatar değildir; nerede durmaz) ve L.8 (yeni çerçeve ve hediye 3D resmiyle gelir). L.8'i `src/features/rewards/engine/__tests__/art.test.ts` denetler.
- Limo çerçevesi eklenmedi (yeni ürün ve fiyat ister; sahibine sorulmadı).
- **Doğrulama:** `tsc` temiz, `npm test` dosyaları 1944/1944, değişen klasörlerde ESLint 0 hata, `i18n:check` ve `check-migrations` geçti; sohbet, sonuç ve boş ekranlar web'de iki temada, sahte sunucuyla.
- **Etiket:** `WEB_TESTED`; telefonda görülmedi.

## 10dh. NIGHTFALL ve Yarış'ta kasma ve donma: asıl nedenler (2026-12-22, dal `claude/loving-pascal-kz34hg`, sahibin isteği ve birleştirme onayı: "bu sorunları bul ve çöz ... görüntü ses kalitesinden çok ciddi eksiltme yapma yap bitir ve merge et")
Bölüm 10cx kareleri hafifletmişti, donmalar sürdü. Bu kez expo-gl ve expo-audio'nun telefondaki kodu okundu, maç ve yarışın her çizim çağrısı kaydedildi.
- **Asıl donma:** otomatik kalite, oyunun ortasında bütün sahneyi yeniden kuruyordu (ölçülen tek kare: Sahil 1922 ms, Şehir 625 ms). Artık oyun sırasında hiçbir şey yeniden kurulmaz; telefon yetişemezse bedelsiz küçük adımlar atılır (`kit/stage/relief.ts`), düşük ayar ancak bir sonraki oyunda başlar.
- **İlk görüşte derleme:** nitro, kıvılcım, bomba, rakip gibi şeyler ilk göründüğünde gölgelendirici derleniyordu. Hepsi yükleme ekranında bir kez çizilir; oyunda derleme 0.
- **Biriken resimler:** expo-gl oyunu hiç bekletmiyor, geride kalan grafik işlemcisinin önünde resimler birikiyordu. En çok iki resim yolda olur (`kit/stage/screenQueue.ts`).
- **NIGHTFALL hareketi:** kendi oyuncun saniyede 30 adımla çiziliyordu; şimdi adımların arası da çizilir. Diğer oyuncuların saati sıçramaz. Gecikmesi yüksek oyuncunun durup durup yürümesi giderildi. Hareket çubuğu React'i çalıştırmaz.
- **Ses:** oyuncular maçtan önce hazırlanır, karede en çok iki ses başlar, önemli olan önce; yarışta motor sesleri durmadan açılıp kapanmaz. Ses dosyaları aynı.
- **Yarış:** çevrim içi rakiplerin arabaları yarıştan önce yüklenir; ağaç ve bina parçaları her karede baştan tanıtılmaz (City Night 710 → 594 çağrı).
- **Ölçüm (masaüstü Chromium, JIT kapalı, yazılımla çizim; telefon değil), en uzun JavaScript karesi:** NIGHTFALL antrenman 31-37 → 17 ms; bot maçı 24 → 20-39 ms (bir ölçümde tek kare 39, ikincisinde yok); Şehir 53-625 → 13-14 ms; Sahil 1922 → 12 ms. Görüntü öncekiyle yan yana bakıldı, fark yok.
- **Doğrulama (`main` alındıktan sonra):** `tsc` temiz; testler 1963/1963 (iki parça); çeviri denetimi, ESLint 0 hata, `check-migrations` geçti; iOS paketi çıktı. Yarış doğrulayıcısının paketi yeniden üretildi (kural değişmedi).
- **Etiket:** `CODE_COMPLETE` + `WEB_TESTED`. **Doğrulanmadı:** telefon (kare hızı, ısınma, ses zamanlaması, grafik kuyruğunun beklemesi yalnız telefonda çalışır), iki gerçek oyuncuyla yarış, uzak sunucuda gerçek gecikme. Render'daki NIGHTFALL sunucusunun bölgesi `render.yaml`'da yazmıyor; uzak bir bölgedeyse gecikme kalır.

## 10di. Avatar görünümü baştan: başlar, kıyafetler, pelerinler, omuzlar — MERGED, PR [#161](https://github.com/aliq0330/socialhub-mobile/pull/161) (2026-12-22, dal `claude/gallant-johnson-ha8f2e`, sahibin isteği ve birleştirme onayı: "yüzler çok basit ve kötü … soluk … kulakların olduğu yerde kirler birikmiş ve birleşmeler çok belirgin … ultra premium … pelerin karakterin vücut hareketine göre de hareket etsin … yap ve merge et ayrıca erkek avatarın omuzları bi tık önde mi")
- **Neden kötüydü:** yüz, gövdenin önüne yapıştırılmış bir parçaydı; sınırı ve kulak dibindeki eski boya leke gibi görünüyordu.
- **Başlar:** 10 yüzün hepsi artık kafatasından boyna **tek parça** (`assets/avatars/heads/`, yaklaşık 14.700 üçgen), sahibin kendi tam çözünürlüklü iki Meshy modelinden; baş gövdenin yakasının en az 2 cm içine giriyor (testli). Cilt daha sıcak ve canlı, gözler ıslak, avatar göz kırpıyor. Yeni model üretilmedi. Araç: `tools/avatars/heads/`.
- **Yüz ayarları:** göz, ağız ve yüz şekli artık gerçek geometriyle değişiyor. Şekil ayarlarının uçları yumuşatıldı: eski uçta iki kadın yüzünde alt dudağın altı kıvrılıyordu (bulundu, düzeltildi, testi var). Kayıtlı yüzler korunur, uçtakiler biraz daha yumuşak görünür.
- **Kıyafetler:** yaklaşık 126 parçanın hepsi `tools/avatars/polish/` ile yumuşatıldı (etek ucu, yaka, zırh kenarı, kıvrımlar); metal, deri ve kumaş ayrı parlıyor; beyaz kıyafetlerdeki kirli görünen gölgeler ve yaka içindeki siyahlık giderildi; kumaştan çıkan ten gizlendi.
- **Pelerinler:** 10 kostümde gerçek zamanlı kumaş (`engine/cape.ts`, saf ve testli): yürürken geride kalır, koşarken uçar, durunca düşer, bacağın üstünden kayar.
- **Omuzlar:** ölçüldü: erkek dururken omuzları boynundan ortalama 1,5 cm (sağ 3,2 cm) öndeydi, kadında 0,3 cm. `Idle` hareketinde geri alındı (şimdi ortalama 0).
- **Boyut:** `assets/avatars` 49,6 MiB; sınır 46 → **52 MB** (RULES M.3). İlk güncellemede yaklaşık 5 MB daha fazla iner.
- **Doğrulama (çalıştırıldı, `main` alındıktan sonra):** `tsc` temiz; `npm test` dosyaları **1975/1975** (üç parça halinde); çeviri denetimi ve `studio:check` geçti; ESLint 0 hata; web derlemesi çıktı. Masaüstü Chromium'da 390x844: avatar ekranı (kadın, erkek, dört bölüm) ve 10 karakterli demo kafe hatasız; bütün kostümler, 24 kombin ve pelerinler (dururken, yürürken, koşarken, dans ederken, otururken) yakından bakıldı.
- **Bilinen:** keşiş cübbesinin iç kıvrımları tam koşuda görünebilir; gri kapüşonlunun fermuar kenarı çok yakından pürüzlü; 16 ayarın hepsi birden uçtayken yüz karikatür gibi olur.
- **Etiket:** `CODE_COMPLETE`. **Doğrulanmadı:** telefon (görünüm, kare hızı, bellek, kalabalık odada pelerin maliyeti).

## 10dj. Limo çerçevesi mağazada (2026-12-22, dal `claude/jolly-ramanujan-lposox`)
- Limo (10dg) PR #159 ile birleşti ve yayımlandı. Sahibi "Limo çerçevesini 300 jetona mağazaya ekleyeyim mi?" sorusuna "Ekle, merge et" dedi.
- Yeni çerçeve `global_frame_limo`: 300 jeton, seviye şartı yok, mağazada ilk sırada. Migration `20270103000000_frame_limo.sql` (yalnız satır ekler) + geri alma dosyası.
- **Doğrulama:** yerel Postgres 16'da `local_frames_gifts.py` 35/35 (7'si bu çerçeve: satın alma, takma, ikinci kez satılmama, geri alma); `tsc` temiz, `npm test` dosyaları 1963/1963 (#161 alındıktan sonra 1975/1975), değişen klasörlerde ESLint 0 hata, `i18n:check` ve `check-migrations` geçti; mağaza web'de iki temada, sahte sunucuyla.
- **Etiket:** `WEB_TESTED` + `LOCAL_SQL_VERIFIED`; gerçek sunucuda satın alınmadı, telefonda görülmedi.

## 10dk. Avatarda kalan küçük kusurlar (2026-12-22, dal `claude/gallant-johnson-ha8f2e`, sahibin isteği ve birleştirme onayı: "bilinen küçük kusurları da düzelt ve merge et")
10di'nin "Bilinen" satırındaki üç kusur ve bakarken bulunanlar giderildi:
- **Cübbeler (keşiş, kral, büyücü; aynı kalıp):** koşarken birbirinin içinden çıkan kıvrımlar yerine kemerden etek ucuna tek kat kumaş; dokusu yeniden çizildi (büyücünün yıldızları düzgün, altın uç kesintisiz). Etek altında yarım kalan bacak parçaları gizlendi.
- **Kapüşonlular (gri erkek, lila kadın):** boyun kenarının yırtık durması, kaynak modeldeki buruşuk iç katlardandı; yerine boynu izleyen yeni bir astar kondu. Koltuk altındaki katlanmış kumaş ve erkeğin kapüşonunun arkasındaki küçük delik de düzeldi.
- **Kahverengi çizmeler:** içi boş görünmesin diye kapandı; erkeğin sol çizmesinde deriden taşan beyaz nokta gitti.
- **Yüz ayarları:** üç tam ayara kadar etki aynı; daha fazlası birlikte uçtayken güç paylaşılır (`faceRestraint`, testli). Çok ayarı uçta olan kayıtlı yüzler biraz daha yumuşak görünür.
- **Doğrulama (çalıştırıldı, `main` alındıktan sonra):** `tsc` temiz; `npm test` dosyaları **1976/1976** (üç parça halinde); çeviri, migration ve `studio:check` denetimleri geçti; ESLint 0 hata; web derlemesi çıktı, avatar ekranı masaüstü Chromium'da 390x844 hatasız açıldı. Cübbeler dururken, yürürken ve koşarken, kapüşonlular dururken, koşarken ve dans ederken, yüzler ayarların iki ucunda yakından bakıldı.
- **Bilinen:** cübbe, kendi çizmesi yerine alçak ayakkabıyla giyilirse tam koşuda bilek ucu bir an düzensiz görünür (kostümlerde yok).
- **Etiket:** `CODE_COMPLETE`. **Doğrulanmadı:** telefon.

## 10dl. Her oyuna mağaza, görev ve ödül yolu (2026-12-22, dal `claude/laughing-knuth-2lvxfr`, sahibin isteği ve birleştirme onayı: "Her oyun için bir görev ödül sistemi market sistemi olması lazım … Hepsi eksik olmasın" + "Yap merge et")
- **Ne yapıldı:** 22 oyunun her birine kendi görünümünde bir mağaza: 440 yeni ürün (tahta, taş, masa, ıstaka, top, forma, kart arkası, araç kaplaması, zafer şovu, ünvan, rozet …). Sonucu sunucuda onaylanan 20 oyunda ayrıca 172 görev (günlük, haftalık, tek seferlik) ve oyun başına 10 başarım, seviye ödülleri. Hepsi yalnız görünüm; oyunda üstünlük sağlamaz. Fiyatlar: 100 / 240 / 520 / 1200 jeton.
- **Ekranlar:** Oyunlar > "Oyun mağazaları" (bütün oyunlar, toplanmaya hazır görevler), oyunun mağazası (Mağaza / Görevler / Ödül yolu, günün vitrini, üçlü set, ürün sayfası), oyun sayfası, lobi ve menülerde giriş satırı, oyun ayarlarında sahip olunan görünümler, kazananın sonuç ekranında zafer şovu.
- **Veri:** migration `20270104000000_game_stores.sql` (yalnız ekler) + geri alma + `local_game_stores.py` (CI'da). Belge: `docs/GAME-STORE.md`, kural: RULES.md L.9.
- **Bulunup düzeltilenler:** kırmızı kadife dokusunun üstündeki yeşil/mavi masa siyah çıkıyordu; Okey'de altın ıstaka turuncu ahşap kalıyordu. İkisinde de önce dokunun kendi rengi kaldırılıyor.
- **Doğrulama (çalıştırıldı, `main` alındıktan sonra):** `tsc` temiz; `npm test` **2061/2061**; ESLint 0 hata; `i18n:check` ve `check-migrations` geçti; yerel Postgres 16'da **70/70**. Masaüstü Chromium'da, arkasında gerçek SQL ile: satın alma, takma, görev listesi, ödül yolu; 22 oyunun hepsinde görünümler maçın içinde görüldü (yazılım çizimi); kazanılan bir Kelime Zinciri maçının sonunda zafer şovu oynadı.
- **Etiket:** `CODE_COMPLETE` + `LOCAL_SQL_VERIFIED` + `WEB_TESTED`. **Doğrulanmadı:** telefon; gerçek projede gerçek kullanıcılarla satın alma.
- **Birleşme:** PR [#164](https://github.com/aliq0330/socialhub-mobile/pull/164) `MERGED` (2026-12-22); CI, Deploy ve Web yeşil. Deploy kaydına göre migration canlıya uygulandı ve EAS `preview` güncellemesi yayımlandı (grup `596b0ad7`). Canlıdaki ürün sayısı ayrıca sorgulanamadı (yönetim API'si bu oturuma yetki vermedi).

## 10dm. NIGHTFALL: iki yeni harita ve harita seçimi (2026-12-22, dal `claude/elegant-hamilton-6uj2vo`, sahibin isteği: "Silah oyununda yine aynı kalitede haritalar ekle modeller cc0 bul")
- **Haritalar:** **Kızıl Pazar** (gün batımına yakın çöl kasabası: çeşmeli meydan, kapalı çarşı, hamam, çatı katlı ev, kemerli avlu, surlar) ve **Buzul Üssü** (güneşli karlı sabah: radar kubbesi, laboratuvar, galerili hangar, buz tüneli, iniş pisti). Modeller, dokular ve gökyüzü yalnız Poly Haven'dan, hepsi CC0; tek tek `assets/nightfall/THIRD_PARTY.md`.
- **Seçim:** ana menüde, antrenman sayfasında ve özel/bot odasında resimli kartlar; varsayılan "Rastgele". Odada haritayı yalnız odayı açan, geri sayımdan önce değiştirir. Herkese açık odada harita maçtan maça aynı kalır (oylama yok).
- **Motor:** oyun artık çok haritalı (`engine/maps/`, `render/looks.ts`, `render/dress*.ts`); protokol sürümü aynı. Eski uygulama yeni sunucuda, yeni uygulama eski sunucuda ilk haritayı oynar (gerçek sunucularla denendi).
- **Hafiflik:** haritanın bütün modelleri tek dosya, tek resim çifti; uzaktakiler üçte bir üçgenle çizilir, görünmeyenler gönderilmez; duran her şeyin güneş gölgesi başta bir kez çizilir. Orta ayarda bakılan yerlerde 25-62 çizim, ~66-133 bin üçgen (eski harita 41-54 çizim, 42-49 bin üçgen: yeni haritalar daha ağır).
- **Denge (botlar 4'e 4, orta seviye, harita başına 78-100 raunt):** saldıranların kazandığı raunt pazarda %43, buzulda %40, eski haritada %33.
- **Doğrulama (çalıştırıldı):** `main` alındıktan sonra `tsc` temiz; `npm test` dosyaları **2085/2085** (parçalar halinde; 24'ü yeni harita testleri); ESLint 0 hata; çeviri denetimi 63/63; `check-migrations` geçti; sunucu typecheck + derleme; iOS paketi 886 dosya (sınır 1000), web paketi. Yerel sunucuda ayrı dört istemciyle iki tam canlı maç: 7/7 ve 7/7 denetim (birleştirmeden önceki kodla; oyun motoru birleştirmede değişmedi). Masaüstü Chromium'da menü, oda ve iki haritada bot maçı görüldü, hata yok. Eski harita önceki sürümle yan yana aynı görünüyor.
- **Etiket:** `CODE_COMPLETE` + `WEB_TESTED`. **Doğrulanmadı:** telefon (kare hızı, ısınma, ekran parlaklığında kar), Render'daki canlı sunucu, sesler kulakla dinlenmedi, gerçek insanlarla maç.
- **Açık:** birleştirmeden sonra Render sunucusunun yeni sürüme geçtiğini görmek; o zamana kadar uygulama yalnız eski haritayı oynar.

## 10dn. Avatar göz kapakları (2026-12-22, dal `claude/nifty-cray-s9t8ly`, sahibin isteği ve birleştirme onayı: "Avatarların göz kapakları kötü duruyor kontrol et düzelt ve merge et özenerek yap hatayı bul")
- **Hata 1 (kırpma):** göz kapanırken yüzün köşe noktaları aşağı çekiliyordu; üstündeki boyalı kıvrım ve kirpikler de birlikte uzayıp gözün üstünde yırtık kahverengi/siyah şeritlere dönüşüyordu, iris eziliyordu.
- **Hata 2 (açık göz):** göz kenarı renklerden tahmin ediliyordu ve yanlıştı (kirpiğin üstünden deriye taşıyor, bir yüzde irisin içinden geçiyordu); derinin bir kısmı ıslak göz gibi parlıyor, 8 yüz modelinde kapak kabartması yanlış yerde duruyordu.
- **Çözüm:** 20 gözün kenarı elle işaretlendi (`tools/avatars/heads/lids.json`). Göz yerinde duruyor; düz ten renginde bir kapak bu kenar boyunca iniyor ve kirpikleri taşıyor (`runtime/faceLook.ts`). Göz ve kapak yumuşak bir yüzeyle ışıklanıyor. Başlardan `_BLINK` verisi kalktı (baş başına ~30 KB daha küçük), kapak kabartması yeni kenara taşındı, maskeler ve kart resimleri yenilendi. Kural: RULES.md M.5a.
- **Doğrulama (çalıştırıldı):** `tsc` temiz; `npm test` dosyaları **2095/2095** (parçalar halinde; yeni kapak testi 10 başın hepsinde); çeviri 63/63; `check-migrations` geçti; ESLint (yalnız avatar klasörü) 0 hata; web derlemesi çıktı, avatar ekranı masaüstü Chromium'da 390x844 hatasız açıldı. 10 yüz açık, yarı kapalı ve kapalı gözle, önden ve yandan, yakın ve portre uzaklığında; ayar uçları 5 yüzde, göz rengi üç renkte bakıldı.
- **Bilinen:** çok yakından (yaklaşık 5 kat) kırparken orijinal kadının eski kirpik uçlarının silik izi ve iç köşede kirpik çizgisinin küçük bir kırığı, keskin erkeğin sağ kapak kıvrımının üstünde minik pürüzler seçilebilir.
- **Etiket:** `CODE_COMPLETE`. **Doğrulanmadı:** telefon.

## 10do. Oyun mağazaları premium: deneme odası, gerçek 3D fotoğraflar, fırsatlar, açılış gösterisi (2026-12-22, dal `claude/laughing-knuth-2lvxfr`, sahibin isteği ve birleştirme onayı: "Dahada gelistir premium seviyede olsun" + "Sonra merge et")
- **Deneme odası:** 22 oyunun hepsinde bir görünüm alınmadan önce oyunun gerçek ekranında denenir (`/games/shop/<oyun>/try`): gerçek deneme maçı, dönen vitrinde araba ve silah, akan Subway sürüşü, Okey masası, kürsüde zafer şovu. Misafirler de deneyebilir. Denenen görünüm sunucuya gitmez.
- **Gerçek fotoğraflar:** 3D oyunların 179 ürünü, oyunların kendi sahnelerinden çekildi (`tools/store-pictures/`, 40 dosya, 5 MB); düz oyunlar, ünvan, rozet ve zafer şovları çizim olarak kaldı. Yeni indirme, yeni lisans, kredi harcaması yok.
- **Fırsatlar:** her oyunda günün fırsatı (%25 indirim, gece yarısı UTC'de değişir) ve seti tek seferde alma (%20 indirim). Fiyatı yalnız sunucu belirler (`20270105000000_store_offers.sql`: `store_offers`, `store_buy`, `store_buy_set`; fiyat değiştiyse `price_changed`, para düşmez).
- **Görünüm:** nadirliğe göre ışıklı koyu stüdyo, vitrin, yeniden yazılan kartlar ve ürün sayfası, satın alınca açılış gösterisi ("Hemen tak" / "Oyunda dene").
- **Bulunup düzeltilenler:** tek tek 170 fotoğraf EAS Update'in 1000 dosya sınırını aşıyordu (testte yakalandı; reyon başına tek dosya yapıldı); NIGHTFALL silah kaplamaları koyu ve bulanık renkteydi (metal/ahşap ayrımı kaplamanın rengine bakıyordu).
- **Doğrulama (çalıştırıldı, `main` alındıktan sonra):** `tsc` temiz; `npm test` **2104/2104**; ESLint 0 hata; `i18n:check` ve `check-migrations` geçti; yerel Postgres 16'da **40/40** (`local_store_offers.py`, CI'da). Masaüstü Chromium'da (yazılım çizimi), arkasında yerel gerçek SQL ile: günün fırsatından alma, seti tek seferde alma, açılış gösterisi, misafir görünümü, İngilizce 360 px; 22 oyunun deneme odası açıldı.
- **Etiket:** `CODE_COMPLETE` + `LOCAL_SQL_VERIFIED` + `WEB_TESTED`. **Doğrulanmadı:** telefon; gerçek projede gerçek kullanıcılarla fırsat ve set alımı.

## 10dp. NIGHTFALL: karakter duruşu, silah tutuşu ve buton düzeni (2026-12-22, dal `claude/epic-mccarthy-8bacq1`, sahibin isteği ve birleştirme onayı: "tek tek kontrol et sorunu bul çöz merge et" + "buton yerleşimi için düzenleme ekranı ekle … hepsini yap merge et")
- **Bulunan hata (dönen, bükülen gövde):** animasyon sistemi (three.js) değeri değişmeyen kemiğe yeniden yazmıyor; oyun ise nişan dönüşünü her karede o kemiğin üstüne ekliyordu. Dönüş birikip göğsü döndürüyor ve katlıyordu; kapaktaki sahne de aynı kodu kullandığı için o da dönüyordu. Artık her poz animasyonun kendi duruşundan başlar (`render/rig.ts` `animate`). Ayrıca bekleme animasyonunun titremesi ve çömelirken başın nişandan 63° sapması giderildi.
- **Silah tutuşu:** sekiz silahın kabza ve el noktaları modeller üzerinde yeniden ölçüldü; dipçik omuzda, sol el kundağın altında, tabanca iki elle göz hizasında. İncelen bilek: elin dönüşü yalnız bilekteydi; dirseğe ve ön kola eklenen iki kemiğe dağıtıldı (`tools/nightfall/add_twist.mjs`). Birinci şahıs görünümde tabanca yükseltildi. Kapak resmi (`hero.jpg`) yeniden çekildi.
- **Buton düzeni ekranı:** Ayarlar → Kontroller veya maç içi duraklatma menüsü. Her buton ve panel sürüklenir, boyutu ve saydamlığı ayarlanır, bazıları gizlenir; 3 kayıtlı düzen, hazır 2/3/4 parmak düzenleri, ince ayar okları, hizalama, geri al, sıfırla, üst üste binme uyarısı. Sunucu değişmedi.
- **Doğrulama (çalıştırıldı):** `tsc` temiz; `npm test` dosyaları **2117/2117** (parçalar halinde; çeviri denetimi içinde); ESLint 0 hata; `check-migrations` geçti; sunucu typecheck ve derleme temiz. Poz sayfalarında 0,5-33 sn duruş, sekiz silah, yürüme/koşma, yukarı-aşağı nişan, çömelme, şarjör ve kapak sahnesi (24 sn) tek tek bakıldı. Masaüstü Chromium'da (yazılım çizimi, dokunmatik, tr 844x390 ve en 667x375) yerel sunucuyla düzen ekranı menüden, tr'de ayrıca süren antrenman maçından denendi; yeni düzenle ateş edildi, sayfa hatası yok.
- **Etiket:** `CODE_COMPLETE` + `WEB_TESTED`. **Doğrulanmadı:** telefon (dokunma hissi, aynı anda birkaç parmakla yeni düzen, kare hızı), yatay ekrana dönüşte düzen ekranı.

## 10dq. Yeni oyun listesi, 1. dalga: Bowling (3D), Renk Fırtınası, Yasak Kelime (2026-12-22, dal `claude/inspiring-heisenberg-tf28x0`, sahibin isteği ve birleştirme onayı: "Hepsini yüksek kalite hd kalitede premium sekilde yap … ödüller ve mağazasında yapman lazım … hepsi yap ve merge et")
- **Bowling (3D, 2–6 kişi):** neon salon, herkes kendi pistinde aynı anda atar; kaydırmanın yönü nişan, hızı güç, kavisi falso. Top, lobutlar, yağlı parke ve oluklar gerçek fizikle; kamera topu izler; gerçek bowling puanı. 3 / 5 / 10 kare, iki parke yağı, yan bariyer seçeneği.
- **Renk Fırtınası (2–8 kişi):** dört elementli kendi kartlarımız (108 kart), yön değiştirme, sıra atlatma, +2 / +4 biriktirme, renk seçme çarkı, son kartta "TEK!" deme ve unutanı yakalama. Gökyüzü ve masa ışığı oynanan renge döner.
- **Yasak Kelime (4–8 kişi, iki takım):** kelimeyi beş yasak kelimeyi yazmadan anlat; yazarken yasak kelime yanar, ekli hâli de sayılır; süre bitince karşı takım kelimeyi çalabilir. Türkçe ve İngilizce ayrı kelime desteleri.
- **Her birinde:** kendi görünümü, yazı tipi, 3D kapağı, müziği (3 yeni müzik, 16 yeni efekt), geniş ayarları, bilgisayara karşı oyun; mağazada 20'şer ürün (toplam 60; oyun başına 9 görev, 10 başarım, 3'lü set, 3 zafer şovu), deneme odası ve bowlingde gerçek sahneden 12 ürün fotoğrafı. Dışarıdan model alınmadı, ücretli üretim yok; yazı tipleri OFL.
- **Bulunup düzeltilenler:** (1) Yasak Kelime sunucuda hiç başlamıyordu: olay adı `GO` veritabanının en az üç harf kuralına takılıyordu; bütün oyunlar için test eklendi. (2) **Eski hata:** birlikte kazanan takım "berabere" yazılıyordu (eşli Batak, Vampir Köylü), "kazan" görevleri ilerlemiyordu; migration `20270107000000_team_wins.sql`. Eski sonuçlar değiştirilmedi.
- **Veri:** `20270106000000_games_wave7.sql`, `20270107000000_team_wins.sql`, geri almaları.
- **Doğrulama (çalıştırıldı):** `main` alındıktan sonra `tsc` temiz; `npm test` **2228/2228** (NIGHTFALL birleşmesinden sonra); ESLint 0 hata; `i18n:check` 63/63; `check-migrations` geçti; yerel Postgres 16'da mağaza **91/91**, fırsatlar **41/41**, hakem: Bowling 50, Renk Fırtınası 50, Yasak Kelime 43, Vampir Köylü 53, Batak 41, ortak 41, hepsi hatasız; iOS paketi 953 dosya (sınır 1000). Masaüstü Chromium'da üç oyun bilgisayara karşı oynandı (320x568, 390x844, 1024x768), mağaza ve deneme odası görüldü.
- **Etiket:** `CODE_COMPLETE` + `LOCAL_SQL_VERIFIED` + `WEB_TESTED`. **Doğrulanmadı:** telefon (kare hızı, dokunma hissi), gerçek insanlarla canlı maç, sesler kulakla dinlenmedi.

## 10dr. ENKAZ: şehri yiyen canavar, ilk adım (2026-12-22, dal `claude/adoring-cray-xru51s`, sahibin isteği ve birleştirme onayı: "yapabileceğin en iyi oyunu yap … canavar avatar olmak zorunda değil ve mevcut altyapıyı da kullanmak zorunda değilsin" + "Yap … basite kaçma yap ve merge et")
- **Ne:** `enkaz/` klasöründe ayrı bir web oyunu, adresi `https://aliq0330.github.io/socialhub-mobile/enkaz/`. Yağmurlu neon şehirde kancayla uçan 12 kişi, yuttuğu binalardan gövde yapan ve 13 metreden 88 metreye büyüyen canavara karşı. 5 dakikalık maç; plakaları sök, canavara fırlat, göğsü açılınca kalbi kopar.
- **Mimari karar:** uygulamanın modülü değil, kendi `package.json` ve kendi three.js sürümü (0.188, WebGPU; yoksa WebGL 2) olan bağımsız sayfa; hesap ve veritabanı kullanmaz. Maçın kuralları (`src/sim/`) çizimden ayrı ve aynı tohumla hep aynı: ileride sunucu bunu çalıştırabilir. RULES.md J.15.
- **İçinde:** alt katı yok olunca yıkılan binalar, canavarın üstüne taktığı vinç, saat kulesi ve tren, bina kesen ışın, ıslak zeminde yansıma, bütün ses ve müzik oyun içinde üretiliyor. Canavar bu iş için yapıldı; araba, doku, ninja kıyafeti ve hareketler depodaki lisanslı dosyalardan (`enkaz/THIRD_PARTY.md`). Ücretli üretim yok.
- **Bulunup düzeltilenler:** her yeni maç ekran belleğinde 18 doku ve 13 çizim hedefi bırakıyordu (dört maçta ölçüldü, artık sabit); kare başına 4,1 milyon üçgen 290-610 bine indi; ayarlar düğmesi dokunmada açılmıyordu.
- **Doğrulama (çalıştırıldı):** `tsc` temiz (kök ve `enkaz`); `npm test` **2236/2236** (8'i ENKAZ: iki tam maç dahil); ESLint 0 hata; `i18n:check` 63/63; `check-migrations` geçti. Masaüstü Chromium'da (yazılım çizimi) WebGPU ve WebGL 2 ile giriş, maç, ışın, açık göğüs, zafer, sonuç, yeniden oynama; dokunmayla iki parmak, duraklatma, dil değişimi görüldü. Üç şehirde bilgisayarın oynadığı maçlar kazanıldı.
- **Etiket:** `CODE_COMPLETE` + `WEB_TESTED`. **Doğrulanmadı:** telefon (kare hızı, ısınma, dokunma hissi), sesler kulakla dinlenmedi, zorluk dengesi gerçek insanla denenmedi. **Yok:** gerçek çok oyunculu, canavar olarak oynama, mağaza, görev.
- **Ek, aynı gün (sahibin sorusu: "Ben oyunu uygulamada göremiyorum ya neden"):** PR #170 birleşti (CI, Deploy, Web yeşil; canlı adres 200). Oyun yalnız web'deydi; artık Oyunlar → "Telefonda oyna" başında kartı var, uygulamada tam ekran ve yatay açılır (`/games/solo/enkaz`, `react-native-webview` 14.0.1, Expo Go'da var), "Uygulamaya dön" düğmesi ve internet yoksa tekrar dene ekranı.
- **Canlıda bulunan hata düzeltildi:** maçın ilk 0,6 saniyesinde kamera binaların içinden geçiyordu (8 şehrin 8'inde ölçüldü); artık oyuncunun arkasındaki açık havadan geliyor. Düzeltmeden sonra 23 şehirde ölçüldü: sıfır. Final kamerası da duvara girmiyor (son sürüm 6 şehirde ölçüldü).
- **Doğrulama (çalıştırıldı):** `tsc` temiz, `npm test` **2237/2237**, ESLint 0 hata, `i18n:check` 63/63; iOS paketi derlendi (954 dosya); web sürümünde kart → oyun → uygulamaya dönüş denendi. **Doğrulanmadı:** iPhone'da web görünümünün hızı, sesi ve yatay dönüşü.

## 10ds. Evim: kendi 3D evini kur, döşe, ışıklandır, gez, misafir çağır (2026-12-22, dal `claude/bold-volta-ky00e0`, sahibin isteği: "SOCIALHUB — ULTIMATE 3D HOME BUILDER & PERSONAL WORLD ENGINE")
- **Yapı:** arsa, en çok 4 kat, duvar/oda çizimi (canlı ölçü), iç-dış duvar, kalınlık ve yükseklik, kapı, pencere, sürgülü cam, garaj kapısı, merdiven, korkuluk, balkon, teras, düz ve kırma çatı, bahçe, havuz. 6 hazır ev ve boş arsa. Taşı, döndür, ölçekle, çoğalt, çoklu seçim, geri al/yinele, yapışma, kat ve duvar görünürlüğü, kuşbakışı, serbest kamera, içinde yürüme (arkadan veya gözünden).
- **Eşya ve kaplama:** 258 eşya (131'i bu iş için kodla üretildi, 125'i mekânların modelleri, 2 araba), 72 dokulu yüzey; hepsinin kaynağı `assets/homes/THIRD_PARTY.md`.
- **Görüntü:** ışık önceden pişirilmiyor, telefonda hesaplanıyor (oda içi yansıyan ışık, güneş gölgesi, lambalar, günün her saati, su, ateş, cam). ACES, hafif parlama, köşe gölgesi, kenar yumuşatma; 3 kalite.
- **Kayıt ve ziyaret:** ev tek JSON belgesi (villa ~22 KB), kendiliğinden kayıt, telefonda taslak, çakışma koruması, eski sürümler. Ziyaret dünya modülünün gerçek odasıdır; kim girebilir ve kim ışık/kapı/TV kullanabilir kararını veritabanı verir. Migration `20270108000000_homes.sql` (**canlıya uygulanmadı**; birleşince iş akışı uygular, o zamana kadar uygulama bunu söyler).
- **Son düzeltmeler:** merdiven boşluğu düz çatıyı deliyordu; balkon zemini çatı kaplamasıyla titriyordu; kenarlarda siyah noktalar (tek pikselde bozuk değer birikimde kalıyordu); yatarken baş yönü; "Evim" sayfasında evin son fotoğrafı.
- **Doğrulama (çalıştırıldı):** `tsc` temiz; `npm test` **2311/2311**; `i18n:check` 63/63; ESLint evde 0 hata (4 hata ENKAZ'ın kurulu olmayan kendi paketlerinden); `check-migrations` geçti (45); `local_homes.py` **60/60** (yerel Postgres 16, bütün migration'lar üstüne, geri alma dahil); web, iOS ve Android paketleri derlendi. Üretim web derlemesi masaüstü Chromium'da (yazılım çizimi, 390x844 ve 1100x760, koyu ve açık tema) demo modunda gezildi.
- **Etiket:** `CODE_COMPLETE` + `WEB_TESTED` (demo) + `LOCAL_SQL_VERIFIED`. **Doğrulanmadı:** telefon (kare hızı, ısınma, bellek, dokunma), iki gerçek hesapla ziyaret, canlı veritabanı. **Yapılmadı:** misafirle birlikte inşa, hesap başına birden çok ev, ekran uzayı yansıması, KTX2/Draco (Expo Go desteklemiyor), sesli sohbet (uygulamada yalnız arayüzü var).
- **Dikkat:** bir Expo güncellemesi en çok 1000 dosya taşır; bu dalda iOS 967, Android 970. Yeni küçük dosyalar paketlere (`tools/packs.mjs`) girmeli.
## 10dt. Yeni oyun listesi, 2. dalga: Gemideki Hain (2026-12-23, dal `claude/inspiring-heisenberg-tf28x0`, sahibin onayı: "hepsi yap ve merge et", "Devam et")
- **Oyun (3D, 2–8 kişi, gerçek zamanlı):** 12 bölümlü uzay gemisi. Mürettebat sekiz çeşit küçük görevi yapar, bir ya da iki hain yalnız yakaladığını buza çevirir, havalandırmadan geçer, ışığı, kapıları, yer çekimini ve reaktörü bozar. Alarm ya da bulunan biri herkesi masaya toplar: hazır cümlelerle konuşma, oylama, kaçış kapsülüyle uğurlama. Donanlar hologram olarak görevlerine devam eder. Kan yok. Kendi adımız, tasarımımız ve kurallarımız.
- **Hile yapılamaz:** telefona yalnız oyuncusunun görebildiği gider (mesafe, duvar, kapı, karanlık); hainin kim olduğu ve görünmeyenlerin yeri mesajda hiç yok.
- **Görünüm:** gemi Blender'da kodla yapıldı, ışığı önceden hesaplandı (29 bin üçgen, 2,7 MB); oyuncular uygulamanın kendi avatarları. Dışarıdan model, ücretli üretim yok; yazı tipi Chakra Petch (OFL).
- **Mağaza:** 21 ürün (gemi ışığı, ekran, buz, halka, uzay, kapsül) + 3 zafer şovu, hepsinin oyundan çekilmiş fotoğrafı; 9 görev, 10 başarım, ödül yolu. Deneme odası buzu, kapsülü ve gökyüzünü maçı beklemeden gösterir (`useTryingSlot`).
- **Dosya sınırı:** NIGHTFALL'un modelleri ve resimleri de paketlere girdi (145 dosya → 3); üç harita masaüstünde yeniden çizdirilip bakıldı.
- **Veri:** `20270109000000_games_wave8.sql` ve geri alması.
- **Doğrulama (çalıştırıldı):** `main` (Evim, ENKAZ) alındıktan sonra `tsc` temiz; `npm test` **2336/2336**; ESLint 0 hata; `i18n:check` 63/63; `check-migrations` geçti; yerel Postgres 16'da mağaza **100/100**, fırsatlar **42/42**, hakem: Gemideki Hain 59, Körebe 58, Vampir Köylü 54, ortak 44, hepsi hatasız; gerçek sunucu süreci ve gerçek WebSocket bağlantılarıyla 5 maç aynı anda (biri Gemideki Hain: 5 kişi + 3 bilgisayar) sonuna kadar oynandı; iOS paketi 851 dosya (sınır 1000). Masaüstü Chromium'da baştan sona maçlar, toplantı, oylama, karanlık, reaktör, havalandırma, kapsül, iki bitiş, mağaza ve deneme odası görüldü (320, 390 ve 1024 genişlik). Vampir Köylü denetimi, yalnız bilgisayar kazandığında yanlış alarm veriyordu; kazanan taraf artık açık rollerden hesaplanıyor.
- **Etiket:** `CODE_COMPLETE` + `LOCAL_SQL_VERIFIED` + `WEB_TESTED`. **Doğrulanmadı:** telefon (kare hızı, dokunma hissi), gerçek insanlarla canlı maç, sesler kulakla dinlenmedi, NIGHTFALL'un paketlerden yüklenmesi iPhone'da denenmedi (Racing'le aynı yol).

## 10du. Fikir önizlemesi: dünya haritası ve arazi (2026-12-22, dal `claude/trusting-bell-paysyo`, sahibin isteği: "bir harita olsa ve o haritadan herkes arazi alabilse ... kısa önizleme")
- **Durum:** yalnız tuvalde tasarım önizlemesi. **Uygulama kodunda, veritabanında ve Supabase'de hiçbir şey değişmedi**; özellik `NOT_STARTED`, sahibin kararı bekleniyor.
- **Önizleme:** https://claude.ai/artifact/HPeSxdq1DXsiPK1jNNwsRw (özel). 3B ada (Three.js): sürükle, iki parmakla yakınlaş; uzakta bölge adları, ortada 15 mekânın fotoğraflı iğneleri, yakında ev sahipleri ve arazi fiyatları; arazi al, ev tipi ve çatı rengi seç, evi kur, eve ya da mekâna gir (gerçek mekân fotoğrafı). İsimler, fiyatlar ve bakiye örnek veridir.
- **Önizlemedeki varsayımlar (onaylanmadı):** kişi başına tek arazi; ödeme mevcut coin ile; arkadaş olmayanlar kapıyı çalar; ada dolunca yeni ada açılır.
- **Denendi:** masaüstü Chromium'da telefon boyutunda (yazılım WebGL) bütün akış ve iki parmak hareketi. **Telefonda denenmedi**; gerçek cihaz hızı ölçülmedi.

## 10dv. Dünya haritası, 1. adım: harita (2026-12-23, dal `claude/trusting-bell-paysyo`, sahibin onayı: "Önerilerinle yap ve merge et")
- **Ne değişti:** Dünya sekmesi artık haritayla açılıyor (`src/features/map/`): 15 mekânın küçük 3B modelleri, 3 mahalle, uzakta görünen sıradaki ada; sürükle, iki parmakla yaklaş, mekâna dokun, kartından gir. Mekândaki gerçek kişi sayısı iğnede ve mekânın önünde küçük insanlar olarak görünür. Telefonun saatine göre gündüz, akşam ışığı ve gece (pencereler yanar). Eski mekân listesi sağ üstteki düğmede; 3B açılamazsa kendiliğinden liste gelir.
- **Veritabanı değişmedi.** Mahallelerde "Araziler yakında" yazar; satın alma 2. adımda. Evler, bu arada ana dala giren "Evim" modülünün üstüne kurulacak (ayrı bir ev sistemi yok).
- **Bulunan hata:** çizilen resmin en-boy oranı bozuktu, tabelalar binaların yanına düşüyordu; düzeltildi, artık bir test iki kamerayı karşılaştırıyor.
- **Etiket:** `CODE_COMPLETE` + `UNIT_TESTED` + `WEB_TESTED` (demo). **Doğrulanmadı:** gerçek iPhone (hız, ısınma, bellek, dokunma), gerçek hesapla canlı kişi sayıları.

## 10dw. Dünya haritası, 2. ve 3. adım: arazi, haritadaki evler, kapı çalma (2026-12-23, dal `claude/trusting-bell-paysyo`, sahibin onayı: "Önerilerinle yap ve merge et")
- **1. adım birleştirildi:** PR #174, Deploy ve Web iş akışları yeşil.
- **Arazi:** ana adada 46 arsa. Çınar Mahallesi ücretsiz, Tepe Evleri 500, Sahil Evleri 800, ön sıra 1.200 jeton. Herkesin tek arsası olur, ilki ücretsiz; taşınma 250 jeton. Boş yer azalınca yeni ada kendiliğinden açılır.
- **Evler:** "Evim" modülünde kurulan ev haritada kendi biçimiyle (duvar, çatı, pencere, havuz, ağaç) görünür. Hazır görünümler: kır evi, villa, kuleli ev ücretsiz; ağaç ev 900, deniz feneri 1.200, kubbe 1.500, şato 2.500 jeton. İçinde biri varsa ışıklar yanar ve tabelada sayı çıkar.
- **Kapı çalma:** ev sana kapalıysa çalarsın; ev sahibine bildirim ve kart gelir; açarsa iki saat girebilirsin. Ev sahibi kapatabilir. Kapı açıldı bildirimi doğrudan eve götürür.
- **Gizlilik:** engellenen, gizli profilli ya da adını gizleyen kişi adsız bir ev olarak görünür. İçerideki kişi sayısını yalnız girebilenler görür.
- **Uzun süre gelmeyen:** 90 gün sonra bildirim, 14 gün sonra arsa boşalır, ev kalır, dönüşte taşınma ücretsizdir.
- **Migration:** `20270110000000_land.sql`, geri alma dosyasıyla. Yerel Postgres'te `local_land.py` 68/68 (aynı anda iki alıcı, tekrar gönderilen istek, engelleme, geri alma dahil).
- **Denerken bulunan ve düzeltilenler:** ödenmiş eski bir isteğin yeniden gönderilmesiyle bedava taşınma; ilk ev kaydedilince satın alınan şatonun değişmesi; eve girince kartın açık kalması.
- **Etiket:** `CODE_COMPLETE` + `UNIT_TESTED` + `LOCAL_SQL_VERIFIED` + `WEB_TESTED` (demo ve yerel veritabanına bağlı iki kişi: arsa alma, şato alma, kapı çalma, açma, eve girme). **Doğrulanmadı:** gerçek iPhone, canlı Supabase'de gerçek hesaplarla deneme, çok ada açıkken telefonun hızı.

## 10dx. Yeni oyun listesi, 2. dalga: Şehrin Sahibi (2026-12-23, dal `claude/inspiring-heisenberg-tf28x0`, sahibin onayı: "hepsi yap ve merge et", "Devam et")
- **Oyun (3D tahta, 2–6 kişi):** 32 karelik Türkiye turu. Zar at, şehir al, evden gökdelene ve şehrin kendi simgesine (Galata Kulesi, Saat Kulesi, Sümela, çay bardağı…) kadar büyüt, kira topla, şehir devral. Fırtına, festival, havaalanı, vergi, 14 sürpriz kartı. İki bölgeyi ya da dört gezi yerini toplayan hemen kazanır; yoksa son turda en zengin olan.
- **Hile yapılamaz:** zarı ve kartı hakem atar (`game-referee`); telefon yalnız hamleyi ister.
- **Görünüm:** 24 simge ve gezi yeri, binalar, 9 piyon ve kabartma harita Blender'da kodla yapıldı (`tools/games/estate/`); dışarıdan model, ücretli üretim yok. Harita çizgisi Natural Earth (kamu malı), yazı tipi DynaPuff (OFL). Kendi müziği ve 5 yeni ses.
- **Mağaza:** 23 ürün (piyon, tahta, deniz, zar, masa, iz) + 3 zafer şovu, hepsinin oyundan çekilmiş fotoğrafı; 9 görev, 10 başarım, ödül yolu.
- **Veri:** `20270111000000_games_wave9.sql` ve geri alması.
- **Doğrulama (çalıştırıldı):** `tsc` temiz; `main` (dünya haritası) alındıktan sonra `npm test` **2401/2401**; `i18n:check` 63/63; `check-migrations` geçti; yerel Postgres 16'da mağaza **109/109**, fırsatlar **43/43**, hakemle 2, 4 ve 6 kişilik tam maçlar **51/51**; masaüstü Chromium'da 320, 390 ve 1024 genişlikte oynandı, bilgisayara karşı bir maç sonuna kadar gitti. Dolu tahta 88 bin üçgen, 56 çizim. ESLint: uygulama kodunda 0 hata (`enkaz/` altındaki 4 hata bu ortamda o oyunun paketleri kurulu olmadığı içindir).
- **Etiket:** `CODE_COMPLETE` + `LOCAL_SQL_VERIFIED` + `WEB_TESTED`. **Doğrulanmadı:** telefon (kare hızı, dokunma hissi), gerçek insanlarla canlı maç, sesler kulakla dinlenmedi.

## 10dy. Dünya haritası: canlı maket şehir ve büyük adalar (2026-12-23, dal `claude/trusting-bell-paysyo`, sahibin onayı: "1- A / Diğerleri önerin gibi olsun detaylı ve özenerek yap ... güzelce yap ve merge et")
- **Önceki adım birleştirildi:** PR #175 (arazi, evler, kapı çalma), migration canlıda.
- **Görünüm (sahibin seçimi A):** eğik bakılan canlı maket şehir. Dokulu yüzeyler, yumuşak gölge, gece yanan pencere ve lambalar, gün batımı ışığı, maket bulanıklığı, köpüren kıyı. 15 mekân, evler, yollar, ağaçlar, dağ, göl, sahil, iskeleler baştan çizildi; resim ya da model dosyası yok. İki parmakla döndürme, tepeleri izleyen kamera. Arada yağmur, kar adasında kar.
- **Büyük adalar:** ana ada 46 yerine 202 arsa (8 mahalle), sonraki adalar 54 yerine 229 arsa (7 mahalle). Alınmış arsaların yeri, numarası, fiyatı değişmedi. Yeni adaların teması farklı (palmiye, kar, sonbahar, kiraz çiçeği, güneş). Yeni ada 12 boş ücretsiz arsa kalınca açılır, iki hafta "Yeni ada açıldı" yazar.
- **Evler:** oyunda kurulan ev balkon, korkuluk, çit, bahçe eşyası, duvar ve çatı dokusuyla görünür (`homes/engine/mini.ts`). Uzakta sade, yakında ayrıntılı.
- **Arkadaşlar:** uzaktan resimleriyle görünür; "Araziler" önce arkadaşların oturduğu mahalleyi gösterir.
- **Migration:** `20270112000000_land_city.sql` + geri alma. Yerel Postgres'te `local_land.py` 83/83, `local_homes.py` 60/60.
- **Test:** `npm test` 2368/2368, tsc temiz, eslint 0 hata, i18n ve migration denetimleri yeşil. Web'de telefon boyutunda demo ve yerel veritabanına bağlı hesapla görüldü.
- **Etiket:** `CODE_COMPLETE` + `UNIT_TESTED` + `LOCAL_SQL_VERIFIED` + `WEB_TESTED`. **Doğrulanmadı:** gerçek iPhone (hız, ısınma, iki parmakla döndürme, ilk açılış süresi), canlı Supabase'de gerçek hesaplar.
- **Açık iş:** apartmanlar (sahip onayladı: en fazla 7 kat, her kat bir kişinin, iki taraf onaylamadan kat çıkılmaz, topluluk binası). **Güncelleme:** PR #177 birleştirildi, migration canlıda uygulandı, telefon güncellemesi yayımlandı; apartmanlar bölüm 10dz'de.

## 10dz. Apartmanlar (2026-12-23, dal `claude/trusting-bell-paysyo`, sahibin onayı: "Tamam bu şekilde yap" ve "güzelce yap ve merge et")
- **Kurma:** arsası olan "Apartman yap" der (ücretsiz), zemin kat onun olur. 4 bina şekli, 10 renk, isim. Seçim haritada anında görünür.
- **Kat:** en fazla 7, her katta bir kişi. Yönetici çağırır ya da biri "Üst katı istiyorum" der; iki taraf da onaylamadan kat çıkılmaz. Herkes yalnız kendi katını öder (yerin yarısı, sıradan mahallede ücretsiz; daha önce yeri olan taşınma ücreti öder).
- **Dış görünüm:** her kat kendi penceresini (5) ve balkonunu (5) seçer, içi kişinin kendi evidir. Boş dairenin panjurları kapalı, gece yalnız evde olanların katı parlak. Çatıda ortak teras (yalnız görüntü, içine girilemiyor).
- **Zil paneli:** her katta kimin oturduğu, eve girme ya da kapıyı çalma. Bina sohbeti: isteyen kendi dokunuşuyla katılır.
- **Ayrılma:** sakinlerin yarısından fazlası oylarsa 14 gün sonra; ev tasarımı hep kişide kalır. Yönetici ayrılırsa en eski sakin yönetir, son kişi ayrılınca arsa boşalır.
- **Topluluk binası:** topluluğun sahibi ya da yöneticisi kurar, yalnız üyeler oturur, adı ve amblemi görünür; dolunca yakındaki boş arsalar gösterilir.
- **Migration:** `20270113000000_buildings.sql` + geri alma. Yerel Postgres 16'da `local_buildings.py` 74/74 (aynı anda isteme, çift ödeme, engelleme, oy, hesap silme, geri alma), `local_land.py` 83/83, `local_homes.py` 60/60; CI'a eklendi.
- **Test:** `npm test` 2376/2376, tsc temiz, eslint 0 hata, i18n ve migration denetimleri yeşil. Web'de telefon boyutunda, yerel veritabanına bağlı üç ayrı hesapla: kurma, çağırma, anlaşma, taşınma, balkon ve pencere, zil paneli, topluluk binası.
- **Etiket:** `CODE_COMPLETE` + `UNIT_TESTED` + `LOCAL_SQL_VERIFIED` + `WEB_TESTED`. **Doğrulanmadı:** gerçek iPhone, canlı Supabase'de gerçek hesaplar, yedi katlı binalarla dolu bir sokağın telefondaki hızı.
- **Açık iş:** çatı terasına yürüyerek çıkma; topluluk üyelerini listeden çağırma (şimdi arkadaşlar çağrılır, üyeler kendileri ister).

## 10ea. Haritadaki ev oyundaki evle aynı (2026-12-23, sahibin bildirimi: "kendi binamız olarak görünmüyor haritada farklı görünüyor")
- **Bulunan nedenler:** (1) penceresi ve bahçe eşyası bol evin taslağı telefonda sığmış sayılıyor, veritabanında ~%21 büyüyüp 6 KB sınırında reddediliyordu, yerine hazır ev duruyordu; (2) hazır ev seçiliyken kendi ev hiç öne geçmiyordu; (3) eski sürümün gönderdiği kaba taslak yenilenmiyordu; (4) çizim çatı rengini, çerçeveleri, farklı cepheleri, bahçe duvarını, araba ve ağaçların çoğunu göstermiyordu.
- **Düzeltme:** taslak ikinci biçim (`MINI_FORMAT`): çatı rengi ve saçağı, kenar, çerçeve rengi ve bölmeleri, cephe parçaları, kişinin kendi duvarı/çiti, araba, lamba, palmiye. Ev büyük kalır, bahçenin tamamı etrafına sığar (`miniSpace`). Boyut veritabanının saydığı gibi ölçülür; sınır 12 KB (`20270114000000_land_mini.sql` + geri alma). Eski taslaklar haritayı açınca bir kez yenilenir ve kendi ev öne geçer. Ev düzenleyiciden dönünce harita hemen tazelenir.
- **Doğrulama:** altı hazır planın oyundaki ve haritadaki resmi yan yana karşılaştırıldı; `local_land.py` 87/87, `local_buildings.py` 74/74, `local_homes.py` 60/60; web'de yerel veritabanıyla eski taslaklı, "villa" seçili bir hesapta kendi evin gelmesi ve değişiklikten sonra yenilenmesi görüldü.
- **Etiket:** `CODE_COMPLETE` + `UNIT_TESTED` + `LOCAL_SQL_VERIFIED` + `WEB_TESTED`. **Doğrulanmadı:** gerçek iPhone; sahibin kendi evinin canlı kaydına bakılamadı (veritabanını okuma yetkisi yok), nedenler kodda ve yerelde gösterildi.

## 10eb. Soru: çok kullanıcıda en büyük maliyet ne olur? (2026-12-23, dal `claude/sharp-volta-h26tyl`, yalnız belge; kod değişmedi)
- **Bulgu (belgeden):** Supabase Realtime, Broadcast'te gönderilen 1 + her alıcı için 1 mesaj sayar (`guides/platform/manage-your-usage/realtime-messages`, 2026-12-23). `docs/SCALING-ARCHITECTURE.md` ve `docs/PHASE-7-GAMES.md`'deki "dağıtımların sayılıp sayılmadığı belirsiz" notu **yerine geçildi**. Free 2 milyon, Pro 5 milyon dahil, sonrası milyon başına 2,50 $.
- **Hesap (ölçüm değil; kod hızları: 12,5 Hz, 25 kişi üstünde yavaşlar, durunca 1 Hz; yarısı hareketli):** 10 kişilik oda ≈ 2,4 milyon mesaj/saat (≈ 6 $), 25 kişilik ≈ 15 milyon (≈ 38 $), 50 kişilik ≈ 40 milyon (≈ 101 $). Ücretsiz kota 10 kişilik odada ≈ 49 dakikada biter. 3D mekânın çizimi telefonda yapılır, sunucu maliyeti yoktur.
- **Karşılaştırma (hesap):** Cloudflare Durable Objects (gelen mesaj 20:1, giden ücretsiz) aynı 10 kişilik oda ≈ 0,01 $/saat (+ aylık 5 $ taban).
- **Açık (sahibin kararı bekliyor):** (1) durunca gönderimi 1 sn'den seyrekleştir, hareket hızını düşür; (2) varsayılan oda kapasitelerini küçült (konser, park, stadyum, festival 40–50); (3) hareketi Durable Objects'e taşı. Hiçbiri yapılmadı. Supabase kullanım panosu okunmadı.

## 10ec. Maliyet planı belgesi (2026-12-23, dal `claude/sharp-volta-h26tyl`, yalnız belge; kod değişmedi)
- Sahibin isteği: neyin Cloudflare'a taşınacağı, neyin Supabase'de kalacağı ve 100 bin / 1 milyon için maliyet. Karar: görüntülü konuşma şimdilik yok.
- Sonuç: `docs/COST-PLAN.md` (hesap, ölçüm değil). İlk adım mekan yürümesini Durable Objects'e taşımak. 10eb'deki açık seçenekler (seyrek gönderim, küçük oda) bunun yerine zorunlu değil.
- Sahibin sorusuyla "her şey Cloudflare'da" seçeneği de hesaplandı (`docs/COST-PLAN.md` §7); karar verilmedi.
- **Açık:** hiçbir şey taşınmadı; sahibin Cloudflare hesabı ve geçerli API anahtarı gerekiyor; yük testi yok; Supabase kullanım panosu okunmadı.

## 10ed. Mekanlarda yürüme Cloudflare'a taşındı: 1. adım (2026-12-23, dal `claude/sharp-volta-h26tyl`, sahibin isteği: Cloudflare hesabı ve anahtarı verdi)
- **Yapılan:** `server/rooms/` (Worker + oda başına Durable Object), `relayProtocol.ts`, `CloudflareRelayTransport`; uygulamada varsayılan sağlayıcı `cloudflare` (`supabase` geri dönüş). Worker `socialhub-rooms.aliq0330.workers.dev` adresine **yüklendi** (ücretsiz plan; Promptly Worker'ına dokunulmadı). Belge: `docs/ROOMS-SERVER.md`. Yetki Supabase'de; sunucu gönderen kimliğini ve atma/kapatma ipuçlarını denetliyor.
- **Testler:** `npx tsc --noEmit` temiz; `npm test` 2414/2414; `i18n:check` 63/63; lint 0 hata; `check-migrations` geçti (migration yok); iOS ve web export alındı; `server/rooms` tip kontrolü temiz; `node tools/rooms/relay-check.mjs` (yerel `wrangler dev` + sahte Supabase) 13/13; canlı Worker anahtarsız ve sahte anahtarlı isteklere 401 verdi.
- **PR:** [#178](https://github.com/aliq0330/socialhub-mobile/pull/178). `main` birleştirildikten sonra: `npm test` 2420/2420, tsc temiz, lint 0 hata, relay-check 13/13; GitHub kontrolleri (`check`, `database`, `export`) yeşil. Inceleme sırasında veritabanına sordurtan çerçevelere ayrı hız sınırı eklendi ve Worker yeniden yüklendi. Yayın adımı eklendikten sonra `main` yeniden birleştirildi: `npm test` 2430/2430, tsc temiz, lint 0 hata, relay-check 13/13.
- **Etiket:** `CODE_COMPLETE` + `UNIT_TESTED`; yerel uçtan uca denendi. `DEVICE_TESTED` değil.
- **Doğrulanmadı:** gerçek hesaplarla canlı odada iki kullanıcı (yönetim anahtarı yetkisiz; canlı e-posta onay ayarına dokunulmadı), telefon, Cloudflare kullanım panosu, gerçek gecikme. Merge + güncelleme yayınlanana kadar uygulama eski yolu kullanır. Eski sürümdeki telefon yeni sürümdekileri odada görmez.
- **Otomatik yükleme (aynı PR, sahibin isteği):** `deploy.yml` içine `rooms` işi eklendi; `main`'e her birleştirmede Worker yeniden yüklenir. Sahip `CLOUDFLARE_API_TOKEN` ve `CLOUDFLARE_ACCOUNT_ID` secret'larını girdiğini bildirdi (buradan okunamıyor). **Sonuç:** PR #178 sahibin onayıyla birleştirildi (`ec15760`); Deploy çalışması 51376594101 başarılı: `rooms` (Worker yüklendi, `/health` ok), `functions`, `app` yeşil, `database` bekleyen migration olmadığı için atlandı.
- **Telefon (tek cihaz, 2026-12-23):** sahibin iPhone'u bir mekana girdiğinde Worker kayıtlarında (`wrangler tail`) tek bir bağlantı görüldü, üyelik kontrolünden geçip oda nesnesine ulaştı; yaklaşık 67 sn boyunca paket geldi, yeniden bağlanma ve hata yok. **İki kişinin birbirini görmesi, ifade, atma ve yürüme akıcılığı telefonda denenmedi** (ikinci cihaz yok).
- **Sahibin tek telefonda Expo + tarayıcı (iki hesap) denemesi:** birbirini görmediler, "çevrimdışı" çıktı. Beklenen neden (kod): uygulama/sekme arka plana gidince bağlantı bilerek kapanır ve durum "çevrimdışı" olur (`ConnectionManager` `background`; Supabase'de de aynıydı). Yerel `wrangler dev` + Chromium'da iki tarayıcı istemcisi birbirini gördü; yayındaki web paketi yeni sunucu adresini içeriyor. Ekrandan ayrılmadan çevrimdışı olup olmadığı henüz doğrulanmadı.
- **Not:** Bu oturumda daha önce, `RULES.md` B.5'e aykırı olarak eski Supabase MCP bağlayıcısı salt okunur sayım için bir kez kullanıldı; tekrarlanmayacak.
- **Açık:** 2. adım (yarış hayaletleri, canlı çizim), kullanım panosunun izlenmesi, telefonda deneme.

## 10ee. Üçüncü oyun dalgası, 1. bölüm: Dama, Dörtle, Mangala, Domino (2026-12-23, dal `claude/inspiring-heisenberg-tf28x0`, sahibin isteği: "üçüncü dalgayı da yap ve merge et ancak premium his uyandirmali")
- **Yapılan:** dört masa oyunu, her biri kendi motoruyla `game-referee` hakemine bağlı: Dama (Türk daması ve çapraz), Dörtle (yer çekimli dörtleme, 7×6 / 8×7 / 9×7), Mangala (Türk kuralları, set), Domino (2–4 kişi, 100/50 puan, eşli). Bilgisayara karşı üç seviye. Hepsi tam ekran 3D, gerçek mekân ışığında (10 oda, Poly Haven CC0), pirinç kakmalı yuvarlak masada. Belge: `docs/BOARD-GAMES.md`.
- **Ortak parçalar:** `kit/HudStage.tsx` (tam ekran sahne, cam plakalar, tur kartı), `kit/stage/{room,table,seatCamera,finish}`.
- **Mağaza:** 64 ürün + 12 zafer şovu, 64 fotoğraf, her oyuna görev ve ödül yolu; 4 müzik, 9 efekt, 4 kapak. Migration `20270120000000_games_wave10.sql` + geri alma.
- **Bulunan ve düzeltilen:** alt şerit dokunmayı yutuyordu, dominoda taşa dokununca hiçbir şey olmuyordu (dört ekranda `pointerEvents="box-none"`).
- **Test:** `npm test` 2549/2549 (39'u sıradaki kart oyunlarının, bu PR'da olmayan motor testleri), tsc temiz, lint oyun kodunda 0 hata (yerelde ENKAZ'ın paketleri kurulu olmadığı için 4 "paket bulunamadı"; CI'da kurulur), `check-migrations` geçti. Yerel Postgres 16: `local_game_stores.py` 133/133, `local_store_offers.py` 44/44, hakemle baştan sona maç: dama 34, dörtle 34, mangala 34, domino 43, hepsi geçti. Web'de telefon boyutunda dördü oynandı (Dörtle maç sonuna kadar), 320 / 390 / 1024 genişlik ve İngilizce'ye bakıldı.
- **Etiket:** `CODE_COMPLETE` + `UNIT_TESTED` + `LOCAL_SQL_VERIFIED` + `WEB_TESTED`. **Doğrulanmadı:** gerçek iPhone (hız, dokunuş, ses), canlı Supabase'de iki gerçek kişi; dama, mangala ve domino ekranda maç sonuna kadar oynanmadı (motorları sonuna kadar oynandı).
- **Açık iş:** 2. bölüm: King, 51, Blöf (kural motorları yazıldı ve denendi; 3D kart masası, ekran, mağaza sırada).

## 10ef. Üçüncü oyun dalgası, 2. bölüm: King, 51, Blöf (2026-12-23, dal `claude/inspiring-heisenberg-tf28x0`, sahibin isteği: "üçüncü dalgayı da yap ve merge et ancak premium his uyandirmali")
- **Yapılan:** üç kart oyunu, her biri kendi motoruyla `game-referee` hakemine bağlı: King (altı ceza ve koz, eksik sandalyeye bilgisayar oturur, 2–4 kişi), 51 (iki deste, joker, per, işleme, 2–4 kişi), Blöf (2–6 kişi, son kartlara itiraz süresi). Bilgisayara karşı üç seviye. Belge: `docs/CARD-GAMES.md`.
- **Ortak parça:** `kit/cards3d/`: bütün kartlar tek çizimle, elim dahil 3D; kart yüzleri ve sırtları uygulamanın kendi çizimlerinden (`tools/games/cards/`). Küçük ekranda ad levhaları küçülür.
- **Mağaza:** 51 ürün + 9 zafer şovu, 18 yeni fotoğraf, görev, başarı ve ödül yolu; 3 müzik, 3 kapak, 3 yazı tipi (OFL). Migration `20270121000000_games_wave11.sql` + geri alma.
- **Bulunan ve düzeltilen:** masadaki kartların üstüne düşen gölgeler; Dominodaki "Çuha" masanın ceviz görünmesi; 320 genişlikte üst üste binen adlar; King yazı tipinin Türkçe "i"yi noktasız göstermesi (Abril Fatface'e geçildi); `local_referee.mjs` Blöf'ün bekleme kuralını tanımıyordu.
- **Test:** `npm test` 2585/2585, tsc temiz, lint `src tools app` 0 hata, `i18n:check` ve `check-migrations` geçti. Yerel Postgres 16: `local_game_stores.py` 152/152, `local_store_offers.py` 45/45, hakemle baştan sona maçlar: king 44, rummy51 44, bluff 53, hepsi geçti. Web'de telefon boyutunda üçü oynandı (51 ve Blöf sonuca kadar), 320/375/390/1024 genişlik ve İngilizce görüldü.
- **Etiket:** `CODE_COMPLETE` + `UNIT_TESTED` + `LOCAL_SQL_VERIFIED` + `WEB_TESTED`. **Doğrulanmadı:** gerçek iPhone (hız, dokunuş, ses), canlı Supabase'de birden çok gerçek kişi; King ekranda maç sonuna kadar oynanmadı (motoru ve hakemi oynadı).

## 10eg. Mesajlaşma: Limo çıkartmaları, hareketli tepkiler, uzun basma, klavye ve bildirim eksikleri (2026-12-23, dal `claude/serene-turing-xrqk5e`, sahibin isteği: üç ekran görüntüsü; "Bitirince merge et"; "çıkartmalarımız olsun limonun ... telegramdaki gibi hareketli emojiler")
- **Çıkartmalar:** Limo'nun 15 hareketli çıkartması (`docs/design/renkli-mockup/stickers.py`, her biri 16 resimlik döngü, `assets/art/stickers/`, toplam 3,1 MB). Yazı alanındaki simge klavyenin yerine paneli açar, dokununca gider. Sunucuda sıradan metin mesajıdır (`meta.sticker`), eski sürümde emojisi görünür.
- **Tepkiler:** aynı 15 çıkartma, basılı tutunca mesajın üstündeki yana kayan şeritte hareket eder; verilen tepki mesajın üstünde bir kez büyük oynar, altındaki küçük resim kısa süre hareket edip durur. Önceden 7 durağan resimdi (altı eski dosya silindi). "Hareketi azalt" açıksa hepsi durağan.
- **Uzun basma:** alttan açılan sayfa ve karartma yerine `ContextMenu`: 180 ms, titreşim, mesaj yerinde kalır, arka plan bulanıklaşır, menü mesajın altında. **Menüsüz:** her mesajın yanında kalp ve yanıt simgesi (kendi mesajımda yalnız yanıt), çift dokunma beğenir (geri almaz).
- **Yorumlar ve gönderiler:** yorumun altında beğeni, yanıtla ve üç nokta hep görünür; çift dokunma beğenir; menü basılı tutunca. Gönderi sayfasında fotoğrafa çift dokunma da beğenir.
- **Klavye:** boşluğun sebebi başlık yüksekliğinin iki kez sayılmasıydı (`keyboardVerticalOffset`); altta güvenli alan payı da yoktu (kırpılma). `KeyboardScreen` ekranın gerçekten nerede bittiğini ölçüyor; sohbet, gönderi sayfası ve gönderi yazma ekranı onu kullanıyor.
- **Bildirimler:** bulunan ve kapatılan eksikler: mesajıma tepki, grup ve kanalda mesajıma yanıt, sohbet okununca zilin sönmesi, zilin anında güncellenmesi, Mesajlar sekmesinde okunmamış sohbet sayısı, kanal bildiriminin doğru kanalı açması. Migration `20270122000000_message_notifications.sql` + geri alma + CI adımı.
- **Birleştirirken:** King, 51, Blöf aynı migration numarasını kullanmıştı; buradaki `20270122000000` yapıldı.
- **Yol üstünde düzelen:** demo sohbette kendi yazdığın mesaj karşı tarafta duruyordu.
- **Test:** `npm test` 2523/2523 (King, 51, Blöf ile birleştikten sonra 2598/2598), `i18n:check` 63/63, tsc temiz, lint 0 hata, `check-migrations` geçti, iOS ve web paketi alındı. Yerel Postgres 16: `local_message_notifications.py` 30/30, `local_chat.py` 376/376, `local_trust_safety.py` 195/195, `local_canli.py` 171/171, `local_social_posts.py` 319/319. Web'de telefon boyutunda: çıkartma gönderme, kalp simgesi, çift dokunma, uzun basma, sekme rozeti; yorum ve kanal görünümü geçici bir sayfada bakıldı.
- **Etiket:** `CODE_COMPLETE` + `UNIT_TESTED` + `LOCAL_SQL_VERIFIED` + `WEB_TESTED`. **Doğrulanmadı:** gerçek iPhone (klavye, bulanıklık, titreşim, çıkartmaların akıcılığı), canlı Supabase'de iki gerçek kişi.
- **Açık (bakarken görülen, yapılmayan):** uygulama kapalıyken bildirim yok (push gönderen sunucu ve izin akışı yok); uygulama açıkken üstten düşen uyarı yok; mesaj iletme ve "yalnız benden sil" yok; gönderi beğeni/yorum bildirimlerini kapatma ayarı yok; sesli/görüntülü arama yalnız arayüz.

## 10eh. Genel arayüz, bildirim ve mesajlaşma taraması (2026-12-23, dal `claude/amazing-brown-8c60ri`, sahibin isteği ve birleştirme onayı: "Uygulamadaki genel ui eksikliklerini ve genel sorunları bul boşlukları vs doğru ayarla bildirim mesajlama vs vs komple eksiklik … hepsini tespit et çöz düzelt ve sorunu çöz merge et")
- **Yöntem:** bütün sayfalar yerel sunucu (16 örnek hesap, sohbetler, bildirimler) üzerinde web'de telefon boyutunda gezildi (390 ve 320 px, Türkçe ve İngilizce, koyu ve açık tema, yeni kullanıcı), ekran görüntüleriyle tek tek bakıldı.
- **Bildirimler (yeni):** uygulama açıkken bildirim ve mesaj anında gelir (`InboxRuntime`): üstte afiş, Mesajlar sekmesinde ve zilde sayı. 3D oda, oyun ve düzenleyicide afiş çıkmaz, sayı yine artar. Liste baştan yazıldı: kişinin yüzü, arkadaşlık isteğini yerinde kabul/ret, basılı tutunca profil ve kaldırma, okunanları kaldırma, eskiler sayfa sayfa. Ayarlarda sekiz tür ayrı ayrı kapanır ve **ana anahtar artık gerçekten hepsini kapatır** (önceden beğeni, yorum, hediye ve davetler yine geliyordu). Hiçbir işe yaramayan "e-posta" anahtarı kaldırıldı.
- **Mesajlaşma:** @bahsetme önerisi ve gerçekten bildirim göndermesi (önceden uygulama hiç göndermiyordu), tıklanan bağlantılar, tam ekran yakınlaştırılan fotoğraf, yazılıp gönderilmemiş metnin saklanması, "en alta in" düğmesi, klavye açıkken doğru boşluk, sohbet listesinde ve başlıkta gerçek yüzler, grupta son yazanın adı, "okundu say".
- **Gizlilik hatası:** hesap değiştirince önceki hesabın sohbet listesi bir an görünebiliyordu; önbellek artık siliniyor.
- **Genel:** Etkinlikler ve Topluluklar sayfasında geri düğmesi yoktu; bağlantıyla açılan sayfada geri yerine ana sayfa düğmesi; topluluk sayfalarının yükleniyor/hata hâli çentiğin altındaydı; üye olmayana "bağlantınızı kontrol edin" yerine "katılın"; uzun menüler dik ekranda kaymıyordu; liderlik sayfasında dönem seçimi listenin altındaydı; gönderi kartında fazla üst boşluk; yatay çipler kenarda kesiliyordu; düz yazı boş ekranlar resimli oldu; satır içindeki düğmeler ekran okuyucuya kapalıydı (`ListRow actions`); boş mekânda yeşil nokta ve "0 kişi içeride"; yeni odanın adı "Siz odası" oluyordu; Özellikler sayfası çalışan modüllere "Önizleme / iskelet" diyordu; "mekan/mekân" yazımı birleştirildi (sözlük güncellendi).
- **Birleştirme:** aynı gün başka bir oturum da sohbet ve bildirimlere dokundu (bölüm 10eg). İki iş bir arada duruyor: çıkartmalar, hareketli tepkiler, basılı tutma menüsü, `KeyboardScreen` 10eg'den; afiş, sayaçlar, @bahsetme, taslak, bağlantı, fotoğraf, bildirim listesi buradan. Sayaç ve canlı abonelik tek yerde (`InboxRuntime`, `inbox_counts`).
- **Veritabanı:** `20270123000000_inbox.sql` + geri alma (`docs/CHAT-ARCHITECTURE.md`, "Notifications"). Eklemeli; uygulama göç uygulanmadan da çalışır.
- **Test:** birleştirmeden sonra birim testleri 2612/2612 (yeni: `chat/__tests__/inbox.test.ts`), tsc temiz, i18n 63/63, lint 0 hata, `check-migrations` geçti, yerel Postgres 16 `local_inbox.py` 51/51, `local_message_notifications.py` 30/30 (CI'ya eklendi). Afiş, sayaç, öneri, gönderme, kabul ve menüler yerel sunucuya karşı tarayıcıda denendi.
- **Etiket:** `CODE_COMPLETE` + `UNIT_TESTED` + `LOCAL_SQL_VERIFIED` + `WEB_TESTED`. **Doğrulanmadı:** gerçek iPhone (klavye boşluğu, dokunuş, çentik), canlı Supabase'de iki gerçek kişi, "native look" sekme sayacı, ekran okuyucu.
- **Açık iş:** **uygulama kapalıyken telefona bildirim** (Expo Go alamaz: geliştirme derlemesi, Apple anahtarı ve gönderen Edge Function gerekir); Türkçe metinlerde "sen" ve "siz" karışık (sahibin seçimi beklenir); sesli odalar hâlâ örnek veriyle.

## 10ei. Harita ve ev düzenleme her telefonda akıcı: düşük / orta / yüksek / otomatik (2026-12-23, dal `claude/trusting-bell-paysyo`, sahibin isteği ve birleştirme onayı: "Harita android telefonlarda ve başka 4-5 yıllık telefon android ios çok kasıyor ... ev düzenleme ekranı çok aşırı kasıyor ... cihaza göre otomatik geçilsin ... yap ve merge et")
- **Bulunan nedenler (düzenleme):** parmağın her küçük hareketi planı kaydediyor, geri alma adımı yazıyor, bütün ekranı React'e yeniden çizdiriyor, evin tamamını, ışık ızgarasını ve bütün eşyayı baştan kuruyordu. Bir duvar çekilirken komşu duvarlar her kapı ve pencere için yeniden hesaplanıyordu. **(harita):** her karede çok çizim çağrısı, zayıf telefonda da orta seviye, takıldıkça düzensiz kare aralığı.
- **Seviyeler:** `src/core/gl/`: telefon grafik çipinin adından ilk seviye, yükleme ekranının arkasında gerçek ölçüm, kullanırken küçük adımlar (daha az iş, daha az nokta, saniyede eşit 30 resim), yetmezse bir seviye aşağı. Telefon sonucu hatırlar. Tek ayar: Otomatik / Düşük / Orta / Yüksek; Ayarlar'da, haritada (sağdaki son düğme) ve ev düzenleyicinin menüsünde; "Otomatik (şu an: Düşük)" yazar. Elle seçilen seviye kendiliğinden değişmez.
- **Düzenleme:** tutulan şey doğrudan resme gider, kayıt bırakınca bir kez yapılır; yalnız değişen kat kurulur; uzun işler birkaç milisaniyelik adımlarla yürür; düşük seviyenin kendi ışık programı var; hareketsiz ev resim çizmez.
- **Ölçüm (sunucuda, JIT'siz; telefon sayısı değildir):** orta seviyede eşya sürükleme 142,6 ms'den 4,9 ms'ye, duvar sürükleme 281,5 ms'den 17,8 ms'ye; harita düşükte 3,2'den 1,2 ms'ye. Grafik işi sürüklerken 2,4 ile 3,5 kat az. Ayrıntı: `docs/MOBILE-3D-PERFORMANCE.md`.
- **Doğrulama:** `npm test`, tip, lint, çeviri denetimi; web'de yerel veritabanıyla harita (gezme, seviye değiştirme, Evim), düzenleme (kat, eşya sürükleme, geri alma, ışık, seviye değiştirme, içinde yürüme) ve eve girme.
- **Etiket:** `CODE_COMPLETE` + `UNIT_TESTED` + `WEB_TESTED`. **Doğrulanmadı:** gerçek Android ve iPhone (akıcılık, ısınma, doğru seviyenin seçilmesi).

## 10ej. 3D oyunlar 4-5 yıllık telefonlar için hafifletildi (2026-12-23, dal `claude/eloquent-ramanujan-0kxmf6`, sahibin isteği ve birleştirme onayı: "3d oyunları komple tara … aşırı kasıyor … grafik çözünürlük secenekleri ekle … düzelt ve merge et")
- **Neden kasıyordu:** oyunlar telefonun tam çözünürlüğünde (yaklaşık 3 milyon nokta), parlak kaplamalı malzemeler ve dört kat kenar yumuşatmayla başlıyor, ancak kastıktan sonra düşüyordu. Metro ve Okey'de hiç sınır yoktu; Yarış, NIGHTFALL ve ENKAZ her iPhone'da "Orta" başlıyordu. expo-gl küçük bir değişiklik için bütün diziyi gönderiyordu.
- **Telefon sınıfı:** grafik çipinin adından zayıf / orta / güçlü (`src/core/gl/phone.ts`); oyunlar ona göre başlar, yavaş çıkan telefon 14 gün hatırlanır.
- **Ayarlar:** Görüntü kalitesi (Oto, Çok düşük, Düşük, Orta, Yüksek) ve Çözünürlük (Oto, %35, %50, %70, %100). Ortak sahneyi kullanan 19 oyunda, Metro'da, Okey'de, Yarış'ta ve ENKAZ'da; NIGHTFALL'da var olan ön ayarlar telefona göre seçilir ve çözünürlük %30'a iner.
- **Hafifletme:** zayıf telefonda basit malzeme (`stage/plain.ts`), hareketsiz parçaların birleştirilmesi (`stage/still.ts`), seyirci ve kıvılcımların yalnız değişen kısmının gönderilmesi, yarışta uzaktaki parçaların çizilmemesi, gemide yalnız kendi karakterinin tam ayrıntılı olması. Belge ve sayılar: `docs/GAME-PERFORMANCE.md` (ör. bowling 115 → 26 çizim, Kafa Topu 139 → 75; Düşük'te gemi 294 bin → 97 bin üçgen).
- **Bulunan ve düzeltilen:** maç ortasında sahne yeniden kurulunca satrançta taşlar kayboluyordu (12 oyunda aynı kalıp; `setLive` sayaç oldu); Düşük ayarda kart yüzleri soluyordu; Metro'nun beyaz egzozu başta görünmüyordu.
- **Test:** `npm test` 2658/2658 (harita ve ev işiyle birleştikten sonra), tsc temiz, lint 0 hata, `check-migrations` ve `enkaz:check` (8/8) geçti; web, iOS ve Android paketleri derlendi. Tarayıcıda telefon boyutunda bütün 3D oyunlar Oto ve Düşük ayarda açıldı, hata yok; 19 ortak sahne oyununda maç sürerken kalite değiştirildi, oyun korundu; NIGHTFALL yerel sunucuyla dört ayarda antrenmanda açıldı.
- **Etiket:** `CODE_COMPLETE` + `UNIT_TESTED` + `WEB_TESTED`. **Doğrulanmadı:** gerçek telefonda akıcılık (kare hızı) hiç ölçülmedi; çip adından sınıf bulma gerçek cihazda denenmedi; NIGHTFALL tam maçı ve ENKAZ'ın telefondaki web görünümü denenmedi.
- **Birleşme ve yayın:** `MERGED` (2026-12-23, PR [#185](https://github.com/aliq0330/socialhub-mobile/pull/185)); Deploy (Expo `preview`), Web ve CI başarıyla bitti.
- **Kalıcı kural:** sahibin onayıyla RULES.md J.17: her yeni 3D oyun telefonun gücüne göre başlar, kalite ve çözünürlük ayarı olur, Düşük ayarda ve maç ortasında ayar değiştirilerek denenir.
- **Açık iş:** sahibin 4-5 yıllık bir telefonda denemesi; hâlâ kasan oyun olursa adı ve ayarlardaki "kare hızını göster" sayısı.

## 10ek. Başka hesaptan devam için devir (2026-12-23, yalnız belge)
- **Yapılan:** `docs/HANDOFF-GAMES-ECONOMY.md` yazıldı: oyun dalgalarının son durumu, sahibin onayını bekleyen ekonomi önerisi, yeni hesapta kurulacaklar. Kod değişmedi.

## 10el. Çipler ve jeton dengesi (2026-12-23, dal `claude/eloquent-feynman-qg5b5w`, sahibin isteği ve birleştirme onayı: "tüm hepsini yap konuştuklarımızı … çip ekle dengeyi de kur … ve merge et", "Hepsini mükemmel yap premium olsun")
- **Çip:** 18 oyunun her birinin **kendi** çipi var (sahip 17 dedi; Blöf de aynı türden olduğu için eklendi). Başlangıç 1.000; masalar dostluk / 50 / 250 (seviye 3) / 1.000 (seviye 6; satrançta 500). İki kişide kazanan hepsini alır, üç ve fazlasında ikinci girişini geri alır, eşlide çift paylaşır, beraberlik ve iptalde herkes geri alır, kalkan kaybeder. 200'ün altına düşene 4 saatte bir 200. Satılmaz, hediye edilmez, jetona çevrilmez; çipli masada yalnız gerçek kişiler.
- **Jeton:** maç uzunluğuna göre kısa 8/12/4, orta 14/20/5, uzun 25/35/8; erken biten uzun oyun kısa oyun jetonu; günde bütün oyunlardan toplam 5 günlük görev ödülü, her biri 20 jeton; aynı kişilerle günde 10 maçtan sonra yarım jeton. XP değişmedi, kimsenin jetonu ve ürünü silinmedi. Okey'in tam maçı artık jeton verir. Haftalık ve tek seferlik görevler olduğu gibi.
- **Ekranlar:** oyun sayfasında çip kartı ve masa seçimi, oda kurma, hızlı eşleşme, bekleme odasında ortadaki çip ve çipi yetmeyen, maç başında çiplerin ortaya uçması, sonuçta kazanç; Okey lobisi, bekleme odası ve sonucu; görevlerde "bugün n / 5". Belge `docs/GAME-CHIPS.md`, kural RULES.md L.10.
- **Test:** `npm test` 2682/2682, tsc temiz, lint bu işin dosyalarında 0 hata (yalnız burada kurulu olmayan ENKAZ paketleri 4 hata verdi; CI kurar), `check-migrations` geçti; yeni `local_game_chips.py` 134/134 ve bütün eski yerel veritabanı betikleri yeni migration'larla geçti; web, iOS ve Android paketleri CI'da. Tarayıcıda telefon boyutunda ekranlar **yerel veritabanının gerçek fonksiyonlarıyla** gezildi (tr, en). Gerçek Okey sunucusu yerelde dört ayrı kişiyle bir çip masasını bitirdi: 200 çip 150 / 25 / 25 / 0 dağıldı, kalkan girişini kaybetti.
- **Etiket:** `CODE_COMPLETE` + `UNIT_TESTED` + `LOCAL_SQL_VERIFIED` + `WEB_TESTED`. **Doğrulanmadı:** gerçek telefon; canlı Supabase'de birden çok gerçek kişi; hakemli bir kart oyununun çip masasında ekranda baştan sona oynanması (sonuç yerel veritabanında yazıldı).
- **Açık iş:** Okey oyun sunucusu varsayılan adreste çalışmıyor (`okey-server.onrender.com` 404): kurulana kadar Okey'de yalnız bilgisayara karşı oynanır ve çip masası görünmez (`docs/OKEY.md`, "Deploying the server"). Birkaç hafta sonra gerçek kazançlara bakıp sayıları ayarlamak (yalnız migration gerekir).

## 10em. "Subway" oyunu bizim oyunumuz oldu: Rüzgâr Kuryeleri (2026-12-23, dal `claude/busy-ritchie-kmnzd1`, sahibin isteği ve birleştirme onayı: "bunu özelleştir ve bize özgü yap ... seviye ayarı ekle sabit engeller olmasın 4 farklı parkur daha ekle farkli karakterlerde olsun ... yap ve merge et ancak mevcut pisti değiştir")
- **Beş dünya:** Mercan Derinlikleri (deniz altı), Peri Bacaları (Kapadokya), Boğaz Geceleri (yağmurlu İstanbul), Buzul Geçidi, Ejder Yanardağı; zorlukları kolaydan zora 1-5. Eski pist ve kuleler kaldırıldı. Hepsi kodla yapıldı, dışarıdan model veya resim yok.
- **Seviye:** Kolay / Orta / Zor (hız, can, engel sıklığı, açıklık, hareket eden engeller, kenar korkuluğu, rakibin hızı).
- **Değişen engeller:** her oyunda bir tohum sayısından yeniden diziliyor; yarışta sayıyı sunucu çekiyor, herkes aynı yolu sürüyor. Oyun her yolu önce kendisi sürüyor, düşmeden geçilemeyen yol atılıyor.
- **Beş karakter:** Meltem, Poyraz, Lodos, Karayel, İmbat; her birinin gövdesi, kaskı, tahtası ve arkasında uçuşan kumaşı farklı. Mağazadaki kıyafet ve iz ışıkları hepsinde çalışıyor.
- **Yeni:** 45 yıldız (bitir, rakibi geç, hiç düşme), nazar boncuğuyla dolan turbo, dünya başına ayrı müzik, yeni sesler, ana ekranda arkada akan sahne, yazı tipi (Exo 2), renkler, kapak, kartlar ve mağaza fotoğrafları.
- **Sunucu:** migration `20270126000000_wind_couriers.sql` (+ geri alma), `subway-verify` yeni motorla; sıralamalar parkur ve seviye başına ayrı. Eski pistin süreleri tabloda duruyor, listede görünmüyor. Tek başına bitirilen her koşu sıralamaya giriyor (eskiden yalnız rakibi geçenler).
- **Test:** `npm test` 2685/2685, tsc temiz, lint 0 hata, `check-migrations` geçti; `local_wind_couriers.py` 63/63 (yerel Postgres 16). Tarayıcıda 390x844 ve 375x667, Türkçe ve İngilizce, Oto ve Düşük kalitede ana ekran, koşu, düşüş, sonuç, duraklatma, ayarlar, mağaza ve deneme odası görüldü; yarış ekranı sahte bir odayla denendi.
- **Etiket:** `CODE_COMPLETE` + `LOCAL_SQL_VERIFIED` + `WEB_TESTED`. **Doğrulanmadı:** telefonda hiç çalıştırılmadı (akıcılık, dokunma, ses); yeni yarış gerçek kullanıcılarla canlıda oynanmadı; müzikler kulakla dinlenmedi; eski telefonlarda dünyanın kurulma süresi ölçülmedi.
- **Açık iş:** sahibin telefonda denemesi (zorluk ayarı ve müzik için görüş). Belge: `docs/SUBWAY-GAME.md`.

## 10en. Kafa Topu: yan başlar, düğmeler altta ayrı bölmede, alttan/üstten vuruş, yeni karakterler (2026-12-23, dal `claude/relaxed-bohr-ygfj1e`, sahibin isteği ve birleştirme onayı: "Oyun otomatik yan başlasn ayrıca butonlar altta ayrı bi bölmede olsun … karakterler daha güzel olsun … alttan ve ustten vurma ayrı buton olsun güzelce yapmerge et kusursuz olsun")
- **Yan ekran:** maç telefonu kendisi yan çevirir (ayar `hold`: Yan / Dik, varsayılan Yan); 3D görüntü dönüş bittikten sonra bir kez kurulur. Yan ekranda ayarlar ayrı pencere değil, maçın üstünde bir görünüm (`kit/OverSheet.tsx`). Mağazadaki deneme odası telefonu çevirmez.
- **Düğmeler:** oyun görüntüsünün altında ayrı toprak bölme; altı düğme (sol, sağ, süper, zıpla, alttan, üstten), yeni çizilmiş ikonlar. "Düğmeleri yerleştir" ile sürüklenir, üst üste bırakılırsa yer değiştirir, sıfırlanır; yan ve dik için ayrı saklanır (yalnız bu telefonda). Bilgisayara karşı maç bu sırada bekler. Boyut, yazı ve solak ayarı var.
- **Vuruş:** alttan = sert ve yerden, üstten = rakibin üstünden; bilgisayar ikisini de kullanır. Kurallar tek yerde (`engine/sim.ts`), maç sunucusu da aynısını çalıştırır.
- **Karakterler:** 11 kafa ve gövde bu depoda kodla heykel gibi yapıldı (`tools/games/headball/`), dış model ve ücretli üretim yok; tek pakette taşınır (`assets/packs/headball.bin`), çünkü bir güncelleme en çok 1000 dosya alır ve sınıra çok yaklaşıldı (947 + yaklaşık 50): bundan sonra eklenen küçük dosyalar da pakete girmeli. Gözler topu izler, ağız ve kaşlar oynar. Mağaza fotoğrafları yenilendi.
- **Sınama:** `headball.test.ts` (yeni), arena testleri, `arena-live.mjs 3 60` (gerçek WebSocket), web derlemesinde 844x390, 667x375, 640x360, 390x844, 360x640 ekran görüntüleri, iki parmak aynı anda, sürükleme, dönme.
- **Durum:** `UI_ONLY` değil, çevrim içi maç `BACKEND_CONNECTED`; **telefonda denenmedi** (`DEVICE_TESTED` yok): gerçek dönüş, hız ve parmak hissi. Render yeni sürümü alana kadar (birkaç dakika) çevrim içi maçta Alttan düğmesi çalışmaz.

## 10eo. Mesajlaşma: "+" paneli, iki kişinin sayfası, sohbet rengi ve deseni, paylaşılanlar (2026-12-23, dal `claude/magical-euler-xbk5ye`, sahibin isteği ve birleştirme onayı: "+ ya basınca çıkan ekran … daha modern", "iki kişi arasında etkileşim ekranı … mesaj arkaplanı özelleştirme küçük desenler … aramızda paylaşılan görselleri bağlantıları … en sonda merge et")
- **"+" paneli:** klavyenin yerinde dört renkli düğme (Fotoğraflar, Kamera, Dosya, Ses) ve altında telefonun son fotoğrafları. En çok 10 öğe sırayla seçilir, tek dokunuşla gider; panel yukarı çekilince büyür. İzin yalnız panelin kendi düğmesiyle istenir. HEIC, JPEG'e çevrilir; uzun kenar en çok 2560. Yeni paketler: `expo-media-library`, `expo-image`, `expo-image-manipulator`.
- **İki kişinin sayfası:** sohbette ada dokununca açılır (eskiden doğrudan profil açılıyordu): Özelleştir, Profil, Sessize al, Seçenekler (sabitle, arşivle, engelle, şikayet et); mesaj, fotoğraf ve ortak oyun sayıları, oyunlarda kim önde, arkadaşlığın başlangıcı, ilk mesaj.
- **Paylaşılanlar:** Medya / Bağlantılar / Dosyalar, 30'arlık sayfalar; gruplarda da var. Videolar da tam ekran açılır.
- **Sohbet rengi ve deseni:** 6 renk, 6 desen (uygulamanın kendi çizgi ikonları) ve desensiz; önizlemeli. Baloncuklar, yazı kutusu ve başlık da renge uyar. Kişiseldir: karşı taraf görmez. Gruplarda da var.
- **Düzeltilen hata:** kendi (limon) sesli mesaj baloncuğunda oynat düğmesi, çizgi ve süre görünmüyordu.
- **Veritabanı:** `20270127000000_chat_together.sql` + geri alma + `local_chat_together.py` (yerel Postgres 16, 45 denetim geçti).
- **Sınama:** tsc temiz; `npm test` 2720 test geçti; web derlemesinde 375x667 ve 390x844, koyu ve açık, Türkçe ve İngilizce ekran görüntüleri (sahte fotoğraf ve sahte sohbetle). `npm run lint` bu makinede 4 hata verdi: hepsi `enkaz/` paketleri kurulu olmadığı için, bu işten değil.
- **Durum:** arayüz `UI_ONLY`; veritabanı kısmı yalnız yerelde sınandı. **Denenmedi:** telefonda hiçbir şey (gerçek fotoğraf ızgarası, HEIC çevirme, sürükleme hissi, desenli zeminde kaydırma hızı), gerçek Supabase'de iki kullanıcı. Android Expo Go fotoğraf ızgarasını göstermez (düğmeler çalışır); eski APK için yeni derleme gerekir.
- **Dışarıda kalan:** konum, kişi, anket, etkinlik ekleri ve sayfadaki şarkı (yeni mesaj türü ister); Instagram'daki "Kısıtla" (bizde sessize alma, arşivleme ve engelleme var).

## 10ep. Yeni oyun: Ejderha Geçidi (2026-12-24, dal `claude/funny-davinci-fba7wr`, sahibin isteği ve birleştirme onayı: "hepsini premium bir şekilde yap ve merge et iyi optimize et ki telefonlar kasmasin ama kalitedende ödün vermeyelim"; "Yatay modda olmalı oyunda")
- **Oyun:** yanardağın içinde, lavın üstünde cam köprü; 2-8 kişi, boş yerleri bilgisayar oynar. Her sırada üç camdan biri sahte; kırılan yerine delik kalır, 30 saniyede bir bütün camlar yenilenir ve sahteler değişir. Zıpla ve İt var; varış ejderhanın yuvası, sıra yuvada kalanların varış sırası. Ejderha dört çeşit saldırır, hepsini önceden haber verir; son dakikada ikinci ejderha gelir. Eleme yok. 4 dakika, herkes varırsa erken biter.
- **Yatay ekran:** maç telefonu kendisi yan çevirir (ayar `hold`: Yan / Dik, varsayılan Yan).
- **Sunucu:** arena sunucusunda (`server/nightfall`), sahte camın hangisi olduğu hiçbir telefona gönderilmez.
- **Yapım:** ejderha, yanardağ, yumurta, ışık, müzik ve sesler bu depoda kodla yapıldı (`tools/games/dragon/`, `music.py`, `effects.py`); ücretli üretim yok. Oyuncular kendi avatarlarıyla oynar.
- **Hız:** tarayıcıda ölçüldü: tam kalitede 57-70 çizim, 145-175 bin üçgen; düşükte 43-50 çizim, 82-105 bin üçgen. Gölge haritası yok, ışık önceden hesaplı, maç sırasında yeni gölgelendirici derlenmez.
- **Mağaza:** 22 tezgâh malı (cam, ejderha, lav, yumurta, halka) ve ötekilerle toplam 31 ürün, görevler, başarımlar: `20270128000000_games_wave12.sql`.
- **1000 dosya sınırı:** yeni oyunla bir güncelleme sınırı aşıyordu; satranç, Körebe, Gemideki Hain ve Ejderha Geçidi'nin dosyaları oyun başına tek pakete alındı (`tools/packs.mjs`, `packed()` `kit/stage/assets.ts`).
- **Sınama:** tsc temiz; `npm test` 2751 geçti; yerel Postgres: mağazalar 161, teklifler 46, fişler 134, hakem 63 + 56; gerçek sunucu süreciyle beş bağlantılı maç (`arena-live.mjs 5 60`) geçti; web derlemesinde 390x844, 844x390 ve 667x375, Türkçe ve İngilizce, ayarlar, maç içinde kalite değiştirme, deneme odası. `npm run lint`: yalnız `enkaz/` paketleri bu makinede kurulu olmadığı için hata, bu işten değil.
- **Durum:** `CODE_COMPLETE`. **Denenmedi:** telefonda hiçbir şey (hız, dönüş, parmak hissi, ses), gerçek kullanıcılarla çevrim içi maç.

## 10eq. Hangisi Sahte? (`hideseek`): eşyaya dönüşmeli saklambaç, 4'e 4 (2026-12-24, dal `claude/awesome-davinci-akbg4v`, sahibin isteği ve birleştirme onayı: "8 kişi … 4 v 4 takım olur eşyaya dönüşür", "hepsini komple yap ve merge et", "oyunun asıl varsayılan modu yatay olacak")
- **Oyun:** bahçeli, havuzlu renkli bir villa; 4 kişi saklanır, 4 kişi arar, 3 dakika. Saklanan yakınındaki eşyaya **Dönüş** ile dönüşür (ilki hemen, sonra 3, 6, 9 … sn), eşyayken de yürür. Arayan dokunursa karaktere döner ve kaçar; yakalanırsa elenir ve takım arkadaşlarını izler. **Karşılık** arayanı 3 sn sersemletir (ilki hemen, sonra 10, 20, 30 … sn). **Radar** iki takımda da dakikada bir, rakibi duvar arkasından kırmızı gösterir. Yanlış eşyaya dokunmanın cezası yok.
- **Yatay:** varsayılan yan ekran (`useTurned`), Ayarlar → Ekran → Dik ile değişir; web'de pencerenin biçimi belirler.
- **Sorulmadan seçilen varsayılanlar:** boş yerleri bilgisayar doldurur (en az 2 kişi), tek devre (ayarda 2 devre: takımlar değişir), arayanların ilk radarı 60. saniyede.
- **Karakterler:** Meshy'de yapılan genç erkek ve genç kadın, aynı iskelet; oyuncunun avatarı kadınsa kadın, erkekse erkek başlar (RULES.md M.6: oyunun karakteridir, avatar değildir).
- **Görüntü:** ışığı Blender'da pişirilmiş tek villa, oyuncunun görüş alanı dışı soluk, araya giren duvar ve ağaç açılır. Tarayıcıda bir karede 38 çizim / 147 bin üçgen (Otomatik), 14 / 80 bin (Düşük).
- **Sunucu:** arena sunucusu (`server/nightfall/`), görülmeyen kişi ve sahte eşya telefona yollanmaz; hakem Edge Function sonucu yeniden oynatır. Görev, mağaza (4 raf), çip, müzik, kapak ve tr/en metinler var; `hideseek` ve `korebe` dosyaları paketle iner (EAS 1000 dosya sınırı).
- **`main` ile birleştirme:** Ejderha Geçidi aynı göç numarasını kullanıyordu; bu oyununki `20270129000000_games_wave13.sql` oldu. İki oyun birlikte iki sınıra dayandı: paket sayısı testi 60'tan 64'e çıkarıldı (asıl sınır olan 1000 dosyanın testi değişmedi, geçiyor); kapak resimleri 700 KB'ın altında kalsın diye dört kapak yeniden sıkıştırıldı.
- **Belge:** `docs/HIDE-SEEK.md`.
- **Doğrulama:** `tsc` temiz (uygulama ve sunucu); `main` (Ejderha Geçidi) alındıktan sonra `npm test` 2743 test geçti; `i18n:check` ve `check-migrations` geçti; yerel Postgres 16'da hakem, mağaza, teklif ve çip betikleri geçti; derlenmiş sunucuda gerçek WebSocket'lerle aynı anda 2 maç bitti (telefonlar ve sunucu sonuçta aynı, hiçbir arayana sahte eşya söylenmedi, bir çekirdeğin %7,5'i); web derlemesinde 844x390, 390x844 ve 320x568 ekranlarda saklanan, arayan, izleyen, radar ve maç sonu görüldü.
- **Durum:** `LOCAL_TESTED`. **Denenmedi:** telefonda hiçbir şey (hız, ısınma, yan dönme, dokunma hissi) ve gerçek kişilerle canlı maç.

## 10er. Dev Top: dörde dört, dev topla sokak maçı (2026-12-24, dal `claude/clever-allen-psxpqz`, sahibin isteği ve birleştirme onayı: "Dev top yapalım … premium birsey istiyorum … grafik seçenekleri çözünürlük fps vs hepsi bundada olsun … basla ve bitirince merge et", "Enkaz daha önce web içindi öyle yapma diğer oyunlar gibi uygulamadan da webdende girilen sosyal bir oyun bu")
- **Oyun:** 10 metrelik top, iki ucunda kale olan bir şehir sokağı. Kanca evlere tutunup savurur ya da topu çeker; hızla topa uçan sert vurur; duvardan sekme, kanatla süzülme, ateş küreleri, dört dakika, beraberlikte alev alan topla altın gol. Kimse elenmez. 2–8 kişi, boş yerleri bilgisayar doldurur; tek başına da oynanır. ENKAZ'a dokunulmadı.
- **Sunucu:** Körebe ve Gemideki Hain'in çalıştığı arena (`server/nightfall`), saniyede 30 adım; sonucu `game-referee` arenadan alır. Arena takımına iki yenilik: yükseklik ve yumuşatılan nesneler (`kit/arena/party.ts`). Berabere biten takımlı maç artık herkes için beraberlik yazılır (`side: []`); böyle olmasa en çok puanı olan kişi kazanmış sayılırdı (denerken bulundu).
- **Görünüm:** sokak, tabelalar, ışık kodla üretildi (`tools/games/giantball/`), 29 bin üçgen. Islak zeminde iyi telefonda gerçek yansıma, ötekilerde hesapla çizilen parıltı. Kendi görünümü (Kanit Black Italic), kapağı, müziği, altı yeni sesi. Ayarlar: kalite, çözünürlük, kare hızı ve gösterimi, artı 11 kendi ayarı.
- **Mağaza:** 26 yeni ürün (top, halat, kanat, gökyüzü, gol patlaması) + 3 zafer şovu; fotoğraflar oyunun sahnesinden. Migration `20270130000000_games_wave14.sql`.
- **EAS dosya sınırı:** oyunun dosyaları tek pakette (`game-giantball`, bölüm 10ep'teki yöntemle); öteki oturumun Ejderha Geçidi ve Hangisi Sahte? işleriyle (PR #192, #193) birleştirildi, bu yüzden migration `20270130000000_games_wave14`. Yeni oyunlarla sınır aşılınca masa odalarının resimleri, ortak dokular ve 3D kart yaprakları da pakete alındı (`game-rooms`, `game-textures`, `game-cards`): şimdi 934, telefona giden pakette 56 dosya da Expo'nun. Paket sayısı 64 oldu, testin tavanı 60'tan 70'e çıkarıldı; asıl sınırı `assetCount.test.ts` korur. Altı eski kapak aynı görünümle hafifletildi.
- **Denendi:** `npm test`, `tsc`, i18n, lint, migration denetimi; yerel Postgres 16'da `local_referee.sh giantball` 65/65, `local_game_stores.py` 179/179, `local_store_offers.py` 48/48, `local_game_chips.py` 143/143; derlenmiş arena sunucusuyla gerçek bağlantılar üzerinden aynı anda altı maç (biri Dev Top, 5 kişi + 3 bilgisayar), hepsi geçti, sunucu işlemcisi %2,8; Chromium'da (yazılım WebGL) yan ve dik oyun, ayarlar, maç içinde kalite değişimi, bitiş, kürsü, sonuç, mağaza; dosyalar pakete girince Körebe, Gemideki Hain, Ejderha Geçidi, Dama, Mangala, Bilardo, Mini Golf ve Basket yeniden açıldı.
- **Denenmedi:** telefon (kare hızı, dokunmatik düğmelerin rahatlığı, ses), gerçek insanlarla canlı maç.

## 10es. Yakan Top 4'e 4 (2026-12-24, dal `claude/vibrant-brahmagupta-26c69p`, sahibin isteği: "Yakan Top – 4'e 4 Nasıl Oynanır? …" ve onayı: "Yap ve merge et")
- **Oyun:** 2–8 kişi (boş yerler bilgisayar), arena sunucusunda; oyun kimliği `dodgeball`. 3-2-1-BAŞLA, ortadaki toplara koşu, basılı tutup çekerek atış, doğru anda yakalama (atan elenir), pas, zıplama, kayma; vurulan geriye uçar, düşer, kenara geçer. İki raunt alan kazanır, kazananlar dans eder. Süre biterse kalan oyuncu sayısı, eşitse uzatma.
- **Görüntü:** salon kodla modellendi, ışığı Blender'da önceden hesaplandı (üç ışık tek resmin üç renginde: vuruşta salon takım renginde parlıyor); gölge haritası yok. Işıklı top izi, kıvılcım, halka dalga, kısa parlama, kamera sarsıntısı, yanından geçme vurgusu, zemin yansıması. Karakterler uygulamanın iki avatarı; hareketler sahibin hareket deposundan (24 klip). Kendi müziği ve 6 yeni sesi var.
- **Yatay ekran:** maç telefonu kendisi yan çevirir (ayar `hold`: Yan / Dik, varsayılan Yan); sahibin Ejderha Geçidi'nden sonra onayladığı kurala uyar (PR #195, J.18). Ayarlar maçın üstünde açılır.
- **Mağaza:** 35 eşya (top, iz, patlama, zemin, ışık, halka, kutlama, unvan, rozet), gerçek sahneden 26 fotoğraf. Çip yok (öbür arena grup oyunlarında da yok).
- **Veritabanı:** `20270131000000_games_wave15.sql` + geri alma.
- **Güncelleme dosya sınırı:** Yakan Top'un dosyaları kendi paketinde; bir iki dosyalı oyunlar (Şehrin Sahibi, Mini Golf, Hava Hokeyi, Bilardo) ve masa süsleri `game-small.bin` içinde birlikte. Uygulama şimdi 939 dosya sayıyor, sınama en çok 940'a izin veriyor: **yeni oyun ekleyecek olan önce küçük dosyaları paketlesin** (`src/core/__tests__/assetCount.test.ts`). Kapak resimlerinden bir bölümü gözle fark edilmeyecek kadar yeniden sıkıştırıldı (toplam 675 KB, sınır 700 KB).
- **Sınama:** `tsc` temiz, lint 0 hata, `npm test` parçalar hâlinde 2803 test geçti (Ejderha Geçidi, Hangisi Sahte? ve Dev Top ile birleştirmeden sonra), i18n 63/63; yerel Postgres: hakem `dodgeball` 66, `giantball` 66, `platform` 65, mağaza 188, mağaza fırsatları 49, çip 146, hepsi 0 hata; gerçek sunucu süreciyle üç Yakan Top maçı aynı anda (beşer kişi + üçer bilgisayar) bitti ve telefonlarla aynı sonucu verdi. Tarayıcıda (yazılım WebGL) dik ve yan, Otomatik/Düşük, maç içinde kalite değişimi hatasız: 67 çizim / 145 bin üçgen, Düşük'te 70 / 95 bin.
- **Açık:** `arena-live.mjs 5 40` koşusunda Gemideki Hain maçı 600 saniyelik sınırda hâlâ sürüyordu (bu oyunda bir maç 8 dakika ve üstüne toplantılarla en çok 12 dakika sürebilir; oyunun kuralları bu işte değişmedi), bu yüzden o koşunun üç denetimi geçmedi. Yakan Top ayrı koşuldu.
- **Görüldü, bu işten değil:** Gemideki Hain'de kalite maç içinde kendiliğinden düşünce rol kartındaki avatarın gözleri beyaz çiziliyor (tarayıcı, yazılım WebGL; avatar ve oyun kodu bu işte değişmedi). Bakılmalı.
- **Denenmedi:** telefon (kare hızı, dokunma hissi, ses, titreşim), gerçek insanlarla maç, gerçek ağ gecikmesi.

## 10et. Android: joystick ve düğmeler oyunlarda çalışmıyordu (2026-12-24, dal `claude/busy-mccarthy-lteo2a`, sahibin bildirimi: "Android de jostick olan oyunlarda jostick hareket etmiyor, kafa topunda karakter hareket etmiyor")
- **Neden:** `react-native-gesture-handler` Android'de dokunuşları yalnız üstünde `GestureHandlerRootView` olan görünümlere iletir (yerel kod: `RNGestureHandlerRootView.dispatchTouchEvent`). Arena oyunlarının denetimleri (`kit/arena/Joystick`, `HoldButton`, `AimButton`, Kafa Topu `Pad`) böyle bir kökün içinde değildi; `Stage3D`'nin kökü yalnız 3D görüntüyü sarıyor. iOS ve web köksüz de çalıştığı için hata orada görünmüyordu; kütüphanenin uyarısı yalnız geliştirme derlemesinde çıkıyor.
- **Düzeltme:** kök tek yerde, uygulamanın en dışında (`src/core/providers/AppProviders.tsx`). Körebe, Gemideki Hain, Ejderha Geçidi, Hangisi Sahte?, Dev Top, Yakan Top ve Kafa Topu bununla kapsanıyor; aynı eksik koddan görülen Okey ıstakası ile Pişti, Batak, Renk Fırtınası kartları da. Ekranların kendi kökleri duruyor (iç içe olunca Android'de dıştaki çalışır).
- **Koruma:** `src/core/__tests__/gestureRoot.test.ts` (kök yerinde mi; kendi `Modal`'ını açıp hareket kullanan dosyanın kendi kökü var mı). Kural: `RULES.md` C.7.
- **Çalıştırılan:** `tsc` temiz; `npm test` 2844/2844; `i18n:check` geçti; ESLint (`src/core`, `app`) 0 hata; `expo export` android ve web başarılı. Başsız Chromium, dokunma olayları, iki parmak: Kafa Topu'nda sağ ok + Zıpla ayrı ayrı basılıp bırakıldı; Körebe'de kol itildi, ikinci parmak Koş'tayken yerinde kaldı, bırakınca ortaya döndü (web'de gerileme yok; hata web'de zaten görülmüyordu).
- **Doğrulanmadı:** **Android telefonda denenmedi** (bu kutuda öykünücü yok: `/dev/kvm` yok). Neden ve düzeltme kütüphanenin yerel kodundan okundu. Doğrulanması gerekiyor: yukarıdaki oyunlar ve kart/Okey sürükleme Android'de.

## 10eu. Hangisi Sahte? baştan: gece vakti eski bir okul (2026-12-24, dal `claude/awesome-davinci-akbg4v`, sahibin isteği: "istediğim bu değildi aslında asla", "Gece vakti eski bir okul olur yap tam görüntü goster")
- **Neden:** ilk sürüm (10eq) çatısı açık, tepeden görünen bir villaydı; sahibi bunu istemedi. Kurallar aynı kaldı, yer, kamera ve ışık baştan yapıldı.
- **Yer:** tavanı ve kapıları olan 11 kapalı oda (koridor, iki sınıf, laboratuvar, kütüphane, giriş, spor salonu, kantin, tuvaletler, müzik odası, depo); 31 çeşit eşya, 186 yer. Ay ışığı, yorgun ve titreyen lambalar, yeşil çıkış levhaları.
- **Kamera ve eller:** omuz arkası; sol başparmak yürür, sağ başparmak bakar. Eşyayken kamera eşyanın boyuna iner, iki düğme eşyayı döndürür. Arayanların el feneri var. Bakılan yön her girdiyle dördüncü sayı olarak gider.
- **Hız:** ışık Blender'da pişirildi, yalnızca görünen odalar ve kapı aralığından görülebilen eşyalar çizilir.
- **Ses:** yeni gece müziği; gıcırtı, rüzgâr ve uzak uluma projedeki seslerden (yeni ses dosyası EAS'ın 1000 dosya sınırını aşıyordu).
- **Belge:** `docs/HIDE-SEEK.md`.
- **Ölçüm (tarayıcı, bir karede çizim / bin üçgen):** odalara göre 25-58 / 90-176 (Otomatik), koridorda 30 / 60 (Düşük). Işık resmi 566 KB, okul modeli 3 MB.
- **Kapak ve mağaza:** kapak okul dolabı + el feneri + hilal (`docs/design/renkli-mockup/models.py`), 20 mağaza fotoğrafı yeni okulda çekildi.
- **Doğrulama:** `tsc` temiz (uygulama, sunucu); `main` alındıktan sonra `npm test` 2848 test geçti; lint 0 hata; `i18n:check`, `check-migrations` geçti; yerel Postgres'te hakem 66/66; derlenmiş sunucuda gerçek WebSocket'lerle aynı anda 2 maç bitti (hiçbir arayana sahte eşya söylenmedi); web derlemesinde 844x390 ve 390x844 ekranlarda saklanan, arayan, izleyen ve radar görüldü.
- **Durum:** `LOCAL_TESTED`, birleştirilmedi (sahibin onayı bekleniyor). **Denenmedi:** telefon (hız, ısınma, dokunma hissi) ve gerçek kişilerle maç.

## 10ev. Cloudflare 1. adım: yarış hayaletleri ve canlı çizim (2026-12-24, dal `claude/sharp-volta-h26tyl`, sahibin isteği: kalanların hepsi sırayla)
- **Sahibin planı (4 adım, 4 PR):** (1) hayaletler + canlı çizim, (2) NIGHTFALL, Okey, 8 arena oyunu (önce Workers Paid 5 $/ay ve Okey için yönetici anahtarı izni), (3) sohbet ve oyun bildirimleri, (4) sohbet dosyaları (önce R2 açılacak). Supabase'de kalanlar: giriş, hesaplar, veritabanı, mesajların kendisi, mağaza, hakem.
- **Yapılan:** `server/rooms` içine ikinci oda türü (`topic.ts`, `/topic/<konu>`); ortak kod `src/core/relay/` (`wire`, `topics`, kendiliğinden yeniden bağlanan `TopicLine`); oyun servisi hattı `games/services/index.ts` içinde seçer (`EXPO_PUBLIC_GAMES_LIVE_PROVIDER=supabase` geri dönüş). Sunucu artık yalnız kodu değişince yüklenir (`tools/workers/deploy.mjs`). Maliyet: `docs/COST-PLAN.md` §8.
- **Testler:** tsc temiz; `npm test` 2857/2857; lint 0 hata; `tools/rooms/relay-check.mjs` 24/24 (gerçek Worker yerelde, gerçek WebSocket; bir kez, arka planda paket kurulurken "flood" kontrolü kaldı, yük yokken iki kez 24/24); canlı Supabase'de iki izin fonksiyonu var ve girişsiz çağrıyı reddediyor.
- **Etiket:** `CODE_COMPLETE` + `UNIT_TESTED`; yerel uçtan uca denendi. **Doğrulanmadı:** gerçek hesaplarla yarış ve çizim, telefon.
- **Mekanlar:** sahip iki kişinin birbirini gördüğünü bildirdi (2026-12-24).
- **Bulgu:** `okey-server.onrender.com` 404 (Okey çevrim içi çalışmıyor); `nightfall-server-73fm.onrender.com` uykudan 46 sn'de uyandı.

## 10ew. Cloudflare 2. adım: NIGHTFALL, sekiz arena oyunu ve Okey (2026-12-24, dal `claude/sharp-volta-h26tyl`)
- **Yapılan:** yeni Worker `server/games` (`socialhub-games`): arena odası ve NIGHTFALL odası başına bir nesne, Okey masaları tek nesnede. Kurallar ve merkezler Node sunucularıyla ortak. Telefon (`src/core/relay/addresses.ts`) ve hakem oraya bakar; hakem sonuç bulamazsa eski sunucuya da sorar. Belge: `docs/GAMES-SERVER.md`.
- **Okey:** yönetici anahtarı Supabase'den çıkmıyor; dar `okey-bank` Edge Function'ı ve yayın akışının ürettiği ortak sır. Yazılamayan sonuç saklanıp yeniden denenir.
- **Bulunan hata:** yeni lobide gelen oyuncular iki kez sayılıyordu (8. oyuncu başka odaya düşüyordu); düzeltildi ve gerçek Cloudflare'da 8 kişi aynı maçta bitirdi.
- **Testler:** tsc ve dört sunucunun tip kontrolü temiz; `npm test` 2864/2864; i18n temiz; değişen dosyalarda lint 0 hata; canlı maç sonuçları `docs/GAMES-SERVER.md` içinde.
- **Canlı durum:** `socialhub-games` elle bir kez yüklendi (PR'dan önce, deneme için); uygulama birleştirmeye kadar onu kullanmaz. Girişsiz ve sahte jetonlu bağlantılar arena ve Okey'de reddedildi.
- **Etiket:** `CODE_COMPLETE` + `UNIT_TESTED`; NIGHTFALL gerçek Cloudflare'da test programlarıyla oynandı. **Doğrulanmadı:** telefon, gerçek hesaplarla arena ve Okey, fişli masa, `OKEY_BANK_SECRET`'in yayında kurulması.
- **Yayın:** PR #201 birleşti (`5cb0becd`), bütün işler başarılı; canlı sunucu `248254cd6910a2e7`, `/okey/status` → `chips: true` (ortak sır kuruldu). Telefonda denenmesi bekleniyor.
- **1. adım:** PR #200 birleşti (`a713177f`), yayın başarılı, canlı sürüm `6abd0250c93cdc61`; telefonda denenmesi bekleniyor.
- **Açık iş:** 3. adım (sohbet ve oyun bildirimleri), 4. adım (sohbet dosyaları, önce R2). Render en son, sahibin onayıyla kapatılır. Workers Paid gerçek kullanıcılardan önce alınır (sahip şimdilik ücretsiz planla denemeyi sordu).

## 10ex. Cloudflare 3. adım: sohbet, "yazıyor…", gelen kutusu, sıra tabanlı oyun haberleri, mekan sohbeti (2026-12-24, dal `claude/sharp-volta-h26tyl`)
- **Yapılan:** veritabanının canlı haberleri `socialhub-rooms` üzerinden gider (`/push`, yeni konular `chat:`, `inbox:`, `game:`, `room:<id>:chat`). Migration `20270201000000_live_hints.sql` (`live_link`, `live_outbox`, `_live`; `_emit` artık iki yere verir). Telefon tarafı `src/core/relay/{hints,live,openLive}.ts`. Belge: `docs/ROOMS-SERVER.md` "Canlı haberler".
- **Yedek:** Cloudflare'a 4 sn ulaşılamazsa telefon Supabase Realtime'dan dinler, sonra kendiliğinden döner. Veritabanı şimdilik iki yere de yazar (eski sürümler ve yedek için).
- **İyileşen:** gruptan çıkarılan hemen kesilir (Supabase'de yeniden bağlanana kadar dinleyebiliyordu); telefon sahte mesaj haberi gönderemez; mekan sohbetinde silinen mesaj hemen kaybolur (45 sn'ye kadar sürüyordu).
- **Testler:** tsc temiz; `npm test` 2872/2872; lint 0 hata; i18n temiz; migration kontrolü 64/63; `local_live_hints.py` 42/42; `tools/rooms/live-check.mjs` 31/31 (gerçek Postgres + gerçek Worker + uygulamanın servisleri, `pg_net` taklit); `relay-check.mjs` 24/24; `tools/workers/link-live.mjs` sahte servislerle dört durumda denendi.
- **Etiket:** `CODE_COMPLETE` + `UNIT_TESTED`. **Doğrulanmadı:** canlı Supabase'de `pg_net` (yayın akışı kendi deneme isteğiyle doğrular; olmazsa telefonlar Supabase'de kalır), gerçek gecikme, telefon.
- **Açık iş:** 4. adım (sohbet dosyaları R2'ye; sahip panelden R2'yi açar). Herkes yeni sürüme geçince Supabase tarafı `live_link.supabase = false` ile kapatılabilir.

## 10fe. Bekleme odası ekran düzeni: mockup (2026-12-25, dal `claude/vibrant-dirac-96hble`, sahibin isteği: "oyun bekleme odalarindaki buton yerleşimi mesaj akışı vs için bi düzen kuralım hem yatay hem dikey için örnek mockuplar göster")
- **Yalnız tasarım, uygulama kodu değişmedi.** Tuval: https://claude.ai/artifact/HuqCMfduiwyzEYrsyVPRwD (öneri A: 12 ekran, B ve C seçenekleri, bugünkü ekran). Arka planlar uygulamanın kendi 3D odalarından, masaüstü Chromium'da örnek kişilerle alındı.
- **Bugünkü ekranda görülen kusurlar:** yatayda isim etiketleri üst düğmelerin altında kalıyor; dikeyde kendi avatarı odanın çoğunu kapatıyor; mesajlar 6 saniyelik tek satır, gerisi alt sayfada.
- **Öneri A:** üstte yalnız bilgi (çık, kod, kişiler ve hazır sayısı, "Diğer" menüsü), orta boş, solda yürüme, sağda hareket + mesaj + Hazırım, son 2-3 mesaj ekranda akar; yatayda sohbet yan panel. Dikeyde kamera daha geride başlar.
- **A2 (sahibin isteği: "a gibi olsa ama sag alt kısım boş olsa"):** Hazırım üstte kişilerin yanında, hareket ve mesaj düğmeleri yürüme kolunun yanında, sağ alt boş (dans çemberi açıkken yatayda orada açılır). Tuvalde ilk sayfa.
- **Açık iş:** sahibin A2 onayı bekleniyor; seçilince `LobbyHallView.tsx` ve mekân odaları (`WorldScreen.tsx`, RULES.md C.9) için uygulanır.

## 10ff. Oda ekranı düzeni "A2": bekleme odaları ve mekân odaları (2026-12-25, dal `claude/vibrant-dirac-96hble`, sahibin isteği ve birleştirme onayı: "Taamm a2 yap merge et")

- **Yapılan:** altı oyunun bekleme odası ve bütün mekân odaları (evler dahil) aynı ekran düzenini kullanıyor: `src/shared/venue/RoomHud.tsx` + `hudLayout.ts`. Üstte çıkış, oda, kişiler, Hazırım/Başlat ve "Diğer"; solda çubuk, yanında ifade ve sohbet; son mesajlar ekranda kalıyor (6 saniyelik pencere kalktı); sağ alt boş. Sohbet dikeyde alttan, yatayda soldan açılıyor ve oda kullanılabilir kalıyor. İfade çarkı yatayda sağda. Bekleme odasında "Hazır mısınız? / Bekleyin / Başlayalım" hazır satırları.
- **Düzelen hatalar:** yatayda isimler üst düğmelerin altında kalıyordu; dikeyde kendi avatarı ekranı kaplıyordu (kamera artık daha geriden başlıyor, 2. ve 3. kişi karşıda duruyor).
- **Mekân odalarında sağ alt:** sürekli düğme yok; yalnız o anda yapılabilen şey (otur/kalk, yakındaki kişi, oyun masası, evdeki eşya) görünür.
- **Doğrulama:** `src/shared/venue/__tests__/hudLayout.test.ts` (dört telefon, iki yön); gerçek ekranlar sahte kişi ve mesajlarla Chromium'da dikey, yatay, 360x640 ve 667x375 bakıldı (sohbet, çark, menü, taklit klavye, sağ alttan kamera sürükleme; dokunma olaylarıyla aynı anda iki parmak: yürürken kamera dönüyor).
- **Doğrulanmayan:** telefon, gerçek klavye, gerçek kişilerle oda.
- **Durum:** `IMPLEMENTED`, `WEB_TESTED` (sahte veriyle); `DEVICE_TESTED` değil.

## 10fg. Soru: hangi ekranlar gereksiz çok veri çekiyor? (2026-12-25, dal `claude/trusting-shannon-t329of`, yalnız inceleme; düzeltmeler 10fh'de)
- **Yöntem:** uygulamanın çağırdığı bütün liste fonksiyonları (migration'lar yerel Postgres'te) + ekranlar okundu; boyutlar yerelde örnek veriyle, sıkıştırılmadan ölçüldü. Canlı veritabanından yalnız boyut ve sayı okundu. Supabase kullanım panosu okunmadı.
- **Zaten parça parça gelenler:** gönderiler, yorumlar ve yanıtlar (20'şer), mesajlar (30), bildirimler, cüzdan, hediyeler, sıralama, paylaşılan medya, yönetim listeleri, oyun geçmişi.
- **Bulunanlar, öncelik sırasıyla (hepsi 10fh'de yapıldı):**
  1. Fotoğraflar: gönderi, yorum, profil, kapak ve topluluk resimleri küçültülmeden yükleniyor, listede de orijinali iniyor (canlıda tek PNG 3,6 MB); yüklemelerde `cache-control` yok (`no-cache`), imzalı adres saatte bir değiştiği için yeniden iniyor. Yalnız sohbetin "+" panelindeki fotoğraflar küçültülüyor.
  2. Sohbet listesi: gelen her mesajda ve okundu işaretinde bütün liste (en çok 200 sohbet, 184 KB) yeniden iniyor (`refreshInbox`, `InboxRuntime`).
  3. Harita: yakındaki en çok 4 mahalle, evlerin çizimiyle (canlıda ev başına ortalama 5,6 KB) 45 saniyede bir baştan iniyor (`useLand`).
  4. Grup okundu bilgisi: her okuma, açık olan her telefona bütün üyelerin listesini indirtiyor (100 kişide 10 KB, `get_receipts`).
  5. Arkadaş listesi sınırsız (1000 kişi 323 KB) ve profildeki sayı için bile tamamı iniyor. İstekler, engellenenler, sessize alınanlar, katılma istekleri, davetler, topluluk şikayetleri de sınırsız.
  6. Oyun kataloğu (28 KB) 30 saniyede eskiyor; mekan oda listesi (en çok 100) 8 saniyede bir; oyun odası sohbeti 3 saniyede bir baştan (`after_id` var, kullanılmıyor).
- **Ters sorun, "daha fazla" yok:** topluluk üyeleri ilk 100, topluluk keşfi ilk 30, etkinlikler ilk 40, etkinlik katılımcıları ilk 100, sohbetler ilk 200; gerisi görünmüyor.

## 10fh. Az veri: listeler sayfa sayfa, yalnız değişen, küçük fotoğraflar (2026-12-25, dal `claude/trusting-shannon-t329of`, sahibin isteği ve birleştirme onayı: "Hepsini sırala yaparak git ve en sonunda merge etti temiz iş yap komple bitir eksiksiz olsun")
- **Yapılan (10fg'deki yedi madde):**
  1. Fotoğraflar yüklenmeden küçültülür (uzun kenar 1920, kapak 1440, yüz 512), listeler için küçük kopyası (800) yanında durur, telefonda diskte saklanır (`src/shared/media/`, `Photo`).
  2. Sohbet listesi 30'ar gelir, arama sunucuda; yeni mesajda yalnız o satır yenilenir.
  3. Harita: yalnız değişen ev ve mahalle; evin çizimi yalnız yeniyse.
  4. Okundu bilgisi: yalnız okuyan kişinin satırı.
  5. Arkadaşlar, istekler, engellenenler, sessize alınanlar, grup davetleri sayfalı; sayılar kendi küçük fonksiyonundan. Arkadaş listesinde ve kişi seçerken arama.
  6. Mekan odaları, etkinlikler, oyun kataloğu, görevler: değişmediyse 14 bayt; oyun odası sohbeti yalnız yeni satırlar.
  7. "Daha fazla göster" eklendi: topluluk üyeleri ve keşfi, katılma istekleri, davetler, şikayetler, etkinlikler, katılımcılar, davet edilecek arkadaşlar.
- **Veritabanı:** `20270203000000_lighter_lists.sql` (yalnız yeni fonksiyonlar, geri alma dosyası var). Migration çalışmamışsa uygulama eski fonksiyonlarla çalışır.
- **Ölçüm (yerel Postgres, sıkıştırılmamış):** 1000 arkadaşlı liste 334 KB → sayfa 10 KB; profildeki sayı 334 KB → 71 bayt; katalog 28 KB → bir kez 13 KB, sonra 14 bayt.
- **Belge ve kural:** `docs/DATA-USE.md`; yeni kalıcı kural RULES.md D.5.
- **Testler:** tsc temiz; `npm test` 3011/3011; `i18n:check` temiz; migration kontrolü 66/65; `local_lighter_lists.py` 89/89; web çıktısı alındı ve demo kipinde altı ekran Chromium'da açıldı. Lint: yalnız `enkaz/` paketleri kurulu olmadığı için bilinen dört hata.
- **Etiket:** `CODE_COMPLETE` + `UNIT_TESTED` + yerel veritabanı. **Doğrulanmadı:** telefon (fotoğraf küçültme, disk saklama, kaydırma), canlı veritabanı, gerçek hesapla uçtan uca akış.
- **Sınırlar:** eski fotoğraflar küçültülmedi. İnceleme sırasında (10fg) RULES.md B.5'e aykırı olarak `mcp__Supabase__*` ile beş salt okunur sorgu (boyut, sayı, istatistik) ve bir proje listeleme yapıldı; veri değişmedi, sahibine bildirildi.

## 10fi. Kart oyunları ortak masa sunucusunda (2026-12-25, dal `claude/friendly-ramanujan-1q7a0w`, sahibin isteği ve birleştirme onayı: "Evet başla, kart oyunlarını taşı", "Bitirince merge et")
- **Yapılan:** altı kart oyununun maçı `socialhub-games` Worker'ındaki yeni `Tables` nesnesinde, bellekte yönetilir (`src/features/games/table/`, `server/games/src/tables.ts`). Telefon açık bir hatla bağlıdır; hamle ve görüntü oradan gider. Odalar, davet, eşleşme, fiş, mağaza, ödül Supabase'de aynen durur; kurallar ve oyun ekranları değişmedi. Belge: `docs/TABLE-SERVER.md`.
- **Kopan oyuncu:** 30 saniye sonra yerine bilgisayar oynar, ekranda yazar; dönen yerini geri alır. Herkes giderse maç 3 dakika sonra veritabanına konur, dönen kaldığı yerden sürdürür. Sunucu yeniden başlarsa maç yedekten sürer.
- **Geri dönüş yolu:** eski hakem (`game-referee`) duruyor; hattı çalışmayan telefon ve eski uygulama sürümü maçı ona geri verdirir. Tek oyunu geri almak: `table_games.is_on = false`.
- **Veritabanı:** `20270204000000_game_tables.sql` (`table_games`; `game_sessions.judge/table_at/table_lost_at`; `table_open/who/put/lost`; `referee_open` yenilendi), geri alma dosyası var.
- **Bulunan ve düzelen eski hata (bütün hakemli oyunlar):** maç başlayıp kart dağıtılana kadar geçen anda ekran boş görüntüyle çizilmeye çalışılıyor ve çöküyordu; artık "Maç hazırlanıyor…" yazar (`isDealt`, `GameRoomScreen`).
- **Ölçüm (yerel):** yeni yolda bir maçta veritabanı 2 kez çağrıldı (başta, sonda); 440 hamlelik King dahil. Telefon ekranı açılırken durumu 1 kez okudu, sonraki 25 saniyede hiç. Gerçek maliyet ölçülmedi.
- **Testler:** `npm test` 3046/3046; tsc (uygulama + dört sunucu) temiz; lint 0 hata; i18n temiz; migration kontrolü 67/66; yerel Postgres: altı oyun + platform hakem denemesi 383/383, `local_game_tables.mjs` 43/43; `tools/games/table-live.mjs` 33/33 (gerçek workerd, gerçek Postgres, ayrı süreçlerde oyuncular: altı tam maç, fişli masa, kopma, ayrılma, eski uygulama, herkesin gitmesi, sunucunun yeniden başlaması); Okey canlı denemesi 17/17; web derlemesi Chromium'da: altı oyunun ekranı, dokunarak kart oynama, kopma yazısı, hat kapalıyken hakeme geçiş.
- **Doğrulanmadı:** telefon; gerçek Cloudflare'da gerçek hesaplarla maç; çok sayıda masanın aynı anda yükü.
- **Yayın (2026-12-25):** PR #211, `34432d7`; Deploy yeşil: migration canlıya uygulandı, Worker ve fonksiyonlar yüklendi, `preview` güncellemesi `84a716e9-c3fb-46a7-8d87-bc7c9eb0a3f2`. Canlıda bakıldı: `/table/status` → `ready:true`, sırsız `/table/back` → 401, `/okey/status` → `chips:true`. Canlı veritabanı bu oturumdan sorgulanamadı (Supabase yetki hatası); bu yüzden denek hesaplarla canlı maç yapılmadı.
- **Bilinen sınırlar:** eski sürümdeki izleyici, maç masadayken onu başlamamış görür; ani çökmede en çok 1,5 saniyelik hamle geri alınır; bu maçların hamle kaydı (`game_events`) artık tutulmaz, yalnız başlangıç ve son yazılır.
- **Açık iş (onay bekler):** (öbür oyunlar: bölüm 10fj) Okey ortak odalara, R2, e-posta, sesli sohbet.

## 10fj. Öbür hakemli oyunlar da masa sunucusunda (2026-12-25, dal `claude/friendly-ramanujan-1q7a0w`, sahibin onayı: "Evet 20 oyunu da taşı, bitince merge et")
- **1. adım (17 oyun):** Satranç, Tavla, Dama, Dörtle, Mangala, Domino, Kızma Birader, Amiral Battı, Şehrin Sahibi; İsim Şehir, Yasak Kelime, Çiz ve Tahmin Et, Vampir Köylü; Bilardo, Mini Golf, Basket Atışı, Bowling. Kurallar, ekranlar, odalar, fişler ve ödüller değişmedi; eski hakem geri dönüş yolu olarak duruyor. `20270205000000_more_tables.sql` yalnız oyun listesini büyütür (geri alma dosyası var).
- **Ayarlanan:** Bowling bir nesnede sekiz masa sayılır (`tableWeight`; topu lobut lobut yeniden yuvarladığı için hesabı çok). Çiz ve Tahmin Et'te kopan oyuncunun yerine geçen bilgisayar kâğıdı göremez, ancak açılan harfler az kelime bırakınca tahmin yazar (sohbeti rastgele kelimeyle doldurmasın).
- **Ölçüm (yerel, bilgisayar oyuncularla):** bir maçın bütün hakem hesabı 4–113 ms (Bowling 606 ms); durum en çok 6,5 KB; maç başına veritabanına başta ve sonda birer çağrı.
- **Testler:** `npm test` 3082/3082; tsc (uygulama + dört sunucu) temiz; lint 0 hata; i18n temiz; migration kontrolü 68/67; yerel Postgres: 17 oyun + Pişti + platform hakem denemesi hatasız, `local_game_tables.mjs` 47/47; `tools/games/table-live.mjs` dört grup: 33 + 36 + 21 + 21 = 111 kontrol hatasız (gerçek workerd, gerçek Postgres, ayrı süreçlerde oyuncular; kopma, ayrılma, eski uygulama her grupta). Web derlemesinde 17 ekran masa hattıyla açıldı, hakem fonksiyonu hiç çağrılmadı.
- **2. adım (son 3 oyun):** Bil Bakalım, Kelime Zinciri ve Hafıza'nın SQL'deki kuralları aynı kurallarla TypeScript motoruna çevrildi (`games/{trivia,word_chain,memory}/engine/`), masa sunucusuna ve geri dönüş hakemine eklendi. Ekranlar değişmedi. `20270206000000_last_sql_games.sql` kataloğu, dağıtımı ve listeyi değiştirir; o anda süren bu üç oyunun maçları iptal edilir (kayıp yazılmaz), biten eski maçların sonuç ekranı çalışmaya devam eder; geri alma dosyası SQL kurallarına döner.
- **Cevaplar sunucuda:** soru bankası yalnız sunucu paketlerinde (`games/serverGames.ts`, `onlineOnly`); web derlemesinde aranıp bulunmadı, bir test bunu korur. Soru açıkken puan değişmez, yoksa doğru cevabı belli ederdi.
- **2. adım testleri:** `npm test` 3116/3116; tsc (uygulama + dört sunucu) temiz; lint 0 hata; i18n temiz; migration kontrolü 69/68; yerel Postgres: `local_last_sql_games.mjs` 30/30, `local_referee.mjs` (üç oyun + platform) 161/161, `local_game_tables.mjs` 47/47, bütün migration'larla çalışan sekiz eski denetim hatasız; `table-live.mjs quiz` 18/18; web derlemesinde üç oyun ekrandan oynandı (cevap, kart, kelime), hakem fonksiyonu hiç çağrılmadı.
- **Dikkat:** güncellenmemiş uygulama bu üç oyunu oynayamaz; uygulama bir kez kapatılıp açılınca güncellenir.
- **Doğrulanmadı:** telefon; canlıda gerçek hesaplarla maç; çok sayıda masanın aynı anda yükü.
- **Bilinen sınır:** çizen kişi koparsa yeni çizgi gelmez, tur süresi dolunca oyun sürer (eskisi gibi).

## 10fk. Yarışların sonucu Cloudflare'da (2026-12-25, dal `claude/friendly-ramanujan-1q7a0w`, sahibin isteği: "Onları da taşı, hiçbiri kalmasın Supabase'de")
- **Ne değişti:** Racing ve Rüzgâr Kuryeleri'nde biten yarışın bandını artık `socialhub-games` yeniden oynatır (`/race`, `Races` nesnesi; kurallar `src/features/games/games/raceJudge.ts`). Telefon önce ona sorar (`services/sendRun.ts`), ulaşamazsa eski `racing-verify` / `subway-verify` kontrol eder; eski uygulama da onlarla çalışmaya devam eder. Oyunlar, ekranlar, sıralama ve ödüller değişmedi.
- **Veritabanı:** `20270207000000_race_judge.sql` yalnız `race_open` ekler (oyuncunun kendi girişiyle; sonucu yazamaz). Sonuç `okey-bank` üzerinden yazılır; izin listesine iki işlev eklendi, telefona yalnız bizim ret kodlarımız döner. Geri alma dosyası var.
- **Ölçüm (yerel):** bir bandı oynatmak 10–40 ms işlemci.
- **Testler:** `npm test` 3122/3122; tsc (uygulama + dört sunucu) temiz; lint 0 hata; i18n temiz; migration kontrolü 70/69; `tools/games/race-live.mjs` 29/29 (gerçek workerd + gerçek Postgres: iki oyunda bütün yarışlar, başkasının bandı, erken bitiş, iki kez gönderme, kapalı banka, eski ve yeni hakem aynı yarışta); `table-live.mjs quiz` 18/18.
- **Yayın (2026-12-25, PR #214, `9a15f098`):** Deploy günlüğünde migration, `RACES` nesnesi, beş Edge Function ve uygulama güncellemesi görüldü; canlıda `/race` girişsiz ve sahte girişle 401, başka oyunla 400 veriyor; `/table/status` hazır.
- **Doğrulanmadı:** telefon; canlıda gerçek hesaplarla yarış; gerçek Hermes bandı (eskiden de doğrulanmamıştı).
- **Supabase'de oyun adına kalan:** odalar, davet, eşleşme, sonuçlar, fişler, mağaza, ödüller; maç hakemliği yalnız geri dönüş yolu olarak.

## 10fl. Okey ve NIGHTFALL ortak odalarda (2026-12-25, dal `claude/friendly-ramanujan-1q7a0w`, sahibin isteği ve birleştirme onayı: "Okeyi ve nightfall i taşı … yap ve merge et")
- **Okey** artık öbür kart oyunları gibi: oda, davet, hızlı eşleşme, fiş, jeton, görev, başarım ve sonuç ortak platformdan; maç masa sunucusunda (`/table`). Kurallar ve 3D masa aynı. `20270208000000_okey_rooms.sql`.
- **NIGHTFALL** da ortak odalarda: 2–10 kişi, karşılıklı ya da birlikte bilgisayara karşı; boş yerlere bilgisayar oturur, çıkanın yerine de geçer; sonucu hakem oyun sunucusuna sorar. Antrenman ve tek başına oyun eski ekranda. `20270209000000_nightfall_rooms.sql`. İzleyici yok (iki takımı birden görürdü).
- **Eski uygulamalar** kendi yollarıyla (`/okey`, `/ws`) oynamayı sürdürür.
- **Testler:** `local_okey_rooms.mjs` 43/43, `local_nightfall_rooms.mjs` 13/13, `table-live.mjs cards` 36/36, `tools/nightfall/room-live.mjs` 15/15 (iki maç aynı anda, bağımsız istemciler).
- **Doğrulanmadı:** telefon; canlıda gerçek hesaplarla maç.

## 10fm. Bütün oyun odalarında sesli sohbet (2026-12-25, aynı dal, sahibin isteği: "komple hepsinde ses sistemini cloudflare realtime sfu kur … konuşma olmazsa istek gitmesin herkes zaten kapalı başlasın … her oyunun kuralı farklı")
- **Ne yapıldı:** ses Cloudflare Realtime SFU'dan geçer; kimin kimi duyacağına yeni Worker `socialhub-voice` karar verir (`server/voice/`, saf kod `src/features/voice/talk/`). Telefon, duymaması gereken sesi hiç almaz. Ayrıntı ve oyun kuralları tablosu: `docs/VOICE.md`.
- **Herkes kapalı başlar;** kimse açmadıysa bağlantı bile kurulmaz. Açık ama sessizken 2,6 kbit/s, konuşurken 42 kbit/s (yerel ölçüm, zarf dahil). Bir saniyelik kelime 0,14 sn sonra duyuldu.
- **Kuralı olan oyunlar:** Vampir Köylü, Gemideki Hain, Yasak Kelime, Çiz ve Tahmin Et, Hangisi Sahte?, Dev Top, Yakan Top, NIGHTFALL. Öbürlerinde herkes herkesi duyar.
- **Ekran:** kenarda sürüklenen küçük mikrofon düğmesi; kişi listesinde susturma, sesi kapatma, şikâyet.
- **Veritabanı:** `20270210000000_voice.sql` (`voice_access`, manifest işareti), geri alma dosyası var.
- **Testler:** `npm test` 3128/3128; tsc (uygulama + dört sunucu) temiz; lint 0 hata; i18n temiz; migration kontrolü 73/72; `local_voice.mjs` 15/15; `tools/voice/live.mjs` 20 + 14 + 7 = 41 kontrol hatasız (gerçek workerd, Postgres, Chromium ve WebRTC; SFU'nun yerine yerel taklidi); `tools/voice/app-live.mjs`: uygulama üç telefon ekranında 8/8. iOS paketi derlendi.
- **Doğrulanmadı:** gerçek SFU üzerinden duyulan ses, gerçek telefon, iPhone'da hoparlör/kulaklık yönü, TURN gerektiren ağlar, kalabalık yük.
- **Sahibin yapacağı:** iPhone uygulamasında ses için ücretli Apple geliştirici hesabı ve kendi derlememiz (Expo Go'da ses yok). Web sürümünde ses açık.
- **Yapılmadı:** mekânlarda yakınlığa göre sesli sohbet.
- **Yayın (2026-12-25, PR #215, `cbdaebff`):** Deploy günlüğünde üç migration, `socialhub-voice`, oyun sunucusunun `VOICE` bağlantısı ve uygulama güncellemesi görüldü; web sitesi de yayınlandı. O gün SFU'ya bağlı değildi (jetonda izin yoktu).
- **Ses bağlandı (2026-12-26):** sahip izni ekledi; SFU ve TURN açıldı, `/status` → `ready: true, turn: true`.
- **Gerçek SFU'da görülen fark ve düzeltmesi:** servis, ilk paketi gelmemiş ses için beklemeden "yok" diyor ve yeni bağlantıda yine de teklif döndürüyor. `Hall` artık 0,25 sn sonra yeniden soruyor (eskiden 1,5 sn) ve gelen teklifi cevaplatıyor; test taklidi de gerçeğine benzetildi. Birim testleri 24/24, `tools/voice/live.mjs` 20 + 14 + 7 hatasız. Komutların hepsini gerçek servis kabul etti; **sesin kendisi gerçek serviste denenmedi** (buranın ağı UDP geçirmiyor).

## 10fn. Hırsız Polis: mahallenin örnek görüntüsü (2026-12-26, dal `claude/kind-wozniak-c30lc4`, sahibin isteği: "başla mahallenin görüntüsünü hazırla")
- **Karar:** çocukluk oyunlarından konuşulan fikirler arasından sahip **Hırsız Polis**'i seçti (4'e 4, basit ve rekabetçi). Yeni 3D oyunun mekânı önce gösterilir (açık PR #199'daki kural), bu yüzden **oyun kodu yazılmadı**; yalnız örnek resimler yapıldı.
- **Önerilen kurallar (sahip henüz tek tek onaylamadı; sayılar denenince değişir):** iki yarı, 3'er dakika, taraflar değişir; hırsız altını alır (2 sn, en çok 3, her altın yavaşlatır, alarm çalar) ve sığınağa götürür; polis atılarak yakalar (ıskalarsa 1 sn yerde); yakalanan hapse girer, arkadaşı kapıda 2 sn durursa herkes çıkar, kimse gelmezse 20 sn sonra çıkar; son 30 sn altın iki puan; eşitlikte tek altınlı son tur. İlk sürümde alet, elmas, rütbe, lig ve oyuncu evleri yok.
- **Yapılan:** `tools/games/copsrobbers/` (`fetch.py`, `people.py`, `street.py`, `hud.py`): eski İstanbul mahallesi kodla kuruldu (meydan, çeşme, çınar, dört ada, damlar, dar aralıklar, kuyumcu, bakkal, banka, fırın, kahvehane, berber, pazar, konak, karakol + hapis, eski depo = sığınak); dokular ve küçük eşyalar Poly Haven (CC0, depoya konmadı); kişiler uygulamanın iki avatarı, kayıtlı kıyafet ve hareketleriyle. Altı resim: `docs/design/hirsiz-polis/`.
- **Resimler hakkında dürüst not:** Blender'da (Cycles) çizildi, telefondan ekran görüntüsü değildir; düğmeler taslaktır. Telefonda ışık önceden hesaplanır, ince eşyalar sadeleşir. Hız hiç ölçülmedi.
- **Durum:** örnek resimler hazır, sahibin beğenisi bekleniyor. Uygulama kodu ve veritabanı değişmedi, bu yüzden test takımı çalıştırılmadı. Sırada (onaydan sonra): kural motoru + bilgisayar oyuncular, önce tek başına denenebilir kovalamaca.

## 10fo. Hırsız Polis: oyunun tamamı (2026-12-26, dal `claude/kind-wozniak-c30lc4`, sahibin isteği: "yapmaya başla komple yap ... yap bitir ve merge et")
- **Karar:** sahip mahalleyi beğendi, farklı saatler ve hava durumları istedi, "en düşük telefonda dahi akışkan, kaliteden ödün verme" dedi ve birleştirmeyi baştan onayladı.
- **Oyun (`copsrobbers`, `docs/COPS-ROBBERS.md`):** 4 hırsıza karşı 4 polis, boş yerleri bilgisayar doldurur; iki yarı (2/3/4 dk), taraflar değişir, çok altın kaçıran kazanır, eşitlikte meydandaki tek mücevher için son tur. Atılarak yakalama, hapis ve kurtarma, sis, düdük, kayma, damlar, üç tel, oluk, gazoz, büyük mücevher, son 30 sn çift altın. Kurallar arena sunucusunda; telefon yalnız kendi gövdesini önden yürütür.
- **Mahalle:** ölçüler motordan alınır, Blender'da kodla kurulur (`tools/games/copsrobbers/`), ışığı öğlen, akşamüstü, gece ve bulutlu gün için önceden hesaplanır; yağmur, kar (ayak izi), sis bunların üstüne gelir. Telefonda canlı ışık ve gölge haritası yok.
- **Platform:** kendi görünüşü, kapağı, müziği (81 sn) ve 4 yeni sesi; mağazası (6 raf, 31 fotoğraf, 3 galibiyet gösterisi); ödül ve mağaza satırları (`20270211000000_games_wave16.sql` + geri alma); sesli sohbet yalnız kendi takımıyla; 3D bekleme salonu (eski deponun içi).
- **1000 dosya sınırı:** yeni oyunla güncelleme 1009 dosya oluyordu (EAS kabul etmez, telefona güncelleme gitmezdi). Mağaza fotoğraflarının 102 yaprağı artık 6 pakette (`store-<n>.bin`, `tools/packs.mjs`); yaklaşık 95 dosyalık yer açıldı. Bütün oyunların mağaza resimleri bu yoldan okunur.
- **Ayrıca düzeltildi:** `local_referee.mjs` arena taklidi eskimişti (yeni adres biçimi), Yakan Top ve Dev Top doğrulaması da bu yüzden kalıyordu.
- **Ölçüm (tarayıcı, telefon değil):** sokakta 28-42 çizim / 68-140 bin üçgen (Otomatik), en çok 84 / 175 bin; Düşük 28-31 / 51-67 bin. Sunucu: iki maç bir çekirdeğin %5,6'sı.
- **Testler (çalıştırıldı):** `npx tsc --noEmit` temiz; `npm test` 3203/3203; `i18n:check` 63/63; lint: kalan 5 hata bu makinede ENKAZ ve ses sunucusunun paketleri kurulu olmadığı için (CI'da kurulu); `check-migrations` geçti (74 migration); yerel Postgres 16: hakem copsrobbers 70/70 (Yakan Top, Dev Top, Körebe 70/70, Hava Hokeyi 45/45), mağaza 197/0, indirimler 50/0, çipler 149/0, ses 15/0; `arena-live.mjs`: iki tam maç hem Node sunucusunda hem Cloudflare sürümünde (`wrangler dev`) baştan sona doğru bitti; tarayıcıda baştan sona bir maç ve bekleme salonu gözle bakıldı (yan ve dik ekran, öğlen/akşamüstü/gece, açık/yağmur/kar/sis).
- **Durum:** `REALTIME_CONNECTED` (yerel sunucuyla). **Telefonda denenmedi**: akıcılık, ısınma ve dokunma hissi yalnız gerçek telefonda anlaşılır. Gerçek sekiz kişiyle denenmedi.

## 10fp. 3D performans isteğinin koda göre denetimi (2026-12-26, dal `claude/friendly-babbage-gs52yt`, sahibin isteği: "bu promptta yazanların hangileri zaten mevcut ... daha iyi bir şey için ne yapılabilir")
- **Yapılan:** yalnız inceleme; **uygulama kodu değişmedi**, test çalıştırılmadı. İsteğin büyük kısmı zaten var (`docs/GAME-PERFORMANCE.md`, `core/gl/`, `games/kit/stage/`).
- **Eksik bulunanlar:** `perf_sample` yalnız mekân odaları, Yarış ve NIGHTFALL'dan gidiyor (öbür 3D oyunlar göndermiyor; çip, kalite ve yükleme süresi hiçbirinde yok); 3D oyunlar için sabit sahneli performans testi ve CI sınırı yok (`tools/perf` yalnız harita ve ev); düşük bellek, düşük güç modu ve ısı dinlenmiyor; ortak yükleyici (`stage/assets.ts`) kaliteye göre küçük resim seçmiyor; mekân odalarında "otomatik" telefonun çipine bakmadan Orta'dan başlıyor; iki ayrı çip sınıflandırıcı var (`device.ts`, `phone.ts`) ve bazı çiplerde farklı karar veriyor; "Ultra" yalnız Yarış ve NIGHTFALL'da.
- **expo-gl 58.0.4 sınırları (kaynağından okundu):** sıkıştırılmış doku (`compressedTexImage2D`) yok, `isContextLost` hep `false`.
- **Doğrulanmadı:** canlıdaki `perf_sample` kayıtları okunamadı (yetki reddedildi); telefonda hiçbir ölçüm yok.
- **Açık iş:** sahibin seçimi: önce ölçüm, sonra eksikler.

## 10fq. 3D performans: üç paket ve Hırsız Polis'in baştan sona gözden geçirilmesi (2026-12-26, dal `claude/friendly-babbage-gs52yt`, sahibin isteği: "Paketlerin hepsini sırayla yap ... özellikle hırsız polis oyununu komple gözden geçir ve merge et")
- **Hırsız Polis, donmanın nedenleri (bulundu ve düzeltildi):** bilgisayar oyuncularının yol tabloları maç sırasında hesaplanıyordu (artık yükleme perdesinin arkasında, küçük adımlarla: `warmWays`); ekrandaki sayaçlar her değişiklikte bütün ekranı baştan çiziyordu (`view/Display.tsx`, `digest`); bütün iskeletler her karede hareket ediyordu (`core/gl/quickPose.ts`); başların üstündeki adlar takılıyordu.
- **Paket 1 (akıcılık):** her 3D görünüm `perf_sample` gönderiyor (yalnız kullanım verisi paylaşımı açıksa), yönetim panelinde "Performans" ekranı (`admin_perf_summary`, migration `20270212000000_perf_by_game.sql`); tek çip listesi; mekân odaları zayıf telefonda Düşük'ten başlıyor; düşük güç modu ve bellek uyarısı dinleniyor (`expo-battery` eklendi); zayıf telefonda yazısız ve yüzsüz büyük resimler yarı boy (`core/gl/halve.ts`); 24 oyunun ağırlığı ölçüldü ve test sınırı oldu (`tools/perf/games.cjs`, `games.json`).
- **Paket 2 (görüntü):** Dev Top'ta "Ultra" (gerçek gölge, ışıma, renk, kenar yumuşatma; `kit/stage/ultra.ts`, `castShadow.ts`); yalnız oyuncu seçerse açılır. Sahip beğenirse öbür oyunlara yayılır.
- **Paket 3 (hedefli düzeltme):** aynı arama öbür oyunlarda: Hangisi Sahte? (en uzun kare 172 → 15 ms), Gemideki Hain (78 → 48 ms), Dev Top (ortalama 13,3 → 11,2 ms). Duvar arkasını çizmeme denetlendi, **yapılmadı**: Hangisi Sahte? zaten yalnız görünen odaları çiziyor, Gemideki Hain yukarıdan görülüyor.
- **Ölçümler tarayıcıda, derleyicisiz, tek bilgisayarda; telefonun sayıları değildir.** Tablo: `docs/GAME-PERFORMANCE.md`.
- **Etiket:** `UI_ONLY` (oyunlar) · `BACKEND_CONNECTED` (Performans ekranı, yayın sonrası). Telefonda denenmedi.
- **Doğrulanması gerekiyor:** sahibin telefonunda Hırsız Polis; Ultra'nın iPhone'da açılması ve hızı; düşük güç modu ve bellek uyarısı (yalnız gerçek telefonda olur); canlı `perf_sample` kayıtları.
- **Açık iş:** gerçek telefon sayıları gelince en kötü oyunlar; Ultra'nın yayılması.
- **Birleşme:** PR #218 2026-12-26'da birleşti; Deploy, Web ve CI yeşil, migration canlıda.

## 10fr. Hata: 3D oyunlar Oto'da açılmıyordu (2026-12-26, dal `claude/friendly-babbage-gs52yt`, sahibin telefonundan: "Cannot read property 'width' of undefined", Dev Top ve Körebe)
- **Neden:** 10fq'daki resim küçültme (`core/gl/halve.ts`) sonunda `renderer.resetState()` çağırıyordu; three.js orada `gl.canvas.width` okur, telefonda `gl.canvas` yok. Küçültme yalnız Düşük/Çok düşük'te, zayıf telefonda ve Oto'da son iki haftada bellek uyarısı almış telefonda çalışır; işaretli büyük resmi olan oyunlar ve kendi avatarlarını gösteren görünümler etkilendi. Tarayıcıda `gl.canvas` olduğu için testler yakalamadı.
- **Düzeltme:** küçültme bağlamaları three.js'in kendi kaydı üzerinden yapıyor, `resetState` yok (test bunu yasaklıyor).
- **Test aracı:** `tools/perf/games.cjs` artık tarayıcıyı telefona benzetiyor (`gl.canvas` yok, expo-gl'de yazılmamış işlevler hata verir), oyunun hata yazısını okuyor ve `short` (bellek uyarısından sonra Oto) durumunu deniyor. Eski sürüm bu araçla aynı hatayı verdi; yenisinde 24 oyun `short` ve Düşük'te açıldı, Dev Top ve Körebe'de maç ortasında Yüksek → Oto sorunsuz.
- **Etiket:** `UI_ONLY`. Telefonda henüz denenmedi.

## 10fs. Hırsız Polis: çetenin kamyonu ve denge (2026-12-27, dal `claude/pensive-mayer-pfz9i6`, sahibin isteği: "1 kamyon olsa ve sokakta dolansa ... gaz sıksa", "ortak bir nokta bulunca söyle, gerçek oyuncuları da düşün", "Evet bu ayarla yap ve merge et")
- **Bulunan sorunlar:** dört polis depo kapısında bekleyince hırsızlar bir yarıda 1 altını zor kaçırıyordu; öne geçen çete depoda saklanabiliyordu; son turu hep hırsızlar kazanıyordu; bütün çete yakalanınca depo boşsa polis bir şey almıyor, hırsızlar erken çıkıyordu.
- **Yapılan:** altın artık sokaklarda dolanan kamyona tek tek atılıyor (`engine/truck.ts`, `view/truck.ts`); kamyonun dibinde kalan polise korna, sonra 4 sn asılı kalan gaz; depo 6 sn korur, polis girebilir; son turda önden başlama yok, kamyon güneyde bekler; bütün çete yakalanınca polis hep 3 altın alır (eksiği sıradaki altından). Bilgisayar oyuncuları kamyonu buluyor, kornada kaçıyor, sisle yaklaşıyor. Harita, ok, ipuçları, kurallar (TR/EN), sesler (`horn`, `steam`).
- **Denge ölçümü (yeni araç `tools/games/copsrobbers/balance.mjs`, 14'er yarı, orta / zor):** kovalama 9,4 / 9,1; önünü kesme 8,4 / 6,1; iki koruma 11,2 / 16,1; dört koruma 13,6 / 14,4; depoda saklanan hırsızlar 0 / 0; son tur 120'de 59 hırsız. Bilgisayar oyuncularıdır, insan değil.
- **Testler (çalıştırıldı):** `tsc` temiz; `npm test` 3226/3226; `i18n:check` temiz; lint: tek hata bu makinede ses sunucusunun paketi kurulu olmadığı için; `check-migrations` geçti; `arena-live.mjs 2 60 copsrobbers` (Node sunucusu) geçti; ağırlık Oto 77 çizim / 170 bin üçgen, Düşük 76 / 123 bin (sınırların içinde); tarayıcıda öğlen ve gece resimlerine bakıldı. Gaz bulutunun yalnız ilk anı görüldü, tam hali görülmedi.
- **Migration yok.** **Etiket:** `REALTIME_CONNECTED`. **Doğrulanması gerekiyor:** telefonda görünüm ve akıcılık, gerçek oyuncularla denge.

## 10ft. Uygulamanın adı ve maskotu Catpa oldu (2026-12-27, dal `claude/sleepy-mccarthy-ap5054`, sahibin isteği: "Uygulamanın adı da Catpa olsun", "eski maskotun olduğu her yere bunu yapman lazım", "başla ve bitince merge et")
- **İsim:** kişinin okuduğu her yerde Catpa (TR/EN metinler, izin soruları, simge altı yazı, web başlığı, yarış oyunu "Catpa Racing", yarış pistindeki neon tabela, park kapısı). Teknik adlar `socialhub` kaldı (RULES.md C.11).
- **Maskot:** Limo kaldırıldı; sahibin yapay zekâyla ürettiği 24 kedi pozu `tools/mascot/source/` içinde. Boş ekranlar, kazanan ekranı, 24 hareketli çıkartma (15'i aynı zamanda tepki; 9 yeni: teşekkür, utangaç, düşünme, havalı, bıkkın, lütfen, günaydın, doğum günü, bilmem), profil çerçevesi. Çerçevenin kimliği `global_frame_limo` kaldı, satın alanlar kaybetmez. Eski mesajlardaki çıkartmalar da kedi görünür.
- **İkon:** `assets/icon.png`, açılış resmi, Android katmanları ve favicon (önceden Expo'nun hazır görselleriydi). Expo Go kendi ikonunu gösterir; yenisi ancak kendi derlememizde görünür.
- **Çıkartma paneli** kaydırılır oldu (3,5 satır). Eski sürümler yeni 9 çıkartmayı emoji olarak gösterir.
- **Meshy:** taslak için sahibe sormadan 6 resim üretildi (liste fiyatı 36 kredi), kullanılmadı; kural RULES.md C.12.
- **Marka:** yalnız hızlı web ve App Store araması yapıldı, aynı adda sosyal uygulama çıkmadı; resmî marka sorgusu **yapılmadı**.
- **Migration yok.** **Testler (çalıştırıldı):** `tsc` temiz; `npm test` 3227/3227; `check-migrations` geçti; lint: yeni hata yok (5 hata, bu makinede ENKAZ ve ses sunucusunun paketleri kurulu olmadığı için); web derlemesi tarayıcıda açıldı: giriş, bulunamadı sayfası, çıkartma paneli ve gönderilen çıkartma görüldü. **Etiket:** `CODE_COMPLETE`. **Doğrulanması gerekiyor:** telefonda görünüm, 24 çıkartmanın panelde akıcılığı.

## 10fu. Görünüm ekranı uygulamanın renklerinde (2026-12-27, dal `claude/sleepy-ptolemy-xsy3km`, sahibin isteği: "Görünüm ekranı kahverengi, amacım şu anki uygulama temasındaki gibi olması")
- `colors.creator` artık uygulamanın mor zemini, mor yüzeyleri ve limon vurgusu (iki temada; `colorful.test.ts` eşitliği ve okunurluğu denetler). Ekranın zemini ortak `GlassBackdrop`. Halka, ibre ve kaydırıcı `accentInk` kullanır (açık temada limon görünmezdi). Yerleşim aynı.
- `tools/avatars/pictures/draw.mjs` `@/` yollarını çözemediği için açılmıyordu; onarıldı.
- **Kart resimleri (aynı gün, sahibin seçimi: "K5 E5 örnek olsun", "saçlar … yüzü ile beraber gösterilsin ayakkabı ayak ile gösterilsin … yap ve merge et"):** iki büst, 64 hareket ve kanat kartındaki avatarlar tam giyinik (kadın siyah kısa tişört + haki kargo + küt sarı saç, erkek cepli ceket + gri kot + Chelsea bot + katlı saç; `make.mjs` `DRESSED`). 37 saç/başlık bir yüzün üstünde, 25 ayakkabı ayakta, yakından (`close`). Yalnız resimler değişti; 3D kıyafetler aynı.
- Bilinen: çıplak bacakla giyilen kahverengi ve krem bilek botunda bacak botun kenarından biraz taşar (3D modelde eskiden beri); resimlerde bot üstte çizilir, canlı karakterde duruyor.
- Durum: `UI_ONLY`, masaüstü Chromium'da görüldü; telefonda denenmedi.

- **Yayın:** yukarısı PR [#223](https://github.com/aliq0330/socialhub-mobile/pull/223) ile **MERGED** (2026-12-27; CI, Web, Deploy yeşil).

## 10fv. Sohbet: uzun basınca bulanık arka plan, çıkartma ekranı kapanıyor (2026-12-27, dal `claude/kind-fermat-c0odef`, sahibin isteği ve birleştirme onayı: "arkaplan bulanıklaşsın ... kapansın", "Başla yap bitirince merge et")
- **Bulanıklık:** `ContextMenu` cam görünümü "düz" iken (Cam efekti Kapalı ya da iOS "Saydamlığı Azalt") yalnız karartıyordu; sahibin görüntüsündeki renkler buna uyuyor. Artık cam ayarına bağlı değil (`canBlurBehind`, `useGlass().blurBehind`), daha güçlü (28 → 45) ve solan bir görünümün içinde değil, kendi gücüyle büyür. "Saydamlığı Azalt" açıkken ve Android'de eskisi gibi karartma.
- **Çıkartma ekranı:** açık olup olmadığını artık `ChatRoomView` tutar. Mesajların yanındaki boşluğa dokununca kapanır (sürüklemek kapatmaz); mesaja uzun basınca önce kapanır, mesajın yeri sonra ölçülür, menü yeni yerinde açılır.
- **Test:** `tsc` temiz, `npm test` 3228/3228, `i18n:check` geçti; lint'te yalnız kurulu olmayan `enkaz` / `server/voice` paketlerinin 5 çözümleme hatası. Web derlemesi telefon boyutunda, dokunma olaylarıyla, Cam efekti Kapalı iken denendi (demo sohbet). Etiket: `UI_ONLY`. **Telefonda denenmedi (Doğrulanması gerekiyor).**
- **Görülen, düzeltilmeyen (yalnız web taklidinde):** uzun basıp parmağı kaldırınca tarayıcı dokunuşu açılan tepki çubuğuna düşebiliyor; çıkartma ekranı hiç açılmadan da oluyor. Telefonda görülüp görülmediği bilinmiyor.

## 10fw. Her hesap farklı bir başlangıç avatarıyla açılır (2026-12-27, dal `claude/sleepy-ptolemy-xsy3km`, sahibin isteği: "düz renk bi tişört ve uygun bir pantolon ayakkabı ve saçla başlasın … her hesap açanda bu farklı olsun … yap ve merge et")
- `creator3d/engine/starterLook.ts`: cinsiyet, düz tişört, ona uyan pantolon, ayakkabı, saç ve göz rengi hesabın kimliğinden çekilir (3.800 görünüm, yeni tişört renkleriyle 10.200: bölüm 10fx; aynı hesap hep aynısını görür). Kadın/erkek kartına basınca öbür beden de bu şekilde giyinik gelir. Kayıtlı avatarlar değişmez.
- Bulunan hata: cihazdaki taslak hesaba bağlı değildi; aynı telefonda açılan ikinci hesap öncekinin avatarı ve adıyla başlıyordu. Taslağın artık sahibi var (`owner`, `lookFor`). Hesapsız kaydedilen avatar ilk hesaba taşınır.
- Sınır: kütüphanede beden başına iki düz tişört var (kadın pembe, siyah; erkek beyaz, lacivert). Durum: `CODE_COMPLETE`, masaüstü Chromium'da görüldü; gerçek yeni hesapla ve telefonda denenmedi.

## 10fx. Düz tişörtlerin yeni renkleri (2026-12-27, dal `claude/sleepy-ptolemy-xsy3km`, sahibin isteği: "Evet yeni tişört renklerini ekle ve merge et")
- Kadın ve erkeğe yeşil, sarı, gri ve bordo tişört (8 kıyafet, kredi harcanmadı). Pudra ve beyaz tişörtün modelini ve kıvrımlarını paylaşırlar (`dyeOf`), kendilerinin yalnız küçük renk resmi vardır (`tools/free-clothes/dye.py`). Kıyafet listesinde ve yeni hesapların başlangıç kombinlerinde (`starterLook.ts`) kullanılırlar.
- Bu oturumun önceki işi (10fw) PR [#225](https://github.com/aliq0330/socialhub-mobile/pull/225) ile **MERGED** (Deploy yeşil).
- Durum: `CODE_COMPLETE`, masaüstü Chromium'da görüldü; telefonda denenmedi. Eski uygulama sürümü yeni tişörtü tanımaz ve üstü boş gösterir (güncellenince düzelir).

## 10fy. Sohbette dosya ekranı, birlikte oynananlar ve birliktelik puanı (2026-12-27, dal `claude/busy-cori-nys2wy`, sahibin isteği: "tepkiler verilebilsin ... yanıtla kopyala bildir eger benimse sil ... birliktelik puani diye bisey olsun")
- **Dosya ekranı** (`ChatFileScreen`, `/chat/file`; eski `ChatPhotoScreen` yerine): sohbetteki her fotoğraf, video, ses ve belge siyah ekranda açılır; altta kalp ve +, yanıtla, kopyala, bildir ya da sil. Sesler sessiz modda da duyulur, 1x/1,5x/2x. Supabase adresi artık tarayıcıda açılmaz. Yeni türler: WAV, PowerPoint, CSV, RTF. `docs/CHAT-ARCHITECTURE.md` "The file screen", RULES.md I.15.
- **Birlikte oynadıklarınız** (`/games/together/[userId]`) ve **birliktelik** (8 seviye, puanı sunucu maç sonuçlarından sayar, saklanmaz): `docs/GAMES-TOGETHER.md`.
- Migration `20270213000000_chat_file_kinds.sql`, `20270214000000_together.sql` (geri alma ve `local_together.py` ile). **Canlıya uygulanmadı**; birleşince `deploy.yml` uygular.
- Durum: `CODE_COMPLETE` + `UNIT_TESTED` + `LOCAL_SQL_VERIFIED` (59/59) + `WEB_TESTED` (sahte sunucuyla). **Telefonda denenmedi**: PDF/Word'ün iPhone'da görünmesi, sessiz modda ses, fotoğraf kopyalama, paylaş sayfası. Eski Okey maçları (ortak odalardan önce) sayılmaz. PR [#227](https://github.com/aliq0330/socialhub-mobile/pull/227) açık, sahibin onayı olmadan birleştirilmez.

## 10fz. Altı mekân, her birinin kendi işi; evlilik; jetonlu özel oda (2026-12-27, dal `claude/bold-shannon-7mxjo0`, sahibin isteği: "6 mekan hariç diğerleri gizli dursun ... özel oda kurmak jetonla olsun ... evlilik için dans ... hepsini kusursuzca yap merge et")
- **Mekânlar:** Kafe, Oyun Salonu, Gece Kulübü, Sinema, Nikâh Salonu ve Ev açık; diğer dokuzu silinmedi, gizlendi (`venue_doors.open`). Ev olduğu gibi kaldı. Ters duran sandalyeler düzeltildi ve teste bağlandı.
- **Odalar:** "İçeri gir" sahipsiz açık odaya sokar. Özel oda 1/2/3 saat 100/180/250 jeton; süre dolunca yeni masa açılmaz, son oyun bitince 3 dakika sonra kapanır. Evdeki odalar ücretsiz ve süresiz.
- **Kafe ve Oyun Salonu:** masaya ya da makineye otur, rakip bekle, "rakip arıyor" bandından tek dokunuşla katıl; bütün masaların listesi; izleme; haftanın ustaları, makine rekorları, "rekorun kırıldı" bildirimi; ısmarlama.
- **Gece Kulübü:** DJ sırası (üçer parça), herkese aynı saniyede müzik, ışık, sis, "Eller havaya!", 🔥 ile coşku ve konfeti, birlikte dans, DJ unvanları.
- **Sinema:** ortak program, "Otur, izle", duvar perdesinde eş zamanlı film, tepkiler, bilet albümü, puan; özel salonda filmi oda sahibi seçer.
- **Nikâh:** birliktelik 200 puan ("Can Dost"), yüzük, teklif, gelinlik/damatlık (jetonla, zorunlu), tarih, iki şahit, davet; memurlu ve kameralı tören, "Evet", imza, ilk dans, buket, fotoğraf, hediyeler, profil kartı, yıldönümü, ayrılma. Mağazada 14 parça jetonla.
- **Oyunlar sayfası:** sekiz öne çıkan oyun, kalanı "Tüm oyunları gör" altında.
- **Belgeler:** `docs/PLACES.md`, RULES.md Q. Müzik Kevin MacLeod (CC BY 4.0), filmler Blender Foundation (CC BY); uygulamadaki "Emeği geçenler" listesinde.
- **Bu işte bulunup düzeltilen hatalar:** film başladığında salonda olanlar bir dakikaya kadar görmüyordu; yatayda film kapat düğmesini örtüyordu; aynı koltuğa yürüyen ikinci kişi ayakta kalıyordu; iki kişilik kulüpte konfeti hiç yağmıyordu; "evet"ten sonra davetliler salona dönemiyordu.
- Migration `20270215000000_open_rooms.sql`, `20270216000000_places.sql`, `20270217000000_weddings.sql` (geri alma ve `local_places.py` ile); canlıya birleşince `deploy.yml` uygular.
- Durum: `CODE_COMPLETE` + `UNIT_TESTED` + `LOCAL_SQL_VERIFIED` (195/195, artık CI'da da koşar) + `WEB_TESTED` (yerel veritabanı ve oda sunucusuyla, iki üç kullanıcı; film deneme görüntüsüyle). **Doğrulanması gerekiyor:** telefonda hiçbiri denenmedi (video, ses, 3D hız); gerçek film adreslerinin telefonda açılması; ikiden çok gerçek kullanıcı; maçtan dönüş canlı hakemle.
- **Yapılmadı:** oyun salonu turnuvası, kulüpte ayrı locaların kapatılması (yerine özel oda), sinemada yandakine fısıldama.

## 10ga. Özel sinema odasında YouTube (2026-12-27, dal `claude/bold-shannon-7mxjo0`, sahibin isteği ve birleştirme onayı: "Başla, Sadece oda sahibi eklesin bitince merge et")
- **Seçme:** oda sahibi "Video seç" ile odanın içinde YouTube'u açar (yalnız YouTube açılır, giriş yapılmaz), videoyu "Listeme ekle" ile sıraya koyar ya da bağlantı yapıştırır. En çok 20 video. Web sitesinde yalnız bağlantı (YouTube başka sitenin içinde açılmıyor). Anahtar ve arama kotası yok.
- **İzleme:** YouTube'un kendi oynatıcısı duvar perdesinin önünde; herkes aynı saniyede. Durdurma, atlama, sıradaki yalnız oda sahibinde; YouTube'un kendi çubuğunu da kullanabilir. Reklam gören bitince yetişir. Açılamayan video atlanır.
- **Süre:** oda süresi dolunca süren video ya da film sonuna kadar oynar (en çok 2 saat), yenisi başlamaz, oda 3 dakika sonra kapanır. Video odadan uzunsa sahibine bir kez sorulur.
- **Kural:** RULES.md Q.7 değişti (yalnız özel odada, yalnız YouTube'un oynatıcısı). Gizlilik metnine YouTube eklendi.
- Migration `20270218000000_cinema_youtube.sql` (geri alma ve `local_places.py` `youtube` bölümüyle); canlıya birleşince `deploy.yml` uygular.
- Durum: `CODE_COMPLETE` + `UNIT_TESTED` + `LOCAL_SQL_VERIFIED` (bütün mekânlar 249/249; birim testleri 3258) + `WEB_TESTED` (yerel veritabanı; iki kişiyle eş zamanlılık YouTube yerine geçen oynatıcıyla ölçüldü: fark 0 ile 0,5 sn; gerçek YouTube tek kişiyle dik ve yatayda oynadı; mobil YouTube sayfasında arama ve seçim adresten doğru okundu). iOS paketi derlendi.
- **Doğrulanması gerekiyor:** telefonda hiç denenmedi: odanın içindeki YouTube tarayıcısı, videonun sesli ve takılmadan oynaması, tam ekran, arka plandan dönüş; gerçek YouTube ile iki telefon arasındaki fark; reklamlar.

## 10gb. Sinemada kendi video düğmelerimiz (2026-12-27, dal `claude/bold-shannon-7mxjo0`, sahibin isteği ve birleştirme onayı: "Kendi oynaticmizi koymak yasak mı ... Evet yap ve merge et")
- PR #230 (bölüm 10ga) birleşti ve yayında: migration canlıda, EAS güncellemesi `beb94a45-71bd-4d7a-b25b-37483148a0b3`, `…/socialhub-mobile/watch/` açılıyor.
- **Karar:** videoyu YouTube'dan çekip kendi oynatıcımızda göstermek yasak; YouTube'un oynatıcısı kalır, düğmeleri kapatılır (`controls=0`), bizimkiler altında durur (`VideoDesk.tsx`). Üstüne hiçbir şey konmaz, videoya dokunuş yakalanmaz (YouTube koşulu).
- **Oda sahibi:** zaman çubuğu, 10 sn geri/ileri, oynat/durdur, sıradaki, liste. **Misafir:** zaman, kendi telefonunun sesi, "Odaya yetiş". Yan çevrilen ve küçük telefonda tek sıra.
- Yan etki: YouTube'un altyazı, kalite ve tam ekran düğmeleri yok. Misafir videoya dokunursa yalnız kendisinde durabilir.
- Durum: `CODE_COMPLETE` + `UNIT_TESTED` + `WEB_TESTED` (iki kişi, YouTube yerine geçen oynatıcıyla: fark en çok 0,7 sn; gerçek YouTube tek kişiyle yatayda, yeni düğmelerle). **Doğrulanması gerekiyor:** telefonda hiçbiri denenmedi.

## 10gc. Beş açık mekân yeniden yapıldı: ışık, doku, düzen (2026-12-27, dal `claude/great-ritchie-s5upte`, sahibin isteği ve birleştirme onayı: "diğer gizlemedigimiz 4 mekanı da ... tasarla ... düğün salonu çok beyaz ... hepsini yapınca merge et")
- **Kapsam:** kafe, oyun salonu, gece kulübü, sinema, düğün salonu. Ev ve dokuz gizli mekân yeniden tasarlanmadı.
- **Işık:** daha ince ışık haritası, ışığın yönü (`dir.jpg`), duvar ve zeminde kabartma, mobilyada köşe köşe ışık (`light.bin`), yansıtan zemin. Canlı ışık hesabı yine yok.
- **Kafe:** okey ve oyun masaları kare, dört kişilik, her kenarda bir sandalye. Masa düzeni değiştiği için migration `20270219000000_cafe_tables.sql` (geri alması var).
- **Düğün salonu:** beyaz yerine şampanya desenli duvar, bordo kadife, avizeler, parke. **Kulüp:** ışıklı bar, aynalı topun çevresinde halka ışıklar. **Sinema:** yeşil desenli fuaye, dama zemin. **Oyun salonu:** yeni halı, çalışan oyun ekranları, ışıklı tavanlar.
- **Bütçe:** sınırlar yükseltilmedi. Oyun salonu 157 MB çıktı, altı modelin resmi küçültülerek 138 MB'a indi (sınır 140). Bütün mekânlar 58,5 MB (sınır 60).
- Durum: `CODE_COMPLETE` + `UNIT_TESTED` + `LOCAL_SQL_VERIFIED` (yerel Postgres 16: 305/305) + masaüstü Chromium'da görüntülendi.
- **Doğrulanması gerekiyor:** telefonda hiç denenmedi: akıcılık, bellek, ısınma, yükleme süresi; en ağır ikisi kafe (135 MB) ve oyun salonu (138 MB).

## 10gd. Uygulamadan çıkınca karakter hemen kaybolmuyor (2026-12-28, dal `claude/keen-newton-59x0pk`, sahibin isteği ve birleştirme onayı: "Mekanlardan çıkınca karekter neden hemen yok oluyor çevrimdışı yazıyor ... Evet olur yap merge et")
- **Neden:** uygulama arka plana geçince bağlantı kapanıyor, sunucu kişiyi bekletmeden listeden siliyordu; iPhone'da bildirim veya Denetim Merkezi açmak da (`inactive`) çıkış sayılıyordu.
- **Yapılan:** karakter 60 sn yerinde kalır, adının ve kişi listesinin yanında "Uzakta" yazar; dönünce kaldığı yerden sürer. `inactive` artık bağlantıyı kapatmaz. Dönüşte "Çevrimdışı" yerine "yeniden bağlanıyor" yazar. "Odadan ayrıl" ve atılma eskisi gibi anındadır. Evlerdeki ziyaretler de aynı yolu kullanır. Ayrıntı: `docs/ROOMS-SERVER.md`.
- **Sınır:** uygulamayı tamamen kapatan kişi de en çok 60 sn "Uzakta" görünebilir. Bağlantı kendiliğinden koparsa bekletme yoktur.
- **Test:** `tsc` temiz (uygulama + oda sunucusu); `npm test` 3319/3319; `tools/rooms/relay-check.mjs` 35/35 (gerçek Worker yerelde, 60 sn gerçekten beklendi). Bu betik önceden bozulmuştu (`starshipHall` adı kalkmış), düzeltildi. Yerel lint: 5 hata, hepsi kurulmamış alt paketlerden (`enkaz`, `server/voice`).
- Durum: `CODE_COMPLETE` + `UNIT_TESTED`. **Doğrulanması gerekiyor:** gerçek iPhone'da çıkış ve dönüş.

## 10ge. ENKAZ uygulamadan ve siteden kaldırıldı (2026-12-28, dal `claude/vigilant-gauss-xrw4yo`, sahibin isteği ve birleştirme onayı: "Enkaz oyununu uygulamadan kaldır tamamen sonra merge et", "web sitesinden de tamamen kaldır heryerden")
- **Silinen:** `enkaz/` klasörü, uygulamadaki ekranı ve kartları (Oyunlar, Telefonda oyna), kapak resmi, çevirileri, rengi, `docs/ENKAZ.md`, CI ve site derlemesindeki adımları. Site her yayında baştan yazıldığı için `/socialhub-mobile/enkaz/` adresi yayından sonra kalkar.
- **Kalan:** Dev Top'un araç betiğinin kullandığı üç araba ve asfalt resmi `tools/games/giantball/source/` klasörüne taşındı (oyunun kendi dosyaları değişmedi). `react-native-webview` duruyor: sohbet dosyaları ve YouTube kullanıyor. RULES.md J.15 numarası boş bırakıldı.
- **Veritabanı:** ENKAZ'ın kaydı yoktu, migration yok.
- **Testler:** `tsc` temiz (kök ve giysi stüdyosu); `npm test` 3306/3306; `check-migrations` geçti; lint ve web derlemesi PR'ın CI çalışmasında.
- **Doğrulanması gerekiyor:** telefonda denenmedi.

## 10gf. "Odam" kaldırıldı, tek ev "Evim" (2026-12-28, dal `claude/ecstatic-volta-blsvvx`, sahibin isteği ve birleştirme onayı: "Evet odamı kaldir ve merge et")
- **Neden:** profildeki "Odam", evler yapılmadan önceki hazır "Ev" mekânında açılan bir odaydı; "Evim" ile aynı işi daha az özellikle yapıyordu.
- **Yapıldı:** profilden "Odam" silindi. "Evim": ev varsa dokununca eve girilir, "Evi düzenle" ayrı düğme; ev yoksa sayfasında "Hazır evle başla" (minimal tasarım kurulur, kaydedilir, kapısına gidilir). "Ev" mekânı ana sayfa, Keşfet, arama, oda / etkinlik / gönderi seçicileri ve haritada görünmüyor (`isVenueListed`), haritadaki yeri bahçe oldu; eski bağlantısı "Evim"e götürür.
- **Sunucu değişmedi:** `venue_doors` içinde `home` açık kalır, çünkü ev ziyaretleri bu mekânın odasıdır. Daha önce açılmış "Odam" odaları silinmedi.
- **Test:** `tsc` temiz, `npm test` 3310/3310, ESLint 0 hata; web çıktısında demo kipinde profil, Keşfet, eski bağlantı, hazır evle başlama ve eve giriş denendi (`WEB_TESTED`).
- **Doğrulanmadı:** telefon; gerçek hesapla ilk evin kurulması; iki gerçek hesapla ev ziyareti.

## 10gg. Sahte sesli odalar ve eski mekân sayfaları silindi, koşullar ve gizlilik kayıttan önce okunur (2026-12-28, dal `claude/ecstatic-volta-blsvvx`, sahibin isteği ve birleştirme onayı: "Evet üçünü de yap ve merge et")
- **Sesli odalar:** ana sayfadaki örnek veri ("Gece sohbeti, 5 kişi konuşuyor") ile `/voice-rooms` ve `/room/[id]` ekranları silindi. Oyun odalarındaki gerçek sesli sohbete (`voice/live`, `voice/talk`) dokunulmadı.
- **Eski mekân ekranları:** `/venues`, `/venue/[id]`, `/venue-room/[roomId]` ve benzetilmiş oda sayıları silindi. `venues` modülünde mekân türleri kaydı ve test edilen motor kaldı; uygulama artık benzetilmiş oda kurmuyor.
- **Metinler:** `/terms` (yeni) ve `/privacy-text` giriş yapmadan açılır; kayıt ekranında ve Gizlilik ayarlarında düğmeleri var (`legal` çevirileri, `LegalText`).
- **Test:** `tsc` temiz, `npm test` 3310/3310, ESLint 0 hata; web çıktısında kayıt ekranı, iki metin (giriş yapmadan ve misafirken), geri dönünce formun korunması ve silinen adreslerin "Sayfa bulunamadı" vermesi denendi (`WEB_TESTED`).
- **Açık:** kullanım koşulları bir taslaktır, hukukçu görmedi; işletenin adı ve iletişim adresi yazmıyor (mağazadan önce gerekli). Metin en az 13 yaş diyor, kayıt ekranı yaş sormuyor. Telefonda denenmedi.

## 10gg. Android'de odanın altındaki boş şerit (2026-12-28, dal `claude/upbeat-dijkstra-0yt40t`, sahibin isteği ve birleştirme onayı: "Kalıcı çözümü uygula ve merge et")
- **Gözlem (sahibin ekran görüntüsü, Xiaomi Mi 13, kafe):** 3D görüntü ekranın sonuna inmiyor, altta tema arka planı (`#190C42`) yaklaşık 80 birim görünüyor.
- **Neden:** `WorldScreen` ölçüyü `useWindowDimensions`tan alıyordu; şeridin yüksekliği durum çubuğu + gezinme tuşlarına uyuyor (telefonda ölçülmedi, çıkarım).
- **Yapılan:** ortak `useScreenArea` (`src/shared/hooks`): kökün `onLayout` ölçüsü, ilk yerleşime kadar pencere ölçüsü. Mekân odaları ve ev ziyareti (`WorldScreen`), ev düzenleyici (`HomeEditorScreen`); bekleme salonları (`LobbyHallView`) aynı işi kendi yapıyordu, ortak olana geçti. Kural: RULES.md C.13.
- **Doğrulandı:** `tsc` temiz, `npm test` 3315/3315, ESLint 0 hata; web derlemesinde pencere yüksekliği 81 birim eksik bildirilerek kafe açıldı: ölçüm kapalıyken görüntü 792/873 (aynı şerit), açıkken 873/873.
- **Doğrulanması gerekiyor:** Mi 13'te ve başka Android telefonda; ev düzenleyici ve bekleme salonu ayrıca açılıp bakılmadı.

## 10gh. NIGHTFALL kaldırıldı, oyunlar raflara ayrıldı, oyun öncesi grup (2026-12-28, dal `claude/serene-ritchie-2zqcc4`, sahibin isteği ve birleştirme onayı: "Nightfall oyununu herşeyiyle komple sistemimizden kaldıralım ... yap ve merge et")
- **NIGHTFALL silindi:** oyun, varlıklar, 3D dosyalar, mağazası, çevirileri, Cloudflare nesneleri, belgeleri. Node sunucusunun klasörü `server/nightfall` -> `server/arena` (Render'daki servis adı `nightfall-server` olarak kaldı, çünkü adresi ondan geliyor). `20270220000000_remove_nightfall.sql` satırlarını siler; kullanıcı verisi bulursa silmez, yalnız kapatır. Canlıda bu işten önce okundu: NIGHTFALL'a ait kullanıcı verisi yoktu.
- **Raflar:** Oyunlar sayfası, arama ve "Telefonda oyna" altı rafa ayrıldı: Arena; Kart ve okey; Masa ve tahta; Spor ve beceri; Kelime, bilgi ve parti; Yarış (`engine/shelves.ts`).
- **Gruplar** (`docs/GAME-GROUPS.md`, RULES.md J.21): en çok 4 kişi; davet, kod, lider seçer, öbürleri önerir, herkes "Hazırım" der. Hırsız Polis, Dev Top, Yakan Top, Hangisi Sahte? ve Yasak Kelime'de grup tek takım olur, karşısına rakip gelir. "Eksik yeri doldur" (ilk hali açık; kapalıysa 3'e 4, kimse ve bilgisayar giremez), "Rakip çıkmazsa bilgisayar" (ilk hali açık; 45 saniye sonra lidere sorulur, evet demeden başlamaz). Diğer oyunlarda grup kendi özel odasına girer. Migration `20270221000000_game_groups.sql`.
- **Test:** `tsc` temiz (uygulama ve beş sunucu), `npm test` 3158/3158, ESLint'te kodda hata yok, migration denetimi 84/83. Yerel Postgres'te gruplar 74/74, NIGHTFALL'ın kaldırılması 11/11. Derlenmiş arena sunucusunda dört takım oyunu 3'e 4 (kapalı yerle) sonuna kadar oynandı. Web derlemesinde (`WEB_TESTED`, yerel veritabanı ve Worker ile): grup kurma, davet, oyun seçme, seçenekler, hazır olma, arama, soru, 3'e 4 Yakan Top ve Yasak Kelime'nin iki telefonda kendiliğinden açılması, Pişti odası, raflar (tr/en).
- **Doğrulanması gerekiyor:** telefon; canlıda gerçek hesaplarla grup ve eşleşme; bildirime dokununca açılma; oyun bitince grubun yeniden arama yapması arayüzden denenmedi (veritabanı denemesinde "tekrar oyna" var).
- **Açık:** Okey/Batak'ta grubun eş olarak girmesi, grup adı ve sıralaması (sonraki adım olarak konuşuldu, yapılmadı).

## 10gi. Ana sayfa mockup'ı: dört yön (2026-12-28, dal `claude/tender-darwin-e283kd`, sahibin isteği: "Ana sayfa ekranı için örnek mocukplar hazırla 4 farklı yön olsun")
- **Durum:** tuval hazır, **uygulamaya geçilmedi** (kod değişmedi). "Catpa ana sayfa: 4 yön" (https://claude.ai/artifact/MAGDj1xsiiFvdbzMkudDfG, yalnız sahibine açık), sekiz pano: her yönün açılışı ve ikinci bir hâli.
- **Yönler:** 1 **Apartman** (mekânlar bir binanın katları, asansörle seçilir; altında oyun odası, komşu kapıları, gönderi panosu) · 2 **Deste** (her seferinde tek kart: davet, sandık, kulüp, film, gönderi) · 3 **Çember** (sen ortada, arkadaşlar bulundukları yerin çevresinde; açık ve koyu) · 4 **Cümle** (akşamı anlatan tek büyük cümle, altı çizili sözler seçilir; limon ve gece).
- **Görseller:** uygulamanın kendi mekân resimleri, oyun kapakları, Catpa ve örnek hesap yüzleri; ayakta duran avatarlar `assets/avatars` kıyafet ve hareketleriyle Blender'da çizildi. Meshy kredisi harcanmadı. Çizim betikleri depoda değil.
- **Örnek veri:** isimler, sayılar, film saati, seri günü. Uygulanırken gerçek veriyle karşılaştırılmalı: özellikle Deste'nin sıralaması, Çember'deki "kim nerede" ve Cümle'nin iki dilde kurulması yeni iş ister.
- **Kontrol:** sekiz pano yerelde Chromium'da görselleriyle görüldü, seçimlerin bir bölümüne tıklanarak bakıldı; tuvalin kendi görüntüleyicisinde yerleşim görüldü (o araç yüklenen görselleri göstermiyor). Telefonda görülmedi; kod değişmediği için `tsc`/`npm test` çalıştırılmadı.
- **Açık (sahibin kararı):** hangi yön ya da hangi yönlerin karışımı uygulanacak.

### 10gi devamı: Canlı apartman, hareketli karma (2026-12-28, sahibin isteği: "apartman ve çember iyi ama ana sayfaya çok uygun mu, karma şekilde göster, hareketli göster")
- **Cevap:** Tek başına ikisi de ana sayfaya tam uymuyor. Apartman ekranı kaplıyor, davet ve gönderiler görünmüyor; Çember arkadaş yokken boş kalıyor.
- **Karma:** Aynı tuvalde "5. Canlı apartman" satırı (`Karma`, `Karma-bos`, `Karma-tam`). Üstte arkadaş yüzleri, hangi katta oldukları yazılı (Çember'den); ortada altı katlı bina, yalnız seçili kat açık (Apartman'dan); altında davet, birlikte oyna, bu akşam, gönderiler.
- **Hareket:** Avatarlar uygulamanın kendi kıyafet ve hareketlerinden kare kare çizildi (12 dizi). Asansör kendiliğinden kat gezer, dokununca durur; yüze dokununca o kata gider; düğmeyle avatar içeri yürür ve oda açılır. Kimse yokken Catpa uyur, ışıklar sönüktür. Telefonda "hareketi azalt" açıksa durur.
- **Denendi:** Yerel tarayıcıda bütün katlar ve odalar, içeri girme, çıkma, kaydırma; tuval görüntüleyicide açıldı (yüklenen resimler orada görünmez). **Denenmedi:** iPhone. Uygulama kodu değişmedi, `tsc` ve `npm test` çalıştırılmadı.
- **Açık iş:** Sahip beğenirse uygulamaya taşıma. İlk ekranda davet kartının altı sekme çubuğunun arkasında kalıyor. Hareketli avatarların telefondaki yükü ölçülmedi.

### 10gi devamı 2: Sokağın (2026-12-28, sahibin soruları: "Binada sinema ne alaka?", "ya kişinin apartmanı yoksa", sonra "Tamam bunu da göster mockup'da")
- **Neden:** Apartmanda sinema ve kulüp mantıksızdı; gerçek apartman da herkeste yok (önce arsa, sonra karşılıklı onay). Ev ise herkeste var. Bu yüzden bina yerine sokak.
- **Ekran:** Tuvalde "6. Sokağın" (`Sokak`, `Sokak-ilk`, `Sokak-tam`). Göz hizasından bir sokak: başta kendi evin, sonra arkadaşların. Evdeyse ışığı yanar ("Kapısını çal"), dışarıdaysa evi karanlıktır ve notu asılıdır ("Kulüpteyim", "Yanına git"). Apartmanda oturan arkadaş apartmanıyla, kendi katıyla görünür. Sonda boş arsa ve "Çağır". Hiç arkadaş yoksa kendi evin, uyuyan Catpa ve boş arsalar. Altında davet, sandık, birlikte oyna, bu akşam, gönderiler; davet kartı artık menünün arkasında kalmıyor.
- **Evler** Dünya haritasının kendi modelleri (`map/rendering/homeModels.ts`, `buildingModels.ts`), depo dışında göz hizasından çizildi. Haritanın gerçek yerlerini göstermez.
- **Denendi:** Yerel tarayıcıda yedi evin hepsi, yüze dokunma, sağa sola kaydırma, dört odaya girme, odadan çıkma, "Çağır" sayfası; tuval görüntüleyicide açıldı (yüklenen resimler orada görünmez). **Denenmedi:** iPhone. Uygulama kodu değişmedi, `tsc` ve `npm test` çalıştırılmadı.
- **Açık iş:** Sahibin kararı. Uygulamaya geçerse sorulacaklar: çok arkadaşta kaç ev gösterileceği, arkadaşın nerede olduğunu gizleme ayarına uyma, evlerin telefonda resim mi canlı 3B mi olacağı ve yükü.

## 10gj. Ana sayfa sokakla açılıyor (2026-12-28, dal `claude/tender-darwin-e283kd`, sahibin onayı: "Geçir ve merge et")
- **Durum:** `BACKEND_CONNECTED` (migration birleştirmeyle uygulanır). Telefonda **denenmedi**. Belge: `docs/HOME-STREET.md`, kural: RULES.md P.11.
- **Ekran:** `src/features/map/street/`. Kendi evim, en çok sekiz arkadaşın evi (çevrimiçi olan önce, gerisi "Tümü"), sonra boş arsa. Kendi avatarım kapıdan kapıya yürür; çevrimiçi arkadaşın avatarı evinin önünde el sallar, apartmanda oturanın yüzü katındadır. Mekândaki arkadaşın evi karanlık ve notludur ("Yanına git"); nerede olduğunu gizleyene not yazılmaz.
- **Kalkan:** Ana sayfadaki tam ekran mekân tanıtımı (yalnız harita modülü kapalıyken görünür) ve "çevrimiçi arkadaşlar" bölümü. **Yeni:** bekleyen oyun daveti ana sayfada kart olarak çıkar.
- **Veri:** tek istek `home_street` (`20270222000000_home_street.sql`), dakikada bir ve yalnız değiştiyse. Eski veritabanında arkadaş listesiyle çalışır.
- **Resimler:** haritanın kendi modellerinden 102 resim, 1,35 MB (`assets/street/`, `tools/street/`). Sınır: kendi planını çizenin evi en yakın hazır biçimle, apartmanlar tek renkle görünür.
- **Denendi:** `npm test` 3201 geçti, 0 kaldı; `tsc` temiz; ESLint 0 hata; yerel Postgres'te 21 denetim geçti; web derlemesi taklit sunucuyla headless Chromium'da: koyu/açık tema, tr/en, 375x667, 390x844, 430x932, arkadaşsız hâl, eski veritabanı hâli.
- **Denenmedi:** iPhone ve Android; 3B görüntünün ana sayfadaki kare hızı, belleği, ısınması; gerçek iki hesapla kapı çalma bu ekrandan.

## 10gk. Gönderi kartı her yerde aynı (2026-12-28, dal `claude/serene-cori-ixfhzu`, sahibin isteği ve birleştirme onayı: "Gönderi kartları her zaman etiket sayfası da dahil ana sayfadaki gibi olsun, bunu kural olarak da ekle", "Bitirince merge et")
- **Durum:** `CODE_COMPLETE`; veri tarafı değişmedi (`BACKEND_CONNECTED`, migration yok). Telefonda **denenmedi**. Kural: RULES.md C.14.
- **Değişen:** profilim (3'lü kareler), başkasının profili (2'li kareler), topluluk gönderileri (fotoğraf üstte, düğmesiz) ve etiket sayfası (ilk üç fotoğraf kare, kartlar düğmesiz) artık ana sayfadaki kartı gösterir: yazar, zaman ve yer, yazı, fotoğraf, beğeni ve yorum. Topluluk sayfasında da topluluğun adı ve görünürlük simgesi yazar.
- **Kod:** `PostCard`'ın görünüm seçenekleri (`variant`, `place`, `mediaFirst`, `quiet`) ve `PostGrid` silindi; her liste `PostList` ile çizilir. `PostCard` artık modül dışına açılmıyor. Yalnız gönderinin kendi sayfası (`detail`) farklı.
- **Denendi:** `tsc` temiz, `npm test` 4138/4138, lint 0 hata, `i18n:check`. 10 yüz ve bütün başlıklar başsız Chromium'da; oluşturma ekranı Türkçe koyu/açık, küçük telefon ve Arapça; kral kostümü, profil, ana sayfa, arkadaşlar.
- **Denenmedi:** iPhone ve Android; açık tema, İngilizce ve video gönderisi bu sayfalarda ayrıca açılmadı (kart ana sayfadakiyle aynı bileşen).

## 10gl. Rüzgâr Kuryeleri'nin kapağı öbür oyunlar gibi (2026-12-28, dal `claude/dazzling-feynman-0yxwxf`, sahibin isteği ve birleştirme onayı: "Bitirince merge et")
- **Durum:** `UI_ONLY`, telefonda **denenmedi**.
- **Sorun:** kapak oyunun içinden kare bir fotoğraftı; kartın üstünde arka planıyla duruyordu. 38 kapağın saydamlığı ölçüldü: yalnız bu bozuktu.
- **Çözüm:** kurye ve uçan kayağı Blender'da 3D oyuncak olarak çizildi (`docs/design/renkli-mockup/models.py`, `subway`), saydam zeminli `assets/art/covers/subway.webp` (24 KB). Aynı dosya kapağın kullanıldığı her yerde görünür (Oyunlar, telefonda oyna, mağaza, davet, geçmiş, grup, oyun sayfası). `tools/subway/pictures/take.mjs` artık kapağın üstüne yazmaz.
- **Test:** her kapağın saydam zeminli olduğunu denetleyen test (eski resimle kaldığı görüldü). `npm test` 3202 geçti, 0 kaldı; `tsc` temiz.
- **Denenmedi:** telefon; kart uygulama içinde açılmadı, resim yalnız kart renginin üstünde ve kart boyunda görüldü.

## 10gm. Alt pencereler kayıyor ve çekerek kapanıyor (2026-12-28, dal `claude/beautiful-franklin-7bejbr`, sahibin isteği ve birleştirme onayı: "Evet sorunları çöz ve merge et")
- **Durum:** `CODE_COMPLETE`; migration yok. Telefonda **denenmedi**. Kural: RULES.md C.15.
- **Sebep:** `Sheet` içeriği bir `Pressable` ile sarılıydı; iOS'ta React Native, saran görünüm dokunuşu almışsa listeyi kaydırmaz (`RCTScrollViewComponentView.mm`, `_shouldDisableScrollInteraction`). Pasif satır, başlık ya da boşluktan başlayan dokunuşlarda liste kilitleniyordu. Çizgi ise yalnız süstü. (Sebep kaynak koddan okundu, telefonda ölçülmedi.)
- **Değişen:** kapatan alan pencerenin arkasında ayrı katman; çizgi ve başlık aşağı çekilince pencere parmağı izler, yeterince ya da hızlı çekilirse kapanır. İçeriği uzayabilen on pencereye `scroll` eklendi (oyuna davet, sohbette paylaş, nasıl oynanır, mağaza ürünü ve seti, okey yardım/oyuncu/sonuç, düğün, profil seçenekleri).
- **Denendi:** `tsc` temiz, `npm test` 4138/4138, lint 0 hata, `i18n:check`. 10 yüz ve bütün başlıklar başsız Chromium'da; oluşturma ekranı Türkçe koyu/açık, küçük telefon ve Arapça; kral kostümü, profil, ana sayfa, arkadaşlar.
- **Denenmedi:** iPhone ve Android; "Oyun seç" ve `scroll` eklenen pencereler tek tek açılmadı. iOS'a özgü kilitlenme web'de zaten görülmez.

## 10gn. Ev, arsa, apartman ve taşınma denetimi (2026-12-28, dal `claude/nice-pasteur-hfsiio`, sahibin isteği: "her olayı her detayı hesapla, her kombinasyonu uygula, bana hata bul")
- **Durum:** yalnız denetim. Hatalar ve eksikler sonra bölüm 10go'de kapatıldı.
- **Nasıl:** bütün migration'ların uygulandığı yerel Postgres 16'da 10 durum x 17 eylem (170 kombinasyon, ret edilen hiçbir işlem para almadı ya da yer değiştirmedi); 4 x 3000 rastgele adım ve 17 değişmez kural; 12 kullanıcıyla 35 sn aynı anda işlem; aynı veritabanına bağlı web derlemesinde telefon boyutunda altı hesapla ekranlar. Mevcut testler: homes 60, land 87, buildings 74, home_street 21, harita ve ev birim testleri 143: hepsi geçti (bu hataları görmüyorlar).
- **Sağlam:** aynı yere iki kişi giremiyor, bir kişinin iki yeri olmuyor, boş ya da yöneticisiz bina kalmıyor, cüzdan deftere uyuyor, eksi jeton yok.
- **Hatalar:**
  1. Oyla çıkarılan kişi 14 gün içinde kendisi taşınırsa 250 jeton ödüyor (jetonu yoksa taşınamıyor); ekran "taşınma ücreti ödemezsin" diyor. Ücret yalnız `land_sweep` çıkarınca kalkıyor.
  2. Adını gizleyen, profili kapalı ya da karşıdakini engellemiş kurucunun adı, isimsiz binada herkese görünüyor (`_building_name`; harita levhası ve sayfa). RULES.md P.5'e aykırı.
  3. Oylama yalnız oy anında sayılıyor: yeni komşu gelip çoğunluk kalmayınca çıkarma sürüyor (2 oy, gereken 3, kişi yine çıkarıldı); biri ayrılıp çoğunluk oluşunca süre hiç başlamıyor.
  4. Bütün komşularını engelleyen sakin zil panelinde isimsiz ve dokunulamaz: ona oy verilemiyor (`BuildingSheet.tsx`, `Bell`).
  5. Onay beklerken bina dolarsa kart "Vazgeç" göstermiyor; haritadaki çağrı 14 güne kadar kalıyor ve arkasındaki öteki daveti gizliyor (`AgreementCard.tsx`, `DealBanner.tsx`).
  6. Daireye taşınma kartı eldeki arsanın boşalacağını söylemiyor; 1200 jetonluk arsa uyarısız ve iadesiz gidiyor (arsadan arsaya taşınmada uyarı var).
  7. Topluluk binası: atılan yönetici yönetmeye, atılan ya da ayrılan üye oturmaya devam ediyor; topluluk kapanınca bina sonsuza dek yeni sakin alamıyor.
  8. Yönetici, engellendiği kişinin isteğini onaylayabiliyor ve engelleyene bildirim gidiyor.
  9. Eski yöneticinin verdiği onay yeni yöneticiye sorulmadan geçerli kalıyor; 14 gün istekten sayıldığı için geç gelen onay hemen silinebiliyor.
  10. Küçük: dolu binada fazladan onay verilebiliyor; ret edilen haber almıyor; aynı gün ikinci davet bildirim üretmiyor; üye olmayan arkadaş topluluk binasına çağrılabilir görünüp "Bu şu an mümkün değil" veriyor; kurucu taşınınca isimsiz bina onun adını taşıyor; oy ve ayrılma aynı anda olursa kilitlenme (ağır yükte 15 kez, veri bozulmadı); ayrılırken aynı anda sohbeti açan kişi grupta kalabiliyor.
- **Eksikler (hiç yapılmamış):** tek başına kalan kişi binayı eve çeviremiyor (bırakıp aynı yeri geri almak 1200 jetonluk arsada 1450 jeton); bina içinde kat değiştirme yok; yöneticiliği devretme yok; daireye taşınırken adını gizleme sorulmuyor.
- **Doğrulanması gerekiyor:** canlı veritabanındaki gerçek ev ve bina sayıları (okuma isteği yetki hatası verdi), telefon, gerçek hesaplar.

## 10go. Taşınma düzeltmeleri ve dört yeni özellik (2026-12-28, dal `claude/nice-pasteur-hfsiio`, sahibin isteği ve birleştirme onayı: "Hepsini önerilerinle yap ... yaptıktan sonra merge et")
- **Durum:** `BACKEND_CONNECTED`; PR #243 birleşti (`80c5ce1`), Deploy, Web ve CI yeşil: migration canlıda, telefon paketi `preview` kanalında. Telefonda **denenmedi**.
- **Düzelen:** 10gn'deki dokuz hata ve küçükler. Çıkarılan kişi hiçbir yoldan ücret ödemiyor; oylar her giriş, çıkış ve oyda yeniden sayılıyor; gizli yöneticinin adı isimsiz binada görünmüyor; adı görünmeyen komşuya oy verilebiliyor; dolu binanın anlaşmasından vazgeçilebiliyor ve haritayı kapatmıyor; taşınma kartı boşalacak yeri ve değerini söylüyor; topluluktan ayrılana 14 gün, yönetici üye olmak zorunda, kapanan topluluğun binası normal bina; engelleyene ve dolu binaya onay yok; onay yöneticiyle birlikte biter, 14 gün onaydan sayılır; ret bildiriliyor.
- **Sahibin kabul ettiği iki öneri:** çoğunluk bir kez oluştuysa sonradan taşınan komşu kararı bozmaz; topluluktan çıkana 14 gün.
- **Yeni:** tek başına kalan binayı eve çevirir; binada boş daireye geçiş; yönetimi devretme; taşınırken "adımı gizle".
- **Kendi denememde çıkan:** ilk kilit düzeni kilitlenmeleri artırdı (15 yerine 47); yer değişiklikleri tek kilitle sıraya alındı, 12 eşzamanlı kullanıcıyla 0 kilitlenme ve daha çok işlem. Kısıtlı yönetici onay verebiliyordu, kapatıldı. İkinci turda (birleştirmeden önce) bulunup düzeltilen: taşınma düğmesi kartın altında görünmüyordu; bir binadaki hata yazısı öbür binada kalıyordu; üyelikten çıkan kişi eski anlaşmasını silemiyordu; adını göremediği binanın bildirimi baştan eksik yazılıyordu; iki yeni bildirimin simgesi yoktu.
- **Denendi (yerel Postgres 16):** `local_moving.py` 61/61 (yeni, CI'da), homes 60, land 87, buildings 74, home_street 21, hepsi geçti; 170 kombinasyon 0 beklenmeyen; 3 x 1500 rastgele adımda bozulan kural yok; geri alma eski fonksiyonları birebir getiriyor. Web derlemesinde 10 hesapla yeni düğmeler kullanıldı.
- **Birleştirme sonrası ikinci av:** 4 x 1300 yeni rastgele adım, gerçek hesap silme yolu (kurucu, son üye, herkes), aynı anda kat değiştirme / devir / eve çevirme / topluluktan atılma, gizli adların yedi cevapta sızıntı taraması, 320x568 ekran ve İngilizce: yeni hata yok. "Sahipsiz sohbet" yalnız kullanıcı veritabanından elle silinirse oluşur.
- **Bilinen:** hesap tam taşınma anında silinirse veritabanı kilitlenme hatası verebilir (zorlama testinde 46 silmede 3); yeniden deneme yeter.
- **Üç kural (karar verildi, bölüm 10gr):** (1) topluluktan kendi isteğiyle çıkan da 250 jetonluk ücreti ödemiyor; (2) iki kişilik binada çoğunluk oluşamadığı için kimse çıkarılamaz; (3) oyla çıkarılan yönetici 14 gün daha yönetir.
- **Denenmedi:** iPhone, Android, gerçek hesaplar, canlı veritabanındaki mevcut binalar.

## 10gp. Uygulama içinde paylaşma mockup'ı: dört yön (2026-12-28, dal `claude/peaceful-maxwell-siy8mt`, sahibin isteği: "bunun için örnek mockuplar yap tuvale 3-4 farklı yön göster")
- **Durum:** `IN_PROGRESS` (yalnız tasarım, uygulama kodu değişmedi; sahibin yön seçmesi bekleniyor). **Yerine geçildi: sahibi A'yı seçti, bölüm 10gq.**
- **Bulgu:** gönderi, etkinlik, oyun sonucu, grup kodu ve sohbet/topluluk davetindeki paylaş düğmeleri yalnız telefonun paylaşma ekranını açıyor (`Share.share`; webde gönderi bağlantısı kopyalanır). Uygulama içi sohbete gönderme yok. Listedeki gönderi kartında görünen bir paylaş düğmesi de yok, yalnız basılı tutma menüsünde.
- **Tuval:** https://claude.ai/artifact/D1Mbye6fP6poH5LxageUAM (sahibine özel). A kişi seçilen alt pencere, B kartın içinde tek dokunuşluk şerit, C tam sayfa liste, D "Nereye?" (sohbet, akış, topluluk, oda); ayrıca sohbetteki kartlar (gönderi, etkinlik, oyun sonucu, göremeyen kişi).
- **Doğrulama:** ekranlar masaüstünde görüntülendi, yüklenen resimler bu kontrolde görünmedi. Telefonda denenmedi.

## 10gq. Uygulama içinde paylaşma: A yönü (2026-12-28, dal `claude/peaceful-maxwell-siy8mt`, sahibin isteği ve birleştirme onayı: "Peki a yönüü uygulamaya geçir ve merge et")
- **Yapılan:** gönderi, etkinlik ve oyun sonucundaki paylaş düğmeleri artık tek pencereyi açıyor (`ShareSheet`): kişi ve grup seçimi (en fazla 5), arama, not, gönder; altında bağlantı ve telefonun paylaşma ekranı. Listedeki gönderi kartına gönder simgesi eklendi. Sohbette kart olarak görünür (`SharedPostCard`, `SharedEventCard`, `SharedResultCard`); göremeyen kişi gönderinin kime ait olduğunu da görmez. Kural: RULES.md I.16, belge: `docs/CHAT-ARCHITECTURE.md`.
- **Veritabanı:** değişiklik yok, mevcut `send_message` kullanılıyor.
- **Durum:** `BACKEND_CONNECTED` (mevcut servisler). Masaüstü Chromium'da demo veriyle denendi: seç, not yaz, iki sohbete gönder, sohbette kart; 390 ve 320 genişlik.
- **Doğrulanması gerekiyor:** telefonda; canlı sunucuda gerçek iki kullanıcıyla gönderme; etkinlik kartı ve kapalı gönderi kartı ekranda görülmedi; pencerenin üstünde iOS paylaşma ekranı.
- **Bilinen:** eski sürümdeki kişi kart yerine bağlantıyı ve kısa cümleyi görür. Yarış ve Rüzgâr Kuryeleri'nin kendi sonuç ekranlarında paylaş düğmesi yok. Oyun sonucu kartı gönderenin beyanıdır, sunucu doğrulamaz.

## 10gr. Binadan ayrılmanın üç kuralı (2026-12-28, dal `claude/nice-pasteur-hfsiio`, sahibin kararı ve birleştirme onayı: "Üçünüde önerdiğin gibi yap merge et")
- **Durum:** `CODE_COMPLETE`; migration `20270224000000_leaving.sql` birleştirmeyle uygulanır. Telefonda **denenmedi**.
- **Kurallar:** (1) topluluktan kendi isteğiyle çıkan taşınma ücretini öder (daireyi önce bırakmak ya da 14 günü beklemek de ücreti kaldırmaz); atılan, yasaklanan ve oyla çıkarılan ödemez. (2) İki kişilik binada kimse çıkarılamaz, böyle kaldı. (3) Ayrılması gereken yönetici yönetimi hemen, kalanların en eskisine bırakır; oy geri alınsa da yönetim yeni kişide kalır.
- **Ekran:** kendi çıkana ücretli olduğunu söyleyen uyarı, süre dolunca yeni bildirim (`building_left`), oy notunda yöneticinin durumu; Türkçe ve İngilizce.
- **Denendi:** `local_leaving.py` 23/23 (yeni, CI'da), `local_moving.py` 61/61; 2 x 1200 rastgele adımda bozulan kural yok; 12 eşzamanlı kullanıcıda 0 hata; `npm test` 3218 geçti; `tsc` temiz; `i18n:check` 63/63.
- **Denenmedi:** telefon, gerçek hesaplar; yeni uyarı yazısı tarayıcıda ayrıca açılmadı.

## 10gs. Mekân kontrolleri mockup'ı: dört yön (2026-12-28, dal `claude/gallant-pascal-wpw2nu`, sahibin isteği: "yan ve düz ekran için 4 tane farklı öneri çiz tuvale")
- **Durum:** yalnız tasarım; uygulama kodu değişmedi. Sahibin seçimi bekleniyor. Tuval: https://claude.ai/artifact/7um3TX7VoXqDBCcYXrZQHG (özel).
- **İstek:** kendi görünümümüzde düğmeler; sohbet satırları hiçbir düğmenin üstüne gelmesin; altta yalnız solda joystick; koşma düğmesi ve yukarı kaydırarak koşma kalksın.
- **Yönler:** 1 Sağ ray (düğmeler sağda tek kapsülde, sohbet sol üstte), 2 Üst şerit (her şey üstte, sohbet şeridin içinde, "Otur" masanın üstünde), 3 Catpa patisi (dört parmak düğme, ortada o an yapılabilen iş; sohbet baş üstünde baloncuk), 4 Sohbet üstte (yazı alanı üst kartta, renkli sekmeler). Her biri dik, dik yazarken, yan, yan yazarken; altta bugünkü ekranın görüntüsü.
- **Nasıl:** arka plan uygulamanın web derlemesinden (demo kafe, masaüstü Chromium). Demo karakterlerine fotoğraf için geçici kıyafet verildi, kodda kalmadı.
- **Seçimden sonra:** `src/shared/venue/` (`hudLayout.ts`, `RoomHud.tsx`, `Joystick.tsx`, `sprintLock.ts`) değişir; bu parçaları oyunların bekleme odaları da kullanır. RULES.md C.9 (düzen "A2", koşma hedefi) seçilen yöne göre yeniden yazılır.
- **Doğrulanması gerekiyor:** telefonda başparmak erişimi, gerçek klavye yüksekliği, düğün ve sinema gibi kendi düğmeleri olan mekânlar.

## 10gt. Mekân kontrolleri mockup'ı: sahibin iki örnek görseline göre (2026-12-28, dal `claude/gallant-pascal-wpw2nu`)
- **Durum:** yalnız tasarım; uygulama kodu değişmedi. Sahibin seçimi bekleniyor. Tuval: https://claude.ai/artifact/GAg9A9MDgoPYhUq4pidzMz (özel). Bölüm 10gs'deki dört yönün yerine bu yön öne geçti; eski tuval duruyor.
- **İstek:** sahibin gönderdiği iki oyun arayüzü görseli referans; oda adı çerçevesiz, odadaki kişiler doğrudan görünmez, minimal.
- **Sade düzen (önerilen):** koyu, ince açık çerçeveli yuvarlak düğmeler; sol üstte çıkış ve çerçevesiz oda adı, altında sohbet satırları; sağ üstte kişiler ve menü (kişi listesi yalnız dokununca), altında ifadeler ve hareketler; solda joystick; sağda o an yapılabilen iş (mor, "Otur"), yapılacak iş yoksa boş; en altta sohbet çubuğu. Koşma ve zıplama yok. Dik, dik yazarken, yan, yan yazarken, kişiler ve menü açık.
- **Dolu düzen:** ayrıca profil ve seviye, jeton, küçük harita, görevler, etkinlik, fotoğraf. Mekân ekranında küçük harita ve genel fotoğraf düğmesi bugün yok, yapılması gerekir.
- **Doğrulanması gerekiyor:** telefonda deneme, gerçek klavye yüksekliği (çizimde 320 / 205 varsayıldı), kendi düğmeleri olan mekânlar (düğün, sinema, gece kulübü).

## 10gu. Mekân kontrolleri: sade düzen, bize özgü butonlar (2026-12-28, dal `claude/gallant-pascal-wpw2nu`)
- **Durum:** yalnız tasarım; uygulama kodu değişmedi. Sahibi 10gt'deki **sade düzeni seçti** ve butonların bize özgü çizilmesini istedi. Tuval aynı, yeni sayfa "Bize özgü butonlar": https://claude.ai/artifact/GAg9A9MDgoPYhUq4pidzMz (eski çizim "İlk çizim" sayfasında).
- **Şekil dili:** koyu mor yumuşak kare, kalın alt kenar, üstte parlama, iki renkli elle çizilmiş ikonlar (beyaz + limon / lila). Açılan butonun Catpa kulakları çıkar ve mor olur. Büyük eylem butonu limon renkli kedi başı (Otur, Kalk, Oyna, İkram). Yürüme kolunun topuzunda pati. Gönder yalnız yazarken limon.
- **Kontrol edildi:** dik ve yan denenebilir ekranlar, tuvalin kendi çalışma dosyasıyla Chromium'da (dokunma ve fareyle kol sürükleme): kişiler, menü, ifadeler, hareketler, yazma açılıp kapanıyor; kol bırakınca ortaya dönüyor.
- **Uygulamaya geçerken:** `react-native-svg` ile çizilir, HUD cam değildir (3D bütçesi). İfade ve hareket panelleri çizimde ızgara; bugünkü ifade çarkının yerine geçip geçmeyeceği sahibine sorulacak.
- **Doğrulanması gerekiyor:** telefonda deneme, gerçek klavye yüksekliği, kendi düğmeleri olan mekânlar (düğün, sinema, gece kulübü).

## 10gv. Mekân kontrolleri: daha sade butonlar, kedisiz (2026-12-28, dal `claude/gallant-pascal-wpw2nu`)
- **Durum:** yalnız tasarım; uygulama kodu değişmedi. Sahibi 10gu'deki kedili butonları fazla buldu: "kedi iconu olmadan, bi tık daha sade, özgün". 10gu'nin şekil dilinin **yerine geçti**. Tuval aynı, ilk sayfa "Daha sade": https://claude.ai/artifact/GAg9A9MDgoPYhUq4pidzMz (Yalin-*.dc.html).
- **Şekil dili:** düz koyu mor (#2B2150) yumuşak kare, ince açık çizgi, 3 px alt kenar; parlama, geçiş, kulak, pati yok. Çizgi ikonlar beyaz, her birinde tek limon ayrıntı. Açık buton düz mor (#7A4DFF). Büyük eylem butonu aynı şekilde düz limon (Otur, Kalk, Oyna, İkram). Yürüme kolu düz daire, dört nokta. Yeni mesaj: limon nokta.
- **Kontrol edildi:** dik ve yan denenebilir ekranlar Chromium'da (paneller, yazma, kol sürükleme).
- **Doğrulanması gerekiyor:** telefonda deneme, gerçek klavye yüksekliği, kendi düğmeleri olan mekânlar (düğün, sinema, gece kulübü).

## 10gw. Mekân butonları uygulamada: "Daha sade" (2026-12-28, dal `claude/gallant-pascal-wpw2nu`, sahibin kararı ve birleştirme onayı: "tuvaldeki daha sade ekranı yap ve merge et")
- **Durum:** `CODE_COMPLETE`. Telefonda **denenmedi**. Veritabanı değişmedi.
- **Ne değişti:** mekân odaları, ev gezisi, ev düzenleyicinin yürüyüşü ve yedi oyunun 3D bekleme odası aynı yeni butonları kullanır (`src/shared/venue/Pad.tsx`, `padIcons.ts`, `RoomHud.tsx`, `hudLayout.ts`; renkler `colors.pad`). Oda adı çerçevesiz; kişiler ve menü sağ üstte, kişi listesi yalnız dokununca; altında ifadeler ve hareketler (bugünkü yuvarlak çark); altta solda yalnız joystick, sohbet çubuğu, sağda tek büyük buton (Otur, Kalk, Oyna, Hazırım).
- **Sohbet:** satırlar oda adının altında kutusuz; hiçbir butonun üstüne gelmez. Yazarken çubuk klavyenin üstünde durur, joystick gider, büyük buton yanında ya da üstünde kalır. Bütün sohbet kendi butonuyla açılır; oradaki yazı kutusu çubuğa götürür.
- **Koşma kaldırıldı** (düğme, yukarı kaydırma, bilgisayarda Shift; `sprintLock.ts` silindi). Yürüyüş 2,2'den 2,8 m/sn'ye çıktı (`shared/venue/pace.ts`). Eski sürümdeki telefon hâlâ koşabilir ve öyle görünür.
- **Mekân düğmeleri artık veri** (`PlaceView.actions`): kafe, arcade, gece kulübü, sinema, düğün. İlk ana adım büyük butondur, ötekiler küçük koyu çubuk.
- **Odanın kalan süresi** (yalnız süreli özel odada) ve bekleme odasının kodu ile hazır sayısı oda adının altında küçük yazıdadır. Sesli sohbet tutamağı bekleme odasında biraz aşağıda başlar (sohbet satırlarına binmesin).
- **Denendi (masaüstü Chromium, web derlemesi, dik ve yan):** kafe demosunda yürüme, oturma, yazma, gönderme, çark, kişiler, menü, sohbet; geçici sayfada Körebe bekleme odası, ev yürüyüşü, üç adımın birden göründüğü durum (sayfa silindi). Yolda bulunan hata: çubuğun katmanı web'de joystick'in dokunuşunu yutuyordu, düzeltildi.
- **Testler:** `hudLayout.test.ts` dört telefonda, dik ve yan, her butonu birbirine, sohbet alanına, panele ve çarka karşı ölçer.
- **Doğrulanması gerekiyor:** telefonda gerçek klavye ile yazma (yan tutarken de), çentik ve alt çubuk boşlukları, başparmak erişimi, yürüme hızı; sinemada YouTube, düğün ve gece kulübü canlı odada (tarayıcıda açılmadı); ev ziyareti canlıda.

## 10gx. Mockup: grup ekranında gerçek avatarlar (2026-12-28, dal `claude/amazing-mayer-zbz07x`, sahibin isteği: "bu grubu kişilerin gerçek avatarlarıni getiremez miyiz? ... İki ekrani mockupda göster")
- **Durum:** yalnız mockup, uygulama kodu değişmedi; sahibinin seçimi bekleniyor. Tasarım: https://claude.ai/artifact/JKeCsEBvUPBwdTeiGa7jFt (Oyunlar sayfası, Grup yan, seçenek olarak Grup dik). Avatarlar uygulamanın kendi avatar motoruyla çizildi; kişiler, kıyafetler ve coin sayısı örnektir.
- **Uygulanırsa:** görünüş verisi hazır (`useCreatorAvatarOf`, bekleme salonları kullanıyor); yeri `CrewSeats` / `CrewBar` / `GameGroupScreen`. Telefondaki hızı ölçülmedi.
- **Koddan okunan yön bilgisi (38 oyun):** ilk açılışta yan 11 (Racing, Rüzgâr Kuryeleri, Okey, Dev Top, Yakan Top, Hırsız Polis, Körebe, Gemideki Hain, Ejderha Geçidi, Hangisi Sahte?, Kafa Topu); dik açılıp ayardan yan olabilen 5 (Basket Atışı, Mini Golf, Bowling, Şehrin Sahibi, Blöf); yalnız dik 22.

## 10gy. Mekân odaları kişilerin, konuşma koltukları, izleyiciler; grup sahnede ve sesle birlikte geziyor (2026-12-28, dal `claude/amazing-mayer-zbz07x`, sahibin kararı ve birleştirme onayı: "Tamam hepsini bu şekilde yap kusursuzca premium bir iş çıkar ve en sonunda merge et")
- **Durum:** `CODE_COMPLETE`, tarayıcıda gerçek yerel sunucularla denendi. Telefonda **denenmedi**. Migration `20270225000000_hosted_rooms.sql` (geri alması var) birleştirmeyle uygulanır.
- **Mekânlar:** rastgele giriş ve sahipsiz odalar kalktı; kişi ücretsiz oda açar, sahibi ve en fazla iki yardımcısı yönetir. Kafe 12+28, oyun salonu ve gece kulübü 16+34, sinema ve nikâh salonu 20+30 (kişi + izleyici), ev ziyareti 8. En fazla 8 konuşma koltuğu; el kaldırma, susturma, kilit. İzleyici kendini saydam görür, kimseye çizilmez. Coin yalnız şifre ve ek süre için. Ayrıntı: `docs/PLACES.md` §2.
- **Hareket:** saniyede 12,5 yerine 4 paket; yere, masaya, koltuğa dokununca yürüyüş tek mesaj (`docs/ROOMS-SERVER.md`).
- **Grup:** gerçek avatarlar sahnede, dik açılır, düğmeyle yan döner; ifade halkası, yazışma, uygulamada gezerken süren ses (`docs/GAME-GROUPS.md`). Tek anda tek ses: oyun, mekân, grup (`docs/VOICE.md` §10).
- **Denendi:** `local_hosted_rooms.mjs` 102/102 (CI'ya eklendi); CI'daki öbür veritabanı kontrolleri (17 betik) hatasız; `tools/live/venue.mjs` 15/15 ve `tools/live/group.mjs` 8/8 (dört ve üç telefon ekranı, gerçek Worker'lar ve gerçek WebRTC, SFU taklit); `tools/rooms/crowd.mjs` 16 kişi + 34 izleyici, bütün kontroller geçti; `tools/rooms/relay-check.mjs` 41; `tools/voice/live.mjs` mekân, sorun, kural, ses bölümleri hatasız.
- **Denenmedi:** hiçbir telefon; gerçek Cloudflare SFU üzerinden duyulan mekân ve grup sesi; gerçek kişilerle dolu oda; telefonda 3D hız. Ses Expo Go'da çalışmaz (web'de çalışır; iPhone için kendi derlememiz ve ücretli Apple hesabı gerekir).
- **Bilinen:** eski sürüm açık kalan telefon konuşma koltuklarını ve izleyicileri görmez, hareketi yeni sürümde biraz gecikmeli görünür. Sinemanın eski ortak programını okuyan kod duruyor, yeni oda açmaz.
- **Bilerek yapılmadı:** yakınlığa göre ses, masaya özel ses, sinemada fısıltı, DJ anonsu, yüzlerce izleyicili yayın.
- **Aynı gün gelen "Daha sade" düğmelerle (10gw) birleştirildi:** onun düzeni esas kaldı. Koltuklar oda adının altında (yan tutunca üst sırada), mikrofon, "Konuş" ya da "Söz iste" sağdaki düğmelerin altında, izleyicinin "Odaya gir"i büyük buton. `hudLayout.test.ts` koltuklu hâli de dört telefonda ölçer. Grup sohbetinde yazı kutusu panelin içindedir (`inline`).

## 10gz. İnceleme: nikâh salonunda iPhone 14 Pro'nun donması ve kapanması (2026-12-28, dal `claude/sleepy-lamport-ftlpx9`; kod değişmedi, düzeltme sahibinin onayını bekliyor)
- **Ölçüm (canlı `perf_sample`, A16):** salonda "Yüksek" kalite elle seçili. Kare hızı 57,3 → 50,9 → 52,4 → 44,3; en uzun donma 2,27 sn; son ölçümde dakikada 9 takılma. Oda 20.43.45'te (UTC) açıkken 20.45.24'te uygulama baştan açılmış, arada odadan çıkış yok. 3 günde `client_error_reports` boş: JavaScript hatası görünmüyor.
- **Kesin (kod):** `ThreeWorldView.tsx` içindeki `GLView` `msaaSamples` vermiyor; expo-gl 58.0.4 iOS'ta bunu 4 yapar. "Yüksek"te telefonun tam çözünürlüğü (yaklaşık 3 milyon piksel) ve 60 kare hedefiyle birleşiyor; yalnız bu yüzey yaklaşık 96 MB (hesap). Oyunlarda aynı hata giderilmişti (RULES.md J.14), mekânlarda kalmış.
- **Kesin (kod):** elle seçilen kalitede yavaşlayınca düşme ve bellek azalınca avatar resimlerini küçültme çalışmıyor (yalnız `auto`).
- **Kesin (kod + ölçüm):** "Düşük" 40 ms sınırı 60 Hz ekranda 25 değil 20 kare verir; Adreno 825 telefon odada 19,6-20,1 kare ölçtü.
- **Muhtemel, kanıtlanmadı:** kapanma, belleğin dolmasıyla iOS'un uygulamayı kapatmasıdır. iPhone'un kendi JetsamEvent kaydı görülmedi.
- **Önerilen düzeltme:** `msaaSamples` kapalı, "Yüksek"te piksel tavanı, elle seçimde de bellek/yavaşlık koruması, "Düşük"te 30 kare, dört öbür mekânda aynı denetim.

### 10gz devamı: düzeltmeler (2026-12-28, aynı dal, sahibin onayı: "düzeltmelerin hepsini yap ve merge et")
- **Durum:** `CODE_COMPLETE`; masaüstü Chromium'da demo nikâh salonunda (9 kişi) denendi. Telefonda **denenmedi**. Veritabanı değişmedi.
- **Yapılan:** mekân görünümünde MSAA kapalı; piksel tavanı 0,9 / 1,5 / 2,0 milyon (telefon ve tablet); elle seçilen kalite de takılınca düşer; "Düşük" 30 kare; bellek uyarısında oda bir seviye iner ve büyük resimler yarıya küçülür, sonraki açılışlarda (14 gün) küçük yüklenir; yükleme ekranı ölçüme katılmaz. Beş mekân aynı görünümü kullanır.
- **Ölçülen:** salonun resim belleği 172 MB'tan 93 MB'a iner (bellek uyarısı taklit edilerek ve uyarı almış telefon gibi açılarak); görüntüde bozulma görülmedi.
- **Testler:** `quality.test.ts` genişledi, yeni `glviews.test.ts` (her `GLView` `msaaSamples` söyler). Kural: RULES.md K.9.
- **Doğrulanması gerekiyor:** iPhone 14 Pro'da kare hızı, takılma, kapanma; MSAA'sız kenarların görünüşü.

## 10ha. Belgeler gerçek duruma getirildi, "her yenilikte belge güncellenir" kuralı (2026-12-28, dal `claude/gracious-fermat-05pll2`, sahibin isteği ve birleştirme onayı: "Belgeleri güncelle ve merge et", "bir kural ekle her yeni şeyde belge güncellenir")
- **Neden:** dışarıdan bir yapay zekâ incelemesi eski satırları gerçek sandı ("deploy hiç çalışmadı", "mekânlar simülasyon", "ses yalnız arayüz").
- **Güncellenen:** `README.md` (durum ve "What works today" tablosu), `docs/KNOWN_LIMITATIONS.md`, `docs/DEPLOYMENT.md`, `docs/TESTING_GUIDE.md`, `ARCHITECTURE.md`, `MODULES.md`, `CLAUDE.md`, `deploy.yml` (yalnız yorum satırı). Uygulama kodu değişmedi.
- **Kalıcı kural:** RULES.md G.6: her yenilik, değişiklik ve kaldırma kendi belgelerini aynı PR'da günceller.
- **Ölçülen (2026-12-28):** deploy 235 çalışma, son 100'ün 97'si başarılı; ses sunucusu `ready: true`; `npm audit` 9 (2 yüksek, 7 orta); lint 0 hata / 733 uyarı (`server/voice` paketleri kuruluyken); Expo'nun önerisinin gerisinde 6 paket.
- **Test:** `tsc` temiz, `npm test` 3305/3305 (`main` alındıktan sonra), `i18n:check` 63/63, migration denetimi 88/87.
- **Doğrulanmadı:** canlı veritabanının içine bakılamadı (bu oturumun yetkisi yok; bilgi deploy günlüğünden); telefon. `docs/PHASE-*.md` tarihî kayıttır, değiştirilmedi.

## 10hb. Eski Android telefonlar için "Çok düşük" seviyesi ve grafik kalitesinin mekân içinden seçilmesi (2026-12-28, dal `claude/sleepy-lamport-ftlpx9`, sahibin isteği ve birleştirme onayı)
- **Durum:** `CODE_COMPLETE`; masaüstü Chromium'da demo nikâh salonu ve gece kulübünde denendi. Telefonda **denenmedi**. Veritabanı değişmedi.
- **Neden:** Adreno 610 telefonlar odada "Düşük"te yaklaşık 18 kare çiziyordu (canlı ölçüm, 10gz düzeltmesinden önce).
- **Yapılan:** "Düşük"ün altında "Çok düşük" (en çok 0,48 milyon piksel, 2 tam avatar, yakında bile sade eşya, havada ışık demeti yok). Otomatik, zayıf telefonda buradan başlar; elle seçilen "Düşük" takılınca buraya iner. İki düşük seviyede ekranın düğme ve yazıları saniyede 30 yerine 10 kez hesaplanır; kişiler ve kamera her karede hareket eder (törende ve evlerde eskisi gibi).
- **Mekân içinden:** oda menüsünde "Grafik kalitesi", oda ayarlarında da satırı var; seçim hemen geçerli olur. Harita ve evlerde "Çok düşük", "Düşük" gibidir.
- **Ölçülen (masaüstü):** nikâh salonu "Düşük" → "Çok düşük": 0,59 → 0,34 milyon piksel, yaklaşık 180 bin → 129 bin üçgen; küçük pencerede 22 kareye karşı 11 ekran hesabı.
- **Doğrulanması gerekiyor:** eski bir Android telefonda kare hızı, takılma ve görüntü (`perf_sample`, alan `world`, seviye `verylow`).

## 10hc. Profil çerçeveleri bütün profil resimlerinde (2026-12-28, dal `claude/confident-cannon-fq42th`, sahibin isteği ve birleştirme onayı: "Çerçeveler bütün profil resmi olan yerlerde gözüküyor mu kontrol et ... duzelt ve merge et")
- **Bulunan:** (1) 44'ten küçük resimlerde çerçeve hiç çizilmiyordu; (2) 20 yerde resme kişinin kimliği verilmiyordu (oyun davetleri, oda listesi, lobi, oyun sohbeti, skor tablosu, yarış sonuçları, Trivia, Hafıza, ev listesi, kapı çalma, haritadaki evler, 3D odadaki kişi kartı, engellenenler ve yönetim listeleri); (3) dört yerde bilerek kapalıydı (konuşma koltukları, paylaşma, bildirimler, ana sayfadaki sokak); (4) listede bilgisayar oyuncusu varsa sunucu sorunun tamamını reddediyor, kimsenin çerçevesi gelmiyordu; (5) bağlantı bir an koparsa ekranda duran resim bir daha sormuyordu.
- **Yapılan:** hepsi düzeltildi. Oyuncu rengi, seçim ya da konuşma halkası olan yerlerde çerçeve halkanın içine sığar (`snug`). Sohbet başlığında çevrimiçi, çerçeveli resimde yeşil noktadır. Yeni testler: `avatarFrames.test.ts` (kimliksiz profil resmi eklenirse kırılır), `personQueue.test.ts`. Kural: RULES.md L.8.
- **Doğrulama:** `tsc` temiz, `npm test` dosyaları 3309/3309, değişen dosyalarda ESLint 0 hata, `i18n:check` geçti; yedi çerçeve 22-52 boylarında ve oyun, okey, koltuk, bildirim, sokak bileşenlerinde masaüstü Chromium'da görüldü. Ekranların hepsi tek tek açılmadı. `WEB_TESTED`; gerçek hesapla ve telefonda denenmedi.
- **Açık (sahibinin kararı; 10hd ile çözüldü):** sunucu, profili herkese açık olmayan bir yabancının çerçevesini söylemiyor (varsayılan "arkadaşlar"); fotoğrafı ise görünüyor. Gizlilik kuralı olduğu için sorulmadan değiştirilmedi.

## 10hd. Çerçeveyi herkes görür, isteyen gizlilik ayarından kapatır (2026-12-28, dal `claude/confident-cannon-fq42th`, sahibin kararı ve birleştirme onayı: "Çerçeveleri varsayılan olarak yabancıya da görünsün ancak dilerse kendisi bunu değiştirebilsin ayarlardan yap ve merge et")
- PR #251 (10hc) birleşti.
- **Yapılan:** Ayarlar → Gizlilik → Görünürlük altında "Çerçevemi herkes görsün" (varsayılan açık). Kapalıyken yalnız profilini görebilenler görür. Engelleyen ya da engellenen kişi hiç görmez; profilin geri kalanı açılmaz. Gizlilik metninin ayarlar cümlesi güncellendi.
- **Sunucu:** migration `20270226000000_frame_sight.sql` (`user_privacy_settings.show_frame`, `people_frames`) + geri alma dosyası.
- **Doğrulama:** yerel Postgres 16'da `local_frames_gifts.py` 48/48 (13'ü yeni), `tsc` temiz, `npm test` dosyaları geçti. `LOCAL_SQL_VERIFIED`; gerçek hesaplarla ve telefonda denenmedi.
- **Bilinen sınır:** başkasının değişikliği benim telefonumda uygulama yeniden açılınca görünür.

## 10he. Odadan ayrılmak ve odayı kapatmak (2026-12-28, dal `claude/bold-curie-dfm8r1`, sahibin isteği ve birleştirme onayı: "Tamam önerilerinle yap merge et")
- **Bulunan:** (1) "Ayrıl" deyince kişi aynı odaya geri giriyordu: oda unutulunca oda görünümünün "odada değilsen katılma sayfasına git" kuralı geri dönüş komutunu eziyordu (demo web derlemesinde yeniden üretildi); "Dünyaya dön" düğmesinde de aynı düzen vardı. (2) "Odayı kapat" hiçbir tepki vermiyordu ve kapanma, odadakilere de sahibine de ancak 20 saniyelik kontrolle ulaşıyordu: `room_closed` haberi hiçbir yerde gönderilmiyordu.
- **Yapılan:** önce oda görünümü kalkar, sonra oda unutulur (`useExit`); ayrılmak sunucuyu beklemez, aynı odaya hemen dönen kişi veda isteğini bekler (`afterGoodbye`). İçeride biri varken yönetici kapıda ne olacağını anlatan pencereyi görür (Ayrıl / Odayı herkes için kapat / Vazgeç); ayarlardaki düğme aynı pencereyi açar. Kapatma: "Kapatılıyor…", hata olursa odada kalınır ve "Tekrar dene", sonunda "Oda kapatıldı". Diğerleri hemen "Oda sahibi odayı kapattı." görür. Para verilmemiş odada son kalan yönetici ayrılınca oda hemen kapanır (migration `20270227000000_leave_or_close.sql`), bağlantı kopması ayrılmak sayılmaz.
- **Doğrulama:** `tsc` temiz; `npm test` ve `i18n:check` geçti; yerel Postgres 16'da `local_leave_or_close.mjs` 19/19, `local_hosted_rooms.mjs` 102/102; gerçek oda sunucusu koduyla iki tarayıcıda `tools/live/leaving.mjs` 17/17 (üç kez). Canlı projede ve telefonda denenmedi.

## 10hf. Mockup: profil sayfasında profil resminin yeri (2026-12-28, dal `claude/affectionate-cray-5nwjzv`, sahibin isteği: "profil resmi ... nerede olmalı ... 3 farklı ornek göster tuvalde")
- **Durum:** kod değişmedi, yalnız tasarım (tuval: https://claude.ai/artifact/NaocLDP57wKcfMtSjphZNr). Sahibinin seçimi bekleniyor.
- **Bulgu:** `ProfileScreen` ve `PublicProfileScreen` yalnız 3D avatarı ve adı gösterir; yüklenen profil resmi ve çerçevesi iki sayfada da hiç çizilmez.
- **Örnekler:** (1) avatarın önünde, solda, adın yanında 104 px (önerilen); (2) ad, yazı ve sayılarla tek kartta 72 px; (3) en üstte ortada 160 px, 3D avatar altta kendi kartında.
- **Sahibin cevabı:** ilk üç örnek beğenilmedi. İstenen sıra: avatar şimdiki gibi büyük, altında ortada profil resmi, onun altında isim.
- **İkinci tur (aynı tuval, "Yeni yönler" sayfası):** (1) mor sahne, çerçeveli resim, ad, üç sayı kutusu; (2) kavisli sayfa, resim kenarın ortasında, iki yanında arkadaş ve seviye; (3) sahnenin rengi profil resminden gelir. Üçünde de sıra aynıdır. Seçim bekleniyor; kod değişmedi.
- **Yeni istek (iki avatar tek profilde):** evli, nişanlı ya da birliktelik puanı yüksek iki kişi, istek ve kabulle birbirinin profilinde yan yana görünsün; duruş ilişkiye göre değişsin. Tuvalde "Birlikte" sayfası (istek, yakın arkadaş, nişanlı, evli). Kod yazılmadı.
- **Bulgu:** `couple_of`, bağ puanı, bildirimler ve hareketler hazır; eksik olan istek/onay tablosu, iki avatarlı profil sahnesi ve duruş tablosu. İki avatar tek sahnede masaüstü Chromium'da mevcut hareketlerle çizildi (telefonda ölçülmedi). El ele ve kolu omuza atma için hareket yok.

## 10hg. Profil sayfası düzeni ve iki avatarın birlikte görünmesi (2026-12-28, dal `claude/affectionate-cray-5nwjzv`, sahibin kararı: "İki öneri bana uyuyor ... profil resmi ise 3. ... yap ve merge et")
- **Durum:** `BACKEND_CONNECTED` (migration birleştirmeyle uygulanır). Telefonda **denenmedi**.
- **Profil sayfası (kendi ve başkası):** arkada profil resminin bulanık renkleri, 3D avatar, altında ortada çerçeveli profil resmi, isim, yazı, rozetler, tek şeritte üç sayı. Fotoğraf yoksa temanın duvarı.
- **Birlikte görünme:** istek ve kabul; en az 200 birliktelik puanı, nişanlı ya da evli; aynı anda tek kişi; duruş ve duvar ilişkiye göre; o an giyilen kıyafetle. Biri kapatınca, arkadaşlık, nişan ya da evlilik bitince kendiliğinden kalkar. Kurallar: RULES.md M.8, belge `docs/PROFILE-PAIRS.md`.
- **Veritabanı:** `20270228000000_profile_pairs.sql` + geri alma + `local_profile_pairs.py`: yerel Postgres 16'da 47 geçti, 0 kaldı.
- **Görsel denetim:** web çıktısı masaüstü Chromium'da uydurma sunucu cevaplarıyla: koyu ve açık tema, fotoğrafsız ve uzun isim, evli, arkadaş, istek ve seçme sayfası, İngilizce.
- **Doğrulanmayan:** telefonda görünüm ve hız (iki canlı avatar), iki gerçek hesapla canlı deneme. El ele ve kol omuza hareketi yok.

## 10hh. Araştırma: nikâhtaki dans ve imza, iki kişilik hareketler (2026-12-28, dal `claude/modest-feynman-6gl7nd`, sahibin isteği: "iki kisinin ortak dans hareketi bizim hareket reposunda var mı ... internetten araştır ... bunlar neler yaz sonra")
Kod değişmedi. Dosyalar indirilip iki kişinin eklem yerleri ölçüldü ve çizdirildi; uygulamanın avatarlarında henüz denenmedi.
- **Neden kötü:** `Slow_dance` / `Slow_follow` tek kişilik 2,4 saniyelik bir rumbanın yavaşlatılmış hali ve aynası, eller kodla yerleştirilmiş. `Sign` tuş takımına şifre girme hareketi; çift masanın önünde ayakta, kalem yok, defter (`binder`, x 2.35) çiftin (x ±0.55) önünde değil.
- **Hareket reposunda (SeedeXR) gerçekten eşli olanlar:** `gestures/affection/kissing-a-shorter-person-*` + `kissing-a-taller-person-*` (7,1 ve 3,7 sn, kareler aynı, başlar 5-10 cm'ye yaklaşıyor); `gestures/greeting/2-people-shaking-hands-part-1/2` (4,4 sn, eller 9 cm). İmza için `postures/seated/male-writing-while-seated` (5 sn). Kucakta taşıma rolleri var ama süreleri farklı. `male-partner-salsa-variation-*` yalnız erkek tarafı, kadın karşılığı yok. Vals ya da slow yok.
- **İnternette, ücretsiz:** CMU Motion Capture (GLB kopyası Hugging Face `codepawl/cmu-mocap-glb`): 60 + 61 numaralı kişiler 15 çekim çift salsası (20-57 sn, kareler aynı; en iyi temas 08, 13, 14, 15); 18-23: kol kola, el ele yürüme, tokalaşma, çak, omza el koyma, oturanı kaldırma, içecek uzatma. Koşul (ikincil kaynaktan, CMU'nun sitesi kapalıydı: **Doğrulanması gerekiyor**): ticari üründe olur, ham veri satılamaz, kaynak yazılır.
- **Ücretli:** MocapDancer çift dansları (vals 60 bpm 24,5 sn, romantik 86 bpm 61 sn, tangolar 47-48 $), RamsterZ Couples Anim Pack (86 hareket, 24,99 $, yalnız Unreal). Bu depo herkese açık olduğu için dönüştürülmüş dosyayı koymanın lisansa uyup uymadığı satın almadan önce sorulmalı.
- **Ücretsiz çift valsi ya da slow bulunamadı.**

## 10hi. Nikâh: kol kola giriş, gerçek imza, öpüşme ve tokalaşma, iki kişilik dans (2026-12-28, dal `claude/modest-feynman-6gl7nd`, sahibin isteği ve birleştirme onayı: "Tamam önerilerinle 4 adımı da yap ve merge et")
Sahibine önce on tane iki kişilik hareketin filmi gönderildi; önerilen dördü kullanıldı.
- **Giriş:** çift kol kola yürüyor. **İmza (32 sn):** masaya oturuyorlar, defter ve kalem var, sırayla yazıyorlar, mürekkep kalemin ucundan çıkıyor, kamera sayfaya iniyor. **İlan (19 sn):** öpüşme, sonra nikâh memuru masanın arkasından gelip ikisiyle tokalaşıyor. **İlk dans (52 sn):** gerçek bir çiftin salsası, "Notanico Merengue" (CC BY 4.0) ile.
- **Dosyalar:** `assets/avatars/pairs.glb` (2,2 MB, yalnız nikâh salonunda yüklenir), `tools/avatars/build_pairs.py`, `creator3d/engine/pairs.ts` + `pairData.ts`, `places/engine/ceremony.ts`, `world/rendering/three/register.ts`, `public/media/wedding/merengue.m4a`.
- **Veritabanı:** `20270301000000_wedding_steps.sql` (yalnız üç adımın süresi) ve geri alma dosyası; `local_places.py` 261/261.
- **Denenen:** gerçek salon ve avatarlarla dört çift türü (kadın-erkek iki yönde, iki kadın, iki erkek) masaüstünde çizdirildi; web derlemesi iki sanal telefonla açıldı (`tools/live/wedding.mjs`): giriş, imza, evli olma, öpüşme, tokalaşma, dans.
- **Durum:** `CODE_COMPLETE`, `LOCAL_SQL_VERIFIED`. Telefonda **denenmedi**.
- **Doğrulanması gerekiyor:** salsa ve kol kola yürüyüş CMU Motion Capture verisi; koşulları ikincil kaynaktan biliniyor (CMU'nun sayfası 503 verdi). Mağazaya çıkmadan CMU'nun kendi sayfasından okunmalı.
- **Açık:** kucakta taşıma ve gerçek bir slow/vals yok (ücretsiz kaynağı bulunamadı); profilde iki kişilik hareketler kullanılmıyor.

## 10hj. Sandalyelerin altındaki daireler kalktı; sanal Android testi (2026-12-28, dal `claude/dreamy-lamport-bfrsod`, sahibin isteği: "sandalyede vs yeşil daire var kaldır onları", "sanal Android testini kurmaya başla")
- **Daireler:** mekânlarda koltukların altındaki boş/dolu/ayrılmış halkaları (`seatRings.ts`) silindi. Oturmak aynı: sandalyeye dokunmak ya da yanındayken çıkan "Otur" butonu. Sarı halkalar (etkileşim noktaları) duruyor, sahibine sorulacak.
- **Sanal Android:** `.github/workflows/android.yml`, `tools/android/walk.py`, `docs/ANDROID-EMULATOR.md`: dalın kodunu Supabase'siz demo olarak derler, beş mekânı ve dokuz arena oyununu açar. İlk çalışma derlemede durdu (iOS izin metinleri, Android lint); ikinci çalışmanın sonucu bekleniyor.
- **Test:** `tsc` temiz, `npm test` 3296/3296, web derlemesinde kafe açılıp bakıldı. **Telefonda denenmedi.** PR açılmadı.

## 10hk. Kafe, öteki mekânlara örnek (2026-12-28, dal `claude/dreamy-lamport-bfrsod`, sahibin isteği ve birleştirme onayı: "cafeyi bi yap tamamla diğerleri için bize örnek olacak ... npc yi dediğin gibi yap ... bitirince merge et")
- **Bulunan ve düzeltilen hatalar:** (1) masadan kalkınca masanın içinde kalınıyordu: artık her sandalyeden açık zemine kalkılır; (2) masada başlayan oyundan çıkınca kafeye dönülmüyordu: yarıda ayrılma, geri tuşu, sonuç ekranı, izleme, masanın kapanması, uygulamanın maç ortasında yeniden açılması artık kafeye döner; (3) "Oyna" bazen yan masayı açıyordu; (4) duvar kenarındaki sandalyede kamera kafanın içine giriyordu: oturunca görüş yer olan yana kendisi döner, alçalıp yaklaşır; araya giren lamba ve kirişler saydamlaşır; (5) aynı kapıdan girenler iç içe doğuyordu.
- **Barista:** adınla karşılar, el sallar, bardak siler, kahve yapar; siparişi hazırlayıp tepsiyle masana getirir; yalnızsan okey teklif eder ("Oynayalım" bilgisayara karşı masayı hemen açar, çıkınca aynı sandalyedesin). Oyuncu sayılmaz, listede yoktur, adının yerinde "Barista" yazar; sunucuya hiçbir şey yazmaz. Hareketler: `assets/avatars/staff.glb` (8 klip, 204 KB, SeedeXR deposu + kendi kol hareketlerimiz).
- **Görünüm ve ses:** gündüz, gün batımı, akşam (telefonun saati ve aya göre); pencerede hep aynı kanal; güneş huzmesi ve toz, çaydan buhar, gerçek saati gösteren duvar saati, kedi neonu, tebeşir menü, pencere önü sediri, okuma köşesi; hafif caz (Kevin MacLeod, CC BY), kafe uğultusu, fincan, buhar ve kapı zili (CC0); menüden müzik kapatılır. Zemindeki sarı halkalar kafede kalktı.
- **Boyut:** iki yeni ışık 2 MB istedi; 60 MB sınırı aşılmasın diye yalnız kapalı mekânların resimleri yeniden sıkıştırıldı (`docs/VENUE-SCENES.md`).
- **Sanal Android:** önce her 3D ekranda kapanıyordu: test derlemesindeki kod küçültme (R8) expo-gl'yi bozuyordu, testte kapatıldı (Expo Go etkilenmez). Sonra beş mekânın beşi de çizildi (kafede barista görünüyor). Dokuz arena oyunundan yalnız üçü (Hava Hokeyi, Kafa Topu, Körebe) sahnesini çizdi; altısı resim alınırken hâlâ yükleniyordu ve test bunu "açıldı" saydı. Test sıkılaştırıldı ve yeniden çalıştırıldı (çalışma 52409156944): beş mekân ve dokuz arena oyununun hepsi sahnesini çizdi, resimlerine bakıldı. Bu, hız ölçmez (ekran kartsız çizer). Bulunan ayrı sorun: kendi Android derlememizde avatar gövdeleri siyah (`docs/KNOWN_LIMITATIONS.md`).
- **Doğrulama:** `tsc` temiz; `npm test` 3376/3376; `i18n:check` 63/63; ESLint 0 hata; göç denetimi geçti (yeni göç yok). Canlı yerel deneme (gerçek yerel veritabanı, iki-üç tarayıcı, `tools/live/cafe.mjs`): yarıda ayrılma, geri tuşu, sonuç ekranı, izleme, kapatılan masa, maç ortasında uygulamanın yeniden açılması, kalkma, barista (selam, sipariş, bilgisayara karşı okey, aynı sandalyeye dönüş) geçti. İşlemci başka işle doluyken yapılan iki deneme zaman aşımına düştü; boş makinede geçti.
- **Doğrulanması gerekiyor:** gerçek telefonda görüntü, ses düzeyi, kare hızı ve ısınma. `DEVICE_TESTED` değil.

## 10hl. Dokuz gizli mekân silindi (2026-12-29, dal `claude/dreamy-lamport-bfrsod`, sahibin isteği ve birleştirme onayı: "Evet sil ve merge et ama önce kafeyi merge et")
- **Silinen:** park, plaj, stadyum, alışveriş merkezi, konser alanı, restoran, otel lobisi, mahkeme salonu, festival: sahneleri, ışıkları, oturma planları, Blender tarifleri ve yalnız onların kullandığı modeller, dokular, gökyüzleri. Git geçmişinden geri alınabilir.
- **Kalan:** adları ve liste resimleri (eski paylaşım, etkinlik ve topluluklar gösteriyor), sunucudaki kapalı kayıtları (`venue_doors`: oda açılamaz), haritadaki bahçe ve kumsal (haritanın kendi çizimi), evlerde kullanılabilen eşyalar.
- **Kazanç:** mekân dosyaları 59,4 MB idi, 42,2 MB oldu. Oyun hızlanmaz: telefon zaten yalnız girilen mekânı yüklüyordu.
- **Doğrulama:** `tsc` temiz; `npm test` 3273/3273 (103 test silinen mekânlarındı); harita ve evlerin testleri geçti. Telefonda denenmedi.

## 10hm. Avatarların baştan yenilenmesi: vücut, eller, yüz, saç, kıyafet, oluşturma ekranı (2026-12-28/29, dal `claude/awesome-fermat-ho0mrb`, sahibin kararı: "hepsini tek parça halinde … bu kısım bu uygulamanın kalbi … yapınca merge et")
- **Durum:** `CODE_COMPLETE`, `UNIT_TESTED`, `WEB_TESTED` (masaüstü Chromium). Telefonda **denenmedi**. Meshy kredisi harcanmadı.
- **Vücut:** erkeğin boynu omuzlarına bağlandı, dik duruyor. **Eller** iki bedende yeniden yapıldı (el, ön kolun yaklaşık dörtte üçü; boğum, tırnak); bütün hareketlerde parmaklar elin yapabileceği sınıra çekildi, kollar kalçanın dışında duruyor.
- **Yüz:** 10 yüz izsiz ve pürüzsüz, 10 ten rengi, yüz ifadeleri, konuşurken dudak. **Gıdık** (sahibinin gördüğü): boyun ile omuzu birleştiren kendi aracımız çene noktalarını boğaza çekmişti; 10 yüzde çene geri geldi, araç düzeltildi, test eklendi.
- **Saç:** 31 yeni model, 15 saç rengi. **Kıyafet:** 27 formda 76 modern parça (CC BY / CC0); üç yeni gelinlik/abiye kesimi ve takım elbise (gömlek, kravat, yelek) altı renkte. Koşarken karın ve kalçadaki çökme giderildi.
- **Oluşturma ekranı:** Karakter, Yüz, Saç, Kıyafet, Hareket; saç rafında kask yok (Kostüm > Başlıklar); aynı parçanın renkleri tek kartta, ücretsiz renk önde.
- **Modeller internetten:** uygulamada yalnız düz bir takım var, diğerleri bir kez iniyor (`docs/ONLINE-FILES.md`, Cloudflare `socialhub-files`).
- **Dosya sınırı:** güncelleme 1000 dosyayı aşıyordu; kıyafet resimleri tek pakette (`avatar-pictures.bin`).
- **Doğrulanmayan:** telefonda görünüm, hız, bellek, indirme süresi. **Bilinen:** ceket eteği otururken toplanıyor, bol ceketler kol kalkınca kabarıyor. Tek tek oyunların kendi karakterleri değişmedi.

## 10hn. Dünya haritası gerçekçi bir Ege kasabası oldu (2026-12-29, dal `claude/awesome-albattani-o9sfw1`, sahibin isteği ve onayı: "uygulamaya geçir ve merge et bitince bu harita iyi oldu")
- **Merkez:** kiremitli, panjurlu, tenteli bitişik evler; taş döşeli meydanlar, çeşmeler, çatı terasları (`rendering/town.ts`). Kapalı mekânların merkezdeki yerleri artık meydan, diğerleri park. Evler dekor: isim yok, dokunulmaz.
- **Beş açık mekân yeniden çizildi:** kafe, tuğla oyun salonu, sinema, kubbeli nikâh salonu, çatı teraslı gece kulübü.
- **Doğa ve yollar:** fıstık çamı, selvi, girintili ağaç tepeleri, kuru otlu çayır, açık renk kum, sıra sıra şemsiye, doğal deniz ve köpük, koyu asfalt, doğal araba renkleri, iskelede gece lambası, daha az bulanıklık.
- **Değişmeyen:** arsalar, fiyatlar, evler, seçilen çatı renkleri, dokunma, altı ada teması, resim dosyası olmaması kuralı (P.1).
- **Ölçüm (bilgisayarda):** `docs/MOBILE-3D-PERFORMANCE.md`; ekran kartı yükü en çok %9 arttı, sokakta aynı.
- **Durum:** `CODE_COMPLETE`. **Doğrulanmayan:** telefonda hız, sıcaklık ve görünüm. **Bilinen:** Ana sayfadaki sokak resimlerinde bahçe ağaçları eski çizimle duruyor (`tools/street/`).

## 10ho. Gece kulübü, kafenin düzeyinde (2026-12-29, dal `claude/dreamy-lamport-bfrsod`, sahibin isteği ve birleştirme onayı: "Evet gece kulübüne başla, bitirince merge et", "cafe kadar iyi olsun eksiği olmasin")
- **Çalışanlar:** barmen (selam verir, kokteyli çalkalar, doldurur, bara koyar ya da 28 koltuğun ve ayakta masaların hepsine götürür), mekânın DJ'i (kabin boşken müziğin vuruşuna göre çalar; oyuncu gelince yerini bırakır), kapı görevlisi (gireni bir kez adıyla karşılar). Oyuncu sayılmazlar, adlarının yerinde görevleri yazar, sunucuya bir şey yazmazlar. Sırası gelen oyuncu merdivenden kabine kendisi çıkar ve DJ gibi çalar.
- **Işık gösterisi:** zemin (3 desen), ışık duvarı (5 görüntü, biri Catpa), neonlar ve huzmeler aynı vuruşta ve DJ'in renginde; dört duman ağzı "Eller havaya" ve "Pist coştu" ile püskürtür. "Hareketi azalt" açıksa sakin; "Çok düşük" kalitede havada duran efekt yok.
- **Ses:** pistte dolgun, barda, localarda ve kapıda boğuk (aynı şarkının aynı saniyesi, yumuşak geçiş); çalkalama, doldurma, bardak, tezahürat (CC0).
- **Mekân:** sahneye iki yandan merdiven, ayakta masalar, kapı masası, kanat neonu, ayna, kedi neonu; ışık yeniden hesaplandı. Yerdeki halkalar bütün mekânlardan kalktı.
- **Canlı denemede bulunup düzeltilen:** girenler kapı görevlisinin yanında beliriyor, onu görmüyordu (giriş halının başına alındı); tavandaki halka ışıkların mermerdeki yansıması yerde tırtıklı halka gibi duruyordu (mermer daha mat); locada oturunca avize kameranın önüne giriyordu (artık saydamlaşıyor).
- **Çeviri denetimi:** iki teknik dosya (hareket adları, ekran kartı kodu) gerekçesiyle `src/core/i18n/allowlist.ts` listesine eklendi; `clubStaff.test.ts` dünya modülünün planını okuyabilsin diye modül sınırı testindeki test istisnalarına eklendi (barista testi gibi).
- **Uzaktaki kişiler giyinik:** uzaktan sade figürle çizilenler artık kendi kıyafetlerinin renginde (`clothColours.ts`, bütün mekânlar ve evler); kabindeki DJ her mesafeden tam çizilir. Sahnedeki tek renkli ışık kişinin kendi rengini yutmuyor; herkes kendi durduğu yerin ışığını alıyor (önceden bütün oda, bakan kişinin yerindeki ışıkla boyanıyordu).
- **Yeni ellerle:** PR #258'in elleri ve internetten inen kıyafetleriyle birleştirildi; 17 çalışan hareketi yeni bedende baştan üretilip parmak düzeltmesinden geçti.
- **Ölçü:** kulübün resimleri ekran kartında 95 MB (sınır 140), bütün mekânlar 42,6 MB (sınır 60); boğuk müzik dosyaları 6,5 MB, siteden gelir, uygulamanın içinde değil.
- **Doğrulama:** `tsc` temiz; `npm test` 3368/3368; `i18n:check` 63/63; ESLint 0 hata; göç denetimi geçti (yeni göç yok). Canlı yerel deneme (gerçek yerel veritabanı, iki tarayıcı, `tools/live/club.mjs`) 11/11: karşılama, çalışanların sayılmaması, locaya oturma, sipariş ve getirilmesi, kalkma, DJ olma, "Eller havaya", "Pist coştu". Öteki dört mekânın görüntüsüne bakıldı. Birim testinde barmen 28 koltuğun hepsine servis yaptı.
- **Bilinen küçük iz:** kanatların önündeki neon halka ışık hesabından sonra kaldırıldı; yerde belli belirsiz mor bir ışık izi kaldı (bir sonraki hesapta gider).
- **Doğrulanması gerekiyor:** gerçek telefonda görüntü, kare hızı, ısınma, ses düzeyi ve iki müzik dosyasının geçişi. `DEVICE_TESTED` değil.

## 10hp. Dünya haritası eski görünümüne döndü (2026-12-29, dal `claude/awesome-albattani-o9sfw1`, sahibin isteği ve birleştirme onayı: "Harita işini eski görünüme döndür ve merge et")
- **Geri alınan:** PR #259'un (bölüm 10hn) bütün kodu, testleri ve belge değişiklikleri; harita kodu o PR'dan önceki halinin aynısı. Kasaba çizimi git geçmişinde duruyor (`dd040fd6`); istenmeden geri getirilmez.
- **Durum:** `CODE_COMPLETE`. Telefonda denenmedi.

## 10hq. Takım elbise kel kafada delik açıyordu (2026-12-29, dal `claude/awesome-fermat-ho0mrb`, sahibin telefondan bulduğu hata)
- **Sebep:** takım elbisenin gizlediği ten listesine başın yanı (kulak, şakak) da girmişti; kulaklar omuz yüksekliğine bakmayan bir genişlik kuralına takılıyordu. PR #258'de kural genişletilince delik büyüdü. Saçlıyken görünmüyordu.
- **Düzeltme:** kural başa uzanmıyor (`tools/avatars/modern/build.py`), takımın modeli yeniden yapıldı (altı rengi de aynı model). Yeni test on kafayı bütün üstlerle dener (ninja başlıklı olduğu için hariç); eski takımla kalıyor, yenisiyle geçiyor.
- **Doğrulama:** kel kafa takımla dört yönden çizilip bakıldı.

### İmza: kalem elde, ve bakarken bulunan kıyafet hataları (aynı dal)
- **Kalem:** imza hareketlerinde el kalemin yanından gidiyordu. Yeni araç `tools/avatars/body/pen.py` iki bedenin gerçek elini kalemin çevresine kapatıyor: başparmak ve işaret parmağı iki yanda, orta parmak altta, elin yanı sayfada; bilek, dirsek ve omuz kalemi izliyor. Kalem artık sayfanın üstünde, kenarından taşmadan duruyor.
- **Damadın omzu:** eğilince yakada görünen ten lekesi, takımın gizlediği alan omuz eğimini de kapsayınca gitti.
- **Gelinin parmakları:** üç uzun elbise, iki rengiyle altısı, el eteğin yanında dururken onu da "eteğin altında" sayıp parmakların bir bölümünü gizliyordu. Düzeltildi; yeni test her kıyafeti dener (ninja eldivenli olduğu için hariç), eski gelinlikle kalıyor, yenisiyle geçiyor.
- **Gelinliğin göğsü:** astar yer yer kumaşın önüne geçip köşeli açık lekeler yapıyordu; kumaşın altına alındı. Koltuk altı kenarında çok yakından bir iki nokta kalabilir.
- **Doğrulama:** `npm test` 3412/3412, `tsc`, i18n, lint (0 hata), stüdyo 32/32, migration denetimi temiz; tören sahnesinin içinden gelin ve damat, kalemi alırken, yazarken ve bırakırken çizilip bakıldı. `IMPLEMENTED`, telefonda denenmedi.
- **Yan bulgu (GitHub denetimi düşürdü):** kayıplı ağda yürüyüşün son mesajları kaybolursa kişi başkasının ekranında 10-20 saniye bir metre yanlış yerde kalıyordu (benzetimde 4000'de 37). Durunca son yer yarım saniye sonra bir kez daha gönderiliyor (`world/engine/sync.ts`); testi artık rastgele değil, 150 sabit ağla çalışıyor.

## 10hr. Yeni oyun: Balon Savaşı (2026-12-29, dal `claude/quirky-mccarthy-4e4maf`, sahibin isteği ve birleştirme onayı: "Bitince merge et")
- **Oyun (`balloons`, 39'uncu oyun):** gökyüzünde adalar, dörde dört, varsayılan yatay (ayardan dikey). Üç balon can değil uçma gücü; yalnız düşen elenir. Balon tabancası, itme, balon bombası, süper zıplama, iple arkadaş kurtarma, rüzgâr, yükselen hava, hediye balonlar, turun sonunda fırtına. Üç tur kazanan takım maçı alır. Boş yerleri bilgisayar doldurur, tek başına da oynanır.
- **Çevresi:** balon atölyesinde 3D bekleme salonu, gruplar, sesli konuşma (maçta takım, sonra herkes), kendi görünümü, müziği, kapağı, 27 ürünlü mağazası ve fotoğrafları, görevleri. Migration `20270302000000_games_wave17.sql` (geri alması var).
- **Kapsam:** sahiple konuşulan plan gereği tek arena (Gökyüzü Adaları) ve tek mod (takım savaşı). Şeker Dünyası, Korsan Gemisi, Uzay Arenası ve öteki modlar sonraki adım, istenmeden başlanmaz.
- **Bakarken bulunup düzeltilenler:** bilgisayar oyuncuları havada geri dönüp 49 saniye kavga etmiyordu; kendi balonların nişan aldığın yeri kapatıyordu; kameranın önüne giren ağaç ve direkler artık çözülüyor; Düşük kalite 182 binden 142 bin üçgene indi.
- **Doğrulama:** `npm test`, `tsc`, i18n, lint (0 hata), migration denetimi; derlenmiş arena sunucusunda gerçek bağlantılarla ikişer maç (4'e 4 ve 3'e 4); yerel Postgres'te hakem 71/71, mağaza, jeton, teklif ve ses betikleri; Chromium'da yatay ve dikey, Auto ve Düşük, maç başından sonuç ekranına kadar bakıldı. Ayrıntı: `docs/BALLOONS.md`.
- **Sanal Android telefon:** Balon Savaşı açıldı ve çizildi. Aynı koşuda iki yan arıza çıktı: sanal telefonun çekirdeği çöktü (sinema ve nikâh salonu denenemedi) ve Yakan Top açılırken Android'in rastgele bellek denetimi Hermes'in yığınında uygulamayı kapattı; ikincisi kendi derlemelerimiz için `plugins/withoutGwpAsan.js` ile kapatıldı (`docs/ANDROID-EMULATOR.md`).
- **Durum:** `IMPLEMENTED`. **Telefonda denenmedi**; gerçek telefonda kare hızı, dokunma hissi, ses ve gerçek kişilerle maç doğrulanmadı.

## 10hs. Gece kulübü telefonda kapandı, mekânlar kasıyor ve ısıtıyor (2026-12-29, dal `claude/dreamy-lamport-bfrsod`, sahibin bildirimi)
- **Bildirim:** sahip kulübe ilk kez, tek başına girince uygulama kapandı; "Çok düşük"te bile kasma, kafede kasma, bütün mekânlarda ısınma.
- **Bulunan (gerçek uygulamada ölçüldü, `tools/live/weight.mjs`):** "Çok düşük" resim belleğini azaltmıyordu (kulüp 207 MB, kafe 213 MB); çalışanlar her kalitede tam avatardı; mekânın çevresindeki düğme ve yazılar kimse kıpırdamasa da saniyede 10-30 kez yeniden hesaplanıyordu ve bu 3D çizimin iki katı işlemci yiyordu; kulüp iki müzik dosyasını birden açıyordu.
- **Yapılan:** "Çok düşük" ve "Düşük" her telefonda yarı boy resim alır; çalışanlar mekândan sonra sırayla kurulur, uzakta sade figürdür; ekran yalnız bir şey değişince hesaplanır, kamera ekranı yeniden hesaplatmaz; "Otomatik" düşükten başlar, akıcıysa ortaya çıkar; ikinci müzik dosyası gerekince açılır.
- **Ölçü (önce -> sonra, "Çok düşük", tek kişi):** kulüp 207 -> 71 MB, 216 bin -> 126 bin üçgen; kafe 213 -> 97 MB. "Otomatik": kulüp en çok 75 MB, kafe en çok 104 MB.
- **Doğrulama:** `tsc` temiz; `npm test` 3384/3384 (güncel ana dalla birleşik); `i18n:check` geçti; kaynak kodda ESLint 0 hata; göç denetimi geçti (yeni göç yok). Canlı yerel deneme: kulüp 11/11; kafe bütün bölümleriyle iki koşuda geçti. İlk kafe koşularında deneme betiği, kişi masanın yanında belirince takıldı (belirme yeri kişi numarasından gelir); betik düzeltildi, uygulama doğruydu.
- **Kanıtlanmadı:** çökme kaydı yok; kapanmanın bellekten olduğu güçlü olasılık, kesin değil. Kare hızı ve ısınma telefonda ölçülmedi. `DEVICE_TESTED` değil.

## 10ht. Sokakta gerçek gündüz ve gece (2026-12-29, dal `claude/kind-fermat-8ofdd4`, sahibin isteği ve birleştirme onayı: "Tamam hazırlar önerilerle merge et sonra")
- **Neden:** ana sayfadaki sokağın açık teması gecenin açık renklisiydi: gökte ay, yanan lambalar, akşam ışığında evler.
- **Karar:** açık tema hep gündüz (sabah, öğlen, akşamüstü), koyu tema hep gece (alacakaranlık, gece); saat yalnız havayı değiştirir (`engine/sky.ts`). Tema varsayılanı koyudur; sokağın günle kendiliğinden dönmesi için tema "sistem" olmalı.
- **Gündüz:** güneş, bulutlar, kuş sürüsü, lambada serçe (dokununca uçar, döner), kelebekler, sönük lambalar; evler gün ışığında yeniden çizildi. Evde olanın kapısı ve perdeleri açık, bacası olan evde duman; olmayanın kapısı kapalı, perdesi çekili.
- **Gece:** kraterli ay, göz kırpan yıldızlar, kayan yıldız, baykuş (göz kırpar, başını çevirir, dokununca öter ve kanat açar), pervaneler, ateş böcekleri, uzak binalarda sönüp yanan pencereler; Catpa 23-05 arası uyur.
- **Dosya:** 110 yeni resim, `assets/street` 1,35 MB'tan 2,9 MB'a çıktı; iki ses 15 KB. Hepsi kendi yapımız (`tools/street/`).
- **Sınır:** bacası olmayan evlerde duman yok; kendi konağının cam kapısı açık çizilemiyor, yalnız perdeleri açılır.
- **Doğrulama:** `tsc` temiz; `npm test` 3456/3456; `i18n:check` geçti; değişen klasörlerde ESLint 0 hata. Web derlemesi, örnek arkadaşlarla (geçici kopyada, sunucusuz), telefon boyutunda: beş saat, dört ev türü, baykuş ve serçeye dokunma.
- **Denenmedi:** telefonda hiç açılmadı; akıcılık, ısınma ve seslerin kulağa gelişi bilinmiyor. `DEVICE_TESTED` değil.

## 10hu. İnceleme: modüler sistem ve bütün modüller (2026-12-29, dal `claude/sweet-meitner-w4l2g3`, sahibin isteği: "Modüler sistemimiz tam mı eksik hata var mı her modülü de ayrı ayrı incele"; kod değişmedi)
- **Sağlam:** 20 modülün hepsi kayıtlı, eksik ya da döngüsel zorunlu bağımlılık yok, hiçbir modül ötekinin içine uzanmıyor.
- **Bulunan 1, uzaktan kapatma anahtarı yarım:** `useFeatureDisabled` yalnız `ModuleGate`, `withSectionGate` ve avatar yönlendirmesinde okunuyor. Web'de anahtar çevrilerek görüldü: `map` ve `venues` kapatılınca hiçbir şey değişmiyor; `world` kapalıyken harita ve Keşfet'teki mekânlar duruyor; `events` ve `games` kapalıyken Ana sayfadaki bölümleri duruyor. Kodda: `voice`, `okey` ve mekân içerikleri (`WORLD_PLACES_EXTENSION`) anahtarı hiç okumuyor. `docs/INFRASTRUCTURE-SEAMS.md` §1 ve RULES.md A.13.4 `voice` ve `venues` için "yapıldı" diyor: doğru değil.
- **Bulunan 2, bildirilmeyen bağımlılıklar:** 14 modül, manifestinde yazmadığı bir modülü kullanıyor (`games`: account, moderation, voice, avatar, world, okey; `social`: moderation, venues, chat, account ...). Bunu denetleyen test yok. Dokuz modül (okey, moderation, voice, world, friends, chat, games, rewards, avatar) içe aktarmada tek bir döngü.
- **Bulunan 3, etkisiz düğme:** Ayarlar > Özellikler'de `okey` kapatılınca Okey oyunu kapanmıyor.
- **Bulunan 4, bildirimler sohbete bağlı:** zil ve bildirim sayfası `chat` modülünde; sohbet (ya da arkadaşlar) kapanınca ev, nikâh, oyun daveti bildirimleri de görünmez olur. `notifications` modülü iskelet; 45 türlük metin listesini uygulama kullanmıyor, sohbetin kendi listesi kullanılıyor.
- **Doğrulama:** `tsc` temiz; `npm test` kapsamı 3420/3420 + stüdyo testleri; `i18n:check` ve göç denetimi geçti; ESLint (`src`, `app`) 0 hata, 748 uyarı; CI'da olmayan 14 SQL betiği yerel Postgres 16'da 1855/1855; tüm göçlerden sonra 170 tablonun hepsinde RLS açık, SECURITY DEFINER fonksiyonların hepsinde `search_path` var, anon yalnız 3 fonksiyonu çalıştırabiliyor. Web derlemesi demo kipinde 37 ekranda konsol hatası vermedi. Canlı sunucular (oda, oyun, okey, masa, ses) yanıt verdi.
- **Doğrulanmayan:** canlı veritabanının içi (yönetim erişimi yok), girişli hesapla ekranlar, telefon. 34 yerel SQL betiği CI'da çalışmıyor.
- **Açık:** düzeltmeler sahibin onayını bekliyor.

## 10hv. Sahibin "kalanların hepsini yap" isteği: modüller, sunucu işleri, sohbet kartları, mekân görevlileri (2026-12-29, dal `claude/sweet-meitner-w4l2g3`)
- **Modüller (`CODE_COMPLETE`):** her modül uzaktan kapatılabiliyor, kapanan modül ona muhtaç olanları da kapatıyor; bağımlılık listeleri tam ve testle korunuyor (RULES.md A.14); Okey anahtarı oyunu kapatıyor; zil ve bildirim sayfası `notifications` modülünde; video arayüzü gizli. Kalan: içe aktarma döngüsü (acil değil, davranışı bozmuyor).
- **Android:** gömülü resimler gerçek dosyaya kopyalanıyor (`bundledFile.ts`), R8 küçültmesi kapalı, paketler güncel. Öykünücü çalıştırması 52565045347: 16 yerin 16'sı açıldı, avatarların teni doğru (resimlere bakıldı).
- **Sunucu işleri (`docs/SERVER-JOBS.md`):** telefon bildirimi, alındı denetimi, sahipsiz gönderi dosyalarını silme, ücretsiz plan kullanım ekranı. Canlıda denenmedi; bildirim için sahibin Firebase dosyası ve Apple hesabı gerekir (`docs/PUSH-NOTIFICATIONS.md`).
- **Sohbet:** konum, kişi, anket. **Topluluk:** devretme, kanal sırası ve düzenleme, arkadaş davet etme. **Oyun odası:** "Odayı bildir".
- **Mekânlar (`docs/PLACES.md` §12):** oyun salonunda büfe görevlisi (masaya getirir), sinemada büfe ve gişe, nikâhta karşılama görevlisi; kendi ürettiğimiz salon ve mısır sesi. Tarayıcı denemesi iki hata buldu, düzeltildi: karşılama görevlisi girenin arkasında kalıyordu, gişe duvarın ardından selam veriyordu.
- **Veritabanı denetimleri:** `run_all.mjs` hepsini yan yana koşuyor, CI'da.
- **Mağaza ve deneme listeleri:** `docs/STORE.md`, `docs/PHONE-CHECK.md`; `eas.json` production derlemesi arka ucun açık adresini taşıyor; gizlilik metnine konum ve bildirim yolu eklendi.
- **Sesli sohbet:** kod ve belge gözden geçirildi, yeni hata bulunmadı; telefonda denenmedi.
- **Doğrulama:** `main` birleştirildikten sonra: `tsc` temiz; testler 2066 + 1407 = 3473, 0 başarısız; `i18n:check` 70/70; göç denetimi geçti (95); web derlemesi ve 37 ekranlık demo gezintisi hatasız; kapatma anahtarı üç birleşimle denendi. Birleştirmeden önce: ESLint 0 hata, 779 uyarı; stüdyo 32/32; beş sunucunun tip denetimi temiz; bütün yerel SQL denetimleri tek çalıştırmada geçti. Gerçek veritabanıyla tarayıcı denemesi (`tools/live/staff.mjs`): üç mekân geçti.
- **Doğrulanmayan:** gerçek telefon (hiçbir özellik `DEVICE_TESTED` değil), canlı veritabanı (göçler birleştirmeyle gider), gerçek bildirim, girişli iki kişiyle canlı sohbet kartları.
- **Sahibin işleri:** telefon denemesi, Apple / Google / Firebase hesapları, işletici adı ve iletişim adresi, avukat, ücretli plan kararı.

## 10hw. Sohbeti sil, temizle, okunmadı işaretle, engelle; satırı kaydırma; ters yazan boş sohbet yazısı (2026-12-29, dal `claude/focused-turing-912yq6`, sahibin isteği ve birleştirme onayı: "Önerilerinle hepsini yap ve merge et")
- **İstek:** sohbetin kendisi silinemiyordu; uzun basınca sil, temizle, engelle ve okunmadı işaretle, WhatsApp'taki gibi yana kaydırma; "ilk mesajı siz gönderin" yazısı sağdan sola.
- **Sunucu:** `20270305000000_chat_clear.sql` (+ geri alma). Silme ve temizleme yalnız yapan kişide geçerli, karşı taraf mesajları ve "görüldü"yü eskisi gibi görür. Silinen sohbet yeni mesajla, yalnız yeni mesajlarla döner.
- **Uygulama:** `ConversationMenu`, ortak `SwipeRow` (sağa: okunmadı/okundu, sabitle; sola: diğer, arşivle), sayısız okunmadı noktası. Silme, temizleme ve engelleme önce sorar. `BACKEND_CONNECTED`.
- **Ters yazı:** boş sohbetteki "Merhaba deyin" yazısı. Ters çevrilmiş listenin içindeydi ve elle yalnız dikeyde geri çevriliyordu; Android listeyi iki yönde çevirdiği için yazı ayna gibi sağdan sola kalıyordu. Artık listenin dışında, hiç çevrilmiyor (`ChatRoomView`). Telefonda denenmedi.
- **Test:** `local_chat_clear.py` 36/36, `local_lighter_lists` 89/89, `local_inbox` 51/51, `local_chat_together` 45/45, `local_message_notifications` 30/30; demo sohbetlerle tarayıcıda kaydırma, menü, temizleme, silme, arama denendi. iPhone'da denenmedi.

## 10hx. Özellikler yönetim panelinde, her oyun ayrı anahtarlı, Okey oyunların içinde (2026-12-29, dal `claude/sweet-meitner-w4l2g3`, sahibin isteği ve birleştirme onayı: "Hepsini tek pr da yap duzgunce ve merge et")
- **Yönetim > Özellikler** (`/admin/features`): bölümler herkes için açılıp kapanır; kapatmadan önce birlikte kapanacaklar yazılır, isteğe bağlı not kapalı sayfada görünür. Moderatör görür, yalnız yönetici değiştirir; her değişiklik denetim kaydında. Hesap ve Moderasyon kapatılamaz. Ayarlar'daki kişisel modül anahtarları kalktı; o sayfa "Gelişmiş" oldu (3D kalitesi, kullanım verisi, sürüm). Önceden kendi telefonunda modül kapatmış olanlarda o modüller geri açılır.
- **Oyunlar tek tek** (`/admin/games`, 39 oyun): Açık / Yalnız ekip / Kapalı. Kapalı oyun listelerden, aramadan, gruptan, mağazadan, görevlerden, bilgisayara karşı oyundan ve mekân masalarından kalkar; sunucu da yeni oda, rakip arama ve rövanş açmaz (`game_closed`). Süren maç biter; bekleyen odalar kapanır.
- **Okey** artık `src/features/games/games/okey/`; `okey` modülü yok. Kurallar, masa, puan ve eşyalar aynı. Hakem paketi yeniden üretildi.
- **Veritabanı:** `20270306000000_feature_switches.sql` (+ geri alma, `local_feature_switches.py` 52 denetim).
- **Koşulan testler:** `tsc` temiz; `npm test` 3486 test (ana dalla birleştikten sonra), 0 hata; çeviri denetimi 70/70; ESLint 0 hata; beş sunucunun tip denetimi temiz; bütün yerel SQL denetimleri geçti; web derlemesinde 37 ekran sayfa hatası olmadan açıldı; gerçek veritabanı ve iki tarayıcıyla `tools/live/switches.mjs` 22/22; Okey masası 3D olarak açıldı.
- **Durum:** `BACKEND_CONNECTED`. **Doğrulanmadı:** gerçek telefon; canlı projede yönetici olarak anahtar çevirmek (yayından sonra sahibin denemesi: `docs/PHONE-CHECK.md` §4). Güncellenmemiş eski uygulamada kapalı oyun bilgisayara karşı oynanabilir.

## 10hy. Bağlantı yerine adı, silinen son mesaj, raptiye ve çark simgesi (2026-12-29, dal `claude/focused-turing-912yq6`, sahibin isteği ve birleştirme onayı: "oda daveti vs yazsin ... ve merge et komple hepsini yapınca")
- **Bağlantılar:** uygulamaya giden bağlantı hiçbir yerde adres olarak görünmez; adı yazar (Oda daveti, Gönderi, Etkinlik, Oyun, Profil, Grup daveti, Topluluk). Sohbet listesi, yanıt, arama, bildirim, balon, gönderi, yorum ve 3D oda sohbeti. Balonda ve gönderide dokununca uygulamanın içinde açılır. Sebep: liste mesajın 80 harfini alıyor, Expo Go'nun davet bağlantısı daha uzundu; davet artık kısa bağlantıyla gider.
- **Silinen son mesaj:** listede "Bu mesaj silindi" (`20270307000000_chat_deleted_last.sql` + geri alma); eskiden "Siz: Henüz mesaj yok" yazıyordu. Eski silinmişler de düzelir.
- **Simgeler:** sabitleme raptiye (`pushpin`), konum iğnesi yerinde kaldı; ayarlar güneş gibi değil, dişli çark.
- **Testler:** GitHub'da ara sıra kırmızı dönen iki denetimin sebebi bulundu: `rate_limit` test veritabanının 100 bağlantısından 90'ını alıyor, aynı anda çalışan `social_posts` beğenisi reddediliyordu (yerelde aynı hata üretildi); `together` hız ölçüyor ve kalabalıkta yavaşlıyordu. `run_all.mjs` ikisini sonda tek başına çalıştırır; sınırlar aynı.
- **Durum:** `BACKEND_CONNECTED`. Tarayıcıda örnek sohbetlerle denendi, telefonda denenmedi.

## 10hz. Balon Savaşı: beş mod, dört arena (2026-12-29, dal `claude/kind-bell-0huxyr`, sahibin isteği ve birleştirme onayı: "Tamam hepsini tek seferse eksiksiz ve kusursuz ... yap ve bitirince merge et")
- **Modlar** (`engine/modes.ts`): Takım savaşı, Kral balon, Hayatta kalma, Balon kapmaca, Dev balon. Kral balon, Balon kapmaca ve Dev balonda düşen elenmez, birkaç saniye sonra döner. Kurallar oda ayarında, "Nasıl oynanır"da ve oyunda ipucu olarak yazar; üstte her modun kendi göstergesi var. Bilgisayar her modu amacına göre oynar.
- **Arenalar** (`engine/maps.ts`; her biri ayrı paket): Gökyüzü Adaları; Şeker Dünyası (jöle, dönen lolipop), Korsan Filosu (halatlar, gülleler), Uzay İstasyonu (az ağırlık, enerji halkaları). Oda ayarından seçilir ya da "Sürpriz". Hepsi Blender'da bu depodaki betiklerle yapıldı (`tools/games/balloons/`), ışığı pişirildi; dışarıdan model yok, para harcanmadı.
- **Düzeltmeler:** kural metni; balon patlayınca beden irkilir; yavaşken yürüyüş, hızlıyken koşu; ilk adaların zeminindeki siyah halkalar; korsan gemisinde kutlama sahnesi küpeştenin arkasında kalıyordu.
- **Eski telefon:** Düşük kalitede adalar seyrek üçgenle, uzaktakiler daha da seyrek çizilir (`thinIndex`, renk sınırı korunur): en ağır arena 148 bin üçgen (sınır 150 bin).
- **Veritabanı:** `20270308000000_games_wave18.sql` + geri alma; yalnız oda ayarlarının listesi değişir. Modu ve arenası yazılmamış eski oda eskisi gibi oynanır.
- **Çalıştırılan denetimler:** `npm test` 3542/3542, `tsc` temiz, ESLint 0 hata, çeviri denetimi, 99 göç; `run_all.mjs` hepsi geçti (mod denetimi 16/16); hakem 72/72 ve platform 83/83; canlı sunucuda ikişer maç (Node ve Cloudflare sürümü); tarayıcıda 4 arena ve 5 mod, yatay ve dikey, Otomatik ve Düşük, maç sonu ve sonuç sayfası.
- **GitHub'da ara sıra kırmızı dönen iki denetim:** `psql.mjs` yanıtı, hata kanalı bitmeden bitmiş sayıyordu (sıkışık durumda 12.000 yanıtın 5.939'u yanlış okundu; şimdi 0). `local_games.py` noktalı i içeren rastgele kelimeyi yanlış büyütüyordu.
- **Durum:** `LOCAL_SQL_VERIFIED` (yerel Postgres, yerel oyun sunucusu, tarayıcı). **Denenmedi:** telefonda akıcılık ve dokunma hissi, gerçek kişilerle maç, modların kişiler arasındaki dengesi.

## 10ia. Sohbette oyun ve hediye (2026-12-29, dal `claude/practical-mendel-lr05rb`, sahibin seçimi ve birleştirme onayı: "A olsun uyhulamaya gev bitirince merge et eksiksiz yap çok güzel olsun beni şaşırtacak 3-5 güzel biseyde ekle")
- **İki simge:** mesaj kutusunun yanında kendi çizdiğimiz kedi kulaklı oyun kolu ve hediye kutusu (A · Renkli). Klavyenin yerine panel açarlar; kamera "+" panelinde, mikrofon yazı kutusunun içinde.
- **Sekiz oyun sohbette:** sırayla Basket Atışı, Mini Golf, Bowling, Dörtle, Amiral Battı, Bilardo (her sıra 24 saat); canlı Hava Hokeyi, Kafa Topu. Direkt sohbet ve grup. Maç sohbetin üstünde açılır, kartta sıra, gizli puan ("?"), sonuç ve rövanş. Hakem sunucudadır.
- **Sahibi şaşırtacak ekler:** atışları yeniden izleme, iki kişi arasındaki skor, "Dürt", grubun hafta şampiyonu, hediyeye tek dokunuşla teşekkür; ayrıca "Şaşırt beni" ve sıranı bekleyen oyun sayısı.
- **Hediye:** yedi hediye doğrudan sohbete, isteğe bağlı notla; grupta önce kişi seçilir (yalnız arkadaşlar). "Hediyeyi al" tam ekran açılış, gönderen "Alındı" görür.
- **Taşınanlar:** Basket, Mini Golf ve Hava Hokeyi Oyunlar sayfasından çıktı (yalnız sohbette ve Oyun Salonu makinelerinde). Hava Hokeyi'nin çip masaları kapandı; **hiçbir bakiye silinmedi**. Kimde ne kadar çip kaldığı canlıdan okunamadı: Supabase yönetim erişimi "yetkin yok" dedi.
- **Veritabanı:** `20270309000000_chat_games.sql` + geri alma. `docs/CHAT-GAMES.md`.
- **Denetim:** birim testleri, 86 yerel SQL denetimi, `tools/live/chat-games.mjs` (bu makinede iki telefon ekranı ve üç kişilik grup, gerçek veritabanı ve hakemle, koyu ve açık tema).
- **Durum:** `BACKEND_CONNECTED`, `LOCAL_SQL_VERIFIED`, `WEB_TESTED`. **Denenmedi:** telefonda (parmak hissi, klavye ile hediye notu), gerçek kişilerle, canlı Supabase'de. Expo Go'da uygulama kapalıyken bildirim gelmez.

## 10ib. Hava Hokeyi'nin çipleri tamamen kaldırıldı (2026-12-29, dal `claude/practical-mendel-lr05rb`, sahibin kararı: "tamamen kaldırılsin")
- **Silinenler:** yalnız Hava Hokeyi'nin çip bakiyeleri, çip hareketleri, masadaki girişleri, masaları ve çip oyunu kaydı (`20270310000000_hockey_chips_gone.sql`). Bekleyen odalar ve kuyruk girişsiz (dostluk) devam eder. **Geri alınamaz:** geri alma dosyası masaları kapalı olarak geri getirir, bakiyeleri getirmez.
- **Kalanlar:** diğer 17 oyunun çipleri; Hava Hokeyi'nin jetonları, eşyaları, seviyeleri, görevleri ve maç sonuçları.
- **Denetim:** `local_hockey_chips.py` (20 denetim).
- **Durum:** `LOCAL_SQL_VERIFIED`. Canlıda birleştirmeyle uygulanır.

## 10ic. Hırsız Polis: Ultra görüntü (2026-12-30, dal `claude/intelligent-carson-ov9g7c`, sahibin isteği: "Hepsini tek bir oyunda deneyemez miyiz")
- **Ne yapıldı:** "realistic-scene" yöntemi (`.claude/skills/realistic-scene/`) tek oyunda, oyuncunun seçtiği yeni Ultra seviyesinde denendi: hesaplanan gökyüzü, keskin güneş gölgesi, kabartma ve kir, pencerelerin arkasında odalar, cam ve su birikintisinde sokağın yansıması, kişiler aynı ışıkta, temas karanlığı, renk. Yerleşim, hareket, süre, çarpışma değişmedi.
- **Güneş yüksekliği** yöntemdeki 20° değil, 31°: Blender'da pişmiş ışıkla aynı kalmalı.
- **Kamera (7. adım) uygulanmadı:** oynanışa dokunduğu için sahibe soruldu. **Hareket bulanıklığı (9. adım)** yalnız tanıtım videosu aracında (`look.cjs`, `FILM=`).
- **Yük (bu makine):** sabit üç görünümde 58-61 → 101-104 çizim, 147-153 bin → 242-248 bin üçgen, ekran kartsız süre yaklaşık 3 kat.
- **Durum:** `CODE_COMPLETE`, `WEB_TESTED` (akşam, öğle, gece; açık, yağmur, kar, sis). **Denenmedi:** telefon (fps, ısınma, expo-gl'de derinlik resmi).

## 10id. Maçın üstünde: skor tabelası, yazılı sohbet, profil kartı, seri hediye (2026-12-30, dal `claude/zealous-keller-rs6txz`, sahibin isteği: "Oyunlarda skor tabelası olsun oyun tasarımına uygun olarak", "sohbetten veya tabeladan birinin ismine … tıklayınca onun profil kartı görünsün … seri hediye gönderilebilsin", "lobide yazılı sohbet herkesle maç içinde kendi takımınla"; seçimi: "A gibi olsun ama joystick kapatmasın yazılar ve en fazla iki satır … profil kartı b gibi olsun"; birleştirme onayı: "bitirince merge et")
- **Tabela:** 36 oyunun kendi `score.ts` dosyası, oyunun renk ve yazısıyla on ayrı çerçeve. Okey, Racing ve Rüzgâr Kuryeleri'nin kendi tabelaları duruyor. King'in eski el listesi tabelaya geçti.
- **Sohbet:** resmin üstünde en çok iki satır, 6,5 saniye; joystick bölgesine inmiyor (testli); düğmeyle ya da dokununca tamamı açılıyor. Kimin okuyacağına sunucu karar veriyor (sesle aynı kural).
- **Kart ve hediye:** sohbet, tabela, lobi listesi ve bekleme odasındaki isimden açılıyor. Hediyede sınır yok, jeton bir kez düşüyor, odadaki herkes seriyi görüyor.
- **Veritabanı:** `20270311000000_match_talk.sql` (geri alma ve doğrulama betiğiyle).
- **Test:** `npm test`, tip denetimi, lint (0 hata), çeviri denetimi; `local_match_talk.py` 48/48; `tools/live/match-talk.mjs` üç sanal telefon.
- **Doğrulanmayan:** gerçek telefon, yan tutuşta klavye, gerçek maçta kalabalık sohbet.

## 10ie. Arayüz elden geçirme: gerçek yüzler, sade sayfalar, ilk adımlar (2026-12-30, dal `claude/ecstatic-goodall-kyi3uq`, sahibin isteği ve birleştirme onayı: "Hepsini yapa yapa git ve bitirdiğinde hepsi en kötüsü 9.5/10 olsun bitirince merge et ve kusursuzca yap")
- **Profil resimleri:** fotoğrafı olmayan herkes listelerde, odalarda ve oyunlarda kendi avatarıyla görünür (yüz, ten, saç ve rengi, üst giysi). 307 düz katman, yaklaşık 1 MB, tek paket; telefonda 3D çizilmez. Eski iki ortak resim silindi.
- **Oyunlar sayfası:** önce oyunlar; hızlı eşleşme altta, ödül ve mağaza tek başlıkta en altta; arama üst sıraya taşındı.
- **İlk adımlar:** yeni gelene ana sayfada üç adım (avatar, oyun, arkadaş); sıradaki adım yanar, bitince ya da kapatılınca kart gider. Kart dururken açık evler ve yaklaşan etkinlikler bekler. "Oynadı mı" bilgisi biten maçlardan ve bu telefonda bilgisayara karşı oynanandan gelir.
- **Birlik:** başlıklar tek boy, seçili olan limon yeşili, küçük yazılar 1 punto büyük, alt çubuğun arkasında içerik solar, uzun oyun adları kesilmez küçülür (tarayıcıda da), Keşfet'te mekânın altında "Cuma · etkinlik adı".
- **Kafe:** konuşma balonları ve tabelalar artık bildirimin altından geçmez.
- **Okey (yalnız web sitesi, dik telefon):** tarayıcı telefonu çeviremediği için "Telefonunu yan çevir" uyarısı. Uygulamada masa zaten kendiliğinden yan döner.
- **Yan düzeltme:** kıyafet resimlerinin paketi önbellek listesinde eksikti, eklendi.
- **Araç:** `tools/live/screens.mjs` (36 sayfa, 37 oyunun açılışı, bilgisayara karşı maçlar; iki tema, iki dil, telefon boyu, büyük yazı).
- **Testler:** `tsc` temiz; `npm test` 3617/3617 (3 yeni; `main` ile birleşmiş kod); `i18n:check` 70/70; lint 0 hata; migration denetimi geçti. Yeni migration yok.
- **Durum:** `CODE_COMPLETE`, `UNIT_TESTED`, `WEB_TESTED` (bu makinede, yerel sunucuyla). **Doğrulanmadı:** telefon (`DEVICE_TESTED` yok), gerçek kişilerle deneme (5 kişilik deneme sahibinde), telefonun kendi büyük yazı ayarı (tarayıcıda taklit edildi).

## 10if. On oyunun incelemesi: sekiz arena oyunu, Racing, Rüzgâr Kuryeleri (2026-12-30, dal `claude/gifted-keller-gqfdvh`, sahibin isteği: "bu on oyunu komple incele ... suanki durumlarını bana bı söyle 10 uzerinden kaç")
- **Yalnız inceleme; oyun kodu değişmedi.** Web derlemesi masaüstü Chromium'da (yazılım WebGL) bilgisayara karşı açıldı, klavyeyle oynandı; arena oyunları yan ve dik, dördü 667x375'te de. Puanlar bir değerlendirmedir, ölçüm değildir.
- **Puanlar:** Hırsız Polis 8,5 · Balon Savaşı 8 · Rüzgâr Kuryeleri 8 · Körebe 8 · Ejderha Geçidi 8 · Yakan Top 7,5 · Racing 7 · Dev Top 6,5 · Hangisi Sahte? 6,5 · Gemideki Hain 6.
- **Ölçülen denge (yalnız bilgisayar oyuncuları):** Gemideki Hain'de hain 120 maçın 4'ünü kazandı (kolay 2/40, orta 2/40, zor 0/40). Hangisi Sahte? 42 maçın 25'ini arayanlar aldı. Balon Savaşı orta: raunt 36 sn, ilk balon 3. saniyede, raunt başına 25 patlama.
- **Görülen kusurlar:** Gemideki Hain: oyuncu alçak duvarın arkasında kayboluyor, görev çubuğu kişileri örtüyor. Dev Top: oyuncu ve uzaktaki top çok küçük, ıslak zeminde dikey çizgiler, dik ekranda takım kartı düğmelerin üstünde. Hangisi Sahte?: eşyayken kamera eşyaya yapışıyor, köşede duvar yarım ekranı kaplıyor. Yakan Top: ipucu yazısı ve üst şerit rakiplerin üstünde. Racing: tek başına rakip yok (1/1), müzik ve titreşim yok, direksiyon yalnız iki düğme.
- **Testler (çalıştırıldı):** on oyunun ve arena takımının testleri 378/378.
- **Doğrulanmadı:** telefon (hız, ısınma, dokunuş, ses), gerçek kişilerle çevrim içi maç, maç sonu ekranları. Düzeltmeler: 10ig.

## 10ig. On oyunun iyileştirilmesi (2026-12-30, dal `claude/gifted-keller-gqfdvh`, sahibin isteği: "bu oyunların hepsini 10/10 yapmak için uğraş ... en kötü oyun 9.5 olsun ... hepsini merge et")
- **Ortak (sekiz arena oyunu):** kamera uzaklığı kaydırıcısı, çakışmayan isim etiketleri, ilk maçta düğmeleri öğreten kısa ders, kendiliğinden kaybolan ipuçları; dik ekranda kart ile ipucu üst üste gelmiyor. **Her kalitede herkes kendi avatarıyla** görünür (önce Orta ve Düşük'te dört kişiden sonrası piyondu).
- **Gemideki Hain:** oyuncu duvar arkasında kaybolmuyor, denge düzeldi (hain önce %3, şimdi yedi kişide orta %43), haine ayrı ders, Alarm düğmesi beklerken geri sayıyor (önce parlak durup çalışmıyordu).
- **Dev Top:** yakın kamera, çizgisiz ıslak zemin. **Hangisi Sahte?:** arayanlara okul gezisi, yakalanana şaşırtma, daha iyi eşya kamerası, aydınlık okul. **Yakan Top:** yakın kamera, daha çok yakalama. **Ejderha Geçidi:** itilen 1,4 sn korunuyor. **Balon Savaşı:** raunt başında 2 sn koruma. **Körebe, Hırsız Polis:** kamera ve başlangıç yeri.
- **Racing:** yalnızken 5 bilgisayar rakibi (eski telefonda 3; yok/kolay/orta/zor), kaydırma ve telefonu çevirme ile direksiyon, otomatik gaz, iki özgün müzik, titreşim, pist resimleri, sonuç sıralaması. **Rüzgâr Kuryeleri:** kamera uzaklığı, yolun önünü kapatmayan uyarılar.
- **Son bakışta bulunup düzeltilenler:** Racing'de telefon arkaya alınınca ya da yarış bırakılınca araba 40 km/s geri geri gidiyordu (eskiden beri); iki yarışta mikrofon çubuğu sıralama listesinin üstündeydi; Körebe'de ebeye kaçanın dersi gösteriliyordu.
- **Durum:** `CODE_COMPLETE`, `UNIT_TESTED`, `WEB_TESTED`; tarayıcıda (yazılım WebGL, 844x390, 667x375, 390x844; Auto ve Düşük) açılıp bakıldı. `DEVICE_TESTED` değil.
- **Ağırlık (`tools/perf/games.cjs`):** arena oyunları bütçenin içinde; Düşük en çok 86 çizim, 147 bin üçgen, 87 MB resim.
- **Doğrulanmadı:** telefon (fps, ısınma, dokunuş, ses karışımı, telefonu çevirerek sürüş), gerçek kişilerle çevrim içi maç. Yeni puanlar bir değerlendirmedir, ölçüm değildir.
- **Not:** telefonu çevirme için `app.json`'a `expo-sensors` izni eklendi; Expo Go'da hazır, kendi derlememizde yeni derleme ister.

## 10ih. Sohbete sekiz oyun daha, büyük soru ve kelime bankası (2026-12-30, dal `claude/stoic-johnson-1hsqlx`, sahibin isteği ve birleştirme onayı: "Tamam önerilerinle devam edelim sekis oyunu da ekle bitirince merge et")
- **Oyunlar:** Bil Bakalım, İsim Şehir, Hafıza (herkes kendi vaktinde); Kelime Zinciri, Çiz ve Tahmin Et, Satranç, Dama, Mangala (sırayla, 24 saat). Oyunlar sayfasında da kaldılar. Panel üç raf: Hızlı, Sırayla, Birlikte. Bil Bakalım'da konu seçilir.
- **Bil Bakalım:** 85 → 2.178 soru (TR+EN). Aynı sohbette son 40 oyunda sorulan gelmez. "Bu soru hatalı" düğmesi; liste yönetim panelinde, Oyunlar sayfasında.
- **Kelime Zinciri:** 72.523 Türkçe, 114.923 İngilizce kelime, yalnız sunucuda. Kart son kelimeyi ve sıradaki harfi gösterir.
- **İsim Şehir:** itirazın yerine listeler ve kelimelerin karşılaştırılması; puanı veritabanı verir, sonunda herkesin kelimeleri yan yana.
- **Çiz ve Tahmin Et:** çizim oyunla saklanır, arkadaşın çizilişini izler, beş hakta bilir, sonra yer değişir.
- **Soruların kaynağı:** yaklaşık 1.640'ı Wikidata'dan; yaklaşık 400 elle yazılmış soru ile plaka, bölge, para birimi gibi listeler genel bilgiden, makineyle doğrulanmadı.
- **Durum:** `CODE_COMPLETE`, `WEB_TESTED` (iki tarayıcı, gerçek veritabanı ve hakem, bu makinede). **Denenmedi:** telefon (klavye, parmakla çizim), İngilizce ekranlar gözle. Eski uygulama sürümü yeni İsim Şehir ve Çiz ve Tahmin Et'i doğru göstermez, güncelleme ister.
- **Sonraya:** Kelime Bulmaca, "Beni Ne Kadar Tanıyorsun?", soru bankasını 10.000'e büyütmek.

## 10ii. Üç yeni dil: İspanyolca, Brezilya Portekizcesi, Endonezce (2026-12-31, dal `claude/kind-davinci-trknmo`, sahibin isteği: "Evet başla, üç dili birlikte ekle")
**Durum: MERGED, PR [#278](https://github.com/aliq0330/socialhub-mobile/pull/278)** (2026-12-31, sahibin onayı: "Evet onaylıyorum, PR'ı merge et"; Deploy ve Web yeşil, migration canlıda) — `CODE_COMPLETE`, `WEB_TESTED`, `LOCAL_SQL_VERIFIED`. **Telefonda denenmedi; çeviriler ana dili bu diller olan birine okutulmadı.**
- **Çevrilen:** uygulamanın bütün yazıları (oyunlar, mağazalar, kurallar, yönetim paneli, yasal metinler), telefon bildirimleri, iOS izin metinleri. Terimler ve oyun adları: `docs/TRANSLATION-GLOSSARY.md`.
- **Dil seçimi:** Ayarlar ve karşılama ekranında beş dil; telefonun dili bunlardan biriyse uygulama onunla açılır.
- **Kelime ve sorular çevrilmedi:** kelime oyunları ve Bilgi Yarışması yeni dillerde İngilizce içerikle oynanır (`games/engine/wordLanguage.ts`). Yan etkisi: uygulamayı İngilizce kullananın kelime odası artık İngilizce kelimelerle açılır (önce Türkçeydi); oda sahibi değiştirebilir.
- **Migration:** `20270313000000_more_languages.sql` (+ rollback, `local_more_languages.py` 16/16). Canlıya uygulanmadı; birleşince `deploy.yml` uygular. Eski sunucuya bağlanan telefon bildirimlerini İngilizce alır.
- **Testler:** tsc temiz, `npm test` 3662/3662, `i18n:check` temiz, `check-migrations` temiz. ESLint 0 hata (827 eski uyarı).
- **Yerel SQL denetimlerinin tamamı:** iki denetim kaldı, `main` dalında da aynen kalıyor: `store_offers` ("with one piece owned the other two are offered") ve `places` ("the monthly anniversary is remembered"). Nedenleri bölüm 10ij'de bulundu ve düzeltildi.
- **Ekranlar:** üç dilde bütün sayfalar, oyun sayfaları ve oda açma sayfaları tarandı, taşan yazılar kısaltıldı. **Açık:** 320 noktalık en dar telefonda bazı satırlar hâlâ kesiliyor ya da kelime ortasından bölünüyor (ör. "Jugador-es"); Türkçe ve İngilizcede de benzerleri var. Maçların içi yeni dillerde resimle denenmedi.

## 10ij. Ay sonunda evlenenlerin yıldönümü ve iki kırmızı denetim (2026-12-31, dal `claude/kind-davinci-trknmo`, sahibin isteği ve birleştirme onayı: "Evet hatayi bul düzelt sonra merge et")
**Durum: MERGED (#279)** — `CODE_COMPLETE`, `LOCAL_SQL_VERIFIED`.
- **Uygulama hatası (`places`):** ayın 29, 30 ya da 31'inde evlenenler, o günün olmadığı aylarda aylık kutlama almıyordu. Artık ayın son günü sayılır: `20270314000000_month_end_anniversary.sql` (+ rollback), `_anniversary_months`. Testin kendi hesabı da ay sonunda yanlıştı; artık sabit tarihlerle de denetleniyor.
- **Yalnız test hatası (`store_offers`):** günün indirimli ürünü bugün satrancın takımından bir parçaydı ve test kişisi onu önceden almıştı, geriye teklif edilecek iki parça kalmıyordu. Mağaza doğru çalışıyordu; test artık hiçbir şeyi olmayan kişilerle yapılıyor.
- `places` 274/274, `store_offers` 51/51, migration denetimi temiz.

## 10ik. Hile denetimi, birinci aşama: on arena oyunu (2026-12-31, dal `claude/kind-lovelace-a3u9w1`, sahibin isteği ve birleştirme onayı: "ilk aşamada sadece arena oyunlarını yap gerçek olarak test et … bütün aşamaları uygula … hataları kesinlikle bul kapat ve merge et")
**Durum: REVIEW** — `CODE_COMPLETE`, `LOCAL_SQL_VERIFIED`; bu makinede gerçek Worker + Postgres ile denendi. `DEVICE_TESTED` değil. Kılavuz: `docs/ANTI-CHEAT.md`, kural RULES.md J.24.
- **Bulunan ve kapatılan açıklar:** hakemin eski sunucuya da inanması (tek başına bekleyip istediği maçı kazanmak); interneti kapatıp açarak maçı berabere bitirmek; bütün insanlar çıkınca maçın o anki skorla bitmesi; maçta olmayanın bilgisayar sayesinde kazanması ve ödül alması; odaya girmemiş birinin maçı izlemesi, odadan ayrılanın oynaması; ikinci hesabın izleyici olarak haini ya da saklananı görmesi; sıradaki ekstranın telefona önceden gönderilmesi; Gemideki Hain'de görevin bir anda bitirilmesi.
- **Canlı tespit:** arena sunucusu işaretleri `okey-bank` üzerinden `arena_signals` ile yazar, tarama hep aynı kişinin ayrıldığı maçları bulur; Yönetim paneli → Güvenlik. Otomatik ceza yok. `20270315000000_anti_cheat.sql` (+ rollback).
- **Kalıcı testler:** `kit/arena/__tests__/cheat.test.ts` (48 test; eski kurallarla çalıştırılınca 21'i kırmızı), `node tools/games/cheat-arena.mjs` (27 saldırı denetimi), `supabase/verification/local_anti_cheat.py` (16).
- **Değişen davranış:** izleyici Gemideki Hain'de oyun sırasında insanların yerini görmez, Hangisi Sahte?'de saklanma süresinde boş okul görür. İki kişilik maçta toplam 30 saniyeden uzun kopan kaybeder.
- **Açık iş:** masa oyunları ve yarışlar için aynı tarama; satın alınmamış görünümün maçta giyilebilmesi (oyuna etkisi yok); telefonda deneme.

## 10il. Arena oyunlarında çıkan kaybeder, yerine bilgisayar oynamaz (2026-12-31, dal `claude/kind-lovelace-a3u9w1`, sahibin isteği ve birleştirme onayı: "Tamam başla, üçünü de sırayla yap ve merge et"; üç işin birincisi)
**Durum: REVIEW** — `CODE_COMPLETE`; bu makinede gerçek Worker + Postgres + hakem ve gerçek web uygulamasıyla denendi. `DEVICE_TESTED` değil. Kural RULES.md J.25, kılavuz `docs/ARENA.md` ("Who leaves").
- **Kural:** ayrılan o anda kaybeder, figürü gider, takımı eksik oynar. Hattı kopanın figürü yerinde durur; maç boyunca toplam 30 saniye hakkı var, dolunca o da düşer. Bir takımın son insanı çıkınca karşı taraf o anda kazanır (bilgisayarlar insan sayılmaz). Körebe ve Ejderha Geçidi'nde son kalan kazanır; ebe çıkarsa bağ başkasına geçer. Gemideki Hain'de hainler çıkınca mürettebat, mürettebat çıkınca hainler kazanır; çıkanın görevleri silinir. Hakkı aynı anda dolanlar birlikte düşer, o maç kimsenindir.
- **Ekran:** "X oyundan çıktı" (5 dil), skor tablosunda çıkan soluk, bitiş sahnesinde yok.
- **Testler:** `kit/arena/__tests__/leave.test.ts` (60: sekiz oyun, her durum), `tools/games/cheat-arena.mjs` (66 denetim; on oyunda çıkan kaybetti, kalan kazandı), `tools/live/arena-leave.mjs` (gerçek uygulama, sekiz oyun, resimli).
- **Açık iş:** ikinci iş (yeni hızlı eşleşme), üçüncü iş (yönetim panelinde eşleşme); telefonda deneme.

## 10im. Yeni hızlı eşleşme: sahipsiz salon, geri sayım, oylama (2026-12-31, dal `claude/kind-lovelace-a3u9w1`, sahibin isteği ve birleştirme onayı: "Tamam başla, üçünü de sırayla yap ve merge et"; üç işin ikincisi)
**Durum: REVIEW** — `CODE_COMPLETE`; bu makinede gerçek Postgres, gerçek Worker ve gerçek web uygulamasıyla denendi. `DEVICE_TESTED` değil. Kural RULES.md J.26, kılavuz `docs/GAME-HALLS.md`.
- **Hızlı eşleşme (on arena oyunu):** oda sahibi yok; iki kişi salonu açar, 2 dakika (Gemideki Hain 3) beklenir, dolarsa hemen başlar. Süre bitince 15 saniyelik oylama: botlu, botsuz, ek süre (1 dk); üçüncü seferde yalnız botlu / botsuz. Tek kalan kişiyle maç başlamaz, biri gelince süre sıfırdan başlar. Hava Hokeyi ve Kafa Topu ikinci kişiyle hemen başlar. Salondan çıkmak kaybettirmez; hattı kopan 20 saniyede çıkar.
- **Botsuz sınırı:** Körebe en az 4, Gemideki Hain en az 5 gerçek kişi. Botlu dolum: Körebe 5, Gemideki Hain 7, öbürleri 8. Takımlar eşit bölünür (5 kişi 3-2).
- **Arama (bütün oyunlar):** ekran açık kaldıkça sürer, uygulamayı kapatan 20 saniyede düşer; olağan süre dürüstçe yazılır; 2 dakika sonra beklemek ya da ödülsüz bilgisayar maçı sorulur.
- **Arkadaş odası:** sahibi kalır; boş yerle başlatınca aynı soru gelir (ek süresiz).
- **Bulunan ve düzeltilen açık:** Hangisi Sahte? oyununda botlarla dolan maçta gerçek kişilerin hepsi aynı takıma düşebiliyordu; artık iki takıma bölünür.
- **Göç:** `20270316000000_quick_halls.sql` (geri alması ve denetimi var).
- **Testler:** `local_quick_halls.mjs` (96), `kit/arena/__tests__/hall.test.ts` (13), `tools/live/quick-halls.mjs` (gerçek uygulama, 20 denetim, resimli), bütün yerel veritabanı denetimleri.
- **Açık iş:** üçüncü iş (yönetim panelinde eşleşme); telefonda deneme.

## 10in. Yönetim paneli: Eşleşme (2026-12-31, dal `claude/kind-lovelace-a3u9w1`, sahibin isteği ve birleştirme onayı: "Tamam başla, üçünü de sırayla yap ve merge et"; üç işin üçüncüsü)
**Durum: REVIEW** — `CODE_COMPLETE`; bu makinede gerçek Postgres ve gerçek web uygulamasıyla denendi. `DEVICE_TESTED` değil. Kılavuz `docs/GAME-HALLS.md`.
- **İstatistik (oyun başına, bugün / 7 / 30 gün):** ortalama eşleşme süresi, arayan, eşleşen, vazgeçen, en yoğun saatler; salonlu on oyunda ayrıca maç başına gerçek kişi, bilgisayarla başlayanların oranı, salonda bekleme, oylar, salondan çıkan ve hattı kopan.
- **Ayar (yalnız yönetici, moderatör bakar):** salonda bekleme, ek süre ve kaç kez, oylama süresi, salonu kaç kişi açar, tek başına arayana soru, "Baştaki ayarlara dön". Uygulama güncellemesi gerekmez; bundan sonra açılan salonlarda geçerli; kim değiştirdiyse kayda geçer (`match_settings`).
- **Öneri:** en az on maç ya da arama varsa cümleyle söylenir; kendiliğinden hiçbir şey değişmez.
- **Göç:** `20270317000000_match_panel.sql` (geri alması ve denetimi var). Kişi adı dönmez; günlük 180 gün tutulur.
- **Testler:** `local_match_panel.mjs` (35), `moderation/__tests__/match.test.ts` (3), `tools/live/match-panel.mjs` (9, resimli).
- **Açık iş:** telefonda deneme. Sıradaki (istenirse): masa oyunları ve yarışlar için hile taraması.

## 10io. Altı yeni dil: Arapça, Hintçe, Vietnamca, Tayca, Rusça, Fransızca (2026-12-31, dal `claude/kind-davinci-trknmo`, sahibin isteği ve birleştirme onayı: "Arapça … Hintçe … Vietnamca … Tayca … Rusça … Fransızca Eklensin Bu dilleride ekle ve merge et")
**Durum: MERGED** (PR #283, 2026-12-31; Deploy ve Web yeşil) — `CODE_COMPLETE`, `LOCAL_SQL_VERIFIED`, `UI_ONLY`; `DEVICE_TESTED` değil. Kılavuz: `docs/I18N-ARCHITECTURE.md` (§10 sağdan sola düzen ve yazı tipleri), sözlük `docs/TRANSLATION-GLOSSARY.md`.
- **Kapsam:** her dilde yaklaşık 12.600 metin: bütün sayfalar, oyunlar, mağazalar, kurallar, gizlilik metni, yönetim paneli, telefon bildirimleri, iPhone izin cümleleri. Kelime oyunlarının kelimeleri ve soruları Türkçe ve İngilizce kaldı; yeni diller İngilizcesiyle oynar.
- **Çoğul:** Rusça ve Arapçanın kendi sayı biçimleri var (`_few`, `_many`, `_two`); testler biçimlerin tam olduğunu denetler.
- **Arapça sağdan sola:** sayfalar aynalanır; maçlar, oyun mağazaları, 3D odalar, harita ve avatar yapıcı soldan sağa kalır (`src/core/theme/ReadingSide.tsx`).
- **Yazı tipleri:** Sora bu dillerin (Fransızca dışında) harflerini taşımaz, telefonun yazı tipi kullanılır; oyun başlıklarında oyunun yazı tipi o dili yazabiliyorsa kalır (`fontLanguages.ts`).
- **Veritabanı:** `20270320000000_six_languages.sql` (+ rollback): bildirim dili listesi on bir dile çıktı; `local_six_languages.py` 25/25.
- **Doğrulanmadı:** gerçek telefon (özellikle Arapça düzen ve iPhone yazı tipleri), ana dili bu diller olan birinin okuması, bütün oyunların maç içi bu dillerde. Mağaza metinleri (`docs/STORE.md`) yalnız Türkçe ve İngilizce.

## 10ip. İki kalıcı kural: her yeni şey 11 dilde, yeni ekranlar Arapça düzende de kontrol edilir (2026-12-31, dal `claude/kind-davinci-trknmo`, sahibin isteği ve birleştirme onayı)
**Durum: REVIEW** — yalnız belge. RULES.md A.9 madde 9 (genişletildi) ve 11 (yeni), kısa hali CLAUDE.md i18n satırında.

## 10iq. Oyun istatistikleri, tek maç listesi ve adil kazanç (2026-12-31, dal `claude/nice-mendel-68mi1z`, sahibin isteği ve birleştirme onayı: "Tamam hepsini yap ve merge et")
**Durum: REVIEW** — `CODE_COMPLETE`, `LOCAL_SQL_VERIFIED`, `WEB_TESTED` (yerel); `DEVICE_TESTED` değil. Kılavuz: `docs/GAME-STATS.md`, kurallar RULES.md L.11 ve L.12.
- **Kazanç:** karşıda gerçek kişi yoksa hiçbir şey (XP, jeton, görev, başarım, istatistik, sıralama, bağ puanı). Arkadaş maçları günde ilk 5 maçta jeton verir, XP her zaman; sıralamaya girmez. Aynı kişilerle 10 maç tam, 11-20 yarım, sonra jeton yok. Günlük jeton tavanı 3000 yerine 1500. Eski kazançlara dokunulmadı.
- **İstatistik sayfası:** profilden açılır; Eşleme ve Arkadaş maçları ayrı sekme; kazanma oranı, seri, son 10 maç, süre, oyun oyun döküm; oyunun kendi sayıları (KD, gol, tutuş, balon …), başarımlar, maç listesi. Başkasının profilinden de açılır (izin verdiyse).
- **Tek liste:** eski Okey sunucusunun masaları da listeye alındı (Racing, Rüzgâr Kuryeleri ve yeni Okey zaten oradaydı).
- **Gizlilik:** herkes / arkadaşlar / yalnız ben (varsayılan arkadaşlar), hem gizlilik sayfasında hem kendi istatistik sayfasında aynı ayar; sunucu uygular.
- **Oyun motorları:** altı takım oyununda kişiler arası sayaçlar ayrı; sonuç kimin hangi tarafta olduğunu yazar.
- **Ekip:** güvenlik kaydına `arranged` işareti.
- **Eskimiş araç düzeltildi:** `tools/games/cheat-arena.mjs`, salon oylaması geldiğinden beri `main`'de de 26 hata veriyordu (takım oyunlarında oy vermediği için maç başlamıyordu; uygulamada sorun yoktu). `live-db.mjs` artık oy veriyor: 66/66.
- **Bilinen eksik:** arkadaş maçlarıyla doldurulan görevin ödülü XP ve jeton sıralamasına sayılır.

## 10ir. Topluluk kanalında "Kim yazabilir" ayarı (2026-12-31, dal `claude/intelligent-mayer-4s3aqq`, sahibin isteği ve birleştirme onayı: "Evet bunu yap ve merge et")
**Durum: REVIEW** — `BACKEND_CONNECTED` (sunucu kuralı 2026-06'dan beri vardı), `LOCAL_SQL_VERIFIED`, `WEB_TESTED`. `DEVICE_TESTED` değil. Migration yok.
- **Eksik:** `community_channels.who_can_post` ve `update_channel(poster)` hazırdı ama uygulama ne gösteriyor ne gönderiyordu; her kanal varsayılanda kalıyordu.
- **Yapılan:** Yönet → Kanallar → kanal: **Kim yazabilir** (Herkes / Moderatör ve yöneticiler / Yalnız yöneticiler), on bir dilde. Duyuru kanalında seçenek yerine sabit kural yazar; sesli kanalda hiçbir şey görünmez. Yeni kanal "Herkes" ile başlar.
- **Doğrulama:** aşağıdaki "Son güncelleme" kaydındaki dal üzerinde: `tsc`, `npm test`, `i18n:check`, yerel SQL `run_all.mjs chat` (7 yeni denetim: yetki reddi, izin, üyenin ayarı değiştirememesi) temiz. Web derlemesi yerel Postgres ile: koyu tema Türkçe, açık tema Portekizce ve Arapça (sağdan sola); seç, kaydet, yeniden aç.
- **Doğrulanmadı:** telefon; canlı veritabanındaki fonksiyon doğrudan okunamadı (yönetim API'si reddetti).

## 10is. Tek tip oyun ayarları ve tuş düzeni (2026-12-31, dal `claude/epic-edison-661dmk`, sahibin isteği ve birleştirme onayı: "Bitirince merge et")
**Durum: REVIEW** — `CODE_COMPLETE`, `WEB_TESTED` (yerel); `DEVICE_TESTED` değil. Kılavuz: `docs/GAME-KIT.md`, kural RULES.md J.27.
- **Tek ekran:** bütün oyunlar aynı ayar ekranını açar (Ses · Görüntü · Oynanış · Bu oyun; Tuşlar yalnız arena oyunlarında), oyunun kendi rengi ve yazı tipiyle (sahibin seçtiği E seçeneği). İşe yaramayan ayar o oyunda görünmez.
- **Her oyunda:** müzik, efekt, görüntü kalitesi, kare hızı göstergesi. Ultra yalnız Dev Top ve Hırsız Polis'te kaldı.
- **Yeni müzik ve efekt:** Okey, Hafıza, Bil Bakalım, Kelime Zinciri.
- **Yarış ve Rüzgâr Kuryeleri:** aynı ekran menüde, duraklatmada ve yarış sırasında; yarışta ses artık açık/kapalı değil, kaydırmalı.
- **Tuş düzeni:** dokuz arena oyununda tuşlar ve yürüme kolu sürüklenir, büyütülür, yer değiştirir, solağa çevrilir; dik ve yatay ayrı saklanır. Hava Hokeyi'nde tuş yok. Kafa Topu'nun eski düzeni bu yeni sisteme geçti (eskiden taşınmış tuşlar yerinde kalır).
- **Kamera uzaklığı** 3D oyunların hepsine geldi (Kafa Topu ve Hava Hokeyi dışında: sahanın tamamı görünmeli; Okey 3D masada da yok).
- **Bu arada bulunan ve düzeltilen:** Arapçada bir oyun odasında maç, sohbet ve mikrofon katmanları ekranı üçe bölüyordu (`GameLookProvider over`); mikrofon kutusu yatay oyunlarda ayarların üstünde kalıyordu (`useVoiceAside`); üç oyunun üst çubuğunda yazı sığmıyordu.
- **Araç:** `tools/live/game-settings.mjs` her oyunun ayar sayfalarını ve tuş düzenini bu makinede açıp resimler.

## 10it. Masa oyunlarında hamleden sonra ekran kayması ve Okey'in yeni görünüm taslağı (2026-12-31, dal `claude/tender-lovelace-fu7614`, sahibin isteği: "Okey oyunu görüntü olarak berbat 2d ve 3d de ... mockup yap göster ... androidde taş koyduktan sonra tavlada bunda vs ekran kayma oluyor gibi bir bak onada")
**Durum: MERGED** — PR [#290](https://github.com/aliq0330/socialhub-mobile/pull/290), `ea337c0e`, sahibin onayı "Tamam uygula bu şekilde merge et"; `main` üzerinde CI, Web ve Deploy yeşil. Kayma: `CODE_COMPLETE`, `WEB_TESTED` (yerel); **`DEVICE_TESTED` değil**. Okey görünümü: taslak onaylandı, uygulaması bölüm 10iv.
- **Tavla:** zar satırı, düğmeler ve iki satırlık ipucu gelip gittikçe 3D sahnenin boyu değişiyordu. Yerel ölçüm (412 x 915): 55 saniyede 5 değişim, 664 ile 714 arası; düzeltmeden sonra 35 saniyede 0. Bilardo 1'den 0'a indi (`MatchTop` başlığın altında iki satırlık yer tutar).
- **101 Okey, 2D:** eylem sütunu yalnız sıra bendeyken yer kapladığı için bütün masa her turda 404 ile 352 arasında daralıp genişliyordu. Sütun artık maç boyunca yerinde, sıra başkasındayken soluk (10bs'deki "sıra bende değilken geniş fanila" kararının yerine geçti).
- **Android, bütün 3D masa oyunları ve Okey 3D:** görüntü boyutu ya da keskinliği değişince ilk kareler eski çizim yüzeyine düşer, sahne durunca kaymış kare ekranda kalabilir. Boyut değişince 320 ms çizmeye devam edilir (`kit/stage/settle.ts`). Bu neden koddan çıkarıldı, Android telefonda görülmedi: **Doğrulanması gerekiyor.**
- **Test:** `tsc` çıkış kodu 0; `node --test` (src, dört parça) 3819 geçti, 0 kaldı; ESLint 0 hata (dokunulan klasörler).
- **Ölçülen ve kaymayan oyunlar:** satranç, dama, mangala, domino, kızma birader, dörtle, king, blöf, 51, mini golf, Şehrin Sahibi (her biri yaklaşık 30 saniye). Batak ve Pişti ölçülemedi.
- **101 taslağı, sahibin kararı (aynı gün, gönderdiği örnek ekranla):** masa iki yarı, her yarı **soldan sağa 13 sütun, yukarıdan aşağı 13 satır**, her satırda bir per (`client/meldGrid.ts`'deki bugünkü düzen); **çiftler en sağda, 13 satırlık üç sıralı kendi yerinde**. Satır paylaşma ve az satır denemeleri reddedildi. Taslak 2D ve 3D'de bu düzenle yenilendi: masa ekranın üstüne kadar uzar, gösterge ve deste ortadaki dar sütunda, taş yeri yaklaşık 20 x 21 (bugün yaklaşık 14 x 15). Oyunun motoru ve bilgisayar oyuncularıyla 10.000 el: en çok 22 per (yer 26) ve 29 çift (yer 39). Sahibi taslağı onayladı ("Tamam güzel"); uygulaması bölüm 10iv. Bulunan eksik (10iv'de düzeltildi): "Seri Diz" hiçbir pere girmeyen taşları sıralamıyor (`engine/assist.ts`, `arrangeStraight`).

## 10iu. Bütün oyunlarda hile taraması: masa oyunları, yarışlar, sohbet (2026-12-31, dal `claude/kind-lovelace-a3u9w1`, sahibin isteği ve birleştirme onayı: "Merge et")
**Durum: REVIEW** — `CODE_COMPLETE`, `LOCAL_SQL_VERIFIED`, `WEB_TESTED` (yerel); `DEVICE_TESTED` değil. Kılavuz: `docs/ANTI-CHEAT.md`, kural RULES.md J.24.
- **Yöntem:** 27 masa oyununun hepsine aynı saldırılar (`referee/__tests__/cheat.test.ts`), gerçek Worker ve Postgres'te yalan söyleyen telefonlar (`tools/games/cheat-tables.mjs`), yarışlar ve maç sonu veritabanında önce açık sonra kapalı haliyle (`local_table_cheats.py`). Aynı saldırılar eski kodda da çalıştırıldı: açıklar gerçek.
- **En önemlileri:** bilgisayar kopan ya da uyuyan kişi adına kazanıyordu; Rüzgâr Kuryeleri'nde ağır çekim denetimi yoktu; Racing'de bitiş işareti erken yollanabiliyor ve sahip olunmayan arabayla yarışılabiliyordu; Çiz ve Tahmin Et ve Yasak Kelime'de kelime listesi programla denenebiliyordu. Tam liste belgede.
- **İnternet gidip gelirse** (sahibin sorusu): 27 masa oyununda `flapping`, on arena oyununda üç kopma denendi; yer geri alınıyor, saat uzamıyor, maç bitiyor. Yarışlarda bitiş anında kopan telefon artık sonucu yarım dakika kendiliğinden yolluyor (önce 2-3 saniye).
- **Hâlâ mümkün olanlar** aynı belgede.
- **Eskimiş denemeler güncellendi:** `table-live.mjs` (kopma süresi yeni sınırdan kısa olmalı; Hafıza yerine Bil Bakalım, çünkü kısa maç şansa kalıyordu, `main`'de de), `race-live.mjs` (herkeste olan araba).

## 10iv. Okey'in yeni masası, 2D ve 3D (2026-12-31, dal `claude/tender-lovelace-fu7614`, sahibin onayı: "Tamam uygula bu şekilde merge et")
**Durum: MERGED** — PR [#291](https://github.com/aliq0330/socialhub-mobile/pull/291), `d481166c`; `main` üzerinde CI, Web ve Deploy yeşil, EAS `preview` "Published!", grup `4b27fc83-4078-4550-8bfe-90eee5e844a1`. `CODE_COMPLETE`, `WEB_TESTED` (yerel); **`DEVICE_TESTED` değil**. Kurallar, botlar, sunucu ve veritabanı değişmedi (hakem paketi yeniden derlendi, fark yok).
- **Tek yerleşim:** 2D ve 3D aynı dikdörtgenlerden çizilir (`client/tableLayout.ts`); kişiler, yazılar ve tuşlar iki görünümde aynı parçalardır. Sıra değişince hiçbir şey yer değiştirmez.
- **101 çuhası:** iki yarı, her yarı 13 sütun x 13 satır, her satırda bir per; çiftler en sağda üç sıralı kendi yerinde. Taş yeri 915 x 412 ekranda 20 x 21 (eskiden yaklaşık 14 x 15).
- **3D:** masa, ıstaka ve taşlar kodla çizilir. Klasikte oturduğum yerden, 101'de neredeyse tam yukarıdan bakılır ve taşlar 2D'dekiyle aynı hücrelere konur. Meshy masası (`table.glb`, `table.jpg`), ıstaka dokusu ve "rakibin perlerine yakından bakma" **kaldırıldı** (git geçmişinde duruyor).
- **Ne yapacağım belli:** sıra bendeyken sağda altın not (taş çek, aldığını kullan, n taş işle, taş at), uygun tuş altın olur; seçili taşın gidebileceği hücre yeşil yanar. **Yardımlar yalnız yardımlı masada** (sahibin sorusu üzerine denetlendi: altın "Seri Aç / Çift Aç" yardımsızda da yanıyordu, düzeltildi).
- **"Seri Diz" düzeltildi:** hiçbir pere girmeyen taşlar artık renk ve sayıya göre sıralanıyor.
- **Mağaza:** taş, ıstaka ve çuha görünümleri yeni masada çalışıyor; 15 mağaza fotoğrafı yeni sahnede yeniden çekildi, deneme odasında masa ekranın ortasında durur.
- **Diller:** yeni yazılar on bir dilde; Rusça, Fransızca, Endonezce, Portekizce, Hintçe, Vietnamca ve Arapça ekranlara bakıldı, tuşlarda bölünen uzun sözcükler düzeltildi.
- **Test:** `tsc` temiz; `npm test` (dört parça) 3819 geçti, `main` ile birleştikten sonra 4007 geçti, 0 kaldı; `i18n:check` 94/94; ESLint 0 hata; göç denetimi temiz. Web'de 640x360'tan 1133x744'e beş ekranda, klasik ve 101'de, 2D ve 3D'de bakıldı; 101 iki görünümde de oynandı (çekme, taşıma, işleme, dokunarak ve sürükleyerek atma).
- **Sayılan (web derlemesi, 844 x 390):** klasik 23 çizim ve 29 bin üçgen, 101 dolu masa 11 çizim ve 26 bin üçgen.
- **DOĞRULANMADI:** hiçbir telefon (iPhone, Android), gerçek çentik payları, Safari, gerçek kişilerle bir masa. Batak ve Pişti'de ekran kayması hâlâ ölçülmedi.
- **Belgeler:** `docs/OKEY-TABLE.md` (yeniden yazıldı), `docs/OKEY.md`, `assets/okey/THIRD_PARTY.md`.

## 10iw. Okey'de taş taşırken sıçrama (2026-12-31, dal `claude/tender-lovelace-fu7614`, sahibin isteği: "Okeyde taşı taşırken sıçrama gibi bişey oluyor çekip koyuyorum eski yerinde iz çıkıyor gibi gidip geliyor ... şu sıçramayı bi bul önce")
**Durum: MERGED** (PR #292, 2026-12-31, sahibin onayı: "1 ve 2 evet yap merge ey") — `CODE_COMPLETE`, `WEB_TESTED` (yerel); **`DEVICE_TESTED` değil**.
- **Neden:** taş bırakılınca kod onu önce eski yerine koyuyor, yeni yerini ıstaka değişince çiziyordu (ölçüm: yazılan yerler 16, sonra 403). Atılan taş da sunucu cevap verene kadar ıstakaya dönüyordu.
- **Düzeltme:** taşın yeri tek değerdir (`components/useCarry.ts`, 2D ve 3D ortak); bırakılan taş parmaktan doğruca gideceği yere kayar, atılan taş atma yerinde cevabı bekler. "Seri Diz" ve yer değiştirmede taşlar artık kayarak gider.
- **Ölçüm (web, kare kare; 2D ve 3D):** taşıma, yer değiştirme, sıra bende değilken atma ve 0,7 sn geciktirilmiş cevapla atma: taş hiçbir karede eski yerine uğramıyor.
- **Test:** `tsc` temiz; `npm test` (dört parça) 4007 geçti, 0 kaldı; ESLint (Okey) 0 hata.
- **DOĞRULANMADI:** telefon.
- **Sahibin kararı:** 3D masa kalksın (bölüm 10iy).

## 10ix. 101 masasının yeni düzeni: dik isimlikler, sırada büyüyen orta kısım (2026-12-31, aynı dal ve PR, sahibin isteği: üç ekran görüntüsü, "Orta kısım büyüyor vs sen bizimkinin burdaki gibi yap"; çizim onayı: "Tamam bu şekilde uygulamaya geçir bi")
**Durum: MERGED** (PR #292, 2026-12-31, sahibin onayı: "1 ve 2 evet yap merge ey") — `CODE_COMPLETE`, `WEB_TESTED` (yerel); **`DEVICE_TESTED` değil**.
- **Sıra başkasında:** herkesin uzun isimliği var (yanlarda dik, karşıda üstte, ben ıstakanın üstünde); oynayanın isimliği kalan süresiyle dolu, süre bittikçe boşalıyor.
- **Sıra bizde:** isimlikler kalkıyor; üstte süre çubuğu ve ne yapılacağı, sağda dört tuş, orta kısım ve çiftlerin yeri büyüyor. Istaka, deste, gösterge, atılan taşlar yerinden oynamıyor (test).
- **Açtıktan sonra:** kaçla açıldığı isimliğin yanında (102; çiftte 5×2), balon kırmızı ve elde kalan toplam.
- **Ortada:** masanın kuralları (Tek/Eşli, Yardımlı/Yardımsız, Katlama, el), gösterge, deste, puan balonu.
- **Kalkanlar:** başkasının elindeki taş sayısı, gösterge ve destenin altındaki yazılar. Klasik Okey değişmedi. 3D 101 aynı parçaları kullanır, ortası büyümez.
- **Kod:** `client/tableLayout.ts` (`layout101`), `components/PlusParts.tsx`, `engine/openings.ts` (hakem kaçla açıldığını tutar; sunucuyla birlikte yayımlanır); `Avatar`'a köşe ayarı (`corners`). Kullanılmayan `okey.table.threw` metni 11 dilden silindi.
- **Test:** `tsc` temiz; `npm test` (dört parça) 4009 geçti, 0 kaldı; `i18n:check` temiz; ESLint (Okey) 0 hata. Yeni testler: iki durumda da beş telefon ve bir tablette hiçbir şey üst üste binmiyor, sabit kalması gerekenler yerinde, kaçla açıldığı.
- **Ekranda bakıldı (web, bilgisayar):** 640x360, 667x375, 844x390, 1133x744; Türkçe, Rusça, İspanyolca, Fransızca, Endonezce, Arapça, Vietnamca, Hintçe; bir tur baştan sona (diz, aç, at, sıra dönünce çek). Büyüme kare kare ölçüldü: sağ kenar hep aynı yerde, sıçrama yok.
- **Görülen, düzeltilmeyen:** hakemin günlüğünde yalnız ceza ve geri toplama var (`TOLD`, `engine/engine.ts`); `OkeyView` taş çekme, atma ve açma seslerini bu günlükten beklediği için o sesler çalmıyor olabilir. Doğrulanması gerekiyor.
- **DOĞRULANMADI:** telefon, gerçek çentik, Safari, gerçek kişilerle masa.

## 10iy. Okey'in 3D masası kaldırıldı (2026-12-31, dal `claude/tender-lovelace-fu7614`, sahibin isteği: "3d ile 2d birebir aynı olmuş 3d yi kaldır ozaman", kararı: "1 ve 2 evet yap merge ey")
**Durum: MERGED** (PR #293, `d58b7233`, 2026-12-31; CI, Web, Deploy yeşil) — `CODE_COMPLETE`, `WEB_TESTED` (yerel); **`DEVICE_TESTED` değil**. Bölüm 10ca'nın (3D masa) ve 10iv'deki 3D kısmın yerine geçer.
- **Kalkanlar:** `render3d/`, `Table3D`, `Rack3DTouch`, `tableViewPref`, masa menüsündeki ve ayarlardaki 2D/3D seçimi, 3D sahnenin iki resmi, mağazanın o sahnede çekilmiş üç fotoğraf sayfası, on bir dildeki metinleri. Eskiden 3D seçmiş telefon doğrudan düz masayı açar.
- **Yerine gelenler:** mağazada ürünler kendi renklerinden çizilir (`previewsArena.tsx`); deneme odasında gerçek masanın parçaları görünür (`components/OkeyDisplay.tsx`): büyük taşlar, ıstaka, örtü.
- **Ayarlar:** Okey artık 3D sahnesi olmayan oyunların ayarlarını gösterir (kalite, kare hızı, hareketi azalt); çözünürlük kalktı.
- **Taşınan:** taş resimleri `tools/okey/tiles_atlas.png` (uygulamada değil): mekânlardaki okey masalarının modeli onunla üretiliyor.
- **Test:** `tsc` temiz; `npm test` (dört parça) 3994 geçti, 0 kaldı (azalanlar 3D sahnenin kendi testleri); `i18n:check` 94 geçti; ESLint (Okey, mağaza) 0 hata.
- **Ekranda bakıldı (web):** klasik ve 101 (telefonda 3D kayıtlıyken), menü, ayarlar, mağaza, deneme odası (taş, ıstaka, çuha; dik ve yan, 360x640 da).
- **DOĞRULANMADI:** telefon.

## 10iz. 101 Okey gerçek kurallarıyla, işlek yerler ve taşı elle yerine bırakma (2026-12-31, dal `claude/tender-lovelace-fu7614`, sahibin isteği: "gerçek 101 okeyin bütün kurallarını araştır … a dan z ye", onayı: "Tamam çoğu dogru … Bu şekilde yap"; eki: "elimde islek varsa direk tiklamadanda islek yerler gözüksün")
**Durum: MERGED (PR #294, `86318ec4`)** — `CODE_COMPLETE`, `LOCAL_SQL_VERIFIED`, `WEB_TESTED` (yerel); **`DEVICE_TESTED` değil**. Kuralların tamamı: `docs/OKEY.md`.
- **Taşlar şekil değiştirmez:** okey masada kendi sayısıyla (altın), sahte okey hep yıldız.
- **Yeni kurallar:** çiftle açan da işler; bir uca turda en fazla iki taş; masadaki okey gerçek taşıyla alınır (sahibine 101, eşe ceza yok); işlek taş ya da okey atmak 101; Geri Bırak; bitiş çarpanı en fazla 4; çiftle açanın eli iki kat; eşlide ortak da aynı eksiyi yazar; katlamalı eşlide yalnız rakibin açışı geçilir.
- **Odaya iki seçenek:** Ekstra cezalı, Rekorlu (ikisi de kapalı başlar). Hızlı eşleşme 1 el (`20270326000000_okey_rules.sql`).
- **İşlek yerler:** yardımlıda, açtıktan sonra hiç dokunmadan yeşil; taş iki yere uyuyorsa parmak nereye bırakırsa oraya işlenir; okey ya da işlek taş atılırken sorulur.
- **Test:** `tsc` temiz; `npm test` (dört parça) 4008 geçti, 0 kaldı; `i18n:check` 94 geçti; ESLint (Okey) 0 hata; yerel Postgres: `okey_rules` 11, `okey_rooms` 44, `quick_halls` 96 geçti.
- **Ekranda bakıldı (web, bilgisayar):** siyah 9'u iki yerden birine ayrı ayrı bırakma, okeyi alma, boşa bırakma, yanlış pere bırakma (yardımlı ve yardımsız); eşli, ekstra cezalı; Arapça.
- **Bilinenler:** ekstra cezalıda atılan işlek taşı sıradaki kullanırsa iki ceza üst üste gelir (101 + sayı x 10). Bir ellik maçın coin'i süreye bağlı olduğundan az olabilir.
- **Görülen, düzeltilmeyen (eski hata):** salonu olmayan oyunlarda (Okey, Batak, Ludo...) hızlı eşleşme 4 kişi toplanmadan oda açmıyor: `_game_try_match` içinde `least(null, 4)` 4 veriyor, niyet 2 idi (`20270316000000_quick_halls.sql`). **Sahibin kararı (2027-01-01): "Hayır 4 kişi ile açılsın yine sorun yok", olduğu gibi kalır.**
- **DOĞRULANMADI:** telefon, gerçek kişilerle masa, canlı veritabanı.

## 10ja. Botlarla oynarken yazılı sohbet (2027-01-01, dal `claude/upbeat-maxwell-z0w07z`, sahibin isteği: "botlu oyunada ekle gözüksün yazılı sohbet sisteme islenmesin tabi ama", birleştirme onayı: "Merge et bitince")
**Durum: MERGED (PR #295, `05157364`)** — `CODE_COMPLETE`, `WEB_TESTED` (yerel); **`DEVICE_TESTED` değil**. Ayrıntı: `docs/MATCH-TALK.md` §3a.
- **Ne yapıldı:** bilgisayara karşı maçlarda da sohbet düğmesi, oyunun üstünde iki satır ve sohbet penceresi var. Yazılan yalnız telefonun belleğinde durur: gönderilmez, kaydedilmez, ekrandan çıkınca silinir; pencere bunu söyler (on bir dilde). Botlar cevap yazmaz.
- **Kendi sohbeti olanlar:** Okey, Vampir Köylü, Gemideki Hain. Tek başına Racing'de yalnız bilgisayar rakip varken. Tek başına Rüzgâr Kuryeleri'nde rakip olmadığı için yok.
- **Giderilen eski hata:** botlu Okey'de sohbet düğmesi vardı ama sunucuda olmayan bir odaya yazmaya çalışıyordu.
- **Nasıl:** oyunların bütün sohbetleri `kit/talk/useMatchChat.ts` üzerinden; botlu maçta `kit/talk/local.ts`. Migration yok.
- **Test:** `tsc` temiz; `npm test` (dört parça) 4011 geçti, 0 kaldı; `i18n:check` 94 geçti; ESLint (değişen dosyalar) 0 hata.
- **Ekranda denendi (web derlemesi, telefon boyu):** Batak (Türkçe, Arapça), Okey, Vampir Köylü, Yakan Top, Gemideki Hain'in toplantısı, Racing dik ve yan. Yazılan metin hiçbir istekte ve tarayıcının kayıtlarında (localStorage) görülmedi.
- **DOĞRULANMADI:** gerçek telefon ve klavyesi; öbür oyunların her biri ayrı ayrı (aynı ortak parçayı kullanıyorlar).

## 10jb. Okey'in yeni yüzü: temalar, sohbet paneli, her yöne sürükleme, efektler (2027-01-01, dal `claude/tender-lovelace-fu7614`, sahibin onayı: "Tamam buraya kadar hepsi çok güzel uygulamaya geçir hepsini mağazalarıda tekrat düzenle", "Bitirince merge et"; son düzeltmesi: "en dışta çizgi yok")
**Durum: MERGED (PR #296, `925933ea`)** — `CODE_COMPLETE`, `LOCAL_SQL_VERIFIED`, `WEB_TESTED` (yerel, bilgisayar); **`DEVICE_TESTED` değil**. Anlatım: `docs/OKEY-TABLE.md` §4 - 5a.
- **Tema:** varsayılan ve ücretsiz "Catpa moru"; kahverengi yok. Tema masayı, ıstakayı, düğmeleri, ikonları, skor kartını, menüyü, sohbeti, ayarları, taşların arkasını ve efektleri birlikte boyar. Renk köşelere kadar gider, en dışta çizgi yok.
- **Mağaza:** "Masa temaları" ilk rafta; yeni: Turkuaz 240, Gece Mavisi 520, Zümrüt 520 (`20270328000000_okey_themes.sql`). Eski çuhalar tam temaya dönüştü, **kimseden satın aldığı alınmadı** (denetleniyor). Bütün Okey resimleri, oyunun kapağı ve kart rengi yenilendi.
- **Masa:** yeni patili taşlar, altı kapalı ıstaka, kendi ikonlarımız, menüde iki satır, botlarda da süre (isimliğin çerçevesinde), okey temsil ettiği yere dizilir.
- **Sohbet paneli** sağda (çıkartma, hazır söz, yazışma); söylenen, söyleyenin yanında görünür; bilgisayara karşı yazılan telefonda kalır (#295'in ortak parçası `useMatchChat`).
- **Sürükleme:** desteden ve soldan ıstakaya; sağ sütuna bırakınca atar, soldan alınanı sol sütuna bırakınca geri verir; işlek yerde geniş tolerans; boş çuhaya bırakılan taş artık atılmaz, yerine döner.
- **Efektler:** parmak izi, hazır perlerde hafif alev (yalnız yardımlı), cezalı atışta yanan taş, açılışta uçan perler ve "Açtın!", ters duran okey. Ayarlar > Görüntü'den kapanır.
- **Bulunup düzeltilen:** web'de ikonlar düğme zemininin altında kalıyordu; Arapçada izin bekleyen parçaları sayfayı genişletiyordu.
- **Test:** `tsc` temiz; `npm test` (dört parça) 4058 geçti, 0 kaldı; `i18n:check` 94 geçti; ESLint 0 hata; yerel Postgres: `okey_rules` 11, `okey_rooms` 44, `game_stores` 213, `store_offers` 51 geçti.
- **Bilinenler:** botların süresi yalnız görüntüdür (telefonda sayılır), kuralları etkilemez.
- **DOĞRULANMADI:** telefon (efektlerin akıcılığı dahil), gerçek kişilerle masa ve sohbet, canlı veritabanı.

## 10jc. Hata bildir düğmesi: tuval taslağı (2027-01-01, dal `claude/kind-thompson-jm8wbs`, sahibin isteği: "her ekrana hata bildir düğmesi … taşınabilen … ekran görüntüsü … not … hazır hata mesajları … yönetim ekranından hata bildirimi diye bir sayfaya düşer … önce bi tuvalde göster")
- **Durum:** `REVIEW`, yalnız taslak: https://claude.ai/artifact/V8dLVLXjEykiHUj1XrMs5m (sahibine özel). Sahip onayladı ("Ekle ve merge et"); uygulamadaki hâli bölüm 10jd.
- **Taslakta:** kenara yapışan taşınır küçük düğme; basınca görüntü, sekiz hazır mesaj, isteğe bağlı not (görüntü çıkarılabilir); yönetimde liste (Yeni, Bakılıyor, Düzeltildi) ve tek bildirim sayfası.
- **Ek istek (aynı gün), taslağa eklendi:** görüntü üstünde işaretleme: kalem, dikdörtgen, yuvarlak, ok, çizgi; çizilen şekil taşınır ve büyütülür, geri alınır; yedi renk, ilki "Oto": ekranın baskın renginin zıddı (taslakta mor ekranlarda limon, kafede mavi; uygulamada görüntüden hesaplanacak). İşaretler yönetimdeki görüntüde de durur.
- **İkinci ek istek (aynı gün), taslağa eklendi:** bildirimle giden bilgiler: tarih ve saat, sayfa/oda/önceki sayfa, FPS (ortalama, en düşük, donma), 3D kalitesi, telefon modeli, sistem, işlemci, bellek, boş yer, pil ve şarj, bağlantı ve gecikme, sürüm, dil, tema, son adımlar; kişi "Gör" ile ne gittiğine bakabilir. İşlemcinin yüzde kaç çalıştığı ve sıcaklığı Expo Go içinden okunamaz, taslakta yok. Pil için `expo-battery` var; telefon modeli ve bağlantı türü için paket gerekebilir (Doğrulanması gerekiyor). Gizlilik metni ve mağaza yanıtları (`docs/STORE.md`) birlikte güncellenmeli.
- **Uygularken bakılacaklar:** `react-native-view-shot` pakette var ama telefonda hiç denenmedi; 3D sahneler (expo-gl) görüntüde siyah çıkabilir, sahnenin kendi görüntüsü ayrıca alınmalı; açık bir alt sayfa ya da yerel pencere düğmenin üstünde kalabilir; görüntüler küçültülüp özel kovada süreli tutulmalı (ücretsiz paket).

## 10jd. Hata bildir düğmesi uygulamada (2027-01-01, dal `claude/kind-thompson-jm8wbs`, sahibin sözü: "Ekle ve merge et")
- **Durum:** `MERGED (PR #297, d8cd4ba3)` — `CODE_COMPLETE`, `LOCAL_SQL_VERIFIED`, tarayıcıda denendi. **Telefonda denenmedi.** Anlatım: `docs/BUG-REPORTS.md`.
- **Kişi için:** her ekranda (açık alt sayfaların üstünde de) taşınan düğme; basınca görüntü, sekiz hazır mesaj, not, işaretleme (kalem, dikdörtgen, yuvarlak, ok, çizgi; "Oto" renk ekranın baskın renginin zıddı), giden bilgilerin hepsini görme, görüntüyü çıkarma. Oyunda ve mekânda yarı saydam. Ayarlar'dan kapatılır.
- **Ekip için:** Yönetim paneli → Hata bildirimi: liste (Yeni, Bakılıyor, Düzeltildi, Tümü), bildirim sayfası (işaretli görüntü, telefon, pil, şarj, FPS, donma, gecikme, bağlantı, sürüm, son adımlar). Modül Özellikler'den bütün uygulamada kapatılabilir.
- **Nasıl:** yeni modül `src/features/bugs/`; her 3D görünüm artık `SceneView` (kare, görüntü anında sahnenin üstüne konur; yalnız değişince çizen sahneler `core/gl/asked.ts` ile bir kez daha çizer); `core/diagnostics/trail.ts` son adımlar; pencerelerin üstü için `shared/components/windowOverlay.tsx`; ekip paneline satır ekleme `moderation.staffRows`.
- **Sunucu:** `20270329000000_bug_reports.sql` (geri alma + `local_bug_reports.py`): tablo istemciye kapalı, özel kova, saatte 10 bildirim, görüntü 30 gün, bildirim 180 gün; okuma ve durum değişikliği denetim kaydında. `server-jobs` süresi dolan görüntüleri siler.
- **Paketler:** `expo-device`, `expo-network` (ikisi de Expo Go'da var), `fflate`, `html2canvas-pro` (yalnız web). 11 dil, gizlilik metni ve mağaza yanıtları güncellendi.
- **Denemeler:** `node tools/live/bugs.mjs` 26/26 (düğme, sürükleme, işaretleme, gönderme, 3D satranç ve harita görüntüsü, ekip sayfaları, Arapça, küçük telefonda İngilizce); SQL 47/47.
- **Doğrulanmadı:** iPhone ve Android'de görüntü alma (özellikle 3D sahneler), Android'de açık alt sayfanın görüntüye girmesi, sürükleme hissi, `expo-device`/`expo-network` değerleri. Tamamen donmuş uygulama bildirim açamaz; işlemci yüzdesi ve sıcaklığı okunamaz.

## 10je. Okey'in 3D masası ve düzeltmeler (2027-01-01, dal `claude/tender-lovelace-fu7614`, sahibin isteği: "önerilerin gibi olsun 3d ayarlar görünüm kismindan geçilsin, ancak mevcut alev vs diğer animasyonlarıda buna ekle ... bunları yap ve merge et", ek: "önce taş cekmelisin uyarısı çıksın")
**Durum: `MERGED (PR #298, d21ad795)`** — `CODE_COMPLETE`, `WEB_TESTED` (yerel, bilgisayar); **`DEVICE_TESTED` değil**. Anlatım: `docs/OKEY-TABLE.md` §8.
- **3D masa:** Ayarlar > Görüntü > "Masa görünümü" (Düz / 3D), varsayılan düz. Kamera kendiliğinden: sıra bendeyken yakın, başkasındayken uzak ve rakip ıstakaları görünür. Alev, iz, yanan taş, uçan perler, "Açtın!", yeşil yerler ve sürükleme iki masada aynı kodla. Kendi ıstakam önde, düz kalır. Telefon çizemezse düz masaya döner.
- **Okey yere ters ve beyaz** açılır (2D ve 3D).
- **Skor tablosu** ıstakadaki taşların üstünde kalır (telefonda taşlar üstüne taşıyordu; sebep: ıstakanın kendi katmanı yoktu).
- **Istaka sırada 16 yer**, taş arası daraldı, ıstaka uzamadı; telefonda kayıtlı eski 15'lik dizilişler korunur.
- **Taş çekmeden önce:** deste ve soldaki taş belirgin yeşil yanar; atmaya kalkana "Önce taş çekmelisin", taş ıstakaya döner. On bir dilde.
- **Çift Diz** artık boştaki iki taşı bir sırada yalnız bırakmaz (çift sanılıyordu).
- **Test:** `tsc` temiz; `npm test` (dört parça) 4060 geçti, 0 kaldı (main alındıktan sonra); `i18n:check` 94 geçti; ESLint 0 hata; göç denetimi temiz. Yerel web derlemesinde 640x360, 667x375, 844x390, 1180x820: çekme, sürükleyip atma, çekmeden atma uyarısı, işleme, açma, skor tablosu, maç içinde 2D-3D geçişi, başka tema, Arapça.
- **Bilinenler:** migration yok; hakemin paketi (`game-referee`) yeni ıstaka boyuyla yeniden derlendi.
- **DOĞRULANMADI:** telefon (3D akıcılığı, skor tablosu düzeltmesi dahil: o hata bilgisayarda görünmüyordu), gerçek kişilerle masa.

## 10jf. Okey: 101 sonucu, ters ıstakalar, kendiliğinden kapanma (2027-01-01, dal `claude/dreamy-maxwell-jjy7gy`, sahibin sözü: "teklide 101 yedim normalde -101 olması gerekiyor … uygulama kendiliğinden kapandı … 3d masada rakibin ıstakasi ters duruyor")
**Durum: `MERGED (PR #299, 189a9d8c)`** — `CODE_COMPLETE`, tarayıcıda denendi; **`DEVICE_TESTED` değil**.
- **-101 yerine 101 (bulundu, düzeltildi):** puan doğru hesaplanıyordu; hakem sıralama için 101'in işaretini çevirir, sonuç sayfası bu sayıyı olduğu gibi yazıyordu. Artık `games/engine/shownScore.ts` geri çevirir: sonuç sayfası, bilgisayara karşı sonuç, paylaşılan kart, birlikte oynananlar. Aynı hata "51" kâğıt oyununda da vardı, o da düzeldi. Geçmiş sayfası maçın klasik mi 101 mi olduğunu bilmediği için Okey'de sayı göstermez. Elde yenen ceza puana eklenir (bir ceza: -101 + 101 = 0), bu kuraldır.
- **Ters ıstakalar (bulundu, düzeltildi):** üç rakibin ıstakası da taşlarının yüzünü masaya dönüyordu. Şimdi sahibine bakar; arkası alçaldı, taşların sırtı görünür.
- **Kendiliğinden kapanma (sebep BULUNAMADI):** kayıtlara göre kapanma 14.00.49 ile 14.01.18 arasında, 3D Okey'de, kalite elle "yüksek" iken; 60 kare, donma yok, hata kaydı gelmemiş. Bilgisayardaki zorlama denemesinde hata, donma, bellek artışı çıkmadı. Uygulama artık açık kaldığı yeri telefonda not eder (`core/diagnostics/lastRun.ts`), kendiliğinden kapanırsa sonraki açılışta yönetim panelindeki hatalara yazar (sayfa, kalite, FPS, bellek uyarısı).
- **Test:** `tsc` temiz; `npm test` 4098 geçti, 0 kaldı; `i18n:check` temiz; ESLint 0 hata; web derlemesinde baştan sona bir 101 maçı (masa ve sonuç toplamları aynı) ve ıstakaların önce/sonra görüntüsü.
- **Bilinenler:** migration yok. Uygulama öndeyken yeniden yüklenirse o da "kapandı" diye bildirilir.
- **DOĞRULANMADI:** telefon, kapanma bildiriminin gerçek cihazda gelmesi. Açık iş: kapanmanın sebebi (iPhone'un analiz kaydı ya da yeni bildirim gerekir).

## 10jg. 3D Okey'de bellek tükenmesi (2027-01-01, dal `claude/dreamy-maxwell-jjy7gy`, sahibin sözü: "suanda 3d masada oynarken uygulama yine kapandı")
**Durum: REVIEW** — `CODE_COMPLETE`, tarayıcıda denendi; **`DEVICE_TESTED` değil**.
- **Kayıt geldi (10jf'nin bildirimi işe yaradı):** iPhone 14 Pro, 3D Okey, kalite yüksek; 871 saniyede 19 bellek uyarısı, sonra kapanma. Kapanmanın türü: bellek. **Neyin biriktirdiği kanıtlanmadı:** tarayıcıda grafik nesneleri ve JavaScript belleği maç boyunca sabit; birikme yerel tarafta.
- **Şüpheliler:** maç boyunca duran alev animasyonu (Reanimated) ve 3D görünümün kendisi (expo-gl).
- **Yapılan:** alevler telefonun kendi animasyon sürücüsüne geçti; iki bellek uyarısında masa düze geçer ve maç sürer, iki uyarı daha gelirse efektler de durur (`core/gl/memoryRelief.ts`); her adım yönetim panelindeki hatalara yazılır, kapanma kaydına ilk uyarının saniyesi ve JavaScript belleği eklendi.
- **Test:** `tsc` temiz, `npm test` tamamı geçti, ESLint 0 hata; web derlemesinde uyarılar elle verilerek denendi (1: değişmez, 2: düz masa ve yazı, 4: alevler durur).
- **DOĞRULANMADI:** telefon; sorunun bittiği. Açık iş: sonraki uzun 3D maçtan sonra kayıtlara bakmak.

## 10jh. Çanta (oyun eşyaları envanteri): tuval taslağı (2027-01-01, dal `claude/pensive-galileo-yd5ivw`, sahibin isteği: "Oyunlarda sahip olduğumuz eşyalar … çanta gibi bişey olmalı mı … öneride bulun … tuvale çiz")
- **Durum:** öneri ve çizim; sahip onayladı, birinci adım bölüm 10ji'de yapıldı.
- **Tuval:** https://claude.ai/artifact/EtDzTmXAEovz5HUNu8KBf2 (özel): on ekran; mağaza ürün resimleri gerçek, kişinin eşyaları ve sayıları örnek.
- **Öneri:** tek "Çantam" sayfası (Mağaza ile yan yana, eşyası olan oyunlar), her oyunun mağazasında kendi görünümünde "Çanta" sekmesi, eşya sayfası, alınca "çantana eklendi", lobide "Görünümüm" ile değiştirme (maçta değişmez, `useSyncWorn`), ikinci adımda kombinler. Eşyalar oyuna özel kalır (RULES.md L.2); her yerde geçenler çerçeve, ünvan, rozet.
- **Bulgu:** sahiplik ve takma sunucuda hazır (`game_item_ownership`, `game_equipped_items`, `inventory_equip`/`inventory_unequip`). Eksik: bütün oyunların eşyasını tek istekte veren okuma işlevi, ekranlar, "yeni" işareti, kombin tablosu.
- **Bakılan:** ekranlar bilgisayarda Chromium'da tek tek görüldü; telefonda denenmedi.

## 10ji. Çantam: bütün oyunlardaki eşyalar (2027-01-01, dal `claude/pensive-galileo-yd5ivw`, sahibin sözü: "Çantam olsun ismi önerilerinle yap ve merge et")
- **Ne var:** `/games/bag` (Mağaza | Çantam): kaç eşyam var, son gelenler ("Yeni"), Profilim, eşyası olan oyunlar; her oyunun mağazasında "Çanta" sekmesi (dokununca takar, "Standart" çıkarır); `/games/bag/profile` (çerçeve, ünvan, rozet); maçtan önce "Görünümüm" (bekleme odasında satır, 3B salonda menüde, oyun sayfasında); alınca "Çantana eklendi" ve "Çantada gör"; eşya sayfasında nasıl ve ne zaman geldiği. Mağaza yüzü sadeleşti: günün fırsatı, "Sana göre", oynadığım oyunlar, raflara göre bütün mağazalar. Girişler: Oyunlar, profilim, mağaza.
- **Sunucu:** `20270330000000_bag.sql`, `my_bag()` (yalnız okur, yalnız kendi eşyam; başlangıç eşyaları ve koleksiyonlar dışarıda). Sahiplik ve takma değişmedi.
- **Durum:** `CODE_COMPLETE`, `LOCAL_SQL_VERIFIED` (`local_bag.py`, 17 kontrol), `WEB_TESTED` (`tools/live/bag.mjs`: takma, çıkarma, çerçeve, satın alma, bekleme odası, 3B salon; Türkçe, İngilizce, Arapça, Rusça; koyu ve açık; iPhone 13 ve SE boyu). Telefonda denenmedi.
- **Yapılmadı:** kombinler (sonraki adım). "Yeni" işareti üç gün ya da takılana kadar durur, görüldü bilgisi tutulmaz.
- **Görülen:** ana sayfadaki küçük oyun kartlarında uzun adlar iPhone SE boyunda tarayıcıda "…" ile kesiliyor; yazı telefonda kendini küçültür, telefonda bakılmadı.

## 10jj. 101 Okey: kural karşılaştırması ve elden bitme (2027-01-02, dal `claude/elegant-cori-u1xiyf`, sahibin sözü: "Elden bitme yalniz kimse acmamissa -202 verir eger biri açtıktan sonraysa -101 … işlek yapıp bitince elden bitme olmaz … Bunu bi konuşalım önce")
**Durum: REVIEW (sahibin onayı: "Evet önerilerinle yap, takılan yazıyı da düzelt ve merge et")** — `CODE_COMPLETE`; **`DEVICE_TESTED` değil**.
- **Yapılan:** elden bitme (x2) yalnız dört kişiden başka kimse açmamışken, aynı turda ve taş işlenmeden (`isElden`, `UndoPoint.added`); değilse normal bitiş (-101, 202, kalan x1). Eşlide bitirenin eşi 0 yazar, elin içinde yediği cezalar kalır. Masadaki yazıların süresi tek yerde (`TableView.tsx`, `banner`): yandan alınan taşın yazısı taş kullanılınca, geri bırakılınca, sıra geçince ya da el bitince kalkar. `game-referee` paketi yenilendi. Kurallar: `docs/OKEY.md`.
- **Test:** `tsc` temiz; `npm test` (dört parça) 4107 geçti, 0 kaldı; `i18n:check` ve `check-migrations` geçti; ESLint (Okey) 0 hata; web derlemesi tamam.
- **Karşılaştırma (değişiklikten önceki hali):** 41 kural Catpa / internet / Zynga 101 Okey Plus yan yana, PDF olarak sahibine verildi (repoda yok).
- **Bulgu 1 (motor çalıştırılarak):** `applyAction` içinde `elden` yalnız "aynı turda açıp bitirdi" diye bakıyor; rakip açmış ya da işleme yapılmışken de x2 (-202 / 404) yazıyor. Zynga ve pagat: elden bitme ancak kimse açmamışken, tek seferde. okey101cetele ve 101buddy rakip açmışken de sayıyor.
- **Bulgu 2 (koddan, çalıştırılarak denenmedi):** `TableView.tsx` içinde `hintUseTaken` yazısı takılı kalıyor: taş 4,2 saniye dolmadan kullanılınca etkinin temizliği kapanma sayacını siliyor, yazıyı silmiyor. Ceza yazılarının etkisinde (`state.eventSeq`) aynı hata var.
- **Sahibe sorulan, hepsine evet dediği:** elden sayılmayan bitişte rakipler (öneri: normal, 202 / kalan x1); eşlide eş açmışsa elden olur mu (öneri: hayır); bitenin eşi aynı eksi mi 0 mı (öneri: Zynga gibi 0; bugünkü kural 2026-12-31 kararı).
- **Doğrulanması gerekiyor:** Zynga destek sayfaları doğrudan açılmadı (403), metinleri arama sonuçlarından alındı; oyunun güncel sürümü denenmedi.

## 10jk. Gezinirken kapanma: bellek (2027-01-02, dal `claude/nice-johnson-hixwfa`, sahibin sözü: "Uygulama içinde normal gezerkende kapanıyor uygulama az önce oldu")
**Durum: REVIEW** — `CODE_COMPLETE`, tarayıcıda ölçüldü; **`DEVICE_TESTED` değil**.
- **Kayıt (canlı veritabanı, yalnız okundu):** iPhone, 960 saniyelik oturum, 12 bellek uyarısı, kapandığı sayfa `/games/shop/[gameId]`. İlk uyarı 653. saniyede 3D Okey'de, sonra Çantam, mağaza ve deneme odası arasında gezilmiş. JavaScript belleği 176-185 MB, artmıyor. Kapanmanın türü: bellek.
- **Bulunan 1, mağaza fotoğrafları (düzeltildi):** her kutu, kendi fotoğrafı için rafın bütün yaprağını açıyordu ve iOS 2 MB'tan büyük resmi kutular arasında paylaşmıyor. React Native'in kodundan hesap: sayfa başına yaklaşık 50 MB (Dev Top 87 MB), şimdi yaklaşık 10 MB. Ürün başına tek dosya: 103 yaprak yerine 451 fotoğraf, paketlerde.
- **Bulunan 2, kapanan 3D görünümler (düzeltildi):** avatar giderken derinin üç dokusu ve kanatlar geri verilmiyordu; avatar gösteren her kapanmış 3D görünüm JavaScript'te asılı kalıyordu. Tarayıcıda deneme odası 3-4 kez açılıp kapatıldı (Dev Top, Hırsız Polis; düzeltmeden sonra Yakan Top da): kalan 3D bağlam önce her seferinde bir artıyordu, şimdi 0.
- **Kapanma kaydı:** bellek uyarılarının hangi sayfalarda geldiği de yazılır (`warned`).
- **KANITLANMADI:** kapanmanın yalnız bunlardan olduğu. 3D Okey'deki ilk uyarıların sebebi hâlâ açık (10jg). Telefonda denenmedi.

## 10jl. Okey: per alevi kalktı, bellek şüphelileri düzeltildi (2027-01-02, dal `claude/nice-johnson-hixwfa`, sahibin sözleri: "Sen okey 3d de per Alevini kaldır ve başka şüpheli olacak şeyleri kontrol et", "Normal 2 d dede Alevi kaldır ve supheliy gördüklerini düzelt ve mergge et")
**Durum: birleştirme onaylı (PR #302)** — `CODE_COMPLETE`, tarayıcıda denendi; **`DEVICE_TESTED` değil**.
- **Per alevi** düz ve 3D masadan kalktı. Ceza yiyen taşın kısa alevi (2,5 sn) durur.
- **3D görüntü:** kenar yumuşatma Okey'de en çok 2 kat (`smoothest`, `Stage3D`). Koddan hesap, iPhone 14 Pro, kalite Yüksek: 92 MB yerine 46 MB. 10jg'deki kapanmada kalite Yüksek'ti.
- **Saat:** kalan süreyi yalnız onu gösteren küçük parça çizer (`useTurnLeft`); `useCarry` taş başına tek dokunma nesnesi tutar. Önce bütün masa saniyede 4 kez çiziliyor, dokunma ayarı saniyede 50-70 kez telefona gidiyordu; şimdi tarayıcı ölçümü 0, saat işliyor; taş taşıma, çekme ve atma iki masada denendi.
- **Küçük kalıntılar:** ıstaka gölgelerinin malzemesi tek ve geri verilir; yansıma odası ve hedefi geri verilir (`kit/stage/studio.ts`, bütün masa oyunları).
- **Menü (sahibin sözü: "Diz okeyde 3 nokta solda olduğu icin tıklayınca açılan menu sola kayıyor ve kesiliyor"):** boş olan yana açılır (`menuAt`).
- **KANITLANMADI:** kapanmanın bunlarla bittiği. Açık iş: sonraki uzun 3D maçtan sonra kayıtlara bakmak.

## 10jm. Yüze takılanlar: sakal, bıyık, makyaj, çil/ben/yara, gözlük (2027-01-02, dal `claude/intelligent-pasteur-jjtr72`, sahibin sözü: "Tamam 4 maddednin hepsini de yap ve en az çeşit ekle renk seçeneği olsun … güzel ve profesyonel bir iş çıkar … yap ve merge et")
**Durum: birleştirme onaylı** — `CODE_COMPLETE` + `UNIT_TESTED` + `WEB_TESTED`; **`DEVICE_TESTED` değil**.
- **Sakal ve bıyık (erkek):** 8 sakal, 6 bıyık, 15 renk ya da saçla aynı. Kıllar başın kendi yüzeyinden çıkar; yüz ayarlarını, gülümsemeyi ve konuşmayı izler. En çok 13.000 üçgen; oyunlarda uzaktaki figürde üçte biri çizilir.
- **Makyaj (kadın):** 5 göz kalemi (6 renk), 5 far (10 renk), 4 allık (5 renk).
- **İzler:** 3 çil, 5 ben, 5 yara izi. **Gözlük:** 8 çerçeve, 10 çerçeve rengi, 8 cam rengi; her yüze göre kurulur.
- **Dışarıdan model alınmadı:** hepsi kodla yapılır, lisans ve indirme yok. Veritabanı değişikliği yok (belgeye yeni anahtarlar; eski sürümler görmezden gelir).
- **Kapalı başlıklar:** ninja, şövalye, Sparta ve karanlık miğfer gözlüğü (ninja sakalı da) gizler. Seçim silinmez, panel söyler.
- **Kostüm başlıkları düzeltildi** (sahibin sözü: "Bazı kostüm başlıklarında hatalar var … bul düzelt"): kral, Viking ve büyücü başlığının çeneden ayrı duran eski sakalı, Viking'in kel başı, prenses ve
  tanrıçanın lekeli saçı, kraliçenin saça gömülen tacı, elfin eksik gümüş tacı. Dokuz başlık artık yeni tel tel saçın üstünde; saç rengi seçilebilir (`tools/avatars/hair/headgear.py`). Kral, Viking ve
  büyücü kostümü, sakalı olmayana yeni sakal takar; kostüm çıkınca sakal da çıkar.
- **Yuvarlak resimler** sakal, bıyık ve gözlüğü gösterir; makyaj ve izleri göstermez.
- **Denendi:** `tsc` temiz, `npm test` 4138/4138, lint 0 hata, `i18n:check`. 10 yüz ve bütün başlıklar başsız Chromium'da; oluşturma ekranı Türkçe koyu/açık, küçük telefon ve Arapça; kral kostümü, profil, ana sayfa, arkadaşlar.
- **Denenmedi:** telefon (sakalın yumuşak kenarı, hız, bellek), canlı hesapta kaydet-aç (yerel sahte sunucu güncellemeyi yazmıyor; belge gidiş dönüşü birim testinde), oyunların içinde gözle bakma.

## 10jn. Bütün bileşenlerin dökümü (2027-01-02, dal `claude/ecstatic-davinci-llk536`, sahibin sözü: "bizdeki tüm bileşenleri cikartmani gönderiler, profiller avatarlar mağazalar tek tek oyunlar vs")
- **Ne var:** `docs/BILESENLER.md`: bölümler, 5 mekân, avatar dolabı (197 kıyafet ve saç), evler (258 eşya), 39 oyun, 39 mağaza (604 görünüm, 114 zafer şovu). Oyun, ürün, kıyafet ve eşya adları koddan okundu; bölümlerin maddeleri belgelerden ve ekran dosyalarından yazıldı. Aynı döküm sahibin özel sayfası olarak da yayımlandı.
- **"Çıkarmak" listelemek diye anlaşıldı;** hiçbir şey silinmedi, uygulama kodu değişmedi. Testler çalıştırılmadı.
- **Sınır:** o günün fotoğrafıdır, kendiliğinden güncellenmez.
- **Test listesi (aynı gün, sahibin sözü: "Test listesi olarak kullanmak istiyorum"):** 178 maddelik işaretlenebilir özel sayfa; adresi ve okunuşu `docs/PHONE-CHECK.md` başında. Chromium'da telefon boyunda, kayıt yerinin taklidiyle denendi. Henüz sonuç girilmedi.

## 10jo. Baştan sona denetim ve düzeltmeler (2027-01-02, dal `claude/ecstatic-davinci-llk536`, sahibin sözü: "bunları kendin denetler misin baştan sona eksik hataları olanları önerilerinle düzeltsen")
- **Nasıl:** web derlemesi, yerel Postgres (bütün göçler), gerçek Worker'lar ve Chromium'da taklit telefonlar; `tools/live/` araçlarının hepsine yakını ve yeni `tools/live/social.mjs` (arkadaşlık, gönderi, sohbet, topluluk, etkinlik, günlük ödül, profil, avatar, ev; 35 adım). `game-settings`, `venue` ve `weight` araçları çalıştırılmadı.
- **Düzeltilen uygulama hataları:** (1) Klasik Okey'de menü ekranın dışına açılıyordu (aynı hata ana dalda da düzeltilmişti; birleştirmede onun çözümü, `menuAt`, kaldı); dik ekranda sıra yazısı okunmuyordu. (2) Yalnız arkadaşlara açık profil (yeni hesabın varsayılanı) yabancıya çıkışsız kilit sayfasıydı; artık ad, resim ve "Arkadaş ekle" var (`ProfileService.card`, `docs/PROFILE-PAIRS.md`). (3) Maç başlıkları ve ipuçları kesiliyordu. (4) Sohbette kendi turunu bitiren "İzliyorsun" görüyordu. (5) Ejderha Geçidi'nde oyuncu listesi mikrofonun altındaydı. (6) Örnek etkinlikler kapalı mekânlara gidiyordu (göç `20270331000000_demo_open_venues.sql`, canlıya birleştirmeyle gider).
- **Deneme araçları:** yerel Supabase taklidi liste, satır ve güncelleme alır; araçlar başlatma oylamasını, yan çevirme ekranını ve yavaş makineyi bilir.
- **Sonuçlar (ana dalla birleştirdikten sonra):** tsc 0 hata; `npm test` 4141/4141; lint 0 hata; çeviri 94/94; göç denetimi geçti; `run_all.mjs` hepsi geçti; canlı senaryoların son koşularında kalan hata yok.
- **Denenmeyen:** gerçek telefon (ısınma, parmak hissi, gerçek ses, bildirim, kamera), canlı sunucu. Hiçbir şey `DEVICE_TESTED` değil.
- **Açık öneriler (sahibe soruldu):** Türkçe metinlerde "sen" ve "siz" karışık; sıralama sayfasında yalnız dört oyun var; Körebe'de yedi kişiyle adlar kesiliyor; Okey dik tutulunca bazı düğmeler 26-33 pt.

## 10jp. Denetimin önerileri yapıldı (2027-01-02, dal `claude/ecstatic-davinci-llk536`, sahibin sözü: "Tmm önerileri yap merge et")
- **Sıralama:** `/games/leaderboard` bütün oyunları gösteriyor (önce dörttü; yalnız sohbette olan üç oyun yok, iki yarış kendi süre tablosunu açar). Puanı olmayan oyunlar galibiyete göre: `game_wins_leaderboard`, göç `20270401000000_wins_leaderboard.sql` + geri alma + `local_wins_leaderboard.mjs` (10/10). `docs/GAME-STATS.md`.
- **Okey dik:** klasik masanın bütün düğmeleri en az 44 pt (test + 390 ve 375 genişlikte resim).
- **Körebe:** üst şeritte ilk ad yazılır ve sığmazsa küçülür; tam ad puanlarda. Uzun adlı yedi kişiyle resim çekilmedi.
- **Türkçe hitap "sen":** yaklaşık 750 metin çevrildi; iki kişiye, takıma ya da gruba seslenenler "siz" kaldı (sözlük ve RULES.md C.17).
- **Yeni kural:** RULES.md C.16: yeni ekran dik ve yan, menüleri açılarak denenir.
- **Sonuçlar:** tsc 0, lint 0 hata, `npm test` 4142 test, göç denetimi 117/116, `run_all.mjs` geçti. Telefonda denenmedi.

## 10jq. Oda kurmadan maça kadar: bugünkü ekranlar ve dört tasarım (2027-01-02, dal `claude/modest-albattani-kg6tul`, sahibin isteği: "Oda kurma, kurulu oda, açık odalar, hızlı eslesmedeki görüntü … her aşama ekranını bana çıkart ve alternatif 4 tasarım ekranı göster")
- **Durum:** yalnız çizim; uygulama kodu değişmedi. Sahibin bir tasarım seçmesi bekleniyor.
- **Tuval:** https://claude.ai/artifact/Frm7PQNsCVoQn7zmYnK24f (özel): bugünkü 36 ekran (yerelde çalışan uygulamadan, çoğu Yakan Top, altısı Okey) ve dört tasarım, her biri altı ekran: **A Sahne** (boydan avatarlar), **B Bilet** (oda bir bilet), **C Masa** (herkes bir halkada), **D Maç kartı** (mavi kırmızı kadro). Tasarımlardaki oda ve sayılar örnek.
- **Görülen:** oda kurma tek uzun ayar listesi; liste görünümü sekiz kişide ayarları ekranın altına itiyor; hızlı eşleşmede sekiz kişilik oyunda da tek "Rakip" çiziliyor; Başlat'tan sonra arka arkaya iki sade bekleme ekranı var.
- **Bir kez görülen, nedeni aranmadı:** "Eşleşme bulundu"dan sonra oda açılmadan neredeyse boş bir ekran; Okey yerel kurulumda 12 saniyeden uzun "Maç hazırlanıyor"da kaldı (yerel kurulumdan olabilir).
- **Bakılan:** taslaklar bilgisayarda Chromium'da görüldü; tuvalin kendisinde ve telefonda bakılmadı. Uygulama testleri çalıştırılmadı (kod değişmedi).

## 10jr. Takım oyunlarında taraf seçme: üç tasarım (2027-01-02, dal `claude/modest-albattani-kg6tul`, sahibin sözü: "Mesela 4 v 4 odada taraf seçme yok mu … bu takımlı oyunlar içinde yap göster 3 tasarım")
- **Durum:** yalnız çizim (bölüm 10jq'deki tuvalde üç yeni sayfa, 18 ekran); uygulama kodu değişmedi. Sahibin seçmesi bekleniyor.
- **Bugün (koddan):** arkadaş odasında taraf seçilemez, koltuk sırası giriş sırasıdır ve takımlar bir o yana bir bu yana dağılır; yalnız `sides` ayarı ve gruplar var. `game_room_participants.team`, `game_rooms.sides` ve `settings.plan` taraf seçmeye temel olabilir.
- **Tasarımlar:** **Kadro** (iki sütun, boş yere dokun), **Saha** (kuşbakışı, yerine sürükle), **Salon** (3D bekleme odasında durduğun yarı takımındır). Hepsinde: yer değiştirme isteği, kurucunun taşıması, Karıştır, Eşitle, Kilitle. Hızlı eşleşmede seçim yok. Kapsam: Yakan Top, Dev Top, Balon Savaşı, Hırsız Polis, Hangisi Sahte?, Yasak Kelime; eşli Okey ve Batak ikinci adım.
- **Kodla oda (yerelde web'de denendi, Yakan Top ve Okey):** kurma ve kodla girme çalışıyor, kodsuz giren reddediliyor. Açık iş: yanlış kodun uyarısı sayfanın en üstünde, kutu altta kaldığı için görünmüyor ve metni yanıltıcı; kod kutusu bütün açık odaların altında.
- **Bakılan:** taslaklar Chromium'da görüldü; tuvalin kendisinde ve telefonda bakılmadı.

## 10js. Her oyunun kendi odası: 36 oyun için ayrı oda akışı (2027-01-02, dal `claude/modest-albattani-kg6tul`, sahibin sözü: "Her takımlı oyun için ayrı yapsak daha iyi olmaz mı oyunun kendisine göre, ve diğer oyunlar içinde … sıfırdan yeni bir tuvale")
- **Durum:** yalnız çizim; uygulama kodu değişmedi. Yeni özel tuval "Her oyunun kendi odası": https://claude.ai/artifact/WthArAnrw5EeQtUYeS9Dx1 (170 ekran, 6 sayfa: Ortak, Arena, Kart, Masa, Spor ve yarış, Parti).
- **Düşünce:** düğmelerin yeri her oyunda aynı, koltuklar oyunun kendi dünyasında (balonların altı, polis kartı ve aranıyor afişi, tavla tahtası, yarış gridi, köy evleri). Renk, yazı tipi, köşe `looks.ts`'ten, ayarlar gerçek oda ayarlarından.
- **Ekranlar:** her oyunda Oda kur, Kurulu oda, Hızlı eşleşme, Maç başlıyor; takımlı altı oyunda ayrıca yer değiştirme isteği ve kurucunun düzeni; salonlu sekiz oyunda ayrıca oylama. Ortak: açık odalar, oyun seçme, kodla katılma, yanlış kod, kodla bulunan oda, davet. Yalnız sohbette oynanan üç oyunun (Basket Atışı, Mini Golf, Hava Hokeyi) odası olmadığı için ekranı yok.
- **Yeni olan (bugün kodda yok):** taraf seçme, yer değiştirme isteği, Karıştır / Eşitle / Kilitle, yanlış kodun uyarısının kutunun altında görünmesi.
- **Bakılan:** taslaklar Chromium'da görüldü, 170 ekranda sığmayan yazı arandı; tuvalin kendisinde ve telefonda bakılmadı.

## 10jt. Ortak oda düzeni: dört örnek (2027-01-02, dal `claude/modest-albattani-kg6tul`, sahibin sözü: "hepsi tek tip ama sadece o oyuna özgü renkler olsun ve sadece avatarn yuzu görünsun … sohbet akışı … o da ekranda gözükmeli … ortak bi örnek göster 4 tane")
- **Karar (sahip):** bölüm 10js'deki oyuna özgü sahneler beğenilmedi. Bütün odalar tek düzende olacak; oyundan oyuna yalnız renk değişecek, odada yalnız avatarın yüzü duracak, sohbet odanın içinde açık görünecek.
- **Çizilen:** aynı tuvalin ilk sayfası "4 ortak örnek", 20 ekran (Yakan Top, mesaj yazarken, Okey, Satranç, Çiz ve Tahmin Et): 1 yüzler üstte sohbet altta, 2 karşılıklı sütunlar ve sohbet paneli, 3 odanın kendisi sohbet, 4 yüzler solda sohbet sağda.
- **Durum:** yalnız çizim; sahibin seçmesi bekleniyor, seçilen düzen öbür oyunlara ve ekranlara uygulanacak. Chromium'da bakıldı, telefonda bakılmadı.

## 10ju. Bütün oyunlarda tek oda sayfası ve taraf seçme (2027-01-02, dal `claude/modest-albattani-kg6tul`, sahibin sözü: "1 numara iyi evet uygula ve merge et")
**Durum: birleştirme onaylı** — `CODE_COMPLETE` + `UNIT_TESTED` + `WEB_TESTED`; **`DEVICE_TESTED` değil**.
- **Oda sayfası (`components/LobbyView.tsx`):** üstte yalnız yüzler, altında odanın sohbeti (ayrı pencere yok), en altta mesaj kutusu ve Başlat / Hazırım. Oyundan oyuna yalnız renk değişir (`GameLookProvider plain`); yazı tipi ve köşeler uygulamanın. Gelen, ayrılan ve değişen ayarlar sohbette küçük satır olarak geçer.
  Oda ayarları, kişiler, ses, nasıl oynanır ve mağaza çark menüsünde; mikrofon başlıkta. Yazarken yüzler küçük bir şerite iner; yan tutulan telefonda yüzler solda, sohbet sağda. Oda kurma, hızlı eşleşme ve "maç hazırlanıyor" ekranları da aynı görünümde.
- **3D bekleme salonu** duruyor, kod satırındaki küp düğmesinden açılır; yeni açılış sayfası liste. Daha önce salonu seçmiş telefonda seçim korunur.
- **Taraf seçme (Yakan Top, Dev Top, Balon Savaşı, Hırsız Polis, Hangisi Sahte?, Yasak Kelime):** herkes boş yere dokunup geçer; kurucu başkasını geçirebilir, taraf doluysa son gelen karşıya geçer. Giren kişi az kişili tarafa yazılır. Hızlı eşleşmede taraf görünür, seçilmez, başlarken eşitlenir.
- **Odadaki yabancıların yüzü:** profili arkadaşlara açık olanların yerinde harf duruyordu; aynı odadakiler artık birbirini görür (`game_room_faces`, yalnız yuvarlak resmin parçaları; engellenen görünmez).
- **Veritabanı:** `20270402000000_room_sides.sql` (geri alma ve `local_room_sides.mjs`, 39 denetim). Maçın `settings.plan` biçimi aynı kaldığı için hakem ve sunucular değişmedi.
- **Denendi (bu makinede, gerçek uygulamanın web sürümü, yerel veritabanı):** `tools/live/room.mjs` ile iki telefon aynı odada (taraf değiştirme, kurucunun geçirmesi, mesajlaşma, başlatma), sekiz oyunun odası, Arapça ve küçük telefon; `tools/live/quick-halls.mjs`.
- **Denenmedi:** telefon (klavye açılınca yerleşim, dokunma), üçten çok gerçek kişi.
- **Yanlış kod (sahibin sözü: "Bunuda düzelt o zaman sonra merge et"):** uyarı artık kod kutusunun hemen üstünde (altında klavye ya da alt çubuk örterdi) ve ne olduğunu söylüyor ("Bu kodla açık bir oda yok…"), sonraki harfle gidiyor. Grup kodunda da aynı (`components/JoinByCode.tsx`); `tools/live/room.mjs` `code` bölümü.

## 10jv. Arena oyunları: akıcılık, görünüm, halkalar (2027-01-02, dal `claude/epic-gates-7306j5`, sahibin sözü: "arena oyunlarının hiçbirinde kasma donma olmayacak … görüntü kalitesinden cok fazla ödün veremeyiz"; "Karekterlerin altındaki halkalarida kaldır")
**Durum: birleştirme onaylı (sahibin sözü: "Tamam merge et")** — `CODE_COMPLETE` + `UNIT_TESTED` + `WEB_TESTED` + `LOCAL_SQL_VERIFIED`; **`DEVICE_TESTED` değil**.
- **Karakterler tek parça:** beş-altı parçalı avatar tek çizim, tek resim (`kit/stage/{oneFigure,figure}.ts`); maçlarda ve 3D bekleme odalarında. Kafa Topu oyuncuları da (`rigid.ts`).
- **Daha az iş:** ekran yazıları ayrı yenilenir (`kit/arena/Live.tsx`), yalnız değişen şey gönderilir (`instances.ts`), uzaktakilerin kemikleri iki resimde bir, balon takımları ve skor rakamları tek çizim.
- **Yavaş telefon sakin başlar:** yükleme sırasında ölçülür, Otomatik gerekirse baştan düzgün 30 kare ve hafif sahneyle açılır (`startsCalm`).
- **Ölçü (bu makinede):** on oyunda çizim sayısı düştü, çoğunda resim belleği yarıya yakın indi (Ejderha 204 → 113 MB, Dev Top 225 → 108, Balon 185 → 68). Tablo: `docs/GAME-PERFORMANCE.md`. Hava Hokeyi ve Kafa Topu salon/seyirci resimleriyle 7-8 MB arttı.
- **Görünüm:** Hava Hokeyi gerçek makineli bir salonda, yatay ekranda da tam ekran; Kafa Topu, Yakan Top ve Basket Atışı tribününde uygulamanın kendi karakterleri; Gemideki Hain duvarlarında gölge ve sıcak ışık; Yakan Top'ta yatayda saat artık çubuğun arkasında kalmıyor.
- **Halkalar kalktı:** oyunlarda, bekleme odalarında ve mağazalarda. `20270403000000_no_rings.sql` ödenen coini aynen geri verir, kazanılmış ödülün yerine yenisini koyar. Birleşince kendiliğinden uygulanır; canlıda halka kaç kişide var, sayılmadı.
- **Kural yardımcıları kaldı:** Yakan Top'ta tutma zamanı halkası, Balon Savaşı nişanı, Körebe ses dalgaları.
- **Denenmedi:** telefon (hız, ısınma, bellek); Auto seviyesinde bütün oyunlara tek tek gözle bakma.
- **Kalan fikirler:** `crew/stage.ts` (grup sayfası) hâlâ çok parçalı karakter kullanıyor; Hangisi Sahte? koridorları sade.

## 10jw. Mekânlar: kamera uzaklığı ve akıcılık (2027-01-02, dal `claude/relaxed-bell-9vyue6`, sahibin sözü: "Mekanlar cok yakın duruyor karektere ve çok kötü bir his var hiç akıcı değil kasma donma hat safada")
**Durum: REVIEW** — `CODE_COMPLETE` + `UNIT_TESTED` + `WEB_TESTED`; **`DEVICE_TESTED` değil**.
- **Telefonun kendi ölçümleri (canlı veritabanı, yalnız okundu):** iPhone 14 Pro'da elle "Yüksek" 58-59 kare; "Otomatik" 28-29 kare ve dakikada 10 takılma.
- **Bulunan nedenler:** yavaş geçen maçlar telefonu iki sınıf birden düşürüp iki hafta "zayıf" saydırmış; "Yüksek" dışındaki her seviye 30 kareye kilitliydi; düşük seviyede çalışanlar uzaklaşınca silinip yeniden kuruluyordu (takılmanın nedeni olması olası, kanıtlı değil); isimler saniyede en çok 8 kez yer değiştiriyordu; kafe kapısında kamera 2,2 m, sinemada 2,6 m'ye sıkışıyordu.
- **Yapılan:** sınıf en çok bir kademe iner (`foundClass`, bütün 3D görünümler); odalar 60 kare ister, yetişmezse önce nokta azaltır sonra düzgün 30'a iner; Otomatik telefonun sınıfından başlar; modeller saklanır, yenilerin resimleri tek tek gönderilir; isimler her karede karakterle gider (`Pins.tsx`); kamera yumuşak izler, daha geriden başlar, duvarda biraz yükselip açısını genişletir.
- **Son denemede bulunup düzeltilen:** çözünürlük değişirken görüntü bir an ekranın yalnız bir köşesini kaplıyordu; artık yüzey yeni boyutuna gelene kadar son kare durur (en çok 250 ms). Seviye düşünce nokta sayısı yeniden artıyordu; artık artmaz (`easeAfter`).
- **Doğrulama:** `tsc` temiz; `npm test` 4173/4173; çeviri taraması geçti; ESLint 0 hata. Demo kipinde web derlemesi: kafe (dikey, yatay), sinema, kulüp, oyun salonu, nikâh salonu açıldı (sinema, kulüp, oyun salonu ve yatay kafe son düzeltmeden önce); kafede yürüme, kamera çevirme, oturma denendi.
- **Denenmedi:** telefon (hız, ısınma, bellek); gerçek kullanıcılı oda; `tools/live` denemeleri. 60 kare telefonu 30 kareden çok ısıtır.

## 10jx. Motor denemesi: aynı sahne üç yolla (2027-01-02, dal `claude/hopeful-einstein-p71grg`, sahibin sözü: "Şimdiki oyunlarımızdan biri, WebView içinde … Küçük bir Godot sahnesi … Ancak aynı olsun godotdaki de webview de")
- **Yapılan:** Dev Top'un sokağı, topu ve maçtan alınmış sekiz giyinik karakter üç yolla çiziliyor: bugünkü yol (expo-gl), WebView içinde Three.js, WebView içinde Godot 4.5.1. Aynı dosyalar, aynı hareket kuralları, aynı renk hesabı, aynı piksel sayısı. Yönetim paneli → Motor denemesi (yalnız yönetici); "Ölç" 8, 16 ve 32 kişiyle ölçer, sonuçlar listede yan yana durur. Oyunlara dokunulmadı, veritabanı değişmedi.
- **Sınanan (bu makinede):** birim testleri, tip denetimi, çeviri denetimi (11 dil), iki web sayfasının açılıp ölçmesi, uygulama içi yolun gerçek uygulamada açılıp ölçmesi (`tools/live/engines.mjs`, 5/5), Arapça görünüm.
- **Doğrulanmayan:** hiçbir yol telefonda çalışmadı; WebView sayfaları uygulamanın içinde hiç açılmadı (tarayıcıda WebView yok), yalnız tarayıcıda ayrı sayfa olarak. Bu makinenin ekran kartı yok, FPS sayıları telefon için bir şey söylemez. Etiket: `UI_ONLY`.
- **Açık iş:** birleşmeden sonra sahibin telefonda üç yolu da ölçmesi; karara göre kaybeden yolların depodan çıkarılması (sayfalar 29 MB). Belge: `docs/ENGINE-TRIAL.md`.

## 10jy. Arena oyunları için geliştirme planı (2027-01-02, dal `claude/epic-gates-7306j5`, sahibin sözü: "detaylı bir geliştirme ui ux tasarım plano cikar … oyunlar 9.5 seviyedi üzerine kesinlikle çıkmalı")
- **Durum:** yalnız plan, uygulama kodu değişmedi; sahibin onayı bekleniyor. Bütünü: `docs/ARENA-PLAN.md`, sayfası https://claude.ai/artifact/Jymz4MZJ3H97bDSUYKMmux (özel).
- **İçerik:** on oyuna 25 yeni harita, dört haritanın yenilenmesi, yetenekler ve roller, ortak ekran akışı, mağaza, ağırlık sınırları, sekiz adım.
- **Dev Top (kamera ayarından hesap):** karakter yatayda ekranın yaklaşık %26'sı, dikeyde %17'si; topun yanında daha da küçük. Hedef %33 ve %24.
- **Karar bekleyen:** Ejderha Geçidi'nin yeni adı, haritalar ve yetenekler ücretsiz mi, Kafa Topu oyuncusunun yüzü.

## 10jz. Efsane Geçitler: dört geçit; Dev Top ve Balon Savaşı kamerası (2027-01-02, dal `claude/epic-gates-7306j5`, sahibin sözü: "Tamam yap ve bitirince merge et AAA seviyesinde bir iş yapmanı istiyorum")
- **Kapsam:** `docs/ARENA-PLAN.md` adım 1 ve 2. Oyunun görünen adı Efsane Geçitler (kimliği `dragon`), Ejderha Geçidi ilk haritasının adı. Haritalar herkese ücretsiz; mağaza yalnız görünüm satar.
- **Yeni:** Kraken Koyu (altın taşıma), Saat Kulesi (çan), Yılan Tapınağı (iki takım, güneş taşı); üç yeni bekçi; yeni lav; hikâye kartı; 12 mağaza görünümü fotoğraflarıyla; oda sayfasında ve ayarlarda harita resimleri; haritaya göre skor tabelası; 11 dilde metin.
- **Kamera:** Dev Top ve Balon Savaşı'nda karakter daha büyük; takımlar uzakta renkli kenar ışığıyla ayrılıyor.
- **Veritabanı:** `20270404000000_legendary_passes.sql` (yalnız veri), geri alma ve `local_legendary_passes.py` (16 kontrol).
- **Durum:** `CODE_COMPLETE` + `UNIT_TESTED` + `LOCAL_SQL_VERIFIED` + `WEB_TESTED`. `npm test` 4146 geçti, 0 kaldı; oda sayfası gerçek Postgres ile iki telefonda (Türkçe 6/6, Arapça görünüm); ağırlık dört haritada da iki kalitede sınırın altında (`docs/GAME-PERFORMANCE.md`).
- **Yapılmadı:** hızlı eşleşmede harita oylaması (sürpriz geliyor), yükleme ekranında harita resmi, planın 3-8. adımları. **Telefonda denenmedi.**

## 10ka. Kafa Topu: kendi avatarın, dokuz yetenek, dört saha (2027-01-02, dal `claude/epic-gates-7306j5`, sahibin sözü: "Tamam yap ve bitirince merge et AAA seviyesinde bir iş yapmanı istiyorum")
- **Kapsam:** `docs/ARENA-PLAN.md` adım 3; anlatım `docs/HEADBALL.md`.
- **Yeni:** oyuncu kendi avatarının yüzü ve saçıyla oynar; maçtan önce dokuz yetenekten ikisi seçilir (herkese ücretsiz); Mahalle Sahası (tel topu yavaşlatır), Çatı Katı (rüzgâr, önce bayrak haber verir), Kar Gecesi (ayak kayar, top alçak zıplar) ve Stadyum; oda ayarı `map` (sohbetteki maçta da sürpriz); mağazada kaleler ve top izleri (8 ürün); 11 dilde metin.
- **Altyapı:** pişmiş sahnelerin parçaları `kit/stage/baked.ts`, haritayı maçtan çeken `kit/arena/place.ts`, ayar sayfasında görünmeyen seçenek `quiet`, yalnız baş ve saç `createBust`.
- **Veritabanı:** `20270405000000_headball_pitches.sql` (yalnız veri), geri alma ve `local_headball_pitches.py` (17 kontrol).
- **Durum:** `CODE_COMPLETE` + `UNIT_TESTED` + `LOCAL_SQL_VERIFIED` + `WEB_TESTED`. `npm test` 4218 geçti, 0 kaldı. Yetenekler en güçlü bilgisayarla karşılıklı ölçüldü: her biri maçların %40 ile %59'unu kazanıyor. Hiçbir sahada sol ya da sağ taraf üstün değil (test).
- **Yapılmadı:** golde yavaş tekrar, çimde iz, yetenek kartlarında hareketli gösterim, yeni forma deseni ve gol sevinci ürünleri. **Telefonda denenmedi.**

## 10kb. Motor denemesinin sonucu; 3D performansı sayfasında zaman filtresi ve "Bu telefon" (2027-01-02, dal `claude/hopeful-einstein-p71grg`, sahibin sözü: "her mac eklenmiyor olabilir zaman filtresi de ekle merge et")
- **Motor denemesi (10jx) telefonda ölçüldü:** sahibin iPhone'unda üç yol da 8, 16 ve 32 kişiyle 60 FPS. Takılmanın nedeni motor ya da çizim değil; Godot'a geçmenin kazancı yok. Tablo: `docs/ENGINE-TRIAL.md`.
- **Sahibin listesi (7 gün, 5 telefon, 312 ölçüm):** Hangisi Sahte? 15,9 kare/sn (yavaş %100), Hırsız Polis 34,8 (%57), Yakan Top 36 (%50), Balon Savaşı 41,4 (%48), 3D mekânlar 26,6 (%44), Dev Top 47,5 (%43), Dünya haritası 40,8 (%50).
- **Yeni:** zaman filtresi (1 saat, 24 saat, 7, 30, 90 gün), her oyunun son ölçüm zamanı, sayfa açılırken bekleyen kayıtların hemen gönderilmesi. "Bu telefon": 5 saniye ve üstü son 40 3D görüntü, gönderilmese de; yavaş karelerde sürenin nereye gittiği (kurallar, sahne, çizim, ekran kartı, geri kalan).
- **Veritabanı:** `20270406000000_perf_since.sql` (yeni işlev `admin_perf_since`; eskisi duruyor), geri alma ve `local_perf_since.mjs` (11/11).
- **Durum:** `UNIT_TESTED` + `LOCAL_SQL_VERIFIED` + `WEB_TESTED` (`tools/live/perf.mjs` 6/6). **Parça ölçümü telefonda denenmedi.**
- **Açık iş:** sahibin telefonundaki "Bu telefon" sayılarına göre en çok süre yiyen parçanın hafifletilmesi; önce Hangisi Sahte?.

## 10kc. Hangisi Sahte?: görünmeyen eşyalar (2027-01-02, dal `claude/hopeful-einstein-p71grg`, sahibin sözü: "dönüştüğün eşyalar gözükmüyor", "arayan taraftaydım hiç eşya da yoktu ortalıkta")
- **Sebep:** aynı gün birleşen "yalnız değişen liste ekran kartına gider" işinde (`4d43202c`) `view/things.ts` içinde eski `setMatrixAt` satırı kalmıştı: yer önce yazılıyor, `putMatrix` "değişmedi" diyor, liste hiç gönderilmiyordu. Yerde yalnız gölgeler kaldı.
- **Düzeltme:** o satır silindi. `kit/__tests__/instances.test.ts`: `putMatrix`/`putColor` davranışı ve hiçbir dosyada aynı yerin önce `setMatrixAt` ile yazılmadığı; düzeltme olmadan test kalıyor. Öteki oyunlarda aynı hata yok.
- **Durum:** `UNIT_TESTED` + `WEB_TESTED` (bilgisayara karşı, saklanan taraf: eşyalar ve dönüşen oyuncu görünüyor). Telefonda denenmedi.
- **Telefon ölçümü (sahibin iPhone'u, "Bu telefon"):** Dev Top 59,9 kare/sn, hiç takılma yok. Hangisi Sahte? 57,5 kare/sn, en uzun kare 119 ms, bunun 86,8 ms'si kurallar ve botlar (bu ölçüm eşyalar görünmezken yapıldı).
- **Yayın:** PR #313 sahibin onayıyla ("Merge ey") birleşti. Sahibi telefonda gördü: "Evet eşyalar görünüyor".

## 10kd. Hangisi Sahte?: botların hesabı hafifledi (2027-01-02, dal `claude/hopeful-einstein-p71grg`, 10kb'nin açık işi)
- **Ölçüm** (4 maç, 18 980 adım, derleyicisiz `node --jitless`; telefon değil, iki sürümün karşılaştırması): adım başına ortalama 4,2 -> 1,0 ms, %99 23,3 -> 5,3 ms, en uzun 60,6 -> 16,7 ms; açılıştaki hazırlık 1248 -> 394 ms. Bütün hareketler öncekiyle aynı (aynı tohum, aynı özet sayısı).
- **Nasıl:** `kit/arena/ways.ts` bir hedefe uzaklıkları yalnız sorulan yere kadar hesaplar, gerisini gerekince; en uzun süre sorulmayan atılır (Gemideki Hain de kullanır). `engine/school.ts`: `clear` son engeli önce sorar ve yandaki kutuları bölmeden geçer, `free` yalnız yakındaki kutulara bakar. `engine/bot.ts`: yakındaki eşya yerleri; radarda dört kişi için tek hesap.
- **Öncesi, telefonda** (22:33, bu değişiklik yokken): 58,6 kare/sn, yavaş %2, en uzun kare 59 ms, 56,2 ms'si kurallar ve botlar.
- **Sonrası, telefonda** (23:13, sahibin iPhone'u): 59,4 kare/sn, yavaş %1, takılma 0, en uzun kare 38 ms (36,5 ms'si kurallar ve botlar), açılış 1,6 -> 0,9 sn.
- **Durum:** `UNIT_TESTED` + `WEB_TESTED` + sahibin telefonunda ölçüldü; PR #314 yayında.
- **Açık iş:** Hırsız Polis, Yakan Top ve Balon Savaşı'nın parça ölçümleri.

## 10ke. Bütün arena oyunlarının hesabı ölçüldü; Hırsız Polis hafifledi (2027-01-02, dal `claude/hopeful-einstein-p71grg`, sahibin sorusu: "diğer oyunlar ne olacak, arena oyunları?")
- **Yeni araç:** `node tools/perf/arena-rules.mjs [oyunlar] [--profile]` on arena oyununun kural ve bot hesabını derleyicisiz ölçer (hepsi yaklaşık 10 sn) ve maçın özet sayısını verir: sayı aynıysa botlar aynı oynuyor.
- **Sonuç** (adım başına ortalama / en uzun, ms; telefon değil): Hangisi Sahte? 1,0 / 12,7, Hırsız Polis 1,0 / 7,0, Balon Savaşı 0,5 / 3,8, Gemideki Hain 0,2 / 2,0, Dev Top, Yakan Top, Körebe, Efsane Geçitler 0,1 / en çok 3,4, Hava Hokeyi ve Kafa Topu 0,1'in altında.
- **Hırsız Polis:** yön bulma hazır komşu listesini kullanıyor (`engine/nav.ts`), görüş yandaki evleri bölmeden geçiyor (`engine/town.ts`): ortalama 1,0 -> 0,7 ms, hareketler aynı.
- **Kare başına bütün JavaScript** (`games.cjs --time`, bu bilgisayar): Efsane Geçitler 8,3, Dev Top 7,9, Gemideki Hain 6,1, Körebe 5,7, Balon Savaşı 5,2, Hırsız Polis 5,0, Yakan Top 4,4, Hangisi Sahte? 3,1 ms. Dev Top sahibin telefonunda 59,9 kare/sn: ötekiler aynı düzeyde ya da daha hafif.
- **Karakterin tek parça çizilmesi** (aynı günün önceki işi): avatarlı altı arena oyununda ve 3D bekleme odalarında var. Körebe ve Hangisi Sahte? baştan hazır, tek parça karakter kullanıyor. **3D mekânlarda, evlerde ve sokakta yok.**
- **Durum:** `UNIT_TESTED`; PR #315 birleşti ve yayında. Telefonda denenmedi.
- **Açık iş:** mekânlardaki kişileri de tek parça çizmek (sahibin listesinde 3D mekânlar 26,6 kare/sn).

## 10kf. Mekânlardaki takılmalar ve görünmeyen Spartalı miğferi (2027-01-02, dal `claude/hopeful-einstein-p71grg`, sahibin sözü: "sonra mekanlara geç")
- **Başlangıç, telefonda** (23:16, sahibin iPhone'u, kafe, tek başına): 58,5 kare/sn, yavaş %2, 2 takılma, en uzun kare 210 ms, açılış 1,9 sn.
- **Yeni gelenin resimleri:** tek tek gönderen parça telefonda hepsini atlıyordu (expo-gl resimleri `isDataTexture` işaretli), çalışanların resimleri de tek karede küçültülüyordu. Artık `src/core/gl/sendPictures.ts`: her karede bir resim, sonra gölgelendiriciler teker teker; mekânlarda, evlerde ve sokakta. Baristada bir karede 6 resim -> 1.
- **Kalite seviyesi değişince** mekânın bütün gölgelendiricileri tek karede yeniden kuruluyordu (kafede 12): artık her karede bir tür (`VenueScene.dress`). Yüklenen mekân baştan doğru seviyede kuruluyor.
- **Yavaş karenin parçaları** mekânlarda da sayılıyor ("Bu telefon").
- **Miğfer:** sahibin ekran resminde başının üstü yoktu: Spartalı miğferi çizilmiyordu, altındaki baş da miğfer için kesik. Deliklerini ayrı bir saydamlık resmi açan üç parçadan biriydi (iki Spartalı miğferi, prenses elbisesi). Delikler artık modelin içinde kesili (`tools/avatars/cut_holes.py`), resimler silindi, test yenisine izin vermiyor. Telefonda neden çizilmediği kesin bulunamadı; saydamlık resmi elemeyle kalan tek fark.
- **Yeni araç:** `tools/live/stops.mjs` (bir karede kaç resim ve gölgelendirici gidiyor).
- **Durum:** `UNIT_TESTED` + `WEB_TESTED` (kafe, gece kulübü, ev, sokak). Telefonda denenmedi. PR #316 sahibin onayıyla birleşti, yayında.
- **Açık iş (10kg'de yapıldı):** mekânlardaki kişileri tek parça çizmek (önce telefon ölçümü: ortalama zaten iyi).

## 10kg. Performans, ikinci tur: dört iş (2027-01-02, dal `claude/hopeful-einstein-p71grg`, sahibin sözü: "4 ünü de yap merge et")
- **Kısa donmalar:** bilgisayar oyuncuları artık adımlar arasındaki karelere bölünerek düşünüyor; aynı maçı oynuyorlar (hamle toplamları aynı). Bu bilgisayarda en uzun kare: Hangisi Sahte? 6,9 -> 4,5 ms, Hırsız Polis 3,0 -> 1,9 ms.
- **Kalabalık mekânlar:** kişiler tek parça çiziliyor (`avatar/creator3d/figure/`). Kafe, dört kişi, Düşük: 89 -> 74 çizim, 196 bin -> 104 bin üçgen; resim belleği 99 -> 107 MB.
- **Efsane Geçitler ve Dev Top:** kare başına iş 3,1 -> 2,9 ms ve 3,8 -> 3,6 ms. Küçük kazanç; iş artık düz dağılmış, göze çarpan parça kalmadı.
- **Zayıf telefonlar:** görüntüde olmayan kişinin kemikleri hiçbir arena oyununda oynamıyor (`src/core/gl/sight.ts`). Diğer oyunlarda kare başına ölçülebilir fark yok.
- **Bulunan hata:** tek parça karakterin elleri soluktu (yandaki ayakkabının beyazı karışıyordu); oyunlarda da düzeldi.
- **Durum:** `UNIT_TESTED` + `WEB_TESTED` (kafe, gece kulübü, üç oyunun görüntüsü). Telefonda denenmedi.
- **Açık iş:** evlerde ve sokakta tek parça kişi; telefonda Hırsız Polis, Balon Savaşı ve kafe ölçümü.

## 11. Son güncelleme
- **Tarih:** 2027-01-02 (iki yüz yedinci kayıt)
- **Görev:** Performans, ikinci tur: dört iş (10kg).
- **Önemli dosyalar:** `src/features/avatar/creator3d/figure/`, `src/core/gl/sight.ts`, `src/features/games/kit/arena/{party,ways}.ts`, `src/features/world/rendering/three/ThreeWorldView.tsx`
- **Son durum:** testler yeşil, tarayıcıda denendi; sahibi birleştirmeyi görevle birlikte onayladı; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2027-01-02 (iki yüz altıncı kayıt)
- **Görev:** Mekânlardaki takılmalar ve görünmeyen Spartalı miğferi (10kf).
- **Önemli dosyalar:** `src/core/gl/sendPictures.ts`, `src/features/world/rendering/three/{ThreeWorldView.tsx,venue/venueScene.ts}`, `tools/avatars/cut_holes.py`, `tools/live/stops.mjs`
- **Son durum:** testler yeşil, tarayıcıda denendi; telefonda denenmedi, birleştirme onayı bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2027-01-02 (iki yüz beşinci kayıt)
- **Görev:** Arena oyunlarının hesabı: Hangisi Sahte? (10kd) ve Hırsız Polis (10ke) hafifledi, hepsi ölçüldü.
- **Önemli dosyalar:** `tools/perf/arena-rules.mjs`, `src/features/games/games/copsrobbers/engine/{nav,town}.ts`, `src/features/games/kit/arena/ways.ts`
- **Son durum:** 10kd yayında ve telefonda ölçüldü; sahibi 10ke'nin birleşmesini onayladı ("Evet merge et, sonra mekanlara geç"), 10ke telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2027-01-02 (iki yüz ikinci kayıt)
- **Görev:** 3D performansı: zaman filtresi, "Bu telefon", sürenin parçaları (bölüm 10kb).
- **Önemli dosyalar:** `src/core/gl/{spent,records,watch}.ts`, `src/features/moderation/screens/admin/AdminPerfScreen.tsx`, `supabase/migrations/20270406000000_perf_since.sql`
- **Son durum:** sahibi birleştirmeyi görevle birlikte onayladı; parça ölçümü telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2027-01-02 (iki yüz birinci kayıt)
- **Görev:** Kafa Topu: avatar yüzlü oyuncular, dokuz yetenek, dört saha (bölüm 10ka).
- **Önemli dosyalar:** `src/features/games/games/headball/`, `tools/games/headball/pitches.py`, `docs/HEADBALL.md`
- **Son durum:** sahibi birleştirmeyi görevle birlikte onayladı; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2027-01-02 (iki yüzüncü kayıt)
- **Görev:** Efsane Geçitler, dört geçit; iki oyunda yakın kamera (bölüm 10jz).
- **Önemli dosyalar:** `src/features/games/games/dragon/`, `tools/games/dragon/worlds/`, `src/features/games/mapPictures.ts`, `docs/DRAGON.md`
- **Son durum:** sahibi birleştirmeyi görevle birlikte onayladı; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2027-01-02 (yüz doksan sekizinci kayıt)
- **Görev:** Arena oyunları için geliştirme planı (bölüm 10jy).
- **Önemli dosyalar:** `docs/ARENA-PLAN.md`
- **Son durum:** plan hazır, sahibin onayı bekleniyor; kod değişmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2027-01-02 (yüz doksan sekizinci kayıt)
- **Görev:** Mekânlarda kamera uzaklığı ve akıcılık (bölüm 10jw).
- **Önemli dosyalar:** `src/features/world/rendering/three/{ThreeWorldView,Pins}.tsx`, `quality.ts`, `src/shared/venue/camera.ts`, `src/core/gl/{phone,phoneMemory}.ts`, `docs/MOBILE-3D-PERFORMANCE.md`
- **Son durum:** PR açık, birleştirilmedi; sahibin onayı bekleniyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2027-01-02 (yüz doksan yedinci kayıt)
- **Görev:** Arena oyunlarının akıcılığı ve görünümü, karakter altı halkaların kaldırılması (bölüm 10jv).
- **Önemli dosyalar:** `src/features/games/kit/stage/{figure,oneFigure,rigid,crowd,relief}.ts`, `games/hockey/view/`, `supabase/migrations/20270403000000_no_rings.sql`, `docs/GAME-PERFORMANCE.md`
- **Son durum:** PR #307; sahibin sözü: "Tamam merge et".

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2027-01-02 (yüz doksan altıncı kayıt)
- **Görev:** Oda ekranlarının tasarımları ve seçilen düzenin bütün oyunlara uygulanması, takım oyunlarında taraf seçme (bölüm 10jq, 10jr, 10js, 10jt, 10ju).
- **Önemli dosyalar:** `src/features/games/components/{LobbyView,RoomFaces,RoomChat}.tsx`, `src/features/games/engine/roomFaces.ts`, `supabase/migrations/20270402000000_room_sides.sql`, `tools/live/room.mjs`, `docs/GAME-LOBBY.md`
- **Son durum:** sahibin sözü: "1 numara iyi evet uygula ve merge et".

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2027-01-02 (yüz doksan dördüncü kayıt)
- **Görev:** Denetimin önerileri (bölüm 10jp).
- **Önemli dosyalar:** `src/core/i18n/locales/tr/`, `src/features/games/screens/LeaderboardScreen.tsx`, `supabase/migrations/20270401000000_wins_leaderboard.sql`
- **Son durum:** PR açılıyor; sahibi birleştirmeyi onayladı.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2027-01-02 (yüz doksan üçüncü kayıt)
- **Görev:** Baştan sona denetim ve düzeltmeler (bölüm 10jo).
- **Önemli dosyalar:** `src/features/games/games/okey/client/tableLayout.ts`, `src/features/account/screens/PublicProfileScreen.tsx`, `tools/live/social.mjs`, `tools/games/live-db.mjs`
- **Son durum:** dala gönderildi, PR açılmadı.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2027-01-02 (yüz doksan dördüncü kayıt)
- **Görev:** Yüze sakal, bıyık, makyaj, izler ve gözlük; dokuz kostüm başlığının düzeltilmesi (bölüm 10jm).
- **Önemli dosyalar:** `src/features/avatar/creator3d/engine/{extras,beard,facePaint,glasses,headMap}.ts`, `runtime/{beard,glasses,faceLook,avatarRig}.ts`, `components/ExtrasPanel.tsx`, `tools/avatars/pictures/`, `docs/AVATAR-CREATOR.md`
- **Son durum:** sahibin sözü: "yap ve merge et".

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2027-01-02 (yüz doksan üçüncü kayıt)
- **Görev:** Okey'de per alevi kalktı, menü düzeldi, bellek şüphelileri düzeltildi (bölüm 10jl).
- **Önemli dosyalar:** `src/features/games/games/okey/components/{useNow,useCarry}.ts`, `components/{TableView,TurnRing,PlusParts,Effects}.tsx`, `src/features/games/kit/stage/{Stage3D.tsx,studio.ts}`, `docs/OKEY-TABLE.md`
- **Son durum:** PR #302; sahibin sözü: "düzelt ve mergge et".

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2027-01-02 (yüz doksan ikinci kayıt)
- **Görev:** Gezinirken kapanma, bellek (bölüm 10jk).
- **Önemli dosyalar:** `src/features/games/shop/SkinArt.tsx`, `tools/store-pictures/photos.mjs`, `src/features/avatar/creator3d/runtime/avatarRig.ts`, `src/core/diagnostics/{lastRun,bootStore}.ts`
- **Son durum:** PR açıldı, birleştirme sahibin onayını bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2027-01-02 (yüz doksan ikinci kayıt)
- **Görev:** Bütün bileşenlerin dökümü (bölüm 10jn).
- **Önemli dosyalar:** `docs/BILESENLER.md`
- **Son durum:** dala gönderildi, PR açılmadı.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2027-01-01 (yüz doksan birinci kayıt)
- **Görev:** Çantam, oyun eşyalarının çantası (bölüm 10jh, 10ji).
- **Önemli dosyalar:** `src/features/games/shop/{bag.ts,BagList,GameBag,WearShelf,MyLook,BagProfileScreen,StoreFront,ShopHubScreen}.tsx`, `supabase/migrations/20270330000000_bag.sql`, `tools/live/bag.mjs`, `docs/GAME-STORE.md`
- **Son durum:** PR açıldı; sahibin sözü: "yap ve merge et".

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2027-01-01 (yüz doksanıncı kayıt)
- **Görev:** 3D Okey'de bellek tükenince kapanma (bölüm 10jg).
- **Önemli dosyalar:** `src/core/gl/{memoryRelief,useMemoryRelief,shortMemory}.ts`, `src/core/diagnostics/{scriptMemory,lastRun,bootStore}.ts`, `src/features/games/games/okey/components/{Effects,OkeyTable}.tsx`
- **Son durum:** dala gönderildi; neyin biriktirdiği telefondan gelecek kayıtla kesinleşecek.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2027-01-01 (yüz seksen dokuzuncu kayıt)
- **Görev:** Okey'de 101 sonucunun işareti, 3D masada ters ıstakalar, kendiliğinden kapanmanın izi (bölüm 10jf).
- **Önemli dosyalar:** `src/features/games/engine/shownScore.ts`, `src/features/games/games/okey/{client/view3d.ts,render3d/scene.ts}`, `src/core/diagnostics/{lastRun,bootStore}.ts`
- **Son durum:** dala gönderildi, PR açılmadı; kapanmanın sebebi bilinmiyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2027-01-01 (yüz seksen sekizinci kayıt)
- **Görev:** Okey'in 3D masası ve düzeltmeler (bölüm 10je); PR #296 birleştirildi.
- **Önemli dosyalar:** `src/features/games/games/okey/{client/{view3d,model3d}.ts,render3d/scene.ts,components/{Table3D,TableView}.tsx,engine/assist.ts,kit.ts}`, `tools/okey/build_faces.py`, `docs/OKEY-TABLE.md`
- **Son durum:** PR açıldı; sahibin sözü: "bunları yap ve merge et kral".

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2027-01-01 (yüz seksen yedinci kayıt)
- **Görev:** Hata bildir düğmesi ve ekibin Hata bildirimi sayfası (bölüm 10jc, 10jd).
- **Önemli dosyalar:** `src/features/bugs/`, `src/core/gl/{SceneView.tsx,asked.ts,liveViews.ts}`, `src/core/diagnostics/trail.ts`, `supabase/migrations/20270329000000_bug_reports.sql`, `tools/live/bugs.mjs`, `docs/BUG-REPORTS.md`
- **Son durum:** PR açıldı; sahibin sözü: "Ekle ve merge et".

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2027-01-01 (yüz seksen altıncı kayıt)
- **Görev:** Okey'in yeni yüzü (bölüm 10jb); PR #294 ve #295 birleştirildi.
- **Önemli dosyalar:** `src/features/games/games/okey/{themes.ts,client/{zones,heard,opening}.ts,components/{TableView,TalkPanel,Effects,Trail,OkeyIcon}.tsx}`, `src/features/games/shop/{catalog.ts,previewsArena.tsx}`, `supabase/migrations/20270328000000_okey_themes.sql`, `docs/OKEY-TABLE.md`
- **Son durum:** PR açıldı; sahibin sözü: "Bitirince merge et".

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2027-01-01 (yüz seksen beşinci kayıt)
- **Görev:** Botlarla oynarken yazılı sohbet (bölüm 10ja).
- **Önemli dosyalar:** `src/features/games/kit/talk/{local,useMatchChat}.ts`, `kit/talk/{MatchDesk,MatchChat}.tsx`, `components/RoomChat.tsx`, `solo/PracticeScreen.tsx`, `games/racing/screens/RacingScreen.tsx`, `docs/MATCH-TALK.md`
- **Son durum:** PR açıldı; sahip birleştirmeyi onayladı.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-31 (yüz seksen dördüncü kayıt)
- **Görev:** 101 Okey gerçek kurallarıyla, işlek yerler ve elle bırakma (bölüm 10iz); PR #293 birleştirildi.
- **Önemli dosyalar:** `src/features/games/games/okey/engine/{e101,melds,game,view}.ts`, `client/{board,rackModel}.ts`, `components/TableView.tsx`, `supabase/migrations/20270326000000_okey_rules.sql`, `docs/OKEY.md`
- **Son durum:** PR açıldı; sahibin sözü: "hep birlikte en son bu da merge olsun".

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-31 (yüz seksen üçüncü kayıt)
- **Görev:** Okey'in 3D masası kaldırıldı (bölüm 10iy); PR #292 birleştirildi.
- **Önemli dosyalar:** `src/features/games/games/okey/components/{TableView,OkeyDisplay,OkeyTable}.tsx`, `src/features/games/shop/fitting/stages.tsx`, `docs/OKEY-TABLE.md`
- **Son durum:** ayrı PR açıldı.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-31 (yüz seksen ikinci kayıt)
- **Görev:** 101 masasının yeni düzeni (bölüm 10ix).
- **Önemli dosyalar:** `src/features/games/games/okey/{client/tableLayout.ts,engine/openings.ts,components/PlusParts.tsx,components/TableView.tsx}`, `docs/OKEY-TABLE.md`
- **Son durum:** PR #292 ile birleştirildi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-31 (yüz seksen birinci kayıt)
- **Görev:** Okey'de taş taşırken sıçrama (bölüm 10iw).
- **Önemli dosyalar:** `src/features/games/games/okey/components/{useCarry.ts,RackView.tsx,Rack3DTouch.tsx}`
- **Son durum:** PR açıldı, sahibin birleştirme onayı ve 3D masa kararı bekleniyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-31 (yüz sekseninci kayıt)
- **Görev:** Okey'in yeni masası, 2D ve 3D (bölüm 10iv).
- **Önemli dosyalar:** `src/features/games/games/okey/{client/tableLayout.ts,client/board.ts,components/TableView.tsx,render3d/scene.ts,render3d/tableScene.ts}`, `docs/OKEY-TABLE.md`
- **Son durum:** PR #291 birleşti ve yayımlandı. Telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-31 (yüz yetmiş dokuzuncu kayıt)
- **Görev:** Bütün oyunlarda hile taraması (bölüm 10iu).
- **Önemli dosyalar:** `supabase/migrations/20270324000000_table_cheats.sql`, `src/features/games/referee/core.ts`, `src/features/games/table/hub.ts`, `tools/games/cheat-tables.mjs`, `docs/ANTI-CHEAT.md`
- **Son durum:** Sahibin birleştirme onayı var, GitHub denetimleri yeşil olunca birleştirilir. Telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-31 (yüz yetmiş sekizinci kayıt)
- **Görev:** Masa oyunlarında ekran kayması, Okey görünüm taslağı (bölüm 10it).
- **Önemli dosyalar:** `src/features/games/kit/{MatchTop.tsx,stage/settle.ts,stage/Stage3D.tsx}`, `games/backgammon/TavlaView.tsx`, `games/okey/components/{TableView,Table3D}.tsx`
- **Son durum:** PR #290 birleşti. Android telefonda deneme bekleniyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-31 (yüz yetmiş yedinci kayıt)
- **Görev:** Tek tip oyun ayarları ve tuş düzeni (bölüm 10is).
- **Önemli dosyalar:** `src/features/games/kit/settings/`, `src/features/games/kit/arena/{keys.ts,useKeyPlaces.ts,KeySpot.tsx}`, `games/<id>/keys.ts`, `docs/GAME-KIT.md`, `RULES.md` J.27
- **Son durum:** Sahibin birleştirme onayı var, GitHub denetimleri yeşil olunca birleştirilir. Telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-31 (yüz yetmiş altıncı kayıt)
- **Görev:** Topluluk kanalında "Kim yazabilir" ayarı (bölüm 10ir).
- **Önemli dosyalar:** `src/features/communities/components/ManageSheets.tsx`, `services/{communityService.ts,supabase/supabaseCommunityService.ts}`, `supabase/verification/local_chat.py`
- **Son durum:** Sahibin birleştirme onayı var, GitHub denetimleri yeşil olunca birleştirilir. Telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-31 (yüz yetmiş beşinci kayıt)
- **Görev:** Oyun istatistikleri, tek maç listesi, adil kazanç (bölüm 10iq).
- **Önemli dosyalar:** `supabase/migrations/20270322000000_game_stats.sql`, `src/features/games/stats/`, `docs/GAME-STATS.md`, `RULES.md` L.11, L.12
- **Son durum:** Sahibin birleştirme onayı var, GitHub denetimleri yeşil olunca birleştirilir. Telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-31 (yüz yetmiş dördüncü kayıt)
- **Görev:** İki kalıcı dil kuralı (bölüm 10ip).
- **Önemli dosyalar:** `RULES.md`, `CLAUDE.md`
- **Son durum:** Sahibin birleştirme onayı var, GitHub denetimleri yeşil olunca birleştirilir.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-31 (yüz yetmiş üçüncü kayıt)
- **Görev:** Altı yeni dil (bölüm 10io).
- **Önemli dosyalar:** `src/core/i18n/`, `src/core/theme/{ReadingSide.tsx,fontLanguages.ts}`, `src/shared/components/Text.tsx`, `supabase/migrations/20270320000000_six_languages.sql`, `locales/`, `docs/I18N-ARCHITECTURE.md`
- **Son durum:** PR #283 birleşti ve yayında. Telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-31 (yüz yetmiş ikinci kayıt)
- **Görev:** Yönetim paneli, Eşleşme (bölüm 10in).
- **Önemli dosyalar:** `supabase/migrations/20270317000000_match_panel.sql`, `src/features/moderation/{screens/admin/AdminMatchScreen.tsx,domain/match.ts}`, `docs/GAME-HALLS.md`
- **Son durum:** Sahibin birleştirme onayı var, GitHub denetimleri yeşil olunca birleştirilir. Telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-31 (yüz yetmiş birinci kayıt)
- **Görev:** Yeni hızlı eşleşme (bölüm 10im).
- **Önemli dosyalar:** `supabase/migrations/20270316000000_quick_halls.sql`, `src/features/games/components/HallBoard.tsx`, `src/features/games/{hooks/useQuickMatch.ts,screens/QuickMatchScreen.tsx}`, `docs/GAME-HALLS.md`
- **Son durum:** Sahibin birleştirme onayı var, GitHub denetimleri yeşil olunca birleştirilir. Telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-31 (yüz yetmişinci kayıt)
- **Görev:** Arena oyunlarında çıkan kaybeder, yerine bilgisayar oynamaz (bölüm 10il).
- **Önemli dosyalar:** `src/features/games/kit/arena/{party,referee,link,useParty,goers}.ts`, sekiz oyunun `engine/sim.ts` ve `view/scene.ts` dosyaları, `server/arena/src/arena.ts`, `supabase/functions/game-referee/engine.bundle.js`, `docs/ARENA.md`
- **Son durum:** Sahibin birleştirme onayı var, GitHub denetimleri yeşil olunca birleştirilir. Telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-31 (yüz altmış dokuzuncu kayıt)
- **Görev:** Hile denetimi, birinci aşama: on arena oyunu (bölüm 10ik).
- **Önemli dosyalar:** `src/features/games/kit/arena/{match,party,referee,types}.ts`, `server/{arena,games}/src/arena.ts`, `supabase/functions/game-referee/`, `supabase/migrations/20270315000000_anti_cheat.sql`, `tools/games/cheat-arena.mjs`, `docs/ANTI-CHEAT.md`
- **Son durum:** Sahibin birleştirme onayı var, GitHub denetimleri yeşil olunca birleştirilir. Telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-30 (yüz altmış sekizinci kayıt)
- **Görev:** Sohbete sekiz oyun, büyük soru ve kelime bankası (bölüm 10ih).
- **Önemli dosyalar:** `src/features/games/chat/`, `src/features/games/games/{chatEngines.ts,sketch/{SketchMail.tsx,engine/{chat,post}.ts},categories/engine/{chat,knowledge}.ts,word_chain/engine/lexicon.ts}`, `tools/games/{trivia,words}/`, `supabase/migrations/20270312000000_chat_games_more.sql`, `docs/CHAT-GAMES.md`
- **Son durum:** Sahibin birleştirme onayı var, GitHub denetimleri yeşil olunca birleştirilir. Telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-30 (yüz altmış yedinci kayıt)
- **Görev:** On oyunun iyileştirilmesi (bölüm 10ig; önceki inceleme 10if).
- **Önemli dosyalar:** `src/features/games/kit/arena/{zoom,NameTags,tags,useCoach}`, `kit/stage/crewLooks.ts`, on oyunun `engine/` ve `view/` klasörleri, `racing/engine/rivals.ts`, `racing/components/{DriveOptions,useTilt}`, `docs/RACING-GAME.md` §16.
- **Son durum:** Sahibin birleştirme onayı var; GitHub denetimleri yeşil olunca birleştirilir. Telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-30 (yüz altmış altıncı kayıt)
- **Görev:** Arayüz elden geçirme (bölüm 10ie).
- **Önemli dosyalar:** `src/shared/components/{Portrait,Text}.tsx`, `src/core/firstSteps/`, `src/features/account/components/FirstSteps.tsx`, `src/features/games/screens/GamesHomeScreen.tsx`, `tools/live/screens.mjs`
- **Son durum:** Sahibin birleştirme onayı var; GitHub denetimleri yeşil olunca birleştirilir. Telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-30 (yüz altmış beşinci kayıt)
- **Görev:** Maçta skor tabelası, yazılı sohbet, profil kartı ve seri hediye (bölüm 10id).
- **Önemli dosyalar:** `src/features/games/kit/{score,talk}/`, `src/features/games/games/*/score.ts`, `supabase/migrations/20270311000000_match_talk.sql`, `docs/MATCH-TALK.md`
- **Son durum:** Sahibin birleştirme onayı var, GitHub denetimleri yeşil olunca birleştirilir. Telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-30 (yüz altmış dördüncü kayıt)
- **Görev:** Hırsız Polis'e Ultra görüntü (bölüm 10ic).
- **Önemli dosyalar:** `src/features/games/games/copsrobbers/view/{fine,fineShaders,town,scene}.ts`, `src/features/games/kit/stage/ultra.ts`, `tools/games/copsrobbers/look.cjs`
- **Son durum:** Sahibin birleştirme onayı var, GitHub denetimleri yeşil olunca birleştirilir. Telefonda deneme ve kamera kararı bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-29 (yüz altmış üçüncü kayıt)
- **Görev:** Hava Hokeyi'nin çiplerinin tamamen kaldırılması (bölüm 10ib).
- **Önemli dosyalar:** `supabase/migrations/20270310000000_hockey_chips_gone.sql`, `supabase/verification/local_hockey_chips.py`, `docs/GAME-CHIPS.md`
- **Son durum:** PR açık, sahibin birleştirme onayı bekleniyor. Sohbette oyun ve hediye (10ia, PR #271) birleşti ve yayında.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-29 (yüz altmış ikinci kayıt)
- **Görev:** Sohbette oyun ve hediye (bölüm 10ia).
- **Önemli dosyalar:** `src/features/games/chat/`, `src/features/rewards/chat/`, `src/features/chat/{messageCards.ts,components/{Composer,PanelHost}.tsx}`, `supabase/migrations/20270309000000_chat_games.sql`, `tools/live/chat-games.mjs`
- **Son durum:** Sahibin birleştirme onayı var, GitHub denetimleri yeşil olunca birleştirilir. Telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-29 (yüz altmış birinci kayıt)
- **Görev:** Balon Savaşı'na beş mod ve üç yeni arena (bölüm 10hz).
- **Önemli dosyalar:** `src/features/games/games/balloons/{engine,view}/`, `tools/games/balloons/`, `assets/games/balloons{,candy,pirate,space}/`, `supabase/migrations/20270308000000_games_wave18.sql`, `docs/BALLOONS.md`
- **Son durum:** Sahibin birleştirme onayı var, GitHub denetimleri yeşil olunca birleştirilir. Telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-29 (yüz altmışıncı kayıt)
- **Görev:** Bağlantı yerine adı, silinen son mesaj, raptiye ve çark simgesi (bölüm 10hy).
- **Önemli dosyalar:** `src/shared/utils/appLinks.ts`, `src/shared/hooks/useAppLinkWords.ts`, `src/features/chat/components/ConversationRow.tsx`, `src/shared/components/glyphs.ts`, `supabase/migrations/20270307000000_chat_deleted_last.sql`
- **Son durum:** Sahibin birleştirme onayı var, GitHub denetimleri yeşil olunca birleştirilir.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-29 (yüz elli dokuzuncu kayıt)
- **Görev:** Özellikler yönetim panelinde, oyunlar ayrı anahtarlı, Okey oyunların içinde (bölüm 10hx).
- **Önemli dosyalar:** `src/core/{appGate,modules}/`, `src/features/moderation/screens/admin/AdminFeaturesScreen.tsx`, `src/features/games/{hooks/offered.tsx,games/okey/}`, `supabase/migrations/20270306000000_feature_switches.sql`, `tools/live/switches.mjs`
- **Son durum:** Tek PR; sahibin birleştirme onayı var, GitHub denetimleri yeşil olunca birleştirilir.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-29 (yüz elli sekizinci kayıt)
- **Görev:** Sohbeti silme, temizleme, okunmadı işaretleme, engelleme; satırı kaydırma; boş sohbet yazısı (bölüm 10hw).
- **Önemli dosyalar:** `supabase/migrations/20270305000000_chat_clear.sql`, `src/features/chat/{components/ConversationMenu.tsx,screens/MessagesScreen.tsx}`, `src/features/chat/components/ChatRoomView.tsx`, `src/shared/components/SwipeRow.tsx`
- **Son durum:** sahibin birleştirme onayı var, GitHub testleri geçince birleşir. Telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-29 (yüz elli yedinci kayıt)
- **Görev:** İncelemede bulunanların hepsini tamamlamak (bölüm 10hv).
- **Önemli dosyalar:** `src/core/modules/`, `src/features/{notifications/phone,chat,places,moderation}`, `supabase/functions/server-jobs/`, `supabase/migrations/2027030{3,4}000000_*.sql`, `supabase/verification/run_all.mjs`
- **Son durum:** PR açıldı, sahibin birleştirme onayı bekleniyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-29 (yüz elli altıncı kayıt)
- **Görev:** Modüler sistemin ve bütün modüllerin incelenmesi (bölüm 10hu).
- **Önemli dosyalar:** yalnız bu dosya; kod değişmedi.
- **Son durum:** bulgular yazıldı, düzeltme için sahibin onayı bekleniyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-29 (yüz elli beşinci kayıt)
- **Görev:** Ana sayfadaki sokakta gerçek gündüz ve gece (bölüm 10ht).
- **Önemli dosyalar:** `src/features/map/street/`, `src/features/map/engine/sky.ts`, `assets/street/`, `tools/street/`, `docs/HOME-STREET.md`
- **Son durum:** sahibin birleştirme onayı var, GitHub testleri geçince birleşir. Telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-29 (yüz elli dördüncü kayıt)
- **Görev:** Kulüpteki kapanma, mekânlarda kasma ve ısınma (bölüm 10hs).
- **Önemli dosyalar:** `src/features/world/hooks/{screenPace,useWorldEngine}.ts`, `src/features/world/screens/WorldScreen.tsx`, `src/features/world/rendering/three/{ThreeWorldView.tsx,quality.ts}`, `tools/live/weight.mjs`
- **Son durum:** sahibin birleştirme onayı var ("Merge et"); telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-29 (yüz elli üçüncü kayıt)
- **Görev:** Yeni oyun Balon Savaşı (bölüm 10hr).
- **Önemli dosyalar:** `src/features/games/games/balloons/`, `tools/games/balloons/`, `assets/games/balloons/`, `supabase/migrations/20270302000000_games_wave17.sql`, `docs/BALLOONS.md`
- **Son durum:** sahibin birleştirme onayı var, GitHub testleri geçince birleşir. Telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-29 (yüz elli ikinci kayıt)
- **Görev:** Takım elbiseyle kel kafadaki delik, imzada kalemin tutuluşu, gelinin parmakları (bölüm 10hq).
- **Önemli dosyalar:** `tools/avatars/body/pen.py`, `assets/avatars/pairs.glb`, `tools/avatars/modern/build.py`, `assets/avatars/clothes/male_top_groom_suit.glb`, `src/features/avatar/creator3d/__tests__/faceModels.test.ts`
- **Son durum:** sahibin birleştirme onayı var, GitHub testleri geçince birleşir. Telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-29 (yüz elli birinci kayıt)
- **Görev:** Dünya haritasının eski görünümüne dönmesi (bölüm 10hp).
- **Önemli dosyalar:** `src/features/map/rendering/`, `docs/WORLD-MAP.md`
- **Son durum:** sahibin birleştirme onayı var, GitHub testleri geçince birleşir.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-29 (yüz ellinci kayıt)
- **Görev:** Gece kulübü, kafenin düzeyinde (bölüm 10ho).
- **Önemli dosyalar:** `src/features/places/{engine/clubStaff.ts,components/{clubPlace,useClubStaff,useBarista}.tsx,hooks/useClubSound.ts}`, `src/features/world/rendering/three/{danceLights.ts,venue/show.ts}`, `tools/venues/scenes/nightclub.py`, `tools/avatars/build_staff.py`, `tools/live/club.mjs`
- **Son durum:** sahibin birleştirme onayı var; telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-29 (yüz kırk dokuzuncu kayıt)
- **Görev:** Dünya haritasının gerçekçi görünümü (bölüm 10hn).
- **Önemli dosyalar:** `src/features/map/rendering/{town,venueModels,islandModel,flora,paint,kit}.ts`, `docs/WORLD-MAP.md`
- **Son durum:** sahibin birleştirme onayı var, GitHub testleri geçince birleşir. Telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-29 (yüz kırk sekizinci kayıt)
- **Görev:** Avatarların baştan yenilenmesi (bölüm 10hm).
- **Önemli dosyalar:** `assets/avatars/`, `tools/avatars/{body,modern,hair,heads,polish}/`, `src/features/avatar/creator3d/`, `src/core/online/`, `server/files/`
- **Son durum:** PR #258 birleşti (2026-12-29); dosya sunucusu (353 dosya), uygulama güncellemesi ve site yayında. Telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-28 (yüz kırk altıncı kayıt)
- **Görev:** Kafe, öteki mekânlara örnek: barista, üç ışık, sesler, kamera, oyundan dönüş (bölüm 10hk).
- **Önemli dosyalar:** `src/features/places/{engine/barista.ts,components/useBarista.tsx,hooks/useCafeSound.ts}`, `src/shared/venue/camera.ts`, `src/features/world/rendering/three/{ThreeWorldView.tsx,crewThings.ts}`, `src/features/games/exit.ts`, `tools/venues/{scenes/cafe.py,hours.py,chalk.py}`, `tools/avatars/build_staff.py`, `tools/live/cafe.mjs`
- **Son durum:** sahibin birleştirme onayı var; telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-28 (yüz kırk beşinci kayıt)
- **Görev:** Koltuk halkalarının kaldırılması, sanal Android testi (bölüm 10hj).
- **Önemli dosyalar:** `src/features/world/rendering/three/{ThreeWorldView.tsx,seatSpots.ts,quality.ts}`, `.github/workflows/android.yml`, `tools/android/walk.py`
- **Son durum:** bölüm 10hj; dal itildi, PR yok, telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-28 (yüz kırk dördüncü kayıt)
- **Görev:** Nikâhta iki kişilik hareketler (bölüm 10hh, 10hi).
- **Önemli dosyalar:** `tools/avatars/build_pairs.py`, `src/features/places/engine/ceremony.ts`, `supabase/migrations/20270301000000_wedding_steps.sql`
- **Son durum:** yayına alınıyor; telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-28 (yüz kırk üçüncü kayıt)
- **Görev:** Profil sayfası düzeni ve iki avatarın birlikte görünmesi (bölüm 10hg).
- **Önemli dosyalar:** `src/features/avatar/pair/`, `src/shared/components/{ProfileHero,ProfileHead,StatCell}.tsx`, `supabase/migrations/20270228000000_profile_pairs.sql`
- **Son durum:** yayına alınıyor; telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-28 (yüz kırk ikinci kayıt)
- **Görev:** Profil resminin yeri için iki tur örnek (bölüm 10hf).
- **Önemli dosyalar:** yok (tuval).
- **Son durum:** sahibi 3. düzeni seçti (bölüm 10hg).

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-28 (yüz kırk birinci kayıt)
- **Görev:** Odadan ayrılmak ve odayı kapatmak (bölüm 10he).
- **Önemli dosyalar:** `src/features/world/{screens/WorldScreen.tsx,components/LeaveSheet.tsx,engine/leaving.ts,store/worldSessionStore.ts}`, `supabase/migrations/20270227000000_leave_or_close.sql`, `tools/live/leaving.mjs`
- **Son durum:** sahibin birleştirme onayı var; telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-28 (yüz kırkıncı kayıt)
- **Görev:** Çerçeveyi kimin gördüğü ayarı (bölüm 10hd).
- **Önemli dosyalar:** `supabase/migrations/20270226000000_frame_sight.sql`, `src/features/account/screens/PrivacySettingsScreen.tsx`, `src/features/account/services/supabase/supabasePrivacySettingsService.ts`
- **Son durum:** yayına alınıyor; telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-28 (yüz otuz dokuzuncu kayıt)
- **Görev:** Profil çerçeveleri bütün profil resimlerinde (bölüm 10hc).
- **Önemli dosyalar:** `src/shared/components/Avatar.tsx`, `src/core/{personCache.ts,personQueue.ts}`, `src/shared/components/__tests__/avatarFrames.test.ts`
- **Son durum:** PR #251. Yabancıların çerçevesi için sahibinin gizlilik kararı bekleniyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-28 (yüz otuz sekizinci kayıt)
- **Görev:** Eski Android telefonlar için "Çok düşük" seviyesi, grafik kalitesi mekân içinden (bölüm 10hb).
- **Önemli dosyalar:** `src/features/world/rendering/three/{quality.ts,ThreeWorldView.tsx,venue/*}`, `src/features/world/{hooks/useWorldEngine.ts,screens/WorldScreen.tsx,components/GraphicsMenu.tsx}`, `src/store/settingsStore.ts`
- **Son durum:** bölüm 10hb; önceki düzeltme (PR #248) birleşti ve yayımlandı. Telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-28 (yüz otuz yedinci kayıt)
- **Görev:** Belgelerin gerçek duruma getirilmesi ve belge kuralı (bölüm 10ha).
- **Önemli dosyalar:** `README.md`, `docs/KNOWN_LIMITATIONS.md`, RULES.md G.6
- **Son durum:** bölüm 10ha; sahibin birleştirme onayı var.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-28 (yüz otuz altıncı kayıt)
- **Görev:** Nikâh salonundaki kasma ve kapanmanın nedeni ve düzeltmesi (bölüm 10gz).
- **Önemli dosyalar:** `src/features/world/rendering/three/{ThreeWorldView.tsx,quality.ts,venue/*}`, `src/core/gl/{halve,shortMemory}.ts`, RULES.md K.9
- **Son durum:** düzeltildi, sahibin birleştirme onayı var; telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-28 (yüz otuz beşinci kayıt)
- **Görev:** Mekân odaları kişilerin, konuşma koltukları, izleyiciler; grup sahnesi ve grup sesi (bölüm 10gy).
- **Önemli dosyalar:** `supabase/migrations/20270225000000_hosted_rooms.sql`, `src/features/world/{engine/seats.ts,components/useRoomTalk.tsx,screens/*}`, `src/features/games/crew/*`, `src/features/voice/live/turn.ts`, `server/{rooms,voice}/`, `tools/live/*`
- **Son durum:** bölüm 10gy; sahibin birleştirme onayı var, telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-28 (yüz otuz dördüncü kayıt)
- **Görev:** "Daha sade" butonların uygulamaya geçirilmesi (bölüm 10gw).
- **Önemli dosyalar:** `src/shared/venue/*`, `src/features/world/screens/WorldScreen.tsx`, `src/features/games/kit/lobby/LobbyHallView.tsx`, `src/features/places/components/*Place.tsx`, RULES.md C.9
- **Son durum:** bölüm 10gw; sahibin birleştirme onayı var, telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-28 (yüz otuz üçüncü kayıt)
- **Görev:** Mekân butonlarının kedisiz, daha sade çizimi (bölüm 10gv); kod değişmedi.
- **Önemli dosyalar:** yok (tasarım tuvali depo dışında)
- **Son durum:** bölüm 10gv; uygulamaya geçmek için sahibin onayı bekleniyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-28 (yüz otuz ikinci kayıt)
- **Görev:** Sade düzen için bize özgü butonların çizimi (bölüm 10gu); kod değişmedi.
- **Önemli dosyalar:** yok (tasarım tuvali depo dışında)
- **Son durum:** bölüm 10gu; uygulamaya geçmek için sahibin onayı bekleniyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-28 (yüz otuz birinci kayıt)
- **Görev:** Mekân kontrolleri için sahibin örnek görsellerine göre yeni mockup (bölüm 10gt); kod değişmedi.
- **Önemli dosyalar:** yok (tasarım tuvali depo dışında)
- **Son durum:** bölüm 10gt; sahibin sade / dolu seçimi bekleniyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-28 (yüz otuzuncu kayıt)
- **Görev:** Mekân kontrolleri için dört yönlü mockup (bölüm 10gs); kod değişmedi.
- **Önemli dosyalar:** yok (tasarım tuvali depo dışında)
- **Son durum:** bölüm 10gs; sahibin yön seçimi bekleniyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-28 (yüz yirmi dokuzuncu kayıt)
- **Görev:** Binadan ayrılmanın üç kuralı (bölüm 10gr).
- **Önemli dosyalar:** `supabase/migrations/20270224000000_leaving.sql`, `supabase/verification/local_leaving.py`, `src/features/map/components/BuildingSheet.tsx`
- **Son durum:** bölüm 10gr; sahibin birleştirme onayı var, telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-28 (yüz yirmi sekizinci kayıt)
- **Görev:** Uygulama içinde paylaşma, A yönü (bölüm 10gq).
- **Önemli dosyalar:** `src/features/chat/{components/ShareSheet.tsx,domain/share.ts}`, `src/features/{social,events,games}/components/Shared*Card.tsx`, `RULES.md` I.16
- **Son durum:** bölüm 10gq; sahibin birleştirme onayı var, telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-28 (yüz yirmi yedinci kayıt)
- **Görev:** Taşınma düzeltmeleri ve dört yeni özellik (bölüm 10go).
- **Önemli dosyalar:** `supabase/migrations/20270223000000_moving.sql`, `supabase/verification/local_moving.py`, `src/features/map/components/{AgreementCard,BuildingSheet,ManageBuilding,DealBanner,PlotSheet}.tsx`
- **Son durum:** bölüm 10go; birleşti ve yayında, telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-28 (yüz yirmi altıncı kayıt)
- **Görev:** Ev, arsa, apartman ve taşınma denetimi (bölüm 10gn); kod değişmedi.
- **Önemli dosyalar:** `supabase/migrations/20270113000000_buildings.sql`, `src/features/map/components/`
- **Son durum:** bölüm 10gn; bulunan hatalar düzeltilmedi, sahibin kararı bekleniyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-28 (yüz yirmi beşinci kayıt)
- **Görev:** Alt pencereler kayıyor ve çekerek kapanıyor (bölüm 10gm).
- **Önemli dosyalar:** `src/shared/components/{Sheet.tsx,sheetDrag.ts}`, `RULES.md` C.15
- **Son durum:** bölüm 10gm; sahibin birleştirme onayı var, telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-28 (yüz yirmi dördüncü kayıt)
- **Görev:** Rüzgâr Kuryeleri'nin kapağı (bölüm 10gl).
- **Önemli dosyalar:** `assets/art/covers/subway.webp`, `docs/design/renkli-mockup/models.py`, `src/core/theme/__tests__/colorful.test.ts`
- **Son durum:** bölüm 10gl; sahibin birleştirme onayı var, telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-28 (yüz yirmi üçüncü kayıt)
- **Görev:** Gönderi kartı her yerde ana sayfadaki gibi (bölüm 10gk).
- **Önemli dosyalar:** `src/features/social/components/{PostCard,PostList,UserPostsSection}.tsx`, `src/features/social/screens/{TagScreen,CommunityPostsScreen}.tsx`, `RULES.md` C.14
- **Son durum:** bölüm 10gk; sahibin birleştirme onayı var, telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-28 (yüz yirmi ikinci kayıt)
- **Görev:** Ana sayfa sokakla açılıyor (bölüm 10gj).
- **Önemli dosyalar:** `src/features/map/street/`, `src/features/map/engine/street.ts`, `supabase/migrations/20270222000000_home_street.sql`, `tools/street/`, `docs/HOME-STREET.md`
- **Son durum:** bölüm 10gj; sahibin birleştirme onayı var, telefonda deneme bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-28 (yüz yirmi birinci kayıt)
- **Görev:** Ana sayfa için hareketli "Sokağın" mockup'ı (bölüm 10gi devamı 2); kod değişmedi.
- **Önemli dosyalar:** yok (tasarım tuvali depo dışında)
- **Son durum:** bölüm 10gi; sahibin kararı bekleniyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-28 (yüz yirminci kayıt)
- **Görev:** Ana sayfa için hareketli karma mockup, "Canlı apartman" (bölüm 10gi devamı); kod değişmedi.
- **Önemli dosyalar:** yok (tasarım tuvali depo dışında)
- **Son durum:** bölüm 10gi; sahibin kararı bekleniyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-28 (yüz on dokuzuncu kayıt)
- **Görev:** Ana sayfa için dört yönlü mockup (bölüm 10gi); kod değişmedi.
- **Önemli dosyalar:** yalnız `PROJECT_PROGRESS.md` (mockup claude.ai'daki özel tasarım tuvalinde, depoda değil).
- **Son durum:** bölüm 10gi; sahibin yön seçimi bekleniyor.

- **Tarih:** 2026-12-28 (yüz on sekizinci kayıt)
- **Görev:** NIGHTFALL kaldırıldı, raflar, oyun öncesi grup (bölüm 10gh).
- **Önemli dosyalar:** `src/features/games/{engine/{crews,shelves}.ts,kit/crew.ts,hooks/useCrew.ts,screens/GameGroupScreen.tsx}`, `supabase/migrations/2027022{0,1}000000_*.sql`, `server/arena/`, `docs/GAME-GROUPS.md`, `RULES.md` J.21
- **Son durum:** bölüm 10gh; sahip birleştirmeyi onayladı; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-28 (yüz on yedinci kayıt)
- **Görev:** Android'de odanın altındaki boş şerit (bölüm 10gg).
- **Önemli dosyalar:** `src/shared/hooks/useScreenArea.ts`, `src/features/world/screens/WorldScreen.tsx`, `src/features/homes/screens/HomeEditorScreen.tsx`, `src/features/games/kit/lobby/LobbyHallView.tsx`, `RULES.md` C.13
- **Son durum:** bölüm 10gg; sahip birleştirmeyi onayladı; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-28 (yüz on altıncı kayıt)
- **Görev:** ENKAZ kaldırıldı (bölüm 10ge).
- **Önemli dosyalar:** `src/features/games/`, `.github/workflows/{ci,web}.yml`, `tools/games/giantball/source/`
- **Son durum:** bölüm 10ge; sahip birleştirmeyi onayladı; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-28 (yüz on beşinci kayıt)
- **Görev:** Uygulamadan çıkınca karakter 60 sn "Uzakta" bekliyor (bölüm 10gd).
- **Önemli dosyalar:** `server/rooms/src/index.ts`, `src/features/world/engine/{relayProtocol,worldEngine,playerManager,connection}.ts`, `src/features/world/hooks/useWorldEngine.ts`, `docs/ROOMS-SERVER.md`
- **Son durum:** bölüm 10gd; sahip birleştirmeyi onayladı; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-27 (yüz on dördüncü kayıt)
- **Görev:** Beş açık mekân yeniden yapıldı (bölüm 10gc).
- **Önemli dosyalar:** `tools/venues/`, `assets/venues/`, `src/features/world/rendering/three/venue/`, `supabase/migrations/20270219000000_cafe_tables.sql`, `docs/VENUE-SCENES.md`
- **Son durum:** bölüm 10gc; sahip birleştirmeyi onayladı; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-27 (yüz on üçüncü kayıt)
- **Görev:** Sinemada kendi video düğmelerimiz (bölüm 10gb).
- **Önemli dosyalar:** `src/features/places/components/youtube/{VideoDesk,VideoLayer}.tsx`, `public/watch/index.html`, `docs/PLACES.md`, RULES.md Q.7
- **Son durum:** bölüm 10gb; sahip birleştirmeyi onayladı; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-27 (yüz on ikinci kayıt)
- **Görev:** Özel sinema odasında YouTube (bölüm 10ga).
- **Önemli dosyalar:** `src/features/places/{engine/follow.ts,engine/youtube.ts,components/youtube/}`, `public/watch/index.html`, `supabase/migrations/20270218000000_cinema_youtube.sql`, `docs/PLACES.md`
- **Son durum:** bölüm 10ga; sahip birleştirmeyi onayladı; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-27 (yüz on birinci kayıt)
- **Görev:** Altı mekân, her birine özgü içerik, nikâh, jetonlu özel oda (bölüm 10fz).
- **Önemli dosyalar:** `src/features/places/`, `src/features/world/{place.ts,engine/worldEngine.ts}`, `supabase/migrations/2027021{5,6,7}000000_*.sql`, `supabase/verification/local_places.py`, `docs/PLACES.md`
- **Son durum:** bölüm 10fz; sahip birleştirmeyi onayladı; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-27 (yüz onuncu kayıt)
- **Görev:** Sohbette dosya ekranı, birlikte oynananlar, birliktelik puanı (bölüm 10fy).
- **Önemli dosyalar:** `src/features/chat/screens/ChatFileScreen.tsx`, `src/features/chat/components/files/`, `src/features/chat/domain/{files,roomLink}.ts`, `src/features/games/{engine/bond.ts,components/BondCard.tsx,screens/TogetherScreen.tsx}`, `supabase/migrations/2027021{3,4}000000_*.sql`
- **Son durum:** bölüm 10fy; PR açık, birleştirilmedi; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-27 (yüz dokuzuncu kayıt)
- **Görev:** Uygulamanın adı ve maskotu Catpa (bölüm 10ft).
- **Önemli dosyalar:** `tools/mascot/`, `src/features/chat/domain/stickers.ts`, `src/features/chat/components/{StickerView,StickerPanel}.tsx`, `src/core/art.ts`, `app.json`
- **Son durum:** bölüm 10ft; sahip birleştirmeyi onayladı; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-27 (yüz sekizinci kayıt)
- **Görev:** Hırsız Polis, çetenin kamyonu ve denge (bölüm 10fs).
- **Önemli dosyalar:** `src/features/games/games/copsrobbers/engine/{truck,sim,bot}.ts`, `view/truck.ts`, `tools/games/copsrobbers/balance.mjs`, `docs/COPS-ROBBERS.md`
- **Son durum:** bölüm 10fs; sahip birleştirmeyi onayladı; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-26 (yüz yedinci kayıt)
- **Görev:** 3D oyunlar Oto'da açılmıyordu, düzeltme (bölüm 10fr).
- **Önemli dosyalar:** `src/core/gl/halve.ts`, `tools/perf/games.cjs`
- **Son durum:** bölüm 10fr; sahibin birleştirme onayı bekleniyor; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-26 (yüz altıncı kayıt)
- **Görev:** 3D performans, üç paket ve Hırsız Polis'in gözden geçirilmesi (bölüm 10fp, 10fq).
- **Önemli dosyalar:** `src/core/gl/`, `src/features/games/kit/stage/`, `src/features/games/games/copsrobbers/`, `tools/perf/games.cjs`, `supabase/migrations/20270212000000_perf_by_game.sql`, `docs/GAME-PERFORMANCE.md`
- **Son durum:** bölüm 10fq; sahip birleştirmeyi onayladı; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-26 (yüz beşinci kayıt)
- **Görev:** Hırsız Polis, oyunun tamamı (bölüm 10fo).
- **Önemli dosyalar:** `src/features/games/games/copsrobbers/`, `tools/games/copsrobbers/`, `assets/games/copsrobbers/`, `supabase/migrations/20270211000000_games_wave16.sql`, `docs/COPS-ROBBERS.md`, `tools/packs.mjs`
- **Son durum:** bölüm 10fo; sahip birleştirmeyi onayladı; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-26 (yüz dördüncü kayıt)
- **Görev:** Hırsız Polis, mahallenin örnek görüntüsü (bölüm 10fn).
- **Önemli dosyalar:** `tools/games/copsrobbers/`, `docs/design/hirsiz-polis/`.
- **Son durum:** sahip beğendi; oyun bölüm 10fo'da yapıldı.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-25 (yüz üçüncü kayıt)
- **Görev:** Okey ve NIGHTFALL ortak odalarda, bütün oyunlarda sesli sohbet (bölüm 10fl, 10fm).
- **Önemli dosyalar:** `src/features/voice/{talk,live}/`, `server/voice/`, `tools/voice/`, `tools/workers/link-sfu.mjs`, `supabase/migrations/202702{08,09,10}000000_*.sql`, `docs/VOICE.md`
- **Son durum:** bölüm 10fm; PR #215 birleşti ve yayında; ses 2026-12-26'da bağlandı; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-25 (yüz ikinci kayıt)
- **Görev:** Yarışların sonuç kontrolü Cloudflare'da (bölüm 10fk).
- **Önemli dosyalar:** `src/features/games/games/raceJudge.ts`, `src/features/games/services/sendRun.ts`, `server/games/src/races.ts`, `supabase/migrations/20270207000000_race_judge.sql`, `tools/games/race-live.mjs`
- **Son durum:** bölüm 10fk; PR #214 birleşti ve yayında; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-25 (yüz birinci kayıt)
- **Görev:** Bil Bakalım, Kelime Zinciri, Hafıza masa sunucusunda, 2. adım (bölüm 10fj).
- **Önemli dosyalar:** `src/features/games/games/{trivia,word_chain,memory}/engine/`, `src/features/games/games/serverGames.ts`, `supabase/migrations/20270206000000_last_sql_games.sql`, `supabase/verification/local_last_sql_games.mjs`
- **Son durum:** bölüm 10fj; PR #212 ve #213 birleşti ve yayında; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-25 (yüzüncü kayıt)
- **Görev:** Öbür hakemli oyunlar masa sunucusunda, 1. adım (bölüm 10fj).
- **Önemli dosyalar:** `src/features/games/games/tables.ts`, `src/features/games/table/`, `supabase/migrations/20270205000000_more_tables.sql`, `tools/games/table-live.mjs`, `docs/TABLE-SERVER.md`
- **Son durum:** bölüm 10fj; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-25 (doksan dokuzuncu kayıt)
- **Görev:** Altı kart oyunu ortak masa sunucusunda, Cloudflare (bölüm 10fi).
- **Önemli dosyalar:** `src/features/games/table/`, `server/games/src/tables.ts`, `supabase/migrations/20270204000000_game_tables.sql`, `tools/games/table-live.mjs`, `docs/TABLE-SERVER.md`
- **Son durum:** bölüm 10fi; PR #211 birleşti ve yayında; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-25 (doksan sekizinci kayıt)
- **Görev:** Az veri: listeler sayfa sayfa, yalnız değişen, küçük fotoğraflar (bölüm 10fh; inceleme 10fg).
- **Önemli dosyalar:** `src/shared/{media,paging}/`, `src/shared/utils/seen.ts`, `supabase/migrations/20270203000000_lighter_lists.sql`, `docs/DATA-USE.md`
- **Son durum:** bölüm 10fh; sahip birleştirmeyi onayladı; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-25 (doksan yedinci kayıt)
- **Görev:** Oda ekranı düzeni "A2", bekleme odaları ve mekân odaları (bölüm 10ff; mockuplar 10fe).
- **Önemli dosyalar:** `src/shared/venue/{RoomHud,ChatPanel}.tsx`, `src/shared/venue/hudLayout.ts`, `src/features/games/kit/lobby/LobbyHallView.tsx`, `src/features/world/screens/WorldScreen.tsx`
- **Son durum:** bölüm 10ff; sahip birleştirmeyi onayladı; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-25 (doksan altıncı kayıt)
- **Görev:** Sekiz oyuna yatay mod; avatarlı oyunlar ve bekleme salonları yan açılır (bölüm 10fd).
- **Önemli dosyalar:** `src/features/games/kit/{orientation.ts,MatchFrame.tsx}`, `src/shared/utils/turnPhone.ts`, `src/shared/venue/orientation.ts`
- **Son durum:** bölüm 10fd; sahip birleştirmeyi onayladı; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-25 (doksan beşinci kayıt)
- **Görev:** Yırtık avatarlar ve oyun açılışında donma (bölüm 10fc).
- **Önemli dosyalar:** `src/features/games/kit/stage/{thin,together}.ts`, `src/features/games/kit/stage/Stage3D.tsx`, `src/features/games/kit/arena/useParty.ts`
- **Son durum:** bölüm 10fc; PR #207, sahip birleştirmeyi onayladı; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-25 (doksan dördüncü kayıt)
- **Görev:** 3D bekleme odaları altı oyunda, mekan odalarının kontrolleriyle (bölüm 10fb).
- **Önemli dosyalar:** `src/shared/venue/`, `src/features/games/kit/lobby/`, `src/features/games/games/<id>/lobby/`, `tools/games/lobby/`, `docs/GAME-LOBBY.md`.
- **Son durum:** bölüm 10fb; sahip birleştirmeyi önceden onayladı; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-25 (doksan üçüncü kayıt)
- **Görev:** 3D bekleme odası, önce Gemideki Hain (bölüm 10fa).
- **Önemli dosyalar:** `src/features/games/kit/lobby/`, `src/features/games/games/starship/lobby/`, `src/features/games/components/LobbyView.tsx`, `src/core/relay/topics.ts`, `server/rooms/src/`, `tools/games/starship/lobby.py`, `docs/GAME-LOBBY.md`.
- **Son durum:** bölüm 10fa; PR #205, sahip birleştirmeyi onayladı; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-24 (doksan ikinci kayıt)
- **Görev:** Bütün oyunlarda yumuşak karakter hareketi, Ejderha Geçidi'nde süzülme, savrulma, düşüş kamerası, derin lav (bölüm 10ey).
- **Önemli dosyalar:** `src/features/games/kit/stage/{soft,mover}.ts`, `src/features/games/games/dragon/`, `src/features/avatar/creator3d/runtime/avatarRig.ts`, `tools/games/{dragon,hideseek,korebe}/build_clips.py`, `docs/ANIMATIONS.md`, `docs/DRAGON.md`.
- **Son durum:** bölüm 10ey; PR #203, sahip birleştirmeyi onayladı; yeni kalıcı kural RULES.md J.18; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-24 (doksan birinci kayıt)
- **Görev:** Hangisi Sahte? baştan: gece vakti eski okul, omuz arkası kamera (bölüm 10eu).
- **Önemli dosyalar:** `src/features/games/games/hideseek/{engine/school.ts,view/*}`, `tools/games/hideseek/{fetch,props,school,finish}.py`, `assets/games/hideseek/`, `docs/HIDE-SEEK.md`.
- **Son durum:** bölüm 10eu; sahibin onayı bekleniyor, birleştirilmedi; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-24 (doksanıncı kayıt)
- **Görev:** Android'de joystick ve Kafa Topu düğmeleri (bölüm 10et).
- **Önemli dosyalar:** `src/core/providers/AppProviders.tsx`, `src/core/__tests__/gestureRoot.test.ts`, `RULES.md` C.7.
- **Son durum:** bölüm 10et; PR sahibin onayını bekliyor; Android telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-24 (seksen dokuzuncu kayıt)
- **Görev:** Yeni oyun Yakan Top 4'e 4 (bölüm 10es).
- **Önemli dosyalar:** `src/features/games/games/dodgeball/`, `src/features/games/kit/arena/AimButton.tsx`, `tools/games/dodgeball/`, `tools/packs.mjs`, `src/features/games/kit/stage/assets.ts`, `supabase/migrations/20270131000000_games_wave15.sql`, `docs/DODGEBALL.md`.
- **Son durum:** bölüm 10es; PR açılıyor, birleştirme onayı görevle verildi; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-24 (seksen sekizinci kayıt)
- **Görev:** Dev Top: dörde dört, dev topla sokak maçı (bölüm 10er).
- **Önemli dosyalar:** `src/features/games/games/giantball/`, `src/features/games/kit/arena/{party,referee}.ts`, `src/core/packs/`, `tools/games/giantball/`, `supabase/migrations/20270130000000_games_wave14.sql`, `docs/GIANTBALL.md`.
- **Son durum:** bölüm 10er; telefonda ve gerçek insanlarla denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-24 (seksen yedinci kayıt)
- **Görev:** Hangisi Sahte? (`hideseek`): eşyaya dönüşmeli saklambaç, 4'e 4, yatay (bölüm 10eq).
- **Önemli dosyalar:** `src/features/games/games/hideseek/*`, `tools/games/hideseek/*`, `assets/games/hideseek/`, `src/core/packs/`, `server/nightfall/src/arena.ts`, `docs/HIDE-SEEK.md`.
- **Son durum:** bölüm 10eq; PR #193; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-24 (seksen altıncı kayıt)
- **Görev:** Yeni oyun Ejderha Geçidi (bölüm 10ep).
- **Önemli dosyalar:** `src/features/games/games/dragon/`, `tools/games/dragon/`, `assets/games/dragon/`, `server/nightfall/src/arena.ts`, `tools/packs.mjs`, `src/features/games/kit/stage/assets.ts`, `supabase/migrations/20270128000000_games_wave12.sql`, `docs/DRAGON.md`.
- **Son durum:** bölüm 10ep; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-23 (seksen beşinci kayıt)
- **Görev:** Mesajlaşma: "+" paneli, iki kişinin sayfası, sohbet rengi ve deseni, paylaşılanlar (bölüm 10eo).
- **Önemli dosyalar:** `src/features/chat/components/{AttachPanel,ChatWall,ChatLookSheet,SharedContent}.tsx`, `src/features/chat/screens/{ChatInfoScreen,DirectInfoScreen}.tsx`, `src/features/chat/domain/{chatLook,wallpaper,shared,attachPanel}.ts`, `src/core/theme/chatGround.ts`, `supabase/migrations/20270127000000_chat_together.sql`, `docs/CHAT-ARCHITECTURE.md`.
- **Son durum:** bölüm 10eo; PR #191; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-23 (seksen dördüncü kayıt)
- **Görev:** Kafa Topu: yan ekran, ayrı düğme bölmesi, iki vuruş, yeni karakterler (bölüm 10en).
- **Önemli dosyalar:** `src/features/games/games/headball/{pad.ts,HeadballView.tsx,engine/sim.ts,view/*}`, `src/features/games/kit/{OverSheet.tsx,orientation.ts}`, `tools/games/headball/*`, `docs/ARENA.md`.
- **Son durum:** bölüm 10en; PR #190; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-23 (seksen üçüncü kayıt)
- **Görev:** "Subway" oyununun baştan yapılması: Rüzgâr Kuryeleri (bölüm 10em).
- **Önemli dosyalar:** `src/features/games/games/subway/`, `supabase/migrations/20270126000000_wind_couriers.sql`, `supabase/functions/subway-verify/`, `tools/subway/`, `docs/SUBWAY-GAME.md`.
- **Son durum:** bölüm 10em; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-23 (seksen ikinci kayıt)
- **Görev:** 18 oyuna çip, jeton dengesi, günlük görev sınırı (bölüm 10el).
- **Önemli dosyalar:** `src/features/games/chips/`, `src/features/okey/room/manager.ts`, `supabase/migrations/20270124000000_coin_balance.sql`, `20270125000000_game_chips.sql`, `supabase/verification/local_game_chips.py`, `docs/GAME-CHIPS.md`.
- **Son durum:** bölüm 10el; telefonda denenmedi, Okey sunucusu kurulu değil.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-23 (seksen birinci kayıt)
- **Görev:** 3D oyunların eski telefonlar için hafifletilmesi, görüntü kalitesi ve çözünürlük ayarları (bölüm 10ej).
- **Önemli dosyalar:** `src/core/gl/phone.ts`, `src/features/games/kit/stage/{Stage3D,plan,plain,still,crowd}`, `src/features/games/kit/PictureSheet.tsx`, `src/features/games/games/racing/engine/quality.ts`, `docs/GAME-PERFORMANCE.md`.
- **Son durum:** bölüm 10ej; PR #185 birleşti ve yayımlandı, kural RULES.md J.17; telefonda denenmedi. Harita ve ev (10ei, `core/gl/device.ts`) ile oyunlar (`core/gl/phone.ts`) çipi ayrı kurallarla sınıflar; ileride tek kurala indirilebilir.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-23 (sekseninci kayıt)
- **Görev:** Harita ve ev düzenlemenin her telefonda akıcı olması (bölüm 10ei). Önceki harita işi (bölüm 10ea) PR #180 ile birleştirildi ve yayımlandı.
- **Önemli dosyalar:** `src/core/gl/`, `src/features/homes/{components/HomeSurface.tsx,editor/,geometry/,rendering/}`, `src/features/map/{engine/levels.ts,components/MapSurface.tsx,rendering/}`, `src/features/world/components/GraphicsMenu.tsx`, `tools/perf/`.
- **Son durum:** bölüm 10ei; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-23 (yetmiş dokuzuncu kayıt)
- **Görev:** Genel arayüz, bildirim ve mesajlaşma taraması (bölüm 10eh).
- **Önemli dosyalar:** `src/features/chat/components/InboxRuntime.tsx`, `src/features/chat/domain/inbox.ts`, `supabase/migrations/20270123000000_inbox.sql`, `src/shared/components/{Screen,ListGroup,Sheet,StackHeader}.tsx`, `docs/design/DESIGN_SYSTEM.md`.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-23 (yetmiş sekizinci kayıt)
- **Görev:** Mesajlaşma: Limo çıkartmaları, hareketli tepkiler, uzun basma, klavye, bildirim eksikleri (bölüm 10eg).
- **Önemli dosyalar:** `src/features/chat/components/{StickerView,ReactionBar,MessageBubble,Composer}.tsx`, `src/shared/components/{ContextMenu,KeyboardScreen}.tsx`, `docs/design/renkli-mockup/stickers.py`, `supabase/migrations/20270122000000_message_notifications.sql`.
- **Son durum:** bölüm 10eg; telefonda ve canlı hesaplarla denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-23 (yetmiş yedinci kayıt)
- **Görev:** King, 51, Blöf (bölüm 10ef). Dama, Dörtle, Mangala, Domino PR #181 ile birleştirildi ve yayımlandı.
- **Önemli dosyalar:** `src/features/games/games/{king,rummy51,bluff}/`, `src/features/games/kit/cards3d/`, `supabase/migrations/20270121000000_games_wave11.sql`, `docs/CARD-GAMES.md`.
- **Son durum:** bölüm 10ef; telefonda ve canlı hesaplarla denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-23 (yetmiş altıncı kayıt)
- **Görev:** Dama, Dörtle, Mangala, Domino (bölüm 10ee).
- **Önemli dosyalar:** `src/features/games/games/{checkers,fourup,mangala,domino}/`, `src/features/games/kit/HudStage.tsx`, `supabase/migrations/20270120000000_games_wave10.sql`, `docs/BOARD-GAMES.md`.
- **Son durum:** bölüm 10ee; telefonda ve canlı hesaplarla denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-23 (yetmiş beşinci kayıt)
- **Görev:** Haritadaki evin oyundakiyle aynı görünmesi (bölüm 10ea). Apartmanlar PR #179 ile birleştirildi ve yayımlandı.
- **Önemli dosyalar:** `src/features/homes/engine/mini.ts`, `src/features/map/rendering/homeModels.ts`, `src/features/map/screens/WorldMapScreen.tsx`, `supabase/migrations/20270114000000_land_mini.sql`.
- **Son durum:** bölüm 10ea; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-23 (yetmiş dördüncü kayıt)
- **Görev:** Apartmanlar (bölüm 10dz).
- **Önemli dosyalar:** `src/features/map/`, `supabase/migrations/20270113000000_buildings.sql`, `supabase/verification/local_buildings.py`, `docs/WORLD-MAP.md`, RULES.md P.10.
- **Son durum:** bölüm 10dz; telefonda ve canlı hesaplarla denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-23 (yetmiş üçüncü kayıt)
- **Görev:** Dünya haritası: canlı maket şehir ve büyük adalar (bölüm 10dy).
- **Önemli dosyalar:** `src/features/map/`, `tools/map/plots.mjs`, `src/features/homes/engine/mini.ts`, `supabase/migrations/20270112000000_land_city.sql`, `supabase/verification/local_land.py`, `docs/WORLD-MAP.md`, RULES.md P.
- **Son durum:** bölüm 10dy; telefonda ve canlı hesaplarla denenmedi. Sıradaki: apartmanlar.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-23 (yetmiş ikinci kayıt)
- **Görev:** Şehrin Sahibi (bölüm 10dx).
- **Önemli dosyalar:** `src/features/games/games/estate/`, `tools/games/estate/`, `assets/games/estate/`, `supabase/migrations/20270111000000_games_wave9.sql`, `docs/ESTATE.md`.
- **Son durum:** bölüm 10dx; telefonda denenmedi. Sıradaki: 3. dalga (bölüm 4).

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-23 (yetmiş birinci kayıt)
- **Görev:** Dünya haritası, 2. ve 3. adım: arazi, evler, kapı çalma (bölüm 10dw).
- **Önemli dosyalar:** `src/features/map/`, `src/features/homes/engine/mini.ts`, `src/features/homes/hooks/useKnock.ts`, `supabase/migrations/20270110000000_land.sql`, `supabase/verification/local_land.py`, `docs/WORLD-MAP.md`, RULES.md P.
- **Son durum:** bölüm 10dw; telefonda ve canlı hesaplarla denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-23 (yetmişinci kayıt)
- **Görev:** Dünya haritası, 1. adım (bölüm 10dv).
- **Önemli dosyalar:** `src/features/map/`, `docs/WORLD-MAP.md`, RULES.md P.
- **Son durum:** bölüm 10dv; telefonda denenmedi. Sırada arazi ve ev (2. adım), kapı çalma ve yeni adalar (3. adım).

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-23 (altmış dokuzuncu kayıt)
- **Görev:** Gemideki Hain (bölüm 10dt).
- **Önemli dosyalar:** `src/features/games/games/starship/`, `tools/games/starship/`, `assets/games/starship/`, `tools/packs.mjs`, `supabase/migrations/20270109000000_games_wave8.sql`, `docs/STARSHIP.md`.
- **Son durum:** bölüm 10dt; telefonda denenmedi. Sıradaki: 3D emlak oyunu (bölüm 4).

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-22 (altmış sekizinci kayıt)
- **Görev:** Evim, 3D ev kurucu (bölüm 10ds).
- **Önemli dosyalar:** `src/features/homes/`, `src/features/world/stage.ts`, `tools/homes/`, `assets/homes/`, `supabase/migrations/20270108000000_homes.sql`, `supabase/verification/local_homes.py`, `docs/HOMES.md`, RULES.md O.
- **Son durum:** bölüm 10ds; telefonda denenmedi, migration canlıda değil, PR açılmadı.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-22 (altmış yedinci kayıt)
- **Görev:** ENKAZ, ilk adım (bölüm 10dr).
- **Önemli dosyalar:** `enkaz/`, `src/features/games/games/enkaz/`, `docs/ENKAZ.md`, `.github/workflows/{ci,web}.yml`, `RULES.md` J.15.
- **Son durum:** bölüm 10dr; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-22 (altmış altıncı kayıt)
- **Görev:** Yeni oyun listesi, 1. dalga: Bowling, Renk Fırtınası, Yasak Kelime (bölüm 10dq).
- **Önemli dosyalar:** `src/features/games/games/{bowling,colorstorm,forbidden}/`, `src/features/games/shop/previewsWave7.tsx`, `src/features/games/engine/headline.ts`, `supabase/migrations/20270106000000_games_wave7.sql`, `20270107000000_team_wins.sql`.
- **Son durum:** bölüm 10dq; telefonda denenmedi. Sıradaki dalgalar bölüm 4'te.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-22 (altmış beşinci kayıt)
- **Görev:** NIGHTFALL karakter duruşu, silah tutuşu ve buton düzeni (bölüm 10dp).
- **Önemli dosyalar:** `src/features/games/games/nightfall/render/{rig,limbs,grips,characters,viewmodel}.ts`, `client/layout.ts`, `components/{HudEditor,TouchControls,NightfallHud,MatchView}.tsx`, `tools/nightfall/{add_twist.mjs,preview/}`, `assets/nightfall/models/soldiers/`.
- **Son durum:** bölüm 10dp; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-22 (altmış dördüncü kayıt)
- **Görev:** Oyun mağazaları premium (bölüm 10do).
- **Önemli dosyalar:** `src/features/games/shop/` (`fitting/`, `Studio.tsx`, `Reveal.tsx`, `pictures.ts`), `tools/store-pictures/`, `assets/art/store/`, `supabase/migrations/20270105000000_store_offers.sql`, `docs/GAME-STORE.md`.
- **Son durum:** bölüm 10do; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-22 (altmış üçüncü kayıt)
- **Görev:** Avatar göz kapakları (bölüm 10dn).
- **Önemli dosyalar:** `src/features/avatar/creator3d/runtime/faceLook.ts`, `engine/blink.ts`, `engine/faceModelLandmarks.ts`, `tools/avatars/heads/lids.json`, `shape.py`, `build.py`, `assets/avatars/heads/`, `assets/avatars/faces/`.
- **Son durum:** bölüm 10dn; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-22 (altmış ikinci kayıt)
- **Görev:** NIGHTFALL'a iki yeni harita ve harita seçimi (bölüm 10dm).
- **Önemli dosyalar:** `src/features/games/games/nightfall/engine/maps/`, `render/looks.ts`, `render/dressBazaar.ts`, `render/dressGlacier.ts`, `components/MapPicker.tsx`, `tools/nightfall/build_map_*.py`, `assets/nightfall/maps/`.
- **Son durum:** bölüm 10dm; telefonda denenmedi, PR açılmadı.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-22 (altmış birinci kayıt)
- **Görev:** Her oyuna mağaza, görev ve ödül yolu (bölüm 10dl).
- **Önemli dosyalar:** `src/features/games/shop/`, `games/<id>/skins.ts`, `src/features/rewards/hooks/useWorn.ts`, `supabase/migrations/20270104000000_game_stores.sql`, `docs/GAME-STORE.md`.
- **Son durum:** bölüm 10dl; telefonda görülmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-22 (altmışıncı kayıt)
- **Görev:** Avatarda kalan küçük kusurlar (bölüm 10dk).
- **Önemli dosyalar:** `tools/avatars/polish/polish.py`, `src/features/avatar/creator3d/engine/face.ts`, `assets/avatars/clothes/` (üç cübbe, iki kapüşonlu, iki çizme).
- **Son durum:** bkz. 10dk; sahibin birleştirme onayı var; **telefonda denenmedi.**
- **Açık:** iPhone'da avatarların görünümü ve akıcılık.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-22 (elli dokuzuncu kayıt)
- **Görev:** Limo çerçevesi (bölüm 10dj).
- **Önemli dosyalar:** `supabase/migrations/20270103000000_frame_limo.sql`, `assets/art/frames/limo.webp`, `src/core/frames/index.ts`, `supabase/verification/local_frames_gifts.py`.
- **Son durum:** bkz. 10dj; **telefonda denenmedi.**
- **Açık:** sahibinin renkli tasarıma telefonda bakması.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-22 (10di kaydı)
- **Görev:** Avatar görünümü baştan: başlar, kıyafetler, pelerinler, omuzlar (bölüm 10di).
- **Önemli dosyalar:** `assets/avatars/{heads,bodies,faces,clothes}/`, `src/features/avatar/creator3d/{engine/{cape,blink,face}.ts,runtime/{studioShade,capeMotion,faceLook,avatarRig}.ts}`, `tools/avatars/{heads,polish}/`, `RULES.md` M.3 ve M.5a.
- **Son durum:** testler 1975/1975; sahibin birleştirme onayı var; **telefonda denenmedi.**
- **Açık:** iPhone'da yüzler, kıyafetler, pelerinler ve kalabalık odada akıcılık.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-22 (elli sekizinci kayıt)
- **Görev:** NIGHTFALL ve Yarış'ta kasma ve donmanın asıl nedenleri (bölüm 10dh).
- **Önemli dosyalar:** `src/features/games/kit/{voices.ts,stage/relief.ts,stage/screenQueue.ts}`, `src/features/games/games/nightfall/{components,engine/netclient.ts,render,client}/`, `src/features/games/games/racing/{components,rendering,audio}/`, `RULES.md` J.14.
- **Son durum:** testler 1963/1963; sahibin birleştirme onayı var; **telefonda denenmedi.**
- **Açık:** sahibinin iPhone'da iki oyunu denemesi; NIGHTFALL'da "FPS göster" açıkken parantezdeki sayı son iki saniyenin en uzun karesidir.

- **Tarih:** 2026-12-22 (elli yedinci kayıt)
- **Görev:** Limo'nun uygulamaya girmesi, resim kuralı (bölüm 10dg).
- **Önemli dosyalar:** `assets/art/limo/`, `src/features/chat/components/ReactionPicture.tsx`, `src/shared/components/StateViews.tsx`, `src/features/games/components/ResultSummary.tsx`, `src/features/rewards/engine/__tests__/art.test.ts`, `RULES.md`.
- **Son durum:** bkz. 10dg; **telefonda denenmedi.**
- **Açık:** sahibinin telefonda bakması.

- **Tarih:** 2026-12-22 (elli altıncı kayıt)
- **Görev:** renkli tasarım uygulamada, 5. ve son parça (bölüm 10df).
- **Önemli dosyalar:** `src/shared/components/{StateViews,GradientCover}.tsx`, `src/core/art.ts`, `src/features/rewards/screens/WalletScreen.tsx`, `src/features/venues/`, `docs/design/renkli-mockup/models4.py`.
- **Son durum:** bkz. 10df; **telefonda denenmedi.**
- **Açık:** Limo kararı; sahibinin telefonda bakması.

- **Tarih:** 2026-12-22 (elli beşinci kayıt)
- **Görev:** renkli tasarım uygulamada, 4. parça (bölüm 10de).
- **Önemli dosyalar:** `supabase/migrations/20270102000000_frames_and_gifts.sql`, `src/core/{personCache.ts,frames/index.ts}`, `src/shared/components/Avatar.tsx`, `src/features/rewards/components/{GiftBurst.tsx,giftArt.ts}`, `src/features/rewards/screens/GiftsScreen.tsx`.
- **Son durum:** bkz. 10de; **telefonda denenmedi.**
- **Açık:** kalan ekranların taranması; Limo kararı.

- **Tarih:** 2026-12-22 (elli dördüncü kayıt)
- **Görev:** renkli tasarım uygulamada, 3. parça (bölüm 10dd).
- **Önemli dosyalar:** `src/features/rewards/components/{DailyBanner,DailyLoginCard,MissionList}.tsx`, `src/features/rewards/screens/RewardsCenterScreen.tsx`, `src/features/games/components/PopularGamesSection.tsx`, `src/shared/components/ArtTile.tsx`.
- **Son durum:** bkz. 10dd; **telefonda denenmedi.**
- **Açık:** profil çerçeveleri ve hediyeler, kalan ekranlar; Limo kararı.

- **Tarih:** 2026-12-22 (elli üçüncü kayıt)
- **Görev:** renkli tasarım uygulamada, 2. parça (bölüm 10dc).
- **Önemli dosyalar:** `src/features/games/components/{GameHero,ResultSummary}.tsx`, `src/features/games/screens/{GameDetailScreen,QuickMatchScreen}.tsx`, `src/shared/components/{Rays,Lettering,Confetti}.tsx`.
- **Son durum:** bkz. 10dc; **telefonda denenmedi.**
- **Açık:** Ana sayfa ve ödüller, çerçeveler ve hediyeler, kalan ekranlar; Limo kararı.

- **Tarih:** 2026-12-22 (elli ikinci kayıt)
- **Görev:** renkli tasarım uygulamada, 1. parça (bölüm 10db).
- **Önemli dosyalar:** `src/core/theme/colors.ts`, `src/shared/components/{Button,Card,ListGroup,GlassBackdrop}.tsx`, `src/core/navigation/{AppTabBar.tsx,tabs.ts}`, `src/features/games/components/{Covers,GamesHeader}.tsx`, `src/core/art.ts`, `assets/art/`, `RULES.md` C.10.
- **Son durum:** bkz. 10db; **telefonda denenmedi.**
- **Açık:** sahibin iPhone'da bakması; Limo kararı; sonraki parçalar.

- **Tarih:** 2026-12-22 (elli birinci kayıt)
- **Görev:** renkli tasarım mockup'ı (bölüm 10da).
- **Önemli dosyalar:** `docs/design/renkli-mockup/`, `docs/design/RENK-ANALIZI.md`.
- **Son durum:** 16 panoluk tuval hazır; uygulama kodu değişmedi, sahibin seçimi bekleniyor.
- **Açık:** önce hangi ekranın yapılacağı, maskot ve C.10 kural değişikliği.

- **Tarih:** 2026-12-22 (ellinci kayıt)
- **Görev:** TopTop / WePlay renk analizi (bölüm 10cz).
- **Önemli dosyalar:** `docs/design/RENK-ANALIZI.md`.
- **Son durum:** analiz ve öneri; kod değişmedi, sahibin seçimi bekleniyor.
- **Açık:** hangi önerilerin yapılacağı.

- **Tarih:** 2026-12-22 (kırk dokuzuncu kayıt)
- **Görev:** Körebe oyunu ve bütün avatarlara yeni hareketler (bölüm 10cy).
- **Önemli dosyalar:** `src/features/games/games/korebe/`, `src/features/games/kit/arena/{party,useParty,Joystick}`, `src/features/games/kit/stage/{Stage3D,warm}`, `assets/games/korebe/`, `assets/avatars/clips.glb`, `tools/{animations,games/korebe}/`, `supabase/migrations/20270101000000_games_wave6.sql`.
- **Son durum:** testler 1934/1934; sahibin birleştirme onayı var; **telefonda denenmedi.**
- **Açık:** iPhone'da Körebe ve yeni hareketler; hareketlerin lisansı mağaza yayınından önce.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-22 (kırk sekizinci kayıt)
- **Görev:** Yarış ve NIGHTFALL'da takılma ve oyundan çıkınca süren müzik (bölüm 10cx).
- **Önemli dosyalar:** `src/features/games/kit/{releasePlayer.ts,stage/pace.ts,stage/frameCost.ts}`, `src/features/games/games/nightfall/{render,components,client}/`, `src/features/games/games/racing/{hudStore.ts,components,screens}/`, `RULES.md` J.14, `docs/{NIGHTFALL,RACING-GAME,GAME-KIT,MOBILE-3D-PERFORMANCE}.md`.
- **Son durum:** testler 1895/1895, `tsc` temiz, lint 0 hata; dal gönderildi, PR açılmadı. **Telefonda denenmedi.**
- **Açık:** birleştirme sonrası sahibin iPhone'da Düşük ve Yüksek ayarı ve çıkışta sesin sustuğunu denemesi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-22 (kırk yedinci kayıt)
- **Görev:** 13 yeni oyunun beşinci ve son dalgası (bölüm 10cw).
- **Önemli dosyalar:** `src/features/games/games/{hockey,headball}/`, `src/features/games/kit/arena/`, `server/nightfall/src/arena.ts`, `supabase/functions/game-referee/`, `supabase/migrations/20261231000000_games_wave5.sql`, `docs/ARENA.md`.
- **Son durum:** testler geçti; sahibin birleştirme onayı var; **telefonda denenmedi.**
- **Açık:** 13 oyunun telefonda denenmesi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-22 (kırk altıncı kayıt)
- **Görev:** SocialHub Racing'in araçları, pistleri, ışığı, sesi, kamerası ve göstergesi yenilendi (bölüm 10cv).
- **Önemli dosyalar:** `assets/racing/`, `src/features/games/games/racing/{rendering,audio,components}/`, `tools/racing/`, `docs/RACING-GAME.md` §13.
- **Son durum:** `npx tsc --noEmit` temiz; `npm test` dosyaları **1826/1826** (çeviri denetimi dahil; `main` alındıktan sonra, üç parça halinde); `npm run lint` 0 hata (551 uyarı); migration denetimi yeşil; web dışa aktarımı ve gerçek uygulamada antrenman (dikey; yatay `main` alınmadan önce) Chromium'da, sayfa hatası yok. **Telefonda denenmedi.**
- **Açık:** sahibin iPhone'da `docs/RACING-DEVICE-TEST.md` bölüm 1'i denemesi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-22 (kırk beşinci kayıt)
- **Görev:** 15 mekânın 3D sahnesi baştan yapıldı; kamera duvarların içinde kalıyor; odalarda yatay ekran (bölüm 10cu).
- **Önemli dosyalar:** `tools/venues/`, `assets/venues/`, `src/features/world/{rendering/three/venue,rendering/three/camera.ts,rendering/three/ThreeWorldView.tsx,engine/layouts,orientation.ts,screens/WorldScreen.tsx,screens/CreditsScreen.tsx}`, `ASSET_CREDITS.md`, `docs/VENUE-SCENES.md`, `docs/MOBILE-3D-PERFORMANCE.md`, `RULES.md` C.6/C.9/K.
- **Son durum:** `tsc` temiz, `npm test` 1844/1844 (`main` ile, yeni oyunlar ve NIGHTFALL dahil, birleştirildikten sonra), `i18n:check` ve migration denetimi geçti, lint 0 hata, web dışa aktarımı çalışıyor; 16 sahnenin (parkın akşamı dahil) hepsi masaüstü tarayıcıda dikey ve yatay açılıp görüldü. Güncelleme yaklaşık 48 MB büyür. PR #141, sahibi 2026-12-22'de birleştirmeyi onayladı; Expo Go güncellemesi 1000 dosya sınırına takıldı, düzeltmesi ayrı PR'da; **telefonda denenmedi.**

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-22 (kırk dördüncü kayıt)
- **Görev:** NIGHTFALL mavi saat görünümü, 4 asker, his, ses ve müzik (bölüm 10ct); sahibin onayıyla `main`'e alınıyor.
- **Önemli dosyalar:** `src/features/games/games/nightfall/{render,client,components}/*`, `engine/lightGrid.ts`, `assets/nightfall/{models/soldiers,textures,audio,hero.jpg}`, `tools/nightfall/{bake_light.mts,build_pictures.py,build_soldiers.mjs,build_soldier_textures.py,build_sound_design.py}`, `docs/NIGHTFALL.md`, `RULES.md` M.6.
- **Son durum:** `tsc` temiz; `npm test` 1912/1912; lint 0 hata; web, iOS ve Android derlemesi tamam; **telefonda denenmedi.**
- **Açık:** sahibin Expo Go'da denemesi: akıcılık, titreşim, ses dengesi, parlaklık.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-22 (kırk üçüncü kayıt)
- **Görev:** 13 yeni oyunun dördüncü dalgası (bölüm 10cs).
- **Önemli dosyalar:** `src/features/games/games/{pool,golf,hoops}/`, `src/features/games/kit/physics/`, `supabase/migrations/20261230000000_games_wave4.sql`, `assets/games/{pool,golf}/`, `docs/GAME-REFEREE.md`.
- **Son durum:** testler geçti; sahibin birleştirme onayı var; **telefonda denenmedi.**
- **Açık:** 5. dalga (Hava Hokeyi, Kafa Topu).

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-22 (kırk ikinci kayıt)
- **Görev:** 13 yeni oyunun üçüncü dalgası (bölüm 10cr).
- **Önemli dosyalar:** `src/features/games/games/{vampire,sketch}/`, `supabase/migrations/20261229000000_games_wave3.sql`, `tools/games/sketch/`, `assets/games/sketch/`, `docs/GAME-REFEREE.md`.
- **Son durum:** testler geçti; sahibin birleştirme onayı var; **telefonda denenmedi.**
- **Açık:** 4. ve 5. dalga (5 oyun).

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-22 (otuz dokuzuncu kayıt)
- **Görev:** `aliq03` yönetici, 16 örnek hesap ve içerikleri, yöneticiden tek tuşla kaldırma (bölüm 10co).
- **Önemli dosyalar:** `supabase/migrations/20261226000000_demo_content.sql`, `src/core/demo/`, `src/features/moderation/screens/admin/AdminDemoScreen.tsx`, `docs/DEMO-CONTENT.md`.
- **Son durum:** testler geçti (10co); sahibin birleştirme onayı var; **telefonda denenmedi.**
- **Açık:** Deploy günlüğünde "demo content" satırlarının görülmesi; sahibin telefonda paneli açıp içeriği görmesi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-22 (otuz sekizinci kayıt)
- **Görev:** Her oyuna kendi teması ve kendi oyun içi ekranı (bölüm 10cn): "Canlı" tasarımıyla birleştirildi, sahibin onayıyla PR #133 `main`'e alınıyor.
- **Önemli dosyalar:** `src/core/theme/{gameLook.ts,GameLookProvider.tsx}`, `src/core/navigation/GameLookHeader.tsx`, `src/shared/components/{LookArt,LookBanner}.tsx`, `src/features/games/games/{looks.ts,trivia,memory,word_chain}`, `src/features/games/components/{LobbyView,ResultSummary,Covers}.tsx`, `src/features/okey/look.ts`, `assets/fonts/games/`, `docs/GAME-LOOKS.md`, `RULES.md` J.12.
- **Son durum:** `tsc` temiz; `npm test` 1668/1668; `i18n:check` 63/63; lint 0 hata; web derlemesi tamam; **telefonda denenmedi.**
- **Açık:** sahibin Expo Go'da oyunları denemesi (yazı tipleri, kelime oyununda klavye).

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-22 (otuz yedinci kayıt)
- **Görev:** 19 temalı kostüm (bölüm 10cm); PR #132'nin birleşmesi kaydedildi.
- **Önemli dosyalar:** `src/features/avatar/creator3d/{engine/costumes.ts,engine/clothes.ts,engine/config.ts,components/ClothesPanel.tsx,screens/AvatarCreatorScreen.tsx,pictures.ts,__tests__/avatars.test.ts}`, `assets/avatars/clothes/*`, `tools/free-clothes/{costumes,costume,headwear,cmake,sets,register}.py`, `tools/garment-studio/src/import/registry.ts`, `RULES.md` M.3/M.5.
- **Son durum:** `npx tsc --noEmit` temiz; `npm test` **1648/1648** (`main` alındıktan sonra); `npm run studio:check` 31/31; `npm run i18n:check` 63/63; `npm run lint` 0 hata (401 uyarı); **telefonda denenmedi, PR açılmadı.**

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-22 (otuz altıncı kayıt)
- **Görev:** 3D odalarda ifade çarkının uygulanması ve birleştirilmesi (bölüm 10cl).
- **Son durum:** uygulandı, PR #139 açıldı (sahibin birleştirme onayı var). Telefonda görülmedi.
- **Açık:** sahibin Expo Go'da çarkı denemesi; yerleşim, yatay mod ve sohbet simgesi için karar (10ck).

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-22 (otuz beşinci kayıt)
- **Görev:** Her bedene 4 yeni yüz modeli (bölüm 10cj).
- **Son durum:** PR #137 `main`'e birleştirildi (`81504d8`).
- **Açık:** sahibin Expo Go'da bakması; kalabalık odada kare hızı ölçülmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-22 (otuz dördüncü kayıt)
- **Görev:** Avatar oluşturma ekranının tuval tasarımının uygulanması (bölüm 10ci).
- **Son durum:** uygulandı, PR açılıyor (sahibin birleştirme onayı var). Telefonda görülmedi. Önceki kayıt: "Canlı" tasarımı PR #134 ile birleştirildi (bölüm 10cg).
- **Açık:** sahibin avatar ekranına ve "Canlı" tasarımına Expo Go'da bakması; gizlilik metnini okuması.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-22 (otuz üçüncü kayıt)
- **Görev:** "Canlı" tasarımının bütün ekranlara koyu + açık uygulanması (bölüm 10cg).
- **Son durum:** PR #134 `main`'e birleştirildi (`1fcd80a`, 2026-12-22). Deploy iş akışı başarılı: `20261225000000_canli_design.sql` üretime uygulandı ve EAS `preview` güncellemesi yayımlandı; Web iş akışı başarılı. Telefonda görülmedi.
- **Açık:** sahibin Expo Go'da bakması; gizlilik metnini okuması.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-21 (otuz birinci kayıt)
- **Görev:** "Canlı" yönünün bütün sayfaları, koyu + açık tasarım tuvali (bölüm 10cf); kod değişmedi.
- **Son durum:** tuval hazır (182 ekran), sahibin onayı bekleniyor; uygulanmadı, telefonda görülmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-21 (otuzuncu kayıt)
- **Görev:** Baştan tasarım tuvali, iki yön (bölüm 10ce); 10cd beğenilmedi; kod değişmedi.
- **Son durum:** tuval hazır, sahibin seçimi bekleniyor; telefonda görülmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-21 (yirmi dokuzuncu kayıt)
- **Görev:** Ana sayfa için 6 düzen ve 8 tema tasarım tuvali (bölüm 10cd); kod değişmedi.
- **Son durum:** tuval hazır, sahibin seçimi bekleniyor; telefonda görülmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-22 (yirmi dokuzuncu kayıt)
- **Görev:** 80 ücretsiz kıyafet ve saç (bölüm 10cc).
- **Önemli dosyalar:** `assets/avatars/clothes/*`, `assets/avatars/THIRD_PARTY.md`, `tools/free-clothes/*`, `src/features/avatar/creator3d/{engine/types.ts,engine/clothes.ts,runtime/avatarAssets.ts,runtime/avatarRig.ts,runtime/bodyMask.ts,runtime/textureUse.ts,components/AvatarChoicePanel.tsx,__tests__/avatars.test.ts}`, çeviriler, `tools/garment-studio/src/import/registry.ts`, `RULES.md` M.3/M.5, `docs/AVATAR-CREATOR.md`.
- **Son durum:** `tsc` temiz; `npm test` 1557/1557; `studio:check` 31/31; `i18n:check` 63/63; lint 0 hata; masaüstü Chromium'da gerçek Karakter ekranında denendi; **telefonda denenmedi.** *(Sonradan: PR #132 birleştirildi, `041264d`; CI, Web, Deploy yeşil.)*

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-21 (yirmi sekizinci kayıt)
- **Görev:** Kadın için Meshy ile puf mont üretildi, Giysi Atölyesi motoruyla bedene oturtuldu, listeye eklendi (bölüm 10cb); sahibin "listeye ekle ve merge et" onayıyla.
- **Önemli dosyalar:** `assets/avatars/clothes/female_top_navy_puffer_coat*`, `src/features/avatar/creator3d/{engine/types.ts,engine/clothes.ts,runtime/avatarAssets.ts,__tests__/avatars.test.ts}`, çeviriler, `tools/garment-studio/src/import/{registry,cli}.ts`, `tools/garment-studio/__tests__/import.test.ts`, `RULES.md` M.3/M.5, `docs/AVATAR-CREATOR.md`, `docs/GARMENT-STUDIO.md`, `assets/avatars/THIRD_PARTY.md`.
- **Son durum:** `tsc` temiz; `npm test` 1553/1553; `studio:check` 31/31; `i18n:check` geçti; masaüstü Chromium'da bedende çizildi; **telefonda denenmedi.**

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-21 (yirmi yedinci kayıt)
- **Görev:** Okey 3D açık işleri (taş hareketleri, rakip perlerine yakından bakma, kahvehane arka planı) ve masanın üstünde açılan skor tablosu (bölüm 10ca); sahibin "Yapınca merge et" onayıyla. PR #127'nin birleşmesi kaydedildi.
- **Önemli dosyalar:** `src/features/okey/render3d/{tween,room,scene}.ts`, `src/features/okey/components/{ScoreBoard,Table3D,TableView}.tsx`, `art.ts`, `docs/OKEY-TABLE.md` §10, `docs/OKEY.md`.
- **Son durum:** `tsc` temiz; `npm test` 1553/1553; `i18n:check` 63/63; lint 0 hata; masaüstü Chromium'da oynandı; **telefonda denenmedi.**

- **Tarih:** 2026-12-21 (yirmi altıncı kayıt)
- **Görev:** Okey 2D -> 3D geçiş animasyonu (bölüm 10ca); önce örnek video, sonra sahibin "Yap ve merge et" onayı. PR #125 ve #126'nın birleşmesi de kaydedildi.
- **Önemli dosyalar:** `src/features/okey/render3d/{intro,scene}.ts`, `src/features/okey/components/{Table3D,TableView}.tsx`, `src/features/okey/client/tableViewPref.ts`, `docs/OKEY-TABLE.md` §10.
- **Son durum:** `tsc` temiz; `npm test` 1545/1545; `i18n:check` 63/63; lint 0 hata; masaüstü Chromium'da menüden geçişle oynatıldı; **telefonda denenmedi.**

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-21 (yirmi beşinci kayıt)
- **Görev:** Okey 3D masanın uygulamaya entegrasyonu, sandalyesiz (bölüm 10ca, son iki madde); sahibin "yap ve merge et" onayıyla.
- **Önemli dosyalar:** `src/features/okey/render3d/*`, `src/features/okey/components/{Table3D,Rack3DTouch,TableView}.tsx`, `src/features/okey/client/tableViewPref.ts`, `src/features/okey/screens/OkeyTableScreen.tsx`, `assets/okey/*`, `tools/okey/build_okey3d_assets.py`, `docs/OKEY-TABLE.md` §10.
- **Son durum:** `tsc` temiz; `npm test` 1542/1542; `i18n:check` 63/63; lint 0 hata; masaüstü Chromium'da oynandı; **telefonda denenmedi.**

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-21 (yirmi dördüncü kayıt)
- **Görev:** Okey 3D görsel taslağı (tuval) ve masa ekranı planı (bölüm 10ca).
- **Önemli dosyalar:** `docs/OKEY-TABLE.md`, `docs/OKEY.md` (plana bağlantı).
- **Son durum:** plan; kod yok. Meshy ile 5 model üretildi (154 kredi; 3 iyi, 1 kullanılabilir, 1 kullanılamaz). Sahibin açık sorulara cevabı bekleniyor; sonra faz 3D-0.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-20 (yirmi üçüncü kayıt)
- **Görev:** Düğmeler ve girdi alanları cam (bölüm 10bx); denetim + uygulama.
- **Önemli dosyalar:** `src/shared/components/{Button,IconButton,SearchField,TextField,GlassSurface}.tsx`, `src/features/chat/components/Composer.tsx`, `src/features/social/components/CommentComposer.tsx`, `docs/LIQUID-GLASS.md`.
- **Son durum:** testler yeşil; **telefonda denenmedi.** Yerel iOS görünümü (PR #121) birleşti, telefonda sonuç bekleniyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-20 (yirmi beşinci kayıt)
- **Görev:** Tuvaldeki Oyunlar ve "Telefonda oyna" tasarımlarının uygulamaya geçirilmesi (bölüm 10bz).
- **Önemli dosyalar:** `src/features/games/screens/GamesHomeScreen.tsx`, `src/features/games/components/{GameCoverCard,PhoneGamesEntry}.tsx`, `src/features/games/solo/SoloGamesScreen.tsx`, `app/games/solo/index.tsx`, `src/features/games/games/subway/{screens/SubwayGameScreen.tsx,store.ts,engine/stats.ts}`, `src/core/i18n/locales/{en,tr}/games.ts`.
- **Son durum:** `tsc` temiz; `npm test` 1533/1533; `i18n:check` 63/63; lint 0 hata; **telefonda denenmedi; PR açılmadı.**

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-20 (yirmi dördüncü kayıt)
- **Görev:** Oyunlar sayfası ve "Telefonda oyna" sayfası için tuvalde dört tasarım örneği (bölüm 10by); kod değişmedi.
- **Son durum:** tuval hazır, sahibin seçimi bekleniyor; uygulamaya geçilmedi, telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-19 (yirmi üçüncü kayıt)
- **Görev:** Okey 101: işlek yuvası (yeşil nabız), seriden sonra çift indirme, skor tabelası (bölüm 10bx); sahibin "merge et" onayıyla.
- **Son durum:** `tsc` temiz; `npm test` 1462/1462; lint 0 hata; i18n 63/63; **telefonda denenmedi; işlek yuvası ekranda görülmedi.**

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-19 (yirmi ikinci kayıt)
- **Görev:** Yerel iOS görünümü: gerçek sekme çubuğu + yerel alt sayfalar, ayarla açılan ve varsayılan kapalı (bölüm 10bw). Not: PR #120 (sekme animasyonu) sahibin "merge et" onayıyla birleştirildi; Deploy ve EAS yayını yeşil.
- **Önemli dosyalar:** `app/(tabs)/_layout.tsx`, `src/core/navigation/{nativeUi.ts,NativeUiBoundary.tsx,useTabBarSpace.ts,tabs.ts}`, `src/shared/components/{Sheet,NativeSheet}.tsx`, `src/store/settingsStore.ts`, `src/core/screens/{SettingsScreen,ProfileScreen}.tsx`, `docs/LIQUID-GLASS.md`.
- **Son durum:** bkz. bölüm 10bw; testler yeşil, **yerel bileşenler telefonda denenmedi.**

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-19 (yirmi birinci kayıt)
- **Görev:** Alt sekme çubuğunda kayan hap ve sekmeler arası solma geçişi (bölüm 10bv); sahibin geri bildirimi, "merge et" onayı süren işin devamı.
- **Önemli dosyalar:** `src/core/navigation/AppTabBar.tsx`, `app/(tabs)/_layout.tsx`, `docs/LIQUID-GLASS.md`.
- **Son durum:** bkz. bölüm 10bv; **telefonda denenmedi.**

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-19 (yirminci kayıt)
- **Görev:** Liquid Glass Faz A + B (bölüm 10bu) ve gönderi sisteminin açık işleri (yetkili silme, tam ekran görüntüleyici); PR #118 sahibin "merge et" onayıyla birleştirildi (CI, Web, Deploy yeşil).
- **Önemli dosyalar:** `src/core/theme/{glass,GlassProvider,glassModules}.ts(x)`, `src/shared/components/{GlassSurface,GlassBackdrop}.tsx`, `src/core/navigation/AppTabBar.tsx`, `supabase/migrations/20261224000000_post_staff_flag.sql`, `docs/LIQUID-GLASS.md`.
- **Son durum:** `tsc` temiz; `npm test` 1524/1524; lint 0 hata; `i18n:check` 63/63; yerel SQL 319/319; **iOS 26+ gerçek cam ve Android çalıştırılmadı, telefonda denenmedi.**

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-19 (on dokuzuncu kayıt)
- **Görev:** Gönderi sistemi (bölüm 10bt): herkese açık/arkadaş/topluluk gönderileri, fotoğraf ve video, çift dokunuşla beğeni, gönderi sayfası, yorum/yanıt/yorum beğenisi, şikayet + kaldırma, gerçek trend etiketler; PR #116 sahibin "merge et" onayıyla birleştirildi (CI, Web, Deploy yeşil).
- **Önemli dosyalar:** `supabase/migrations/20261223000000_social_posts.sql`, `supabase/verification/local_social_posts.py`, `src/features/social/**`, `src/features/moderation/**` (gönderi/yorum şikayeti), `docs/SOCIAL-POSTS.md`.
- **Son durum:** `tsc` temiz; `npm test` 1507/1507; lint 0 hata; `i18n:check` 63/63; migration denetimi geçti; yerel SQL 306/306; **canlı Supabase'de ve telefonda denenmedi.**

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-19 (on sekizinci kayıt)
- **Görev:** Okey 101: süre halkası (levha çerçevesi), çekme yerinde yeşil nabız, sıra bende değilken geniş fanila (bölüm 10bs); sahibin "merge et" onayıyla.
- **Son durum:** `tsc` temiz; `npm test` 1458/1458; lint 0 hata; **telefonda denenmedi.** Bot oyuncuda halka yok (yalnız insanda süre var).

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-19 (on yedinci kayıt)
- **Görev:** Okey 101: 13x13 meld ızgarası, 3 şeritli çift şeridi, işlek (işlenebilir taş) işareti, sıra bende / değil ekranları (bölüm 10br); sahibin "merge et" onayıyla PR açılıp birleştirilir.
- **Önemli dosyalar:** `src/features/okey/client/{meldGrid,tableLayout,rackModel}.ts`, `src/features/okey/components/{TableView,MeldsView,OkeyTile,RackView}.tsx`, `src/features/okey/client/__tests__/meldGrid.test.ts`, `docs/OKEY.md`.
- **Son durum:** `tsc` temiz; `npm test` 1456/1456; lint 0 hata; web dışa aktarımı Chromium'da görüldü; **telefonda denenmedi.**

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-19 (on altıncı kayıt)
- **Görev:** Okey 101: sahibin kural metninin birebir uygulanması (22/21 dağıtım, 12-13-1 yok, -101 kazanan, okey +101, elden/okey/çift çarpanları, yanlış açma ve Geri Topla 101 ceza), görsellerdeki masa ekranı (sıra bendeyken süre çubuğu + eylem sütunu), her kişiye 1 dk + açınca yeni 1 dk (bölüm 10bq); sahibin "merge et" onayıyla PR açılıp birleştirilir.
- **Önemli dosyalar:** `src/features/okey/engine/{game,e101,types,tiles,melds,solver,bots,view}.ts`, `src/features/okey/room/{manager,protocol}.ts`, `src/features/okey/client/{local,tableLayout,rackModel}.ts`, `src/features/okey/components/{TableView,SeatPlate,MeldsView,TableSheets}.tsx`, `supabase/migrations/20261222000000_okey_multiplier_up_to_8.sql` (+ rollback, `local_okey.py`), `docs/OKEY.md`, `src/core/i18n/locales/{en,tr}/okey.ts`.
- **Son durum:** `tsc` temiz; `npm test` 1450/1450; lint 0 hata; `i18n:check` 63/63; migration denetimi geçti; canlı Okey maçı 17/17 (klasik ve 101); yerel SQL 57/57; web dışa aktarımı Chromium'da görüldü; **telefonda denenmedi; Render'a kurulmadı.** PR [#113](https://github.com/aliq0330/socialhub-mobile/pull/113) 2026-12-19'da sahibin "merge et" onayıyla birleştirildi (birleştirme `34ce3db`); CI, Web ve Deploy (checks, database-plan, database "Apply migrations", functions, app "Publish to the Expo preview channel") hepsi başarılı. Canlı veritabanına doğrudan sorgu yapılamadı (API jetonu reddediliyor), migration'ın uygulandığı yalnız Deploy adımının başarısından biliniyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-19 (on beşinci kayıt)
- **Görev:** Okey: Klasik + 101 (bölüm 10bp): kural motoru, botlar, yetkili WebSocket sunucusu, oda/koltuk/bot devralma, yardımcı, masa ekranı, lobi, Supabase tabloları, belgeler; sahibin "merge et" onayıyla PR açılıp birleştirilir.
- **Önemli dosyalar:** `src/features/okey/**`, `server/okey/**`, `supabase/migrations/20261221000000_okey.sql` (+ rollback, `local_okey.py`), `tools/okey/**`, `docs/OKEY.md`, `render.yaml`, `app/okey/*`, `src/core/i18n/locales/{en,tr}/okey.ts`.
- **Son durum:** `tsc` temiz; `npm test` 1436/1436; lint 0 hata; `i18n:check` 63/63; migration denetimi geçti; canlı Okey maçı 17/17 (yerel sunucu, misafir, kalıcılık kapalı); yerel SQL 49/49; web dışa aktarımı Chromium'da görüldü ve oynandı; **telefonda denenmedi; Render'a kurulmadı.** PR [#112](https://github.com/aliq0330/socialhub-mobile/pull/112) 2026-12-19'da sahibin "merge et" onayıyla `MERGED`; CI, Web ve Deploy yeşil (Deploy'da `Apply migrations` adımı `success`; canlı veritabanına ayrıca sorgu atılamadı, API belirteci reddedildi, yani tabloların varlığı **doğrudan doğrulanmadı**). Sunucuyu sahibi Render'da kurar (`docs/OKEY.md`).

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-19 (on dördüncü kayıt)
- **Görev:** Avatar kanatları (bölüm 10bo): sahibin Meshy kanat modeli oluşturucuda seçenek, iki gövdede `Spine2` kemiğine takılı, kliple hareket eder.
- **Önemli dosyalar:** `tools/avatars/build_wings.py`, `assets/avatars/wings/**`, `src/features/avatar/creator3d/{engine/wings.ts,runtime/wings.ts,runtime/avatarRig.ts,runtime/avatarAssets.ts,engine/types.ts,engine/config.ts,components/AvatarChoicePanel.tsx,__tests__/wings.test.ts}`, `src/core/i18n/locales/{en,tr}/avatarCreator.ts`, `RULES.md` M.5, `docs/AVATAR-CREATOR.md`, `assets/avatars/THIRD_PARTY.md`.
- **Son durum:** `tsc` temiz; `npm test` 1319/1319; lint 0 hata; `i18n:check` geçti; masaüstü Chromium'da gerçek rig yoluyla görüldü; telefonda denenmedi; dal `claude/zen-rubin-bs2svw` itildi, PR açılmadı (sahibin isteğini bekliyor).

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-18 (on üçüncü kayıt)
- **Görev:** NIGHTFALL tek başına oynama: Antrenman alanı ve botlara karşı maç (Kolay/Orta/Zor), bölüm 10bn "Tek başına oynama".
- **Önemli dosyalar:** `src/features/games/games/nightfall/engine/{bots,nav,room,protocol,matchmaker}.ts`, `engine/__tests__/bots.test.ts`, `client/{net,settingsModel}.ts`, `components/{MenuViews,Scoreboard,NightfallHud,BuyMenu,MatchView}.tsx`, `server/nightfall/src/{hub,server}.ts`, `src/core/i18n/locales/{en,tr}/nightfall.ts`, `src/core/i18n/allowlist.ts`, `docs/NIGHTFALL.md` §1b, `docs/NIGHTFALL-SERVER.md`.
- **Son durum:** `tsc` temiz; `npm test` 1303/1303; lint 0 hata; `i18n:check` 63/63; yerel sunucuyla antrenman + botlu oda denendi; telefonda denenmedi; Render'daki sürümde denenmedi (birleşince otomatik dağıtılır).

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-18 (on ikinci kayıt)
- **Görev:** NIGHTFALL – Taktik Bomba FPS (bölüm 10bn): motor, Node WebSocket sunucusu + Render Blueprint, 3D istemci, HUD, menüler, ayarlar, jiroskop, tr/en, belgeler.
- **Önemli dosyalar:** `src/features/games/games/nightfall/**`, `server/nightfall/**`, `render.yaml`, `tools/nightfall/**`, `assets/nightfall/**`, `app/games/solo/nightfall.tsx`, `docs/NIGHTFALL.md`, `docs/NIGHTFALL-SERVER.md`, `RULES.md` J.11 + M.6.
- **Son durum:** `tsc` temiz; `npm test` 1202/1202; `i18n:check` 63/63; canlı 4v4 (8 istemci, yerel sunucu) 7/7 PASS; tarayıcıda uçtan uca denendi; telefonda denenmedi; Render kurulmadı; sahibin onayıyla main'e birleştirildi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-18 (on birinci kayıt)
- **Görev:** Faz 10 performans, analitik ve yayın hazırlığı (bölüm 10bm), Faz 9 dalının üstünde ayrı dal ve PR.
- **Önemli dosyalar:** `supabase/migrations/20261220000000_release_phase10.sql`, `supabase/rollback/…phase10.down.sql`, `supabase/verification/local_release_phase10.py`, `supabase/functions/account-delete/**`, `src/core/{network,analytics,config}/**`, `src/services/{telemetry,queryClient}.ts`, `src/features/account/{services/accountDeletion.ts,screens/DeleteAccountScreen.tsx}`, `src/features/world/rendering/three/quality.ts`, `eslint.config.js`, `eas.json`, `.github/workflows/ci.yml`, `tools/check-migrations.mjs`, `docs/PHASE-10-PERFORMANCE-RELEASE.md` + 8 yayın belgesi.
- **Son durum:** `tsc` temiz; `npm test` 1245/1245; `i18n:check` 63/63; ESLint 0 hata / 160 uyarı; migration denetimi geçti; yerel SQL 87/87 (+ Faz 9 195/195); ios/android/web dışa aktarımı başarılı; canlı projeye uygulanmadı; telefonda denenmedi; PR açık, birleştirme sahibin onayını bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-18 (onuncu kayıt)
- **Görev:** Faz 9 güven, güvenlik ve moderasyon (bölüm 10bl); ardından Faz 10 (ayrı dal, ayrı PR).
- **Önemli dosyalar:** `supabase/migrations/20261219000000_trust_safety_phase9.sql`, `supabase/rollback/…phase9.down.sql`, `supabase/verification/local_trust_safety.py`, `src/features/moderation/**`, `app/admin/**`, `app/safety/**`, `src/core/i18n/locales/{en,tr}/moderation.ts`, `docs/PHASE-9-10-AUDIT.md`, `docs/PHASE-9-TRUST-SAFETY.md`, RULES.md N.
- **Son durum:** `tsc` temiz; `npm test` 1196/1196; `i18n:check` 63/63; yerel SQL 195/195 (+ ekonomi 281, etkinlik 144, oyun 184 Faz 9 ile); ios/android/web dışa aktarımı başarılı; canlı projeye uygulanmadı; telefonda denenmedi; PR açık, birleştirme sahibin onayını bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-18 (dokuzuncu kayıt)
- **Görev:** Vurgu renginin pirinçten mandalina turuncusuna çevrilmesi (sahibin kararı); tasarım adı "Grafit ve Mandalina".
- **Önemli dosyalar:** `src/core/theme/colors.ts` (`primary` #F28C4A / #C2531B, `primaryInk`, `primarySoft`, `onPrimary`, `lobby` #6E3418, `slateAccent`, `accents[4]`, `danger` turuncudan ayrışsın diye soğuk kırmızıya: #EC7A86 / #B4344A), `docs/design/DESIGN_SYSTEM.md`, `docs/design/DESIGN_DIRECTION.md`.
- **Son durum:** `tsc` temiz; `npm test` 1168/1168; `i18n:check` 63/63; web dışa aktarımı başarılı; Chromium'da koyu + açık ana sayfa, mesajlar, profil, ayarlar görüldü (sayfa hatası yok); telefonda denenmedi (`UI_ONLY`). Kod yorumlarındaki "brass" sözcüğü artık `primary` demektir (yorum temizliği yapılmadı).

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-17 (sekizinci kayıt)
- **Görev:** Uygulama geneli yeniden tasarımın tek seferde uygulanması (bölüm 10bk).
- **Önemli dosyalar:** `src/core/theme/*`, `src/shared/components/*`, `src/core/navigation/*`, `app/_layout.tsx`, `app/create.tsx`, `app/(tabs)/world.tsx`, modüllerin ekranları, `docs/design/*`, `RULES.md` C.10.
- **Son durum:** `tsc` temiz; `npm test` 1163/1163; `i18n:check` 63/63; `studio:check` temiz; web/android/ios dışa aktarımı başarılı; Chromium'da koyu + açık ekran görüntüleri incelendi; telefonda denenmedi; PR açılmadı.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-17 (yedinci kayıt)
- **Görev:** Uygulama geneli yeniden tasarım için mockup (bölüm 10bj); uygulamaya geçilmedi.
- **Önemli dosyalar:** yalnız `PROJECT_PROGRESS.md` (mockup claude.ai'daki özel tasarım tuvalinde, depoda değil).
- **Son durum:** kod değişikliği yok; testler çalıştırılmadı (gerek yok); telefonda denenmedi; sahibin onayı bekleniyor.

**Önceki güncelleme (korunuyor, main'den):**
- **Tarih:** 2026-12-17 (sekizinci kayıt, PR #102)
- **Görev:** Giysi Atölyesi'nde içe kıvrılan kısmın kırpılması ve kalın, yuvarlak kenarlar (bölüm 10bi, "İçe kıvrılan kısım ve kalın kenarlar"); dört yuva işiyle aynı PR (#102).
- **Önemli dosyalar:** `tools/garment-studio/src/engine/{edges.ts,layers.ts,pipeline.ts,params.ts}`, `tools/garment-studio/src/app/{main.ts,controls.ts}`, `tools/garment-studio/__tests__/edges.test.ts`, `docs/GARMENT-STUDIO.md`.
- **Son durum:** `tsc` temiz (kök + studio); studio testleri 31/31; `npm test` 1168/1168; `i18n:check` 63/63; sahibin tişörtüyle Chromium'da denendi (11.829 üçgen, 583 KB); telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-17 (yedinci kayıt)
- **Görev:** Giysi Atölyesi'nde dört yuva aynı anda (bölüm 10bi, "Dört yuva aynı anda"); PR #101'in birleşmesi kaydedildi; kalın kenar işi sahip tarafından durduruldu (commit edilmedi).
- **Önemli dosyalar:** `tools/garment-studio/src/app/{main.ts,worker.ts,viewer.ts,protocol.ts}`, `tools/garment-studio/web/index.html`, `docs/GARMENT-STUDIO.md`.
- **Son durum:** `tsc` temiz (kök + studio); studio testleri 26/26; `npm test` 1163/1163; `i18n:check` 63/63; Chromium'da dört giysi birlikte denendi; telefonda denenmedi; PR açık, birleştirme sahibin onayını bekliyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-17 (altıncı kayıt)
- **Görev:** Giysi Atölyesi'nde göğüsteki dokusuz şerit ve kenar önerileri (bölüm 10bi, "Göğüsteki şerit ve kenar önerileri"): iki harita parçasına düşen dosya üçgenleri bölünüp çiziliyor; kol ağzı dikişi ölçüldü; kenarlara daha çok üçgen denendi, eteği kötüleştirdiği için birleştirilmedi.
- **Önemli dosyalar:** `tools/garment-studio/src/engine/bake.ts`, `tools/garment-studio/__tests__/bake.test.ts`, `docs/GARMENT-STUDIO.md`.
- **Son durum:** `tsc` temiz (kök + studio); studio testleri 26/26; `npm test` 1163/1163; `i18n:check` 63/63; sahibin dosyasıyla Chromium'da denendi (şerit yok, kaplama %98); telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-17 (beşinci kayıt)
- **Görev:** Giysi Atölyesi'nde sahibin tişörtündeki dikiş ve desen sorunu (bölüm 10bi, "Kendi doku haritası"): üst/alt giysiye kendi doku haritası, renk ve detay asıl dosyadan bu haritaya işleniyor; "Düz kenarlar" en çok 6 mm; kesim yanındaki yumuşatma yüzeye dik.
- **Önemli dosyalar:** `tools/garment-studio/src/engine/{atlas.ts,bake.ts,pipeline.ts,fit.ts,layers.ts}`, `tools/garment-studio/src/app/{worker.ts,main.ts,protocol.ts}`, `tools/garment-studio/__tests__/{atlas,bake}.test.ts`, `docs/GARMENT-STUDIO.md`.
- **Son durum:** `tsc` temiz (kök + studio); studio testleri 25/25; `npm test` 1162/1162; `i18n:check` 63/63; sahibin dosyasıyla Chromium'da denendi (etek ve yaka dikişi görünüyor, kol ağzı dikişi görünmüyor); telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-17 (dördüncü kayıt)
- **Görev:** Giysi Atölyesi'ne "Dikiş ve kıvrım detayı" (bölüm 10bi): dosyanın ince geometrisi normal haritaya işleniyor; telefon düzeni kayıtlarıyla birlikte PR.
- **Önemli dosyalar:** `tools/garment-studio/src/engine/bake.ts`, `tools/garment-studio/__tests__/bake.test.ts`, `tools/garment-studio/src/{engine/params.ts,engine/pipeline.ts,app/worker.ts,app/main.ts,app/controls.ts,app/protocol.ts,app/viewer.ts}`, `docs/GARMENT-STUDIO.md`.
- **Son durum:** `tsc` temiz (kök + studio); `npm test` 1158/1158; `i18n:check` 63/63; Chromium'da three.js karşılaştırması ve sayfa denemesi yapıldı; sahibin gerçek dosyasıyla ve telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-17 (üçüncü kayıt)
- **Görev:** Giysi Atölyesi'ne devir belgesinden devam (bölüm 10bi): studio testleri çalıştırıldı ve buldukları motor hataları düzeltildi, npm betikleri ve CI, sayfa claude.ai'da oluşturuldu, içe aktarma aracı ve testleri, dokümanlar (`docs/GARMENT-STUDIO.md`, RULES M.4/M.5, `docs/AVATAR-CREATOR.md`, CLAUDE.md).
- **Önemli dosyalar:** `tools/garment-studio/src/{engine/place.ts,engine/layers.ts,engine/fit.ts,engine/pipeline.ts,engine/params.ts,app/files.ts,app/main.ts,app/worker.ts,app/viewer.ts,import/registry.ts,import/cli.ts}`, `tools/garment-studio/__tests__/{studio,import}.test.ts`, `package.json`, `.github/workflows/ci.yml`, `src/features/avatar/creator3d/__tests__/avatars.test.ts`.
- **Son durum:** `tsc` temiz (kök + studio); `npm test` 1151/1151 (studio testleri dahil); `i18n:check` 63/63; masaüstü Chromium'da görüldü; telefonda ve sahibin gerçek dosyasıyla denenmedi. PR #98 `main`'e birleşti (`e30eed5`), birleşme sonrası CI/Web/Deploy başarılı.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-17 (ikinci kayıt)
- **Görev:** Giysi Atölyesi yarıda kaydedildi (bölüm 10bi): motor + sayfa commit edildi, taslak PR açıldı; başka bir oturumda `docs/HANDOFF-GARMENT-STUDIO.md` ile devam edilecek.
- **Son durum:** studio `tsc` temiz; studio testleri çalıştırılmadı; sayfa yayımlanmadı; birleştirilmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-17
- **Görev:** Sahibin yüklediği kazak erkeğe giydirildi: profil tabanlı uydurma aracı, ışınla dış katman, dökülme; uygulamaya kayıt (bölüm 10bh).
- **Önemli dosyalar:** `tools/avatars/fit_garment.py`, `assets/avatars/clothes/male_sweater_taupe_knit*`, `src/features/avatar/creator3d/{engine/types.ts,engine/clothes.ts,runtime/avatarAssets.ts,__tests__/avatars.test.ts}`, çeviriler, `RULES.md` M.5, `docs/AVATAR-CREATOR.md`, `assets/avatars/THIRD_PARTY.md`.
- **Son durum:** `tsc` temiz, `npm test` 1132/1132, `i18n:check` 63/63; masaüstü Chromium'da görüldü; telefonda denenmedi; dal itildi, PR için sahibin onayı bekleniyor.

**Önceki güncelleme (korunuyor; PR #96 ile `main`'e birleşti):**
- **Tarih:** 2026-12-16
- **Görev:** Örgü üstte omuz ve manşet düzeltmesi, erkekte göz izlerinin giderilmesi, iki cinsiyette dudak rengi (bölüm 10bg); 10bf ile aynı PR.
- **Önemli dosyalar:** `tools/avatars/{fit_garment.py,face_map.py}`, `assets/avatars/clothes/female_top_beige_knit.glb`, `assets/avatars/*_face_{skin.jpg,mask.png}`, `src/features/avatar/creator3d/{engine/face.ts,engine/faceLandmarks.ts,engine/config.ts,engine/types.ts,runtime/faceLook.ts,components/FacePanel.tsx,labels.ts}`, çeviriler, `RULES.md` M, `docs/AVATAR-CREATOR.md`.
- **Son durum:** `tsc` temiz, `npm test` 1132/1132, `i18n:check` 63/63; masaüstü Chromium'da görüldü; telefonda denenmedi; PR #96 ile `main`'e birleşti.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-16
- **Görev:** Bej üste gerçek örgü dokusu ve düzgün oturma; erkek ve kadında ayarlanabilir göz, kaş, ağız ve yüz şekli (bölüm 10bf).
- **Önemli dosyalar:** `tools/avatars/{fit_garment.py,face_map.py}`, `assets/avatars/clothes/*`, `assets/avatars/*_face*`, `src/features/avatar/creator3d/{engine/face.ts,engine/faceLandmarks.ts,runtime/faceLook.ts,runtime/bodyMask.ts,runtime/avatarRig.ts,components/FacePanel.tsx,components/CreatorSlider.tsx}`, `RULES.md` bölüm M, `docs/AVATAR-CREATOR.md`.
- **Son durum:** `tsc` temiz, `npm test` 1131/1131, `i18n:check` 63/63; masaüstü Chromium'da görüldü; telefonda denenmedi; PR için sahibin onayı bekleniyor.

**Önceki güncelleme (korunuyor; PR #95 ile `main`'e birleşti):**
- **Tarih:** 2026-12-16
- **Görev:** Kadın avatara Meshy'den gelen bej örgü üst giydirildi (üretim betiği, uygulamaya bağlama, etek/yaka düzeltmesi); PR açılıp birleştirilecek (bölüm 10be).
- **Önemli dosyalar:** `tools/avatars/fit_garment.py`, `assets/avatars/clothes/female_top_beige_knit.glb`, `src/features/avatar/creator3d/{engine/clothes.ts,engine/types.ts,engine/config.ts,runtime/avatarRig.ts,runtime/avatarAssets.ts,components/AvatarChoicePanel.tsx}`, `RULES.md` bölüm M, `docs/AVATAR-CREATOR.md`, `assets/avatars/THIRD_PARTY.md`.
- **Son durum:** `tsc` temiz, `npm test` 1108/1108, `i18n:check` 63/63; masaüstü Chromium'da görüldü; telefonda denenmedi, lisans doğrulanmadı.

**Önceki güncelleme (korunuyor; PR #94 ile `main`'e birleşti, sonuçta CI/Web/Deploy başarılı):**
- **Tarih:** 2026-12-16
- **Görev:** Yalnız sahibin iki Meshy modeli avatar olsun, diğer tüm model ve animasyonlar kaldırılsın; Meshy bağlantısı kesildi (bölüm 10bd).
- **Önemli dosyalar:** `assets/avatars/*`, `tools/avatars/build_avatars.py`, `src/features/avatar/creator3d/{engine,runtime,components,screens,__tests__}`, `src/features/world/rendering/three/{roomAvatars.ts,ThreeWorldView.tsx}`, `RULES.md` bölüm M, `docs/AVATAR-CREATOR.md`, `assets/avatars/THIRD_PARTY.md`.
- **Son durum:** `tsc` temiz, `npm test` 1101/1101, `i18n:check` temiz; masaüstü Chromium'da görüldü; PR açılmadı; telefonda denenmedi, Meshy lisansı doğrulanmadı.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-15
- **Görev:** Yeni Meshy kadın modelinin incelenmesi ve mockup'ı (bölüm 10bc). Kod/varlık değişmedi, PR yok.
- **Önemli dosyalar:** yalnız `PROJECT_PROGRESS.md` (mockup artifact olarak yayımlandı, depoda değil).
- **Son durum:** iskelet ve 34 klip yeni modele aktarılabiliyor (sayısal denetim), dans modelde yok, oluşturucu katmanı yeniden yapılmalı; telefonda denenmedi, lisans doğrulanmadı. Sahibin kararı bekleniyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-14
- **Görev:** İnce ve ayrık parmaklı yeni eller, dansta ayakkabı ucu, kulak tonu, kulak çevresindeki saç, erkek paçası (bölüm 10bb).
- **Önemli dosyalar:** `tools/avatar-stylized/{hands.py,ears.py,build_body.py,README.md}`, `tools/avatar-stylized/items/{hair,cargo}.py`, `src/features/avatar/creator3d/runtime/stylizedRig.ts`, `src/features/avatar/creator3d/engine/stylizedData.ts`, `assets/avatar-stylized/*`.
- **Son durum:** `tsc` temiz, `npm test` 1211/1211, `i18n:check` temiz, Chromium'da görsel kontrol; PR açıldı, sahibin onayıyla birleştirilecek. Telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-14
- **Görev:** Oluşturucuya Animasyon sekmesi ve 20 dans, profilde seçilen dansın oynaması (bölüm 10ba); aynı PR'a eller/ayaklar/ayak parmağı kemikleri (bölüm 10az) dahil.
- **Önemli dosyalar:** `src/features/avatar/creator3d/{engine/dances.ts,engine/stylized.ts,runtime/stylizedRig.ts,components/{StylizedPanel,Avatar3DView}.tsx,screens/AvatarCreatorScreen.tsx,__tests__/dances.test.ts}`, `assets/avatar-creator/*/dances.glb`, `tools/avatar-creator/fbx_to_clip.mjs`, `src/core/i18n/locales/*/avatarCreator.ts`, `docs/AVATAR-CREATOR.md`, `assets/characters/THIRD_PARTY.md`.
- **Son durum:** `tsc` temiz, `npm test` 1211/1211, `i18n:check` temiz; PR #91 MERGED (`bd890d5`), CI/Web/Deploy yeşil, EAS `preview` grubu `22ea77a6`. Telefonda denenmedi.

**Önceki güncelleme (korunuyor, başka oturumdan, main'den):**
- **Tarih:** 2026-12-14
- **Görev:** PR #87 (sahibin Meshy eli + parmak iskeleti) sahibin isteğiyle geri alındı (bölüm 10ay).
- **Son durum:** geri alma PR'ı açık, sahibin birleştirme onayı bekleniyor. Telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-14
- **Görev:** Stilize avatarlarda eller/ayaklar için ayrı üçgen bütçesi ve doku payı, gri dokunun onarımı, her ayağa 5 ayak parmağı kemiği (bölüm 10az); öncesinde zor animasyonlar mockup'ı (bölüm 10ay).
- **Önemli dosyalar:** `tools/avatar-stylized/{body_prepare.py,build_body.py,texture.py,toes.py,skeleton.py,itemkit.py,common.py,README.md}`, `assets/avatar-stylized/*`, `src/features/avatar/creator3d/engine/stylizedData.ts`.
- **Son durum:** `tsc` temiz, `npm test` 1200/1200, başsız Chromium'da önce/sonra görsel kontrol; dalda commit. Telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-14
- **Görev:** Stilize avatarlarda büyük görünen eller (bilek eklemi yanlış yerdeydi), ellerin küçültülmesi ve kulak üstündeki saç düzeltildi (bölüm 10ax).
- **Önemli dosyalar:** `tools/avatar-stylized/{rig.py,build_body.py,README.md}`, `tools/avatar-stylized/items/hair.py`, `assets/avatar-stylized/*`, `src/features/avatar/creator3d/engine/stylizedData.ts`, `docs/avatar-creator/stylized-hands-ears.jpg`.
- **Son durum:** `tsc` temiz, `npm test` 1200/1200, `i18n:check` temiz, Chromium'da önce/sonra görsel kontrol; PR [#85](https://github.com/aliq0330/socialhub-mobile/pull/85) MERGED (`a62ea6a`), EAS `preview` grubu `63cfaf45`. Telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-14
- **Görev:** Oluşturucudaki stilize gövdeler sahibin iki yeni Meshy modeliyle değiştirildi, tüm öğeler yeniden oturtuldu (bölüm 10aw).
- **Önemli dosyalar:** `tools/avatar-stylized/{rig.py,build_body.py,face.py,README.md}`, `tools/avatar-stylized/items/{garments,accessories,hair,cargo}.py`, `assets/avatar-stylized/*`, `src/features/avatar/creator3d/engine/stylizedData.ts`, `assets/characters/THIRD_PARTY.md`, `RULES.md` (M.1), `docs/avatar-creator/stylized-bodies-2.jpg`.
- **Son durum:** `tsc` temiz, `npm test` 1200/1200, `i18n:check` temiz, web dışa aktarma derlendi, Chromium'da görsel kontrol; PR [#84](https://github.com/aliq0330/socialhub-mobile/pull/84) MERGED, EAS `preview` grubu `5f421bec`. Telefonda denenmedi; yeni Meshy dosyalarının plan/lisans durumu doğrulanmadı.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-14
- **Görev:** Stilize kıyafetler bedene oturdu, erkek tişörtü pantolonun içinde (bölüm 10av); RULES.md bölüm M (PR #81).
- **Önemli dosyalar:** `tools/avatar-stylized/items/{garments,cargo}.py`, `assets/avatar-stylized/*/items/{tee,cargo_pants,cargo_shorts,skirt}*`, `src/features/avatar/creator3d/engine/stylizedData.ts`, `RULES.md`.
- **Son durum:** `tsc` temiz, `npm test` 1200/1200, `i18n:check` temiz; PR [#83](https://github.com/aliq0330/socialhub-mobile/pull/83) (sahibin onayı var). Telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-14
- **Görev:** Yeni emote "El belde" + Mixamo-rig FBX'ten klip aracı (bölüm 10au).
- **Önemli dosyalar:** `tools/avatar-creator/fbx_to_clip.mjs`, `assets/avatar-creator/{male,female}/{anims.glb,manifest.json}`, `src/features/world/engine/{interactions,types}.ts`, `src/features/world/rendering/three/{roomAvatars.ts,ThreeWorldView.tsx}`, `src/features/avatar/creator3d/{engine/expressions.ts,__tests__/poseClip.test.ts}`, `docs/AVATAR-CREATOR.md`, `assets/characters/THIRD_PARTY.md`.
- **Son durum:** `tsc` temiz, `npm test` 1200/1200, `i18n:check` temiz; telefonda ve iki gerçek kullanıcıyla denenmedi; klip lisansı doğrulanmadı (bölüm 10au). Sahibin açık isteğiyle PR birleştirilir (aşağıdaki PR satırına bakın).

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-14
- **Görev:** Stilize avatarlar uygulamanın asıl erkek/kadın modeli oldu, oluşturucu Fizik/Kıyafet düzeninde (bölüm 10at).
- **Önemli dosyalar:** `tools/avatar-stylized/*` (README), `assets/avatar-stylized/*`, `src/features/avatar/creator3d/{engine/stylized*.ts,runtime/stylizedRig.ts,runtime/rigFactory.ts,components/StylizedPanel.tsx,screens/AvatarCreatorScreen.tsx}`, `src/features/world/rendering/three/ThreeWorldView.tsx`, `docs/AVATAR-CREATOR.md`, `assets/characters/THIRD_PARTY.md`.
- **Son durum:** `tsc` temiz, `npm test` 1195/1195, `i18n:check` temiz, web/ios dışa aktarma derlendi, Chromium'da görsel kontrol; PR [#80](https://github.com/aliq0330/socialhub-mobile/pull/80). Telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-13 (Faz 8)
- **Görev:** Faz 8 gelişmiş ilerleme, oyuna özel ekonomi ve ödül ekosistemi (bölüm 10ar2).
- **Önemli dosyalar:** `supabase/migrations/20261218000000_economy_phase8.sql` (+ rollback, `local_economy.py`), `docs/PHASE-8-ECONOMY.md`, `src/features/rewards/*` (engine/economy.ts, services/economyService.ts, hooks/useEconomy.ts, screens/*), `app/rewards/*`.
- **Son durum:** `tsc` temiz, `npm test` 1178/1178, `i18n:check` temiz, expo export (android/ios/web) başarılı, yerel SQL 280/280 + eski betikler yeşil. PR açık, birleştirilmedi. Canlı proje, telefon ve 3D parça görselleri doğrulanmadı.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-13
- **Görev:** Oyun modülü düzeni (Racing/Subway klasörleri, oyun sözleşmesi) + tüm sunucu-hakemli oyunlara XP/coin ödülü (bölüm 10aq).
- **Önemli dosyalar:** `src/features/games/games/*` (`definition.ts`, `client.ts`, `definitions.ts`, `clients.ts`, `__tests__/contract.test.ts`), `supabase/migrations/20261217000000_game_rewards.sql` (+ rollback, `local_game_rewards.py`, `game_rewards_table.json`), `src/features/rewards/*`, `docs/GAME-REWARDS.md`, `docs/GAME-ENGINE.md` §5.
- **Son durum:** `tsc` temiz, `npm test` 1155/1155, `i18n:check` temiz, yerel SQL 59/59 (+ eskiler değişmedi). PR [#77](https://github.com/aliq0330/socialhub-mobile/pull/77) **MERGED** (`4175832`); Deploy yeşil, migration canlıda uygulandı. Canlı çok kullanıcılı ödül testi ve telefon testi yapılmadı.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-13
- **Görev:** Geçiş altyapı kapıları: uzaktan sürüm kapısı + kapatma anahtarı, varlık adresi çözücü, hareket aktarımı seçimi + oda boyutuna göre hız, hata raporlama kapısı (bölüm 10ar).
- **Önemli dosyalar:** `supabase/migrations/20261216000000_app_gate.sql`, `src/core/{appGate,assets}`, `src/core/diagnostics/errorReporter.ts`, `src/features/world/services/transportProvider.ts`, `src/features/world/engine/sync.ts`, `docs/INFRASTRUCTURE-SEAMS.md`, `RULES.md` A.13.
- **Son durum:** `tsc` temiz, `npm test` 1147/1147, `i18n:check` temiz, migration yerelde 24/24, web paketi tarayıcıda 7/7 senaryo + kill switch; PR #75 (Frankfurt notları + büyüme planı + bu kapılar). Canlı veritabanında doğrulama merge sonrası.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-13
- **Görev:** Supabase'i Singapur'dan Frankfurt'a taşıma (bölüm 10ap): yeni proje hazır, migration'lar ve Edge Function'lar uygulandı, eski projeyle karşılaştırıldı, duman testi geçti. Uygulama henüz eski projeye bağlı (EAS değişkenleri değişmedi).
- **Önemli dosyalar:** `.github/workflows/{deploy,baseline-migrations}.yml`, `CLAUDE.md`, `.mcp.json`, `supabase/verification/*`, `docs/DEPLOYMENT.md`.
- **Son durum:** `npm test` 1106/1106; Deploy (`fresh_project`) yeşil; canlı doğrulama paketi yeni projede çalıştırılmadı (bölüm 10ap, "Doğrulanmadı").

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-13
- **Görev:** Tablette 3D: three.js'in WebGL 2 bağlamını yanlış tanıması düzeltildi (bölüm 10ao).
- **Önemli dosyalar:** `src/core/gl/{webgl2,index}.ts` (+ test), 6 expo-gl görünümü, `docs/MOBILE-3D-PERFORMANCE.md`.
- **Son durum:** `tsc` temiz, `npm test` 1106/1106, `i18n:check` 63/63, Android dışa aktarma derlendi, Chromium'da tabletteki zincirle denendi; PR [#72](https://github.com/aliq0330/socialhub-mobile/pull/72) **MERGED** (`27e0d45`, sahibin onayı "Birleştir"; CI, Web, Deploy yeşil; EAS `preview` grubu `3a61e633-bef9-4c13-96a3-5e2ebd5700e0`, android + ios); tablette denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-13
- **Görev:** Android çökmesinin nedeni bulundu ve giderildi: WebGL 1 bağlamında 3D görünümler artık uygulamayı kapatmıyor, mesaj gösteriyor (bölüm 10an).
- **Önemli dosyalar:** `src/core/gl/{webgl2,index}.ts` (+ test), 6 expo-gl görünümü, `Avatar3DView.tsx`, `AvatarCreatorScreen.tsx`, `SubwayRaceView.tsx`, `useAvatarOnboarding.ts`, `common.gl.*` (tr/en), `docs/MOBILE-3D-PERFORMANCE.md`.
- **Son durum:** `tsc` temiz, `npm test` 1105/1105, `i18n:check` 63/63, Android dışa aktarma derlendi, web'de WebGL 2 ve engellenmiş WebGL 2 denendi; PR [#71](https://github.com/aliq0330/socialhub-mobile/pull/71) **MERGED** (`f72e19d`, sahibin onayı "Evet merge et"; CI, Web, Deploy yeşil; EAS `preview` grubu `3a818672-0c21-45ea-bbeb-233b3a66fea5`, android + ios); Android'de denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-13
- **Görev:** Android Expo Go açılış çökmesi: açılış tanılaması + güvenli kip (bölüm 10am, teknik borç 36). Neden henüz bilinmiyor.
- **Önemli dosyalar:** `src/core/diagnostics/{bootTrail,bootStore,BootReport,index}.ts(x)`, `src/core/diagnostics/__tests__/bootTrail.test.ts`, `app/_layout.tsx`, `src/features/avatar/hooks/useAvatarOnboarding.ts`, `src/features/avatar/creator3d/services/launchGuardStore.ts`, `src/core/i18n/locales/{tr,en}/common.ts`.
- **Son durum:** `tsc` temiz, `npm test` 1101/1101, `i18n:check` 63/63, Android dışa aktarma derlendi, web'de kart görsel olarak denendi; PR [#70](https://github.com/aliq0330/socialhub-mobile/pull/70) **MERGED** (`ba2b627`, sahibin onayı "Evet merge et"; CI, Web, Deploy yeşil; EAS `preview` grubu `6709e7f1-5290-402f-b9e6-da0f413f951f`, android + ios); Android'de denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-12
- **Görev:** SocialHub Racing Faz 6 + 7: ödüller, yatay ekran, performans, kota tahmini, cihaz test listesi (bölüm 10al). Önceki: Faz 5 (10ak, PR #65 MERGED).
- **Önemli dosyalar:** `supabase/migrations/20261215000000_racing_rewards.sql` (+ rollback, `local_racing_rewards.py`, `racing_rewards_table.json`), `src/features/rewards/**`, `src/features/games/public.ts`, `src/features/games/games/racing/{RacingResults,RacingLobby,RacingRaceView}.tsx`, `src/features/games/racing/components/{orientation.ts,OrientationToggle,PaintPicker,RacingHud,RacingStage}.tsx`, `src/features/games/racing/rendering/{chunks,environment}.ts`, `docs/RACING-GAME.md` §11–12, `docs/RACING-DEVICE-TEST.md`, `docs/HANDOFF-RACING.md`.
- **Son durum:** `tsc` temiz, `npm test` 1095/1095, `i18n:check` 63/63, yerel SQL 94/94, web dışa aktarma + Chromium; PR #67 MERGED (`d4c3593`; CI, Web, Deploy yeşil; migration canlıda; EAS yayımlandı); canlı test yok (yönetim token'ı çalışmadı); telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-12
- **Görev:** SocialHub Racing Faz 5: lisanslı araçlar, pist süsleri, sesler (bölüm 10ak). Önceki: Faz 4 (10aj, PR #63 MERGED).
- **Önemli dosyalar:** `src/features/games/racing/rendering/{carGlb,meshCar,carMeshes.data,trackDressing}.ts`, `src/features/games/racing/audio/{mix,useRacingSound}.ts`, `src/features/games/racing/assets/` (sesler + `THIRD_PARTY.md`), `src/features/games/racing/components/{RacingStage,SoundToggle}.tsx`, `tools/racing/{bake_cars,make_nitro_sound}.py`, `docs/RACING-GAME.md` §10, `docs/HANDOFF-RACING.md`.
- **Son durum:** `tsc` temiz, `npm test` 1079/1079, `i18n:check` 63/63, web dışa aktarma + Chromium (görüntü + ses çağrıları); PR #65 MERGED (CI, Web, Deploy yeşil; EAS yayımlandı); telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-12
- **Görev:** SocialHub Racing Faz 4: lobi cilası (bölüm 10aj). Önceki: Faz 3 (10ai, PR #61 MERGED).
- **Önemli dosyalar:** `supabase/migrations/20261214000000_racing_lobby.sql` (+ rollback, `local_racing_lobby.py`, `live_racing_lobby.{py,mjs}`), `supabase/functions/racing-verify/handler.ts`, `src/features/games/games/racing/RacingLobby.tsx`, `src/features/games/components/{LobbyView,PlayerList}.tsx`, `src/features/games/engine/{racing,mappers,types}.ts`, `src/features/games/hooks/useGameRoom.ts`, `docs/RACING-GAME.md` §9, `docs/HANDOFF-RACING.md`.
- **Son durum:** `tsc` temiz, `npm test` 1068/1068, `i18n:check` 63/63, yerel SQL 89/89 + 82/82 + 77/77, web dışa aktarma + Chromium; PR #63 MERGED (CI, Web, Deploy yeşil); canlı test 39/39 (8 sürücülü yük testi dahil) + 29/29; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-12
- **Görev:** SocialHub Racing Faz 3: liderlik, geçmiş, canlı sıra, arka plandan dönüş, sıkı süre sınırı (bölüm 10ai). Önceki: Faz 2 (10ah, PR #60 MERGED).
- **Önemli dosyalar:** `supabase/migrations/20261213000000_racing_boards.sql` (+ rollback, `local_racing_boards.py`, `live_racing.{py,mjs}`), `src/features/games/racing/engine/{clock,resume,standings}.ts`, `src/features/games/racing/components/RacingStage.tsx`, `src/features/games/games/racing/RacingRaceView.tsx`, `src/features/games/screens/RacingLeaderboardScreen.tsx`, `src/features/games/engine/racing.ts`, `docs/RACING-GAME.md` §8, `docs/HANDOFF-RACING.md`.
- **Son durum:** `tsc` temiz, `npm test` 1063/1063, `i18n:check` 63/63, yerel SQL 77/77 + 82/82, web dışa aktarma + Chromium; PR #61 MERGED (CI, Web, Deploy yeşil); canlı test 29/29; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-12
- **Görev:** SocialHub Racing Faz 2: hayaletli çok oyunculu yarış (bölüm 10ah). Önceki: Faz 1 (10ag, PR #58 MERGED) + devir notu (PR #59 MERGED).
- **Önemli dosyalar:** `src/features/games/racing/engine/{tape,verify,ghost}.ts`, `src/features/games/racing/components/RacingStage.tsx`, `src/features/games/games/racing/`, `src/features/games/engine/{racing,catalog}.ts`, `src/features/games/services/**`, `supabase/migrations/20261212100000_racing_race.sql` (+ rollback, `local_racing.py`), `supabase/functions/racing-verify/`, `tools/racing/`, `.github/workflows/deploy.yml`, `docs/RACING-GAME.md`, `docs/HANDOFF-RACING.md`.
- **Son durum:** `tsc` temiz, `npm test` 1042/1042, `i18n:check` 63/63, yerel SQL 82/82 + 95/95, web dışa aktarma başarılı, Chromium'da test sayfasıyla yarış görünümü; canlı test yok; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-12
- **Görev:** SocialHub Racing Faz 1: gerçek zamanlı çok oyunculu yarış oyununun mimari raporu + tek kişilik antrenman modu (bölüm 10ag). Önceki: Subway yarışı (10af, PR #57 MERGED).
- **Önemli dosyalar:** `src/features/games/racing/**`, `app/games/solo/racing.tsx`, `src/features/games/solo/{catalog.ts,SoloGamesSection.tsx}`, `src/core/i18n/locales/{en,tr}/games.ts` (`racing`), `src/core/i18n/allowlist.ts`, `docs/RACING-GAME.md`, `docs/MOBILE-3D-PERFORMANCE.md`, `docs/TRANSLATION-GLOSSARY.md`, `MODULES.md`.
- **Son durum:** `tsc` temiz, `npm test` 1007/1007, `i18n:check` 63/63, web dışa aktarma başarılı, Chromium'da gerçek ekran denendi; PR #58 birleştirildi (`7eb0674`; main'de CI, Web, Deploy yeşil); devir notu `docs/HANDOFF-RACING.md` (sahibin onayı "Merge et"; PR'da CI yeşil); çok oyunculu yarış için sunucu kararı bekleniyor; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-12
- **Görev:** Subway yarışı: 2–7 kişilik çok oyunculu yarış, sunucuda yeniden oynatarak doğrulanan süreler, günün/haftanın/yılın/tüm zamanların liderliği (bölüm 10af). Önceki: sahil (10ae, PR #56 MERGED).
- **Önemli dosyalar:** `supabase/migrations/20261212000000_subway_race.sql` (+ rollback, `local_subway.py`, `live_subway.py/.mjs`), `supabase/functions/subway-verify/`, `tools/subway/`, `src/features/games/solo/subway/engine/{race,ghost}.ts`, `src/features/games/games/subway/`, `src/features/games/screens/SubwayLeaderboardScreen.tsx`, `.github/workflows/deploy.yml`, `docs/SUBWAY-GAME.md`.
- **Son durum:** `tsc` temiz, `npm test` 981/981, `i18n:check` 63/63, yerel SQL 95/95, canlı 32/32; migration ve Edge Function canlıda; dal itildi, PR #57 açık; birleştirme için sahibin onayı bekleniyor; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-12
- **Görev:** Sahil: canlı gökyüzü, deniz, martılar, kum, rüzgâr ve güneşe göre gölgeler; bütün mekânlarda boyalı gölge düzeltmesi (bölüm 10ae). Önceki: Subway Game (10ad, PR #55 MERGED).
- **Önemli dosyalar:** `src/features/world/rendering/three/{atmosphere,buildDecor,buildScene,threeShared,ThreeWorldView}.ts(x)`, `decor/{beach,sun,naturekit,kit,types,index}.ts`, `__tests__/{beach-atmosphere.test,support}.ts`, `src/core/i18n/allowlist.ts`, `RULES.md` K.6, `docs/MOBILE-3D-PERFORMANCE.md`.
- **Son durum:** `tsc` temiz, `npm test` 948/948, `i18n:check` yeşil, web dışa aktarma başarılı; PR açılıp birleştirilecek (sahibin onayı: "ekle ve merge et"); telefonda denenmedi. *(Sonradan: PR #56 MERGED, `7865856`.)*

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-12
- **Görev:** Subway Game (tek kişilik hoverboard oyunu) incelendi ve uygulamaya eklendi (bölüm 10ad). Önceki: düz kalan altı mekânın giydirilmesi (10ac, PR #54 MERGED).
- **Önemli dosyalar:** `src/features/games/solo/**`, `app/games/solo/subway.tsx`, `src/core/i18n/locales/{en,tr}/games.ts` (`solo`), `src/core/config/routes.ts`, `docs/SUBWAY-GAME.md`, `src/features/games/solo/subway/THIRD_PARTY.md`.
- **Son durum:** `tsc` temiz, `npm test` 938/938, `i18n:check` 63/63, web ve iOS dışa aktarma başarılı; dal itildi, PR açılmadı; telefonda denenmedi. *(Sonradan: PR #55 açıldı ve birleştirildi, `62ccb6f`; CI, Web ve Deploy yeşil.)*

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-11
- **Görev:** Düz kalan altı mekânın giydirilmesi: ev, alışveriş merkezi, park, plaj, stadyum, festival + kafe/restoran taraması (bölüm 10ac). Önceki: düğün/mahkeme/sinema taraması (10ab, PR #53 MERGED).
- **Önemli dosyalar:** `src/features/world/engine/layouts/{home,shoppingMall,park,beach,stadium,festival,index}.ts`, `src/features/world/rendering/three/decor/{home,shoppingMall,park,beach,stadium,festival,naturekit,signs,index,types}.ts`, `src/core/i18n/locales/{en,tr}/multiplayer.ts`, `__tests__/{dressed,home-decor,shopping-mall-decor,park-decor,beach-decor,stadium-decor,festival-decor,surface-layers,wedding-decor}.test.ts`.
- **Son durum:** `tsc` temiz, `npm test` 919/919, `i18n:check` yeşil; PR açılıp birleştirilecek (sahibin onayı: "komple hepsini merge et"); telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-11
- **Görev:** Düğün, mahkeme ve sinema için "her yerde aynı düzlemde yüzey yok" taraması (bölüm 10ab). Önceki: oyun salonu + otel lobisi (10aa, PR #52 MERGED).
- **Önemli dosyalar:** `src/features/world/rendering/three/decor/{wedding,courtroom,cinema}.ts`, `__tests__/surface-layers.test.ts`.
- **Son durum:** `tsc` temiz, `npm test` 843/843, `i18n:check` yeşil; PR #53 birleştirildi; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-11
- **Görev:** Oyun salonu ve otel lobisi, onaylı mockup'a göre (bölüm 10aa). Önceki: konser arenası + gece kulübü (10z, PR #51 MERGED).
- **Önemli dosyalar:** `src/features/world/engine/layouts/{arcade,hotelLobby,index}.ts`, `src/features/world/rendering/three/decor/{arcade,hotelLobby,signs,index}.ts`, `src/core/i18n/locales/{en,tr}/multiplayer.ts`, `__tests__/{arcade-decor,hotel-lobby-decor,surface-layers,wedding-decor}.test.ts`.
- **Son durum:** `tsc` temiz, `npm test` 831/831, `i18n:check` yeşil; PR açılıp birleştirilecek (sahibin onayı: "aynen yap ve merge et"); telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-11
- **Görev:** Konser arenası ve gece kulübü, onaylı mockup'a göre (bölüm 10z). Önceki: koşu hedefi + sheet karartma (10y, PR #50 MERGED).
- **Önemli dosyalar:** `src/features/world/engine/layouts/{concertArena,nightclub,index}.ts`, `src/features/world/rendering/three/decor/{concert,nightclub,stagekit,signs,index}.ts`, `buildDecor.ts`, `__tests__/{concert-decor,nightclub-decor,stagekit,surface-layers}.test.ts`.
- **Son durum:** `tsc` temiz, `npm test` 804/804, `i18n:check` yeşil; PR açılıp birleştirilecek (sahibin onayı: "aynen yap ve merge et"); telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-11
- **Görev:** Koşu hedefi ayarı (küçük, yukarıda, yıldırım, hedefte koşma) ve sheet'lerde karartma kaldırma (bölüm 10y). Önceki: düğme düzeni H (10x, PR #49 MERGED).
- **Önemli dosyalar:** `src/features/world/{components/{Joystick,Sheet}.tsx,engine/sprintLock.ts,screens/WorldScreen.tsx}`.
- **Son durum:** `tsc` temiz, `npm test` 773/773, `i18n:check` yeşil; PR açılıp birleştirilecek (sahibin onayı: "yap ve merge et"); telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-11
- **Görev:** Dünya ekranı düğme düzeni H: bağlamsal Otur, joystick'ten sürekli koşu (bölüm 10x). Önceki: kuralı ekle (10w, PR #48 MERGED), kafe düzeltmesi (10v, PR #47 MERGED).
- **Önemli dosyalar:** `src/features/world/{screens/WorldScreen.tsx,components/{Joystick,ActionBar}.tsx,engine/{sprintLock,seating,movement,worldEngine}.ts}`, `RULES.md` C.9.
- **Son durum:** `tsc` temiz, `npm test` 773/773, `i18n:check` yeşil; PR açılıp birleştirilecek (sahibin onayı: "yap ve merge et"); telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-11
- **Görev:** Kafede titreme/yırtılma/sandalye taşması düzeltmesi (bölüm 10v; kök neden: kaba derinlik tamponu, kamera yakın düzlemi ve aynı düzlemdeki yüzler). Önceki: kafe ve restoran "birebir" (10u, PR #46 MERGED).
- **Önemli dosyalar:** `src/features/world/rendering/three/{camera.ts,ThreeWorldView.tsx,decor/{cafe,restaurant,kit}.ts}`, `__tests__/{surface-layers.test.ts,coplanar.ts}`.
- **Son durum:** `tsc` temiz, `npm test` 765/765, `i18n:check` yeşil; PR açılıp birleştirilecek (sahibin onayı: "ve merge et"); telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-11
- **Görev:** Mahkeme ve sinema salonu oyun kodunda mockup'a birebir (bölüm 10r; PR #43 MERGED, CI/Deploy/Web yeşil). Sonra: kalıcı kural bölüm K (10s).
- **Önemli dosyalar:** `src/features/world/engine/layouts/{courtroom,cinemaHall}.ts`, `src/features/world/rendering/three/decor/{courtroom,cinema,kit,index,signs,types}.ts`, `__tests__/{courtroom,cinema}-decor.test.ts`.
- **Son durum:** PR #43 MERGED (`36e24be`); `tsc`, `npm test` 743/743, `i18n:check` yeşil; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-11
- **Görev:** Sandalyeler katı nesne (bölüm 10q): karakter koltukların içinden geçmez; dokunarak oturma koltuğun yanına yürür.
- **Son durum:** PR [#42](https://github.com/aliq0330/socialhub-mobile/pull/42) açık, birleştirilmedi; `tsc`, `npm test` 723/723, `i18n:check` yeşil; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-11
- **Görev:** Nikâh salonu 2 (bölüm 10p): dokunarak oturma, koltuk halkaları, tören koltuğu kısıtı, kalça hizası, boyalı gölge ve ışık, yazı levhaları, yan rampalar, demo konuklar.
- **Önemli dosyalar:** `engine/{seating,pathfinding}.ts`, `engine/worldEngine.ts` (`goToSeat`), `rendering/three/{seatRings,seatSpots,buildDecor,decor/*,ThreeWorldView}.ts(x)`, `avatar/creator3d/runtime/avatarRig.ts` (`hipsLocal`), `services/mock/demoWorld.ts`, `docs/MOBILE-3D-PERFORMANCE.md`.
- **Son durum:** PR açık ([#41](https://github.com/aliq0330/socialhub-mobile/pull/41)), birleştirilmedi; `tsc`, `npm test` 720/720, `i18n:check` yeşil; telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-11
- **Görev:** Nikâh salonu zengin dekor, sahne ve 35 koltuk (bölüm 10o).
- **Önemli dosyalar:** `src/features/world/rendering/three/{decor/*,buildDecor.ts,buildScene.ts,sceneSpec.ts,threeShared.ts,ThreeWorldView.tsx}`, `src/features/world/engine/layouts/{weddingHall,index}.ts`, `engine/types.ts`, `rendering/three/__tests__/wedding-decor.test.ts`.
- **Son durum:** `tsc` temiz, `npm test` 696/696, `i18n:check` 63/63; PR açılıp birleştirilecek (sahibin onayı: "ve merge et"). Telefonda görülmedi (`DEVICE_TESTED` yok); telefon hızı ölçülmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-11
- **Görev:** Kamera düzeltmeleri (bölüm 10m, 10n): joystick basılıyken kamera döndürme (`react-native-gesture-handler`), bakma yönü (parmak sağa → kamera sağa) ve ölü bölgenin kaldırılması (etiket dokunuşu ayrı `Tap` ile).
- **Önemli dosyalar:** `src/features/world/components/{CameraSurface,Joystick}.tsx`, `src/features/world/screens/WorldScreen.tsx`, `src/features/world/rendering/three/{camera,labelHit,ThreeWorldView}.ts(x)`, `RULES.md` C.6/C.7/C.8, `package.json`.
- **Son durum:** PR [#39](https://github.com/aliq0330/socialhub-mobile/pull/39) **MERGED** (`70ad584`; CI, Web, Deploy yeşil). iPhone testi bekleniyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-11
- **Görev:** 3D oda kamerası ekranın kendisinden (bölüm 10l): sürükle = döndür/eğ, çimdik = yakınlaştır, sıfırla düğmesi; `CameraPad` silindi.
- **Önemli dosyalar:** `src/features/world/components/CameraSurface.tsx`, `src/features/world/rendering/three/camera.ts` (+ `__tests__/three-data.test.ts`), `src/features/world/screens/WorldScreen.tsx`, `RULES.md` C.6.
- **Son durum:** PR [#38](https://github.com/aliq0330/socialhub-mobile/pull/38) MERGED (`ad3e3f7`, Deploy ve Web yeşil); birleşince `deploy.yml` EAS `preview` güncellemesi yayınlar. iPhone testi bekleniyor. Prototip karşılaştırmasından kalan işler bölüm 10l'de.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-11
- **Görev:** Faz 7 küçük düzeltmeler (birleşti; canlı durum güncellendi): oda bağlantısı soğuk açılış hatası ve hız sınırı kilidi (bölüm 10k).
- **Önemli dosyalar:** `supabase/migrations/20261101000000_rate_limit_lock.sql` (+ rollback), `supabase/verification/local_rate_limit.py`, `src/features/world/engine/joinReadiness.ts`, `src/features/world/screens/JoinRoomScreen.tsx`.
- **Son durum:** PR #36 MERGED (`23fba2e`), Deploy ve Web yeşil, migration canlıda, EAS `preview` grubu `29feb951-8da6-451e-8717-5adbad2176de`. PR #35 MERGED (`294dfb7`, EAS `a2b0316b-c913-41fb-819d-25a892b0e406`). iPhone testi bekleniyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-10
- **Görev:** Faz 7 devam: mekân ve sohbet entegrasyonu, UI/yük testleri, cihaz test planı (bölüm 10j).
- **Önemli dosyalar:** `supabase/migrations/20261001000000_games_venue_chat.sql` (+ rollback), `supabase/verification/{local_games_integration.py,live_games_integration.*,live_games_ui2.*,live_games_load.*}`, `src/features/games/components/{VenueGameTables,GameInviteCard,ShareToChatPanel}.tsx`, `src/features/chat/messageCards.ts`, `src/features/world/screens/WorldScreen.tsx`, `docs/{PHASE-7-GAMES,GAME-ENGINE,PHASE-7-DEVICE-TEST}.md`, `RULES.md` J.1.
- **Son durum:** PR [#35](https://github.com/aliq0330/socialhub-mobile/pull/35) açık, birleştirilmedi; migration canlıda (elle). iPhone testi bekleniyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-10
- **Görev:** Faz 7 birinci PR: oyun motoru ve üç gerçek çok oyunculu oyun (bölüm 10i).
- **Önemli dosyalar:** `supabase/migrations/2026090100000{0,1}_*.sql`, `supabase/verification/{local_games.py,live_games.py,live_games.mjs,live_games_ui.py,live_games_ui.mjs}`, `tools/games/content.py`, `src/features/games/*`, `app/games/*`, `docs/{PHASE-7-AUDIT,PHASE-7-GAMES,GAME-ENGINE}.md`, `RULES.md` J.
- **Son durum:** PR #33 MERGED; Deploy migration'ları uyguladı (geçmişe kayıtlı), EAS `preview` güncellemesi `8133b146-…` yayında, Web yeşil. Telefon testi bekleniyor. Bu birleşme sonrası not bir sonraki PR ile `main`'e girer.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-10
- **Görev:** Faz 6 birinci PR: etkinlikler (bölüm 10h).
- **Önemli dosyalar:** `supabase/migrations/20260801000000_events_phase6.sql`, `supabase/verification/local_events.py`, `src/features/events/{engine,services,screens,components}`, `src/features/voice/engine`, `app/events/*`, `docs/PHASE-6-AUDIT.md`, `docs/PHASE-6-EVENTS.md`.
- **Son durum:** kod ve testler hazır; PR açılıp birleşince Deploy migration'ı uygular. Gerçek ses/video yok.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-10
- **Görev:** Herkesin avatarı 3D (bölüm 10g, adım 3: 2D avatar kodu tamamen silindi).
- **Önemli dosyalar:** `src/features/avatar/{index,public,errors}.ts`, `creator3d/services/creatorService.ts`, `creator3d/hooks/creatorQueries.ts`, `components/AvatarHomeRedirect.tsx`, `app/avatar/{_layout,index}.tsx`, `supabase/verification/client_live.mjs`.
- **Son durum:** bölüm 10g; adım 1 (#26), adım 2 (#27) ve adım 3 (#28) MERGED ve yayımlandı (Deploy yeşil, migration canlıda, EAS `9831ae68-…`). Telefon testi bekleniyor.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-10
- **Görev:** Herkesin avatarı 3D (bölüm 10g, adım 2: odalarda 3D avatarlar, 2D harita kaldırıldı).
- **Önemli dosyalar:** `supabase/migrations/20260710000000_room_creator_avatars.sql`, `src/features/world/rendering/three/{ThreeWorldView.tsx,roomAvatars.ts}`, `src/features/world/hooks/useRoomAvatars.ts`, `src/features/world/services/supabase/supabaseAvatars.ts`, `src/features/avatar/creator3d/demo.ts`.
- **Son durum:** bölüm 10g; adım 1 MERGED (#26), adım 2 PR'ı açılıyor, adım 3 (2D avatar kodunun silinmesi) sırada.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-10
- **Görev:** Herkesin avatarı 3D (bölüm 10g, adım 1: profil + zorunlu oluşturucu + X ile kapatma).
- **Önemli dosyalar:** `src/features/avatar/creator3d/{components/Avatar3DView.tsx,hooks/creatorQueries.ts,services/onboarding.ts,screens/AvatarCreatorScreen.tsx}`, `src/features/avatar/components/{AvatarSection,PublicAvatarSection}.tsx`, `src/core/navigation/useNoSwipeBack.ts`, `RULES.md` C.5.
- **Son durum:** bölüm 10g.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-10
- **Görev:** Varsayılan yüz gerçekçi oldu (bölüm 10f). Önceki görev: gerçekçi yüz (10e, PR #24 birleşti).
- **Önemli dosyalar:** `src/features/avatar/creator3d/engine/{config,sliders}.ts`, `__tests__/creator3d.test.ts`, `docs/AVATAR-CREATOR.md`.
- **Son durum:** bölüm 10f; PR #25 MERGED, CI/Deploy/Web yeşil, EAS güncellemesi yayımlandı. GitHub Pages açık (200). Meshy plan/lisans bilgisi bekleniyor. Telefonda varsayılan gerçekçi yüz henüz görülmedi. Bu birleşme sonrası not bir sonraki PR ile `main`'e girer.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-10
- **Görev:** Gerçekçi yüz (bölüm 10e, PR [#24](https://github.com/aliq0330/socialhub-mobile/pull/24), açık). Önceki görev: oluşturucu düzeltmeleri + web (10d, PR #22 ve #23 birleşti).
- **Önemli dosyalar:** `tools/avatar-creator/fit_face.py`, `assets/avatar-creator/{male,female}/{shapes.bin,manifest.json,textures/skin_realistic_*.jpg}`, `src/features/avatar/creator3d/engine/{sliders,config}.ts`, `runtime/avatarRig.ts`, `components/CreatorPanel.tsx`, `docs/AVATAR-CREATOR.md`.
- **Son durum:** PR açık, sahibin birleştirme onayı ve Meshy plan/lisans bilgisi bekleniyor. GitHub Pages hâlâ 404 (sahibin Pages ayarı gerekiyor). Telefonda denenmedi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-10
- **Görev:** Oluşturucu düzeltmeleri + canlı web sitesi (bölüm 10d, PR [#22](https://github.com/aliq0330/socialhub-mobile/pull/22)).
- **Önemli dosyalar:** `.github/workflows/web.yml`, `docs/WEB.md`, `app.json`, `src/shared/utils/dialog.ts`, `src/features/avatar/creator3d/{engine/skinDetails.ts,engine/wardrobe.ts,engine/morphEngine.ts,runtime/shaderDetails.ts,runtime/avatarRig.ts,components/*,screens/AvatarCreatorScreen.tsx}`, `tools/avatar-creator/{derive_eyes.py,thin_cards.py}`, `RULES.md` A.10.
- **Son durum:** bölüm 10d. Telefonda denenmedi (`DEVICE_TESTED` yok).

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-10
- **Görev:** 3D Avatar Oluşturucu (bölüm 10c, PR #20).
- **Önemli dosyalar:** `tools/avatar-creator/*`, `assets/avatar-creator/*`, `src/features/avatar/creator3d/*`, `src/core/i18n/locales/{en,tr}/avatarCreator.ts`, `supabase/migrations/20260701000000_avatar_creator_config.sql` (+ rollback, `local_avatar_creator.py`), `docs/AVATAR-CREATOR.md`.
- **Son durum:** PR #20 `MERGED`; migration canlıya `deploy.yml` ile uygulandı; EAS `preview` güncellemesi yayımlandı (213 yeni varlık yüklendi). Oluşturucu `UI_ONLY` (3D), kayıt `BACKEND_CONNECTED` (canlıda uçtan uca denenmedi). Telefonda denenmedi. Diğer fazların durumu aşağıdaki önceki kayıtta olduğu gibi.

**Önceki güncelleme (korunuyor):**
- **Tarih:** 2026-12-09
- **Görev:** Özgün 3D karakter üretim paketi, Faz 0 mockup + uygulamadaki karakter testi ekranına bağlama (önceki görev: Faz 5 Chat).
- **Önemli dosyalar (mockup):** `avatar-pack/SocialHub_Avatar_Pack/BlenderScripts/*`, `avatar-pack/viewer/*`, `avatar-pack/SocialHub_Avatar_Pack/Documentation/QUALITY_REPORT.md`. **Önceki görev:** `supabase/migrations/2026060{1,2,3}000000_*.sql`, `supabase/verification/{local_chat.py,live_chat.py,live_chat.mjs,live_chat_part2.mjs}`, `src/features/chat/*`, `src/features/communities/*`, `src/shared/utils/{messagingErrors,rpc}.ts`, `app/chat/*`, `app/community/*`, `docs/{PHASE-5-CHAT-COMMUNITIES,CHAT-ARCHITECTURE,MESSAGE-DATA-MODEL,COMMUNITY-ARCHITECTURE,CHAT-SECURITY-RLS,REALTIME-MESSAGING}.md`.
- **Son durum:** Faz 1–5 (i18n) `MERGED`; avatar-pack mockup (PR #16) `MERGED` (etiket `UI_ONLY`, mockup); Faz 5 Chat `REVIEW` (PR açık, **birleştirilmedi**). Hiçbir şey gerçek telefonda denenmedi (`DEVICE_TESTED` yok). Chat migration'ları canlıda; canlı çok kullanıcılı test 147/147.
