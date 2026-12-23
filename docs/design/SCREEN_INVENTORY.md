# Ekran envanteri ve mockup durumu

Durum etiketleri: `UI_ONLY` = kod yazıldı, masaüstü tarayıcı (390 × 844, web dışa aktarımı, demo kipi) ya da yalnız `tsc`/test ile doğrulandı; `DEVICE_TESTED` hiçbir satırda yok (telefonda denenmedi). "Tarayıcıda görüldü" = Playwright ekran görüntüsü alındı (koyu + açık); "Yalnız tsc" = demo kipinde servis olmadığı için ekran görülemedi.

| Ekran | Dosya | Mockup'a uyum | Doğrulama |
| --- | --- | --- | --- |
| Karşılama | `account/screens/WelcomeScreen.tsx` | iki avatar + sahne, display başlık, 3 eylem, dil çipi. Google/Apple düğmeleri kaldırıldı (kurulu değildi). | Tarayıcıda görüldü |
| Giriş / kayıt / şifre | `account/screens/*`, `AuthLayout` | display başlık, ikonlu 52 alan, "ya da" ayracı + demo | Tarayıcıda görüldü (giriş yok; yalnız tsc) |
| Ana sayfa | `core/screens/HomeScreen.tsx` + modül bölümleri | selam + + / zil, dünya kahramanı, çevrimiçi arkadaşlar, etkinlikler, oyunlar. Mockup'ta olmayan bölümler (mekânlar, sesli odalar, topluluklar, gönderiler) temaya göre çizildi. Kahramanda canlı kişi sayısı yok. | Tarayıcıda görüldü |
| Keşfet | `discovery/screens/ExploreScreen.tsx` | arama, çipler, öne çıkan, mekân kutuları | Tarayıcıda görüldü |
| Oluştur | `social/screens/CreateScreen.tsx` (modal) | 2×2 gerçek eylem + "Yakında" satırları | Tarayıcıda görüldü |
| Mesajlar | `chat/screens/MessagesScreen.tsx` | başlık + zil + yaz, arama, çipler, satırlar | Tarayıcıda görüldü |
| Profil | `account/components/ProfileSection.tsx`, `avatar/components/AvatarStage.tsx` | 476 sahne + 3D avatar, rozetler, istatistik, düğmeler. 3D sahne arka planı düz renk (radyal degrade yok); "herkese açık görünüm/gizlilik" düğmeleri yok. | Tarayıcıda görüldü (3D avatar demo kipinde yok) |
| Dünya (harita) | `map/screens/WorldMapScreen.tsx` | 3D harita, başlık camı, mekân ve arazi süzgeci, yaklaş/uzaklaş, mekân kartı, arsa kartı, komşu kartı, Evim kartı, kapı kartı | Tarayıcıda görüldü |
| Dünya (mekân listesi) | `world/screens/WorldDiscoverScreen.tsx` | başlık, kategori çipleri, 2 sütun toprak tonu kutular | Tarayıcıda görüldü |
| Mekân ayrıntısı | `world/screens/WorldVenueScreen.tsx` | 290 kahraman, 3'lü istatistik, odalar, alt çubuk. "Odadaki arkadaşlar" kartı, canlı sayılar ve kodla katıl yok. | Yalnız tsc |
| 3D oda arayüzü | `world/screens/WorldScreen.tsx` + `components/*` | üst çubuk, ikinci satır, alt sayfalar (dim yok), joystick. Mantık değişmedi. | Yalnız tsc (WebGL tarayıcıda denenmedi) |
| Avatar oluşturucu | `avatar/creator3d/*` | 46% sahne, Karakter/Yüz/Kıyafet/Animasyon sekmeleri, kaydırıcılar. Sahne arka planı düz renk. | Yalnız tsc |
| Oyunlar | `games/screens/GamesHomeScreen.tsx` | karanlık hızlı eşleşme kartı, listeler. | Tarayıcıda yalnız "kullanılamıyor" durumu görüldü |
| Oyun lobisi | `games/components/LobbyView.tsx` | sıcak başlık, oda kodu kutusu, 2 sütun koltuklar, kesik çizgili davet, "Nasıl oynanır", alt eylemler | Yalnız tsc |
| Oyun sonucu | `games/components/ResultsView.tsx` | podyum, tablo, ödül satırı, alt eylemler. "9/10 doğru" sütunu yok (genel veri değil). | Yalnız tsc |
| Sohbet | `chat/components/{MessageBubble,Composer}`, `ChatScreen` | balon köşeleri, davet kartı, yazıyor noktaları, yuvarlak gönder | Tarayıcıda görüldü (demo sohbet) |
| Bildirimler | `chat/screens/ChatNotificationsScreen.tsx` | "Yeni" / "Daha önce" grupları. Arkadaşlık isteği kartı yok (istekler bu akışta değil). | Tarayıcıda boş durum görüldü |
| Topluluk | `communities/screens/CommunityScreen.tsx` | 168 kapak, 76 logo, düğmeler, sekmeler, kanal listesi. "Etkinlikler" sekmesi, etkinlik kutusu, üye yığını, "Davet et" yok. | Tarayıcıda görüldü (açık tema) |
| Etkinlikler | `events/screens/EventsScreen.tsx` | 7 günlük şerit, çipler, gün grupları. Aylık/haftalık ajanda görünümü kaldırıldı. | Yalnız tsc |
| Etkinlik ayrıntısı | `events/screens/EventDetailScreen.tsx` | koyu başlık, bilgi kartı, alt eylem çubuğu. "Gidiyorum/Belki/Gidemem" yerine mevcut katıl/ayrıl mantığı (Belki durumu yok). | Yalnız tsc |
| Ayarlar | `core/screens/SettingsScreen.tsx` + `account/components/SettingsSections.tsx` | profil kartı, tema Segmented, dil menüsü (Sheet), gizlilik, bildirim anahtarları, özellikler | Tarayıcıda görüldü |
| Ödüller | `rewards/screens/RewardsCenterScreen.tsx` | seviye halkası, görev kartı, 4 sütun başarımlar | Yalnız tsc (giriş gerekiyor) |
| Tasarım sistemi / sekme çubuğu | `src/shared/components`, `core/navigation` | bkz. `DESIGN_SYSTEM.md` | Tarayıcıda görüldü |

Bu tabloda olmayan ekranlar (arkadaşlar, mağaza, liderlik, hediyeler, gizlilik, profil düzenleme…) yeni belirteçler ve bileşenlerle kendiliğinden yeni görünümü alır; tek tek mockup'ı yoktur.
