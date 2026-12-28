import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { WATCHING, inTeams, openTalk, readTalkWord, talkOf, type TalkWord } from '../ears.ts';
import { AWAY_MS, Hall, MOST_VOICES, RESTING_MS, type Access, type Sfu } from '../hall.ts';
import { tuneAnswer } from '../sdp.ts';
import { MIC, NEAR, readPhoneWord, readVoicePath, voicePath, type FromVoice, type VoiceWord } from '../wire.ts';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [A, B, C, D] = [id(1), id(2), id(3), id(4)] as const;
const S1 = 'aaaaaaaa-0000-4000-8000-000000000001';
const ROOM = 'bbbbbbbb-0000-4000-8000-000000000001';
const SDP = 'v=0\r\n';
const access = (over: Partial<Access> = {}): Access => ({ stage: 'lobby', session: null, judged: false, role: 'player', say: true, blocked: [], ...over });
const rest = async () => { for (let i = 0; i < 60; i += 1) await Promise.resolve(); };

/** A sound server that keeps books: who really gets whose voice, and whether two things happened to one connection at the same time. */
function world(over: Partial<Sfu> = {}) {
  let now = 1_000_000;
  let count = 0;
  const pubs = new Map<string, string>();
  const live = new Map<string, Map<string, string>>();
  const owes = new Set<string>();
  const calls: string[] = [];
  const said = new Map<string, VoiceWord[]>();
  const sfu: Sfu = {
    session: async () => { count += 1; calls.push('session'); return `s${count}`; },
    publish: async (s, _o, _m, name) => { calls.push('publish'); pubs.set(`${s}/${name}`, s); return `${SDP}answer`; },
    pull: async (s, from) => {
      calls.push('pull');
      assert.ok(!owes.has(s), 'two exchanges at the same time on one connection');
      const mine = live.get(s) ?? new Map<string, string>();
      live.set(s, mine);
      const mids = from.map((f) => { if (!pubs.has(`${f.session}/${f.name}`)) return null; count += 1; mine.set(`m${count}`, f.session); return `m${count}`; });
      if (mids.some((x) => x)) owes.add(s);
      return { offer: mids.some((x) => x) ? `${SDP}offer` : null, mids };
    },
    answer: async (s) => { calls.push('answer'); assert.ok(owes.delete(s)); },
    drop: async (s, mids) => { calls.push('drop'); for (const m of mids) live.get(s)?.delete(m); },
    ...over,
  };
  const make = (saved = null as Parameters<typeof mk>[0]) => mk(saved);
  const mk = (saved: ReturnType<Hall['save']> | null) => new Hall({ sfu, ice: async () => [{ urls: 'stun:x' }], send: (u, w) => said.set(u, [...(said.get(u) ?? []), w]), now: () => now, changed: () => undefined, saved });
  let hall = make();
  const last = <K extends VoiceWord[0]>(u: string, k: K): FromVoice[K] | undefined => (said.get(u) ?? []).filter((w) => w[0] === k).at(-1)?.[1] as FromVoice[K] | undefined;
  /** Phones that answer every offer at once. */
  const answered = new Set<unknown>();
  const settle = async (who = [A, B, C, D]) => {
    for (let i = 0; i < 12; i += 1) {
      await rest();
      for (const u of who) { const d = last(u, 'down'); if (d && !answered.has(d)) { answered.add(d); await hall.hear(u, { k: 'ans', v: { n: d.n, sdp: SDP } }); } }
    }
  };
  const enter = async (u: string, a = access(), k = `phone${u.slice(-4)}`) => { const r = hall.join(u, k, a); await hall.hear(u, { k: 'hi', v: { mic: false, deaf: false, mutes: [], up: false, down: false } }); return r; };
  const speak = async (u: string, n = 1) => { await hall.hear(u, { k: 'pub', v: { n, sdp: SDP, mid: '0' } }); await hall.hear(u, { k: 'live', v: { n } }); };
  const list = (u: string) => Object.fromEntries(last(u, 'who')?.list ?? []);
  /** Who this phone hears by the word of the hall, and by the books of the sound server. */
  const hearing = (u: string) => {
    const m = hall.save().members.find((x) => x.u === u);
    const real = m?.down ? [...(live.get(m.down)?.values() ?? [])] : [];
    assert.deepEqual(real.toSorted(), Object.values(m?.subs ?? {}).map((s) => s.of).toSorted(), 'the books agree');
    return Object.keys(m?.subs ?? {}).toSorted();
  };
  return { get hall() { return hall; }, restart: () => { hall = make(JSON.parse(JSON.stringify(hall.save())) as ReturnType<Hall['save']>); }, said, last, settle, enter, speak, list, hearing, calls, live, owes, pass: async (ms: number) => { now += ms; hall.tick(); await settle(); }, later: (ms: number) => { now += ms; hall.tick(); } };
}
const rule = (talk: TalkWord['talk'], session = S1): TalkWord => ({ room: ROOM, session, talk });

