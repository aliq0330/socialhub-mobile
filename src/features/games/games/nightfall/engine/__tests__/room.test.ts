import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { RULES } from '../economy.ts';
import { INDUSTRIAL_DISTRICT as MAP } from '../map.ts';
import { BTN, TICK_HZ } from '../movement.ts';
import { SLOT } from '../protocol.ts';
import { goLive, startDriver, startMatch, team } from './harness.ts';
import type { Driver } from './harness.ts';

const siteA = MAP.sites[0] as { x0: number; z0: number; x1: number; z1: number };
const midA = { x: (siteA.x0 + siteA.x1) / 2 + 3, z: (siteA.z0 + siteA.z1) / 2 + 3 };

/** Puts every player except the given ones far away in their spawn, so only the scene's players matter. */
function plantScene(d: Driver): { carrier: number; defender: number } {
  const carrier = team(d, 'attackers').find((id) => d.player(id).bomb) as number;
  const defender = team(d, 'defenders')[0] as number;
  d.place(carrier, midA.x, 0, midA.z, 0);
  return { carrier, defender };
}

describe('nightfall room: lobby and match start', () => {
  it('8 players: teams balanced 4/4, ready → countdown → match, everyone gets the match and snapshots', () => {
    const d = startDriver(8);
    assert.equal(team(d, 'attackers').length, 4);
    assert.equal(team(d, 'defenders').length, 4);
    assert.equal(d.room.join({ name: 'Extra', userId: null, verified: false, rejoin: 'f'.repeat(32) }), null, 'room full');
    for (const id of d.ids.slice(0, 7)) d.room.handle(id, { t: 'ready', on: true });
    d.run(TICK_HZ * 6);
    assert.equal(d.room.phase, 'lobby', 'one player not ready: no start');
    d.room.handle(d.ids[7] as number, { t: 'ready', on: true });
    d.run(2);
    assert.equal(d.room.phase, 'countdown');
    d.run(RULES.countdown * TICK_HZ + 2);
    assert.equal(d.room.phase, 'match');
    for (const id of d.ids) {
      assert.ok(d.inbox.get(id)?.some((m) => m.t === 'match'));
      const s = d.snap(id);
      assert.equal(s.r.ph, 'buy');
      assert.equal(s.me.money, RULES.startMoney);
      assert.equal(s.me.inv[3], 'viper');
    }
    assert.equal(team(d, 'attackers').filter((id) => d.player(id).bomb).length, 1, 'exactly one bomb carrier');
  });

  it('team switch respects the team size', () => {
    const d = startDriver(3, 2);
    const a = team(d, 'attackers');
    assert.equal(a.length, 2);
    d.room.handle(team(d, 'defenders')[0] as number, { t: 'team', team: 'attackers' });
    assert.equal(team(d, 'attackers').length, 2, 'attackers full');
    d.room.handle(a[0] as number, { t: 'team', team: 'defenders' });
    assert.equal(team(d, 'defenders').length, 2);
  });
});

