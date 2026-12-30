# Tasarım sistemi ("Canlı")

Onaylanan tasarım: `docs/design/canli/source/` (390×844, koyu + açık, 91 ekran). Ekran eşlemesi ve bilinen farklar: `docs/design/canli/CHECKLIST.md`.
**2026-12-22, renkli hâli:** sahibin onayıyla siyah/kırık beyaz zemin mora döndü, yüzeyler kalınlaştı, 3D resimler geldi (`docs/design/RENK-ANALIZI.md`, kural RULES.md C.10). Aşağıdaki ölçüler ve yerleşim aynı, renkler yenidir.
Kod: `src/core/theme/{colors,tokens,theme,fonts}.ts`, `src/shared/components/*`. Ekranlar stilini `useStyles(createStyles)` ile alır; ham hex yok.

## Renkler (koyu / açık)
| Anlam | Koyu | Açık |
| --- | --- | --- |
| zemin `background` | #190C42 | #F6F2FF |
| zeminin üstten ışığı `backdrop` (`GlassBackdrop`) | #4F27BE → #2E1670 → zemin | #DCCBFF → #EDE4FF → zemin |
| yüzey `surface` | #33197C | #FFFFFF |
| ikincil yüzey `surfaceSecondary` | #43249C | #E9E0FF |
| ikincil düğme `secondary` | #7A4DFF, yazısı beyaz | aynı |
| kalın alt kenar `edge`, düğmede `buttonEdge`; üst ışık `shine` | yarı saydam, her rengin üstünde çalışır | `colors.ts` |
| metin / ikincil | #FFFFFF / #CBBEF5 | #1D0F47 / #5C4C8F |
| vurgu `primary` (limon) ve üstündeki yazı `onPrimary` | #D7FF3E / #1A2400 | bkz. `colors.ts` |
| vurgu mürekkebi `primaryInk` (bağlantı, seçili) | #D7FF3E | mor #5B2BE0 |
| canlı `success` · uyarı · tehlike · bilgi | #6EE7A0 · #FFC857 · #FF9AA3 · #A9CBFF | `colors.ts` |

Kategori renkleri `accents` / `covers` iki temada aynıdır. İki palet ayrı tasarlanmıştır; biri diğerinden türetilmez.

## Yazı
Sora (400/600/700/800; `fonts.ts`). `Text` kalınlığa göre dosya seçer; `TextInput` için `withFont`. Ölçek: display 34 · title 30 · heading 19 · subheading 16 · body 15 · caption 13. Sığmayan tek satırlık ad: `numberOfLines={1} adjustsFontSizeToFit` (tarayıcıda da çalışır, `Text`).

**Tek istisna: `/avatar/creator`.** Sahibin kendi tuval tasarımı (2026-12-22): renkleri `colors.creator`, yazısı telefonun sistem yazısı, büyük isim Anton (SIL OFL 1.1, `@expo-google-fonts/anton`), parçaları `creator3d/components/creatorUi.tsx`. Başka ekranda kullanılmaz.

## Ölçüler
Ekran kenar boşluğu 16, öğe aralığı 12. Köşe: 10 çip/rozet · 14 simge kutusu · 20 istatistik ve not · 24 kart ve resim · 32 alt sayfa · hap. Düğme 56 (küçük 44), alan 54, dokunma alanı en az 44, satır en az 56.

