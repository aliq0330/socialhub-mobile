# Dil altyapısı (i18n) mimarisi

Desteklenen diller: `tr` (Türkçe, varsayılan), `en` (English), 2026-12-31'den beri `es` (İspanyolca, Latin Amerika'nın tarafsız dili), `pt` (Brezilya Portekizcesi) ve `id` (Endonezce), ayrıca `fr` (Fransızca), `ru` (Rusça), `ar` (Arapça, sağdan sola), `hi` (Hintçe), `vi` (Vietnamca) ve `th` (Tayca). Kod: `src/core/i18n/`. Harici kütüphane yoktur (i18next kullanılmadı): tüm
motor saf TypeScript'tir, `node --test` ile test edilir. Cihaz dili için yalnızca `expo-localization` kullanılır.

## 1. Hangi dil açılır? (öncelik sırası)
1. Kullanıcının **açıkça yaptığı seçim** (Ayarlar > Dil). Cihaz dilini her zaman geçersiz kılar.
2. Cihazın ilk desteklenen dili (`tr-TR` → `tr`, `en-GB` → `en`, `es-MX` → `es`, `pt-PT` → `pt`; eski Android'in `in-ID` kodu → `id`).
3. Hiçbiri desteklenmiyorsa **Türkçe**.

Yalnızca açık seçim saklanır (`{ chosen, chosenAt }`, AsyncStorage, zustand persist). "Cihaz dilini izliyorum" durumu saklanmaz; cihaz dili
değişirse uygulama bir sonraki açılışta ona uyar. Dil değiştirme oturumu, rotayı ve verileri sıfırlamaz: `useT()` / `useLanguage()` abonelikleri
yeniden çizer; ekran başlıkları `_layout.tsx` içinde `t()` ile verildiği için anında değişir.

## 2. Hesap eşitleme ve çakışma kuralları
`user_settings.language` Faz 2'den beri var ama herkes için `'en'` varsayılanıyla doluydu; "kullanıcı İngilizce seçti" ile "kimse seçmedi"yi
ayıramazdı. Faz 5 `language_chosen_at timestamptz` (null olabilir) ekler. `reconcileLanguage()` (`sync.ts`, saf fonksiyon) oturum açılınca çalışır:

| Cihazda açık seçim | Hesapta açık seçim | Sonuç |
| --- | --- | --- |
| yok | yok | Hiçbir şey; cihaz dili izlenir. Varsayılan dil **asla** hesaba yazılmaz. |
| yok | var | Cihaz hesabın dilini benimser (her cihazda aynı dil). |
| var | yok | Cihazdaki seçim hesaba yüklenir (girişten önce yapılan seçim korunur). |
| var | var, aynı dil | Hiçbir şey. |
| var | var, farklı dil | **Daha yeni `chosenAt` kazanır.** Okunamayan yerel zaman kaybeder; okunamayan uzak zaman, okunabilir yerel zamana kaybeder. |

Desteklenmeyen uzak dil değeri yok sayılır. Oturum açıkken yapılan sonraki seçimler `useSyncLanguage()` (`features/account/hooks/useAccountRuntime.ts`)
içindeki abonelikle hesaba yazılır; `lastSynced` referansı döngüyü önler. Oturum açık değilse seçim yalnızca yerelde kalır.
Migration henüz uygulanmamışsa servis `language_chosen_at` sütununu bulamaz (hata `42703`) ve eski sütunlara düşer: uygulama migration'dan **önce**
yayınlansa da çalışır, yalnızca eşitleme o zamana kadar zamansız olur.

## 3. Çeviri dosyaları ve anahtarlar
- `locales/<dil>/<ad alanı>.ts`: tiplenmiş nesne ağaçları. 20 ad alanı: auth, avatar, common, communities, create, events, explore, friends, games, home,
  messages, modules, multiplayer, navigation, notifications, profile, rewards, settings, venues, voice. (Faz 5'teki sayı; bugün 31 ad alanı.) Toplam yaklaşık **12.600 metin**, on bir dilde de dolu (2026-12-31).
- `TKey` tipi **İngilizce ağaçtan türetilir**: var olmayan anahtar derleme hatasıdır (`npx tsc --noEmit`). Türkçe ağaç İngilizce ile aynı şekle zorlanır.
- Anahtar: `namespace.alan.alt` (ör. `friends.requests.accept`). Parametre: `{{ad}}` (ör. `"{{name}} seni arkadaş olarak ekledi"`).
- Çoğul: `anahtar_one` / `anahtar_other` çifti + `count` parametresi. `Intl.PluralRules` kullanılır; yoksa (eski motor) `count === 1` yedeği çalışır.
- Rusça ve Arapçada ayrıca `_few`, `_many` (Arapçada `_two` da) vardır: ya hepsi yazılır ya hiçbiri (sayıya göre değişmeyen cümle, ör. `Штраф: {{count}}`). İngilizcede bu biçimler olmaz; test ikisini de denetler.
- Eksik anahtar: geliştirmede `translate` anahtarın kendisini döndürür; `translateOr(key, fallback)` verilen yedeği kullanır.

## 4. Kullanım
```ts
const t = useT();            // bileşen gövdesinde; dil değişince yeniden çizer
t('settings.language.title');
t('friends.count', { count: 3 });        // friends.count_one / _other
translate('key');            // bileşen dışı (servis, motor) — o anki dil
translateIn('en', 'key');    // belirli dil (ör. bildirimi alıcının diliyle)
```
- **Varsayılan parametre içinde `t()` çağırma:** hook çalışmadan önce değerlendirilir. Gövdede çağır.
- **Modül düzeyi tablolar** (menü, sekme, durum etiketleri) `get label() { return translate('anahtar'); }` biçiminde **getter** olur, böylece
  erişim anında çevrilir (modül yüklenirken donmaz). Tüketen bileşen `useT()` kullanarak yeniden çizilmelidir. Sekme başlığı için `TText` (`t => string`) tipi vardır.
- **Birleştirme yok:** `{t('a')}{x}{t('b')}` yazma; dil sırası farklıdır. Tek anahtar + parametre kullan.
- **Id'ye bağlı veri** (mekân tipleri, avatar kataloğu, animasyonlar, dünya noktaları, modüller) id ile çevrilir:
  `venues.types.<id>.*`, `avatar.catalog.*`, `avatar.animations.<id>`, `multiplayer.landmarks.*`, `modules.<id>.name|description`. Veri dosyasındaki İngilizce metin
  yedektir (`labelOr`, `translateOrIn`, `localizeVenue`).

## 5. Tarih, saat, sayı
`format.ts` Intl tabanlıdır: `formatDate(d, 'short'|'medium'|'long'|'weekday'|'monthYear')`, `formatTime`, `formatDateTime`, `formatNumber`, `formatCompactNumber`, `formatRelative`.
`long`: tr `09 Aralık 2026`, en `December 9, 2026`. Saat dilimi cihazın dilimidir; UTC'de saklanan zaman görüntülenirken yerel dilime çevrilir (testli).
`formatCompactNumber` elle yazılmıştır (K/M/B; tr `B`/`Mn`/`Mr`; es `mil`/`M`; pt `mil`/`mi`/`bi`; id `rb`/`jt`/`M`; fr `k`/`M`/`Md`; ru `тыс.`/`млн`/`млрд`). Arapça da 0-9 rakamlarını kullanır; Tayca tarih Budist takvimiyledir (2026 = 2569). `formatRelative` Hermes'te `Intl.RelativeTimeFormat` olmayabileceği için çevrilmiş ifadeler
kullanır (`common.time.*`). **Doğrulanması gerekiyor:** Hermes'in `Intl.DateTimeFormat`/`NumberFormat`/`PluralRules` desteği gerçek cihazda denenmedi.

## 6. Bildirimler
Bildirim, bitmiş metin yerine `type` + `params` olarak saklanır (ör. `friend_request_received` + `{ sender_name }`) ve **bakan kişinin dilinde** üretilir
(`features/notifications/messages.ts`: `notificationText`, `textOf`). Eski `title`/`body` alanları geriye uyumludur: `type` yoksa hazır metin gösterilir.
Şu an bildirim tablosu/modülü yok (yalnızca manifest); bu iş yardımcı, anahtarlar ve sözleşmedir.

## 7. Yeni metin / yeni dil ekleme
- **Yeni metin:** önce `locales/en/<ns>.ts`, sonra aynı dosya öteki on dilin klasöründe (aynı anahtar, aynı `{{param}}`'lar). `npm run i18n:check` çalıştır.
- **Yeni dil:** `languages.ts` içindeki `SUPPORTED_LANGUAGES`, `LANGUAGE_NAMES`, `INTL_LOCALES`'a ekle; `locales/<dil>/` klasörünü ve `resources.ts` kaydını ekle; `app.json`
  `expo-localization.supportedLocales` ve `locales/<dil>.json` (iOS izin metinleri) güncelle. Parite testleri yeni dili otomatik kapsar.
  Ayrıca: telefon bildirimleri (`node tools/push/build-texts.mjs` + `push_tokens.language` ve `push_claim` listesini genişleten bir migration, örnek `20270316000000_six_languages.sql`), `public/watch/index.html` dil listesi, sözlük, `src/core/theme/fontLanguages.ts` (hangi yazı tipi bu dilin harflerini yazar).
- **Kelime oyunları:** kelimeler ve sorular yalnız Türkçe ve İngilizcedir; başka dilde uygulamayı kullanan İngilizcesiyle oynar (`games/engine/wordLanguage.ts`). Oda ve antrenman ekranı da bu dille açılır (`openingSettings`); oda sahibi değiştirebilir.

## 8. Doğrulama (`npm run i18n:check`, `npm test` içinde de çalışır)
`src/core/i18n/__tests__/validation.test.ts`: on bir dilde anahtar eşitliği · boş değer yok · `{{param}}` eşitliği · çoğul çiftleri · bozuk yer tutucu yok ·
Türkçe değer İngilizce ile aynı kalmamış (izinli istisnalar dışında) · **kullanılmayan anahtar yok** · **kodda geçen ama olmayan anahtar yok** ·
**sabit metin taraması** (TypeScript derleyici API'siyle JSX metni, `title`/`label`/`placeholder`/`Alert` metinleri, şablon dizeleri) ·
kısa etiketlerin uzunluk sınırı (≤ 28) · tr/en uzunluk oranı. `tools/i18n-scan.mjs --check` aynı taramayı komut satırında verir.

**Sabit metin istisnaları** (`allowlist.ts`, her satırın gerekçesi var): mekân/avatar/animasyon/manifest **veri dosyaları** (İngilizce yedek, id ile çevrilir),
**MOCK demo içeriği** (sahte kişi/oda/gönderi; kullanıcı içeriği çevrilmez), geliştirici tanılama hataları, renk değerleri, GLB mesh adları. Tek satırlık istisna:
satır sonuna `// i18n-ignore: neden`. İstisna eklemek kararı kaydetmektir, denetimi susturma yolu değildir.

## 9. Bilinen sınırlar
- Kalıcı depo asenkron yüklenir; açılışta çok kısa süre cihaz dili görünebilir (**Doğrulanması gerekiyor**: cihazda).
- 3D sahne belirtimlerine kopyalanan etiketler sahne yeniden kurulana kadar eski dilde kalır.
- Bölgesel varyant yok (`tr-CY`, `en-GB` yazımı).
- Çeviriler ana dili konuşan biri tarafından okunmadı; Arapça düzen gerçek telefonda denenmedi, yalnız tarayıcıda bakıldı.
- Mock demo içeriği çevrilmez (tasarım gereği).

## 10. Sağdan sola düzen ve yazı tipleri
- **Yön uygulamadan gelir, telefondan değil** (`src/core/theme/ReadingSide.tsx`). `ReadingRoot` Arapçada bütün sayfaya `direction: 'rtl'` verir; `I18nManager.forceRTL` kullanılmaz (yeniden başlatma ister, oyunları da çevirirdi) ve `app.json` `supportsRTL: false` der, yani telefonun dili düzeni değiştirmez.
- **Soldan sağa kalanlar:** maçlar, maç odaları ve oyun mağazaları (`GameLookProvider`), yürünen mekânlar, harita, sokak resmi, ev kurucu, avatar yapıcı, tam ekran fotoğraf (`LeftToRight`, `leftToRight(Screen)`). İçlerindeki Arapça cümleler yine sağdan sola yazılır.
- **Pencereler** (`Modal`) düzenin yönünü kendiliğinden almaz: `Sheet`, `ContextMenu`, `Overlay` içlerine `ReadingSide` koyar; yeni bir pencere de koymalıdır.
- **Satırlar kendiliğinden döner.** Satırdaki aralık için `marginStart`/`paddingEnd`, köşeye asılan süs ve rozet için `start`/`end` kullan; `left`/`right` yalnız ölçülmüş yerler içindir. Yön gösteren simgeleri (`chevron`, ok, gönder, çıkış) `Icon` çevirir.
- **`Text`:** içinde Arapça harf olan yazı sağdan sola, ad ve kod gibi Latin yazı soldan sağa akar; ikisi de sayfanın kendi kenarına dayanır.
- **Yazı tipleri** (`fontLanguages.ts`): Sora yalnız Latin harflidir. Rusça, Arapça, Hintçe, Vietnamca ve Taycada telefonun kendi yazı tipi kullanılır; oyun başlıkları, oyunun yazı tipinde o dilin harfleri varsa onunla yazılır. Arapça, Hintçe ve Taycada harf aralığı değiştirilmez, satırlar harf üstü ve altı işaretler için biraz yükselir.
