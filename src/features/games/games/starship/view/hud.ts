import { worldAt } from '../engine/places.ts';
import type { World } from '../engine/world.ts';
import { COLD, PANEL, REACH, TIME, doorNear, spotOf, usable, ventNear, type View } from '../engine/sim.ts';

/** Where the player should go now: what is broken first, then the nearest open job. Nothing for a traitor. */
export function goalOf(v: View, x: number, z: number): { x: number; z: number; at: number; red: boolean } | null {
  const own = v.own;
  if (!own || (own.role === 1 && own.out === 0)) return null;
  const w = worldAt(v.at);
  const ways = w.ways(v.flood);
  const list = own.out === 0 && v.melt > 0 ? w.valves.map((s, i) => ({ s, at: PANEL.valve + i })) : own.out === 0 && v.dark > 0 ? [{ s: w.light, at: PANEL.lights as number }] : v.jobs.filter((j) => !j.done).map((j) => ({ s: spotOf(w, j.at)!, at: j.at }));
  let best: { x: number; z: number; at: number; red: boolean } | null = null;
  let far = 1e9;
  for (const { s, at } of list) {
    const [gx, gz] = [s.x + Math.sin(s.r) * 0.5, s.z + Math.cos(s.r) * 0.5];
    const d = ways.length(x, z, gx, gz);
    if (d < far) { far = d; best = { x: gx, z: gz, at, red: at >= PANEL.lights }; }
  }
  return best;
}

/** What the words around the picture show. Coarse on purpose: a new object is only drawn when a number here changes. */
export interface StarshipHud {
  /** Number of the place. */
  map: number;
  ph: View['ph']; t: number; left: number;
  me: number; role: 0 | 1; out: number;
  mates: number[];
  bar: number;
  jobs: { at: number; done: 0 | 1 }[];
  outs: number[];
  /** What the round button does: index of `spotOf`, 200 = the alarm, -1 = nothing. */
  use: number;
  /** The panel that is open. */
  at: number;
  report: boolean;
  /** Traitor: who stands near enough, how much of the wait is over (0..8), seconds left; the shaft here, the shaft one is in; sabotage. */
  prey: boolean; cold: number; coldLeft: number; vent: number; inVent: number; sab: number; sabLeft: number;
  /** The trade (`SKILLS`), seconds until it can be used again, and whether there is something here to use it on. */
  skill: number; tool: number; toolOn: boolean;
  /** The watcher: the door that is looked at, and who went through (seconds ago, seat). */
  eye: number; passed: [number, number][];
  /** Cold: 0 = warm, 1 = getting cold, 2 = slow. Standing in water. The crossing that is flooded, and whether it is shut already. */
  chill: number; wading: boolean; flood: number; wet: number;
  sealed: number; fake: number;
  /** The next job and how far it is (metres, in steps of two). */
  next: { at: number; far: number } | null;
  room: number;
  melt: number; dark: number; drift: number; shut: number; callIn: number; calls: number; valves: number;
  crowd: number[] | null;
  saw: View['saw']; meet: View['meet']; said: View['said']; voted: number; votes: number[] | null; vote: number; leaves: number; tally: number[]; reveal: number;
  won: View['won']; why: string; sides: number[] | null;
}
/** What the map follows, and what the table does. */
export const SHIP_MAP = ['map', 'role', 'out', 'jobs', 'fake', 'flood', 'wet', 'sealed', 'skill', 'sab', 'sabLeft', 'melt', 'dark', 'drift', 'shut', 'crowd', 'room'] as const satisfies readonly (keyof StarshipHud)[];
export const MEETING = ['map', 'ph', 't', 'me', 'skill', 'saw', 'eye', 'passed', 'role', 'out', 'outs', 'mates', 'meet', 'said', 'voted', 'votes', 'vote', 'leaves', 'tally'] as const satisfies readonly (keyof StarshipHud)[];

const part = (left: number, whole: number): number => Math.round((1 - Math.min(1, left / whole)) * 8);