## Bileşenler
`Text` `Button` `IconButton` `Card` `Chip` `Badge` `TextField` `SearchField` `Toggle` `Segmented` `Tabs` `Check` `ListGroup/ListRow` `SwipeRow` (yana kaydırınca hızlı işlemler) `Sheet/ActionMenu/ActionList` `ContextMenu` (basılı tutma) `KeyboardScreen` (altında yazı kutusu olan ekran) `HeartBurst` `Slider` `Avatar` `ProfileHero` `ProfileHead` `StatCell` `StatStrip` `IconBox` `NavBar` `GlassSurface` `Notice` `ProgressBar` `StateViews` (boş/yükleniyor/hata) `Screen` `SectionHeader`.
- Dolgulu düğme, kart, liste grubu ve sayı kutusu kalındır (üstte ışık, altta koyu kenar); çip, segment ve alan düzdür. Cam yalnız yüzen sekme çubuğu ve alt sayfalardadır (`docs/LIQUID-GLASS.md`).
- Sekme çubuğu ekranların üstünde yüzer; her sekmenin adı yazar, seçili olan vurgu rengindedir; ortadaki Oyunlar çubuktan taşan büyük limon düğmedir (`tabs.ts` `raised`). Keşfet sekme değil sayfadır (Ana sayfanın üstündeki pusula). `Screen` altına boşluk bırakır.
- Simgeler: 24'lük ızgarada çizgi simgeler (`glyphs.ts`).
- **3D odaların düğmeleri (2026-12-28, RULES.md C.9):** mekânlar, evler ve oyun bekleme odaları `src/shared/venue/Pad.tsx` ile çizilir (`PadButton`, `BigButton`, `PadBar`, `PadPanel`; renkler `colors.pad`, simgeler `padIcons.ts`: beyaz çizgi, tek limon ayrıntı). Başka ekranlarda kullanılmaz.
- **Sohbet zemini (2026-12-23):** kişi bir sohbete altı renkten birini ve küçük çizimlerden bir desen verebilir (`colors.chatGrounds`, `ChatGroundProvider`, `ChatWall`); baloncuk, yazı kutusu ve başlık o rengin paletini alır (`chatPalette`), limon ve resimler aynı kalır. Yalnız sohbet ekranında kullanılır; okunurluk `together.test.ts` ile sınanır.
- **Oyun temaları (2026-12-22):** her oyunun içi (lobi, maç, sonuç, menü) kendi görünümünde çizilir (`GameLookProvider`, `LookArt`, `LookBanner`, `GameLookHeader`; `docs/GAME-LOOKS.md`). Bileşenler aynıdır; renk, köşe ve başlık yazısı oyunun `look.ts` dosyasından gelir, cam düz yüzeye döner. Oyunların dışındaki ekranlar (oyunlar sayfası, oyun tanıtımı, "telefonda oyna") "Canlı" temasındadır.
- **Sohbetin iki simgesi (2026-12-29, sahibin seçimi "A · Renkli"):** kedi kulaklı oyun kolu (`PadIcon`) ve kurdelesi kedi kulağı olan hediye kutusu (`GiftIcon`), kodla çizilir; renkler `colors.gamePad`, `colors.present`. Yalnız mesaj kutusunun yanında dururlar. Açtıkları panel klavyenin yerine gelir (`PanelHost`), kartları `colors.giftCard` ve oyunun kendi rengiyle çizilir (`docs/CHAT-GAMES.md`).
- `Overlay` (`src/shared/components/`): bir anlığına bütün ekranı kaplayan kutlama (hediye açılışı); sayfa ya da menü için değil.

