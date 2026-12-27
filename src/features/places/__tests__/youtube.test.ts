import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { Follower, isOver, positionAt, type PlayerCommand, type Tell, type VideoNow } from '../engine/follow.ts';
import { readCinema } from '../engine/films.ts';
import { CARD, clockOf, hasCard, isSignIn, LIST_MAX, mayOpen, playerBox, PLAYER_MIN, readCard, videoOfText, videoOfUrl } from '../engine/youtube.ts';

const ID = 'aqz-KE-bpKQ';

test('every kind of address leads to its video', () => {
  for (const u of [`https://www.youtube.com/watch?v=${ID}`, `https://m.youtube.com/watch?app=desktop&v=${ID}&t=12s`, `https://youtu.be/${ID}?si=abc`, `https://youtube.com/shorts/${ID}?feature=share`,
    `https://www.youtube.com/live/${ID}`, `https://music.youtube.com/watch?v=${ID}&list=x`, `http://www.youtube.com/embed/${ID}`]) assert.equal(videoOfUrl(u), ID, u);
  for (const u of ['https://m.youtube.com/', 'https://m.youtube.com/results?search_query=v', `https://youtube.com.evil.example/watch?v=${ID}`, `https://example.com/watch?v=${ID}`, 'https://youtu.be/short', '']) assert.equal(videoOfUrl(u), null, u);
  assert.equal(videoOfText(`Şuna bak: youtu.be/${ID} çok güzel`), ID);
  assert.equal(videoOfText(`https://www.youtube.com/@kanal ve https://www.youtube.com/watch?v=${ID}`), ID);
  assert.equal(videoOfText('merhaba'), null);
});

test('the browser in the room opens YouTube and nothing else', () => {
  for (const u of ['https://m.youtube.com/', 'https://www.youtube.com/results?search_query=a', 'https://consent.youtube.com/m?x', 'https://consent.google.com.tr/m', 'about:blank']) assert.equal(mayOpen(u), true, u);
  for (const u of ['http://m.youtube.com/', 'https://accounts.google.com/signin', 'youtube://watch?v=1', 'vnd.youtube:abc', 'intent://x', 'https://youtube.com.evil.example/', 'https://notyoutube.com/', 'https://apps.apple.com/app']) assert.equal(mayOpen(u), false, u);
  assert.equal(isSignIn('https://accounts.google.com/v3/signin'), true);
});

test('names are read and cut, lengths written', () => {
  assert.deepEqual(readCard(ID, { title: '  Big\n Buck ', author_name: 'Blender' }), { video: ID, title: 'Big Buck', channel: 'Blender' });
  assert.equal(readCard(ID, { title: 'x'.repeat(300) })!.title.length, 200);
  assert.equal(readCard(ID, { error: 1 }), null);
  assert.deepEqual([0, 247, 4706].map(clockOf), ['0:00', '4:07', '1:18:26']);
});

test('the player is big enough, whole on the phone and clear of the bars, the buttons and the chat', () => {
  const phones = [[320, 568, 20, 0, 0], [390, 844, 47, 34, 0], [430, 932, 59, 34, 0], [360, 740, 24, 0, 0]] as const;
  for (const [w, h, top, bottom] of phones) {
    const edge = top + 8 + 104;
    for (const chat of [null, { width: null, height: 0 }]) {
      const b = playerBox({ width: w, height: h, insets: { top, bottom, left: 0, right: 0 }, topEdge: edge, chat });
      assert.ok(b.width >= PLAYER_MIN && b.height >= PLAYER_MIN && b.left >= 0 && b.left + b.width <= w && b.top > edge && b.top + b.height < h - bottom - 130, `${w}x${h} ${JSON.stringify(b)}`);
    }
  }
  for (const [w, h, side, bottom] of [[667, 375, 0, 0], [844, 390, 47, 21], [932, 430, 59, 21], [740, 360, 24, 0]] as const) {
    for (const chat of [null, { width: side + Math.min(326, Math.round(w * 0.46)), height: 0 }]) {
      const b = playerBox({ width: w, height: h, insets: { top: 0, bottom, left: side, right: side }, topEdge: 60, chat });
      assert.ok(b.height >= PLAYER_MIN && b.top >= 60 && b.left >= (chat?.width ?? side + 64) && b.left + b.width <= w - side && b.top + b.height <= h, `${w}x${h} ${JSON.stringify(b)}`);
    }
  }
});

