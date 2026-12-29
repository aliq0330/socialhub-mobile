import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { notificationLook, notificationRoute, notificationWords } from '../domain/notificationView.ts';
import { tappedRoute } from '../domain/tapped.ts';

const BUILDING = ['building_invite', 'building_ask', 'building_ok', 'building_joined', 'building_leave', 'building_no', 'building_club', 'building_left', 'building_manager'];
const to = (type: string, params: Record<string, unknown> = {}, conversationId: string | null = null) => notificationRoute({ type, params, conversationId });

describe('notification rows', () => {
  it('lead to what they are about', () => {
    assert.equal(to('direct_message', {}, 'c1'), '/chat/c1');
    assert.equal(to('message_reaction', { emoji: '❤️' }, 'c1'), '/chat/c1');
    // a community channel has its own page, whatever the notification is about
    assert.equal(to('message_reply', { community_id: 'k1', channel_id: 'h1' }, 'c1'), '/community/k1/channel/h1');
    assert.equal(to('venue_invite_received', { room_id: 'r1' }), '/world/join/r1');
    assert.equal(to('friend_request_received'), '/friends');
    assert.equal(to('home_knock', { user_id: 'u1' }), '/homes');
    assert.equal(to('home_door_open', { user_id: 'u1' }), '/world?home=u1');
    assert.equal(to('land_freed'), '/world');
    for (const type of BUILDING) assert.equal(to(type, { building_id: 'b1' }), '/world?building=b1');
    assert.equal(to('level_up', { level: 7 }), '/rewards');
    assert.equal(to('post_like', { post_id: 'p1' }), '/post/p1');
    assert.equal(to('followed_tag_post', { post_id: 'p2' }), '/post/p2');
    assert.equal(to('event_updated', { event_id: 'e1' }), '/events/e1');
    assert.equal(to('community_invite', { community_id: 'k1' }), '/community/k1');
    assert.equal(to('community_join_request', { community_id: 'k1' }), '/community/k1/manage');
    assert.equal(to('report_update'), '/safety/reports');
    assert.equal(to('content_removed', { post_id: 'p1' }), '/safety/status');
  });
  it('still go somewhere sensible when an older notification has no id', () => {
    assert.equal(to('event_cancelled'), '/events');
    assert.equal(to('community_request_approved'), '/communities');
    assert.equal(to('venue_invite_received'), null);
    assert.equal(to('something_new'), null);
  });
  it('never leave a gap where a building has no name for the reader', () => {
    assert.deepEqual(notificationWords({ building_name: null, days: 14 }, 'Apartman'), { building_name: 'Apartman', days: '14' });
    assert.deepEqual(notificationWords({ building_name: 'Çınar' }, 'Apartman'), { building_name: 'Çınar' });
    assert.deepEqual(notificationWords({ sender_name: 'Ada' }, 'Apartman'), { sender_name: 'Ada' });
  });
  it('about a building all look like a building', () => {
    for (const type of BUILDING) assert.equal(notificationLook(type).icon, 'building', type);
  });
  it('have an icon and tone, unknown types included', () => {
    assert.deepEqual(notificationLook('game_invite'), { icon: 'play', accent: 4 });
    assert.equal(notificationLook('message_reaction').icon, 'heart');
    assert.equal(notificationLook('message_reply').icon, 'chatbubble-outline');
    assert.equal(notificationLook('report_update').accent, 'neutral');
    assert.equal(notificationLook('something_new').icon, 'notifications-outline');
  });
});

describe('a tap on a notification of the phone', () => {
  it('opens what the bell would open; strange data opens nothing', () => {
    assert.equal(tappedRoute({ type: 'direct_message', params: {}, conversationId: 'c1' }), notificationRoute({ type: 'direct_message', params: {}, conversationId: 'c1' }));
    assert.equal(tappedRoute({ type: 'game_invite', params: { room_id: 'r1' }, conversationId: null }), notificationRoute({ type: 'game_invite', params: { room_id: 'r1' }, conversationId: null }));
    for (const x of [null, undefined, 'x', 5, {}, { type: 5 }, { type: 'game_invite', params: ['a'] }]) assert.equal(tappedRoute(x), null);
  });
});
