import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { BOT_LEVELS, BOT_NAMES, chooseBuys, createBrain } from '../bots.ts';
import { createRng } from '../math.ts';
import { RULES } from '../economy.ts';
import { INDUSTRIAL_DISTRICT as MAP } from '../map.ts';
import { Matchmaker } from '../matchmaker.ts';
import { getNav, nearestNode, nodesIn, path } from '../nav.ts';
import { TICK_HZ } from '../movement.ts';
import { parseClientMsg } from '../protocol.ts';
import type { BotLevel, ServerMsg } from '../protocol.ts';
import { NightfallRoom } from '../room.ts';
import type { RoomPlayer } from '../room.ts';
import { WEAPONS } from '../weapons.ts';

const guest = (n: number) => ({ name: `Human ${n}`, userId: null, verified: false, rejoin: n.toString(16).padStart(32, '0') });

function botRoom(level: BotLevel, size = 4, seed = 11) {
  const inbox: ServerMsg[] = [];
  const room = new NightfallRoom({ code: 'BOT01', priv: true, size, seed, mode: 'bots', level }, (_id, m) => inbox.push(m));
  const id = room.join(guest(1)) as number;
  return { room, id, inbox };
}

describe('nightfall bots: protocol', () => {
  it('parses solo and level messages and refuses nonsense', () => {
    assert.deepEqual(parseClientMsg('{"t":"solo","mode":"bots","level":"hard","size":4}'), { t: 'solo', mode: 'bots', level: 'hard', size: 4, map: 'industrial' });
    assert.deepEqual(parseClientMsg('{"t":"solo","mode":"training","level":"nope","size":4}'), { t: 'solo', mode: 'training', level: 'medium', size: 4, map: 'industrial' });
    assert.equal(parseClientMsg('{"t":"solo","mode":"normal","level":"easy","size":4}'), null);
    assert.deepEqual(parseClientMsg('{"t":"level","level":"easy"}'), { t: 'level', level: 'easy' });
    assert.equal(parseClientMsg('{"t":"level","level":"godlike"}'), null);
  });
  it('knows the three difficulty levels and enough names', () => {
    assert.deepEqual([...BOT_LEVELS], ['easy', 'medium', 'hard']);
    assert.ok(new Set(BOT_NAMES).size >= 16);
  });
});

describe('nightfall bots: walk graph', () => {
  const nav = getNav(MAP);
  it('is built once and cached', () => assert.equal(getNav(MAP), nav));
  it('has ground nodes in both spawn areas and a route between them', () => {
    assert.ok(nav.nodes.length > 1000);
    const a = MAP.spawns.attackers[0] as { x: number; z: number };
    const d = MAP.spawns.defenders[0] as { x: number; z: number };
    const from = nearestNode(nav.nodes, a.x, 0, a.z);
    const to = nearestNode(nav.nodes, d.x, 0, d.z);
    const route = path(nav.nodes, from, to);
    assert.ok(route.length > 5, 'a route exists');
    assert.equal(route[route.length - 1], to);
  });
  it('finds ground nodes inside a rectangle only', () => {
    const s = MAP.sites[0] as { x0: number; z0: number; x1: number; z1: number };
    const ids = nodesIn(nav.nodes, s.x0, s.z0, s.x1, s.z1);
    assert.ok(ids.length > 0);
    for (const i of ids) {
      const n = nav.nodes[i] as { x: number; z: number; y: number };
      assert.ok(n.x >= s.x0 && n.x <= s.x1 && n.z >= s.z0 && n.z <= s.z1 && n.y < 0.6);
    }
  });
});

describe('nightfall bots: shopping', () => {
  const rich = { money: 9000, armor: 0, helmet: false, kit: false, primary: null, secondary: 'viper' as const };
  it('never spends more than it has and only buys what its team may buy', () => {
    for (const level of BOT_LEVELS) {
      for (const team of ['attackers', 'defenders'] as const) {
        for (const money of [0, 800, 2000, 4500, 9000]) {
          const items = chooseBuys(level, team, { ...rich, money }, 3, createRng(5));
          let cost = 0;
          for (const i of items) {
            if (i in WEAPONS) cost += WEAPONS[i as keyof typeof WEAPONS].price;
          }
          assert.ok(cost <= money, `${level}/${team}/${money}: ${items.join(',')} costs ${cost}`);
        }
      }
    }
  });
  it('a rich bot buys a rifle', () => {
    const items = chooseBuys('hard', 'attackers', rich, 4, createRng(1));
    assert.ok(items.some((i) => i === 'volk' || i === 'talon'), items.join(','));
  });
});