describe('voices of a room', () => {
  it('costs nothing until somebody opens a microphone', async () => {
    const w = world();
    for (const u of [A, B, C]) await w.enter(u);
    await w.settle();
    assert.deepEqual(w.calls, []);
    assert.deepEqual(w.list(A), { [B]: NEAR, [C]: NEAR });
  });
  it('gives a voice to everybody else, never back to its owner, and only once it arrives', async () => {
    const w = world();
    for (const u of [A, B, C]) await w.enter(u);
    await w.hall.hear(A, { k: 'pub', v: { n: 1, sdp: SDP, mid: '0' } });
    await w.settle();
    assert.equal(w.last(A, 'pub')!.n, 1);
    assert.ok(!w.calls.includes('pull'));
    await w.hall.hear(A, { k: 'live', v: { n: 1 } });
    await w.settle();
    assert.deepEqual([w.hearing(A), w.hearing(B), w.hearing(C)], [[], [A], [A]]);
    assert.equal(w.list(B)[A], NEAR | MIC);
    const d = w.last(B, 'down')!;
    assert.deepEqual([d.fresh, Object.values(d.map)], [true, [A]]);
    await w.speak(C);
    await w.settle();
    assert.deepEqual([w.hearing(A), w.hearing(B)], [[C], [A, C]]);
    assert.equal(w.last(B, 'down')!.fresh, false);
  });
  it('a closed microphone rests a moment, then its place is given up', async () => {
    const w = world();
    for (const u of [A, B]) await w.enter(u);
    await w.speak(A); await w.settle();
    await w.hall.hear(A, { k: 'mic', v: false }); await w.settle();
    assert.deepEqual([w.list(B)[A], w.hearing(B)], [NEAR, [A]]);
    await w.hall.hear(A, { k: 'mic', v: true }); await w.settle();
    assert.equal(w.list(B)[A], NEAR | MIC);
    await w.hall.hear(A, { k: 'mic', v: false });
    await w.pass(RESTING_MS);
    assert.deepEqual([w.hearing(B), w.last(A, 'up') !== undefined], [[], true]);
    await w.hall.hear(A, { k: 'mic', v: true }); await w.settle();
    assert.equal(w.list(B)[A], NEAR, 'it has to be published again first');
    await w.speak(A, 2); await w.settle();
    assert.deepEqual(w.hearing(B), [A]);
    await w.hall.hear(A, { k: 'mic', v: false });
    await w.pass(RESTING_MS); await w.pass(60_000);
    assert.equal(w.last(B, 'map'), null, 'nothing to hear for a minute: the connection is closed');
  });
  it('carries out muting one person, switching the sound off, blocks and moderators', async () => {
    const w = world();
    for (const u of [A, B, C]) await w.enter(u);
    await w.speak(A); await w.speak(C); await w.settle();
    await w.hall.hear(B, { k: 'mute', v: { u: A, on: true } }); await w.settle();
    assert.deepEqual([w.hearing(B), w.hearing(C)], [[C], [A]]);
    await w.hall.hear(B, { k: 'mute', v: { u: A, on: false } });
    await w.hall.hear(C, { k: 'deaf', v: true }); await w.settle();
    assert.deepEqual([w.hearing(B), w.hearing(C)], [[A, C], []]);
    w.hall.access(B, access({ blocked: [A] })); await w.settle();
    assert.deepEqual([w.hearing(B), w.hearing(A)], [[C], [C]]);
    assert.equal(w.list(B)[A], 0);
    w.hall.access(C, access({ say: false })); await w.settle();
    assert.deepEqual([w.hearing(B), w.last(C, 'who')!.say, w.last(C, 'who')!.restricted], [[], false, true]);
  });
  it('spectators listen while a match is played', async () => {
    const w = world();
    const playing = access({ stage: 'playing', session: S1 });
    await w.enter(A, playing); await w.enter(B, { ...playing, role: 'spectator' });
    await w.speak(A); await w.speak(B); await w.settle();
    assert.deepEqual([w.hearing(A), w.hearing(B)], [[], [A]]);
    w.hall.access(A, access({ stage: 'over', session: S1 })); await w.settle();
    assert.deepEqual(w.hearing(A), [B]);
  });
});

