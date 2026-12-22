# Tasarım sistemi ("Canlı")

Onaylanan tasarım: `docs/design/canli/source/` (390×844, koyu + açık, 91 ekran). Ekran eşlemesi ve bilinen farklar: `docs/design/canli/CHECKLIST.md`.
Kod: `src/core/theme/{colors,tokens,theme,fonts}.ts`, `src/shared/components/*`. Ekranlar stilini `useStyles(createStyles)` ile alır; ham hex yok.

## Renkler (koyu / açık)
| Anlam | Koyu | Açık |
| --- | --- | --- |
| zemin `background` | #05050A | #F5F5F0 |
| yüzey `surface` | #14141A | #FFFFFF |
| ikincil yüzey `surfaceSecondary` | #202029 | #EAEAE3 |
| metin / ikincil | #FFFFFF / #A6A6B3 | #0B0D05 / #565861 |
| vurgu `primary` (limon) ve üstündeki yazı `onPrimary` | #D7FF3E / #0B0D05 | bkz. `colors.ts` |
| vurgu mürekkebi `primaryInk` (bağlantı, seçili) | #D7FF3E | koyu yeşil (`colors.ts`) |
| canlı `success` · uyarı · tehlike · bilgi | #6EE7A0 · #FFC857 · #FF8A94 · #9FC2FF | `colors.ts` |

Kategori renkleri `accents` / `covers` iki temada aynıdır. İki palet ayrı tasarlanmıştır; biri diğerinden türetilmez.

## Yazı
Sora (400/600/700/800; `fonts.ts`). `Text` kalınlığa göre dosya seçer; `TextInput` için `withFont`. Ölçek: display 34 · title 30 · heading 19 · subheading 16 · body 14 · caption 12.

**Tek istisna: `/avatar/creator`.** Sahibin kendi tuval tasarımı (2026-12-22): renkleri `colors.creator`, yazısı telefonun sistem yazısı, büyük isim Anton (SIL OFL 1.1, `@expo-google-fonts/anton`), parçaları `creator3d/components/creatorUi.tsx`. Başka ekranda kullanılmaz.

## Ölçüler
Ekran kenar boşluğu 16, öğe aralığı 12. Köşe: 10 çip/rozet · 14 simge kutusu · 20 istatistik ve not · 24 kart ve resim · 32 alt sayfa · hap. Düğme 56 (küçük 44), alan 54, dokunma alanı en az 44, satır en az 56.

## Bileşenler
`Text` `Button` `IconButton` `Card` `Chip` `Badge` `TextField` `SearchField` `Toggle` `Segmented` `Tabs` `Check` `ListGroup/ListRow` `Sheet/ActionMenu/ActionList` `Slider` `Avatar` `ProfileHero` `StatCell` `IconBox` `NavBar` `GlassSurface` `Notice` `ProgressBar` `StateViews` (boş/yükleniyor/hata) `Screen` `SectionHeader`.
- Düğmeler, çipler, segment ve alanlar düzdür. Cam yalnız yüzen sekme çubuğu ve alt sayfalardadır (`docs/LIQUID-GLASS.md`).
- Sekme çubuğu ekranların üstünde yüzer; seçili sekme limon hap ve adıyla gösterilir. `Screen` altına boşluk bırakır.
- Simgeler: 24'lük ızgarada çizgi simgeler (`glyphs.ts`).
- **Oyun temaları (2026-12-22):** her oyunun içi (lobi, maç, sonuç, menü) kendi görünümünde çizilir (`GameLookProvider`, `LookArt`, `LookBanner`, `GameLookHeader`; `docs/GAME-LOOKS.md`). Bileşenler aynıdır; renk, köşe ve başlık yazısı oyunun `look.ts` dosyasından gelir, cam düz yüzeye döner. Oyunların dışındaki ekranlar (oyunlar sayfası, oyun tanıtımı, "telefonda oyna") "Canlı" temasındadır.