describe('nightfall bots: room in bots mode', () => {
  it('one ready human starts the match; both teams are filled with bots', () => {
    const { room, id, inbox } = botRoom('medium', 4);
    assert.equal(room.humanCount(), 1);
    room.handle(id, { t: 'ready', on: true });
    for (let i = 0; i < TICK_HZ * 8 && room.phase !== 'match'; i++) room.step();
    assert.equal(room.phase, 'match');
    const all = [...room.players.values()];
    assert.equal(all.length, 8);
    assert.equal(all.filter((p) => p.team === 'attackers').length, 4);
    assert.equal(all.filter((p) => p.team === 'defenders').length, 4);
    assert.equal(all.filter((p) => p.bot).length, 7);
    assert.equal(room.playerCount, 1, 'only people are counted');
    const info = inbox.find((m) => m.t === 'match');
    assert.ok(info && info.t === 'match');
    assert.equal(info.mode, 'bots');
    assert.equal(info.roster.filter((r) => r.bot).length, 7);
    assert.equal(new Set(all.map((p) => p.name)).size, 8, 'names are unique');
  });

  it('the difficulty can be changed in the lobby and shows in the lobby state', () => {
    const { room, id, inbox } = botRoom('easy');
    room.handle(id, { t: 'level', level: 'hard' });
    room.step();
    const lobby = [...inbox].reverse().find((m) => m.t === 'lobby');
    assert.ok(lobby && lobby.t === 'lobby');
    assert.equal(lobby.room.mode, 'bots');
    assert.equal(lobby.room.level, 'hard');
    room.handle(id, { t: 'ready', on: true });
    for (let i = 0; i < TICK_HZ * 8 && room.phase !== 'match'; i++) room.step();
    const bot = [...room.players.values()].find((p) => p.bot) as RoomPlayer;
    assert.equal(bot.bot?.level, 'hard');
  });

  it('bots buy in the buy phase and the round goes live', () => {
    const { room, id } = botRoom('medium');
    room.handle(id, { t: 'ready', on: true });
    for (let i = 0; i < TICK_HZ * 40; i++) room.step();
    assert.equal(room.phase, 'match');
    const bots = [...room.players.values()].filter((p) => p.bot);
    assert.ok(bots.some((b) => b.armor > 0 || b.money < RULES.startMoney), 'somebody spent money in the buy phase');
  });

  it('a person who joins a running bot match takes a bot seat and still gets the match message', () => {
    const { room, id, inbox } = botRoom('medium');
    room.handle(id, { t: 'ready', on: true });
    for (let i = 0; i < TICK_HZ * 8 && room.phase !== 'match'; i++) room.step();
    const before = room.players.size;
    const id2 = room.join(guest(2));
    assert.notEqual(id2, null);
    // The hub wires the socket after join() returns, so nothing could be sent inside join(): the next tick must deliver it.
    assert.ok(!inbox.some((m) => m.t === 'match' && m.you === id2));
    room.step();
    assert.ok(inbox.some((m) => m.t === 'match' && m.you === id2), 'the joiner got the match message');
    assert.equal(room.players.size, before, 'a bot made room');
    assert.equal(room.humanCount(), 2);
    assert.equal([...room.players.values()].filter((p) => p.bot).length, 6);
  });

  it('going back to the lobby removes the bots', () => {
    const { room, id } = botRoom('easy', 2);
    room.handle(id, { t: 'ready', on: true });
    for (let i = 0; i < TICK_HZ * 8 && room.phase !== 'match'; i++) room.step();
    assert.ok([...room.players.values()].some((p) => p.bot));
    room.backToLobby();
    assert.equal([...room.players.values()].filter((p) => p.bot).length, 0);
    assert.equal(room.phase, 'lobby');
  });
});

describe('nightfall bots: difficulty ladder', () => {
  /** Headless 4v4 with the people removed: attackers play at one level, defenders at another. Returns kills by side. */
  function duel(la: BotLevel, ld: BotLevel, seed: number, rounds: number): { a: number; d: number } {
    const room = new NightfallRoom({ code: 'LAD01', priv: true, size: 4, seed: seed * 977, mode: 'bots', level: 'medium' }, () => undefined);
    const id = room.join(guest(1)) as number;
    room.handle(id, { t: 'ready', on: true });
    let started = false;
    let won = 0;
    for (let t = 0; t < TICK_HZ * 60 * 12 && won < rounds; t++) {
      room.step();
      if (room.phase === 'match' && !started) {
        started = true;
        room.leave(id);
        room.addBot('attackers');
        for (const p of room.players.values()) {
          if (p.bot) p.bot = createBrain(p.team === 'attackers' ? la : ld, p.id * 131 + seed, p.id);
        }
      }
      won = room.score.attackers + room.score.defenders;
    }
    let a = 0;
    let d = 0;
    for (const p of room.players.values()) if (p.team === 'attackers') a += p.kills; else d += p.kills;
    return { a, d };
  }

  it('a hard team out-fights an easy team on either side', () => {
    const h1 = duel('hard', 'easy', 1, 3);
    assert.ok(h1.a > h1.d, `hard attackers vs easy defenders: ${h1.a}:${h1.d}`);
    const h2 = duel('easy', 'hard', 2, 3);
    assert.ok(h2.d > h2.a, `easy attackers vs hard defenders: ${h2.a}:${h2.d}`);
  });
});

