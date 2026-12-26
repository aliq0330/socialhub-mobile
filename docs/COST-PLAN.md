# Maliyet planı: ne Cloudflare'a taşınacak, ne Supabase'de kalacak (2026-12-23)

> **Bu bir hesaptır, ölçüm değildir.** Liste fiyatları ve aşağıdaki varsayımlar kullanıldı; hiçbiri gerçek yükle denenmedi. Gerçek fatura yarısı ile iki katı
> arasında olabilir. Sahibin kararı: **görüntülü konuşma şimdilik yok** (belki ileride). 1. adım (mekan yürümesi) 2026-12-23'te kodlandı ve yüklendi (`docs/ROOMS-SERVER.md`); diğer adımlar yapılmadı.
> `docs/SCALING-ARCHITECTURE.md`'deki "hareketi 100 bin yüklemede taşı" sırasının **yerine geçer**: taşıma ilk kalabalıktan önce yapılmalı.

## 1. Taşınacaklar (sırayla)
| Sıra | Ne | Nereye | Ne zaman |
| --- | --- | --- | --- |
| 1 | Mekanlarda yürüme, ifadeler, odada kim var (joystick kalır) | Durable Objects (oda başına bir nesne) | **Şimdi** |
| 2 | Racing ve Subway hayaletleri, canlı çizim | aynı servis | 1'den hemen sonra |
| 3 | Sesli konuşma (oyun odalarında yapıldı 2026-12-25, `docs/VOICE.md`) | Cloudflare Realtime SFU (RealtimeKit değil: dakika ücretli) | Yapılırken doğrudan |
| 4 | Sohbet ve oyunların "bir şey değişti" ipuçları | aynı servis | Binlerce aktif kullanıcıda |
| 5 | Sohbet fotoğraf ve videoları | R2 | Supabase Pro kotaları aşılmaya yaklaşınca |
| 6 | NIGHTFALL, Okey, arena sunucuları | Cloudflare (Containers ya da Durable Objects) | Render ücretsiz sınırı yetmeyince |

