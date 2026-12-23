export default {
  types: {
    game_invite: {
      body: '{{sender_name}} invited you to the game room {{room_name}}.',
      title: 'Game invitation',
    },
    event_cancelled: {
      body: '{{event_title}} was cancelled.',
      title: 'Event cancelled',
    },
    event_invite_accepted: {
      body: '{{sender_name}} accepted your invitation to {{event_title}}.',
      title: 'Invitation accepted',
    },
    event_invite_received: {
      body: '{{sender_name}} invited you to {{event_title}}.',
      title: 'Event invite',
    },
    event_request_accepted: {
      body: 'You are in: your request to join {{event_title}} was accepted.',
      title: 'Request accepted',
    },
    event_request_received: {
      body: '{{sender_name}} asked to join {{event_title}}.',
      title: 'Join request',
    },
    event_starting_soon: {
      body: '{{event_title}} starts in {{minutes}} minutes.',
      title: 'Event starting soon',
    },
    event_updated: {
      body: '{{event_title}} has new details. Check the time and place.',
      title: 'Event updated',
    },
    event_waitlist_promoted: {
      body: 'You moved from the waitlist into {{event_title}}.',
      title: 'A spot opened up',
    },
    friend_request_accepted: {
      body: '{{friend_name}} accepted your friend request.',
      title: 'Friend request accepted',
    },
    friend_request_received: {
      body: '{{sender_name}} sent you a friend request.',
      title: 'Friend request',
    },
    gift_received: {
      body: '{{sender_name}} sent you a gift.',
      title: 'Gift received',
    },
    mention_received: {
      body: '{{sender_name}} mentioned you in {{room_name}}.',
      title: 'You were mentioned',
    },
    venue_invite_received: {
      body: '{{sender_name}} invited you to {{venue_name}}.',
      title: 'Venue invite',
    },
    home_knock: {
      title: 'Someone is at your door',
      body: '{{sender_name}} is knocking at your home',
    },
    home_door_open: {
      title: 'The door is open',
      body: '{{friend_name}} lets you in, you can visit for two hours',
    },
    land_expiring: {
      title: 'Your place is about to be freed',
      body: 'You have not been here for a long time. Without a visit in {{days}} days your place goes to someone else, you keep your home',
    },
    land_freed: {
      title: 'Your place on the map was freed',
      body: 'Your home is still yours. When you come back you can choose a new place without a moving fee',
    },
    building_invite: {
      title: 'A floor is waiting for you',
      body: '{{sender_name}} invites you to live in {{building_name}}',
    },
    building_ask: {
      title: 'Somebody wants a floor',
      body: '{{sender_name}} wants to live in {{building_name}}',
    },
    building_ok: {
      title: 'Your floor was approved',
      body: '{{sender_name}} said yes for {{building_name}}, you can move in now',
    },
    building_joined: {
      title: 'You have a new neighbour',
      body: '{{friend_name}} moved into {{building_name}}',
    },
    building_leave: {
      title: 'You were asked to leave the building',
      body: 'Most people of {{building_name}} asked you to leave. You have {{days}} days, you keep your home',
    },
    building_manager: {
      title: 'You are the building manager now',
      body: 'You now manage {{building_name}}',
    },
    level_up: {
      title: 'New level',
      body: 'You reached level {{level}}',
    },
    followed_tag_post: {
      title: 'A hashtag you follow',
      body: '{{sender_name}} posted with #{{tag}}',
    },
  },
} as const;