describe('nightfall training range', () => {
  function range() {
    const inbox: ServerMsg[] = [];
    const room = new NightfallRoom({ code: 'TRN01', priv: true, size: 4, seed: 5, mode: 'training', level: 'medium' }, (_id, m) => inbox.push(m));
    const id = room.join(guest(1)) as number;
    return { room, id, inbox };
  }

  it('starts at once with the person and 8 targets, no bomb and no rounds', () => {
    const { room, id, inbox } = range();
    for (let i = 0; i < 60; i++) room.step();
    assert.equal(room.phase, 'match');
    assert.equal(room.players.size, 9);
    assert.equal(room.humanCount(), 1);
    const targets = [...room.players.values()].filter((p) => p.bot);
    assert.equal(targets.length, 8);
    assert.ok(targets.every((p) => p.name.startsWith('T')));
    const info = inbox.find((m) => m.t === 'match');
    assert.ok(info && info.t === 'match' && info.mode === 'training');
    assert.equal(room.debugBomb().state, 'none', 'no bomb on the range');
    assert.ok(room.players.get(id)?.alive);
  });

  it('buying is free, anywhere, for any team', () => {
    const { room, id } = range();
    for (let i = 0; i < 5; i++) room.step();
    const me = room.players.get(id) as RoomPlayer;
    const money = me.money;
    room.handle(id, { t: 'buy', item: 'talon' });
    room.handle(id, { t: 'buy', item: 'volk' });
    room.handle(id, { t: 'buy', item: 'kevlar_helmet' });
    room.step();
    assert.ok(me.primary !== null);
    assert.equal(me.armor, 100);
    assert.equal(me.helmet, true);
    assert.ok(me.money >= money, 'nothing was charged');
    assert.equal(room.canBuy(me), true);
  });

  it('a shot target goes down and stands up again; the round never ends', () => {
    const { room, id } = range();
    for (let i = 0; i < 60; i++) room.step();
    const me = room.players.get(id) as RoomPlayer;
    const tg = [...room.players.values()]
      .filter((p) => p.bot)
      .sort((a, b) => Math.hypot(a.mv.x - me.mv.x, a.mv.z - me.mv.z) - Math.hypot(b.mv.x - me.mv.x, b.mv.z - me.mv.z))[0] as RoomPlayer;
    let seq = 0;
    let died = false;
    let revived = false;
    for (let i = 0; i < TICK_HZ * 40; i++) {
      if (tg.alive) {
        const dx = tg.mv.x - me.mv.x;
        const dz = tg.mv.z - me.mv.z;
        const dy = tg.mv.y + 1.2 - (me.mv.y + 1.6);
        room.handle(id, { t: 'in', c: [{ seq: ++seq, mx: 0, mz: 0, yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)), b: i % 2 ? 8 : 0, slot: -1, rt: room.tick }] });
      }
      room.step();
      if (!tg.alive) died = true;
      if (died && tg.alive) revived = true;
    }
    assert.ok(died, 'the target was hit and went down');
    assert.ok(revived, 'it came back');
    assert.equal(room.phase, 'match');
    assert.equal(room.score.attackers + room.score.defenders, 0, 'no round was decided');
  });

  it('the range is closed quickly once nobody is in it', () => {
    const mm = new Matchmaker(3, () => () => undefined);
    const room = mm.createSolo('training', 'medium', 4) as NightfallRoom;
    const id = room.join(guest(1)) as number;
    mm.step();
    assert.equal(mm.rooms.size, 1);
    room.leave(id);
    for (let i = 0; i < TICK_HZ * 5; i++) mm.step();
    assert.equal(mm.rooms.size, 0);
  });

  it('a bot room is private and does not count toward quick match', () => {
    const mm = new Matchmaker(3, () => () => undefined);
    const room = mm.createSolo('bots', 'hard', 4) as NightfallRoom;
    assert.equal(room.priv, true);
    assert.equal(room.mode, 'bots');
    assert.equal(room.level, 'hard');
    assert.notEqual(mm.quick(4), room);
  });
});
