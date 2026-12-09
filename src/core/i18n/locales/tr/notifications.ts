export default {
  types: {
    event_invite_received: {
      body: '{{sender_name}} sizi {{event_title}} etkinliğine davet etti.',
      title: 'Etkinlik daveti',
    },
    event_starting_soon: {
      body: '{{event_title}} {{minutes}} dakika sonra başlıyor.',
      title: 'Etkinlik yakında başlıyor',
    },
    friend_request_accepted: {
      body: '{{friend_name}} arkadaşlık isteğinizi kabul etti.',
      title: 'Arkadaşlık isteği kabul edildi',
    },
    friend_request_received: {
      body: '{{sender_name}} size arkadaşlık isteği gönderdi.',
      title: 'Arkadaşlık isteği',
    },
    mention_received: {
      body: '{{sender_name}}, {{room_name}} odasında sizden bahsetti.',
      title: 'Sizden bahsedildi',
    },
    venue_invite_received: {
      body: '{{sender_name}} sizi {{venue_name}} mekanına davet etti.',
      title: 'Mekan daveti',
    },
  },
} as const;
