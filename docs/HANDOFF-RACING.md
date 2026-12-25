# HANDOFF: SocialHub Racing (çok oyunculu araba yarışı)

Bu dosya işi başka bir hesaptan/oturumdan **kaldığı yerden** sürdürmek içindir. Yeni oturuma şunu söyle:
**"docs/HANDOFF-RACING.md dosyasını oku ve kaldığın yerden devam et."**

Önce `CLAUDE.md`, `RULES.md`, `PROJECT_PROGRESS.md` okunur (sahibin zorunlu kuralı), sonra bu dosya. Sahibe **Türkçe** cevap verilir.
Teknik ayrıntı: `docs/RACING-GAME.md` (mimari rapor, çok oyunculu tasarım, riskler).

## Sahibin kalıcı talimatları (bu iş için)
1. **Her fazı yap → PR aç → birleştir (merge) → sıradaki faza geç.** (2026-12-12, sahibin sözü: "her yaptığın fazı yap merge et ve sıradaki faza devam et".)
   Bu, her faz PR'ı için açık birleştirme onayıdır (RULES F.1). CI kırmızıysa birleştirme yapılmaz; önce düzeltilir.
2. **Her önemli ilerlemeden sonra bu dosyayı güncelle**, yapılanları ✅ ile işaretle, commit + push et. Başka hesaba geçildiğinde buradan devam edilir.
3. **Diğer oyuncular hayalet olarak görünür** (sahibin kararı, 2026-12-12). Yani ayrı bir yarış sunucusu (Cloudflare/Fly.io) **yok**:
   herkes kendi telefonunda sürer, konumlar özel Broadcast kanalından hayalet olarak gelir (araçlar birbirine çarpmaz), bitirilen yarışın
   girdi bandı Edge Function'da aynı motorla yeniden oynatılarak süre doğrulanır. Sonuçları yalnızca sunucu yazar (istemci süresine güvenilmez).
4. Öncelik: GERÇEK MULTIPLAYER > AKICI OYNANIŞ > GÖRSEL KALİTE > PERFORMANS > EK ÖZELLİKLER.
5. Kabul edilmeyenler: sahte oyuncu, rastgele konum, istemcinin bildirdiği sonuç, gerçek oda olmadan demo, tek dev dosya, var olan özellikleri
   bozmak, test edilmemiş ya da çalışmayan bir şeyi "bitti" diye raporlamak.

## Faz durumu

