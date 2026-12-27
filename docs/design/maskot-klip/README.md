# Maskot klibi (kedi)

Sahibin tek görselinden (`maskot.png`) yapılan 2D kukla ve 10 saniyelik tanıtım klibi (1080 x 1920, 30 kare/sn, sesli). Meshy ya da başka bir servis kullanılmaz. Uygulamada **değildir**; yalnız taslaktır.

- `parts.py <görsel> <klasör>`: görseli parçalara böler (kafa, kollar, kuyruk, zil, gözler), arkada kalan yerleri tüyle doldurur.
- `puppet.js`: parçaları oynatan kukla. `clip.html`: sahne, yazılar, hareketler (`frame(t)`) ve şeffaf el sallama döngüsü (`loop(t)`).
- `music.py`: klibin sesi, tamamı kodla üretilir. `render.cjs`: kareleri çizer.

Çalıştırma (depo dışında bir klasörde): `pip install opencv-python-headless scipy numpy pillow`; klasöre bu dosyaları, `three.js` (three 0.166 `three.module.min.js`), `sora.ttf` (Sora ExtraBold) ve `art/` (`assets/art/icons` ile `gifts` resimleri) koy; `p t f l` klasörlerini aç; `python3 parts.py maskot.png p`; `python3 -m http.server 8123`; `node render.cjs clip 0 300` ve `node render.cjs loop`; `python3 music.py`; sonra `ffmpeg` ile birleştir.
