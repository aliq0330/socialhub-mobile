export default {
  types: {
    event_invite_received: {
      body: '{{sender_name}} invited you to {{event_title}}.',
      title: 'Event invite',
    },
    event_starting_soon: {
      body: '{{event_title}} starts in {{minutes}} minutes.',
      title: 'Event starting soon',
    },
    friend_request_accepted: {
      body: '{{friend_name}} accepted your friend request.',
      title: 'Friend request accepted',
    },
    friend_request_received: {
      body: '{{sender_name}} sent you a friend request.',
      title: 'Friend request',
    },
    mention_received: {
      body: '{{sender_name}} mentioned you in {{room_name}}.',
      title: 'You were mentioned',
    },
    venue_invite_received: {
      body: '{{sender_name}} invited you to {{venue_name}}.',
      title: 'Venue invite',
    },
  },
} as const;