describe('the rules of a game', () => {
  const judged = access({ stage: 'playing', session: S1, judged: true });
  it('without the word of the games server nobody hears anybody', async () => {
    const w = world();
    for (const u of [A, B]) await w.enter(u);
    await w.speak(A); await w.settle();
    assert.deepEqual(w.hearing(B), [A]);
    w.hall.access(A, judged); await w.settle();
    assert.deepEqual([w.hearing(B), w.last(B, 'who')!.say, w.last(B, 'who')!.note], [[], false, 'waiting']);
  });
  it('teams stay among themselves, also when the games server is the first to know, and everybody talks after the end', async () => {
    const w = world();
    for (const u of [A, B, C, D]) await w.enter(u);
    for (const u of [A, B, C, D]) await w.speak(u);
    await w.settle();
    w.hall.hearRule(rule(inTeams([A, B, C, D], (_, i) => i % 2))); await w.settle();
    assert.deepEqual([w.hearing(A), w.hearing(B), w.hearing(C)], [[C], [D], [A]]);
    assert.deepEqual([w.list(A)[B], w.list(A)[C], w.last(A, 'who')!.note], [0, NEAR | MIC, 'team']);
    w.hall.hearRule(rule(null)); await w.settle();
    assert.deepEqual(w.hearing(A), [B, C, D]);
    w.hall.hearRule(rule(null, 'aaaaaaaa-0000-4000-8000-000000000009'));
    await w.settle();
    assert.deepEqual(w.hearing(A), [B, C, D]);
  });
  it('the dead hear the living, who do not hear them', async () => {
    const w = world();
    for (const u of [A, B, C]) await w.enter(u, judged);
    for (const u of [A, B, C]) await w.speak(u);
    w.hall.hearRule(rule(talkOf([A, B, C], (p) => (p === A ? { say: 'd', hear: ['a', 'd'], note: 'out' } : { say: 'a', hear: ['a'] })))); await w.settle();
    assert.deepEqual([w.hearing(A), w.hearing(B), w.hearing(C)], [[B, C], [C], [B]]);
    assert.equal(w.list(B)[A], 0, 'not even that the microphone is open');
    w.hall.hearRule(rule(openTalk([A, B]))); await w.settle();
    assert.deepEqual([w.hearing(C), w.hearing(A), w.last(C, 'who')!.note], [[A, B], [B], WATCHING.note]);
  });
  it('a phone that owes an answer cannot hold on to a voice', async () => {
    const w = world();
    for (const u of [A, B, C]) await w.enter(u, judged);
    w.hall.hearRule(rule(openTalk([A, B, C])));
    await w.speak(A); await w.settle();
    await w.speak(C); await w.settle([A, C]);
    const session = w.hall.save().members.find((m) => m.u === B)!.down!;
    assert.ok(w.owes.has(session));
    w.hall.hearRule(rule(talkOf([A, B, C], () => ({ say: null, hear: [] })))); await w.settle([A, C]);
    w.later(2000); await rest();
    assert.equal(w.live.get(session)!.size, 0, 'taken out of the old connection');
    assert.equal(w.last(B, 'map'), null);
  });
});

