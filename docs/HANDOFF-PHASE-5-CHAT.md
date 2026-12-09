# HANDOFF: Chat, Direct Messages, Group Chats & Communities (branch `phase-5-chat-communities`)

Bu dosya, işi başka bir hesap/oturumdan kaldığı yerden sürdürmek içindir. Yeni oturuma şunu söyle:
**"docs/HANDOFF-PHASE-5-CHAT.md dosyasını oku ve kaldığın yerden devam et."**
Önce CLAUDE.md, RULES.md, PROJECT_PROGRESS.md okunur (sahibin zorunlu kuralı). Sahibe Türkçe cevap verilir.
Görev tanımı (orijinal "ROADMAP FAZ 5: CHAT, DM, GROUP CHATS & COMMUNITIES" belirtimi) özeti en altta.
Repo'nun kendi "Faz 5"i i18n idi (merge edildi); bu iş sahibin dosya/branch adlarıyla ilerliyor.

Son güncelleme: checkpoint 3 (topluluk istemcisi YARIM, aşağıdaki "Topluluk istemcisi durumu" bölümüne bak). Önceki: checkpoint 2 (veritabanı + chat istemcisi bitti; topluluk istemcisi, canlı doğrulama, dokümanlar, PR kaldı). `npx tsc --noEmit` temiz, `npm test` 549 geçti, `npm run i18n:check` temiz.

## Durum özeti

