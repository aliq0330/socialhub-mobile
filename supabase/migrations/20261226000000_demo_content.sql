-- Demo content the owner can switch off: 16 sample accounts with avatars, posts, comments, likes, friendships, communities and events.
--
-- Apply AFTER 20261225000000_canli_design.sql. Idempotent. To undo: supabase/rollback/20261226000000_demo_content.down.sql
--
--   * Every demo account has an id that starts with de300000-0000-4000-8000- (mirror: src/core/demo). The app shows "sample account" from
--     that id (RULES.md C.4). Account ids are made by the server, so nobody can take one, and removal goes by these ids only.
--   * A demo account has no e-mail, password or identity: nobody can sign in with it. It takes no friend requests, messages or invitations.
--   * Demo accounts act only on demo content: they never like, comment on, befriend or notify a real person, and earn no coins or XP.
--   * admin_demo_status / admin_demo_load / admin_demo_remove: admins only, audited. Loading replaces what is there (fresh dates).
--   * At the end: the owner's account becomes the first platform admin (the owner's request, RULES.md N.1) and the content is loaded once.
--     A database without that account (a fresh project, the local checks) gets the functions and nothing else.

-- ---------------------------------------------------------------------------
-- Which accounts are demo accounts
-- ---------------------------------------------------------------------------
create or replace function public._demo_id(n integer) returns uuid
language sql immutable set search_path = '' as $$
  select ('de300000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid;
$$;

create or replace function public._is_demo(id uuid) returns boolean
language sql immutable set search_path = '' as $$
  select id between 'de300000-0000-4000-8000-000000000000'::uuid and 'de300000-0000-4000-8000-ffffffffffff'::uuid;
$$;

create or replace function public._demo_counts() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'accounts', (select count(*) from public.profiles p where public._is_demo(p.id)),
    'posts', (select count(*) from public.posts p where public._is_demo(p.author_id) and p.deleted_at is null),
    'comments', (select count(*) from public.post_comments c where public._is_demo(c.author_id) and c.deleted_at is null),
    'communities', (select count(*) from public.communities c where public._is_demo(c.id)),
    'events', (select count(*) from public.world_events e where public._is_demo(e.owner_id)));
$$;

-- ---------------------------------------------------------------------------
-- Removal: everything the demo accounts made, and what real people wrote under it (their comments and likes on demo posts, their
-- posts and messages in demo communities). Nothing else of a real person is touched.
-- ---------------------------------------------------------------------------
create or replace function public._demo_remove() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('demo_content', 0));
  -- notifications that would lead to something that no longer exists
  delete from public.notification_events n
   where n.params ->> 'post_id' in (select p.id::text from public.posts p where public._is_demo(p.author_id) or public._is_demo(p.community_id))
      or n.params ->> 'event_id' in (select e.id::text from public.world_events e where public._is_demo(e.owner_id))
      or n.params ->> 'community_id' in (select c.id::text from public.communities c where public._is_demo(c.id));
  delete from public.conversations c
   using public.community_channels ch where ch.conversation_id = c.id and public._is_demo(ch.community_id);
  delete from public.posts p where public._is_demo(p.author_id);
  delete from public.communities c where public._is_demo(c.id);
  delete from public.world_events e where public._is_demo(e.owner_id);
  -- the profile, settings, avatar, friendships and the rest follow the account (on delete cascade)
  delete from auth.users u where public._is_demo(u.id);
end;
$$;

