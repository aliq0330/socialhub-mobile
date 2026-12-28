import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { EMOTE_CLIP } from '../../../shared/venue/emotes.ts';
import { PAIR_SECONDS, SIGNING } from '../../avatar/public.ts';
import { layoutOf } from '../../../../tools/venues/chairs.mjs';
import { FLASHES, guestSeats, musicOf, PEN_AT, poseOf, registerAt, registrarAt, shotOf, STEP_SECONDS, WEDDING_TRACKS, type Pose, type Side } from '../engine/ceremony.ts';
import { GIFTS, readCouple, readWeddingHome, readWeddingNow, RINGS, STEPS, weddingTimes, type Step } from '../engine/wedding.ts';

const read = (path: string): string => readFileSync(new URL(`../../../../${path}`, import.meta.url), 'utf8');
const SQL = read('supabase/migrations/20270217000000_weddings.sql');
const STEPS_SQL = read('supabase/migrations/20270301000000_wedding_steps.sql');
const shown = STEPS.filter((s) => s !== 'gather' && s !== 'party');
const SIDES: readonly Side[] = ['a', 'b'];

describe('the ceremony', () => {
  it('has the steps, their order and their seconds from the server', () => {
    const body = /_wedding_seconds\(step.*?case step (.*?)end;/s.exec(STEPS_SQL)![1]!;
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
          // the dance leaves them somewhere else than it began: the body is there already
          const d = Math.hypot(p.x - last.x, p.z - last.z);
          const flash = (step === 'photo' && FLASHES.some((f) => t > f && t < f + 0.15)) || (step === 'dance' && !p.held && t > 40);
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

  it('holds both halves of a movement for two at the same second, at the places they were made for', () => {
    const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
    let danced = 0;
    for (const step of shown) for (const lead of SIDES) for (let t = 0; t <= STEP_SECONDS[step]!; t += 0.1) {
      const [a, b] = SIDES.map((s) => poseOf(step, t, s, lead)!) as [Pose, Pose];
      if (!a.held || !b.held || a.held.clip.startsWith('Signing')) continue;
      const [name, role] = [a.held.clip, b.held.clip].map((c) => /^(\w+)_(lead|follow)$/.exec(c)!.slice(1)) as [string[], string[]];
      assert.equal(name[0], role[0], `${step} at ${t}`);
      assert.notEqual(name[1], role[1]);
      assert.equal(a.held.at, b.held.at);
      const apart = { Kissing: 0.412, Arm_in_arm: 0.574, Salsa_pair: 1.77 }[name[0]!]!;
      assert.ok(Math.abs(far(a, b) - apart) < 0.03, `${step} at ${t.toFixed(1)}: ${far(a, b)}`);
      if (step === 'dance') danced += 0.05;
    }
    assert.ok(danced > 45, `${danced} seconds of dance`);
  });

  it('knows how long the movements in the file are', () => {
    const b = readFileSync(new URL('../../../../assets/avatars/pairs.glb', import.meta.url));
    const j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as { animations: { name: string; samplers: { input: number }[] }[]; accessors: { max: number[] }[] };
    const long = new Map(j.animations.map((a) => [a.name, Math.max(...a.samplers.map((s) => j.accessors[s.input]!.max[0]!))]));
    assert.equal(long.size, 20);
    for (const [name, seconds] of Object.entries(PAIR_SECONDS)) for (const half of ['lead', 'lead.f', 'follow', 'follow.f']) assert.ok(Math.abs(long.get(`${name}_${half}`)! - seconds) < 0.01, `${name}_${half}`);
    for (const half of ['lead', 'lead.f', 'follow', 'follow.f']) assert.ok(Math.abs(long.get(`Signing_${half}`)! - SIGNING.seconds) < 0.01);
  });

  it('lets one after the other sign, on their own line of the page, with the pen on the paper', () => {
    for (const lead of SIDES) {
      const names = (t: number) => registerAt('sign', t, lead).names.map((n) => n.drawn);
      assert.deepEqual(names(0), [0, 0]);
      const all = registerAt('pronounce', 0, lead).names;
      assert.ok(all.every((n) => n.drawn === n.way.length && n.way.every(([x, z]) => Math.abs(x) < 0.19 && Math.abs(z) < 0.11)), 'inside the page');
      assert.ok(Math.max(...all[0]!.way.map((p) => p[1])) < Math.min(...all[1]!.way.map((p) => p[1])) + 0.03, 'one name over the other');
      assert.deepEqual(names(PEN_AT.b), [all[0]!.way.length, 0]);
      for (const [i, s] of SIDES.entries()) for (let t = PEN_AT[s] + SIGNING.begin + 0.2; t < PEN_AT[s] + SIGNING.end; t += 0.3) {
        const pose = poseOf('sign', t, s, lead)!;
        assert.ok(pose.movement === 'sit' && pose.held?.clip.startsWith('Signing'), `${s} at ${t}`);
        const r = registerAt('sign', t, lead);
        const [x, z] = r.names[i]!.way[Math.min(r.names[i]!.way.length - 1, Math.floor(r.names[i]!.drawn))]!;
        assert.ok(Math.hypot(r.x + x - r.pen.x, r.z + z - r.pen.z) < 0.012, 'the ink comes out of the pen');
        assert.ok(Math.abs(r.pen.y - r.y) < 1e-6 && r.pen.held === 1);
      }
    }
    assert.ok(registerAt('witness', 5, 'a').names.every((n) => n.drawn === 0) && registerAt('party', 0, 'a').names.every((n) => n.drawn > 90));
  });

  it('brings the registrar round the table to shake hands with both', () => {
    for (const lead of SIDES) {
      const met = new Set<string>();
      for (let t = 0; t < STEP_SECONDS.pronounce!; t += 0.1) {
        const her = registrarAt('pronounce', t);
        if (!her.held) continue;
        const s = SIDES.find((x) => poseOf('pronounce', t, x, lead)!.held)!;
        const one = poseOf('pronounce', t, s, lead)!;
        assert.equal(her.held.at, one.held!.at);
        assert.ok(Math.abs(Math.hypot(her.x - one.x, her.z - one.z) - 1.194) < 0.02);
        met.add(s);
      }
      assert.deepEqual([...met].sort(), ['a', 'b']);
    }
  });

  it('walks nobody through the furniture, and every movement has a clip', () => {
    const solids = layoutOf('wedding-registry-office')!.colliders;
    for (const step of shown) for (const side of [...SIDES, 'registrar'] as const) for (const lead of SIDES) for (let t = 0; t <= STEP_SECONDS[step]!; t += 0.25) {
      const p = side === 'registrar' ? registrarAt(step, t) : poseOf(step, t, side, lead)!;
      const hit = solids.find((s) => p.x > s.minX && p.x < s.maxX && p.z > s.minZ && p.z < s.maxZ);
      assert.ok(!hit, `${step} ${side} at ${t} s stands in ${JSON.stringify(hit)}`);
      if (p.animation && p.animation !== 'idle') assert.ok(EMOTE_CLIP[p.animation], p.animation);
    }
  });

  it('keeps the registrar out of the couple\'s way, and never lets her jump', () => {
    let last: Pose | null = null;
    for (const step of ['sign', 'pronounce', 'dance', 'bouquet'] as const) for (let t = 0; t <= STEP_SECONDS[step]!; t += 0.1) {
      const her = registrarAt(step, t);
      if (last) assert.ok(Math.hypot(her.x - last.x, her.z - last.z) < 0.2, `${step} at ${t.toFixed(1)}`);
      last = her;
      for (const lead of SIDES) for (const s of SIDES) {
        const p = poseOf(step, t, s, lead)!;
        assert.ok(p.movement === 'sit' || Math.hypot(her.x - p.x, her.z - p.z) > 0.42, `${step} ${s} at ${t.toFixed(1)}`);
      }
    }
  });

  it('keeps every camera inside the hall and out of the furniture', () => {
    for (const step of shown) for (const lead of SIDES) for (let t = 0; t <= STEP_SECONDS[step]!; t += 0.5) {
      const s = shotOf(step, t, lead)!;
      assert.ok(Math.abs(s.eye.x) < 11.6 && Math.abs(s.eye.z) < 14.6 && s.eye.y > 1.2 && s.eye.y < 3, `${step} at ${t}`);
      assert.ok(s.wide >= (step === 'sign' ? 0.5 : 1) && Math.hypot(s.eye.x - s.at.x, s.eye.z - s.at.z) > (step === 'sign' ? 0.85 : 1.4), `${step} at ${t}`);
    }
    assert.equal(shotOf('party', 3, 'a'), null);
  });

  it('plays music that is there, round and round before and after', () => {
    for (const step of STEPS) assert.ok(WEDDING_TRACKS[musicOf(step, 0, 0).id] > 0);
    assert.ok(WEDDING_TRACKS.bridal >= STEP_SECONDS.entrance! && WEDDING_TRACKS.merengue >= STEP_SECONDS.dance!);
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
