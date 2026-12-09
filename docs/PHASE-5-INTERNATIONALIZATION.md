# Faz 5: Türkçe / İngilizce dil desteği ve kalıcı kurallar

Durum: **REVIEW** (PR açık, birleştirme kullanıcı onayı bekliyor). Mimari: `I18N-ARCHITECTURE.md`. Terimler: `TRANSLATION-GLOSSARY.md`.

## Ne yapıldı
- `src/core/i18n/`: tiplenmiş çeviri motoru (20 ad alanı, 1548 anahtar, tr + en), parametre, çoğul, Intl tarih/sayı biçimleri, kalıcı dil deposu, cihaz dili algısı, hesap eşitleme.
- Tüm uygulama metinleri `t()` üzerinden: `app/` altındaki 47 rota dosyası ve 48 `*Screen.tsx` dahil tüm ekranlar, ortak bileşenler, sekme/yığın başlıkları, 3D dünya menüleri/HUD, avatar kataloğu,
  mekân tipleri, animasyonlar, harita noktaları, modül adları. Sabit metin taraması (allowlist hariç) **temiz**.
- Ayarlar'da **Dil** bölümü (Türkçe / English), anında değişir, oturumu sıfırlamaz.
- Bildirimler `type` + `params` olarak saklanacak şekilde hazırlandı (`features/notifications/messages.ts`).
- Migration `20260501000000_phase5_language_preference.sql` (+ rollback + doğrulama betiği): `user_settings.language_chosen_at`.
- iOS/Android sistem düzeyi: `expo-localization` eklentisi (`supportedLocales` tr/en), `locales/{tr,en}.json` (iOS izin metni ve uygulama adı).
- `CLAUDE.md` kısaltıldı, `RULES.md` A–G bölümleriyle genişletildi, `PROJECT_PROGRESS.md` güncellendi.

## Doğrulananlar (gerçekten çalıştırıldı)
| Kontrol | Sonuç |
| --- | --- |
| `npx tsc --noEmit` | Temiz |
| `npm test` | 499 test, 0 hata |
| `npm run i18n:check` | Geçti (anahtar/param/çoğul eşitliği, boş değer, kullanılmayan ve eksik anahtar, sabit metin taraması) |
| Yerel Postgres (geçici, port 5544) migration doğrulaması | 20/20 (`supabase/verification/local_language.py`) |
| `expo export` iOS / Android | Başarılı (yalnızca paketleme; cihaz davranışı değil) |

## Etiketler (ayrı ayrı)
| Alan | Etiket | Açıklama |
| --- | --- | --- |
| Dil motoru, biçimleme, eşitleme kuralları | birim testli (`node --test`) | Saf TS; cihazda çalıştırılmadı |
| Ayarlar'da dil seçici, çevrilmiş ekranlar | `UI_ONLY` | Çalışma zamanında ekran testi yok |
| `user_settings.language` eşitlemesi | `BACKEND_CONNECTED` **değil, henüz** | Migration canlı projeye **uygulanmadı** (birleşince `deploy.yml` uygular); eşitleme yalnızca yerel Postgres + birim testle doğrulandı |
| Bildirim anahtarları | `MOCK` | Bildirim modülü iskelet; yalnızca yardımcı + sözleşme |
| Mock demo içeriği (sahte kişi/oda/gönderi/etkinlik) | `MOCK` | Bilerek çevrilmedi |
| Gerçek cihaz | **`DEVICE_TESTED` yok** | iPhone/Android'de hiçbir şey çalıştırılmadı |
| `PRODUCTION_READY` | **yok** | |

## Bilinen sorunlar ve doğrulanamayanlar
- Cihaz testi yok: Hermes'te `Intl.DateTimeFormat/NumberFormat/PluralRules` davranışı, uzun İngilizce metinlerin gerçek ekranda taşması (kısa etiket uzunluk testi var, görsel test yok).
- Açılışta kalıcı dil deposu asenkron yüklenir; kısa süre cihaz dili görünebilir.
- Canlı Supabase'e karşı eşitleme denenmedi (migration uygulanmadı). Uygulama migration'dan önce yayınlanırsa eski sütun yedeği devreye girer.
- 3D sahne belirtimlerine kopyalanan etiketler sahne yeniden kurulana kadar eski dilde kalır.
- Bildirim modülü yok; yalnızca anahtarlar ve yardımcı var.
- `expo-doctor`: `react-native 0.88.1` / `0.88.2` uyarısı (öncesinden var). Lint yapılandırılmamış.
- Çeviri kalitesi bir insan tarafından gözden geçirilmedi; sözlük (`TRANSLATION-GLOSSARY.md`) tutarlılık için.