export function digest(v: View): StarshipHud {
  const o = v.own;
  const w = worldAt(v.at);
  const play = v.ph === 'play' && !!o;
  const busy = play && o.vent < 0;
  const alive = o?.out === 0;
  const job = busy ? usable(w, o, v.jobs, v, o.role, o.out) : -1;
  const alarm = busy && alive && job < 0 && o.calls > 0 && v.melt === 0 && v.dark === 0 && Math.hypot(o.x - w.table.x, o.z - w.table.z) <= REACH.table;
  const hunt = play && alive && o.role === 1;
  const goal = play && o.at < 0 ? goalOf(v, o.x, o.z) : null;
  const tool = play && alive && o.role === 0 && o.vent < 0 ? o.skill : 0;
  return {
    map: v.at, ph: v.ph, t: Math.ceil(v.t / 30), left: Math.max(0, Math.ceil(v.left / 30)),
    me: v.me, role: o?.role ?? 0, out: o?.out ?? 0, mates: v.mates, bar: v.bar, jobs: v.jobs, outs: v.out,
    use: job >= 0 ? job : alarm ? 200 : -1, at: o?.at ?? -1,
    report: busy && alive && v.ice.some((i) => Math.hypot(i.x - o.x, i.z - o.z) < REACH.report && w.clearLine(o.x, o.z, i.x, i.z, v.shut)),
    prey: hunt && o.vent < 0 && v.men.some((m, i) => !!m && i !== v.me && !v.mates.includes(i) && v.out[i] === 0 && !(m.f & 1) && Math.hypot(m.x - o.x, m.z - o.z) < REACH.freeze && w.clearLine(o.x, o.z, m.x, m.z, v.shut)),
    cold: hunt ? part(o.cold, COLD.normal! * 30) : 0, coldLeft: hunt ? Math.ceil(o.cold / 30) : 0, vent: hunt && o.vent < 0 ? ventNear(w, o) : -1, inVent: hunt ? o.vent : -1,
    sab: hunt ? part(o.sab, TIME.sabotage) : 0, sabLeft: hunt ? Math.ceil(o.sab / 30) : 0,
    skill: o && o.role === 0 ? o.skill : 0, tool: tool ? Math.ceil(o!.tool / 30) : 0,
    toolOn: tool === 1 ? ((n) => n >= 0 && !(v.sealed & (1 << n)))(ventNear(w, o!, REACH.seal)) : tool === 3 ? ((n) => n >= 0 && n !== o!.eye)(doorNear(w, o!)) : false,
    eye: o?.eye ?? -1, passed: o ? o.passed.map(([k, i]) => [Math.round((v.k - k) / 30), i]) : [],
    chill: !o || !play ? 0 : o.chill > TIME.chill ? 2 : o.chill > TIME.chill * 0.5 ? 1 : 0, wading: !!o && play && !o.ghost && v.wet > 0 && w.inFlood(v.flood, o.x, o.z), flood: v.flood, wet: v.wet,
    sealed: v.sealed, fake: v.fake,
    next: goal ? { at: goal.at, far: Math.round(w.ways(v.flood).length(o!.x, o!.z, goal.x, goal.z) / 2) * 2 } : null,
    room: o ? w.roomAt(o.x, o.z) : -1,
    melt: Math.ceil(v.melt / 30), dark: v.dark, drift: v.drift > 0 ? 1 : 0, shut: v.shut, callIn: Math.ceil(v.callIn / 30), calls: o?.calls ?? 0, valves: v.valves,
    crowd: v.crowd, saw: v.saw, meet: v.meet, said: v.said, voted: v.voted, votes: v.votes, vote: o?.vote ?? -2, leaves: v.leaves, tally: v.tally, reveal: v.reveal,
    won: v.won, why: v.why, sides: v.sides,
  };
}

/** The room a job, a panel or a valve is in, as a number of the place's `ids`. */
export const roomOf = (w: World, at: number): number => { const s = spotOf(w, at); return s ? w.ids.indexOf(s.room) : -1; };
/** What a job is called: the name of its kind. */
export const kindOf = (w: World, at: number): string => (at === PANEL.lights ? 'lights' : at === PANEL.valve || at === PANEL.valve + 1 ? 'valve' : at === PANEL.monitor ? 'monitor' : (w.jobs[at]?.kind ?? 'wires'));
