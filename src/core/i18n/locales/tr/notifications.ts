export default {
  types: {
    crew_invite: {
      body: '{{sender_name}} seni oyun grubuna davet etti.',
      title: 'Grup daveti',
    },
    crew_match: {
      body: 'Grubunun maçı başlıyor. Dokun ve katıl.',
      title: 'Maç hazır',
    },
    game_invite: {
      body: '{{sender_name}} seni {{room_name}} oyun odasına davet etti.',
      title: 'Oyun daveti',
    },
    event_cancelled: {
      body: '{{event_title}} iptal edildi.',
      title: 'Etkinlik iptal edildi',
    },
    event_invite_accepted: {
      body: '{{sender_name}}, {{event_title}} davetinizi kabul etti.',
      title: 'Davet kabul edildi',
    },
    event_invite_received: {
      body: '{{sender_name}} sizi {{event_title}} etkinliğine davet etti.',
      title: 'Etkinlik daveti',
    },
    event_request_accepted: {
      body: '{{event_title}} katılım isteğiniz kabul edildi, artık listedesiniz.',
      title: 'İstek kabul edildi',
    },
    event_request_received: {
      body: '{{sender_name}}, {{event_title}} etkinliğine katılmak istiyor.',
      title: 'Katılım isteği',
    },
    event_starting_soon: {
      body: '{{event_title}} {{minutes}} dakika sonra başlıyor.',
      title: 'Etkinlik yakında başlıyor',
    },
    event_updated: {
      body: '{{event_title}} etkinliğinin bilgileri değişti. Saati ve yeri kontrol edin.',
      title: 'Etkinlik güncellendi',
    },
    event_waitlist_promoted: {
      body: 'Bekleme listesinden {{event_title}} etkinliğine geçtiniz.',
      title: 'Yer açıldı',
    },
    friend_request_accepted: {
      body: '{{friend_name}} arkadaşlık isteğinizi kabul etti.',
      title: 'Arkadaşlık isteği kabul edildi',
    },
    friend_request_received: {
      body: '{{sender_name}} size arkadaşlık isteği gönderdi.',
      title: 'Arkadaşlık isteği',
    },
    gift_received: {
      body: '{{sender_name}} size bir hediye gönderdi.',
      title: 'Hediye aldınız',
    },
    mention_received: {
      body: '{{sender_name}}, {{room_name}} odasında sizden bahsetti.',
      title: 'Sizden bahsedildi',
    },
    venue_invite_received: {
      body: '{{sender_name}} sizi {{venue_name}} mekânına davet etti.',
      title: 'Mekân daveti',
    },
    pair_ask: {
      body: '{{sender_name}} profillerinizde avatarlarınızın yan yana durmasını istiyor.',
      title: 'Birlikte görünelim mi?',
    },
    pair_accepted: {
      body: '{{sender_name}} kabul etti. Avatarlarınız artık ikinizin profilinde de yan yana.',
      title: 'Artık birliktesiniz',
    },
    wedding_proposal: {
      body: '{{sender_name}} sana evlenme teklif etti!',
      title: 'Sana bir yüzük var',
    },
    wedding_accepted: {
      body: '{{sender_name}} teklifini kabul etti. Nişanlandınız!',
      title: 'Evet dedi!',
    },
    wedding_declined: {
      body: '{{sender_name}} teklifini kabul etmedi. Yüzüğün jetonu geri geldi.',
      title: 'Teklifine cevap geldi',
    },
    wedding_planned: {
      body: '{{sender_name}} nikâhınız için gün ve saat seçti.',
      title: 'Nikâh gününüz belli',
    },
    wedding_witness: {
      body: '{{sender_name}} ve {{partner}} seni nikâh şahidi seçti.',
      title: 'Şahit oldun',
    },
    wedding_invite: {
      body: '{{sender_name}} ve {{partner}} seni düğünlerine davet etti.',
      title: 'Düğün davetiyesi',
    },
    wedding_open: {
      body: '{{sender_name}} ve {{partner}} salonda, tören birazdan başlıyor.',
      title: 'Düğün başlıyor',
    },
    wedding_anniversary: {
      body: '{{sender_name}} ile evliliğinizin {{months}}. ayı kutlu olsun!',
      title: 'Yıl dönümünüz kutlu olsun',
    },
    wedding_engagement_ended: {
      body: '{{sender_name}} nişanı bozdu.',
      title: 'Nişan bitti',
    },
    wedding_ended: {
      body: '{{sender_name}} evliliğinizi bitirdi.',
      title: 'Evlilik bitti',
    },
    room_place: {
      body: '{{room_name}} odasında yer açıldı. Dokun ve gir.',
      title: 'Yer açıldı',
    },
    place_record_beaten: {
      body: '{{name}} rekorunu kırdı. Yerini geri al!',
      title: 'Rekorun kırıldı',
    },
    home_knock: {
      title: 'Kapın çalıyor',
      body: '{{sender_name}} evinin kapısında',
    },
    home_door_open: {
      title: 'Kapı açıldı',
      body: '{{friend_name}} seni evine aldı, iki saat boyunca girebilirsin',
    },
    land_expiring: {
      title: 'Yerin boşalmak üzere',
      body: 'Uzun süredir uğramadın. {{days}} gün içinde gelmezsen yerin başkasına açılır, evin sende kalır',
    },
    land_freed: {
      title: 'Haritadaki yerin boşaldı',
      body: 'Evin duruyor. Döndüğünde taşınma ücreti ödemeden yeni bir yer seçebilirsin',
    },
    building_invite: {
      title: 'Bir kat seni bekliyor',
      body: '{{sender_name}} seni {{building_name}} binasında oturmaya çağırdı',
    },
    building_ask: {
      title: 'Binanda kat isteniyor',
      body: '{{sender_name}} {{building_name}} binasında oturmak istiyor',
    },
    building_ok: {
      title: 'Kat isteğin onaylandı',
      body: '{{sender_name}} {{building_name}} binası için evet dedi, artık taşınabilirsin',
    },
    building_joined: {
      title: 'Yeni komşun var',
      body: '{{friend_name}} {{building_name}} binasına taşındı',
    },
    building_leave: {
      title: 'Binadan ayrılman istendi',
      body: '{{building_name}} sakinlerinin çoğu ayrılmanı istedi. {{days}} günün var, evin sende kalır',
    },
    building_no: {
      title: 'Kat isteğin kabul edilmedi',
      body: 'Başka bir binaya bakabilir ya da boş bir arsa seçebilirsin',
    },
    building_club: {
      title: 'Topluluğun binasından ayrılıyorsun',
      body: '{{building_name}} yalnız topluluk üyelerinin. {{days}} günün var, evin sende kalır',
    },
    building_left: {
      title: 'Topluluğun binasından ayrıldın',
      body: 'Süren doldu, evin sende. Haritada yeni bir yer seçebilirsin, taşınma ücreti geçerli',
    },
    building_manager: {
      title: 'Artık bina yöneticisisin',
      body: '{{building_name}} binasının yönetimi sana geçti',
    },
    level_up: {
      title: 'Yeni seviye',
      body: '{{level}}. seviyeye ulaştın',
    },
    followed_tag_post: {
      title: 'Takip ettiğin etiket',
      body: '{{sender_name}} #{{tag}} etiketiyle paylaştı',
    },
  },
} as const;