describe('nightfall room: rounds', () => {
  it('buy phase freezes players, buying follows money, zone and side rules', () => {
    const d = startDriver(2, 1);
    startMatch(d);
    const [att] = team(d, 'attackers') as [number];
    const [def] = team(d, 'defenders') as [number];
    const z0 = d.player(att).mv.z;
    d.run(20, () => ({ mz: 1 }));
    assert.equal(d.player(att).mv.z, z0, 'frozen');
    d.room.handle(att, { t: 'buy', item: 'volk' });
    d.room.handle(att, { t: 'buy', item: 'kevlar' });
    d.room.handle(def, { t: 'buy', item: 'volk' });
    d.tick();
    const ev = d.events(att).filter((e) => e.k === 'buy');
    assert.deepEqual(
      ev.map((e) => (e.k === 'buy' ? [e.item, e.ok, e.why] : [])),
      [
        ['volk', false, 'money'],
        ['kevlar', true, null],
      ],
    );
    assert.equal(d.player(att).money, RULES.startMoney - 650);
    assert.equal(d.player(att).armor, 100);
    const dev = d.events(def).find((e) => e.k === 'buy');
    assert.ok(dev && dev.k === 'buy' && dev.why === 'team', 'defenders cannot buy the attacker rifle');
  });

  it('a headshot kills, money and kill feed follow, elimination ends the round for the shooter', () => {
    const d = startDriver(2, 1);
    startMatch(d);
    const [att] = team(d, 'attackers') as [number];
    const [def] = team(d, 'defenders') as [number];
    d.player(att).money = 5000;
    // The heavy pistol kills with one headshot (the starting pistol does not: 95 damage).
    d.room.handle(att, { t: 'buy', item: 'judge' });
    goLive(d);
    // Face each other in the open middle street, 10 m apart.
    d.place(att, -4, 0, 12, 0, 0);
    d.place(def, -4, 0, 2, Math.PI, 0);
    d.run(3);
    const before = d.player(att).money;
    d.tick((id) => (id === att ? { b: BTN.FIRE } : {}));
    d.run(2);
    assert.equal(d.player(def).alive, false, 'defender dead');
    const kill = d.events(att).find((e) => e.k === 'kill');
    assert.ok(kill && kill.k === 'kill' && kill.a === att && kill.v === def && kill.w === 'judge' && kill.hs);
    assert.equal(d.player(att).money, before + 300 + RULES.winReward, "kill reward + round win");
    assert.equal(d.room.roundPhase, 'end');
    assert.equal(d.room.score.attackers, 1);
    const s = d.snap(def);
    assert.equal(s.me.alive, false);
    assert.equal(s.r.why, 'elim');
  });

  it('bullets stop at walls (no damage through the factory block)', () => {
    const d = startDriver(2, 1);
    startMatch(d);
    goLive(d);
    const [att] = team(d, 'attackers') as [number];
    const [def] = team(d, 'defenders') as [number];
    d.place(att, -59, 0, 0, -Math.PI / 2, 0);
    d.place(def, -20, 0, 0, Math.PI / 2, 0);
    d.run(3);
    for (let i = 0; i < 10; i++) {
      d.tick((id) => (id === att ? { b: BTN.FIRE } : {}));
      d.tick();
    }
    assert.equal(d.player(def).hp, 100);
  });

  it('plant (3.2 s, in site only) → bomb explodes after 40 s → attackers win with the bomb', () => {
    const d = startDriver(2, 1);
    startMatch(d);
    goLive(d);
    const { carrier, defender } = plantScene(d);
    d.place(defender, 0, 0, -45);
    // Outside a site: holding use does nothing.
    d.place(carrier, 0, 0, 20);
    d.run(TICK_HZ * 4, (id) => (id === carrier ? { b: BTN.USE } : {}));
    assert.equal(d.room.roundPhase, 'live');
    d.place(carrier, midA.x, 0, midA.z);
    const planted = d.runUntil(() => d.room.roundPhase === 'planted', TICK_HZ * 5, (id) => (id === carrier ? { b: BTN.USE } : {}));
    assert.ok(planted >= Math.floor(RULES.plantTime * TICK_HZ) - 1 && planted <= RULES.plantTime * TICK_HZ + 3, `planted after ${planted} ticks`);
    assert.equal(d.player(carrier).bomb, false);
    assert.equal(d.snap(defender).r.site, 'A');
    const moneyBefore = d.player(defender).money;
    d.place(carrier, 0, 0, 30);
    d.runUntil(() => d.room.roundPhase === 'end', TICK_HZ * 41);
    assert.equal(d.snap(carrier).r.why, 'bomb');
    assert.equal(d.room.score.attackers, 1);
    assert.equal(d.player(defender).alive, true, 'far away from the blast');
    assert.equal(d.player(defender).money, moneyBefore + RULES.lossBase);
  });

  it('defuse with a kit takes 5 s, letting go cancels it; defenders win by defuse', () => {
    const d = startDriver(2, 1);
    startMatch(d);
    const { carrier, defender } = plantScene(d);
    d.room.handle(defender, { t: 'buy', item: 'kit' });
    d.tick();
    assert.equal(d.player(defender).kit, true);
    goLive(d);
    d.place(carrier, midA.x, 0, midA.z);
    d.runUntil(() => d.room.roundPhase === 'planted', TICK_HZ * 5, (id) => (id === carrier ? { b: BTN.USE } : {}));
    d.place(carrier, 0, 0, 30);
    d.place(defender, midA.x + 0.8, 0, midA.z);
    d.run(TICK_HZ * 2, (id) => (id === defender ? { b: BTN.USE } : {}));
    d.run(2);
    assert.equal(d.player(defender).action, null, 'released: cancelled');
    const t = d.runUntil(() => d.room.roundPhase === 'end', TICK_HZ * 8, (id) => (id === defender ? { b: BTN.USE } : {}));
    assert.ok(t >= RULES.defuseKitTime * TICK_HZ - 1 && t <= RULES.defuseKitTime * TICK_HZ + 3, `defused after ${t}`);
    assert.equal(d.snap(defender).r.why, 'defuse');
    assert.equal(d.room.score.defenders, 1);
  });

  it('time runs out without a plant → defenders win; then the next round starts with loss bonus', () => {
    const d = startDriver(2, 1);
    startMatch(d);
    goLive(d);
    const [att] = team(d, 'attackers') as [number];
    const m0 = d.player(att).money;
    d.runUntil(() => d.room.roundPhase === 'end', TICK_HZ * (RULES.roundTime + 1));
    assert.equal(d.snap(att).r.why, 'time');
    assert.equal(d.player(att).money, m0 + RULES.lossBase);
    d.runUntil(() => d.room.roundPhase === 'buy', TICK_HZ * (RULES.endPhase + 1));
    assert.equal(d.room.roundNo, 2);
    assert.equal(d.player(att).alive, true);
  });

  it('sides swap at half time with money reset; 6-6 after 12 rounds is a draw; then back to the lobby', () => {
    const d = startDriver(2, 1);
    startMatch(d);
    const first = team(d, 'attackers')[0] as number;
    // Defenders win every round by time.
    for (let r = 0; r < 6; r++) {
      d.runUntil(() => d.room.roundPhase === 'end', TICK_HZ * 140);
      if (r < 5) d.runUntil(() => d.room.roundPhase === 'buy', TICK_HZ * 10);
    }
    d.runUntil(() => d.room.roundPhase === 'half', TICK_HZ * 10);
    assert.equal(d.player(first).team, 'defenders', 'sides swapped');
    assert.equal(d.room.score.defenders, 0);
    assert.equal(d.room.score.attackers, 6, 'the score follows the players');
    d.runUntil(() => d.room.roundPhase === 'buy', TICK_HZ * 12);
    assert.equal(d.player(first).money, RULES.startMoney);
    // Now the first group defends and wins every round by time: 6-6 after 12 rounds is a draw.
    d.runUntil(() => d.room.phase === 'over', TICK_HZ * 140 * 6);
    const over = d.inbox.get(first)?.find((m) => m.t === 'over');
    assert.ok(over && over.t === 'over' && over.win === null && over.sd === 6 && over.sa === 6, JSON.stringify(over));
    d.runUntil(() => d.room.phase === 'lobby', TICK_HZ * (RULES.overPhase + 2));
  });
});

