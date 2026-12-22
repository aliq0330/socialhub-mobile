import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { applyArmor, lineOfSight, playerHitBoxes, rayBox, stepGrenade } from '../combat.ts';
import type { GrenadeState } from '../combat.ts';
import { RULES, lossReward } from '../economy.ts';
import { INDUSTRIAL_DISTRICT as MAP, PROP_BOUNDS, collisionBoxes, inRect, siteAt } from '../map.ts';
import type { PropId } from '../map.ts';
import { BTN, DT, HEIGHT_STAND, SPEED_RUN, blockedAt, newMoveState, stepMove } from '../movement.ts';
import type { MoveState } from '../movement.ts';
import { cleanCode, cleanName, parseClientMsg } from '../protocol.ts';
import { WEAPONS, inaccuracy, recoilOffset } from '../weapons.ts';

const boxes = collisionBoxes(MAP);
const free = { weaponSpeed: 1, frozen: false };
const go = (s: MoveState, ticks: number, c: { mx?: number; mz?: number; yaw?: number; b?: number } = {}) => {
  for (let i = 0; i < ticks; i++) stepMove(s, { seq: i, mx: c.mx ?? 0, mz: c.mz ?? 0, yaw: c.yaw ?? s.yaw, pitch: 0, b: c.b ?? 0, slot: -1 }, boxes, free);
};

/** Walkable cells reached from the team's spawns by actually running the movement code (1 m grid, no jumping). */
function reachable(team: 'attackers' | 'defenders'): { x: number; y: number; z: number }[] {
  const near = (x: number, z: number) => boxes.filter((b) => b.min[0] < x + 4 && b.max[0] > x - 4 && b.min[2] < z + 4 && b.max[2] > z - 4);
  const key = (x: number, y: number, z: number) => `${Math.round(x)},${Math.round(y * 2)},${Math.round(z)}`;
  const seen = new Map<string, { x: number; y: number; z: number }>();
  const queue: { x: number; y: number; z: number }[] = [];
  for (const sp of MAP.spawns[team]) {
    const p = { x: sp.x, y: 0, z: sp.z };
    seen.set(key(p.x, p.y, p.z), p);
    queue.push(p);
  }
  while (queue.length) {
    const p = queue.shift() as { x: number; y: number; z: number };
    const local = near(p.x, p.z);
    for (let d = 0; d < 8; d++) {
      const yaw = (d * Math.PI) / 4;
      const s = newMoveState(p.x, p.y, p.z, yaw);
      for (let n = 0; n < 40; n++) {
        stepMove(s, { seq: 0, mx: 0, mz: 1, yaw, pitch: 0, b: 0, slot: -1 }, n < 8 ? local : boxes, free);
        if (s.onGround && (Math.hypot(s.x - p.x, s.z - p.z) >= 1.05 || n > 14)) break;
      }
      if (!s.onGround) continue;
      const k = key(s.x, s.y, s.z);
      if (!seen.has(k)) {
        const np = { x: s.x, y: s.y, z: s.z };
        seen.set(k, np);
        queue.push(np);
      }
    }
  }
  return [...seen.values()];
}

describe('nightfall map', () => {
  it('no spawn point is inside a solid box, and every spawn is in its buy zone', () => {
    for (const team of ['attackers', 'defenders'] as const)
      for (const sp of MAP.spawns[team]) {
        assert.equal(blockedAt(boxes, sp.x, 0.01, sp.z, HEIGHT_STAND), false, `${team} spawn ${sp.x},${sp.z}`);
        assert.ok(inRect(MAP.buyZones[team], sp.x, sp.z), `${team} spawn ${sp.x},${sp.z} outside buy zone`);
      }
  });

  it('prop collision boxes match the built models (props.json)', () => {
    const read = (p: string) => JSON.parse(readFileSync(new URL(`../../../../../../../assets/nightfall/${p}/props.json`, import.meta.url), 'utf8')) as Record<string, { min: number[]; max: number[] }>;
    const json = { ...read('models/props'), ...read('maps/bazaar'), ...read('maps/glacier') };
    for (const id of Object.keys(PROP_BOUNDS) as PropId[]) {
      const m = json[id];
      assert.ok(m, `props.json has ${id}`);
      for (let i = 0; i < 3; i++) {
        assert.ok(Math.abs((m.min[i] as number) - PROP_BOUNDS[id].min[i]!) < 0.011, `${id} min[${i}]`);
        assert.ok(Math.abs((m.max[i] as number) - PROP_BOUNDS[id].max[i]!) < 0.011, `${id} max[${i}]`);
      }
    }
  });

  for (const team of ['attackers', 'defenders'] as const) {
    it(`${team} can walk from their spawn to both bomb sites`, () => {
      const cells = reachable(team);
      assert.ok(cells.length > 3000, `only ${cells.length} cells reachable`);
      for (const site of MAP.sites) {
        const onSite = cells.filter((c) => siteAt(MAP, c.x, c.z, c.y) === site.id);
        assert.ok(onSite.length > 60, `site ${site.id}: ${onSite.length} cells`);
      }
      // The other team's spawn is reachable too (no sealed halves).
      const other = team === 'attackers' ? 'defenders' : 'attackers';
      assert.ok(cells.some((c) => inRect(MAP.buyZones[other], c.x, c.z)));
    });
  }
});

