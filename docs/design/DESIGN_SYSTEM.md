# Tasarım sistemi

Kod: `src/core/theme/{colors,tokens,theme}.ts`, `src/shared/components/*`. Ekranlar stilini `useStyles(createStyles)` ile alır.

## Renkler (koyu / açık)
| Anlam | Koyu | Açık |
| --- | --- | --- |
| zemin `background` | #121110 | #F7F4EF |
| yüzey `surface` | #1B1A18 | #FFFFFF |
| kuyu `surfaceSecondary` | #24221F | #EFEBE4 |
| yükseltilmiş `surfaceRaised` | #2B2824 | #FFFFFF |
| çizgi `border` / `borderStrong` | #34312C / #45413A | #E4DED5 / #D3CCC1 |
| metin / ikincil / soluk | #F4F0EA / #BDB5AA / #948C80 | #1B1916 / #544D46 / #6F675E |
| vurgu `primary` (pirinç) | #D6A75C | #8C5E1C |
| vurgu mürekkebi `primaryInk` | #E7C68E | #7A5016 |
| vurgu üstü metin `onPrimary` | #1A1306 | (açık temada beyaz) |
| canlı / başarı `success` | #86BD99 | #2E7650 |
| tehlike `danger` | #E58B7D | #B4473A |
| bilgi `info` | #9DB5CC | #3D6386 |
Her iki temada aynı kalan blok renkleri: `lobby` (oyun lobisi başlığı), `slate` (etkinlik başlığı), `feature` (hızlı eşleşme kartı), `hud*` (3D oda düğmeleri), `knob`.

## Yazı
Sistem yazı tipi (Inter mockup'ta; uygulamada yüklü değil, sistem yazı tipi kullanılır: bilinen sapma). display 34 · title 28 · heading 20 · subheading 17 · body 15 · caption 13 · overline 11 (büyük harf, açık aralık).

## Ölçüler
Köşe: 8 / 11 (küçük düğme) / 14 (düğme, alan) / 16 / 20 (kart) / 28 (alt sayfa) / hap. Ekran kenar boşluğu 20. Düğme 50 (kompakt 36), alan 52, simge düğmesi 44 × 44 r14, çip 34 hap (seçili = metin renginde dolgu, zemin renginde yazı), rozet 22, sekme çubuğu hapı 52 × 30.

## Bileşenler
`Text` `Button` `IconButton` `Card` `Chip` `Badge` `TextField` `SearchField` `Toggle` `Segmented` `Tabs` `Check` `ListGroup/ListRow` `Sheet/ActionMenu/ActionList` `Slider` `Avatar` `AvatarFigure` `Stage` `EarthTile` `GradientCover` `StatCell` `NavBar` `Notice` `ProgressBar` `StateViews` (boş/yükleniyor/hata) `Screen` `SectionHeader`.
- `Card`: dış görünümde gölge, iç görünümde kırpma (iOS). `style` içindeki yerleşim anahtarları (gap, flexDirection, padding…) iç görünüme, boyutlar dış görünüme gider.
- Simgeler: 24'lük ızgarada çizgi simgeler (`glyphs.ts`); eski Ionicons adları `IONICON_TO_GLYPH` ile eşlenir, eşlenmeyenler Ionicons'a düşer.
- Sekme çubuğu, başlıklar ve 3D oda düğmeleri aynı belirteçleri kullanır; 3D oda düzeni "H" (RULES.md C.5–C.9) korunmuştur.