describe('lines and servers that break', () => {
  it('a broken line keeps everything for a while; after that the others stop hearing it', async () => {
    const w = world();
    for (const u of [A, B]) await w.enter(u);
    await w.speak(A); await w.settle();
    w.hall.gone(A, `phone${A.slice(-4)}`);
    w.later(AWAY_MS - 1); await w.settle();
    assert.deepEqual(w.hearing(B), [A]);
    assert.equal(w.hall.join(A, `phone${A.slice(-4)}`, access()), 'again');
    await w.hall.hear(A, { k: 'hi', v: { mic: true, deaf: false, mutes: [], up: true, down: false } }); await w.settle();
    assert.equal(w.list(B)[A], NEAR | MIC);
    w.hall.gone(A, `phone${A.slice(-4)}`);
    await w.pass(AWAY_MS);
    assert.deepEqual([w.hearing(B), w.hall.size], [[], 1]);
  });
  it('a second phone of the same person starts from nothing, the first one no longer counts', async () => {
    const w = world();
    for (const u of [A, B]) await w.enter(u);
    await w.speak(A); await w.settle();
    assert.equal(await w.enter(A, access(), 'other-phone'.replace('-', '')), 'new');
    await w.settle();
    assert.deepEqual(w.hearing(B), []);
    w.hall.gone(A, `phone${A.slice(-4)}`);
    await w.pass(AWAY_MS);
    assert.equal(w.hall.size, 2);
  });
  it('goes on after the object was put to sleep or restarted', async () => {
    const w = world();
    for (const u of [A, B, C]) await w.enter(u);
    await w.speak(A); await w.settle();
    w.restart();
    await w.hall.hear(C, { k: 'mute', v: { u: A, on: true } }); await w.settle();
    assert.deepEqual([w.hearing(B), w.hearing(C)], [[A], []]);
  });
  it('tries again, later and later, when the sound server does not answer or the phone does not', async () => {
    let down = true;
    const w = world();
    const x = world({ pull: async () => { if (down) throw new Error('503'); return { offer: `${SDP}o`, mids: ['m1'] }; } });
    for (const u of [A, B]) await x.enter(u);
    await x.speak(A); await x.settle();
    const first = x.hall.next()!;
    x.later(600); await x.settle();
    assert.ok(x.hall.next()! > first);
    down = false;
    x.later(5000); await x.settle();
    assert.ok(x.last(B, 'down'));
    for (const u of [A, B]) await w.enter(u);
    await w.speak(A); await w.settle([A]);
    const n = w.last(B, 'down')!.n;
    w.later(12_000); await rest();
    assert.equal(w.last(B, 'map'), null);
    w.later(1000); await w.settle();
    assert.ok(w.last(B, 'down')!.n > n && w.last(B, 'down')!.fresh);
    assert.deepEqual(w.hearing(B), [A]);
    await w.hall.hear(B, { k: 'again', v: 'down' });
    await w.pass(2000);
    assert.deepEqual(w.hearing(B), [A]);
  });
  it('a voice that is gone before it is fetched is asked for again, not for ever at once', async () => {
    let asked = 0;
    const w = world({ pull: async () => { asked += 1; return { offer: null, mids: [null] }; } });
    for (const u of [A, B]) await w.enter(u);
    await w.speak(A); await w.settle();
    assert.equal(asked, 1);
    // The first packet is only a moment away: soon at first, then less often.
    for (const [ms, n] of [[200, 1], [100, 2], [400, 2], [200, 3], [900, 3], [200, 4], [1400, 4], [200, 5], [1600, 6]] as const) { await w.pass(ms); assert.equal(asked, n, `after ${ms}`); }
  });
  it('answers the offer that comes with a voice that is not there yet, and the other voices go on', async () => {
    // As Cloudflare does it: no voice, but an offer that has to be answered before the next exchange.
    let there = true;
    let n = 0;
    const owes = new Set<string>();
    const w = world({
      pull: async (s, from) => { assert.ok(!owes.has(s), '406'); owes.add(s); n += 1; return { offer: `${SDP}o${n}`, mids: from.map((_, i) => (there ? `m${n}${i}` : null)) }; },
      answer: async (s) => { assert.ok(owes.delete(s)); },
    });
    const hears = () => Object.keys(w.hall.save().members.find((x) => x.u === C)!.subs).toSorted();
    for (const u of [A, B, C]) await w.enter(u);
    await w.speak(A); await w.settle();
    const line = w.hall.save().members.find((x) => x.u === C)!.down;
    assert.deepEqual(hears(), [A]);
    there = false;
    await w.speak(B); await w.settle();
    assert.deepEqual(hears(), [A]);
    assert.equal(w.last(C, 'down')!.fresh, false);
    there = true;
    await w.pass(300);
    assert.deepEqual(hears(), [A, B]);
    assert.equal(w.hall.save().members.find((x) => x.u === C)!.down, line, 'the same connection all along');
  });
  it('lets a venue talk only from its seats', async () => {
    const w = world();
    const seats = (talkers: string[]) => access({ talkers });
    for (const u of [A, B, C]) await w.enter(u, seats([A, B]));
    await w.speak(A); await w.speak(C); await w.settle();
    assert.deepEqual([w.hearing(A), w.hearing(B), w.hearing(C)], [[], [A], [A]]);
    assert.deepEqual(w.last(C, 'who'), { say: false, note: 'listening', list: [[A, MIC | NEAR], [B, NEAR]] }, 'only the seats are listed');
    // One phone asks again: the word counts for everybody.
    w.hall.access(C, seats([B, C])); await w.settle();
    assert.deepEqual([w.hearing(A), w.hearing(B), w.hearing(C)], [[C], [C], []]);
    w.hall.access(B, seats([])); await w.settle();
    assert.deepEqual([w.hearing(A), w.hearing(B), w.hearing(C)], [[], [], []], 'quiet for the film');
    w.restart();
    assert.deepEqual(w.hall.save().talkers, []);
    w.hall.access(B, access({ talkers: null })); await w.settle();
    assert.equal(w.last(A, 'who')!.say, true, 'a home: everybody');
  });
  it('knows whose voices an address means', () => {
    for (const kind of ['game', 'room', 'crew'] as const) assert.deepEqual(readVoicePath(`/${voicePath(kind, A)}`), { kind, id: A });
    for (const p of ['/voice', '/voice/x', `/voice/game/${A}`, `/voice/chat/${A}`, `/voice/room/${A}/x`, `/topic/${A}`]) assert.equal(readVoicePath(p), null);
  });
  it('says no when publishing fails, and when the room is full', async () => {
    const w = world({ publish: async () => { throw new Error('no'); } });
    for (let i = 1; i <= MOST_VOICES; i += 1) assert.equal(await w.enter(id(i)), 'new');
    assert.equal(w.hall.join(id(99), 'phone', access()), 'full');
    await w.hall.hear(A, { k: 'pub', v: { n: 7, sdp: SDP, mid: '0' } });
    assert.deepEqual(w.last(A, 'no'), { what: 'pub', n: 7 });
  });
  it('keeps its books through a long, wild evening', async () => {
    let seed = 7;
    const rand = () => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) / 2 ** 24; };
    const w = world();
    const all = [A, B, C, D];
    for (const u of all) await w.enter(u);
    const n = new Map<string, number>();
    for (let i = 0; i < 400; i += 1) {
      const u = all[Math.floor(rand() * 4)]!;
      const x = rand();
      if (x < 0.25) { n.set(u, (n.get(u) ?? 0) + 1); void w.speak(u, n.get(u)!); }
      else if (x < 0.4) void w.hall.hear(u, { k: 'mic', v: rand() < 0.5 });
      else if (x < 0.5) void w.hall.hear(u, { k: 'deaf', v: rand() < 0.5 });
      else if (x < 0.6) void w.hall.hear(u, { k: 'mute', v: { u: all[Math.floor(rand() * 4)]!, on: rand() < 0.5 } });
      else if (x < 0.75) w.hall.hearRule(rule(rand() < 0.2 ? null : rand() < 0.5 ? inTeams(all, (_, k) => k % 2) : openTalk(all)));
      else if (x < 0.8) void w.hall.hear(u, { k: 'again', v: rand() < 0.5 ? 'up' : 'down' });
      else if (x < 0.9) w.later(Math.floor(rand() * 9000));
      if (rand() < 0.4) await w.settle(all.filter(() => rand() < 0.9));
    }
    w.hall.hearRule(rule(openTalk(all)));
    for (const u of all) { await w.hall.hear(u, { k: 'deaf', v: false }); for (const y of all) await w.hall.hear(u, { k: 'mute', v: { u: y, on: false } }); n.set(u, (n.get(u) ?? 0) + 1); await w.speak(u, n.get(u)!); }
    for (let i = 0; i < 4; i += 1) await w.pass(15_000);
    for (const u of all) assert.deepEqual(w.hearing(u), all.filter((y) => y !== u));
  });
});