describe('nightfall movement', () => {
  it('runs at the running speed and stops at a wall', () => {
    const s = newMoveState(0, 0, 20, 0);
    go(s, 30, { mz: 1 });
    assert.ok(Math.abs(Math.hypot(s.vx, s.vz) - SPEED_RUN) < 0.05);
    assert.ok(s.z < 20 - 4 && s.z > 20 - 5);
    // Perimeter wall south of the attacker spawn.
    const w = newMoveState(0, 0, 50, Math.PI);
    go(w, 90, { mz: 1 });
    assert.ok(w.z < 52 && w.z > 50, `z ${w.z}`);
  });

  it('jumps about one metre and lands', () => {
    const s = newMoveState(0, 0, 20, 0);
    let top = 0;
    stepMove(s, { seq: 0, mx: 0, mz: 0, yaw: 0, pitch: 0, b: BTN.JUMP, slot: -1 }, boxes, free);
    for (let i = 0; i < 40; i++) {
      stepMove(s, { seq: 0, mx: 0, mz: 0, yaw: 0, pitch: 0, b: 0, slot: -1 }, boxes, free);
      top = Math.max(top, s.y);
    }
    assert.ok(top > 0.9 && top < 1.15, `top ${top}`);
    assert.equal(s.onGround, true);
    assert.equal(s.y, 0);
  });

  it('is deterministic (the phone predicts exactly what the server computes)', () => {
    const a = newMoveState(-6, 0, 40, 0.3);
    const b = newMoveState(-6, 0, 40, 0.3);
    for (let i = 0; i < 200; i++) {
      const c = { seq: i, mx: Math.sin(i / 7), mz: 1, yaw: 0.3 + i * 0.01, pitch: 0, b: i % 50 === 0 ? BTN.JUMP : i > 120 ? BTN.CROUCH : 0, slot: -1 };
      stepMove(a, c, boxes, free);
      stepMove(b, { ...c }, boxes, free);
    }
    assert.deepEqual(a, b);
  });

  it('cannot stand up under a low ceiling and moves slowly crouched', () => {
    const s = newMoveState(0, 0, 20, 0);
    go(s, 30, { mz: 1, b: BTN.CROUCH });
    assert.ok(Math.hypot(s.vx, s.vz) < 2.1);
    assert.equal(s.crouch, 1);
  });

  it('a frozen player (buy time) does not move', () => {
    const s = newMoveState(0, 0, 20, 0);
    for (let i = 0; i < 30; i++) stepMove(s, { seq: i, mx: 1, mz: 1, yaw: 0, pitch: 0, b: BTN.JUMP, slot: -1 }, boxes, { weaponSpeed: 1, frozen: true });
    assert.equal(s.x, 0);
    assert.equal(s.z, 20);
  });

  it('climbs the control-room stairs to the upper floor', () => {
    // Stairs go west along z -9.4..-6.15 from x ≈ -12.6, floor at 3.6.
    const s = newMoveState(-12.6, 0, -7.8, Math.PI / 2);
    go(s, 90, { mz: 1 });
    assert.ok(s.y > 3, `y ${s.y} x ${s.x}`);
  });
});

