# DEVİR: oyunlar ve jeton ekonomisi (2026-12-23)

Bu dosya işi **başka bir hesaptan / oturumdan** kaldığı yerden sürdürmek içindir. Eski sohbet yeni hesapta görünmez; gereken her şey burada ve depodadır.
Önce `CLAUDE.md`, `RULES.md`, `PROJECT_PROGRESS.md` okunur (sahibin zorunlu kuralı), sonra bu dosya. Sahibe **Türkçe** cevap verilir.

## 1. Şu an neredeyiz
- **Ana dal (`main`)** yazıldığında `67fcd1f` (PR #184); CI, Web ve Deploy yeşil. Başka oturumlar da aynı depoda çalışıyor: işe başlamadan `git fetch origin main` yap.
- **Üç oyun dalgası bitti ve yayında:** 1) Bowling, Renk Fırtınası, Yasak Kelime (#169); 2) Gemideki Hain (#173), Şehrin Sahibi (#176); 3) Dama, Dörtle, Mangala, Domino (#181), King, 51, Blöf (#182).
- **Sayılar:** uygulamada 35 oyun; 6 kart oyunu (Pişti, Batak, Renk Fırtınası, King, 51, Blöf) ve 10 masa oyunu (Satranç, Tavla, Ludo, Amiral Battı, Dama, Dörtle, Mangala, Domino, Şehrin Sahibi, Okey).
- **Belgeler:** `docs/CARD-GAMES.md`, `docs/BOARD-GAMES.md`, `docs/GAME-STORE.md`, `docs/GAME-LOOKS.md`, `docs/PHASE-8-ECONOMY.md`, kurallar `RULES.md` J ve L.

## 2. Sahibin cevabı beklenen iki konu
> **Kapandı (2026-12-23).** 2.1: sahip kabul etti, çiplerle birlikte yapıldı (`docs/GAME-CHIPS.md`, ilerleme bölümü 10el; farklar: günlük görev 20 jeton, aynı kişilerle 10 maçtan sonra yarım). 2.2: sahip "Hayır" dedi, kural eklenmedi. Aşağısı o günkü durumdur.
### 2.1 Ekonomi değişiklikleri
Sahip sordu: "Her oyunun ekonomisi nasıl olmalı ve genel ekonomi nasıl olmalı". Öneri sunuldu; son soru **"Bu üç değişikliği yapıp birleştireyim mi?"** idi ve cevap henüz gelmedi.

Bugünkü durum (yerel Postgres'e uygulanmış migration'lardan okundu):
- Maç ödülü (King gibi): katılım 8, birinciye ek 12, geçilen kişi başı 4 jeton; 4 kişilik maçta birinci 32, sonuncu 8. Trivia, Kelime Zinciri, Hafıza, Metro aynı jetonu verir; Yarış farklı (10 / 15 / 5).
- Maç ödülü sınırı **zaten var:** oyun başına günde 20 ödüllü maç, maçlardan günde en fazla 3000 jeton (bütün oyunlar), en kısa maç süresi (çoğu oyunda 60 sn). Görev ve başarı jetonu bu sınıra girmez.
- Görevler: 32 oyunun her birinde; günlük görevlerin toplamı 2000 jetonu aşıyor. Günlük giriş 7 günde 10–100 jeton.
- Fiyatlar 100 / 240 / 520 / 1200; bir oyunun mağazasının tamamı yaklaşık 4.100–11.200 jeton, hepsi birlikte 517 ürün, 256.160 jeton.
- Okey ve NIGHTFALL jeton vermez (sonucu Supabase doğrulamaz).

Önerilen üç değişiklik:
1. **Süreye göre ödül:** kısa (katılım 8, birinci +12, kişi başı 4), orta (14, +20, 5), uzun (25, +35, 8). Hangi oyun hangi gruba girecek: gerçek maç süreleri belirlesin. Seviye, başarı, ödül yolu oyuna özel kalır.
2. **Günlük görev sınırı:** bütün oyunlardan toplam günde 5 görev ödül versin.
3. **Anlaşmalı maç koruması:** aynı kişilerle günde 5 maçtan sonra jeton azalsın, seviye puanı sürsün.

Ayrıca söylenen genel fikirler (işe dahil değil): günlük hedef kazanç 150 / 400 / en fazla 1000 jeton (tahmin); fiyatlar aynı; yeni harcama yerleri (sezonluk koleksiyon, ev eşyası, etkinlik süsü); **jetonla bahis yok**; gerçek para şimdilik yok, gelirse yalnız görünüm.

Yapılırsa: yeni migration + geri alma + yerel doğrulama (`local_economy.py`, `local_game_stores.py`, `local_referee.sh`), TypeScript eşlik testi (`rewards/__tests__`), `PHASE-8-ECONOMY.md` güncellemesi. Kimsenin jetonu ya da ürünü silinmez.

### 2.2 Kalıcı kural sorusu
"Her yeni oyun, birleştirilmeden önce yerel veritabanında baştan sona bir maç oynar" kuralı eklensin mi? Sahip "evet" demeden `RULES.md`'ye yazılmaz.

## 3. Denenmeyenler
- Üçüncü dalganın yedi oyunu **gerçek telefonda** (hız, dokunuş, ses) ve canlı Supabase'de birden çok gerçek kişiyle denenmedi.
- King, Dama, Mangala, Domino ekranda maç sonuna kadar oynanmadı (motorları ve hakem sonuna kadar oynadı).
- Yeni oyun adayları (henüz istenmedi): kelime tahtası, 5 harfli kelime düellosu, "Ben kimim?", iki doğru bir yalan; dart, masa tenisi, penaltı, engelli parkur, bomba kimde, saklambaç; blok bulmaca, 2048, sudoku.

## 4. Yeni hesapta kurulacaklar (sahip yapar)
1. **GitHub:** Claude'da GitHub'ı bağla; Claude GitHub App bu depoda (`aliq0330/socialhub-mobile`) yetkili olsun. Oturumu bu depoyla aç.
2. **Ortam anahtarları** (Claude ortam ayarlarında "network secrets"; **sohbete asla yapıştırma**). Eski ortamda üç tane vardı, `Authorization` başlığıyla: `api.supabase.com`, `api.cloudflare.com`, `mcp.meshy.ai`. Yalnız ilgili iş için gerekir (canlı veritabanı, Cloudflare, Meshy). Ağ erişimi eski ortamda sınırsızdı; ortam değişkeni ve kurulum betiği yoktu.
3. **Yayın için bir şey yapma:** birleştirme sonrası yayını GitHub Actions yapar (`deploy.yml`, `web.yml`); anahtarları depo ayarlarındadır, hesaba bağlı değildir.
4. **Zamanlanmış görev yok**, taşınacak bir şey yok. Eski `mcp__Supabase__*` bağlayıcısı kullanılmaz (`RULES.md` B).

## 5. Çalışma notları (yeni oturum için)
- Yeni oturuma kendi çalışma dalı verilir; bu devir ana dalda değilse önce `git fetch origin claude/inspiring-heisenberg-tf28x0` ile oku.
- **Yerel veritabanı:** `ci.yml` içindeki gibi `initdb` + `pg_ctl` (port 5544, soket /tmp, `postgres` kullanıcısı), sonra `supabase/verification/local_*.py` başlarındaki komut; hakem için `sh supabase/verification/local_referee.sh <oyun ...>`.
- **Ekranda deneme:** `EXPO_PUBLIC_STORE_PICTURES=1 npx expo export --platform web --output-dir <depo dışı klasör>`, bilinmeyen yolları `index.html`'e veren bir sunucu, Playwright ile `/games/solo/<id>` (bilgisayara karşı).
- **Migration numarası:** yazıldığında son dosya `20270123000000_inbox.sql`; son ilerleme bölümü `10ei`.
- Birleştirme ancak sahibin açık onayıyla. "üçüncü dalgayı da yap ve merge et" onayı kullanıldı; yeni işler için yeni onay gerekir.
- Açık duran eski PR'lar (#151, #138, #131, #130, #90) başka işlere aittir; dokunma.
