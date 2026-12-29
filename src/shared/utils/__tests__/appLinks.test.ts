import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { appLinksIn, splitAppLinks } from '../appLinks.ts';

const ID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const GO = `exp://u.expo.dev/update/${ID}/--/`;
const kinds = (text: string) => appLinksIn(text).map((l) => l.kind);

describe('links into the app', () => {
  it('knows what they lead to', () => {
    const all = { room: `world/join/${ID}?v=cafe`, post: `post/${ID}`, event: `events/${ID}`, game: 'games/chess', person: 'user/ada', group: 'chat/join/abc', community: `community/${ID}` };
    for (const base of ['socialhub://', GO, 'https://aliq0330.github.io/socialhub-mobile/'])
      for (const [kind, path] of Object.entries(all)) assert.deepEqual(appLinksIn(base + path).map((l) => [l.kind, l.path]), [[kind, `/${path}`]]);
    assert.deepEqual(kinds('socialhub://world/code?c=K7P2AB'), ['room']);
  });
  it('tells a link that a list cut off after 80 characters', () => {
    for (const [path, kind] of [[`world/join/${ID}?v=cafe`, 'room'], [`post/${ID}`, 'post'], [`events/${ID}`, 'event'], ['community/join/abcdefgh', 'community']] as const)
      assert.deepEqual(kinds((GO + path).slice(0, 80)), [kind]);
    assert.deepEqual(kinds(GO.slice(0, 40)), ['app']);
  });
  it('leaves the words around it, and other addresses, alone', () => {
    const parts = splitAppLinks(`Bak: socialhub://post/${ID}. Güzel`);
    assert.deepEqual(parts.map((p) => p.link?.kind ?? p.text), ['Bak: ', 'post', '. Güzel']);
    for (const text of ['', 'merhaba', 'https://example.com/post/1', 'https://aliq0330.github.io/socialhub-mobile/watch/index.html']) assert.deepEqual(kinds(text), []);
  });
  it('opens no odd place', () => {
    assert.equal(appLinksIn('socialhub://post/../admin')[0]?.path, null);
    assert.deepEqual(appLinksIn('socialhub://delete-account').map((l) => [l.kind, l.path]), [['app', null]]);
  });
});