## Renkli resimler
- `assets/art/` (lisanslar `THIRD_PARTY.md`): `covers/` oyun kapakları, `icons/` jeton, kupa, görev, takvim, hediye, sandık, `people/` kral ve büyücü. Kaynak: `docs/design/renkli-mockup/` (Blender, kodla). Koddan `ART` (`src/core/art.ts`) ve `COVER_ART`.
- `GameCard` (oyun kartı, resim kartın üstünden taşar), `GameThumb` (liste satırı), `QuickMatchCard`, `RewardShortcuts`, `PlayerBar`: `src/features/games/components/`.
- `Rays` (ışınlar), `Lettering` (afiş harfi: tek büyük söz), `Confetti` (bir kez yağan kâğıt): `src/shared/components/`. Yalnız kutlanan ya da tanıtılan şeyin arkasında; sakin ekranlarda yok. `GameHero` oyun tanıtımının girişi, `colors.medals` kürsü.
- **Boş ekran:** `EmptyState`'e verilen simgenin 3D resmi varsa o çizilir (`StateViews.tsx` `PICTURES`: sohbet, insanlar, büyüteç, dünya, kalkan, zil, fotoğraf, kilit, takvim, kupa, sandık); yoksa simge kutusu.
- **Profil çerçevesi:** her boydaki `Avatar` kişinin taktığı çerçeveyi kendisi çizer (`FRAME_ART`, `src/core/frames`), bunun için `userId` verilir; `frame` ile mağazada belirli biri gösterilir, `snug` çerçeveyi yüzün etrafındaki anlamlı halkanın içinde tutar. Hediye resimleri `giftArt`, hediye anı `GiftBurst` (`features/rewards/components`).
- Mekân her yerde kendi 3D görüntüsüyle durur (`venueCardArt`; `GradientCover` `picture`), renkli kutu ve simgeyle değil.
- **Catpa kedisi (maskot, RULES.md M.7):** yalnız resim (`assets/art/catpa/`, `tools/mascot/`). Boş ekranda el sallar (`catpaWave`) ya da zar tutar (`catpaDice`), kazanınca kupayı kaldırır (`catpaWin`, `ResultStage`), sohbette 24 çıkartma ve 15 tepkidir (`ReactionPicture`; saklanan ve gönderilen yine emoji). Güvenlik, yönetim, ayar, 3D oda ve maç içinde yoktur.

## Ekran kuralları (2026-12-23 taramasından)
- Kendi büyük başlığını çizen ve başka ekrandan açılan sayfa: `Screen safeTop back title=…`. Sekme sayfalarında `back` yok.
- Yükleniyor ve hata durumu da `Screen` içinde durur; başlığı gizli ekranda ayrıca `NavBar` (yoksa çentiğin altında kalır ve geri dönülemez).
- Boş liste düz yazı değil `EmptyState`; üye olmayana kapalı liste hata değil "katılın" boş durumu.
- `ListRow` sonunda kendi işi olan düğme `actions`, yalnız gösterge (rozet, tik) `trailing`.
- Yatay `Chip` satırı ekran kenarına taşar (`marginHorizontal: -screenPadding` + içeride aynı boşluk). İçeriği uzayabilen `Sheet`: `scroll`.
- Alta sabit yazı kutusu klavye açıkken alt güvenli boşluğu eklemez (`KeyboardScreen` içinde `useKeyboardOpen`).

## Birlik kuralları (2026-12-30, bölüm 10id)
- **Sayfa başlığı tek boy:** geri düğmesi olan her sayfada `heading` (19); büyük `title` yalnız sekme sayfalarında (Oyunlar, Mesajlar).
- **Seçili olan limon yeşilidir** (`primary` / `onPrimary`): `Chip`, `Segmented`, `Tabs` aynı. Bir oyunun kendi renkleri (`GameLookProvider`) bunu kendi vurgu rengiyle değiştirir.
- **Sayfanın "ekle / oluştur" düğmesi** sağ üstte `IconButton variant="solid"`; ana sayfada resmin üstünde olduğu için `glass`.
- **Alt çubuğun arkası:** içerik çubuğa varmadan solar (`AppTabBar`), harita sekmesi hariç.
- **Bir sayfanın tek ana işi:** o iş en üstte. Oyunlar sayfasında önce oyun rafları, sonra hızlı eşleşme, en altta ödül ve mağaza.
- **Profil resmi:** fotoğrafı olmayan herkesin yuvarlak resmi kendi avatarıdır (`Portrait.tsx`: yüz, üst ve saç katmanları; `docs/AVATAR-CREATOR.md`). Avatarı da yoksa baş harfi.
- **İlk adımlar:** yeni gelen, ana sayfada avatar / oyun / arkadaş kartını görür (`FirstSteps`, uzantı noktası `home.first-steps`); kart dururken `later: true` işaretli bölümler bekler.
- **Tarama:** `node tools/live/screens.mjs` her sayfayı iki temada resimler ve kesilen yazıyı, küçük düğmeyi, adsız düğmeyi yazar (telefon modeli, dil ve `TEXT=1.3` büyük yazı seçilir).