test('the card with the buttons has its place on ordinary phones, a small one gets the row', () => {
  const at = (width: number, height: number, top: number, bottom: number, chat: { width: null; height: number } | null = null) => {
    const v = { width, height, insets: { top, bottom, left: 0, right: 0 }, topEdge: top + 112, chat };
    const b = playerBox(v);
    return { card: hasCard(v, b), under: height - bottom - (b.top + b.height + CARD) };
  };
  for (const p of [at(390, 844, 47, 34), at(430, 932, 59, 34), at(375, 667, 20, 0), at(360, 740, 24, 0)]) assert.ok(p.card && p.under >= 120, JSON.stringify(p));
  assert.equal(at(320, 568, 20, 0).card, false);
  assert.equal(at(390, 844, 47, 34, { width: null, height: 400 }).card, false, 'under the open chat');
  assert.equal(hasCard({ width: 844, height: 390, insets: { bottom: 21 }, chat: null }, { left: 0, top: 60, width: 440, height: 250 }), false);
});

test('the list of the server is read, and is as long as in the database', () => {
  const now = Date.parse('2027-02-18T12:00:05Z');
  const c = readCinema({ now: '2027-02-18T12:00:00Z', kind: 'private', film: null, next: [], tickets: {}, stars: {}, video: { item: 'i', video: ID, title: 'T', channel: 'C', seconds: null, playing: true, at: 30 }, list: [{ item: 'j', video: ID, title: 'U', channel: '' }, { nonsense: 1 }] }, now)!;
  assert.deepEqual(c.video, { item: 'i', video: ID, title: 'T', channel: 'C', seconds: null, playing: true, at: 30, since: now });
  assert.deepEqual(c.list.map((x) => x.title), ['U']);
  assert.equal(readCinema({ kind: 'private' }, now)!.video, null, 'an older database');
  const sql = readFileSync(new URL('../../../../supabase/migrations/20270218000000_cinema_youtube.sql', import.meta.url), 'utf8');
  assert.ok(sql.includes(`x.room_id = venue_room) >= ${LIST_MAX}`));
});

/** A player that behaves like YouTube's, one report every half second. */
class Fake {
  now = 1_000_000;
  t = 0;
  state = -1;
  duration = 600;
  ad = 0;
  log: PlayerCommand[] = [];
  told: Tell[] = [];
  f: Follower;
  constructor(f: Follower) { this.f = f; }
  take(cs: PlayerCommand[]) {
    for (const c of cs) {
      this.log.push(c);
      if (c.cmd === 'load') { this.t = c.at; this.state = c.playing ? 1 : 5; }
      else if (c.cmd === 'seek') this.t = c.at;
      else if (c.cmd === 'play') this.state = 1;
      else this.state = 2;
    }
  }
  run(seconds: number) {
    for (let i = 0; i < seconds * 2; i += 1) {
      this.now += 500;
      if (this.ad > 0) this.ad -= 0.5;
      else if (this.state === 1) this.t += 0.5;
      const a = this.f.report({ t: this.t, state: this.state, duration: this.duration }, this.now);
      this.take(a.commands);
      this.told.push(...a.tells);
    }
  }
}
const video = (x: Partial<VideoNow>, now: number): VideoNow => ({ item: 'a', video: ID, title: '', channel: '', seconds: null, playing: true, at: 0, since: now, ...x });
const start = (host: boolean, x: Partial<VideoNow> = {}) => {
  const f = new Follower();
  f.host = host;
  const p = new Fake(f);
  p.take(f.setRoom(video(x, p.now), p.now));
  return p;
};

test('a guest who comes late begins where the others are and stays there', () => {
  const p = start(false, { at: 120, seconds: 600 });
  assert.deepEqual(p.log, [{ cmd: 'load', video: ID, at: 120, playing: true }]);
  p.run(30);
  assert.equal(p.log.length, 1);
  assert.deepEqual(p.told, []);
});

test('an advertisement is left alone, afterwards the player catches up once', () => {
  const p = start(false, { seconds: 600 });
  p.run(5);
  p.ad = 20;
  p.run(19);
  assert.equal(p.log.length, 1, 'nothing while it runs');
  p.run(20);
  assert.deepEqual(p.log.slice(1).map((c) => c.cmd), ['seek']);
  assert.ok(Math.abs(p.t - 44) < 1.5, String(p.t));
});

test('the length is told once, a live broadcast never has one', () => {
  const p = start(true);
  p.run(20);
  assert.deepEqual(p.told, [{ act: 'length', item: 'a', value: 600 }]);
  const live = start(true);
  for (let i = 0; i < 40; i += 1) { live.duration += 0.5; live.run(0.5); }
  assert.deepEqual(live.told, []);
  const guest = start(false, { seconds: 599 });
  guest.run(20);
  assert.deepEqual(guest.told, [], 'known already');
});