-- ---------------------------------------------------------------------------
-- Loading. The texts are what the sample people "wrote" (user content, so Turkish only and not in the app's translations).
-- ---------------------------------------------------------------------------
create or replace function public._demo_load() returns void
language plpgsql security definer set search_path = '' as $$
declare
  r     record;
  uid   uuid;
  pid   uuid;
  cid   uuid;
  posts uuid[] := '{}';
  notes uuid[] := '{}';
  chan  uuid;
  at    timestamptz;
  root  uuid;
  today timestamp := date_trunc('day', now() at time zone 'Europe/Istanbul');
begin
  perform public._demo_remove();

  -- Accounts ---------------------------------------------------------------
  for r in select * from (values
    ( 1, 'ece_rota',      'Ece Yıldız',    'Sırt çantası, festival bilekliği, bir de kahve. Sıradaki rota: Kaş 🌊', 88,
      '{"schemaVersion":7,"sex":"female","animation":"Big_Heart_Gesture","top":"female_top_striped_shirt","bottom":"female_bottom_denim_shorts","shoes":"female_shoes_white_sneakers","hair":"female_hair_long_brown","faceId":"female_sweet","eyeColor":"hazel"}'),
    ( 2, 'mertcan_fps',   'Mert Can Aydın', 'Gece FPS, gündüz uyku. Takım arkadaşı arıyorum, bağıran olmasın.', 84,
      '{"schemaVersion":7,"sex":"male","animation":"Idle_12","top":"male_top_grey_hoodie","bottom":"male_bottom_black_jeans","shoes":"male_shoes_high_tops","hair":"male_hair_choppy","faceId":"male_slim"}'),
    ( 3, 'selin_dj',      'Selin Kara',    'House, disko, biraz da 90''lar Türkçe pop. Cuma geceleri kabindeyim 🎧', 81,
      '{"schemaVersion":7,"sex":"female","animation":"Cheer_with_Both_Hands_1","top":"female_top_black_crop_tee","bottom":"female_bottom_khaki_cargo","shoes":"female_shoes_purple_high_tops","hair":"female_hair_lilac_bangs","faceId":"female_fierce"}'),
    ( 4, 'kaan_101',      'Kaan Demir',    '101''de çifte giden adam. Istakamı kıskanmayın.', 77,
      '{"schemaVersion":7,"sex":"male","animation":"Sit_and_Drink","top":"male_top_navy_polo","bottom":"male_bottom_beige_chinos","shoes":"male_shoes_brown_leather_shoes","hair":"male_hair_side_fringe","faceId":"male_stubble"}'),
    ( 5, 'defne_sinema',  'Defne Arslan',  'Film kulübü kurucusu. Fragman izlemem, sonunu da söyletmem 🎬', 73,
      '{"schemaVersion":7,"sex":"female","animation":"Idle_11","top":"female_top_camel_blazer","bottom":"female_bottom_cream_trousers","shoes":"female_shoes_black_ballet_flats","hair":"female_hair_auburn_bob_bangs","faceId":"female_mature"}'),
    ( 6, 'burak_pist',    'Burak Şahin',   'Virajı içeriden al, düzlükte konuşuruz. Tur rekoru peşinde 🏁', 70,
      '{"schemaVersion":7,"sex":"male","animation":"Running","top":"male_top_utility_jacket","bottom":"male_bottom_washed_jeans","shoes":"male_shoes_black_runners","hair":"male_hair_spiky","faceId":"male_sharp"}'),
    ( 7, 'zeynep_kitap',  'Zeynep Koç',    'Ayda dört kitap, haftada iki pişmanlık. Kütüphane kokusu > parfüm.', 66,
      '{"schemaVersion":7,"sex":"female","animation":"Idle_12","top":"female_top_burgundy_cable_knit","bottom":"female_bottom_plaid_skirt","shoes":"female_shoes_mary_janes","hair":"female_hair_messy_updo","faceId":"female_round"}'),
    ( 8, 'emir_kod',      'Emir Öztürk',   'Yazılımcı. Hatayı bulmam 3 saat, düzeltmem 3 saniye sürdü.', 61,
      '{"schemaVersion":7,"sex":"male","animation":"Scheming_Hand_Rub","top":"male_top_charcoal_sweater","bottom":"male_bottom_blue_jeans","shoes":"male_shoes_slip_ons","hair":"male_hair_brown_short","faceId":"male_soft"}'),
    ( 9, 'elif_cizer',    'Elif Aksoy',    'İllüstratör. Peçeteye, fişe, masaya; bulduğum her yere çizerim ✏️', 57,
      '{"schemaVersion":7,"sex":"female","animation":"Scheming_Hand_Rub","top":"female_top_patterned_cardigan","bottom":"female_bottom_embroidered_jeans","shoes":"female_shoes_slip_ons","hair":"female_hair_side_braid","eyeColor":"brown"}'),
    (10, 'onur_mutfak',   'Onur Çelik',    'Anne tarifi, usta işi. Tuzu göz kararı atarım, sorumluluk kabul etmem 🍳', 52,
      '{"schemaVersion":7,"sex":"male","animation":"Stand_Clap_and_Sit_Down","top":"male_top_striped_shirt","bottom":"male_bottom_navy_trousers","shoes":"male_shoes_white_sneakers","hair":"male_hair_afro"}'),
    (11, 'naz_dans',      'Naz Erdem',     'Salsa, bachata ve mutfakta tek başına zeybek 💃', 48,
      '{"schemaVersion":7,"sex":"female","animation":"Step_Right_for_Exercise","top":"female_top_pink_tee","bottom":"female_bottom_polka_dot_skirt","shoes":"female_shoes_red_bow_flats","hair":"female_hair_ponytail","faceId":"female_sweet"}'),
    (12, 'tolga_gitar',   'Tolga Yalçın',  'Akustik gitar, eski plaklar. Üç akorla başladım, hâlâ dördüncüyü arıyorum 🎸', 43,
      '{"schemaVersion":7,"sex":"male","animation":"Idle_11","top":"male_top_green_cable_knit","bottom":"male_bottom_belted_jeans","shoes":"male_shoes_chelsea_boots","hair":"male_hair_layered","faceId":"male_stubble"}'),
    (13, 'asli_kosu',     'Aslı Güneş',    'Sabah 6 koşucusu. Hedef: ilk yarı maraton 🏃‍♀️', 37,
      '{"schemaVersion":7,"sex":"female","animation":"Running","top":"female_top_lilac_hoodie","bottom":"female_bottom_black_leggings","shoes":"female_shoes_black_runners","hair":"female_hair_blonde_bob","faceId":"female_fierce"}'),
    (14, 'deniz_kadraj',  'Deniz Kurt',    'Sokak fotoğrafı, altın saat, bol yürüyüş. Telefonla da olur, ışık yeter 📷', 30,
      '{"schemaVersion":7,"sex":"male","animation":"Walking","top":"male_top_white_tee","bottom":"male_bottom_khaki_cargo","shoes":"male_shoes_trail_shoes","hair":"male_hair_quiff","faceId":"male_sharp"}'),
    (15, 'ceren_quiz',    'Ceren Polat',   'Başkentleri say de, sayayım. Bilgi yarışmasında rakip beğenmem 🧠', 22,
      '{"schemaVersion":7,"sex":"female","animation":"Big_Heart_Gesture","top":"female_top_white_blouse","bottom":"female_bottom_black_pencil_skirt","shoes":"female_shoes_brown_monk_straps","hair":"female_hair_wavy_ombre","eyeColor":"amber"}'),
    (16, 'yusuf_tribun',  'Yusuf Acar',    'Maç günü telefonum kapalı. Halı sahada sağ bek, evde teknik direktör ⚽', 14,
      '{"schemaVersion":7,"sex":"male","animation":"Cheer_with_Both_Hands_1","top":"male_top_blue_shirt","bottom":"male_bottom_khaki_shorts","shoes":"male_shoes_white_sneakers","hair":"male_hair_black_crop","faceId":"male_soft"}')
  ) as v(n, username, shown, bio, days, avatar) loop
    uid := public._demo_id(r.n);
    at := now() - make_interval(days => r.days, hours => r.n);
    -- the sign-up trigger makes the profile and the settings rows; a taken username becomes a generated one
    insert into auth.users (id, raw_user_meta_data) values (uid, jsonb_build_object('username', r.username, 'display_name', r.shown, 'demo', true));
    update public.profiles set bio = r.bio, created_at = at where id = uid;
    update public.user_settings set language = 'tr' where user_id = uid;
    update public.user_privacy_settings
       set profile_visibility = 'public', show_online_status = false, allow_friend_requests = false, allow_messages = 'nobody', allow_invites = 'nobody', show_location = false
     where user_id = uid;
    insert into public.avatars (user_id, character_type, body_model_id, creator_config)
    values (uid, 'creator3d', 'creator3d.' || (r.avatar::jsonb ->> 'sex'), r.avatar::jsonb);
  end loop;
  -- What Supabase Auth expects of a row it lists (its reader fails on null tokens). The local checks have a smaller table.
  if exists (select 1 from information_schema.columns where table_schema = 'auth' and table_name = 'users' and column_name = 'confirmation_token') then
    execute $q$
      update auth.users u
         set instance_id = '00000000-0000-0000-0000-000000000000', aud = 'authenticated', role = 'authenticated',
             raw_app_meta_data = '{"provider":"demo","providers":[]}'::jsonb, encrypted_password = '',
             confirmation_token = '', recovery_token = '', email_change_token_new = '', email_change = '',
             created_at = p.created_at, updated_at = p.created_at
        from public.profiles p where p.id = u.id and public._is_demo(u.id)
    $q$;
  end if;

  -- Friendships among themselves: accepted from the start, so nobody is notified ---------------------
  insert into public.friendships (requester_id, addressee_id, status, created_at, responded_at)
  select public._demo_id(a), public._demo_id(b), 'accepted', now() - interval '12 days', now() - interval '11 days'
    from generate_series(1, 16) a join generate_series(1, 16) b on b > a
   where (a * 7 + b * 5) % 3 <> 0;

  -- Communities --------------------------------------------------------------
  for r in select * from (values
    (101, 'Oyun Gecesi',      'ornek-oyun-gecesi',      'gaming',   2, 45, 'Akşam 9''dan sonra kim varsa oynarız: FPS, okey, bilgi yarışması. Yeni gelen de oynar, kimse kenarda kalmaz.', 'Rakibe saygı. Hile yok. Kaybeden çay ısmarlar.'),
    (102, 'Plak & Kulaklık',  'ornek-plak-kulaklik',    'music',    3, 41, 'Dinlediğin parçayı bırak, hikâyesini de anlat. Tür ayrımı yok, "bu da müzik mi" demek yasak.', 'Bağlantı atarken bir cümle yorum ekle.'),
    (103, 'Perde Arası',      'ornek-perde-arasi',      'art',      5, 38, 'Haftada bir film seçer, birlikte izler, sonra didik didik konuşuruz.', 'Spoiler verirken baştan uyar.'),
    (104, 'Sabah Koşusu',     'ornek-sabah-kosusu',     'sports',  13, 29, 'Koşan, yürüyen, "yarın başlıyorum" diyen herkes. Tempo değil, süreklilik.', 'Kimsenin temposuyla dalga geçilmez.'),
    (105, 'Çizim Köşesi',     'ornek-cizim-kosesi',     'creators', 9, 24, 'Her hafta bir konu, herkesten bir çizim. Çöp adam da kabul.', 'Eleştiri isteyene eleştiri, istemeyene kalp.')
  ) as v(n, name, slug, category, owner, days, about, rules) loop
    cid := public._demo_id(r.n);
    insert into public.communities (id, name, slug, description, category, visibility, discoverable, owner_id, rules, created_at)
    values (cid, r.name, r.slug, r.about, r.category, 'public', true, public._demo_id(r.owner), r.rules, now() - make_interval(days => r.days));
    insert into public.community_members (community_id, user_id, role, joined_at)
    select cid, public._demo_id(u), case when u = r.owner then 'owner' when u = 1 + (r.owner + 6) % 16 then 'moderator' else 'member' end,
           now() - make_interval(days => greatest(1, r.days - u))
      from generate_series(1, 16) u where u in (r.owner, 1 + (r.owner + 6) % 16) or (u * 5 + r.n * 3) % 7 < 4;
    perform public._recount_community(cid);
    perform public._make_channel(cid, 'general', null, 'text', 'everyone', '{}', 'everyone', public._demo_id(r.owner));
    perform public._make_channel(cid, 'announcements', null, 'announcement', 'everyone', '{}', 'moderators', public._demo_id(r.owner));
  end loop;

  for r in select * from (values
    (101, 'announcements',  2, 2900, 'Bu haftanın programı: okey masası, bilgi yarışması, sonra serbest. Gelen yazsın.'),
    (101, 'general',        4, 1500, 'Okey masasında bir kişi eksiğiz.'),
    (101, 'general',       15, 1488, 'Ben gelirim ama çift açmayı daha yeni öğrendim, baştan söyleyeyim.'),
    (101, 'general',        4, 1480, 'Sorun değil, ilk el alıştırma sayılır.'),
    (101, 'general',        2,  190, 'Yarışmada tarih sorusu çıkarsa ben yokum.'),
    (101, 'general',       15,  184, 'Ben tam da tarih için geliyorum 😄'),
    (102, 'announcements',  3, 4100, 'Haftanın teması: ilk ezberlediğin şarkı. Hepsini tek listede çalacağım.'),
    (102, 'general',       12, 2300, 'Benimki "Gülpembe". Gitarı elime aldırtan şarkı.'),
    (102, 'general',       11, 2275, 'Benimki reklam müziğiydi, söylemeye utanıyorum.'),
    (102, 'general',        3, 2260, 'Reklam müziği de listeye girer, yasak yok.'),
    (102, 'general',       12,  320, 'Akort uygulaması öneren var mı? Kulağım artık bana güvenmiyor.'),
    (103, 'announcements',  5, 3400, 'Oylama bitti: bu hafta eski bir polisiye izliyoruz. Yer: sinema salonu, saati etkinliklerde.'),
    (103, 'general',        7, 2000, 'Kitabını okumuştum, filmde neyi değiştirdiklerini merak ediyorum.'),
    (103, 'general',        5, 1985, 'Sonunu söylersen kulüpten atılırsın 😅'),
    (103, 'general',        9,  640, 'Afişini çizmeye başladım, pazara yetişir.'),
    (104, 'announcements', 13, 3600, 'Bu hafta 5 km hafif tempo. Yürüyerek gelen de tamamlamış sayılır.'),
    (104, 'general',       14, 1300, 'Ben kamerayla gelirim, koşarken netlik sözü veremem.'),
    (104, 'general',       16, 1290, 'Halı saha dizimi bitirdi, bu hafta yürüyüş ekibindeyim.'),
    (104, 'general',       13,  400, 'Bugün yağmurda 6 km. Ayakkabılar hâlâ kurumadı ama değdi.'),
    (105, 'announcements',  9, 3000, 'Haftanın konusu: "pencereden görünen". Hafta bitene kadar süre var.'),
    (105, 'general',        8, 1700, 'Benim penceremden otopark görünüyor. Çizdim, arabalar ekmek kutusuna benzedi.'),
    (105, 'general',        9, 1690, 'Ekmek kutusu arabalar akımı başlasın, çok ciddiyim.'),
    (105, 'general',        1,  520, 'Ben yolculukta çizdim, çizgiler otobüsün suçu.')
  ) as v(com, channel, who, minutes, body) loop
    select ch.conversation_id into chan from public.community_channels ch where ch.community_id = public._demo_id(r.com) and ch.name = r.channel;
    insert into public.messages (conversation_id, sender_id, type, content, created_at)
    values (chan, public._demo_id(r.who), 'text', r.body, now() - make_interval(mins => r.minutes));
  end loop;

  -- Posts: author, hours ago, venue, community, likes, text --------------------------------------------
  for r in select * from (values
    ( 1,  1,   2, 'beach',         null, 11, 'Bavulu üç kere topladım, üç kere boşalttım. Yaz planı yapmak yazdan daha yorucu. Sahil mi, dağ mı? #gezi #tatil'),
    ( 2,  4,   4, 'game-arcade',   null,  9, 'Elimde iki joker vardı, yine de son taşı bekledim. Kazanmak değil mesele, masayı izlemek. (Kaybettim.) #okey #101'),
    ( 3,  3,   6, 'nightclub',     null, 13, 'Gecenin listesi hazır: ilk yarım saat ısınma, sonra kimse oturmuyor. İstek parçaları yorumlara bırakın 🎧 #müzik #dans'),
    ( 4, 10,   9, 'restaurant',    null, 12, 'Kuru fasulyenin sırrı sabır. Bir de akşamdan ıslatmayı unutmamak, o da bugün bende yoktu. #yemek #tarif'),
    ( 5, 13,  12, 'park',          null, 10, 'Bugün 8 km. İlk 2 km "neden yapıyorum bunu", son 2 km "yarın yine gelelim". #koşu #sabah'),
    ( 6, 15,  15, null,            null,  8, 'Günün sorusu: Türkiye''nin en uzun kıyısı hangi denizde? Aramadan yazın, bakan belli oluyor 👀 #bilgi #quiz'),
    ( 7,  8,  19, 'cafe',          null, 14, 'Üç saat hata aradım. Sorun, "kapalı" yazan yeri "açık" sanmammış. Kahve ikinci bardakta. #yazılım'),
    ( 8,  5,  23, 'cinema-hall',   null,  9, 'Filmden çıkınca hemen konuşanlar ve yarım saat susanlar diye ikiye ayrılıyoruz. Ben susanlardanım. #film #sinema'),
    ( 9, 16,  27, 'stadium',       null,  7, 'Halı sahada 90 dakika sağ bek oynadım. Bugün merdiven inemiyorum. Yaş 26, dizler 62. #futbol #halısaha'),
    (10,  9,  30, null,            null, 12, 'Bugün metroda karşımdaki amcayı çizdim. Fark etti, durdu, poz verdi. Günüm güzelleşti ✏️ #çizim #eskiz'),
    (11,  2,  33, 'game-arcade',   null,  6, 'Son turda 1''e 3 kaldım, nefesimi tuttum, ışığı ben kapattım. Kalbim hâlâ normale dönmedi. #oyun #fps'),
    (12,  7,  38, 'cafe',          null, 10, 'Kitabın son 30 sayfasını bilerek yavaş okuyorum. Bitince ne yapacağımı bilmiyorum çünkü. #kitap #okuma'),
    (13, 14,  42, 'park',          null, 11, 'Akşam ışığı 20 dakika sürüyor. 18 dakikasını yer aramakla geçirdim. #fotoğraf #altınsaat'),
    (14, 12,  46, 'concert-arena', null,  9, 'Komşu kapıyı çaldı. Şikâyet edecek sandım, "şu parçayı bir daha çalsana" dedi. #gitar #müzik'),
    (15, 11,  50, 'nightclub',     null, 12, 'Dans dersinin ilk kuralı: ayağına bakma. İkinci kuralı: basılan ayağın sahibinden özür dile. #dans #salsa'),
    (16,  6,  54, 'stadium',       null,  8, 'Aynı virajı 40 tur döndüm. 41. turda anladım: fren noktası değil, sabır noktasıymış. #yarış #turrekoru'),
    (17,  1,  60, 'hotel-lobby',   null,  7, 'Yolda tanıştığım bir teyze bana ev yapımı reçel verdi. Rota planına "teyzeler" diye bir madde ekliyorum. #gezi'),
    (18,  4,  66, null,             101, 10, 'Okey masası: iki kişi hazır, iki yer boş. Çay benden, taş dizme yardımı yok. #okey #oyungecesi'),
    (19,  5,  71, null,             103,  9, 'Bu haftaki film için tek kural: telefonlar sessizde, yorumlar sonda. Patlamış mısır serbest. #film'),
    (20,  3,  76, null,             102, 11, 'Bir şarkıyı sevmeniz için kaç kere dinlemeniz gerekiyor? Bende rekor 1, en uzunu 14. #müzik'),
    (21, 10,  82, 'home',          null, 13, 'Menemen soğanlı mı soğansız mı? Kavga çıkmasın, sadece oy verin. (Doğru cevap belli.) #yemek #menemen'),
    (22, 13,  88, null,             104,  8, 'Koşuya başlamak isteyenlere: ilk hafta 1 dakika koş, 2 dakika yürü. Gururu evde bırak, su al. #koşu #başlangıç'),
    (23, 15,  94, 'courtroom',     null,  7, 'Yarışmada "emin misin" diye sorulunca cevabını değiştirenler, burada mısınız? Ben hep değiştiriyorum, hep pişmanım. #quiz'),
    (24,  8, 100, 'home',          null,  9, 'Evde küçük proje: ışıkları telefondan açıyorum. Kalkıp düğmeye basmak 3 saniyeydi, bu 6 saat sürdü. #yazılım #evprojesi'),
    (25,  9, 107, null,             105, 10, 'Haftanın çizim konusu: "pencereden görünen". Manzaran duvarsa duvarı çiz, duvarın da karakteri var. #çizim'),
    (26, 14, 113, 'beach',         null, 12, 'Sabah 6''da sahilde kimse yok sanıyordum. Üç balıkçı, bir köpek, bir de ben. En iyi kareyi köpek verdi. #fotoğraf #sahil'),
    (27, 16, 120, 'stadium',       null,  6, 'Maç izlerken üç kez "bu sefer son" dedim. Haftaya yine buradayım. #futbol'),
    (28, 11, 127, 'wedding-registry-office', null, 9, 'Kuzenimin düğününde pistte ilk ben, son ben. Topuklular çantada. #dans #düğün'),
    (29,  7, 134, 'cafe',          null,  8, 'Kitapçıda "sadece bakacağım" dedim. Dört kitap ve bir ayraçla çıktım. Ayraç hediyeydi, sayılmaz. #kitap'),
    (30,  2, 141, null,            null,  7, 'Oyunda takım arkadaşım 11 yaşında çıktı, taktiği benden iyiydi. Emekliliğimi düşünüyorum. #oyun'),
    (31, 12, 149, 'cafe',          null, 10, 'Eski plakçıdan ucuza bir plak aldım, içinden 1987 tarihli bir not çıktı: "Bunu yağmurda dinle." Yağmur bekliyorum. #plak #müzik'),
    (32,  6, 156, 'game-arcade',   null,  6, 'Direksiyon hassasiyetini bir tık düşürdüm, hayatım değişti. Küçük ayar, büyük huzur. #yarış'),
    (33, 10, 164, 'restaurant',    null, 11, 'İlk kez baklava açtım. 40 kat dediler, ben 11''de saydım bıraktım. Tadı yine de yerinde. #yemek #baklava'),
    (34,  1, 173, 'festival',      null, 13, 'Festival çantası listesi: su, yedek çorap, kulak tıkacı, güneş kremi, bir de kaybolunca buluşma noktası. #festival #gezi'),
    (35,  5, 182, 'cinema-hall',   null,  8, 'Siyah beyaz bir film izledim, rüyamı da siyah beyaz gördüm. #sinema'),
    (36, 15, 190, null,             101,  7, 'Hafıza oyununda 8 çift açık gidiyordum, sonra telefon çaldı. Hepsi silindi. Arayan bankaydı. #hafıza #oyungecesi'),
    (37, 13, 199, 'park',          null,  9, 'Yarı maraton planım: 12 hafta, haftada 4 koşu. Buzdolabına astım, kaçış yok. #koşu #hedef'),
    (38,  9, 208, 'shopping-mall', null,  8, 'AVM''de bir çocuk çizimime bakıp "bu kedi mi" dedi. Köpekti. Artık kedi. #çizim'),
    (39,  3, 217, 'nightclub',     null, 10, 'Kabinde en sevdiğim an: iki parçanın üst üste bindiği o 16 vuruş. Kimse fark etmezse doğru yapmışım demektir. #müzik #dj'),
    (40, 14, 228, null,             105,  9, 'Fotoğrafını çizip çizimini fotoğraflamak: bu hafta Elif''le bunu deniyoruz. Sonuç garip, süreç güzel. #fotoğraf #çizim')
  ) as v(n, who, hours, venue, com, likes, body) loop
    pid := gen_random_uuid();
    posts[r.n] := pid;
    at := now() - make_interval(hours => r.hours, mins => (r.n * 17) % 50);
    -- first for friends only: the hashtag trigger then tells no real follower of a tag; made visible right after
    insert into public.posts (id, author_id, body, visibility, community_id, venue_id, created_at)
    values (pid, public._demo_id(r.who), r.body, case when r.com is null then 'friends' else 'community' end,
            case when r.com is not null then public._demo_id(r.com) end, r.venue, at);
    perform public._sync_post_tags(pid, r.body);
    update public.post_hashtags set created_at = at where post_id = pid;
    if r.com is null then update public.posts set visibility = 'public' where id = pid; end if;
    insert into public.post_likes (post_id, user_id, created_at)
    select pid, public._demo_id(u), least(now(), at + make_interval(mins => 3 + u * 5))
      from generate_series(1, 16) u where u <> r.who order by md5(r.n || ':' || u) limit r.likes;
  end loop;

  -- Comments: number, post, author, minutes after the post, the comment it answers, likes, text ----------
  for r in select * from (values
    (  1,  1, 14,  12, null, 4, 'Sahil. Dağda ışık güzel ama bavul taşımak zor.'),
    (  2,  1, 13,  21, null, 2, 'Dağ! Sabah koşusu için patika lazım.'),
    (  3,  1,  1,  26,    2, 3, 'Koşu ayakkabısı da mı girecek bavula, bitti bu iş 😂'),
    (  4,  1, 10,  40, null, 1, 'Nereye gidersen git, orada ne yendiğini yaz yeter.'),
    (  5,  2,  2,  10, null, 5, 'Jokerle bekleyen adam, saygı duydum.'),
    (  6,  2, 15,  18, null, 2, 'İki jokerle kaybetmek de ayrı yetenek.'),
    (  7,  2,  4,  25,    6, 6, 'Yetenek demeyelim, istikrar diyelim.'),
    (  8,  3, 11,  15, null, 4, 'Biraz latin de koyarsan pistten inmem.'),
    (  9,  3,  3,  22,    8, 3, 'İkinci yarı sana ayrıldı 💃'),
    ( 10,  3, 12,  48, null, 2, '90''lar bölümü var mı? Ona göre geleceğim.'),
    ( 11,  3,  1,  63, null, 1, 'Kapanışta yavaş bir şey çal da eve sakin gidelim.'),
    ( 12,  4,  7,  14, null, 3, 'Islatmayı unutunca karbonat işe yarıyor diyorlar.'),
    ( 13,  4, 10,  30,   12, 2, 'Denedim. Fasulye yumuşadı, ben sertleştim.'),
    ( 14,  4, 16,  52, null, 4, 'Yanına pilav ve turşu yazmamışsın, eksik tarif.'),
    ( 15,  5,  1,  20, null, 2, 'Benimki ilk 200 metrede "neden" oluyor.'),
    ( 16,  5, 13,  33,   15, 3, 'Orada başlıyor zaten, devam 😄'),
    ( 17,  5, 16,  70, null, 1, 'Dizlerim bu gönderiyi okuyunca ağrıdı.'),
    ( 18,  6,  8,   9, null, 2, 'Karadeniz desem?'),
    ( 19,  6,  4,  13, null, 3, 'Ege. Girinti çıkıntı hepsi sayılıyorsa Ege.'),
    ( 20,  6, 15,  45,   19, 5, 'Doğru! Girinti çıkıntı ipucuydu zaten 👏'),
    ( 21,  7,  2,  11, null, 6, 'Bilgisayarı kapatıp açtın mı?'),
    ( 22,  7,  8,  17,   21, 4, 'Bunu söyleyeni engelliyorum 😂'),
    ( 23,  7,  9,  38, null, 3, 'Bu hatanın karikatürünü çizmek istiyorum, izin var mı?'),
    ( 24,  7,  8,  44,   23, 2, 'Beni yakışıklı çizersen var.'),
    ( 25,  8,  7,  25, null, 4, 'Susanlar +1. Eve kadar tek kelime etmem.'),
    ( 26,  8, 14,  41, null, 1, 'Ben jenerik bitmeden kalkamayanlardanım.'),
    ( 27,  9, 13,  16, null, 5, 'Isınma yaptın mı? Yapmadın. Belli.'),
    ( 28,  9, 16,  24,   27, 4, 'Isınma maçın ilk 45 dakikasıydı.'),
    ( 29, 10,  7,  19, null, 3, 'Poz vermesi çok tatlı. Çizimi ona verdin mi?'),
    ( 30, 10,  9,  28,   29, 7, 'Verdim, katlayıp cüzdanına koydu 🥹'),
    ( 31, 10, 14,  55, null, 2, 'Keşke o anın fotoğrafı da olsaydı.'),
    ( 32, 11,  6,  20, null, 2, 'Nefesini tutunca elin titremiyor, bilimsel.'),
    ( 33, 11, 15,  47, null, 1, 'Ben izlerken bile nefesimi tuttum.'),
    ( 34, 12,  5,  23, null, 4, 'Filmini izlemeden önce bitir ama!'),
    ( 35, 12, 12,  60, null, 2, 'Son sayfayı okuyup kapağı bir süre kapatamamak...'),
    ( 36, 13,  9,  15, null, 3, 'Kalan 2 dakika yetmiş ama belli.'),
    ( 37, 13,  1,  37, null, 1, 'Yer önerisi isterim, haftaya oralardayım.'),
    ( 38, 14,  3,  18, null, 5, 'En güzel konser davetiyesi bu.'),
    ( 39, 14, 11,  50, null, 2, 'Hangi parçaydı? Önemli.'),
    ( 40, 14, 12,  58,   39, 4, 'Söylemem, komşu hakkı var 😄'),
    ( 41, 15, 10,  21, null, 3, 'Özür dilemekten dans edemiyorum.'),
    ( 42, 15, 11,  35,   41, 2, 'Demek ki ikinci kuralda ustasın!'),
    ( 43, 16,  2,  26, null, 2, 'Sabır noktası... bunu nişan alırken de kullanacağım.'),
    ( 44, 17, 10,  31, null, 6, 'Reçel ne reçeliydi? Asıl bilgi eksik.'),
    ( 45, 17,  1,  46,   44, 3, 'İncir! Kavanoz iki günde bitti.'),
    ( 46, 18, 15,  12, null, 2, 'Bir yer benim. Taş dizmeyi videodan çalıştım.'),
    ( 47, 18, 16,  29, null, 1, 'Maç yoksa ben de varım.'),
    ( 48, 18,  4,  36,   47, 2, 'O gün maç yok, baktım. Kaçışın yok.'),
    ( 49, 19,  7,  17, null, 3, 'Mısır sesine de kural gelsin lütfen.'),
    ( 50, 19,  5,  27,   49, 4, 'Yavaş çiğneme zorunluluğu getiriyorum.'),
    ( 51, 20, 12,  22, null, 3, 'Bazıları 10 yıl sonra ilk kez sevilebiliyor.'),
    ( 52, 20,  8,  59, null, 1, 'Odaklanırken aynı şarkıyı 50 kere dinledim, hâlâ adını bilmiyorum.'),
    ( 53, 21, 16,   6, null, 5, 'Soğanlı. Konu kapanmıştır.'),
    ( 54, 21,  1,   9, null, 4, 'Soğansız. Konu yeniden açılmıştır.'),
    ( 55, 21, 10,  14,   54, 6, 'Bu gönderiyi yaparken sonuçlarını bilmiyordum.'),
    ( 56, 21,  4,  33, null, 2, 'Ben ekmeği nereye banacağımı biliyorum, gerisi teferruat.'),
    ( 57, 22,  9,  24, null, 3, 'Gururu evde bırakıp geldim, 1 dakika bile uzunmuş.'),
    ( 58, 22, 13,  39,   57, 4, 'İlk dakika en uzunu. Yarın kısalıyor 💪'),
    ( 59, 23,  4,  28, null, 2, 'Ben emin olduğumda da yanlış biliyorum, sorun yok.'),
    ( 60, 24, 12,  19, null, 3, 'İnternet gidince karanlıkta mı kalıyorsun?'),
    ( 61, 24,  8,  30,   60, 5, 'O soruyu dün gece ben de sordum. Evet.'),
    ( 62, 25, 14,  44, null, 2, 'Duvarın karakteri... hafta sonu bunu düşüneceğim.'),
    ( 63, 26, 13,  16, null, 4, 'O saatte ben de oradayım, köpeğin adı Fıstık!'),
    ( 64, 26, 14,  29,   63, 6, 'Sonunda modelimin adını öğrendim 🐕'),
    ( 65, 27,  6,  35, null, 1, 'Haftaya görüşürüz o zaman.'),
    ( 66, 28,  3,  23, null, 3, 'Topukluyu ilk çıkaran haklıdır.'),
    ( 67, 29,  5,  27, null, 2, 'Ayraç için aldığın kitaplar yani.'),
    ( 68, 29,  7,  40,   67, 3, 'Bunu böyle söyleyince kötü duyuluyor.'),
    ( 69, 30,  6,  32, null, 4, 'Emeklilikte yarışa beklerim.'),
    ( 70, 31,  3,  25, null, 5, 'Bu notu yazan kişiyi bulmamız lazım.'),
    ( 71, 31,  7,  49, null, 4, 'Bundan roman çıkar.'),
    ( 72, 32, 16,  36, null, 1, 'Benim hayatta da öyle bir ayar arıyorum.'),
    ( 73, 33, 11,  20, null, 3, '11 kat baklava, 11 on numara 👏'),
    ( 74, 33, 16,  42, null, 2, 'Tadım için adresimi gönderiyorum.'),
    ( 75, 34,  3,  18, null, 4, 'Kulak tıkacı yazan ilk kişi, tebrikler. En önemlisi o.'),
    ( 76, 34, 11,  31, null, 2, 'Yedek çorap hayat kurtarır, tecrübe konuşuyor.'),
    ( 77, 35,  9,  45, null, 2, 'Rüyanı anlat, renksiz çizeyim.'),
    ( 78, 36,  2,  22, null, 3, 'Banka da hafızanı test etmiş.'),
    ( 79, 37, 16,  26, null, 2, 'Buzdolabına asınca her açışta suçluluk, zekice.'),
    ( 80, 37, 10,  53, null, 3, 'Yarış öncesi makarnan benden.'),
    ( 81, 38, 14,  19, null, 5, 'Sanat, izleyicinin gözündedir. Kedi yani.'),
    ( 82, 39, 12,  34, null, 3, 'Ben fark ettim ama söylemedim, mesleki saygı.'),
    ( 83, 40,  9,  21, null, 4, 'Üçüncü turda ikimiz de orijinali unuttuk 😂')
  ) as v(n, post, who, minutes, answers, likes, body) loop
    cid := gen_random_uuid();
    notes[r.n] := cid;
    pid := posts[r.post];
    select least(p.created_at + make_interval(mins => r.minutes), now() - interval '1 minute') into at from public.posts p where p.id = pid;
    root := case when r.answers is null then null else coalesce((select c.parent_id from public.post_comments c where c.id = notes[r.answers]), notes[r.answers]) end;
    insert into public.post_comments (id, post_id, parent_id, author_id, reply_to_user_id, body, created_at)
    values (cid, pid, root, public._demo_id(r.who), (select c.author_id from public.post_comments c where c.id = notes[r.answers]), r.body, at);
    insert into public.comment_likes (comment_id, user_id, created_at)
    select cid, public._demo_id(u), least(now(), at + make_interval(mins => u * 4))
      from generate_series(1, 16) u where u <> r.who order by md5('c' || r.n || ':' || u) limit r.likes;
  end loop;

  -- The counters are what is really there
  update public.post_comments c
     set like_count = (select count(*) from public.comment_likes l where l.comment_id = c.id),
         reply_count = (select count(*) from public.post_comments x where x.parent_id = c.id)
   where public._is_demo(c.author_id);
  update public.posts p
     set like_count = (select count(*) from public.post_likes l where l.post_id = p.id),
         comment_count = (select count(*) from public.post_comments c where c.post_id = p.id and c.deleted_at is null)
   where public._is_demo(p.author_id);

  -- Events: evenings of the coming weeks, Istanbul time -------------------------------------------------
  for r in select * from (values
    ( 3, 'Kulüp Gecesi: Işıklar Kapanıyor', 'İlk yarım saat ısınma, sonra kimse oturmuyor. İstek parçaları gelince sıraya yazılır.', 'party', 'dj_party', 'nightclub', 2, 22, 3, 120, 102, array['müzik','dans'], 11),
    ( 4, 'Okey Masası: Haftalık Buluşma', '101 ve klasik okey. Bilen oynar, bilmeyen izler, sonra o da oynar.', 'tournament', 'gaming', 'game-arcade', 4, 21, 3, 32, 101, array['okey','oyun'], 8),
    ( 5, 'Film Kulübü: Eski Bir Polisiye', 'Birlikte izliyoruz, bitince konuşuyoruz. Katili tahmin eden haftanın filmini seçer.', 'movie', 'movie_night', 'cinema-hall', 5, 21, 3, 60, 103, array['film','sinema'], 10),
    (12, 'Akustik Akşam: Üç Akor Yeter', 'Bir gitar, birkaç şarkı, bol sohbet. Söylemek isteyene yer var.', 'concert', 'concert', 'concert-arena', 7, 20, 2, 100, 102, array['akustik','müzik'], 12),
    (15, 'Büyük Bilgi Yarışması', 'Altı tur, her turda farklı konu. Telefona bakan bir sonraki turu izleyici olarak geçirir.', 'tournament', 'gaming', 'courtroom', 9, 20, 2, 40, 101, array['quiz','bilgi'], 9),
    ( 9, 'Çizim Buluşması: Pencereden Görünen', 'Bir saat çiziyoruz, yarım saat gösteriyoruz. Malzeme serbest, çöp adam da kabul.', 'community', 'education', 'cafe', 11, 19, 2, 25, 105, array['çizim'], 7),
    (13, 'Koşu Sohbeti: Koşuya Nasıl Başlanır?', 'Program, ayakkabı, sakatlanmamak. Hiç koşmamış olanlar için.', 'community', 'sports', 'park', 13, 11, 2, 50, 104, array['koşu','spor'], 6),
    ( 1, 'Gün Batımı Festivali', 'Sahnede müzik, kenarda yemek, ortada biz. Buluşma noktası: girişin sağı.', 'concert', 'special', 'festival', 18, 18, 6, 200, null, array['festival','müzik'], 14)
  ) as v(who, title, about, kind, category, venue, days, hour, hours, seats, com, tags, going) loop
    at := (today + make_interval(days => r.days, hours => r.hour)) at time zone 'Europe/Istanbul';
    insert into public.world_events (owner_id, title, description, event_type, category, venue_id, starts_at, ends_at, timezone, max_participants, access, status, community_id, tags)
    values (public._demo_id(r.who), r.title, r.about, r.kind, r.category, r.venue, at, at + make_interval(hours => r.hours), 'Europe/Istanbul', r.seats, 'public', 'scheduled',
            case when r.com is not null then public._demo_id(r.com) end, r.tags)
    returning id into pid;
    insert into public.world_event_participants (event_id, user_id, status)
    select pid, public._demo_id(u), 'going' from generate_series(1, 16) u order by (u <> r.who), md5(r.title || u) limit r.going;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- What the admin panel calls
-- ---------------------------------------------------------------------------
create or replace function public.admin_demo_status() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if public._staff_gate('admin') is null then return public._deny('admin_demo_status', 'admin'); end if;
  return public._demo_counts();
end;
$$;

create or replace function public.admin_demo_load() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); n jsonb;
begin
  if public._staff_gate('admin') is null then return public._deny('admin_demo_load', 'admin'); end if;
  perform public._demo_load();
  n := public._demo_counts();
  perform public._audit(me, 'demo_load', 'system', null, n);
  return n;
