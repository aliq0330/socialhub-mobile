# Canlı tasarım: ekran ekran kontrol listesi

Tasarım kaynağı: `docs/design/canli/source/` (390×844, koyu + açık). Karşılaştırma yöntemi: uygulamanın web derlemesi,
sahte sunucu verisiyle (test fikstürü, depoda değil) Chromium'da her ekranı koyu ve açık temada yakalayıp tasarım görüntüsüyle yan yana bakmak.
**Telefonda (Expo Go) denenmedi.** Metin, sayı ve kişi farkları örnek veriden gelir; aşağıdaki not yalnız bilinçli farkları yazar.

| Ekran | Yol | Bilinçli fark / not |
| --- | --- | --- |
| `admin-ekip` | `/admin/staff` |  |
| `admin-ekonomi` | `/admin/economy` | Ek sayılar aşağıda; "Ödül ayarları" salt okunur. |
| `admin-itiraz` | `/admin/appeals` | Kısıtlamanın nedeni onay penceresinde; "Geçmiş itirazlar" bağlantısı ek. |
| `admin-kayit` | `/admin/audit` | Sağ üstte süzme düğmesi ek. |
| `admin-kullanici` | `/admin/user/22222222-2222-4222-8222-000000000006` |  |
| `admin-kullanicilar` | `/admin/users` | Ek "Filtre" bağlantısı. |
| `admin-liste` | `/admin/rooms` |  |
| `admin-sikayet` | `/admin/report/ar0` | "Diğer işlemler" (bana ata, durum) aşağıda. |
| `admin` | `/admin` |  |
| `ana-alt` | `/` | Etkinlik/oyun kartları canlı veriden. Kaldırılan eski bölümler: topluluklar, sanal mekânlar, akış kapsam çipleri. |
| `ana` | `/` | Mekân görseli ve kişi sayısı canlı veriden; alt sekme çubuğu cam. |
| `arama` | `/search?q=plaj` |  |
| `arkadas-bul` | `/find-friends` |  |
| `arkadaslar` | `/friends` | Arkadaşın bulunduğu yer gösterilir. |
| `avatar-yuz` | `/avatar/creator (Yüz)` | **Yerine geçildi (2026-12-22):** sahibin ayrı avatar tuvali (`docs/AVATAR-CREATOR.md`). |
| `avatar` | `/avatar/creator` | **Yerine geçildi (2026-12-22):** sahibin ayrı avatar tuvali (`docs/AVATAR-CREATOR.md`). |
| `ayarlar` | `/settings` | Diğer seçenekler alt sayfalarda ve "Özellikler"de. |
| `bildirim` | `/chat/notifications` | "Okey masasında sıra sende" bildirimi sunucuda yok; davet/istek/beğeni bildirimleri var. |
| `cuzdan` | `/rewards/wallet` |  |
| `dogrula` | `/verify-email?email=deniz%40ornek.com` |  |
| `dunya` | `/world` | Öne çıkan kart: son girilen oda, yoksa en kalabalık mekân. |
| `durum` | `/safety/status` |  |
| `engellenen` | `/friends?tab=blocked` |  |
| `etiket` | `/tag/plaj` |  |
| `etkinlik-yeni` | `/events/new` | Ek ayarlar ekranın altında. |
| `etkinlik` | `/events/e0000000-0000-4000-8000-000000000001` |  |
| `etkinlikler` | `/events` | Ek sekmeler ekranın altında. |
| `gecmis` | `/games/history` |  |
| `giris` | `/login` |  |
| `gizlilik` | `/privacy` | Ek "Arkadaşlık isteklerine izin ver" grubu. Gizlilik metni yeni yazıldı: sahibin okuması gerekiyor. |
| `gonderi` | `/post/p0000000-0000-4000-8000-000000000001` |  |
| `grup-yeni` | `/chat/new-group (Elif → Mert → Zeynep)` |  |
| `guvenlik` | `/safety` |  |
| `hediyeler` | `/rewards/gifts` | Gönderim geçmişi aşağıda. |
| `hesap-sil` | `/delete-account` |  |
| `kanal` | `/community/cc000000-0000-4000-8000-000000000001/channel/ch1` |  |
| `karsilama` | `/welcome` |  |
| `katilanlar` | `/events/e0000000-0000-4000-8000-000000000001/people` | "Davetli" sayısı yalnız düzenleyicide görünür. |
| `kayit` | `/sign-up` |  |
| `kesfet` | `/explore` |  |
| `kisi` | `/user/elif` | Seviye/vitrin bölümü gönderilerin altında. |
| `kisiler` | `/ (Hesapsız gez → Dünya → Kafe → İçeri gir → Kişiler)` |  |
| `koda-katil` | `/world/code?c=K7P2` |  |
| `liderlik` | `/games/leaderboard` | Üstte arkadaş filtresi düğmesi ek. |
| `lobi` | `/games/room/ab000000-0000-4000-8000-000000000001` | Hazır olmayan oyuncu varsa "Başlat" kapalı ve not görünür. |
| `mac` | `/games/room/ab000000-0000-4000-8000-000000000001` |  |
| `magaza` | `/rewards/items/trivia` | "Filtrele" tabloların altında. |
| `medya` | `/post/p0000000-0000-4000-8000-000000000001/media?index=0` |  |
| `mekan` | `/world/venue/cafe` |  |
| `mesaj-yeni` | `/chat/new` |  |
| `mesajlar` | `/messages` |  |
| `nightfall` | `/games/solo/nightfall` | Antrenman/botlar sağ üstteki düğmede. |
| `oda-3d` | `/ (Hesapsız gez → Dünya → Kafe → İçeri gir)` | Karşılaştırma demo odasında yapıldı. |
| `oda-ifade` | `/ (Hesapsız gez → Dünya → Kafe → İçeri gir → İfadeler)` | Ek ifadeler var. |
| `oda-kur` | `/world/create/cafe` |  |
| `oda-park` | `/ (Hesapsız gez → Dünya → Park → İçeri gir)` | Karşılaştırma demo odasında yapıldı. |
| `oda-sohbet` | `/ (Hesapsız gez → Dünya → Kafe → İçeri gir → Sohbet)` |  |
| `odalar` | `/world/rooms/cafe` | Alttaki "Koda katıl" bağlantısı ek. "Sırada bekle" istemcide yeniden dener. |
| `odul-sira` | `/rewards/leaderboard` | Dönem çipleri tablonun altında. |
| `oduller` | `/rewards` | Görevler, kariyer ve sezon ekranın altında. |
| `okey` | `/okey` | Üstte istatistik düğmesi ek; "bekleyen masa" sayısı yalnız sunucu bağlıyken. |
| `olustur` | `/ (Oluştur)` |  |
| `oyun-kur` | `/games/trivia/new` | Oyuncu aralığı oyunun gerçek kataloğundan; "Diğer seçenekler" ek. |
| `oyun` | `/games/trivia` |  |
| `oyunlar` | `/games` |  |
| `profil-duzenle` | `/edit-profile` |  |
| `profil` | `/profile` | "Şu an" kartı ve istatistikler gerçek veriden; kendi profilinde avatar canlı 3D. |
| `racing` | `/games/solo/racing` | Gerçek araç adları (Nomad X, ...); "Diğer ayarlar" satırı ek. |
| `sesli` | `/voice-rooms` |  |
| `sessiz` | `/safety/muted` |  |
| `sifre` | `/forgot-password` |  |
| `sikayet` | `/user/elif (Seçenekler → Bildir)` | Gönder düğmesinin altında isteğe bağlı "Ek bilgi" alanı ve gizlilik notu. |
| `sikayetlerim` | `/safety/reports` |  |
| `sohbet-ara` | `/chat/search/c0000000-0000-4000-8000-000000000001` | Ek "Filtreler" bağlantısı. |
| `sohbet-bilgi` | `/chat/info/c0000000-0000-4000-8000-000000000006` | Grup sabit/düzenle/kapat alt kısımda. |
| `sohbet-katil` | `/chat/join/abc123DEF456ghi789` |  |
| `sohbet` | `/chat/c0000000-0000-4000-8000-000000000001` | Ses kaydı "+" menüsünde; mesaj saati dokununca. |
| `solo` | `/games/solo` |  |
| `sonuc` | `/games/room/ab000000-0000-4000-8000-000000000001` | "Lobiye dön" ve "Tekrar oyna" kurucunun rövanşıdır; paylaş düğmesi ek. |
| `subway-sure` | `/games/solo/subway-leaderboard` |  |
| `subway` | `/games/solo/subway` | Kontrol metni gerçek kontrolleri anlatır. |
| `topluluk-gonderi` | `/community/cc000000-0000-4000-8000-000000000001/posts` |  |
| `topluluk-uyeler` | `/community/cc000000-0000-4000-8000-000000000001/members` |  |
| `topluluk-yeni` | `/community/new` |  |
| `topluluk-yonet` | `/community/cc000000-0000-4000-8000-000000000001/manage` | Davet bağlantıları "Roller ve izinler" içinde. |
| `topluluk` | `/community/cc000000-0000-4000-8000-000000000001` |  |
| `topluluklar` | `/communities` | Kategori/sıralama "Filtreler" sayfasında. |
| `vitrin` | `/rewards/showcase` |  |
| `yaz` | `/compose` |  |
| `yeni-sifre` | `/reset-password` | Yalnız şifre sıfırlama bağlantısıyla açılır; web yakalamasında görüntülenemedi (bileşenler diğer giriş ekranlarıyla aynı). |
| `yukleniyor` | `/yok-boyle-bir-sayfa` |  |

Toplam: 91 ekran × 2 tema.

Genel: düğmeler tasarımdaki gibi düz (cam değil); cam yalnız yüzen sekme çubuğunda ve alt sayfalarda.
Sayı biçimi Türkçe yerel kurala göre (1.240); tasarımdaki boşluklu yazım (1 240) kopyalanmadı.