describe('what goes over the line', () => {
  it('takes only well-formed words', () => {
    assert.equal(readPhoneWord('hi', { mutes: ['x'] }), null);
    assert.equal(readPhoneWord('pub', { n: 1, sdp: 'x', mid: '0' }), null);
    assert.equal(readPhoneWord('pub', { n: 1, sdp: `v=0${'x'.repeat(20_001)}`, mid: '0' }), null);
    assert.equal(readPhoneWord('mic', 'on'), null);
    assert.equal(readPhoneWord('rule', { talk: null }), null);
    assert.deepEqual(readPhoneWord('ans', { n: 3, sdp: SDP, extra: 1 }), { k: 'ans', v: { n: 3, sdp: SDP } });
  });
  it('takes only well-formed rules', () => {
    assert.deepEqual(readTalkWord({ room: ROOM, session: S1, talk: null, more: 1 }), rule(null));
    assert.deepEqual(readTalkWord(JSON.parse(JSON.stringify(rule(inTeams([A], () => 0))))), rule(inTeams([A], () => 0)));
    for (const bad of [null, {}, { room: ROOM, session: S1 }, { room: ROOM, session: S1, talk: { [A]: { say: 'a' } } }, { room: ROOM, session: S1, talk: { [A]: { say: 'much too long', hear: [] } } }]) assert.equal(readTalkWord(bad), null);
  });
  it('writes our wishes for the encoder into the answer, whatever stood there', () => {
    const sdp = ['v=0', 'm=audio 9 UDP/TLS/RTP/SAVPF 111 63', 'a=rtpmap:111 opus/48000/2', 'a=fmtp:111 minptime=10;useinbandfec=1', 'a=rtpmap:63 red/48000/2', 'a=fmtp:63 111/111', 'a=ptime:20', ''].join('\r\n');
    const out = tuneAnswer(sdp);
    assert.match(out, /a=fmtp:111 minptime=10;useinbandfec=1;usedtx=1;stereo=0;sprop-stereo=0;maxaveragebitrate=32000\r\na=ptime:40\r\n/);
    assert.equal(out.match(/a=ptime/g)!.length, 1);
    assert.ok(out.includes('a=fmtp:63 111/111'));
    assert.equal(tuneAnswer(out), out);
    assert.equal(tuneAnswer('v=0'), 'v=0');
  });
});
