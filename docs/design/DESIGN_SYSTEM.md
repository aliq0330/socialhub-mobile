# Tasarım sistemi

Kod: `src/core/theme/{colors,tokens,theme}.ts`, `src/shared/components/*`. Ekranlar stilini `useStyles(createStyles)` ile alır.

## Renkler (koyu / açık)
Vurgu rengi 2026-12-17'de pirinçten mandalina turuncusuna çevrildi (sahibin kararı: sıcak, buluşma hissi). `danger`, serbest turuncudan ayrışsın diye soğuk kırmızıya çekildi. Kod yorumlarındaki "brass" sözcüğü artık `primary` anlamına gelir.
| Anlam | Koyu | Açık |
| --- | --- | --- |
| zemin `background` | #121110 | #F7F4EF |
| yüzey `surface` | #1B1A18 | #FFFFFF |
| kuyu `surfaceSecondary` | #24221F | #EFEBE4 |
| yükseltilmiş `surfaceRaised` | #2B2824 | #FFFFFF |
| çizgi `border` / `borderStrong` | #34312C / #45413A | #E4DED5 / #D3CCC1 |
| metin / ikincil / soluk | #F4F0EA / #BDB5AA / #948C80 | #1B1916 / #544D46 / #6F675E |
| vurgu `primary` (mandalina turuncusu) | #F28C4A | #C2531B |
| vurgu mürekkebi `primaryInk` | #F8B88C | #A8441A |
| vurgu üstü metin `onPrimary` | #1F1008 | (açık temada beyaz) |
| canlı / başarı `success` | #86BD99 | #2E7650 |
| tehlike `danger` | #EC7A86 | #B4344A |
| bilgi `info` | #9DB5CC | #3D6386 |
Her iki temada aynı kalan blok renkleri: `lobby` (oyun lobisi başlığı, #6E3418), `slate` (etkinlik başlığı), `feature` (hızlı eşleşme kartı), `hud*` (3D oda düğmeleri), `knob`.

## Yazı
Sistem yazı tipi (Inter mockup'ta; uygulamada yüklü değil, sistem yazı tipi kullanılır: bilinen sapma). display 34 · title 28 · heading 20 · subheading 17 · body 15 · caption 13 · overline 11 (büyük harf, açık aralık).

## Ölçüler
Köşe: 8 / 11 (küçük düğme) / 14 (düğme, alan) / 16 / 20 (kart) / 28 (alt sayfa) / hap. Ekran kenar boşluğu 20. Düğme 50 (kompakt 36), alan 52, simge düğmesi 44 × 44 r14, çip 34 hap (seçili = metin renginde dolgu, zemin renginde yazı), rozet 22, sekme çubuğu hapı 52 × 30.

## Bileşenler
`Text` `Button` `IconButton` `Card` `Chip` `Badge` `TextField` `SearchField` `Toggle` `Segmented` `Tabs` `Check` `ListGroup/ListRow` `Sheet/ActionMenu/ActionList` `Slider` `Avatar` `AvatarFigure` `Stage` `EarthTile` `GradientCover` `StatCell` `NavBar` `GlassSurface` `Notice` `ProgressBar` `StateViews` (boş/yükleniyor/hata) `Screen` `SectionHeader`.
- `Card`: dış görünümde gölge, iç görünümde kırpma (iOS). `style` içindeki yerleşim anahtarları (gap, flexDirection, padding…) iç görünüme, boyutlar dış görünüme gider.
- Simgeler: 24'lük ızgarada çizgi simgeler (`glyphs.ts`); eski Ionicons adları `IONICON_TO_GLYPH` ile eşlenir, eşlenmeyenler Ionicons'a düşer.
- **Cam (2026-12-19):** yüzen ve üste binen yüzeyler (sekme çubuğu hapı 66 yüksek r33, geri düğmesi, alt sayfa, yazma kutusu) `GlassSurface` ile çizilir; çip ve segment yalnız ince yıkama alır. **Düğmeler (2026-12-20):** tam boy `Button` (birincil = pirinç tonlu cam, ikincil = cam) ve `IconButton` `outline`/`solid` gerçek cam; `compact` ve `ghost` düğmeler ile `SearchField`/`TextField` kutuları liste içinde onlarca olabildiği için ince yıkama + kenar alır. Üç görünüm (native / blur / flat), Ayarlar'da Otomatik/Açık/Kapalı + güç: `docs/LIQUID-GLASS.md`. Sekme çubuğu artık ekranların üstünde yüzer; `Screen` altına boşluk bırakır.
- Sekme çubuğu, başlıklar ve 3D oda düğmeleri aynı belirteçleri kullanır; 3D oda düzeni "H" (RULES.md C.5–C.9) korunmuştur.
- **Oyun temaları (2026-12-22):** her oyun kendi görünümünde çizilir (`GameLookProvider`, `LookArt`, `LookBanner`, `GameLookHeader`; `docs/GAME-LOOKS.md`). Bileşenler aynıdır; renk, köşe ve başlık yazısı oyunun `look.ts` dosyasından gelir, cam düz yüzeye döner. Oyunların dışındaki ekranlar uygulama temasında kalır.
