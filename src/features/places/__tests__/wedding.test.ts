import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { EMOTE_CLIP } from '../../../shared/venue/emotes.ts';
import { layoutOf } from '../../../../tools/venues/chairs.mjs';
import { FLASHES, guestSeats, HOLD_APART, musicOf, poseOf, registrarDoes, REGISTRAR, shotOf, STEP_SECONDS, WEDDING_TRACKS, type Side } from '../engine/ceremony.ts';
import { GIFTS, readCouple, readWeddingHome, readWeddingNow, RINGS, STEPS, weddingTimes, type Step } from '../engine/wedding.ts';

const read = (path: string): string => readFileSync(new URL(`../../../../${path}`, import.meta.url), 'utf8');
const SQL = read('supabase/migrations/20270217000000_weddings.sql');
const shown = STEPS.filter((s) => s !== 'gather' && s !== 'party');
const SIDES: readonly Side[] = ['a', 'b'];

describe('the ceremony', () => {
  it('has the steps, their order and their seconds from the server', () => {
    const body = /_wedding_seconds\(step.*?case step (.*?)end;/s.exec(SQL)![1]!;
    const seconds = Object.fromEntries([...body.matchAll(/when '(\w+)' then (\d+)/g)].map((m) => [m[1]!, Number(m[2])]));
    assert.deepEqual(seconds, Object.fromEntries(STEPS.filter((s) => STEP_SECONDS[s] !== null).map((s) => [s, STEP_SECONDS[s]])));
    const next = /_wedding_next\(step.*?case step (.*?)end;/s.exec(SQL)![1]!;
    for (const m of next.matchAll(/when '(\w+)' then '(\w+)'/g)) assert.ok(STEPS.includes(m[1] as Step) && STEPS.includes(m[2] as Step), m[0]);
  });

  it('leads both without a jump: nobody goes faster than a walk inside a step', () => {
    for (const step of shown) {
      for (const side of SIDES) {
        let last = poseOf(step, 0, side, 'a')!;
        for (let t = 0.1; t <= STEP_SECONDS[step]!; t += 0.1) {
          const p = poseOf(step, t, side, 'a')!;
          const d = Math.hypot(p.x - last.x, p.z - last.z);
          const flash = step === 'photo' && FLASHES.some((f) => t > f && t < f + 0.15);
          assert.ok(flash || d < 0.2, `${step} ${side} at ${t.toFixed(1)} s: ${d.toFixed(2)} m in a tenth of a second`);
          last = p;
        }
      }
    }
  });

  it('goes on where the step before ended', () => {
    const order: Step[] = ['entrance', 'speech', 'ask_a', 'yes_a', 'ask_b', 'yes_b', 'witness', 'sign', 'pronounce', 'dance', 'bouquet'];
    order.slice(1).forEach((step, i) => {
      for (const side of SIDES) {
        const end = poseOf(order[i]!, STEP_SECONDS[order[i]!]!, side, 'b')!;
        const begin = poseOf(step, 0, side, 'b')!;
        assert.ok(Math.hypot(end.x - begin.x, end.z - begin.z) < 0.6, `${order[i]} -> ${step}`);
      }
    });
  });

  it('holds the two exactly as far apart as the dance was made for, face to face', () => {
    assert.match(read('tools/avatars/build_clips.py'), new RegExp(`HOLD_APART = ${HOLD_APART}\\b`));
    for (let t = 6; t <= 50; t += 1) {
      const a = poseOf('dance', t, 'a', 'a')!;
      const b = poseOf('dance', t, 'b', 'a')!;
      assert.ok(Math.abs(Math.hypot(a.x - b.x, a.z - b.z) - HOLD_APART) < 1e-9);
      assert.ok(Math.abs(Math.sin(a.rot) * (b.x - a.x) + Math.cos(a.rot) * (b.z - a.z) - HOLD_APART) < 1e-9, 'a looks at b');
      assert.deepEqual([a.animation, b.animation], ['slowDance', 'slowFollow']);
    }
  });

  it('walks nobody through the furniture, and every movement has a clip', () => {
    const solids = layoutOf('wedding-registry-office')!.colliders;
    for (const step of shown) for (const side of SIDES) for (const lead of SIDES) for (let t = 0; t <= STEP_SECONDS[step]!; t += 0.25) {
      const p = poseOf(step, t, side, lead)!;
      const hit = solids.find((s) => p.x > s.minX && p.x < s.maxX && p.z > s.minZ && p.z < s.maxZ);
      assert.ok(!hit, `${step} ${side} at ${t} s stands in ${JSON.stringify(hit)}`);
      if (p.animation && p.animation !== 'idle') assert.ok(EMOTE_CLIP[p.animation], p.animation);
    }
    for (const step of STEPS) assert.ok(registrarDoes(step, 5) === 'idle' || EMOTE_CLIP[registrarDoes(step, 5)]);
    assert.ok(!solids.some((s) => REGISTRAR.x > s.minX && REGISTRAR.x < s.maxX && REGISTRAR.z > s.minZ && REGISTRAR.z < s.maxZ));
  });

  it('keeps every camera inside the hall and out of the furniture', () => {
    for (const step of shown) for (const lead of SIDES) for (let t = 0; t <= STEP_SECONDS[step]!; t += 0.5) {
      const s = shotOf(step, t, lead)!;
      assert.ok(Math.abs(s.eye.x) < 11.6 && Math.abs(s.eye.z) < 14.6 && s.eye.y > 1.2 && s.eye.y < 3, `${step} at ${t}`);
      assert.ok(s.wide > 1 && Math.hypot(s.eye.x - s.at.x, s.eye.z - s.at.z) > 1.4, `${step} at ${t}`);
    }
    assert.equal(shotOf('party', 3, 'a'), null);
  });

  it('plays music that is there, round and round before and after', () => {
    for (const step of STEPS) assert.ok(WEDDING_TRACKS[musicOf(step, 0, 0).id] > 0);
    assert.ok(WEDDING_TRACKS.bridal >= STEP_SECONDS.entrance! && WEDDING_TRACKS.waltz >= STEP_SECONDS.dance!);
    assert.equal(musicOf('party', 1000, 1000 + 400_000).startedAt, 1000 + 2 * 197_700);
  });
});

describe('the guests', () => {
  it('are led to chairs of their own, the best view first', () => {
    const seats = guestSeats(layoutOf('wedding-registry-office')!.seats);
    assert.ok(seats.length >= 20 && new Set(seats).size === seats.length && seats.every((id) => id.startsWith('guest')));
  });
});

describe('weddings, as the server tells them', () => {
  it('need the bond "Can Dost"', () => {
    const from = /id: 'dear', from: (\d+)/.exec(read('src/features/games/engine/bond.ts'))![1]!;
    assert.match(SQL, new RegExp(`_wedding_need\\(\\)[^$]*\\$\\$ select ${from} \\$\\$`));
  });

  it('sell the rings and presents of the app', () => {
    for (const id of [...RINGS, ...GIFTS, 'wedding_hall']) assert.ok(SQL.includes(`('${id}', `), id);
  });

  it('put the clock of the server into the time of the phone, and survive nonsense', () => {
    const now = Date.parse('2027-01-01T12:00:00Z');
    const w = readWeddingNow({ now: '2027-01-01T12:00:10Z', step: 'dance', step_at: '2027-01-01T12:00:00Z', a: { id: '1', username: 'a' }, b: { id: '2', username: 'b' }, here: [true, false], bouquet_to: { id: '3', username: 'c' } }, now)!;
    assert.equal(w.stepAt, now - 10_000);
    assert.deepEqual([w.step, w.here, w.bouquetTo], ['dance', [true, false], '3']);
    assert.equal(readWeddingNow(null, now), null);
    assert.equal(readWeddingNow({ step: 'what' }, now)!.step, 'gather');
    const h = readWeddingHome({}, now);
    assert.deepEqual([h.couple, h.wedding, h.asked, h.askedMe, h.invitations], [null, null, null, [], []]);
    assert.equal(readCouple(null), null);
    assert.equal(readCouple({ status: 'married', partner: { id: '2', username: 'deniz' } })!.username, 'deniz');
  });

  it('offers whole and half hours that are still to come', () => {
    const now = new Date(2027, 0, 1, 20, 10).getTime();
    assert.deepEqual(weddingTimes(0, now).map((d) => `${d.getHours()}:${d.getMinutes()}`), ['20:30', '21:0', '21:30', '22:0', '22:30', '23:0', '23:30']);
    assert.equal(weddingTimes(1, now)[0]!.getHours(), 10);
  });
});
