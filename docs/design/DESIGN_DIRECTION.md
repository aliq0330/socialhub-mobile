# Tasarım yönü: "Grafit ve Mandalina" (ilk adı "Grafit ve Pirinç")

Uygulama geneli yeniden tasarımın (PROJECT_PROGRESS.md, bölüm 10bj ve 10bk) kararı. Kaynak mockup claude.ai'daki özel tasarım tuvalindedir (21 ekran, 33 pano, koyu + açık). Uygulama bu mockup'a göre yazıldı; farklar `SCREEN_INVENTORY.md`'de ekran ekran listelenir.

## Fikir
- **Sessiz, sıcak, gerçek.** Parlak gradyan, neon, mor-camgöbeği, cam efekti (glassmorphism) ve "yapay zekâ" görünümü yok. Zemin grafit (koyu) ya da kum (açık); tek vurgu rengi mandalina turuncusu (ilk mockup'ta pirinçti, sahibin kararıyla değişti); canlılık ve başarı için adaçayı yeşili.
- **İki ayrı tema.** Koyu ve açık tema birbirinin ters çevrilmişi değil: ikisi de ayrı ayarlanmış palettir (`src/core/theme/colors.ts`). Sistem / Açık / Koyu seçimi Ayarlar'dadır.
- **Tek bileşen seti.** Her ekran aynı bileşenlerle kurulur (`src/shared/components`); ekranlarda ham renk, ham `Switch`, ham `Modal`, `Alert` menüsü yok.
- **Gerçek veri.** Mockup'taki örnek kişiler (Çağla, Kafe Lumen…) uygulamaya taşınmadı; her ekran gerçek modül verisini ya da dürüst boş/demo durumunu gösterir. Olmayan özellik "Yakında" olarak kalır.
- **İki avatar.** Ekranlardaki figürler uygulamanın iki Meshy modelinin render'larıdır (`assets/avatars/previews`); başka karakter çizilmez (RULES.md bölüm M).

## Gezinme
Alt çubuk: Ana sayfa · Keşfet · **Dünya** · Mesajlar · Profil. Eski ortadaki "Oluştur" sekmesi, Ana sayfa başlığındaki **+** düğmesinden açılan modal sayfa oldu (`app/create.tsx`). Dünya sekmesi mekân listesidir (`app/(tabs)/world.tsx`); mekân ayrıntısı ve 3D oda yığında açılır.

## Tutarlılık kuralı (mockup'ta olmayan yerler)
Mockup'ta karşılığı olmayan her arayüz öğesi aşağıdaki tek kuralla çizilir (RULES.md C.10):
- açılır menü, seçici, onay, "daha fazla" → `Sheet` / `ActionMenu` (alt sayfa, 28 köşe, tutamaç, kapat düğmesi; seçili satırda pirinç tik);
- açma/kapama → `Toggle` (46 × 28, açıkken adaçayı);
- tek seçim → `Segmented` (2-3 seçenek) ya da `Chip` (liste); çoklu işaret → `Check`;
- sekmeler → `Tabs` (alt çizgili);
- liste grubu → `ListGroup` + `ListRow`; arama → `SearchField`;
- renk yalnız `useTheme().colors` ile; yazı yalnız `Text` varyantlarıyla.