describe('nightfall room: fairness and anti-cheat', () => {
  it('sending commands faster than 30 Hz does not make a player faster', () => {
    const d = startDriver(2, 1);
    startMatch(d);
    goLive(d);
    const [att, def] = [team(d, 'attackers')[0] as number, team(d, 'defenders')[0] as number];
    d.place(att, -4, 0, 30, 0);
    d.place(def, 4, 0, 30, 0);
    let seq = 1000;
    for (let i = 0; i < TICK_HZ * 2; i++) {
      // The cheater sends 4 commands per tick, the honest player 1.
      d.room.handle(att, { t: 'in', c: [0, 1, 2, 3].map(() => ({ seq: seq++, mx: 0, mz: 1, yaw: 0, pitch: 0, b: 0, slot: -1, rt: d.room.tick })) });
      d.room.handle(def, { t: 'in', c: [{ seq: seq++, mx: 0, mz: 1, yaw: 0, pitch: 0, b: 0, slot: -1, rt: d.room.tick }] });
      d.room.step();
    }
    const cheat = 30 - d.player(att).mv.z;
    const honest = 30 - d.player(def).mv.z;
    assert.ok(cheat <= honest + 0.6, `cheater moved ${cheat} m, honest ${honest} m`);
  });

  it('fire rate and ammo are enforced by the server', () => {
    const d = startDriver(2, 1);
    startMatch(d);
    goLive(d);
    const att = team(d, 'attackers')[0] as number;
    d.place(att, -4, 0, 30, 0, 0.3);
    // Semi-automatic pistol: holding fire shoots once.
    d.run(TICK_HZ, (id) => (id === att ? { b: BTN.FIRE } : {}));
    assert.equal(d.events(att).filter((e) => e.k === 'shot' && e.p === att).length, 1);
    // Tapping as fast as possible: at most one shot per 0.15 s.
    for (let i = 0; i < TICK_HZ; i++) d.tick((id) => (id === att ? { b: i % 2 ? 0 : BTN.FIRE } : {}));
    const shots = d.events(att).filter((e) => e.k === 'shot' && e.p === att).length;
    assert.ok(shots <= 1 + Math.ceil(1 / 0.15) + 1, `shots ${shots}`);
    assert.equal(d.player(att).secondary?.mag, 20 - shots);
  });

  it('enemies behind walls are not sent to the client (no wallhack data)', () => {
    const d = startDriver(2, 1);
    startMatch(d);
    goLive(d);
    const [att, def] = [team(d, 'attackers')[0] as number, team(d, 'defenders')[0] as number];
    d.place(att, -59, 0, 0, -Math.PI / 2);
    d.place(def, -20, 0, 0);
    d.run(2);
    assert.equal(d.snap(att).p.some((p) => p[0] === def), false, 'hidden');
    d.place(def, -4, 0, 2);
    d.place(att, -4, 0, 12, 0);
    d.run(2);
    assert.equal(d.snap(att).p.some((p) => p[0] === def), true, 'in plain sight');
  });

  it('the bomb carrier is not revealed to defenders', () => {
    const d = startDriver(4, 2);
    startMatch(d);
    const def = team(d, 'defenders')[0] as number;
    const att = team(d, 'attackers')[0] as number;
    assert.equal(d.snap(def).b[0], 5);
    assert.equal(d.snap(def).b[4], -1);
    assert.equal(d.snap(att).b[0], 0);
    assert.ok(d.snap(att).b[4] > 0);
  });

  it('reconnect within the grace period keeps the same player, money and team', () => {
    const d = startDriver(4, 2);
    startMatch(d);
    const id = d.ids[0] as number;
    const p = d.player(id);
    p.money = 4321;
    d.room.disconnect(id);
    d.run(TICK_HZ * 10, (pid) => (pid === id ? null : {}));
    const back = d.room.findByRejoin(p.rejoin);
    assert.equal(back?.id, id);
    assert.ok(d.room.reconnect(id));
    d.run(2);
    assert.equal(d.snap(id).me.money, 4321);
    assert.ok(d.inbox.get(id)?.some((m) => m.t === 'match'));
  });

  it('a dead player drops their gun; a teammate with an empty slot picks it up', () => {
    const d = startDriver(3, 2);
    startMatch(d);
    const atts = team(d, 'attackers');
    const [a1, a2] = atts as [number, number];
    const def = team(d, 'defenders')[0] as number;
    d.player(a1).money = 9000;
    d.room.handle(a1, { t: 'buy', item: 'volk' });
    d.tick();
    assert.equal(d.player(a1).primary?.id, 'volk');
    goLive(d);
    d.player(def).money = 9000;
    d.place(a1, -4, 0, 2, Math.PI, 0);
    d.place(def, -4, 0, 12, 0, 0);
    d.place(a2, 6, 0, 30);
    d.run(2);
    d.player(def).slot = SLOT.SECONDARY;
    d.runUntil(() => !d.player(a1).alive, TICK_HZ * 3, (id) => (id === def ? { b: d.room.tick % 2 ? BTN.FIRE : 0 } : {}));
    assert.equal(d.player(a1).alive, false);
    d.place(a2, -4, 0, 2);
    d.run(2);
    assert.equal(d.player(a2).primary?.id, 'volk');
  });
});