## 2. Supabase'de kalacaklar
Giriş ve hesaplar; profil, arkadaşlık, engelleme; oda kaydı ve üyelik (kimin girebileceğine Supabase karar verir, Cloudflare'a kısa ömürlü bilet verilir);
sohbet ve topluluk mesajlarının kendisi; evler, arazi; ödül, mağaza, liderlik; moderasyon; tüm RLS kuralları.

(2026-12-25: oyunların hakemi ve yarışların kontrolü de Cloudflare'a taşındı; Supabase'deki fonksiyonları yalnız geri dönüş yolu: `docs/TABLE-SERVER.md`, `docs/GAMES-SERVER.md`. Aşağıdaki tablo ondan öncedir.)

## 3. Aylık maliyet (1 ve 2 ve 3 ve 5 yapılmış; 4 yapılmamış)
| Kalem (ABD doları) | 100 bin indirme | 100 bin aktif | 1 milyon indirme | 1 milyon aktif |
| --- | --- | --- | --- | --- |
| Aylık / günlük aktif | 15 bin / 4,5 bin | 100 bin / 30 bin | 150 bin / 45 bin | 1 milyon / 300 bin |
| Mekanlarda yürüme (Cloudflare) | 30 | 180 | 260 | 1.700 |
| Sesli konuşma (Cloudflare) | 1 | 290 | 460 | 3.300 |
| Supabase: plan, sunucu, aktif kullanıcı, bağlantı | 75 | 150 | 420 | 4.100 |
| Supabase: sohbet ve oyun mesajları (Realtime) | 60 | 480 | 730 | 4.900 |
| Supabase: hakem çağrıları | 20 | 140 | 210 | 1.400 |
| Supabase: veri çıkışı | 2 | 140 | 220 | 1.600 |
| Dosyalar (R2, 1. yılın sonunda) | 25 | 160 | 240 | 1.600 |
| Oyun sunucuları (kaba tahmin) | 25 | 150 | 250 | 1.500 |
| **Toplam (yuvarlak)** | **250** | **1.700** | **2.800** | **20.000** |
| 4. adım da yapılırsa (kabaca) | 200 | 1.300 | 2.100 | 15.500 |
| Karşılaştırma: yalnız yürüme Supabase'de kalsaydı | 20.000 | 137.000 | 205.000 | 1.370.000 |

Ek: Apple geliştirici hesabı yılda 99 $, Google Play bir kez 25 $. Expo: güncellemeler mağazadan verilirse 0 $.
Dahil değil: görüntülü konuşma, e-posta gönderimi, hata izleme hizmeti, moderasyon için insan emeği, vergiler.

## 4. Varsayımlar (günlük aktif kişi başına, günde)
- Mekanda 15 dakika (10 kişilik oda, yarısı yürüyor, 12,5 Hz; durunca 1 Hz).
- 10 dakika sesli konuşma (saatte 45 MB indirme).
- 20 sohbet mesajı (ortalama 5 alıcı) ve 1 sıra tabanlı oyun (≈100 Realtime mesajı, 80 hakem çağrısı).
- Supabase'den 2 MB veri, 1 MB dosya yükleme. Aynı anda en yüksek bağlantı: günlük aktifin %7'si.
- Sunucu boyutu: Medium (60 $), Large (111 $), XL (210 $), 4XL (960 $); yük testiyle belli olacak.

## 5. Sahibinden gereken
Cloudflare hesabı ve API anahtarı (ortam ayarlarına; sohbete ya da depoya yazılmaz). Başlangıçta ücretsiz plan yeter: hesaba göre günde yaklaşık 8 dolu
10 kişilik oda-saati (Supabase ücretsiz kotası ayda yaklaşık 49 dakika). Büyüyünce ayda 5 $ taban.

## 6. Fiyat kaynakları (2026-12-23'te okundu)
[Supabase faturalama](https://supabase.com/docs/guides/platform/billing-on-supabase) ·
[Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/) ·
[Realtime SFU](https://developers.cloudflare.com/realtime/sfu/pricing/) · [R2](https://developers.cloudflare.com/r2/pricing/) ·
[Render](https://render.com/pricing) · [Expo](https://expo.dev/pricing)

## 7. Seçenek: her şey Cloudflare'da, Supabase yok (2026-12-23, sahibin sorusu; hesap)
| Kalem (ABD doları / ay) | 100 bin indirme | 100 bin aktif | 1 milyon indirme | 1 milyon aktif |
| --- | --- | --- | --- | --- |
| Yürüme (Durable Objects) | 30 | 180 | 260 | 1.700 |
| Sesli konuşma (SFU) | 1 | 290 | 460 | 3.300 |
| Sunucu kodu (Workers) | 10 | 70 | 100 | 700 |
| Veritabanı (D1) | 10 | 170 | 280 | 2.300 |
| Sohbet ve oyun bildirimleri | 10 | 90 | 130 | 850 |
| Dosyalar (R2) | 25 | 160 | 240 | 1.600 |
| Oyun sunucuları (kaba) | 10 | 50 | 80 | 400 |
| **Toplam (yuvarlak)** | **100** | **1.000** | **1.600** | **11.000** |

Ek varsayımlar (günlük aktif kişi başına): 200 sunucu isteği (5 ms CPU), 10.000 satır okuma, 150 satır yazma, yılda 4 MB veritabanı, 600 bildirim teslimi.

Bedeli: veritabanı baştan yazılır (D1, SQLite tabanlı; RLS yok, tüm yetki kontrolü koda taşınır; ≈130 tablo ve yüzlerce fonksiyon); giriş sistemi kendimiz
kurulur (e-posta gönderimi ayrıca); D1 veritabanı başına 10 GB (büyükte yüzden fazla veritabanına bölmek gerekir), hesap başına 1 TB (artırma istenir), her
veritabanı tek iş parçacıklı. Kaynak: [Workers](https://developers.cloudflare.com/workers/platform/pricing/) ·
[D1 fiyat](https://developers.cloudflare.com/d1/platform/pricing/) · [D1 sınırlar](https://developers.cloudflare.com/d1/platform/limits/).

## 8. Dört adım bitince ve sesli konuşma da eklenince (2026-12-24, sahibin sorusu; hesap, ölçüm değil)
**Cloudflare'da:** mekanlar; yarış hayaletleri ve canlı çizim; NIGHTFALL, Okey ve 8 arena oyunu; sohbet ve oyun bildirimleri; sohbet dosyaları; sesli konuşma (yapılırsa).
**Supabase'de:** giriş ve hesaplar, veritabanı, mesajların kendisi, mağaza, oyun hakemi, profil ve gönderi resimleri.

| Kalem (ABD doları / ay) | Ayda 100 bin aktif | Ayda 1 milyon aktif | Aynı anda 100 bin | Aynı anda 1 milyon |
| --- | --- | --- | --- | --- |
| Mekanlar | 170 | 1.700 | 8.100 | 81.000 |
| Hayaletler ve çizim | 120 | 1.200 | 5.600 | 56.000 |
| Canlı oyunlar | 340 | 3.400 | 16.100 | 161.000 |
| Bildirimler | 90 | 900 | 4.100 | 41.000 |
| Sesli konuşma | 290 | 3.300 | 16.000 | 161.000 |
| Sohbet dosyaları (1. yılın sonu) | 200 | 2.000 | 9.600 | 96.000 |
| **Cloudflare** | **1.200** | **12.500** | **60.000** | **600.000** |
| Supabase: plan, sunucu, aktif kullanıcı | 140 | 3.900 | 19.000 | 184.000 |
| Supabase: hakem ve veri çıkışı | 280 | 3.000 | 14.500 | 146.000 |
| **Toplam** | **1.600** | **19.400** | **93.000** | **930.000** |

- §4 varsayımları + günde 10 dakika canlı oyun (maç başına 4 kişi, saniyede 30 mesaj) + 5 dakika hayalet/çizim. "Aynı anda", günlük aktifin %7'si sayıldı: 100 bin eşzamanlı ≈ günde
  1,4 milyon, ayda 4,8 milyon kişi; 1 milyon eşzamanlı ≈ ayda 48 milyon kişi. O ölçekte liste fiyatı ve tek Supabase veritabanı varsayımı geçerli değildir (bölme ve özel anlaşma gerekir).
- Canlı oyun kalemi §3'teki kaba tahminden (150 / 1.500) yüksek: bu kez kodun gerçek mesaj hızıyla hesaplandı. R2 fiyatı 2027-01-01'den sonraki 0,0185 $/GB-ay.
- Ses: Cloudflare Realtime SFU, kişi başına günde 10 dakika. Yerel ses modülü gerektirir: Expo Go'da çalışmaz, kendi derlememiz gerekir.
- Bugün: 1. adım ücretsiz plana sığar; canlı oyunlar için Workers Paid (5 $/ay) gerekir.

## 9. Bugünkü kodla günde 100 bin aktif kişi, 1 ay (2026-12-26, sahibin sorusu; hesap, ölçüm değil)
Günde 100 bin aktif ≈ ayda 333 bin farklı kişi (§8'deki %30 oranı). §4 ve §8'in kullanım varsayımları; fiyatlar 2026-12-26'da yeniden okundu.

| Kalem | Dolar / ay | Nasıl |
| --- | --- | --- |
| Mekanlar | 560 | 750 bin kişi-saat, 10 kişilik oda |
| Hayaletler ve çizim | 400 | §8 × 3,33 |
| Canlı oyunlar | 1.100 | 500 bin kişi-saat, 4 kişilik maç |
| Bildirimler | 300 | §8 × 3,33 |
| Sesli konuşma | 450 | yeni ölçüme göre saatte ≈ 20 MB (§4'teki 45 MB ile 1.075) |
| **Cloudflare** | **2.800** | |
| Supabase planı ve aktif kullanıcı | 780 | 100 bin üstü kişi başı 0,00325 $ |
| Supabase sunucusu (4XL) | 960 | yük testi yok; kaba seçim |
| Veri çıkışı | 520 | günde kişi başı 2 MB |
| Sohbet dosyaları (R2'ye taşınmadı) | 840 | günde kişi başı 1 MB yükleme, 3 MB indirme (varsayım); saklama her ay büyür, 1. yılın sonunda ayda ≈ 770 |
| Bildirimlerin ikinci kopyası (`live_link.supabase = true`) | 1.800 | mesaj başına ≈ 12 Realtime mesajı; aralık 1.200–2.700 |
| **Supabase** | **4.900** | |
| Expo güncellemeleri | 1.450 | Production planı, 333 bin kişi; güncellemeler yalnız mağazadan verilirse 0 |
| **Toplam** | **≈ 9.000** | gerçekçi aralık 5.000–18.000 |

- İkinci kopya kapatılır (yedek yol da kapanır), dosyalar R2'ye taşınır, güncelleme mağazadan verilirse ≈ 5.000.
- Dahil değil: e-posta gönderimi, vergiler, mağaza komisyonu, moderasyon emeği, hata izleme.
- Ücretsiz planlarda bu kalabalık çalışmaz: yalnız 5 GB'lık Supabase veri çıkışı, günde 200 GB kullanımla bir saatten kısa sürede biter.
