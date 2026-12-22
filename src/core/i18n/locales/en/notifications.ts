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
