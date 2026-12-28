import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { MAX_SHARE_TARGETS, shareIn, shareLink, shareTargets, type ChatShare } from '../domain/share.ts';

const ID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const chat = (id: string, over: object = {}) => ({ id, type: 'direct', title: id, avatarUrl: null, otherUserId: `u-${id}`, blocked: false, ...over });
const friend = (userId: string) => ({ userId, username: userId, displayName: null, avatarUrl: null });

describe('a share inside a message', () => {
  const shares: ChatShare[] = [{ kind: 'post', id: ID }, { kind: 'event', id: ID }, { kind: 'game', gameId: 'word_chain', rank: 2, players: 8, score: -120 }];
  it('is read back from the message, also from the 80 characters a chat list keeps', () => {
    for (const share of shares) {
      assert.ok(shareLink(share).length <= 80, shareLink(share));
      assert.deepEqual(shareIn(`${shareLink(share)} Catpa'da bir şey paylaştı`.slice(0, 80)), share);
    }
  });
  it('leaves ordinary messages alone, also ones with a pasted link', () => {
    for (const text of [null, '', 'merhaba', `socialhub://post/${ID}`, `Bak: ${shareLink(shares[0]!)}`, 'socialhub://post/123?card=1', 'socialhub://games/chess?card=1', `https://example.com/post/${ID}?card=1`]) assert.equal(shareIn(text), null, String(text));
  });
});

describe('who a share can go to', () => {
  it('lists chats first, then friends without one, each person once', () => {
    const list = shareTargets([chat('a'), chat('g', { type: 'group', otherUserId: null })], [friend('u-a'), friend('u-b')]);
    assert.deepEqual(list.map((t) => [t.key, t.conversationId]), [['u-a', 'a'], ['g', 'g'], ['u-b', null]]);
  });
  it('leaves out channels and blocked people, also when they are friends', () => {
    assert.deepEqual(shareTargets([chat('a', { blocked: true }), chat('c', { type: 'channel' })], [friend('u-a')]), []);
  });
  it('keeps chosen people in sight', () => {
    const [last] = shareTargets([chat('z')], []);
    const list = shareTargets(['a', 'b', 'c'].map((x) => chat(x)), [], [last!], 2);
    assert.deepEqual(list.map((t) => t.key), ['u-z', 'u-a', 'u-b']);
  });
  it('one send stays under the ten messages in ten seconds of the server', () => assert.ok(MAX_SHARE_TARGETS * 2 <= 10));
});

describe('sharing goes through the one sheet (RULES.md I.16)', () => {
  it('only the sheet, and links that invite into a group, open the share screen of the phone', () => {
    const using = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx') && /\bShare\.share\(/.test(readFileSync(join('src', f), 'utf8'))).map((f) => f.replaceAll('\\', '/')).sort();
    assert.deepEqual(using, ['features/chat/components/ShareSheet.tsx', 'features/chat/screens/GroupInfoScreen.tsx', 'features/communities/screens/CommunityManageScreen.tsx', 'features/games/screens/GameGroupScreen.tsx']);
  });
});
