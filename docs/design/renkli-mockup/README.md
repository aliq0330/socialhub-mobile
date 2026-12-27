# Renkli tasarım mockup'ı: çizim kaynakları

> 2026-12-27: maskot Limo'nun yerine kedi Catpa geçti. Maskot resimleri, çıkartmalar, çerçevesi ve uygulama ikonu artık `tools/mascot/` ile yapılır; buradaki `stickers.py` çalıştırılırsa kedinin çıkartmalarının üstüne yazar, çalıştırmayın.

Tuval: https://claude.ai/artifact/D3B3JfbtyWBCbstHR4tR2z (yalnız sahibine açık). Gerekçe: `../RENK-ANALIZI.md`.
Betikler uygulamanın parçası değildir; ürettikleri resimlerin kullanılanları `assets/art/` içindedir (2026-12-22).

- `lib.py` malzeme, biçim, ışık ve kamera · `models.py` 22 oyun kapağı ve simgeler · `models2.py` maskot Limo, tepkiler, çerçeveler ·
  `board.py` Kızma Birader tahtası · `ava.py`, `avas.py` uygulamanın iki avatarı, kendi kostümleri ve animasyonlarıyla.
- `stickers.py` Limo'nun 15 hareketli çıkartması: `python stickers.py frames all` (4 çekirdekte yaklaşık 10 dakika), sonra `python stickers.py sheets`
  → `assets/art/stickers/` (yeni çıkartma: işlevi ekle, `chat/domain/stickers.ts`, `StickerView.tsx`, iki dilde ad ve SQL listesi).
- `canvas_lib.py`, `canvas_build.py` tuvalin 16 panosunu yazar (görsel adresleri `urls.json` ister).
- Çalıştırma: `pip install bpy pillow numpy`, sonra `python run.py <modül> <adlar|all> [çözünürlük] [örnek]`. Çıktı `.expo/renkli-mockup/` (git dışı).

Modeller Blender'da kodla çizildi; satranç taşı, avatarlar, kostümler ve animasyonlar bu deponun kayıtlı lisanslı dosyalarıdır. Meshy kredisi kullanılmadı.
