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
- **Repository:** `aliq0330/socialhub-mobile`. Supabase proje `pdpbrxwvgbejshnalryq` (free plan, **tek proje = production**). Expo sahibi `social-hub-aliq`, EAS proje `33d02c5d-04f4-41ae-8c85-60df758b6688`, güncelleme kanalı/dalı `preview`.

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
| **Faz 6 (bölüm 10h)** | Etkinlikler, canlı deneyim, sesli/görüntülü iletişim | **IN_PROGRESS** (1. PR: etkinlikler + temel altyapı; **sesli/görüntülü, push, cihaz testi yok**) | Etkinlik veritabanı ve ekranları `BACKEND_CONNECTED` (kodda; telefonda denenmedi); gerçek ses/video **yok**, sağlayıcı hesabı + Edge Function + geliştirme derlemesi gerekiyor. `docs/PHASE-6-AUDIT.md`, `docs/PHASE-6-EVENTS.md` |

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
- **Web sitesi (2026-12-10, PR [#22](https://github.com/aliq0330/socialhub-mobile/pull/22)):** `https://aliq0330.github.io/socialhub-mobile/` (`.github/workflows/web.yml`, `main`'e her birleşmede `gh-pages` dalına yazar). Pages ayarı (Settings > Pages > Deploy from a branch: `gh-pages` / root) bir kez yapılmalı: durumu bölüm 10d'de. Sahibinin iPhone Safari'de denemesi gerekiyor.
- **3D avatar oluşturucu (2026-12-10, PR #20 MERGED, EAS `preview` yayında):** `/avatar/creator` (Avatar > Avatarı düzenle > 3D avatar oluşturucu). Sahibinin iPhone'da denemesi gerekiyor (yükleme süresi, fps, dokular, kayıt). Sonuç bu dosyaya yazılır.
- **Açık PR:** [#15](https://github.com/aliq0330/socialhub-mobile/pull/15) `phase-5-chat-communities` (Faz 5 Chat). **Birleştirilmedi; sahibin açık onayı bekleniyor.**
- **Bekleyen:** kullanıcının iPhone'da Ayarlar > Dil'i denemesi (dil değişimi, yeniden başlatmada kalıcılık, girişle hesap eşitlemesi) ve sonucu iletmesi.
- **Bekleyen:** kullanıcının iPhone'da `3D character test` ekranını denemesi ve çıkan hata metnini iletmesi.
- **Bekleyen entegrasyonlar:** gerçek `database` migration adımının ilk gerçek çalıştırması (bir sonraki migration ile).
- **Tamamlanmamış:** dünya içi avatarların GLB karakterlerle değiştirilmesi; avatar yaratma ekranında 3D önizleme; koşma/el sallama/alkış/gülme/ağlama/kutlama klipleri; Faz 5.

## 5. Bilinen hatalar ve teknik borç
| # | Sorun | Modül | Öncelik | Durum | Çözüm notu |
| --- | --- | --- | --- | --- | --- |
| 1 | Hiçbir özellik gerçek telefonda çalıştırılmadı (`DEVICE_TESTED` yok) | tümü | Yüksek | Açık | Kullanıcı Expo Go'da deneyecek; sonuçlar buraya yazılır |
| 2 | 3D avatarlar ilkel şekillerden, "robot gibi" bulunuyor; avatar yaratma ekranı 3D değil | world, avatar | Yüksek | Açık | Lab'daki GLB karakterler telefonda çalışırsa world'e taşınacak |
| 3 | 3 kullanıcıdan büyük oda test edilmedi; 50 oyuncu yalnızca hedef | world | Orta | Açık | Çoklu cihaz testi gerekiyor |
| 4 | Supabase free plan kotaları (Realtime mesaj/bağlantı) ölçülmedi | world | Orta | Doğrulanması gerekiyor | |
| 5 | Ses/görüntü yalnızca arayüz tanımı, akış yok | voice, video | Düşük | Açık | Kapsam dışı bırakıldı |
| 6 | Atlama yok, kamera engeli kısmi (iç mobilya görüşü kapatabilir) | world | Düşük | Açık | |
| 7 | `npx expo-doctor`: `react-native 0.88.1` bulundu, `0.88.2` bekleniyor | proje | Düşük | Açık (öncesinden var) | Özellik işinden kaynaklanmıyor |
| 8 | Lint yapılandırılmadı (ESLint yok, `package.json`'da lint betiği yok) | proje | Düşük | Açık | Sonuç "yok" olarak raporlanır, geçti diye yazılmaz |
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
| `20260701000000_avatar_creator_config.sql` | **Evet** (2026-12-10, `deploy.yml` `database` adımı, günlükte "Applying migration 20260701000000_avatar_creator_config.sql"; canlıda SQL ile ayrıca sorgulanmadı: Doğrulanması gerekiyor). Yerel Postgres 16'da 26/26 | `supabase/rollback/20260701000000_avatar_creator_config.down.sql` |
Bekleyen migration: **`20260801000000_events_phase6.sql`** (Faz 6, merge sonrası Deploy uygular; rollback `supabase/rollback/20260801000000_events_phase6.down.sql`; yerel 143/143) (Faz 5 Chat'in 3 migration'ı canlıya elle uygulandı; hepsi eklemeli ve idempotent, PR birleşince `deploy.yml` bunları tekrar uygulayabilir, zararsız). Faz 5 dil migration'ı `deploy.yml` ile uygulandı. Geçmiş kaydı Baseline workflow'u ile oluşturuldu (Chat migration'ları kayıtsız).

**Tablolar (public, 39 canlıda sayıldı; Chat öncesi 18; yeni 21: chat_limits, rate_events, chat_role_permissions, conversations, conversation_members, conversation_user_state, messages, message_attachments, message_reactions, message_mentions, chat_reports, group_invites, notification_events, push_tokens, communities, community_members, community_join_requests, community_channels, channel_members, community_invites, community_user_invites; hepsinde RLS açık):** önceki 18: avatar_assets, avatar_saved_looks, avatars, friendships, profiles, room_bans, room_invites, room_messages, room_moderators, room_participants, user_blocks, user_favorites, user_presence, user_privacy_settings, user_settings, virtual_rooms, world_event_participants, world_events.
**Realtime yayını (supabase_realtime):** room_messages, room_participants, virtual_rooms.
**Storage bucket'ları:** public: avatars, profile-covers, avatar-thumbnails, avatar-assets. **Özel (Chat):** chat-images (15 MB), chat-videos (50 MB), chat-audio (25 MB), chat-files (25 MB), group-avatars (2 MB), community-media (8 MB).
**Kullanıcılar:** `auth.users` içinde 2 kayıt (Doğrulanması gerekiyor: bunların hangisi gerçek kullanıcı, hangisi test).
İlişkiler ve RLS politikalarının tek tek listesi bu belgede **yok**; kaynak: migration dosyaları ve `supabase/verification/` betikleri (Doğrulanması gerekiyor: politika başına canlı sorgu).

## 8. Test ve kalite durumu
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

## 11. Son güncelleme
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
