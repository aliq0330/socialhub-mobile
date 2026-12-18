import type { ServerMsg, Snapshot } from '../protocol.ts';
import type { CmdWithTime } from '../protocol.ts';
import { NightfallRoom } from '../room.ts';
import type { RoomPlayer } from '../room.ts';

/**
 * Test driver for a real NightfallRoom: every player is an independent participant that only talks through messages (the same
 * ClientMsg objects the server parses from a socket). Tests may move a player directly (`place`) to set up a scene quickly.
 */
export interface Driver {
  room: NightfallRoom;
  ids: number[];
  inbox: Map<number, ServerMsg[]>;
  seq: Map<number, number>;
  snap(id: number): Snapshot;
  /** Feeds one command per player (from `cmd`) and runs one server tick. */
  tick(cmd?: (id: number) => Partial<CmdWithTime> | null): void;
  run(ticks: number, cmd?: (id: number) => Partial<CmdWithTime> | null): void;
  runUntil(pred: () => boolean, maxTicks: number, cmd?: (id: number) => Partial<CmdWithTime> | null): number;
  player(id: number): RoomPlayer;
  place(id: number, x: number, y: number, z: number, yaw?: number, pitch?: number): void;
  events(id: number): Snapshot['e'];
}

export function startDriver(players: number, size = 4, seed = 7): Driver {
  const inbox = new Map<number, ServerMsg[]>();
  const room = new NightfallRoom({ code: 'TEST1', priv: true, size, seed }, (id, msg) => {
    const box = inbox.get(id) ?? [];
    box.push(msg);
    if (box.length > 400) box.splice(0, box.length - 400);
    inbox.set(id, box);
  });
  const ids: number[] = [];
  for (let i = 0; i < players; i++) {
    const id = room.join({ name: `Player ${i + 1}`, userId: null, verified: false, rejoin: i.toString(16).padStart(32, '0') });
    if (id === null) throw new Error('join failed');
    ids.push(id);
  }
  const seq = new Map<number, number>();
  const view = new Map<number, { yaw: number; pitch: number }>();
  const d: Driver = {
    room,
    ids,
    inbox,
    seq,
    snap(id) {
      const box = inbox.get(id) ?? [];
      for (let i = box.length - 1; i >= 0; i--) {
        const m = box[i];
        if (m && m.t === 's') return m;
      }
      throw new Error(`no snapshot for ${id}`);
    },
    tick(cmd) {
      for (const id of ids) {
        if (!room.players.has(id)) continue;
        const p = room.players.get(id) as RoomPlayer;
        const c = cmd ? cmd(id) : {};
        if (c === null) continue;
        const s = (seq.get(id) ?? 0) + 1;
        seq.set(id, s);
        const v = view.get(id) ?? { yaw: p.mv.yaw, pitch: p.mv.pitch };
        room.handle(id, {
          t: 'in',
          c: [{ seq: s, mx: 0, mz: 0, yaw: c.yaw ?? v.yaw, pitch: c.pitch ?? v.pitch, b: 0, slot: -1, rt: room.tick, ...c }],
        });
      }
      room.step();
      for (const id of ids) {
        const p = room.players.get(id);
        if (p) view.set(id, { yaw: p.mv.yaw, pitch: p.mv.pitch });
      }
    },
    run(ticks, cmd) {
      for (let i = 0; i < ticks; i++) d.tick(cmd);
    },
    runUntil(pred, maxTicks, cmd) {
      for (let i = 0; i < maxTicks; i++) {
        if (pred()) return i;
        d.tick(cmd);
      }
      throw new Error('condition not reached');
    },
    player(id) {
      const p = room.players.get(id);
      if (!p) throw new Error(`no player ${id}`);
      return p;
    },
    place(id, x, y, z, yaw, pitch) {
      const p = d.player(id);
      p.mv.x = x;
      p.mv.y = y;
      p.mv.z = z;
      p.mv.vx = p.mv.vy = p.mv.vz = 0;
      p.mv.onGround = true;
      if (yaw !== undefined) p.mv.yaw = yaw;
      if (pitch !== undefined) p.mv.pitch = pitch;
      view.set(id, { yaw: p.mv.yaw, pitch: p.mv.pitch });
      p.hist = [];
    },
    events(id) {
      const out: Snapshot['e'] = [];
      for (const m of inbox.get(id) ?? []) if (m.t === 's') out.push(...m.e);
      return out;
    },
  };
  return d;
}

/** All ready → countdown → match; returns when round 1 is in its buy phase. */
export function startMatch(d: Driver): void {
  for (const id of d.ids) d.room.handle(id, { t: 'ready', on: true });
  d.runUntil(() => d.room.phase === 'match', 400);
  d.tick();
}

/** Skips the buy phase. */
export function goLive(d: Driver): void {
  d.runUntil(() => d.room.roundPhase === 'live', 600);
}

export const team = (d: Driver, t: 'attackers' | 'defenders'): number[] => d.ids.filter((id) => d.room.players.get(id)?.team === t);