describe('nightfall combat', () => {
  it('ray/box and hitboxes', () => {
    assert.equal(rayBox({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 }, [-1, -1, -6], [1, 1, -5], 100), 5);
    assert.equal(rayBox({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }, [-1, -1, -6], [1, 1, -5], 100), -1);
    const hb = playerHitBoxes(0, 0, 0, 0);
    assert.deepEqual(
      hb.map((h) => h.group),
      ['head', 'chest', 'stomach', 'legs'],
    );
    assert.ok(Math.abs((hb[0] as { max: number[] }).max[1]! - 1.8) < 1e-9);
  });

  it('armour absorbs body damage, the helmet head damage', () => {
    assert.deepEqual(applyArmor(100, 'chest', 0.775, 0, false), { health: 100, armor: 0 });
    const k = applyArmor(100, 'chest', 0.775, 100, false);
    assert.equal(k.health, 78);
    assert.ok(k.armor > 0);
    assert.equal(applyArmor(140, 'head', 0.775, 100, false).health, 140);
    assert.ok(applyArmor(140, 'head', 0.775, 100, true).health < 140);
    assert.equal(applyArmor(50, 'legs', 0.5, 100, true).health, 50);
  });

  it('weapons: moving is less accurate, spraying kicks up', () => {
    const ak = WEAPONS.volk;
    const still = inaccuracy(ak, { speed01: 0, air: false, crouch: 0, aiming: false, bloom: 0 });
    const run = inaccuracy(ak, { speed01: 1, air: false, crouch: 0, aiming: false, bloom: 0 });
    assert.ok(run > still * 10);
    const [, p10] = recoilOffset(ak, 10);
    assert.ok(p10 > 0.05);
    const scoped = inaccuracy(WEAPONS.longbow, { speed01: 0, air: false, crouch: 0, aiming: true, bloom: 0 });
    const hip = inaccuracy(WEAPONS.longbow, { speed01: 0, air: false, crouch: 0, aiming: false, bloom: 0 });
    assert.ok(scoped < hip / 20);
  });

  it('a grenade falls, bounces and comes to rest on the ground', () => {
    const g: GrenadeState = { id: 1, kind: 'he', owner: 1, x: 0, y: 1.5, z: 20, vx: 0, vy: 4, vz: -8, age: 0, cloud: 0, bounced: false, rest: false };
    for (let i = 0; i < 150; i++) stepGrenade(g, boxes, DT, new Set());
    assert.equal(g.rest, true);
    assert.ok(Math.abs(g.y - 0.06) < 0.05, `y ${g.y}`);
    assert.ok(g.bounced);
  });

  it('walls block line of sight', () => {
    // Through the W factory block.
    assert.equal(lineOfSight(boxes, { x: -60, y: 1.6, z: 0 }, { x: -20, y: 1.6, z: 0 }), false);
    assert.equal(lineOfSight(boxes, { x: 0, y: 1.6, z: 30 }, { x: 0, y: 1.6, z: 20 }), true);
  });
});

describe('nightfall protocol', () => {
  it('rejects malformed and hostile messages', () => {
    assert.equal(parseClientMsg('nope'), null);
    assert.equal(parseClientMsg('{"t":"in","c":[[1,5,0,0,0,0,-1,0]]}'), null, 'move > 1');
    assert.equal(parseClientMsg('{"t":"in","c":[[1,0,0,0,0,999,-1,0]]}'), null, 'buttons');
    assert.equal(parseClientMsg('{"t":"in","c":[[1,0,0,0,0,0,-1]]}'), null, 'short');
    assert.equal(parseClientMsg('{"t":"in","c":[[1,0,0,"x",0,0,-1,0]]}'), null, 'string');
    assert.equal(parseClientMsg('{"t":"buy","item":"rocket"}'), null);
    assert.equal(parseClientMsg('x'.repeat(5000)), null);
    assert.deepEqual(parseClientMsg('{"t":"buy","item":"volk"}'), { t: 'buy', item: 'volk' });
    const ok = parseClientMsg('{"t":"in","c":[[3,0.5,-1,1.2,0.1,9,0,120.5]]}');
    assert.ok(ok && ok.t === 'in' && ok.c[0]?.seq === 3);
  });

  it('cleans names and room codes', () => {
    assert.equal(cleanName('  Ayşe <script>  '), 'Ayşe script');
    assert.equal(cleanName('a'), null);
    assert.equal(cleanName('x'.repeat(40))?.length, 16);
    assert.equal(cleanCode('ab12c'), 'AB12C');
    assert.equal(cleanCode('AB12'), null);
  });

  it('loss bonus grows with a losing streak and is capped', () => {
    assert.equal(lossReward(0), RULES.lossBase);
    assert.equal(lossReward(1), RULES.lossBase + RULES.lossStep);
    assert.equal(lossReward(10), RULES.lossMax);
  });
});