| Aşama | Durum |
| --- | --- |
| 1. Repo analizi, bağımlılık kontrolü, mimari plan | ✅ |
| 2. Migration 1: chat çekirdeği (`20260601000000_chat_core.sql`) | ✅ yerelde doğrulandı |
| 3. Migration 2: topluluklar (`20260602000000_communities.sql`) | ✅ yerelde doğrulandı |
| 4. Migration 3: depolama (`20260603000000_chat_storage.sql`) | ✅ yerelde doğrulandı |
| 5. Rollback dosyaları (3 adet, `supabase/rollback/`) | ✅ çalıştırılıp yeniden uygulandı |
| 6. Yerel doğrulama `supabase/verification/local_chat.py` | ✅ **374 geçti, 0 hata** |
| 7. Canlı Supabase'e uygulama + çok kullanıcılı Realtime testi | ✅ 3 migration canlıya elle uygulandı; `live_chat.py` **147/147**, 4 kullanıcı, tek makine; veriler silindi |
| 8. İstemci: saf mantık + testler (`src/features/chat/domain`, `__tests__`) | ✅ 48 test, rol matrisi SQL ile eşit |
| 9. İstemci: mock + Supabase servisleri (chat: DM + grup) | ✅ chat + topluluk (12 test geçti) |
| 10. İstemci: realtime hook'ları (`useChatRoom`, `useInboxSync`) | ✅ sohbet için; gerçek Supabase'e karşı doğrulanmadı ⬜ |
| 11. Ekranlar + rotalar + i18n (tr/en) | ✅ chat + topluluk ekranları yazıldı (keşif/benim/davetler, detay, oluştur, kanal, üyeler, yönetim, davetle katıl); hiçbiri cihazda görülmedi |
| 12. Bildirim gelen kutusu (uygulama içi) | ✅ `ChatNotificationsScreen` (push yok) |
| 13. 6 doküman + CLAUDE.md / RULES.md (bölüm I) / PROJECT_PROGRESS.md güncellemesi | ✅ (PROGRESS'te PR numarası PR açılınca eklenir) |
| 14. `npx tsc --noEmit`, `npm test` (561), `npm run i18n:check` | ✅ checkpoint 4'te yeşil (son kontrol bu tabloya yazılan commit) |
| 15. Commit + push + PR + dur | ✅ PR #15 açıldı: https://github.com/aliq0330/socialhub-mobile/pull/15 — **birleştirme yok, sahibin açık onayı beklenir; sonraki faza geçme** |

Hiçbir özellik DEVICE_TESTED değil. Hiçbir şey canlı Supabase'e uygulanmadı (migration'lar sadece yerel Postgres 16'da çalıştı).

## ✅ Yapılanlar (ayrıntı)

- ✅ **Birleşik mesaj çekirdeği:** `conversations.type in ('direct','group','channel')`. Topluluk kanalı kendi `conversations` satırına sahiptir (`community_channels.conversation_id`). Tek mesaj/ek/tepki/okundu/realtime çekirdeği.
- ✅ **Sıralama:** `messages.seq` bigint identity = sunucu sırası, sayfalama imleci ve yeniden bağlanma imleci. `list_messages(cid, before_seq, after_seq, lim)` → `{items, has_more}`. `client_id` idempotency anahtarı.
- ✅ **Okundu/iletildi:** `conversation_user_state` (last_read_seq, last_delivered_seq, unread_count, is_muted, is_pinned, archived_at). Mesaj başına makbuz tablosu YOK (bilinçli karar, dokümanda anlatılacak). `get_receipts` `user_privacy_settings.show_read_receipts` ile karşılıklı maskeler.
- ✅ **DM:** kanonik `direct_key` ("küçük uuid:büyük uuid", unique), kendine mesaj yok, engel kuralı, `allow_messages` (everyone/friends/nobody; satır yoksa 'friends').
- ✅ **Gruplar:** roller owner>admin>moderator>member, ekle/çıkar/ayrıl, rol atama, sahiplik devri, ad/foto/açıklama, kapatma, susturma, davet bağlantıları (24 bayt rastgele token, yalnızca SHA-256 özeti saklanır), kapasite varsayılan 50 / üst sınır 100, sistem mesajları.
- ✅ **Topluluklar:** public / private / invite-only, keşif, katılma (public doğrudan, private başvuru, invite-only davet), davetler (süre, maks. kullanım, iptal), kanallar (text/announcement/voice/event/media; erişim everyone/roles/admins/invited), rol matrisi `chat_role_permissions` (`-- MATRIX-BEGIN` / `-- MATRIX-END` arası), yasaklama/atma/susturma, şikayetler.
- ✅ **Mesaj özellikleri:** düzenleme (24 saat penceresi), yumuşak silme, yanıt, tepkiler (❤️ 😂 😮 😢 👏 👍 🔥), sabitleme (maks. 10), arama (tsvector + ilike), medya listesi, şikayet.
- ✅ **Realtime tasarımı:** özel Broadcast konuları `chat:<conversation uuid>` (yalnızca üyeler, yazıyor göstergesi istemciden) ve `inbox:<user uuid>` (yalnızca kendisi, DB yazar). `realtime.messages` politikaları `can_use_chat_topic(topic)` çağırır. DB tetikleyicileri `realtime.send` ile olay yayar (olaylar: message_created, message_updated, reaction, receipt, membership, conversation_updated).
- ✅ **Bildirim outbox:** `notification_events` (dedupe_key) + `push_tokens` + `register_push_token`; tercihler `user_settings.notification_preferences` (messages, groups, communities, mentions; anahtar yoksa evet).
- ✅ **Hız sınırları:** `chat_limits` (21 satır, yapılandırılabilir) + `rate_events` + `_check_rate`.
- ✅ **Depolama:** 6 özel bucket (chat-images 15MB, chat-videos 50MB [ücretsiz plan sınırı], chat-audio 25MB, chat-files 25MB, group-avatars 2MB, community-media 8MB). Yol düzeni `<conversation id>/<uploader uid>/<uuid>.<ext>`. `send_message` yol, MIME, boyut ve nesnenin varlığını doğrular.
- ✅ **Bu oturumda düzeltilen hatalar:** `report_message` içinde `message_id` belirsizliği; RLS politikalarının çağırdığı yardımcılar (`_cm_role`, `_can_access_channel`, `try_uuid`) için EXECUTE yetkisi (`is_community_member`, `can_access_channel` sarmalayıcıları eklendi, `try_uuid` authenticated'a verildi); yerel shim'e `storage.objects` yetkileri eklendi; test beklentileri düzeltildi, yer tutucu kontroller temizlendi.

## ⬜ Kalan işler (sırayla)

### A. Yerel doğrulamayı yeniden çalıştırma (her SQL değişikliğinden sonra)
```bash
# Yerel Postgres 16 (kapalıysa postgres OS kullanıcısı ile başlat): /usr/lib/postgresql/16/bin, datadir /var/tmp/pgdata_sh, port 5544, socket /tmp
# DB 't6': shim.sql, shim_realtime.sql, shim_chat.sql (ON_ERROR_STOP olmadan), Faz 2-4 migration'ları, sonra 3 yeni migration
cd supabase/verification && python3 local_chat.py [dbname]     # varsayılan t6; beklenen: "374 passed, 0 failed"
```
Çıktıyı `| grep -E "FAIL|passed|Traceback"` ile süz; `| head` ile kesme (önceki bir hatanın nedeni buydu).
Yerel DB sıfırlanmışsa: bir DB oluştur, shim'leri uygula, Faz 2–4 migration'larını sırayla uygula, sonra yeni 3 migration'ı.
- ✅ `supabase/verification/README.md` içine `local_chat.py` kurulumu ve çalıştırma girişi ekle.

### TOPLULUK İSTEMCİSİ DURUMU (checkpoint 4, ✅ tamam; `tsc` temiz, `npm test` 561 geçti)
✅ `types`, `domain/mappers.ts`, `services/` (arayüz + Supabase RPC + DEMO mock + fabrika), `hooks/communityQueries.ts`, `components/` (CommunityCard, RecommendedCommunitiesSection), `screens/` (CommunitiesScreen, CommunityScreen, CommunityCreateScreen, ChannelScreen, CommunityMembersScreen, CommunityManageScreen, JoinCommunityScreen), rotalar `app/community/*`, `ROUTES.community*`, `_layout.tsx` başlıkları, `communities/index.ts` ve `src/features/index.ts` dışa aktarımları, `allowlist.ts` girişi, i18n `communities` (iki dilde), testler (`communityDomain` 6 + `communityServices` 6).
✅ Profil sayfasına "Mesaj gönder" bölümü: `chat/components/MessageUserSection.tsx`, `PUBLIC_PROFILE_EXTENSION` genişletme noktasıyla (friends modülüne bağımlılık eklenmedi).
⬜ Bilerek yapılmayan / eksik: sahipliği devretme arayüzü (servis `transferOwnership` var, ekran yok); kanal sırasını değiştirme arayüzü (servis var); topluluğa kullanıcı davet etme arayüzü (`inviteUser` servisi var); etkinlik/Virtual Venue ekranlarından kanala bağlantı; topluluk avatar/kapak yükleme arayüzü; kanal düzenleme (yalnız oluştur/sil var).
⚠ `src/core/i18n/locales/{en,tr}/messages.ts` artık ELLE bakımlı (profile bölümü eklendi); scratchpad'deki üretici betiği yeniden çalıştırma, bölümü siler.

### B0. Bu checkpoint'te eklenenler (chat istemcisi, ✅)
`src/features/chat/`: `domain/` (permissions, messageList, reactions, mentions, typing, validation, mappers), `services/` (chatService arayüzleri; `supabase/` RPC + depolama yükleme + Realtime; `mock/` DEMO), `hooks/` (chatQueries, useChatRoom, useMediaPicker, useVoiceRecorder, useAttachmentUrls), `components/`, `screens/`, `public.ts` (ChatRoomView diğer modüller için). Rotalar `app/chat/*`. Yeni paketler: expo-document-picker, expo-clipboard, expo-audio, expo-video (`app.json` pluginleri eklendi). Sesli mesaj/video/dosya/pano Expo Go'da cihazda DOĞRULANMADI.
Sunucuda bu turda düzeltilenler: medya mesajı için `message_updated` olayı (ekler eklendikten sonra), susturma kaldırılınca bildirim üretmeme. `local_chat.py`: 376 geçti.

### B. İstemci katmanı (kalan: topluluklar) (`src/features/...`, modül sınırlarına uy: yalnızca `index.ts`/`public.ts`)
Mevcut yapıyı genişlet, yeni sekme açma: `src/features/chat/*` (mock `conversationsService`, `MessagesScreen`, `ConversationRow`), `src/features/communities/*` (mock `communitiesService`, `CommunitiesScreen`, `CommunityCard`). `app/` dosyaları tek satırlık re-export. Faz 4 oda sohbeti (`src/features/world/services/supabase/supabaseChat.ts`) ayrı kalır, dokunma.
- ✅ `domain/permissions.ts`: rol matrisinin TS aynası + parite testi (migration'daki `-- MATRIX-BEGIN/END` arasını ayrıştırır).
- ✅ Saf mantık + `node --test` testleri: mesaj durum makinesi (sending/sent/delivered/read/failed), sayfalama birleştirme/tekilleştirme, mention ayrıştırma, doğrulama, tepki toplama. Saf motorlar göreli `.ts` import kullanır, enum/parametre özelliği yok.
- ✅ Servisler (mock + supabase, `isSupabaseConfigured && supabase` deseni, mock `DEMO` etiketli): conversation, directMessage, groupChat, message, reaction, receipt, attachment, typing, community, communityMember, communityChannel, communityInvite, chatModeration, chatNotification. Var olan servisleri kopyalama. (chat için YAPILDI; topluluk bölümü aşağıda)
- ✅ Realtime hook'ları: `chat:<id>` ve `inbox:<uid>` aboneliği, yazıyor göstergesi (zaman aşımı, arka plan/bağlantı kopmasında temizlik), varlık (mevcut presence servisi), yeniden bağlanmada `after_seq` ile eksik mesajları çekme, çift abonelik yok, unmount'ta temizlik, iyimser UI geri alma + yeniden deneme.
- ⬜ Ek yükleme: yalnızca `expo-image-picker` kurulu. Belge seçici, ses kaydı/oynatma (`expo-audio`), video oynatıcı (`expo-video`), `expo-notifications` kurulu DEĞİL; kurmak için `npx expo install`. Expo Go'da doğrulanamayanı dürüstçe raporla (sesli mesaj ve push büyük ihtimalle DEVICE_TESTED olamaz).

### C. Ekranlar (hepsi `t()` ile; `src/core/i18n/locales/{en,tr}/` iki dilde; `npm run i18n:check`)
- ✅ Sohbet listesi (fotoğraf, son mesaj, saat, okunmamış, çevrimiçi nokta, susturma/sabit işareti, filtre Tümü/Okunmamış/Direkt/Gruplar, arama, yeni sohbet).
- ✅ Sohbet ekranı (balonlar, gönderen, saat, durum, yanıt önizleme, tepkiler, düzenlendi, silindi, yazıyor, emoji, ek, kamera/galeri, ses, gönder).
- ✅ Grup: oluştur, üye seçici, bilgi, üyeler, yönetici ayarları, davetler, medya galerisi, ayarlar.
- ✅ Topluluk (yazıldı, cihazda görülmedi): keşif, detay, oluştur, kanal listesi, kanal sohbeti, üyeler, rol yönetimi, davetler, başvurular, ayarlar, raporlar, kapatma.
- ⬜ Durumlar: yükleniyor/boş/hata/başarı/çevrimdışı/yeniden bağlanıyor/izin yok. Ölü buton yok. Arka ucu olmayanı DEMO/MOCK etiketle.
- 🟡 Profilden "Mesaj gönder" ✅. Arkadaş listesi satırı, etkinlik ve Virtual Venue'dan bağlantı ⬜ (yeni sohbet ekranı zaten arkadaş arayıp DM açar).
- ✅ Uygulama içi bildirim gelen kutusu (`list_notifications`, `mark_notifications_read`).

### D. Canlı doğrulama (üretim projesi; sahibe açıkça bildir)
- ✅ 3 yeni migration'ı canlıya uygula (ekleyici, idempotent, rollback'li; Faz 4 emsali). Elle uygulama: `POST https://api.supabase.com/v1/projects/pdpbrxwvgbejshnalryq/database/query` ile `Authorization: Bearer proxy-injected`. Yan etki: Supabase geçmişine kaydedilmez.
- ✅ En az 2–3 bağımsız geçici kullanıcıyla canlı betik (Realtime olayları, yazıyor, makbuzlar, yeniden bağlanma, RLS/yetki saldırı senaryoları). Mock testler gerçek Realtime testi diye raporlanmaz. Sonunda test kullanıcıları ve verileri sil. Kaç kullanıcıyla test edildiğini dürüstçe yaz.

### E. Dokümanlar ve kurallar
- ✅ `docs/PHASE-5-CHAT-COMMUNITIES.md`, `CHAT-ARCHITECTURE.md`, `MESSAGE-DATA-MODEL.md`, `COMMUNITY-ARCHITECTURE.md`, `CHAT-SECURITY-RLS.md`, `REALTIME-MESSAGING.md`.
- ✅ CLAUDE.md'ye temel mesajlaşma kuralları; RULES.md'ye kalıcı güvenlik/veri modeli/realtime kuralları; PROJECT_PROGRESS.md (faz durumu, tamamlanan/eksik modüller, migration listesi, test sonuçları, bilinen sorunlar, açık PR, sonraki faza hazırlık). PROGRESS'teki eski Faz 5 satırındaki "canlıya uygulanmadı" ifadesi de düzeltilecek.

### F. Teslim
- ✅ `npx tsc --noEmit` temiz, `npm test` yeşil (modül sınırı testi dahil), `npm run i18n:check` yeşil.
- ⬜ Commit mesajları oturum yönergesindeki atıf satırlarıyla biter. Push: `git push -u origin phase-5-chat-communities`.
- ⬜ PR başlığı: **"feat: add realtime messaging group chats and communities"**. Gövde: DM kapsamı, grup kapsamı, topluluk kapsamı, kanal sistemi, migration'lar, RLS politikaları, realtime entegrasyonu, depolama yapısı, bildirim sistemi, test sonuçları, kalan mock özellikler, bilinen sorunlar, gerçek cihaz test durumu.
- ⬜ **PR'dan sonra DUR. Sahibin açık onayı olmadan merge etme ve sonraki faza geçme.**
- ⬜ Son rapor (Türkçe): 17 soru (DM/grup/topluluk/kanal seviyesi, gerçek Realtime, kaç bağımsız kullanıcı, medya, sesli mesaj, bildirim, RLS sonuçları, migration dosyaları, kalan mock, Expo Go'da çalışmayan native özellikler, iOS/Android, bilinen hatalar, PROGRESS güncellendi mi, PR bağlantısı). Durum etiketleri ayrı ayrı: UI_ONLY, MOCK, BACKEND_CONNECTED, REALTIME_CONNECTED, MULTI_USER_TESTED, DEVICE_TESTED, PRODUCTION_READY. Sonunda yeni kalıcı kural gerekip gerekmediğini sor.

## Dürüst rapora girecek bilinen sınırlar
- Push gönderimi uygulanmadı (Edge Function yok, pg_net yok); yalnızca outbox + uygulama içi gelen kutusu.
- Sesli mesaj ve video oynatma native modül ister (`expo-audio`/`expo-video` kurulu değil).
- Medya iletme (forward) yalnızca metin için.
- Video sınırı 50 MB (ücretsiz plan).
- Üyelikten çıkarılan kullanıcının açık Realtime aboneliği yeniden bağlanana kadar sürebilir (artık risk; `membership` olayı istemciye abonelikten çıkmasını söyler).
- Duyuru bildirimi dağıtımı 1000 alıcıyla sınırlı.
- Topluluk üye sayısı (5000 üst sınır) yük testi yapılmadı.
- Faz 4 oda sohbeti bilerek ayrı sistem olarak bırakıldı.
- Hiçbir şey gerçek cihazda test edilmedi.

## Gizlilik / güvenlik hatırlatmaları
- Depoya token, parola, `service_role`, `.env` yazma. Vekil enjekte eder: `Authorization: Bearer proxy-injected`, `EXPO_TOKEN=dummy`.
- Sahibe hatırlat: Faz 2'de sohbete yapıştırılan Supabase PAT ve eski Expo token'ı iptal edilmeli.
- Eski `mcp__Supabase__*` bağlayıcısını kullanma.
- Eski migration'lara dokunma; yalnızca yeni dosya. Test geçsin diye prod verisini düzenleme, testi devre dışı bırakma.
