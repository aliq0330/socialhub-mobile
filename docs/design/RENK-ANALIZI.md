# TopTop ve WePlay neden daha renkli duruyor, bizde ne yapılabilir (2026-12-22)

**Durum: öneri. Uygulama kodunda hiçbir şey değişmedi; sahibin seçimi bekleniyor.**
Kaynak: App Store tanıtım görselleri (TopTop 3.31.0 TR ve 3.30.0 US, WePlay 6.8.2 US ve 6.11.5 TR). Uygulamaların kendisi açılıp gezilmedi; mağaza görselleri tanıtım için
süslenmiştir. Bizim taraf: web derlemesi, demo modu, 390x844, koyu tema (varsayılan). Rakip görselleri depoya konmadı, kopyalanmaz.

## Ölçüm (oyun kartlarının içi, HSV ortancası)
| | Doygunluk | Parlaklık | Ayrı ton | Kenar yoğunluğu |
| --- | --- | --- | --- | --- |
| TopTop | 0,63 | 0,85 | 265 | %21 |
| WePlay (US) | 0,66 | 0,86 | 139 | %13 |
| Biz, bugün | 0,73 | **0,52** | **18** | **%2** |
| Biz, deneme | 0,68 | 0,92 | 49 | %4 |

Sonuç: eksik olan renk değil, **ışık ve resim**. Renklerimiz onlardan daha doygun ama koyu ve düz.

## Sebepler
1. Kart renkleri parlak (0,85); bizim `covers` koyu (0,31 - 0,84, ortalama 0,52).
2. Her kartta resim ve karakter var, kartın dışına taşıyor; bizde küçük tek renk çizgi simge.
3. Kartta gradyan, üst parlama ve kalın alt kenar var; bizde tek düz renk.
4. Zemin renkli (TopTop koyu mor, WePlay beyaz); bizde siyaha yakın (#05050A).
5. Oyun adı logo gibi; bizde tek yazı tipi.
6. Coin, sıralama, görev simgeleri çok renkli ve en üstte; bizde tek renk çizgi.
7. Oyun içinde emoji balonu, süslü profil çerçevesi, hediye, ışık patlaması; bizde maç sakin, avatarlar küçük harfli daire.
8. TopTop'un her tanıtım görselinde aynı maskot var; bizde maskot yok.
9. İkisi de oyunu ilk ekrana koyuyor; bizde oyunlar alt çubukta yok, ana sayfada aşağıda.

## Bizde hazır olan
`games/<id>/look.ts` ve `LookArt`: 21 oyunun çizimi, yazı tipi ve renkleri var, yalnız oyunun içinde kullanılıyor. `kit/Burst.tsx`: patlama efekti, yalnız Pişti, Batak ve Çiz ve Tahmin Et'te.
`expo-linear-gradient`, `react-native-svg`, `reanimated`, `expo-haptics`, `expo-audio` kurulu. Yeni paket gerekmez.

## Öneriler (etki / iş sırasıyla)
Hepsinin mockup'ı: https://claude.ai/artifact/D3B3JfbtyWBCbstHR4tR2z (yalnız sahibine açık; kaynaklar `renkli-mockup/`).

1. **Oyun kartları:** parlak gradyan (doygunluk 0,55 - 0,78, parlaklık 0,86 - 1), `LookArt`, oyunun yazı tipi, üst parlama, 6 px koyu alt kenar. Denendi, çalıştı.
   Eksiği: beyaz yazı açık yeşil, sarı ve turkuazda yeterince okunmuyor (RULES.md J.12: 4,5:1); bu renkler koyulaştırılmalı ya da yazı koyu olmalı. Kelime Zinciri ve Hafıza çizimleri sönük, Bil Bakalım'ın perdesi karanlık.
2. **Zemin:** siyah yerine koyu mor/lacivert geçiş (örnek #1A1230 - #0E0B1E), bölüm başına hafif renk.
3. **Oyunlar alt çubukta;** sayfanın üstünde coin, seviye, sıralama ve görev.
4. **Çok renkli simge seti:** coin, kupa, görev, hediye, günlük ödül.
5. **Maç içi canlılık:** emoji tepkileri, sıradaki oyuncuda parlayan büyük avatar, bütün oyunlarda `Burst`, "PİŞTİ!" gibi büyük yazılar.
6. **Kapak resimleri:** oyun başına 3D resim, karakter karttan taşar.
7. **Profil çerçevesi, giriş efekti, hediye animasyonu** (coin ile alınan).
8. **Maskot** (kendi özgün karakterimiz; RULES.md M yalnız iki avatara izin verir, sahibin kararı ve kural değişikliği gerekir).

## Dikkat
- Bu yön "Canlı" tasarımını (tek limon vurgu, düz yüzeyler, RULES.md C.10) değiştirir: 1, 2 ve 4 için kural da güncellenmeli.
- Hepsini her ekrana koymayalım: oyun, ödül ve mağaza renkli; mesaj, ayar ve güvenlik sakin kalsın.
- "Hareketi azalt" ayarı bütün efektleri kapatmalı; telefonda kare hızı ölçülmeli.
