# SocialHub Racing: iPhone ve çoklu cihaz test listesi

Bu listeyi sahip iPhone'da **Expo Go** ile doldurur (EAS Update, kanal `preview`). Bu dosyayı yazan oturumun telefonu yoktu: aşağıdaki
maddelerin **hiçbiri telefonda denenmedi**. Sonuçlar `PROJECT_PROGRESS.md` dosyasına yazılır; hepsi geçmeden "DEVICE_TESTED" denmez (RULES).
Teknik ayrıntı: `docs/RACING-GAME.md` §11 (ödüller) ve §12 (yatay ekran, performans, kota).

Her madde için not: ✅ çalıştı / ❌ çalışmadı (ne gördünüz, ekran görüntüsü) / ⏭ denenmedi.

## 1. Tek iPhone: antrenman (Oyunlar > Tek başına oyna > SocialHub Racing)
1. Yarış açılınca ekran **yataya** dönüyor mu? Görüntü bozulmadan, tam ekran mı? (iOS kilidi reddederse dikey kalır; o zaman ❌ değil, not edin.)
2. Sağ üstteki telefon düğmesiyle dikey ↔ yatay geçiş: araba ve HUD yeni boyuta oturuyor mu, kontroller çalışmaya devam ediyor mu?
3. Yatayda: hız göstergesi, tur/sıra kutusu, mini harita ve Nitro/Drift/Fren/Gaz düğmeleri üst üste biniyor mu? Çentik (notch) tarafında bir şey kesiliyor mu?
4. Yarıştan çıkınca (X) uygulama **dikeye** geri dönüyor mu? Profil, sohbet gibi diğer ekranlar dikey kalıyor mu?
5. Menüde "Yarışta ekran: Yatay / Dikey" seçimi uygulamayı kapatıp açınca hatırlanıyor mu?
6. Akıcılık: City Night, Coastal Highway ve Mountain Pass'te Orta ve Yüksek kalitede takılma var mı? (Kalite kendiliğinden düşerse not edin.)
7. Ses: motor, kayma, nitro, çarpma duyuluyor mu? Sessiz anahtarı açıkken ne oluyor? Hoparlör düğmesi sesi kesiyor mu?
8. İki parmakla aynı anda gaz + direksiyon, gaz + nitro çalışıyor mu?
9. (2026-12-22) Yeni görünüm: arabalar, binalar ve gökyüzü dokulu mu geliyor (düz renkli kutu gibi bir araba = dosya açılmadı)? İlk açılışta yükleme kaç saniye sürüyor?
10. (2026-12-22) Nitroda alev, parlama ve hız bulanıklığı görünüyor mu? Hızlanınca kamera arabaya yakın kalıyor mu?
11. (2026-12-22) Motor sesi devirle birlikte doğal yükseliyor mu, vites geçişi duyuluyor mu, döngüde boşluk var mı?

## 2. Tek iPhone: ödüller (Profil > Ödüller)
1. Giriş yapılmışken sayfa gerçek veriyi gösteriyor mu (başta seviye 1, 0 XP, 0 coin; "Demo ilerlemesi" yazısı **olmamalı**)?
2. Başarımlar ve "Yarış boyaları" listesi; açılmamış boyalarda "Seviye 2 gerekli" / "… coin daha gerekli" gibi neden yazıyor mu?
3. Uzun İngilizce metinlerde (dili İngilizceye alın) taşma var mı?

## 3. İki telefon (iki hesap): çevrim içi yarış
1. Telefon A oda kurar (Oyunlar > SocialHub Racing > Oda oluştur), B katılır (davet veya hızlı eşleşme).
2. Lobide ikisi de araba ve boya seçer; kilitli boyalar soluk ve kilitli mi, dokununca "Kilitli boya: Profil > Ödüller’den açın" ipucu çıkıyor mu?
3. 3-2-1-GO iki telefonda aynı anda mı? Yarış ekranı iki telefonda da yataya dönüyor mu?
4. Diğer sürücü hayalet olarak görünüyor ve akıcı hareket ediyor mu? Canlı sıra doğru mu?
5. Bir telefon yarış sırasında uygulamayı arka plana alıp 5–10 sn sonra dönsün: yarış kaldığı yerden sürüyor mu?
6. Bitişte sonuç kartı: süreler, sıralar ve **"Kazandıklarınız"** kutusu (+XP · +coin, günün ilk yarışı bonusu, seviye atlama) görünüyor mu?
7. Profil > Ödüller'de XP, coin, yarış/galibiyet sayısı yarışa göre arttı mı? Aynı yarış için ödül iki kez yazılmamalı.
8. Yeterli coin ve seviye olunca bir boyayı açın: coin düşüyor mu, boya lobide ve antrenmanda seçilebiliyor mu?
9. Pist liderliğinde (sonuç kartındaki "Bu pistin liderlik tablosu") süreler görünüyor mu?

## 4. Sahibin dönüşü için kısa şablon
```
Telefon: iPhone __ / iOS __  ·  Expo Go sürümü: __  ·  EAS güncellemesi: __
1.1 _  1.2 _  1.3 _  1.4 _  1.5 _  1.6 _  1.7 _  1.8 _
2.1 _  2.2 _  2.3 _
3.1 _  3.2 _  3.3 _  3.4 _  3.5 _  3.6 _  3.7 _  3.8 _  3.9 _
Notlar / ekran görüntüleri:
```
