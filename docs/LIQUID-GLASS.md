# Liquid Glass (cam görünümü)

Uygulamanın yüzen ve üste binen yüzeyleri cam olarak çizilir. Tek giriş noktası `src/shared/components/GlassSurface.tsx`; kurallar ve sayılar saf dosyada: `src/core/theme/glass.ts` (testi `src/core/theme/__tests__/glass.test.ts`).

## Üç görünüm
| Görünüm | Ne zaman | Nasıl çizilir |
| --- | --- | --- |
| `native` | iOS 26 ve üstü (`isLiquidGlassAvailable()` ve `isGlassEffectAPIAvailable()` ikisi de doğru) | `expo-glass-effect` `GlassView`: camı işletim sistemi çizer |
| `blur` | eski iPhone'lar, web; Android'de yalnız Ayarlar'da "Açık" seçilirse | `expo-blur` `BlurView` + ince beyaz yıkama + ince kenar |
| `flat` | Android (varsayılan), Ayarlar'da "Kapalı", iOS "Saydamlığı Azalt" açıkken | bulanıklıksız, neredeyse opak yüzey (%88–98) + ince kenar |

**Basılı tutma menüsünün arkası** (`ContextMenu`) cam yüzey sayılmaz: iPhone'da ve web'de "Cam efekti: Kapalı" iken de bulanıktır (`canBlurBehind`); yalnız "Saydamlığı Azalt" ve Android'de karartma kalır.

`GlassProvider` (`src/core/theme/GlassProvider.tsx`, `ThemeProvider` içinde) görünümü **bir kez** belirler; yüzeyler `useGlass()` ile okur, hiçbiri kendi dinleyicisini açmaz. "Saydamlığı Azalt" ve "Kapalı" her zaman kazanır.

## Ayarlar (Ayarlar → Görünüm ve dil)
- **Cam efekti:** Otomatik / Açık / Kapalı (`settingsStore.glassSetting`, kalıcı). Ekranda "Etkin görünüm" satırı hangi görünümün çalıştığını söyler.
- **Cam gücü:** Hafif / Standart / Güçlü (`glassIntensity`; yalnız cam açıkken görünür). Bulanıklık, yıkama ve (native) sistem camı türü buna göre değişir.
- Depolanan değer tanıdık değilse varsayılana düşer (`merge`).

## Nerede cam var
- Alt sekme çubuğu (yüzen hap, ekranlar altında kayar; `Screen` ve `ProfileScreen` altına sekme yüksekliği kadar boşluk bırakır).
- Geri düğmesi (`NavBar` → `IconButton variant="glass"`).
- `Sheet` ve `ActionMenu` (alt sayfa; `flat`ta eski opak yüzey rengini korur).
- Yorum ve sohbet yazma kutusu.
- Küçük kontroller (`Chip`, `Segmented`): her biri için ayrı sistem camı çizilmez (listede onlarca olabilir); yalnız ince yıkama + kenar (`liteGlass`).
- `Screen` arkasında iki soluk renk yıkaması (`GlassBackdrop`): düz grafit zeminde cam gri bir etiket gibi görünürdü; cam kapalıyken çizilmez.

## Geçiş animasyonları (2026-12-19, ikinci tur)
- Alt sekme çubuğunda aktif hap tek bir şekildir ve sekmeden sekmeye yaylanarak kayar (`react-native-reanimated`, kısa bir yatay gerilme); "Hareketi Azalt" açıkken anında yer değiştirir.
- Sekmeler arası içerik geçişi `animation: 'fade'` (kısa çapraz solma); sahne rengi `sceneStyle` ile ayarlıdır, yoksa solma sırasında gezinti temasının açık varsayılanı camın arkasında beyaz parlama yapar.
- **Yapılmadı:** Apple'daki gibi camın birbirine akışması (`GlassContainer` birleşme/morph) ve hap içinde ayrı sistem camı; bunlar telefonda görülmeden yazılmadı.

