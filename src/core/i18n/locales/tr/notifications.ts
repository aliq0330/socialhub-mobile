export default {
  types: {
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
      body: '{{sender_name}} sizi {{venue_name}} mekanına davet etti.',
      title: 'Mekan daveti',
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
      title: 'Arsan boşalmak üzere',
      body: 'Uzun süredir uğramadın. {{days}} gün içinde gelmezsen arsan başkasına açılır, evin sende kalır',
    },
    land_freed: {
      title: 'Arsan boşaldı',
      body: 'Evin duruyor. Döndüğünde taşınma ücreti ödemeden yeni bir arsa seçebilirsin',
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
