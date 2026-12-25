/**
 * The room people wait in before a match (docs/GAME-LOBBY.md): where one can walk, what a phone tells the others, and how the others are drawn from
 * it. Pure. Nothing here decides anything about the match: a place in the lobby is a picture, like a ghost in a race.
 */
export interface LobbyBox { x0: number; z0: number; x1: number; z1: number }
export interface LobbyPlan {
  /** Size in metres: 0..w to the right, 0..h towards the viewer. */
  w: number; h: number;
  rounds: readonly { x: number; z: number; r: number }[];
  blocks: readonly LobbyBox[];
  /** Where people stand until they walk, by their place in the list. */
  spots: readonly { x: number; z: number }[];
}

export const BODY = 0.3;
export const SPEED = 3.4;
/** People shown at most (the biggest room of these games). */
export const MOST = 8;
export const SEND_MS = 125;
/** Somebody who stands still repeats where, for whoever comes later. */
export const REST_MS = 5000;

/** What one can do on the spot. The number of an entry travels: only add at the end. */
export const EMOTES = ['Wave', 'Clap', 'Salute', 'Laugh', 'Celebrate', 'Excited', 'Macarena', 'Hip_hop', 'K_pop', 'Robot', 'Shuffle', 'Samba'] as const; // i18n-ignore: clip names
/** The first ones are gestures and end by themselves; dances go on until one walks. */
export const GESTURES = 6;
export const GESTURE_MS = 3200;

export interface Pose { x: number; z: number; /** Where the face looks: 0 = towards the viewer. */ r: number; /** Metres a second. */ v: number; /** Number of the emote, -1 = none. */ e: number }

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

/** Puts a body back where it can stand. */
export function settle(p: { x: number; z: number }, plan: LobbyPlan): void {
  for (let turn = 0; turn < 3; turn += 1) {
    for (const c of plan.rounds) {
      const [dx, dz, min] = [p.x - c.x, p.z - c.z, c.r + BODY];
      const d = Math.hypot(dx, dz);
      if (d >= min) continue;
      if (d < 1e-6) { p.z = c.z + min; continue; }
      p.x = c.x + (dx / d) * min; p.z = c.z + (dz / d) * min;
    }
    for (const b of plan.blocks) {
      const [nx, nz] = [clamp(p.x, b.x0, b.x1), clamp(p.z, b.z0, b.z1)];
      const [dx, dz] = [p.x - nx, p.z - nz];
      const d = Math.hypot(dx, dz);
      if (d >= BODY) continue;
      if (d > 1e-6) { p.x = nx + (dx / d) * BODY; p.z = nz + (dz / d) * BODY; continue; }
      const out = [p.x - b.x0, b.x1 - p.x, p.z - b.z0, b.z1 - p.z];
      const m = Math.min(...out);
      if (m === out[0]) p.x = b.x0 - BODY; else if (m === out[1]) p.x = b.x1 + BODY; else if (m === out[2]) p.z = b.z0 - BODY; else p.z = b.z1 + BODY;
    }
    p.x = clamp(p.x, BODY + 0.05, plan.w - BODY - 0.05); p.z = clamp(p.z, BODY + 0.05, plan.h - BODY - 0.05);
  }
}

export function spotOf(plan: LobbyPlan, i: number): Pose {
  const s = plan.spots[i % plan.spots.length]!;
  return { x: s.x, z: s.z, r: 0, v: 0, e: -1 };
}

/** One step of one's own body; `x`, `z` = the stick, -1..1, already turned with the camera. Walking ends an emote. */
export function walk(p: Pose, x: number, z: number, dt: number, plan: LobbyPlan): void {
  const push = Math.min(1, Math.hypot(x, z));
  const want = push < 0.12 ? 0 : push * SPEED;
  p.v += (want - p.v) * Math.min(1, dt * 11);
  if (want === 0) { if (p.v < 0.05) p.v = 0; } else { p.r = Math.atan2(x, z); p.e = -1; }
  if (p.v === 0) return;
  const [ax, az] = [p.x, p.z];
  p.x += Math.sin(p.r) * p.v * dt; p.z += Math.cos(p.r) * p.v * dt;
  settle(p, plan);
  // against a wall the feet stand still too
  const real = Math.hypot(p.x - ax, p.z - az) / Math.max(dt, 1e-3);
  if (real < p.v * 0.6) p.v = Math.max(0, real);
}

