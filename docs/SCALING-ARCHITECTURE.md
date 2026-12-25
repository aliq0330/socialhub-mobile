# Büyüme planı: 10 bin → 10 milyon yükleme (2026-12-13)

Sahibin isteği: "Ileride kullanıcı artacak şekilde neler yapacağımızı, oyun motoru vs her şeyi kategori olarak, şu kullanıcıda şu şu diye özet çıkar;
şimdiden doğru yöne geçecek şekilde altyapı değişikliklerini ve altyapı eksikliklerini çıkar."

> **Bu belge bir plandır, ölçüm değildir.** Kullanıcı sayıları ve maliyetler **tahmindir**; hiçbiri canlı projede ölçülmedi. Supabase / Cloudflare / LiveKit
> sınırları ve fiyatları değişir: karar vermeden önce resmi sayfalardan doğrulayın. "Koddan doğrulandı" yazan satırlar 2026-12-13'te depoya bakılarak çıkarıldı.

## 1. Varsayımlar (hesabın dayanağı)
- Aylık aktif kullanıcı (MAU) = yüklemenin %15'i; günlük aktif (DAU) = MAU'nun %30'u; aynı anda çevrimiçi en yüksek = DAU'nun %7'si;
  bunların %20'si 3D odada, yarısı hareket ediyor. Oda başına 10 kişi.
- Hareket: en çok 12,5 Hz, durunca saniyede 1 paket, paket ≈ 60–80 bayt (`docs/REALTIME-SYNC.md`).
  N kişilik odada gönderim = N·12,5/sn, dağıtım = N·12,5·(N−1)/sn (10 kişi: 125 ve 1 125; 50 kişi: 625 ve 30 625).

| Yükleme | MAU | Aynı anda en çok | 3D odada | Hareket eden (yarısı) | Gönderim/sn: yarısı hareketli – hepsi hareketli (×12,5 Hz) |
| --- | --- | --- | --- | --- | --- |
| 10 bin | 1 500 | ~32 | ~6 | ~3 | ~38 – 75 |
| 100 bin | 15 000 | ~315 | ~63 | ~31 | ~390 – 790 |
| 1 milyon | 150 000 | ~3 150 | ~630 | ~315 | ~3 900 – 7 900 |
| 10 milyon | 1 500 000 | ~31 500 | ~6 300 | ~3 150 | ~39 000 – 79 000 |

Dağıtım (alıcıya giden) sayısı 10'luk odalarda gönderimin yaklaşık 9 katıdır. Yarışlar ve oyunlar bu tablonun dışındadır, onların mesajları ayrıca eklenir.

Bu tablodan: Supabase Pro'nun saniyelik mesaj sınırı (500/sn, **doğrulanmalı**; dağıtımların sayılıp sayılmadığı da belirsiz) **100 bin civarında** (tabloya göre ~390–790 gönderim/sn) zorlanmaya başlar;
10 milyonda eşzamanlı bağlantı Team planının sınırını (10 bin) da aşar.

## 2. Kategori × kademe

### Oyun motoru (sıra tabanlı oyunlar: trivia, kelime zinciri, hafıza…)
> **2026-12-25:** bu bölüm eskidi. Bu oyunların maçları artık Cloudflare'daki masa sunucusunda (`docs/TABLE-SERVER.md`); veritabanına maçın başında ve sonunda gidilir.