test('the host pauses, goes on and jumps in the player itself, and the room is told', () => {
  const p = start(true, { seconds: 600 });
  p.run(10);
  p.state = 2;
  p.run(5);
  assert.deepEqual(p.told.map((t) => t.act), ['pause']);
  assert.equal(p.told[0]!.value, 10);
  p.state = 1;
  p.run(5);
  assert.deepEqual(p.told.map((t) => t.act), ['pause', 'resume']);
  p.t = 300;
  p.run(5);
  assert.deepEqual(p.told.map((t) => t.act), ['pause', 'resume', 'seek']);
  assert.ok(p.told[2]!.value >= 300 && p.told[2]!.value < 303);
  assert.equal(p.log.length, 1, 'and nothing was asked of the player');
});

test('an advertisement of the host moves nobody', () => {
  const p = start(true, { seconds: 600 });
  p.run(10);
  p.ad = 15;
  p.run(40);
  assert.deepEqual(p.told, []);
  // one that shows its own clock and length
  p.duration = 15; p.t = 0;
  p.run(10);
  p.duration = 600; p.t = 50;
  p.run(12);
  assert.deepEqual(p.told, []);
  // the very first thing is an advertisement with its own clock: its length is not taken for the video's
  const q = start(true);
  q.duration = 30;
  q.run(29);
  assert.deepEqual(q.told, []);
  // a clip that short says so at its end
  q.state = 0;
  q.run(1);
  assert.deepEqual(q.told, [{ act: 'length', item: 'a', value: 30 }]);
});

test('a guest pauses for themselves and catches up; a jump of a guest is put right', () => {
  const p = start(false, { seconds: 600 });
  p.run(10);
  p.state = 2;
  p.run(5);
  assert.deepEqual([p.told.length, p.f.view], [0, 'held']);
  p.take(p.f.resume(p.now));
  p.run(3);
  assert.equal(p.f.view, 'ok');
  assert.ok(Math.abs(p.t - 18) < 1.5);
  p.t = 400;
  p.run(12);
  assert.ok(Math.abs(p.t - 30) < 1.5, String(p.t));
  assert.deepEqual(p.told, []);
});

test('everybody follows the pause, the jump and the next video of the room', () => {
  const p = start(false, { seconds: 600 });
  p.run(10);
  p.take(p.f.setRoom(video({ seconds: 600, playing: false, at: 10 }, p.now), p.now));
  p.run(5);
  assert.deepEqual([p.state, p.t], [2, 10]);
  p.state = 1; // a guest cannot go on alone
  p.run(3);
  assert.equal(p.state, 2);
  p.take(p.f.setRoom(video({ seconds: 600, at: 200 }, p.now), p.now));
  p.run(3);
  assert.ok(p.state === 1 && Math.abs(p.t - 203) < 1);
  p.take(p.f.setRoom(video({ item: 'b' }, p.now), p.now));
  assert.equal(p.log.at(-1)!.cmd, 'load');
});

test('the phone in the pocket pauses nobody, and a sheet over the player stops only this one', () => {
  const p = start(true, { seconds: 600 });
  p.run(10);
  p.f.setFront(false, p.now);
  p.state = 2;
  p.run(10);
  p.take(p.f.setFront(true, p.now));
  p.run(5);
  assert.ok(p.state === 1 && Math.abs(p.t - 25) < 1.5, String(p.t));
  p.take(p.f.setHidden(true, p.now));
  p.run(10);
  assert.equal(p.state, 2);
  p.take(p.f.setHidden(false, p.now));
  p.run(5);
  assert.ok(Math.abs(p.t - 40) < 1.5);
  assert.deepEqual(p.told, []);
});

test('a jump from our own buttons: the host sees it at once and the answer of the server moves nothing', () => {
  const p = start(true, { seconds: 600 });
  p.run(10);
  p.take(p.f.setRoom(video({ seconds: 600, at: 200 }, p.now), p.now));
  p.run(0.5);
  p.take(p.f.setRoom(video({ seconds: 600, at: 200.2 }, p.now), p.now));
  p.run(10);
  assert.equal(p.log.filter((c) => c.cmd === 'seek').length, 1);
  assert.deepEqual(p.told, []);
  assert.ok(Math.abs(p.t - 210) < 1.5);
});

test('the end is known without asking', () => {
  const v = video({ seconds: 100, at: 90 }, 0);
  assert.deepEqual([positionAt(v, 5000), isOver(v, 11_000), isOver(v, 12_000), isOver({ ...v, playing: false }, 1e9), isOver({ ...v, seconds: null }, 1e9)], [95, false, true, false, false]);
});