| Faz | İçerik | Durum |
| --- | --- | --- |
| 1 | Mimari rapor, motor, 3 pist, 5 araç, fizik, kamera, antrenman ekranı, HUD, kontroller | ✅ **MERGED** (PR [#58](https://github.com/aliq0330/socialhub-mobile/pull/58), `7eb0674`; CI, Web, Deploy yeşil; EAS `preview` güncellendi) |
| 2 | **Hayaletli çok oyunculu yarış**: oda/lobi, eşzamanlı 3-2-1, hayaletler, sunucuda doğrulanan sonuç | ✅ **MERGED** (PR [#60](https://github.com/aliq0330/socialhub-mobile/pull/60), `461a066`; CI, Web, Deploy yeşil; migration + `racing-verify` canlıda; uçtan uca canlı yarış henüz yok) |
| 3 | Yarış deneyimi: pist bazında liderlik (gün/hafta/yıl/tüm zamanlar), geçmiş, canlı sıralama iyileştirmesi, uygulama arka plandan dönünce devam, sıkı süre sınırı | ✅ **MERGED** (PR [#61](https://github.com/aliq0330/socialhub-mobile/pull/61), `ff7fbcb`; CI, Web, Deploy yeşil; canlı test `live_racing.py` 29/29) |
| 4 | Sosyal + lobi cilası: herkesin araç/boya seçimi hayalette, davet/hızlı eşleşme/sohbette paylaşma, ev sahibi devri, 8 kişilik yük testi | ✅ **MERGED** (PR [#63](https://github.com/aliq0330/socialhub-mobile/pull/63), `a17e06a`; CI, Web, Deploy yeşil; canlı test + 8 kişilik yük testi `live_racing_lobby.py` 39/39) |
| 5 | Görsel kalite + ses: lisanslı GLB araçlar (lisans kaydıyla), pist süsleri, motor/lastik/nitro sesleri | ✅ **MERGED** (PR [#65](https://github.com/aliq0330/socialhub-mobile/pull/65), `69a74a6`; CI, Web, Deploy yeşil; EAS `preview` yayımlandı; telefonda denenmedi) |
| 6 | Ödüller: XP/coin/açılan içerik, sunucu sonucundan SQL'de hesaplanır | ✅ **MERGED** (PR [#67](https://github.com/aliq0330/socialhub-mobile/pull/67), `d4c3593`; migration canlıda; yerel SQL 94/94; canlı test yönetim token'ı çalışmadığı için yapılamadı) |
| 7 | iPhone + çoklu cihaz testi, kota ölçümü, performans ayarı, yatay ekran | 🟨 **MERGED, KISMİ** (PR #67): yatay ekran (Expo Go'da), performans ayarı, kota tahmini, cihaz test listesi `docs/RACING-DEVICE-TEST.md` ✅; **telefon testi yapılamadı** (sahibin iPhone'da denemesi gerekiyor) |
| 8 | Altı dünya: eski üç pistin çevresi baştan, üç yeni pist, insanlar, trafik, hava, dört kamera, dünya sesleri, Ultra kalite (sahibin isteği, 2026-12-25; `RACING-GAME.md` §15) | ✅ **MERGED** (PR [#204](https://github.com/aliq0330/socialhub-mobile/pull/204), `e424c21`; CI, Web, Deploy yeşil); **telefonda denenmedi** |

### Faz 6 + 7 adımları (sahibin isteği: "Kalan 2 fazı beraber yap ve merge et", 2026-12-12; dal `claude/youthful-carson-4z3wid`, `main` `53754a2` üstünde)
- ✅ 6.1 Migration `20261215000000_racing_rewards.sql` + rollback (**Faz 4 rollback'inden önce**) + yerel doğrulama `local_racing_rewards.py` **94/94** + tablo `racing_rewards_table.json` (480 yarış + 23 seviye satırı): `reward_profiles/events/items/unlocks`, tetikleyici `game_sessions_racing_award` (oturum `completed` olunca), `rewards_me`, `rewards_unlock` (satır kilidi, aynı coin'i iki kez harcama testli), günde 20 ödüllü yarış, seri, 7 başarım, 6 ödül boyası (PAINTS 8–13), `racing_set_car` kilitli boyayı reddeder (`item_locked`).
- ✅ 6.2 İstemci: `src/features/rewards/engine/` (SQL'in saf aynası + tablo eşleşme testleri), `SupabaseRewardsService` (mock kaldırıldı), Profil > Ödüller sayfası (seviye, coin, seri, başarımlar, boya dükkânı, son ödüller), sonuç kartında "Kazandıklarınız", lobide kilitli boyalar; tr + en; verifier paketi yeniden üretildi (`vehicles.ts` değişti).
- ✅ 7.1 Yatay ekran: `expo-screen-orientation` (Expo Go'da var), yarış ekranları açılınca yataya, kapanınca dikeye; yarışta yatay/dikey düğmesi + menü seçeneği (`landscape` tercihi); yatayda HUD yerleşimi (`hudLayout`). Chromium'da 844×390 ve 390×844 ekran görüntüsüyle bakıldı.
- ✅ 7.2 Performans: ağaç/kaya 3×3 parçalı instancing (`rendering/chunks.ts`, kamera arkasını çizmez), gövde silindirlerinin kapakları yok, Orta arazi 104 → 88. Kamera görüşündeki üçgen Mountain Yüksek 136 k → 59 k (dikey) / 82 k (yatay), Coast Yüksek 59 k → 32 k / 36 k (`docs/RACING-GAME.md` §12.2).
- ✅ 7.3 Kota tahmini (`docs/RACING-GAME.md` §12.3): sınır Realtime; 8 kişilik 85 sn'lik yarış ≈ 25 bin mesaj → ayda ~80 dolu oda. Pano okunamadı.
- ✅ 7.4 Cihaz test listesi `docs/RACING-DEVICE-TEST.md`. ⬜ **Sahibin iPhone'da (ve iki telefonla) denemesi.**
- ⬜ 7.5 Merge sonrası canlı test: yönetim API'si "JWT could not be decoded" döndü (kimlik bilgisi formu "kaydedildi" dedi ama çalışmadı). Çalışınca: canlıda tablolar + `live_racing.py`, `live_racing_lobby.py` yeniden ve ödül akışı için yeni bir canlı test.

### Faz 5 adımları (her adım bitince ✅)
Kaynaklar (inceleme, 2026-12-12): Kenney **Car Kit 3.1** (CC0; `License.txt` "Creative Commons Zero, CC0"; araçlar `body` + 4 isimli tekerlek, tek `colormap`
dokusu) ve Kenney **Starter Kit Racing** (`KenneyNL/starter-kit-racing`; README "3D Models & sounds (CC0 licensed)": `engine.ogg`, `skid.ogg`, `impact.ogg`).
kenney.nl bu ortamdan 403 veriyor; Car Kit, Kenney'in yayımladığı paketin GitHub'daki birebir kopyasından (`Arslan12216775/kenney_car-kit`, içindeki
`License.txt` Kenney'in CC0 metni) alındı. Quaternius Cars Pack (CC0) Google Drive kotasına takıldı, kullanılmadı.
React Native'de glTF doku çözücüsü yok ve GLTFLoader telefonda denenmedi: araçlar bu yüzden **dokusuz, köşe renkli GLB**'ye pişirilir ve kendi küçük
okuyucumuzla açılır; yüklenemezse kodla yapılmış eski araba çizilir.
- ✅ 5.0 Lisans kaydı (`src/features/games/games/racing/assets/THIRD_PARTY.md`), pişirme betiği `tools/racing/bake_cars.py`, 5 araç modeli (boya parçası ayrı malzeme, oyuncunun rengi; far ve stop lambası ayrı).
- ✅ 5.1 (Chromium'da 5 araba yan yana + 3 pistte yarış, sayfa hatası 0) Çizim: `rendering/carGlb.ts` + `meshCar.ts` (GLB'ler base64 olarak `carMeshes.data.ts` içinde, dosya okuması yok), tekerlek dönüşü/direksiyon, fren lambası, hayalet saydamlığı; okunamazsa eski kodla yapılmış araba.
- ✅ 5.2 (tek çizim çağrısı, ~10–11,6 bin üçgen Yüksek'te) Pist süsleri kodla (`rendering/trackDressing.ts`): bitişten sonra seyircili tribün (arazinin alçak tarafında), düzlüklerde bayraklar, keskin virajların dışında ">>" levhaları.
- ✅ 5.3 (Chromium'da ses öğeleri izlendi: motor hızı 0,60–1,93, nitro/çarpma/kayma doğru anda, duraklatınca ve ses kapalıyken sessiz) Sesler: motor (6 vitesli devir eğrisi), lastik kayması, nitro (burada üretildi), çarpma; hoparlör düğmesi (antrenman + çevrimiçi), tercih `sound`; tr + en. Hafif post-processing bilerek yapılmadı (performans önceliği).
- ✅ 5.4 Doğrulama: tsc temiz, `npm test` **1079/1079**, i18n 63/63, web dışa aktarımı + Chromium; sahne bütçesi önce/sonra `docs/RACING-GAME.md` §10 (çizim çağrısı azaldı, üçgen +6–9 bin). Telefonda denenmedi.
- ✅ 5.5 Dokümanlar (`docs/RACING-GAME.md` §10), PR #65, merge (`69a74a6`), Deploy kontrolü ("Remote database is up to date", EAS "Published!").

### Faz 4 adımları (her adım bitince ✅)
Başlangıç durumu (inceleme, 2026-12-12): davet (`InvitePanel`) ve sohbette paylaşma (`ShareToChatPanel`) racing lobisinde zaten çalışıyor (Faz 7 ortak lobi);
hayalet paketi her sürücünün araba/boyasını zaten taşıyor. Eksikler: lobide araba seçimi yok (antrenmanda son seçilen kullanılıyor, sunucu bilmiyor),
hızlı eşleşme odası 8 koltuklu ve 2–4 kişiyle kurulduğu için kendiliğinden başlamıyor (ev sahibi "Başlat"a basmazsa bekliyor), ev sahibi devri yalnızca
lobide (sonuç ekranında ev sahibi kaybolursa "Tekrar oyna" kilitleniyor), elle ev sahipliği verme yok, 8 kişilik yük testi yok.
- ✅ 4.1 (`local_racing_lobby.py` **89/89**; Faz 7 oyun betiği ve Subway betiği bu migration'la ve onsuz aynı sonuç) Migration `20261214000000_racing_lobby.sql` + rollback + yerel doğrulama `local_racing_lobby.py`: lobide araba/boya (`racing_set_car`, tablo
  `racing_lobby_cars`, yarış başlayınca kilitli, `game_state` içinde `lobby.cars`, yarış görünümünde `cars`), hızlı eşleşme odası 20 sn sonra kendiliğinden
  başlar (`game_rooms.auto_start_at`), ev sahibi devri sonuç ekranında da, elle devir `game_transfer_host`.
- ✅ 4.2 (handler testleri 13/13) `racing-verify` sunucunun kaydettiği arabayla yeniden oynatır (başka araba = `car_mismatch`), testler.
- ✅ 4.3 (`npm test` 1068/1068, i18n 63/63; Chromium'da commit edilmeyen test sayfasıyla lobi tr/en) İstemci: lobide araba/boya seçici + oyuncu listesinde arabalar, hayaletler sunucudaki arabayla, hızlı eşleşme geri sayımı, "Ev sahipliğini ver", tr + en.
- ✅ 4.4 (canlı **39/39**; 8 telefon 5 Hz: 3154 paket gönderildi, 22 078 teslimatın hepsi ulaştı, %100; 8 bant aynı anda doğrulandı; `live_racing.py` yeniden 29/29) Doğrulama: tsc, `npm test`, i18n, yerel SQL, web + Chromium, canlı test + **8 kişilik yük testi** (atılabilir kullanıcılar).
- ✅ 4.5 Dokümanlar (`docs/RACING-GAME.md` §9), PR #63, merge (`a17e06a`), Deploy kontrolü (migration + `racing-verify` + EAS).

### Faz 3 adımları (her adım bitince ✅)
- ✅ 3.0 Notlar düzeltildi: PR #60 MERGED, Deploy günlüğü (migration + `racing-verify`) ve canlı veritabanı sorgusu kaydedildi.
- ✅ 3.1 Migration `20261213000000_racing_boards.sql` + rollback `supabase/rollback/20261213000000_racing_boards.down.sql` (Faz 2 gövdeleri birebir geri konur; **Faz 2 rollback'inden önce** çalıştırılmalı) + yerel doğrulama `supabase/verification/local_racing_boards.py` **77/77** (`local_racing.py` 82/82; yerel Postgres kurulumu 2.3'teki gibi, `createdb ... rb && python3 supabase/verification/local_racing_boards.py rb`). Ret kodu `behind_clock` (`too_late` trivia'da zaten var). İçerik: pist/tur/mod başına liderlik (`racing_leaderboard`, gün/hafta/yıl/tüm zamanlar, İstanbul gün sınırı, engellenenler gizli, `me` satırı), yarış geçmişi (`racing_history`), çizgiyi geçiş işareti (`game_act` `crossed`) + sıkı süre sınırı (`too_late`: sunucu saatine göre yavaş çekim sürüş reddedilir).
- ✅ 3.2 Motor (`engine/clock.ts` adım planı + `ClockFollower`, `engine/resume.ts` bant kaydına devam, `engine/standings.ts` canlı sıra, `GhostCar.age`; `__tests__/phase3.test.ts` 15 test; verifier paketi yalnızca başlık hash'i değişti, `npm run racing:verifier`): sunucu saatine bağlı adım planı (arka plandan dönünce eksik süre fren girdisiyle yakalanır; bant duvar saatini izler), bant kaydına devam (yarış ekranı yeniden açılınca bant yeniden oynatılıp kaldığı yerden sürer), canlı sıralama iyileştirmesi (sunucuda bitirenler, kopan hayaletler) + testler.
- ✅ 3.3 İstemci (`RacingStage` sunucu saatiyle adım + uzakta fren + 3 sn'de bir bant saklama; `RacingRaceView` AppState, `crossed`, canlı sıra panosu (yer, tur, "Kontrol ediliyor…"), kaldığı yerden devam; `RacingLeaderboardScreen` `/games/solo/racing-leaderboard`; oyun sayfası, sonuç kartı ve antrenman menüsünde bağlantı; `npm test` 1063/1063, `i18n:check` 63/63): `RacingStage`/`RacingRaceView` (AppState, bant kaydı telefonda, `crossed` işareti), liderlik + geçmiş ekranı, bağlantılar (oyun sayfası, sonuçlar, antrenman menüsü), tr + en.
- ✅ 3.4 Doğrulama (canlı test merge sonrası **29/29**, aşağıdaki günlük; yapılan: tsc, `npm test` 1063/1063, i18n 63/63, yerel SQL 77/77 + 82/82, web dışa aktarma, Chromium test sayfaları (canlı pano, 5 sn donma → saat yakalandı, yenileme → kaldığı yerden devam, liderlik + Yarışlarım tr/en); **kalan:** canlı test `SBT=proxy-injected python3 supabase/verification/live_racing.py` — migration canlıda olmalı, yani merge + Deploy sonrası; elle uygulama bu oturumda izin verilmedi): tsc, npm test, i18n, yerel SQL, web dışa aktarma + Chromium, **canlı test** (atılabilir kullanıcılarla, otopilot bandı, `racing-verify` uçtan uca).
- ✅ 3.5 Dokümanlar (`docs/RACING-GAME.md` §8), PR #61, merge (`ff7fbcb`), Deploy kontrolü (migration + `racing-verify` + EAS).

### Faz 2 adımları (her adım bitince ✅)
- ✅ 2.1 Motor (`engine/tape.ts`, `engine/verify.ts`, `engine/__tests__/verify.test.ts` 11 test; anlık görüntü her 240 adımda, float64 base64; 1 ULP farklı matematikle sürülen koşu doğrulanıyor, ışınlama/nitro/girdi değişikliği reddediliyor): girdi bandı (`engine/tape.ts`: 60 Hz, adım başına 16 bit `encodeInput`, sıkıştırma) + **parçalı doğrulama** (`engine/verify.ts`):
  istemci her kontrol noktasında aracın durumunu da gönderir; sunucu bir önceki noktanın durumundan başlayıp bandı yeniden oynatır ve
  sonraki noktada durumun toleransla tuttuğunu kontrol eder. Neden: Hermes (telefon) ile V8 (Edge Function) arasında `Math.sin/atan2`
  son basamak farkı uzun bir yarışta büyüyebilir; parça başına (~5 sn) hata büyümez. Testler (sahte bant, değiştirilmiş durum, eksik tur reddedilir).
- ✅ 2.2 Migration `supabase/migrations/20261212100000_racing_race.sql` (yazıldı; canlıya merge ile gidecek): `racing` oyunu `public.games`'e (2–8 kişi), ayarlar SQL'de doğrulanır
  (pist, tur 1/2/3/5, mod, nitro), ev sahibi herkes hazır olunca başlatır, geri sayım sunucu saatiyle, yarış süresi sınırı, ilk bitirenden sonra
  bitiş penceresi, puan/sıra, `racing_runs` tablosu (RLS), yalnızca servis rolünün çağırdığı `racing_submit_open/record`, hayalet kanalı
  `game:<oda>:ghost` için `can_use_subway_ghost` gövdesine `racing` eklenir. `_game_settings/_game_dispatch/_game_view_of/_game_join`
  son sürümleri (20261212000000_subway_race.sql) korunarak racing dalı eklenir.
- ✅ 2.3 Rollback `supabase/rollback/20261212100000_racing_race.down.sql` + yerel doğrulama `supabase/verification/local_racing.py` **82/82** (Subway `local_subway.py` hâlâ 95/95). Yerel Postgres: `su postgres -s /bin/sh -c "/usr/lib/postgresql/16/bin/initdb -D /var/tmp/pgracing -U postgres -A trust && /usr/lib/postgresql/16/bin/pg_ctl -D /var/tmp/pgracing -o '-p 5544 -k /tmp' -l /var/tmp/pgracing/log start"`, sonra `createdb -h /tmp -p 5544 -U postgres rc && python3 supabase/verification/local_racing.py rc`
  (yerel Postgres 16: `/usr/lib/postgresql/16/bin`, `local_subway.py` gibi; rollback ve yeniden uygulama dahil).
- ✅ 2.4 Edge Function `supabase/functions/racing-verify/` (handler + `engine.bundle.js` 37 KiB; `verifier.test.ts` 11 test; `deploy.yml`'e eklendi) + paketleyici `tools/racing/build-verifier.mjs` (`npm run racing:verifier`),
  paket kaynaktan eskiyse kırılan test. Merge sonrası `deploy.yml` fonksiyonu dağıtır (functions adımı listesine eklenmeli).
- ✅ 2.5 İstemci: `engine/ghost.ts` (paket kodla/çöz + alıcıda aralık kontrolü, Hermite ara değerleme, 0,48 sn geriden çizim, canlı sıra),
  `RacingStage` çevrim içi modu (sunucu saatiyle başlar, bant kaydeder, 5 Hz poz yollar, hayaletleri yarı saydam çizer), `games/racing/RacingRaceView.tsx`
  (tam ekran, X ile çıkış, pes et, sıralama panosu, süre sınırı, bant gönderme + 3 deneme), `RacingResults.tsx`, `games/racing/room.ts` (sunucu görünümü),
  `catalog.ts` racing manifest + ayarlar (pist/tur/mod), servis `submitRacing` + `racingGhosts`, oda kurma/lobi metinleri oyuna göre, detayda
  "Tek başına antrenman" butonu; tr + en. Araba: antrenmanda son seçilen (lobide araba seçimi Faz 4). Hayaletlerde isim etiketi yok (panoda isimler var).
- ✅ 2.6 Doğrulama: `tsc` temiz, `npm test` 1042/1042, `i18n:check` 63/63, `local_racing.py` 82/82 + `local_subway.py` 95/95, web export başarılı.
  Chromium'da **commit edilmeyen** bir test sayfasıyla (sahte oda + otopilotla sürülen hayalet, gerçek `RacingRaceView`) bekleme → 3-2-1-GO →
  hayalet ilerliyor → canlı sıra → kalan süre → "Süre doldu" görüldü; hayalet gece çok soluktu → parıltı + işaret eklendi. Test sayfası betiği
  yeniden kurmak için: `app/racing-harness.tsx` (sahte `session.view`, `unavailableGamesService.racingGhosts` geçici olarak `globalThis.__feed`'e bağlanır),
  sonra `npx expo export --platform web --output-dir <scratchpad>`; ikisini de geri al. **Canlı test yapılmadı** (yönetim token'ı yok).
- ✅ 2.7 Dokümanlar: `docs/RACING-GAME.md` (§3 hayalet modeli, §7 Faz 2 içeriği), `docs/GAME-ENGINE.md`, `MODULES.md`, `PROJECT_PROGRESS.md` (10ah). PR + merge: aşağıdaki günlükte.

## Ortam ve kimlik bilgileri (2026-12-12 durumu)
- **Güncelleme (2026-12-12, oturum `claude/intelligent-turing-4venc8`): bu oturumda `api.supabase.com` proxy ile çalışıyor** (`SBT=proxy-injected`; salt okunur sorgu başarılı). Canlı testler (`live_*.py`) çalıştırılabilir. Aşağıdaki madde önceki oturumun durumudur.
- *(Önceki oturum)* **Supabase yönetim token'ı bu oturumda YOK** (`api.supabase.com` 401). Sonuç: migration'lar elle uygulanamaz, canlı testler (`live_*.py`)
  çalıştırılamaz. Migration ve Edge Function, PR `main`'e birleşince `.github/workflows/deploy.yml` ile **otomatik** uygulanır (çalışıyor).
  Canlı test gerekiyorsa `request_credential` ile `api.supabase.com` için token istenir (sohbette asla sır istenmez).
- Cloudflare token'ı geçersiz (kod 9109); hayalet kararıyla artık gerekmiyor.
- Geliştirme dalı oturum talimatından gelir (bu oturumda `claude/dreamy-einstein-kbjqry`). Commit sonuna oturumun attribution satırları eklenir.
- PR yalnızca `gh api` (REST) ile açılır/birleştirilir: `gh api repos/aliq0330/socialhub-mobile/pulls ...`,
  `gh api -X PUT repos/aliq0330/socialhub-mobile/pulls/<n>/merge -f merge_method=merge -f sha=<head>`.

## Kontrol komutları
```bash
npx tsc --noEmit
npm test                                   # 1007 test (Faz 1 sonu)
npm run i18n:check
node --test src/features/games/games/racing/engine/__tests__/racing.test.ts
npx expo export --platform web --output-dir /tmp/<klasör>   # asla repo içine değil
```
Chromium denemesi: dışa aktarılan klasörü SPA sunucusuyla aç, "Continue in demo mode" → "Play a game" → "SocialHub Racing"
(sayfayı yeniden yüklemek demo modundan çıkarır; uygulama içinde tıklayarak gezin). Klavye: oklar/WASD, Space = drift, Shift/N = nitro.

## Önemli dosyalar
- Motor: `src/features/games/games/racing/engine/` (saf TS, `.ts` göreli importlar, deterministik; `race.ts` yarış durum makinesi, `input.ts` 16 bit kodlama).
- Çizim: `src/features/games/games/racing/rendering/` (`racingView.ts` sahne, `pbrCar.ts` araçlar, `carModel.ts` yedek araç, `assets.ts` + `assetFiles.ts` dosyalar, `trackMesh.ts`, `environment.ts`, `trackDressing.ts`, `shading.ts`, `mirror.ts`, `post.ts`, `chaseCamera.ts`, `effects.ts`; `docs/RACING-GAME.md` §13).
- Ses: `src/features/games/games/racing/audio/` (`mix.ts` saf, `useRacingSound.ts`); dosyalar ve lisans kaydı `src/features/games/games/racing/assets/`. Araç, çevre ve ses üretimi: `tools/racing/*.py` (`docs/RACING-GAME.md` §13); model lisansları `assets/racing/THIRD_PARTY.md`.
- Ekran: `src/features/games/games/racing/screens/RacingScreen.tsx`, `components/RacingStage.tsx` (GLView döngüsü).
- Örnek alınacak çok oyunculu oyun: Subway yarışı (`supabase/migrations/20261212000000_subway_race.sql`, `supabase/functions/subway-verify/`,
  `tools/subway/`, `src/features/games/games/subway/`, `supabase/verification/{local,live}_subway.*`, `docs/SUBWAY-GAME.md` §5).

## Bilinen açıklar
Ödüller canlıda denenmedi (yönetim token'ı çalışmadı). Telefonda hiç denenmedi (yatay ekranın iOS'ta dönüp dönmediği bilinmiyor; ses iOS'ta duyulmadı: AVPlayer varispeed perde, döngü başındaki kısa boşluk, sessiz anahtarı denenmedi); lobi gerçek sunucuya karşı tarayıcıda görülmedi (yalnızca test sayfasıyla); Realtime kotası ayda ~80 dolu oda (tahmin).

## Orijinal görev özeti
"SOCIALHUB – REAL-TIME MULTIPLAYER CAR RACING GAME": gerçek zamanlı çok oyunculu 3D arcade yarış; nitro, drift; 3 pist (City Night,
Coastal Highway, Mountain); 5+ araç; lobi/oda, hazır sistemi, eşzamanlı 3-2-1-GO, ev sahibi devri, yeniden bağlanma; sunucu otoriteli sonuçlar;
XP/ödül sunucuda; RLS; Düşük/Orta/Yüksek kalite; dokunmatik sol/sağ/fren/gaz/nitro/drift (çoklu dokunuş); HUD (hız, nitro, tur, sıra, süre,
mini harita, kontrol noktası, drift, geri sayım); kovalayan kamera; modüler dosyalar; 20 test senaryosu; 7 faz. Referans: Subway Game portu
(`src/features/games/games/subway/`).

## İlerleme günlüğü (en yeni üstte)
- 2026-12-22: **Görünüm, ses ve kamera baştan** (PROJECT_PROGRESS.md 10cv, `docs/RACING-GAME.md` §13): Kenney arabaları ve sesleri kalktı, gerçek dokulu araçlar ve pistler geldi, post-processing var. Telefonda denenmedi.
- 2026-12-12: **Faz 6 + 7 birleşti.** PR [#67](https://github.com/aliq0330/socialhub-mobile/pull/67) **MERGED** (`d4c3593`; CI, Web, Deploy yeşil; Deploy günlüğünde "Applying migration 20261215000000_racing_rewards.sql", "Deployed Functions ... racing-verify", EAS `preview` "Published!"). Yönetim API'si merge sonrası da "JWT could not be decoded": canlı test yapılamadı. Sıradaki: token çalışınca canlı ödül testi; sahibin iPhone'da `docs/RACING-DEVICE-TEST.md` listesini doldurması.
- 2026-12-12: **Faz 6 + 7 tek PR'da** (sahibin isteği "Kalan 2 fazı beraber yap ve merge et"). Ödüller sunucuda (yerel 94/94), yatay ekran, performans, kota tahmini, cihaz listesi. `npm test` 1095/1095, i18n 63/63. Telefon testi ve canlı test yok (yönetim token'ı çalışmadı). 
- 2026-12-12: **Faz 5 bitti.** PR #65 MERGED (`69a74a6`); CI, Web, Deploy yeşil; Deploy'da migration yok ("Remote database is up to date"), EAS `preview` "Published!". Sıradaki: **Faz 6** (ödüller: XP/coin/açılan içerik, sunucu sonucundan SQL'de). Sahibin iPhone'da yeni arabaları ve sesleri denemesi bekleniyor.
- 2026-12-12: Faz 5.0–5.4 bitti (Kenney Car Kit araçları, pist süsleri, sesler + aç/kapa; `npm test` 1079/1079). Sıradaki: PR, CI, merge, Deploy (EAS) kontrolü.
- 2026-12-12: **Faz 5 başladı** (dal `claude/intelligent-turing-4venc8`, `main` `99637a5` üstünde). Kaynak incelemesi ve adım listesi yukarıda.
- 2026-12-12: **Faz 4 bitti.** PR #63 MERGED (`a17e06a`); Deploy günlüğünde "Applying migration 20261214000000_racing_lobby.sql", "Deployed Functions ... racing-verify", EAS yüklendi. Canlı `live_racing_lobby.py` 39/39 (8 sürücülü yük testinde hayalet teslimatı %100, kısıtlama görülmedi), `live_racing.py` 29/29. Sıradaki: **Faz 5** (lisanslı GLB araçlar + lisans kaydı, pist süsleri, motor/lastik/nitro sesleri). Not: merge izin denetimine takılıyor; sahip komutu onaylayınca çalışıyor.
- 2026-12-12: Faz 4.1–4.3 bitti, 4.4'ün yerel kısmı bitti; canlı test + yük testi betiği `live_racing_lobby.{py,mjs}` yazıldı (10 atılabilir kullanıcı; başka biri racing hızlı eşleşmesindeyse o bölüm atlanır). Sıradaki: PR, CI, merge, Deploy, canlı test.
- 2026-12-12: **Faz 4 başladı** (dal `claude/intelligent-turing-4venc8`, `main` `38a4629` üstünde). İnceleme ve adım listesi yukarıda.
- 2026-12-12: **Faz 3 bitti.** PR #61 MERGED (`ff7fbcb`); Deploy migration `20261213000000_racing_boards.sql` ve `racing-verify`'ı uyguladı, EAS yayımlandı. Canlı test `SBT=proxy-injected python3 supabase/verification/live_racing.py` 29/29 (ilk çalıştırma 28/29: betikteki kurcalama denemesi zayıftı, düzeltildi). Sıradaki: **Faz 4** (lobide araba/boya seçimi, davet/hızlı eşleşme/sohbette paylaşma, ev sahibi devri, 8 kişilik yük testi). Not: merge ve elle SQL bu ortamda izin denetimine takılabilir; sahip onay verirse çalışır.
- 2026-12-12: Faz 3.1–3.3 bitti, 3.4'ün yerel kısmı bitti; canlı test betiği `live_racing.{py,mjs}` yazıldı (merge sonrası çalıştırılacak). PR [#61](https://github.com/aliq0330/socialhub-mobile/pull/61) açıldı. Sıradaki: CI, merge, Deploy, canlı test.
- 2026-12-12: PR #60 MERGED (`461a066`); Deploy migration'ı ve `racing-verify`'ı uyguladı (günlükte görüldü); canlı DB'de `racing` + `racing_runs` (RLS açık, 0 satır). Bu oturumda yönetim API'si var. Faz 3 başladı (dal `claude/intelligent-turing-4venc8`).
- 2026-12-12: Faz 2.6–2.7 bitti (doğrulama + dokümanlar). PR #60 açıldı; CI yeşilse birleştirilecek, sonra Deploy kontrolü ve Faz 3.
- 2026-12-12: Faz 2.5 bitti (istemci + hayaletler). `tsc` temiz, `npm test` 1042/1042, `i18n:check` yeşil. Henüz PR yok; sıradaki adım 2.6 doğrulama.
- 2026-12-12: Faz 2.4 bitti: `racing-verify` (oturum kontrolü → `racing_submit_open` ile ayar + slot sunucudan → `verifySubmission` → `racing_submit_record`). Motor değişince `npm run racing:verifier` çalıştırılıp paket commit edilmeli (test kırılır). `npm test` 1029/1029.
- 2026-12-12: Faz 2.2–2.3 bitti: `racing` oyunu (2–8, autoStart, ayarlar SQL'de), 8 sn geri sayım, 600 sn sınır, ilk bitirenden sonra 60 sn, drift modunda drift puanına göre sıra, `racing_runs`, servis rolü `racing_submit_open/record`, hayalet kanalı `can_use_subway_ghost` racing'i de kabul ediyor. Not: Subway rollback'i racing'den önce çalıştırılırsa racing dalı silinir; önce racing rollback'i.
- 2026-12-12: Faz 2.1 bitti (bant + parçalı doğrulama; `RacerEntry.slot`; `config.ts` GHOST_HZ=5, SNAPSHOT_EVERY_TICKS=240, RACE_LIMIT_SECONDS=600). Devir notu PR #59 MERGED (`c4cf19c`).
- 2026-12-12: Faz 1 birleştirildi (PR #58). Sahip hayalet modelini seçti; bu devir notu oluşturuldu.