/** Two people do not stand in each other: a soft push, so that nobody can be locked in. */
export function apart(p: Pose, others: Iterable<Pose>, dt: number, plan: LobbyPlan): void {
  for (const o of others) {
    const [dx, dz] = [p.x - o.x, p.z - o.z];
    const d = Math.hypot(dx, dz);
    if (d >= 2 * BODY) continue;
    const go = Math.min(2 * BODY - d, 1.6 * dt);
    p.x += (d > 1e-3 ? dx / d : 1) * go; p.z += (d > 1e-3 ? dz / d : 0) * go;
    settle(p, plan);
  }
}

/* ------------------------------------------------------------------ what travels (topic `game:<room>:lobby`) */
export interface LobbyPacket {
  u: string;
  /** x, z, direction, speed, emote. */
  q: number[];
  /** Just came: the others say where they stand. */
  h?: 1;
  /** Wrote a line in the room's chat: look there. The words themselves never travel here. */
  c?: 1;
}
const r2 = (v: number): number => Math.round(v * 100) / 100;
export const encodeLobby = (user: string, p: Pose, extra: { h?: 1; c?: 1 } = {}): LobbyPacket => ({ u: user, q: [r2(p.x), r2(p.z), r2(p.r), r2(p.v), p.e], ...extra });

/** A packet of somebody of this room, or null. */
export function readLobby(raw: unknown, known: (id: string) => boolean, plan: LobbyPlan): { u: string; pose: Pose; hello: boolean; said: boolean } | null {
  if (!raw || typeof raw !== 'object') return null;
  const { u, q, h, c } = raw as Partial<Record<keyof LobbyPacket, unknown>>;
  if (typeof u !== 'string' || !known(u) || !Array.isArray(q) || q.length !== 5 || !q.every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
  const [x, z, r, v, e] = q as [number, number, number, number, number];
  if (Math.abs(r) > 7 || !Number.isInteger(e) || e < -1 || e >= EMOTES.length) return null;
  const pose = { x, z, r, v: clamp(v, 0, SPEED), e };
  settle(pose, plan);
  return { u, pose, hello: h === 1, said: c === 1 };
}

/** When to speak: often while moving, at once when something changes, rarely while standing. */
export class Speaker {
  private last: Pose | null = null;
  private at = -1e9;
  private asked = false;

  /** Somebody came: say again where one is, soon. */
  again(): void { this.asked = true; }
  due(p: Pose, now: number): boolean {
    const l = this.last;
    const wait = now - this.at;
    const changed = !l || l.e !== p.e || (l.v > 0) !== (p.v > 0);
    const moving = p.v > 0;
    if (!(wait >= REST_MS || (wait >= SEND_MS && (changed || moving || this.asked)))) return false;
    this.last = { ...p }; this.at = now; this.asked = false;
    return true;
  }
}

/** Somebody else, drawn from what their phone said: softly after the last word, never further ahead than a moment. */
export class Other {
  readonly shown: Pose;
  private goal: Pose;
  private age = 0;
  private emote = 0;

  constructor(at: Pose) { this.shown = { ...at }; this.goal = { ...at }; }
  hear(p: Pose): void {
    if (p.e !== this.goal.e) this.emote = 0;
    this.goal = { ...p }; this.age = 0;
  }
  step(dt: number, plan: LobbyPlan): Pose {
    const { shown: s, goal: g } = this;
    this.age += dt;
    this.emote += dt * 1000;
    const ahead = g.v > 0 ? Math.min(this.age, 0.3) : 0;
    const to = { x: g.x + Math.sin(g.r) * g.v * ahead, z: g.z + Math.cos(g.r) * g.v * ahead };
    settle(to, plan);
    const [dx, dz] = [to.x - s.x, to.z - s.z];
    const far = Math.hypot(dx, dz);
    let go = 0;
    if (far > 0.02) {
      // a little faster than one walks, so that nobody falls behind; a long way is walked too (somebody moved up in the list)
      go = Math.min(far, Math.min(SPEED * 1.35, far * 9) * dt);
      s.x += (dx / far) * go; s.z += (dz / far) * go;
    }
    const v = go / Math.max(dt, 1e-3);
    s.v += (v - s.v) * Math.min(1, dt * 10);
    if (s.v < 0.06) s.v = 0;
    s.r = g.v > 0 || far < 0.25 ? g.r : Math.atan2(dx, dz);
    s.e = s.v > 0.4 || (g.e >= 0 && g.e < GESTURES && this.emote > GESTURE_MS) ? -1 : g.e;
    return s;
  }
}
