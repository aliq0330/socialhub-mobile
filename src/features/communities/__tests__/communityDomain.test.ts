import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { accentIndex, mapChannel, mapCommunity, mapInvite, mapMember, mapMyInvite, mapReport } from '../domain/mappers.ts';

describe('community mapping', () => {
  it('maps a full community card and treats unknown values safely', () => {
    const c = mapCommunity({ id: 'c1', name: 'Pixel', slug: 'pixel', category: 'gaming', visibility: 'private', member_count: '12', my_role: 'admin', my_status: 'active', full: true, rules: 'be kind' });
    assert.equal(c.memberCount, 12);
    assert.equal(c.myRole, 'admin');
    assert.equal(c.full, true);
    const odd = mapCommunity({ category: 'weird', visibility: 'secret', my_status: 'x' });
    assert.equal(odd.category, 'other');
    assert.equal(odd.visibility, 'public');
    assert.equal(odd.myStatus, 'none');
  });
  it('the minimal card of a private community is not "full"', () => {
    assert.equal(mapCommunity({ id: 'c', name: 'Hidden', full: false }).full, false);
    assert.equal(mapCommunity({ id: 'c', name: 'Hidden' }).full, true);
  });
  it('maps channels with the server computed posting right', () => {
    const ch = mapChannel({ id: 'h1', conversation_id: 'cv', name: 'news', type: 'announcement', access: 'roles', allowed_roles: ['admin', 'bogus'], can_post: false, has_unread: true });
    assert.equal(ch.type, 'announcement');
    assert.deepEqual(ch.allowedRoles, ['admin']);
    assert.equal(ch.canPost, false);
    assert.equal(ch.hasUnread, true);
    assert.equal(mapChannel({ type: 'nope', access: 'nope' }).type, 'text');
  });
  it('maps members, invites and my invites', () => {
    assert.equal(mapMember({ user_id: 'u', role: 'moderator', status: 'banned', username: 'kai' }).status, 'banned');
    assert.equal(mapInvite({ id: 'i', max_uses: 3, use_count: 1 }).usesLeft, 2);
    const mine = mapMyInvite({ id: 'x', community: { id: 'c', name: 'N', full: false } });
    assert.equal(mine.community.name, 'N');
  });
  it('maps a report with its message context', () => {
    const r = mapReport({ id: 'r', reason: 'spam', channel_name: 'general', reporter_name: 'Kai', message: { id: 'm', content: 'buy now', sender: { username: 'bot', display_name: null } } });
    assert.equal(r.messageContent, 'buy now');
    assert.equal(r.senderName, 'bot');
  });
  it('picks a stable accent', () => {
    assert.equal(accentIndex('Pixel'), accentIndex('Pixel'));
    assert.ok(accentIndex('x') >= 0 && accentIndex('x') < 5);
  });
});