end;
$$;

create or replace function public.admin_demo_remove() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); n jsonb;
begin
  if public._staff_gate('admin') is null then return public._deny('admin_demo_remove', 'admin'); end if;
  n := public._demo_counts();
  perform public._demo_remove();
  perform public._audit(me, 'demo_remove', 'system', null, n);
  return public._demo_counts();
end;
$$;

revoke execute on function public._demo_id(integer), public._is_demo(uuid), public._demo_counts(), public._demo_remove(), public._demo_load()
  from public, anon, authenticated;
revoke execute on function public.admin_demo_status(), public.admin_demo_load(), public.admin_demo_remove() from public, anon;
grant execute on function public.admin_demo_status(), public.admin_demo_load(), public.admin_demo_remove() to authenticated;

-- ---------------------------------------------------------------------------
-- Once, on the owner's project: the first admin, and the content. A failure to load is reported and does not stop the release
-- (the admin can load it from the panel).
-- ---------------------------------------------------------------------------
do $$
declare owner uuid := (select p.id from public.profiles p where p.username = 'aliq03');
begin
  if owner is null then
    raise notice 'demo content: the owner account is not in this database, nothing was loaded';
    return;
  end if;
  if public._staff_role(owner) is distinct from 'admin' then
    insert into public.platform_staff (user_id, role) values (owner, 'admin')
    on conflict (user_id) do update set role = 'admin', updated_at = now();
    perform public._audit(null, 'staff_role', 'user', owner::text, jsonb_build_object('to', 'admin', 'by', 'migration'));
  end if;
  raise notice 'demo content: owner is admin = %', public._staff_role(owner) = 'admin';
  begin
    perform public._demo_load();
    raise notice 'demo content: loaded %', public._demo_counts();
  exception when others then
    raise warning 'demo content: could not be loaded: % (%)', sqlerrm, sqlstate;
  end;
end $$;