## Yerel iOS görünümü (2026-12-19, deneysel, varsayılan KAPALI)
Sahibin isteği: "alt sayfalar dahil hepsini yerel liquid glass yap". Bizim çubuğumuz ve alt sayfalarımız React Native ile çizildiği için sistem camının davranışını (seçim hapının akışması, kaydırınca küçülme, sürükle-kapat) taklit eder; bunun yerine **gerçek UIKit bileşenleri** seçilebilir:
- **Ayar:** Ayarlar → Görünüm ve dil → "Yerel iOS görünümü (deneysel)" (`settingsStore.nativeUi`, yalnız iOS'ta görünür, varsayılan kapalı). Değişiklik **uygulama yeniden açılınca** geçerlidir: gezinti türü çalışırken değiştirilmez (`src/core/navigation/nativeUi.ts`, açılışta bir kez alınan anlık görüntü).
- **Sekme çubuğu:** `app/(tabs)/_layout.tsx` yerel modda `expo-router/native-tabs` (`NativeTabs`, gerçek `UITabBarController`; SF Symbols `house`, `safari`, `cube`, `bubble.left`, `person` → `TAB_ITEMS[].sf`). iOS 26+'da cam, seçim hapı ve küçülme sistemden gelir. Diğer her durumda (web, Android, ayar kapalı) eski `AppTabBar` çalışır.
- **Alt sayfalar:** `Sheet` yerel modda `NativeSheet`'e döner (`react-native-screens` `ScreenStack` + `formSheet`, `fitToContents`, sistem tutamacı, aşağı kaydırarak kapatma, iOS 26.1+'da `sheetBackgroundEffect: automatic` = Liquid Glass). Çocuklar uygulamanın kendi React ağacında kalır (route/store yok): girdi durumu eski `Sheet` gibi çalışır. `ActionMenu` aynı `Sheet`'i kullandığı için o da yerel olur. `dim={false}` olan (3D oda) sayfalar ve `world/components/Sheet.tsx` çizili kalır.
- **Alt boşluk:** yerel çubuk yüksekliğini bildirmez; `useTabBarSpace()` sekme ekranlarına `alt güvenli alan + 56` bırakır (bilerek cömert; tahmin, ölçülmedi). Yerel sekmelerin otomatik içerik payı kapalıdır (`disableAutomaticContentInsets`), böylece üst/alt boşluğu tek yerden biz yönetiriz.
- **Görünüm:** UIKit cihazın görünümünde çizer; uygulamanın varsayılan teması koyu olduğundan yerel modda `Appearance.setColorScheme` uygulama temasına eşitlenir (`useNativeUiAppearance`), yoksa açık telefonda açık cam altında beyaz yazı kalırdı.
- **Emniyet ağları (telefon yokken yazıldığı için):** (1) `NativeUiBoundary`: yerel bileşen render'da hata verirse çizili sürüme düşer ve ayar kapanır; (2) **açılış işareti**: yerel mod açılırken `AsyncStorage`'a işaret yazılır, 8 sn sorunsuz çalışınca silinir; işaret bir sonraki açılışta duruyorsa uygulama çökmüş demektir ve ayar kendiliğinden kapatılır (çökme döngüsüne girilemez). Yan etki: yerel modda ilk 8 sn içinde uygulamayı elle kapatırsanız ayar kapanır.
- **Durum: `UI_ONLY`/doğrulanmadı.** Yerel sekmeler ve `formSheet` bu oturumda hiç çalıştırılmadı (telefon yok, web'de yerel bileşen yok). Bilinmeyenler: Expo Go ikilisinin bu bileşenleri içerip içermediği, 0×0 `ScreenStack` ev sahibinden sunumun sorunsuz çalışıp çalışmadığı, klavye açıkken `fitToContents` davranışı, alt boşluk tahmininin yeterliliği, iOS 27'de cam malzemesinin sayfada görünüp görünmediği. Web/Android yolu değişmedi (web dışa aktarımı yeniden denendi).

> **2026-12-22, yerine geçildi:** "Canlı" tasarımıyla düğmeler ve girdi alanları yeniden düz oldu; cam yalnız yüzen sekme çubuğu ve alt sayfalarda (`docs/design/DESIGN_SYSTEM.md`, RULES.md C.10). Aşağıdaki bölüm geçmiş kayıttır.

## Düğmeler ve girdi alanları (2026-12-20, sahibin isteği: "butonlar dahil hersey liquid glass olmalı, eksik yerleri tespit et")
Denetim sonucu: `Button` (316 kullanım) ve `IconButton` `outline`/`solid` varyantları, `SearchField`, `TextField`, sohbet ve yorum yazma çubuklarındaki yuvarlak düğmeler ve ekleme menüsü hapları düz opak yüzeydi.
- **`Button`:** tam boy birincil = pirinç **tonlu cam** (`GlassSurface tint`), tam boy ikincil = cam (`interactive`). `compact` ve `ghost` düğmeler satır/liste içinde onlarca olabildiği için ince yıkama + kenar alır (`liteGlass`, çip gibi). `glass={false}` ile kapatılır (3D üstü). Düz görünüm ve "Saydamlığı Azalt": eski opak stiller.
- **`IconButton`:** `outline` ve `solid` (pirinç cam) artık cam; `ghost` (çıplak gezinti ikonları) ve `hud` (3D üstü) bilerek düz. Yeni: `busy` (döner gösterge), `color`, `shape="round"` cam varyantlarında yuvarlak.
- **`SearchField`, `TextField`:** kutu ince cam yıkama + kenar; odaktayken pirinç kenar ve biraz koyulaşan yıkama.
- **Sohbet `Composer` ve `CommentComposer`:** ekle/mikrofon/gönder düğmeleri `IconButton`, ekleme menüsü `Chip`.
- **Bilerek düz kalanlar:** 3D oda, oyun ekranı ve HUD üstü düğmeler (`world/*`, oyun kontrolleri, Okey masası, Nightfall HUD); lobinin kendi renk şemasındaki "kodu kopyala" düğmesi; kartlar, listeler, rozetler, `Toggle`, `Slider`, `Tabs` alt çizgisi (içerik katmanı veya kontrol, cam değil).
- **Doğrulama:** `tsc`, `npm test` 1533/1533, lint 0 hata; web'de koyu/açık temada Profil ekranı Chromium'da görüldü. **iOS 26+ yerel camda düğmeler (özellikle pirinç tonlu cam yazı okunurluğu ve `isInteractive` tepkisi) telefonda görülmedi.**

## Bilerek cam olmayan yerler
- 3D odalar, oyun ekranları ve HUD düğmeleri: GL görüntüsünün üstünde canlı bulanıklık 3D bütçesini (`docs/MOBILE-3D-PERFORMANCE.md`) yer; `hud` değişkeni olduğu gibi kaldı.
- Kartlar, listeler, form alanları: Apple da camı gezinme ve yüzen kontrollerde kullanır; okunabilirlik için içerik katmanı düz kalır.
- Yerel yığın başlığı: iOS 26'da `react-native-screens` kendi camını zaten çizer.

## Kural (RULES.md C.10)
Yeni yüzen/üste binen yüzey `GlassSurface` ile yapılır; ekranda ham `BlurView`/`GlassView` yok. Boyut `contentStyle`e, konum ve kenar boşluğu `style`a yazılır. Yeni renk gerekirse `ColorPalette`e (`glassTint`, `glassFlat`, `glassEdge` gibi) eklenir.

## Doğrulama durumu
- Saf kurallar birim testli (görünüm seçimi, sayılar, renk yardımcısı, palet).
- Web dışa aktarımı Chromium'da denendi: `blur` (koyu ve açık tema, üç güç) ve `flat` görünüm, sekme çubuğu, alt sayfa, Ayarlar. Bu tarayıcı görünümü `native` değildir.
- **iOS 26+ `native` cam ve Android bu oturumda hiç çalıştırılmadı.** `GlassView`'in gerçek telefonda köşe yarıçapı, kenar ve dokunma tepkisi, `isInteractive` davranışı, iOS 27'de çalıştığı **Doğrulanması gerekiyor**.
