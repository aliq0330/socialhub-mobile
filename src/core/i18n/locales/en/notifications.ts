export default {
  types: {
    crew_invite: {
      body: '{{sender_name}} invited you to a game group.',
      title: 'Group invitation',
    },
    crew_match: {
      body: "Your group's match is starting. Tap to join.",
      title: 'Match ready',
    },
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
    pair_ask: {
      body: '{{sender_name}} wants your avatars to stand side by side on your profiles.',
      title: 'Shown together?',
    },
    pair_accepted: {
      body: '{{sender_name}} accepted. Your avatars now stand side by side on both your profiles.',
      title: 'You are shown together',
    },
    wedding_proposal: {
      body: '{{sender_name}} has proposed to you!',
      title: 'A ring for you',
    },
    wedding_accepted: {
      body: '{{sender_name}} accepted your proposal. You are engaged!',
      title: 'They said yes!',
    },
    wedding_declined: {
      body: '{{sender_name}} declined your proposal. The coins for the ring are back.',
      title: 'An answer to your proposal',
    },
    wedding_planned: {
      body: '{{sender_name}} chose the day and time of your wedding.',
      title: 'Your wedding day is set',
    },
    wedding_witness: {
      body: '{{sender_name}} and {{partner}} chose you as a witness.',
      title: 'You are a witness',
    },
    wedding_invite: {
      body: '{{sender_name}} and {{partner}} invited you to their wedding.',
      title: 'Wedding invitation',
    },
    wedding_open: {
      body: '{{sender_name}} and {{partner}} are in the hall, the ceremony starts soon.',
      title: 'The wedding begins',
    },
    wedding_anniversary: {
      body: 'Month {{months}} of your marriage with {{sender_name}}. Congratulations!',
      title: 'Happy anniversary',
    },
    wedding_engagement_ended: {
      body: '{{sender_name}} broke off the engagement.',
      title: 'The engagement is over',
    },
    wedding_ended: {
      body: '{{sender_name}} ended your marriage.',
      title: 'The marriage is over',
    },
    room_place: {
      body: 'There is a place in {{room_name}} now. Tap to enter.',
      title: 'There is a place',
    },
    place_record_beaten: {
      body: '{{name}} beat your record. Take your place back!',
      title: 'Your record was beaten',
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
    building_no: {
      title: 'Your request for a floor was not accepted',
      body: 'You can look at another building or choose a free plot',
    },
    building_club: {
      title: 'You are leaving the building of the community',
      body: '{{building_name}} is only for members of the community. You have {{days}} days, you keep your home',
    },
    building_left: {
      title: 'You left the building of the community',
      body: 'Your time is up, your home is still yours. You can choose a new place on the map, the moving fee applies',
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