Koddan doğrulandı (`docs/GAME-ENGINE.md`): tek yargıç sunucu (SQL), Broadcast yalnız "değişti" ipucu, ardından `game_state` RPC; hız sınırı SQL'de (`chat_limits`).
İstemci güvenlik ağı olarak yoklama yapıyor (`useGameRoom` yoklaması; `VenueGameTables` 5 sn, `GameInviteCard` 30 sn).
| Kademe | Yapılacak |
| --- | --- |
| 10 bin | Olduğu gibi yeter. Kullanım panosunu izle. |
| 100 bin | Yoklama aralıklarını gerçek ölçüme göre uzat/uyarlamalı yap (5 sn'lik masa listesi 1 000 açık ekranda ~200 istek/sn eder; tahmin). `game_state` ve `game_act` için indeks ve sorgu planı taraması. |
| 1 milyon | Eşleştirme kuyruğunu (`game_matchmaking_queue`) ve oda tablolarını ölçüp gerekirse bölümle; okuma kopyası; sıcak yolları önbelleğe al. |
| 10 milyon | Oyun durumunu bölgeye/parçaya göre ayır; oyun hakemliğini ayrı bir hizmete taşımayı değerlendir (SQL tek veritabanında kalamaz). |

### Yarış oyunları (Subway, Racing) – sunucuda doğrulama
> **2026-12-25:** kontrol artık Cloudflare'da (`docs/GAMES-SERVER.md`); Edge Function'lar geri dönüş yolu.

Koddan doğrulandı: bitiş, Edge Function'ın kayıt bandını aynı motorla yeniden oynatmasıyla sayılır (`subway-verify`, `racing-verify`). Gerçek Hermes bandı hiç doğrulanmadı (`docs/RACING-GAME.md`).
| Kademe | Yapılacak |
| --- | --- |
| 10 bin | Gerçek telefonda gerçek bir bant doğrula. Edge Function süre/CPU sınırlarını ölç (doğrulanmadı). |
| 100 bin | Doğrulama sırası, hata ve yeniden deneme, kötüye kullanım hız sınırı. 8 kişilik 85 sn'lik yarış ≈ 25 bin Realtime mesajı (`docs/RACING-GAME.md` §12.3, tahmin). |
| 1 milyon | Doğrulamayı Edge Function'dan ayrı bir iş kuyruğuna (Cloudflare Workers/Queues gibi) taşı. Liderlik tabloları için önbellek. |
| 10 milyon | Bölgesel doğrulayıcılar, liderlik tablolarını parçala (günlük/haftalık/yıllık). |

### 3D dünya, hareket ve varlık bilgisi (en kritik darboğaz)
Koddan doğrulandı: `WorldTransport` arayüzü var, Supabase tek uygulaması (`createTransport()` ile seçiliyor). Oda kapasitesi katmanları: 10 / 25 / 50. **25 ve 50 kişilik hedef kanıtsız**,
"10 ile başla ve ölç" (`docs/REALTIME-SYNC.md`). `heartbeat_room` her ~20 sn; `list_rooms` okuma yolunda temizlik yazıyor (yazma çoğalması); presence N² büyür.
| Kademe | Yapılacak |
| --- | --- |
| 10 bin | Supabase Realtime yeter. Oda başına ~10 kişi. Uyarlanabilir gönderim hızı (oda boyutuna göre) ekle. |
| 100 bin | **Hareketi Cloudflare Durable Objects'e taşı** (oda başına bir nesne). Giriş bileti Supabase'den, yetki SQL'de. Yakınlık filtresi (yalnız yakındakileri gönder). Presence'ı bu katmana al. |
| 1 milyon | Oda sayısına göre otomatik bölme, bölgesel yerleşim, ölçülmüş kapasiteyle 25/50 kişilik odalar. `list_rooms` temizliğini arka plan işine al. |
| 10 milyon | Bölgelere ve parçalara bölünmüş aktarım, kullanıcı-bölge eşlemesi, kapasite planlaması ve nöbet düzeni. |

### Sohbet ve topluluklar
Koddan doğrulandı: tek mesaj çekirdeği, istemci yalnızca tablo okur ve SECURITY DEFINER fonksiyon çağırır; Realtime yalnız ipucu, `after_seq` ile yakalama.
| Kademe | Yapılacak |
| --- | --- |
| 10 bin | Olduğu gibi. Mesaj tablosu büyümesini izle. |
| 100 bin | `messages` için indeks ve boyut taraması, eski mesajlar için saklama politikası, bildirim/push gönderimi (gerçek build gerekir). |
| 1 milyon | Mesaj tablosunu zamana/konuşmaya göre bölümle, okuma kopyası, büyük topluluk kanalları için dağıtım (fan-out) stratejisi. |
| 10 milyon | Sohbeti ayrı bir veri deposuna/hizmete taşı (Postgres'ten çıkar), uçtan uca arama/arşiv ayrımı. |

### Veritabanı ve Auth
Koddan doğrulandı: tek Supabase projesi, 56 tablo, hepsinde RLS, 20 migration, CI ile uygulanıyor, eski Singapur projesi test için duruyor.
| Kademe | Yapılacak |
| --- | --- |
| 10 bin | **Pro plan** (ücretsiz planda proje duraklar, günlük yedek yok; doğrulayın), harcama sınırı, özel SMTP, yedek ve geri yükleme provası. |
| 100 bin | Compute büyüt (Small → Medium), bağlantı havuzu ayarı, yavaş sorgu taraması, kullanım uyarıları. |
| 1 milyon | Large+ compute, okuma kopyası, tablo bölümleme, Auth hız sınırı/CAPTCHA, kayıt kötüye kullanımına karşı korumalar. |
| 10 milyon | Team/Enterprise, çok bölge, parçalama, olay yönetimi ve destek sözleşmesi. |

### Depolama, varlıklar ve CDN
Koddan doğrulandı: profil/sohbet dosyaları doğrudan Supabase Storage adresine bağlı (`getPublicUrl`), ayrı bir adres katmanı yok; 3D modeller uygulama paketinin içinde (`assets/`).
| Kademe | Yapılacak |
| --- | --- |
| 10 bin | **Varlık adresi katmanı** ekle (tek yerden adres çözümü). Paket boyutunu ölç. |
| 100 bin | CDN (Cloudflare) önünde, görseller için boyut/biçim dönüşümü. |
| 1 milyon | 3D modelleri uygulama dışına çıkar (sürümlü, önbellekli indirme), çıkış trafiği (egress) izleme. |
| 10 milyon | Çok bölgeli dağıtım; egress maliyeti ana kalem olur (tahmin). |

### Sesli ve görüntülü sohbet
Koddan doğrulandı: `MediaProvider` arayüzü, rol/yetki/jeton kuralları, arama durum makinesi, yeniden bağlanma mantığı (testli); gerçek sağlayıcı yok, ses odaları ekranı örnek veriyle çalışıyor.
| Kademe | Yapılacak |
| --- | --- |
| 10 bin | LiveKit Cloud (ücretsiz/Ship planı) bağlayıcısı + jeton Edge Function'ı. Web'de önce dene; yerel iOS için ücretli Apple hesabı ve geliştirme build'i gerekir. |
| 100 bin | Ship/Scale planı; konuşmacı/dinleyici sınırları; kötüye kullanım ve moderasyon. |
| 1 milyon | Maliyet izleme; Cloudflare Realtime SFU'ya geçişi değerlendir (çıkış 0,05 $/GB, aylık 1 000 GB ücretsiz; tahmin). |
| 10 milyon | Kendi SFU kümesi ya da çok sağlayıcı. |

### Uygulama, dağıtım ve izleme
| Kademe | Yapılacak |
| --- | --- |
| 10 bin | **Minimum sürüm kontrolü + uzaktan kapatma anahtarı**, **hata izleme (Sentry vb.)**, mağaza build'leri (Apple/Google hesapları), gizlilik politikası, hesap silme. |
| 100 bin | Aşamalı yayın (kademeli dağıtım), özellik bayrakları, crash-free oranı hedefi, kullanım analitiği. |
| 1 milyon | Çoklu EAS kanalı (staging/production), otomatik gerileme (rollback) prosedürü. |
| 10 milyon | Ayrı mobil/arka uç ekipleri, sürüm sözleşmeleri (eski sürümler için uyumluluk penceresi). |

### Güvenlik, moderasyon ve hukuk
| Kademe | Yapılacak |
| --- | --- |
| 10 bin | Şikâyet kaydının gerçek tabloya yazıldığını doğrula, engelleme, hesap silme, KVKK aydınlatma metni (hukukçu). Gerçek kullanıcıdan önce deneme hesaplarının şifrelerini değiştir. |
| 100 bin | Moderatör paneli, otomatik filtre, kötüye kullanım hız sınırları, gizlilik/çocuk güvenliği politikası. |
| 1 milyon | Moderasyon ekibi/vardiyası, şeffaflık raporu, itiraz süreci, güvenlik denetimi (sızma testi). |
| 10 milyon | Bölgesel yasal uyum (KVKK, GDPR…), veri yerleşimi, kurumsal güvenlik sertifikaları. |

## 3. Şimdiden yapılacak altyapı değişiklikleri (ucuz, ileride çok değerli)
Sıra, "geç yapılırsa pahalı olan" önce. Efor tahminidir.
1. **Minimum sürüm kontrolü + uzaktan kapatma anahtarı** (küçük). Hatalı sürümü kapatabilmek.
2. **Hata izleme** (küçük–orta; hesap gerekir).
3. **Varlık adresi katmanı** (küçük). CDN'e geçişi tek noktaya indirir.
4. **Hesap silme + şikâyet/engelleme tamamlama** (orta). Mağaza için zorunlu.
5. **Hareket aktarımı için ikinci adaptör hazırlığı** (orta): ayar (adres) + giriş bileti uç noktası + uyarlanabilir gönderim hızı. Cloudflare uygulaması sonra eklenir, motor değişmez.
6. **Yük testi aracı** (orta): eski Singapur projesinde, gerçek dağıtım sayılarını ölçmek için. Önce 25/50 kişilik oda iddialarını kanıtla.
7. **Yoklama aralıklarını uyarlanabilir yap** (küçük): oyun masaları ve davetler.
8. **Gerçek build hattı** (orta): `eas.json` profilleri, geliştirme/üretim build'leri (Apple hesabı beklerken Android APK).
9. **Staging kuralı** (küçük): eski Singapur projesi test ortamı; yeni migration önce orada denenir.

## 4. Altyapı eksikleri (2026-12-13, depodan)
| Eksik | Durum |
| --- | --- |
| Minimum sürüm / kapatma anahtarı | **Eklendi 2026-12-13** (`docs/INFRASTRUCTURE-SEAMS.md` §1); canlı veritabanında ve telefonda doğrulanması bekliyor |
| Hata izleme | Kapı eklendi (`reportError`, temizleme, sınır); **hizmet (Sentry) kurulu değil**, hiçbir şey cihazdan çıkmıyor |
| Varlık adresi katmanı | Eklendi (`src/core/assets`); indirme önbelleği ve sürümlü manifest yok |
| Hesap silme | Uygulamada bulunamadı |
| Şikâyet kaydı | Arayüz var (`submitReport`); tabloya yazdığı doğrulanmadı |
| Gerçek ses sağlayıcısı | Yok (arayüz + kurallar var) |
| Cloudflare hareket adaptörü | Yok; sağlayıcı seçimi (`EXPO_PUBLIC_MOVEMENT_PROVIDER`) hazır |
| Yakınlık filtresi / uyarlanabilir gönderim | Oda boyutuna göre hız eklendi (25 üstü yavaşlar, ölçülmedi); yakınlık filtresi yok |
| Gerçek yük testi | Yok (8 kullanıcılık `live_games_load` var) |
| Supabase kullanım panosu / kotalar | Okunmadı; Realtime sınırları ölçülmedi |
| Yedek ve geri yükleme provası | Yapılmadı; ücretsiz planda günlük yedek yok (doğrulayın) |
| Özel SMTP / alan adı | Yok |
| Mağaza hesapları ve gerçek build | Yok (Expo Go) |
| Tam telefon testi | `DEVICE_TESTED` yok; yalnızca sahibin elle kısmi denemeleri |

## 5. Kademe değiştirme göstergeleri (bu rakamları görünce bir üst kademeye hazırlan)
- Realtime eşzamanlı bağlantı kullanımı > %60 sınırın ya da mesaj/sn > %60 sınırın.
- Veritabanı CPU > %60 ya da bağlantı sayısı > %70 (kalıcı).
- p95 `game_state`/`game_act` süresi > 300 ms.
- Egress ya da aylık fatura beklenen bütçenin 2 katı.
- Çökme oranı (crash-free) < %99 ya da hata izlemede tekrarlayan aynı hata.

## 6. Ne zaman ne öğrendiğimizi kaydet
Her geçişten önce eski ve yeni sistem aynı sorguyla karşılaştırılır (Frankfurt taşımasında yapıldığı gibi: şema, politika, fonksiyon, **efektif** izinler), duman testi ve canlı doğrulama
paketi çalıştırılır, sonuçlar `PROJECT_PROGRESS.md`'ye gerçek rakamlarla yazılır.
