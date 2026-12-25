import { RuleError, shuffled } from '../../../referee/types.ts';
import type { BotLevel, RefAction, RefereeContext, RefereeGame, Settings, Step } from '../../../referee/types.ts';
import { ALL, OPEN, SILENT, talkOf } from '../../../../voice/public.ts';

/**
 * Vampir Köylü: at night the vampires choose a victim while the seer looks and the doctor guards; in the day everybody talks and votes one
 * person out. The village wins when no vampire is left, the vampires when they are as many as the others.
 * Empty chairs can be filled by the computer (`cpu:1`..), so a few friends can play a full table.
 */
export const DEAL_MS = 11_000;
export const DAWN_MS = 8_000;
export const VERDICT_MS = 8_000;
export const SHOT_MS = 15_000;
export const ROLES = ['villager', 'vampire', 'seer', 'doctor', 'hunter', 'jester'] as const;
export type Role = (typeof ROLES)[number];
export const SAYS = ['accuse', 'trust', 'villager', 'seer', 'doctor', 'found', 'cleared', 'quiet', 'nonsense', 'please'] as const;
export type Say = (typeof SAYS)[number];
/** Sentences about somebody else. */
export const ABOUT: readonly Say[] = ['accuse', 'trust', 'found', 'cleared', 'quiet'];
export const SAYS_PER_DAY = 6;

export interface VampireEvent {
  seq: number;
  kind: 'deal' | 'night' | 'dawn' | 'day' | 'say' | 'vote' | 'voting' | 'verdict' | 'shot' | 'left' | 'end';
  by?: string;
  target?: string | null;
  say?: Say;
  /** Role that is shown with it. */
  role?: Role;
  /** Moment a computer's sentence is heard (ms): the screen holds it back until then. */
  at?: number;
  tie?: boolean;
}

export interface State {
  players: string[];
  seats: string[];
  roles: Record<string, Role>;
  dead: Record<string, 'bite' | 'vote' | 'shot' | 'left'>;
  phase: 'deal' | 'night' | 'dawn' | 'day' | 'vote' | 'verdict' | 'shot' | 'done';
  day: number;
  night: Record<string, string>;
  /** What the seer has seen: person -> is a vampire. */
  seen: Record<string, boolean>;
  guarded: string | null;
  votes: Record<string, string | null>;
  ready: string[];
  said: Record<string, number>;
  /** Everything that was said and voted, for the computers' heads. */
  suspicion: Record<string, number>;
  voteLog: { day: number; votes: Record<string, string | null>; out: string | null }[];
  hunter: string | null;
  after: 'day' | 'night';
  reveal: boolean;
  talk: number;
  winner: 'village' | 'vampires' | 'jester' | null;
  until: number;
  idle: number;
  gone: string[];
  log: VampireEvent[];
  seq: number;
}

export interface View {
  players: string[];
  seats: string[];
  role: Role | null;
  /** Roles I may know: my own, my fellow vampires, the dead (when the room shows them), everybody at the end. */
  known: Record<string, Role>;
  seen: Record<string, boolean>;
  dead: State['dead'];
  phase: State['phase'];
  day: number;
  /** My choice of this night. */
  mine: string | null;
  /** What my fellow vampires point at. */
  pack: Record<string, string>;
  /** Who cannot be guarded twice in a row. */
  guarded: string | null;
  votes: State['votes'];
  ready: string[];
  left: number;
  counts: Record<Role, number>;
  voteLog: State['voteLog'];
  hunter: string | null;
  reveal: boolean;
  talk: number;
  winner: State['winner'];
  until: number;
  gone: string[];
  suspicion: Record<string, number>;
  log: VampireEvent[];
  seq: number;
}

export const isCpu = (id: string): boolean => id.startsWith('cpu:');
const alive = (s: Pick<State, 'seats' | 'dead'>): string[] => s.seats.filter((p) => !s.dead[p]);
const log = (s: State, e: Omit<VampireEvent, 'seq'>): State => ({ ...s, seq: s.seq + 1, log: [...s.log, { ...e, seq: s.seq + 1 }].slice(-60) });
/** The computer plays this chair. */
const played = (s: State, id: string): boolean => isCpu(id) || s.gone.includes(id);

/** Roles for a table of this size: one vampire up to six chairs, two up to nine, then three. */
export function rolesFor(n: number, extra: boolean): Role[] {
  const out: Role[] = Array.from({ length: n <= 6 ? 1 : n <= 9 ? 2 : 3 }, () => 'vampire');
  out.push('seer');
  if (n >= 5) out.push('doctor');
  if (extra && n >= 7) out.push('hunter');
  if (extra && n >= 8) out.push('jester');
  while (out.length < n) out.push('villager');
  return out;
}

function step(s: State, event: string): Step<State> {
  const won = (p: string): boolean => {
    const r = s.roles[p]!;
    return s.winner !== null && (s.winner === 'jester' ? r === 'jester' : s.winner === 'vampires' ? r === 'vampire' : r !== 'vampire' && r !== 'jester');
  };
  const score = (p: string): number => (won(p) ? 10 : 0) + (won(p) && !s.dead[p] ? 2 : 0);
  return { state: s, phase: s.phase, round: s.day, scores: Object.fromEntries(s.players.map((p) => [p, score(p)])), winners: s.players.filter(won), event, deadline: s.phase === 'done' ? null : s.until, done: s.phase === 'done' };
}

function over(s: State): State['winner'] {
  const live = alive(s);
  const vamps = live.filter((p) => s.roles[p] === 'vampire').length;
  if (vamps === 0) return 'village';
  return vamps >= live.length - vamps ? 'vampires' : null;
}
const finish = (s: State, winner: NonNullable<State['winner']>): State => log({ ...s, winner, phase: 'done' }, { kind: 'end' });

const nightTurn = (s: State, ctx: RefereeContext): State => log({ ...s, phase: 'night', day: s.day + 1, night: {}, votes: {}, ready: [], hunter: null, until: ctx.now + 30_000 }, { kind: 'night' });

/** Who still has to do something this night. Villagers choose too (whom they distrust), so nobody at the table can tell who acts. */
const awake = (s: State): string[] => alive(s).filter((p) => !played(s, p) && !s.night[p]);

function mayTarget(s: State, p: string, t: string): boolean {
  if (s.dead[t] || !s.seats.includes(t)) return false;
  const r = s.roles[p];
  if (r === 'vampire') return s.roles[t] !== 'vampire';
  if (r === 'doctor') return t !== s.guarded;
  return t !== p;
}

function dawn(s0: State, ctx: RefereeContext): State {
  let s = s0;
  const night = { ...s.night };
  for (const p of alive(s)) if (!night[p] && played(s, p)) night[p] = pickNight(headOf(s, p), p, 'medium', ctx.rand) ?? '';
  const of = (r: Role) => alive(s).filter((p) => s.roles[p] === r);
  // The pack bites whom most of them chose; a tie is decided by chance. A pack that sleeps bites nobody.
  const tally = new Map<string, number>();
  for (const p of of('vampire')) if (night[p]) tally.set(night[p]!, (tally.get(night[p]!) ?? 0) + 1);
  const most = Math.max(0, ...tally.values());
  const chosen = [...tally].filter(([, n]) => n === most).map(([t]) => t);
  const victim = chosen.length > 0 ? chosen[Math.floor(ctx.rand() * chosen.length)]! : null;
  const doctor = of('doctor')[0];
  const guard = doctor ? night[doctor] || null : null;
  const seer = of('seer')[0];
  const look = seer ? night[seer] : undefined;
  const bitten = victim !== null && victim !== guard ? victim : null;
  s = { ...s, night, guarded: guard, seen: look ? { ...s.seen, [look]: s.roles[look] === 'vampire' } : s.seen, dead: bitten ? { ...s.dead, [bitten]: 'bite' } : s.dead, phase: 'dawn', until: ctx.now + DAWN_MS };
  s = log(s, { kind: 'dawn', target: bitten, ...(bitten && s.reveal ? { role: s.roles[bitten]! } : {}) });
  const w = over(s);
  if (w && !(bitten && s.roles[bitten] === 'hunter')) return finish(s, w);
  return bitten && s.roles[bitten] === 'hunter' ? { ...s, hunter: bitten, after: 'day' } : s;
}

/** The day begins: the computers' sentences are thought out now and heard one after another. */
function dayTurn(s0: State, ctx: RefereeContext): State {
  let s = log({ ...s0, phase: 'day', votes: {}, ready: [], said: {}, until: ctx.now + s0.talk * 1000 }, { kind: 'day' });
  const heads = shuffled(alive(s).filter((p) => played(s, p)), ctx.rand);
  heads.forEach((p, i) => {
    if (ctx.rand() < 0.2 && heads.length > 2) return;
    const x = speak(headOf(s, p), p, 'medium', ctx.rand);
    if (x) s = say(s, p, x.say, x.target ?? null, ctx.now + 3000 + i * 4200 + ctx.rand() * 2500);
  });
  return s;
}

function say(s: State, by: string, what: Say, target: string | null, at?: number): State {
  const weight = what === 'found' ? 3 : what === 'accuse' ? 1 : what === 'quiet' ? 0.5 : what === 'trust' ? -0.7 : what === 'cleared' ? -2 : 0;
  const n = log({ ...s, said: { ...s.said, [by]: (s.said[by] ?? 0) + 1 }, suspicion: target ? { ...s.suspicion, [target]: (s.suspicion[target] ?? 0) + weight } : s.suspicion }, { kind: 'say', by, say: what, ...(target ? { target } : {}), ...(at === undefined ? {} : { at }) });
  return n;
}

const voteTurn = (s: State, ctx: RefereeContext): State => log({ ...s, phase: 'vote', votes: {}, ready: [], until: ctx.now + 25_000 }, { kind: 'voting' });

function verdict(s0: State, ctx: RefereeContext): State {
  let s = s0;
  const votes = { ...s.votes };
  for (const p of alive(s)) if (votes[p] === undefined) votes[p] = played(s, p) ? pickVote({ ...headOf(s, p), votes }, p, 'medium', ctx.rand) : null;
  const n = new Map<string, number>();
  for (const t of Object.values(votes)) if (t) n.set(t, (n.get(t) ?? 0) + 1);
  const most = Math.max(0, ...n.values());
  const top = [...n].filter(([, x]) => x === most).map(([t]) => t);
  const skip = Object.values(votes).filter((t) => t === null).length;
  const out = top.length === 1 && most > skip ? top[0]! : null;
  s = { ...s, votes, voteLog: [...s.voteLog, { day: s.day, votes, out }], dead: out ? { ...s.dead, [out]: 'vote' } : s.dead, phase: 'verdict', until: ctx.now + VERDICT_MS };
  s = log(s, { kind: 'verdict', target: out, tie: out === null, ...(out && s.reveal ? { role: s.roles[out]! } : {}) });
  if (out && s.roles[out] === 'jester') return finish(s, 'jester');
  if (out && s.roles[out] === 'hunter') return { ...s, hunter: out, after: 'night' };
  const w = over(s);
  return w ? finish(s, w) : s;
}

function shoot(s0: State, target: string | null, ctx: RefereeContext): State {
  const by = s0.hunter!;
  let s: State = { ...s0, hunter: null, dead: target ? { ...s0.dead, [target]: 'shot' } : s0.dead };
  s = log(s, { kind: 'shot', by, target, ...(target && s.reveal ? { role: s.roles[target]! } : {}) });
  const w = over(s);
  if (w) return finish(s, w);
  return s.after === 'day' ? dayTurn(s, ctx) : nightTurn(s, ctx);
}

const headOf = (s: State, p: string): View => vampireEngine.view(s, p) as View;

/* ---------------------------------------------------------------- the computers' heads: only what that chair may know */

const others = (v: View, me: string): string[] => v.seats.filter((p) => p !== me && !v.dead[p]);

/** How much this head distrusts somebody. */
function doubt(v: View, me: string, p: string): number {
  if (v.seen[p] === true) return 50;
  if (v.seen[p] === false) return -20;
  if (v.role === 'vampire') return v.known[p] === 'vampire' ? -30 : (v.suspicion[p] ?? 0) * 1.4;
  let d = (v.suspicion[p] ?? 0);
  for (const x of v.voteLog) {
    const t = x.votes[p];
    // Voted against somebody who was innocent, or against a vampire.
    if (t && v.known[t]) d += v.known[t] === 'vampire' ? -1.2 : 0.5;
    if (t === me) d += 0.8;
  }
  return d;
}
const rated = (v: View, me: string, noise: number, rand: () => number) => others(v, me).map((p) => ({ p, d: doubt(v, me, p) + (rand() - 0.5) * noise })).sort((a, b) => b.d - a.d);
const NOISE: Readonly<Record<BotLevel, number>> = { easy: 5, medium: 2, hard: 0.8 };

function pickNight(v: View, me: string, level: BotLevel, rand: () => number): string | null {
  const list = rated(v, me, NOISE[level], rand);
  if (v.role === 'vampire') {
    const mates = Object.values(v.pack);
    if (mates.length > 0) return mates[0]!;
    // The one the village trusts most, or whoever claimed to be the seer.
    const seer = v.log.filter((e) => e.kind === 'say' && (e.say === 'seer' || e.say === 'found' || e.say === 'cleared')).map((e) => e.by!).find((p) => !v.dead[p] && v.known[p] !== 'vampire');
    if (seer && seer !== me && level !== 'easy') return seer;
    return list.filter((x) => v.known[x.p] !== 'vampire').at(-1)?.p ?? null;
  }
  if (v.role === 'doctor') {
    const seer = v.log.filter((e) => e.kind === 'say' && e.say === 'seer').map((e) => e.by!).find((p) => !v.dead[p] && p !== v.guarded);
    if (seer) return seer;
    const may = [me, ...others(v, me)].filter((p) => p !== v.guarded);
    return rand() < 0.4 && v.guarded !== me ? me : (may[Math.floor(rand() * may.length)] ?? null);
  }
  if (v.role === 'seer') return list.find((x) => v.seen[x.p] === undefined)?.p ?? list[0]?.p ?? null;
  return list[0]?.p ?? null;
}

function speak(v: View, me: string, level: BotLevel, rand: () => number): { say: Say; target?: string } | null {
  const list = rated(v, me, NOISE[level], rand);
  if (v.role === 'seer') {
    const bad = Object.keys(v.seen).find((p) => v.seen[p] && !v.dead[p]);
    if (bad) return { say: 'found', target: bad };
    const good = Object.keys(v.seen).find((p) => !v.seen[p] && !v.dead[p]);
    if (good && rand() < 0.35 && v.day > 1) return { say: 'cleared', target: good };
  }
  if ((v.suspicion[me] ?? 0) > 1.5) return { say: rand() < 0.5 ? 'nonsense' : v.role === 'jester' ? 'please' : 'villager' };
  const r = rand();
  if (v.role === 'vampire' && r < 0.12) return { say: 'seer' };
  if (r < 0.62 && list[0]) return { say: r < 0.12 ? 'quiet' : 'accuse', target: list[0].p };
  if (r < 0.8 && list.length > 1) return { say: 'trust', target: list.at(-1)!.p };
  return { say: r < 0.92 ? 'villager' : 'nonsense' };
}

function pickVote(v: View, me: string, level: BotLevel, rand: () => number): string | null {
  const n: Record<string, number> = {};
  for (const t of Object.values(v.votes)) if (t) n[t] = (n[t] ?? 0) + 1;
  const list = rated(v, me, NOISE[level], rand).map((x) => ({ p: x.p, d: x.d + (n[x.p] ?? 0) * (level === 'easy' ? 0.4 : 0.8) })).sort((a, b) => b.d - a.d);
  const top = list.find((x) => v.known[x.p] !== 'vampire' || v.role !== 'vampire');
  if (!top) return null;
  // On the first day a careful head keeps still when nothing is known.
  return v.day === 1 && top.d < 0.4 && rand() < 0.35 ? null : top.p;
}

export const vampireEngine: RefereeGame<State> = {
  id: 'vampire',

  init(players, settings: Settings, ctx) {
    const size = Math.min(12, Math.max(players.length, Number(settings.seats) || 0, 5));
    const cpus = Array.from({ length: size - players.length }, (_, i) => `cpu:${i + 1}`);
    const seats = shuffled([...players, ...cpus], ctx.rand);
    const roles = shuffled(rolesFor(size, settings.roles !== 'classic'), ctx.rand);
    const s: State = {
      players: [...players], seats, roles: Object.fromEntries(seats.map((p, i) => [p, roles[i]!])), dead: {}, phase: 'deal', day: 0, night: {}, seen: {}, guarded: null, votes: {}, ready: [], said: {}, suspicion: {}, voteLog: [],
      hunter: null, after: 'day', reveal: settings.reveal !== 'off', talk: Number(settings.seconds) || 90, winner: null, until: ctx.now + DEAL_MS, idle: 0, gone: [], log: [], seq: 0,
    };
    return step(log(s, { kind: 'deal' }), 'DEALT');
  },

  act(s0, actor, a, ctx) {
    const s: State = { ...s0, idle: 0 };
    const target = (): string => { if (typeof a.target !== 'string' || !s.seats.includes(a.target)) throw new RuleError('invalid_action'); return a.target; };
    if (a.type === 'shoot') {
      if (s.phase !== 'shot' || s.hunter !== actor) throw new RuleError('wrong_phase');
      const t = a.target === null ? null : target();
      if (t && (s.dead[t] || t === actor)) throw new RuleError('illegal_move');
      return step(shoot(s, t, ctx), 'SHOT');
    }
    if (s.dead[actor]) throw new RuleError('not_your_turn');
    if (a.type === 'ready') {
      if (s.phase !== 'deal' && s.phase !== 'day') throw new RuleError('wrong_phase');
      const n = { ...s, ready: s.ready.includes(actor) ? s.ready : [...s.ready, actor] };
      const all = alive(n).filter((p) => !played(n, p)).every((p) => n.ready.includes(p));
      if (!all) return step(n, 'READY');
      // Computers that still have something to say are heard first.
      const last = n.phase === 'day' ? Math.max(0, ...n.log.map((e) => (e.kind === 'say' ? (e.at ?? 0) : 0))) + 1200 : 0;
      if (last > ctx.now) return step({ ...n, until: Math.min(n.until, last) }, 'READY');
      return step(n.phase === 'deal' ? nightTurn(n, ctx) : voteTurn(n, ctx), 'PHASE');
    }
    if (a.type === 'night') {
      if (s.phase !== 'night') throw new RuleError('wrong_phase');
      const t = target();
      if (!mayTarget(s, actor, t)) throw new RuleError('illegal_move');
      const n = { ...s, night: { ...s.night, [actor]: t } };
      return awake(n).length === 0 ? step(dawn(n, ctx), 'DAWN') : step(n, 'NIGHT_MOVE');
    }
    if (a.type === 'say') {
      if (s.phase !== 'day') throw new RuleError('wrong_phase');
      if (!SAYS.includes(a.say as Say)) throw new RuleError('invalid_action');
      if ((s.said[actor] ?? 0) >= SAYS_PER_DAY) throw new RuleError('too_many');
      const about = ABOUT.includes(a.say as Say);
      const t = about ? target() : null;
      if (t && (s.dead[t] || t === actor)) throw new RuleError('illegal_move');
      return step(say(s, actor, a.say as Say, t), 'SAY');
    }
    if (a.type === 'vote') {
      if (s.phase !== 'vote') throw new RuleError('wrong_phase');
      const t = a.target === null ? null : target();
      if (t && (s.dead[t] || t === actor)) throw new RuleError('illegal_move');
      const n = log({ ...s, votes: { ...s.votes, [actor]: t } }, { kind: 'vote', by: actor, target: t });
      const waiting = alive(n).filter((p) => !played(n, p) && n.votes[p] === undefined);
      return waiting.length === 0 ? step(verdict(n, ctx), 'VERDICT') : step(n, 'VOTE');
    }
    throw new RuleError('invalid_action');
  },

  timeout(s, ctx) {
    switch (s.phase) {
      case 'deal': return step(nightTurn(s, ctx), 'PHASE');
      case 'night': {
        const idle = s.idle + 1;
        if (idle > 4) return step({ ...s, idle, phase: 'done' }, 'ABANDONED');
        return step(dawn({ ...s, idle }, ctx), 'DAWN');
      }
      case 'dawn': case 'verdict':
        if (s.hunter) return step({ ...s, phase: 'shot', until: ctx.now + (played(s, s.hunter) ? 3000 : SHOT_MS) }, 'PHASE');
        return step(s.phase === 'dawn' ? dayTurn(s, ctx) : nightTurn(s, ctx), 'PHASE');
      case 'day': return step(voteTurn(s, ctx), 'PHASE');
      case 'vote': return step(verdict(s, ctx), 'VERDICT');
      default: return step(shoot(s, played(s, s.hunter!) ? (rated(headOf(s, s.hunter!), s.hunter!, 2, ctx.rand)[0]?.p ?? null) : null, ctx), 'SHOT');
    }
  },

  /** Whoever leaves is out of the village; their role is shown. */
  leave(s0, actor, ctx) {
    let s: State = { ...s0, gone: [...s0.gone, actor] };
    if (s.players.every((p) => s.gone.includes(p))) return step({ ...s, phase: 'done' }, 'PLAYER_OUT');
    if (s.dead[actor]) return step(s, 'PLAYER_OUT');
    s = log({ ...s, dead: { ...s.dead, [actor]: 'left' } }, { kind: 'left', by: actor, ...(s.reveal ? { role: s.roles[actor]! } : {}) });
    const w = over(s);
    if (w) return step(finish(s, w), 'PLAYER_OUT');
    if (s.phase === 'night' && awake(s).length === 0) return step(dawn(s, ctx), 'DAWN');
    if (s.phase === 'vote' && alive(s).every((p) => played(s, p) || s.votes[p] !== undefined)) return step(verdict(s, ctx), 'VERDICT');
    return step(s, 'PLAYER_OUT');
  },

  // At night the vampires whisper among themselves and the village is still; the dead hear everybody and talk only to the dead.
  talk: (s) => talkOf(s.players, (p) => {
    if (s.phase === 'done') return OPEN;
    if (s.dead[p]) return { say: 'd', hear: [ALL, 'd'], note: 'out' };
    if (s.phase !== 'night') return OPEN;
    return s.roles[p] === 'vampire' ? { say: 'v', hear: ['v'], note: 'pack' } : SILENT;
  }),
  view(s, viewer): View {
    const role = viewer ? (s.roles[viewer] ?? null) : null;
    const end = s.phase === 'done';
    const known: Record<string, Role> = {};
    for (const p of s.seats) if (end || p === viewer || (s.dead[p] && s.reveal) || (role === 'vampire' && s.roles[p] === 'vampire')) known[p] = s.roles[p]!;
    const pack = role === 'vampire' && s.phase === 'night' ? Object.fromEntries(Object.entries(s.night).filter(([p]) => p !== viewer && s.roles[p] === 'vampire')) : {};
    const counts = Object.fromEntries(ROLES.map((r) => [r, Object.values(s.roles).filter((x) => x === r).length])) as Record<Role, number>;
    return {
      players: s.players, seats: s.seats, role, known, seen: role === 'seer' || end ? s.seen : {}, dead: s.dead, phase: s.phase, day: s.day, mine: viewer ? (s.night[viewer] ?? null) : null, pack, guarded: role === 'doctor' ? s.guarded : null,
      votes: s.votes, ready: s.ready, left: viewer ? SAYS_PER_DAY - (s.said[viewer] ?? 0) : 0, counts, voteLog: s.voteLog, hunter: s.phase === 'shot' ? s.hunter : null, reveal: s.reveal, talk: s.talk, winner: s.winner, until: s.until, gone: s.gone, suspicion: s.suspicion, log: s.log, seq: s.seq,
    };
  },

  think: (raw, _me, _level, rand) => { const p = (raw as View).phase; return p === 'day' ? 3500 + rand() * 9000 : p === 'vote' ? 2500 + rand() * 6000 : p === 'deal' ? 1500 : 2500 + rand() * 4000; },

  bot(raw, me, level, rand): RefAction | null {
    const v = raw as View;
    if (v.phase === 'shot') return v.hunter === me ? { type: 'shoot', target: rated(v, me, NOISE[level], rand)[0]?.p ?? null } : null;
    if (v.dead[me] || v.phase === 'done') return null;
    if (v.phase === 'deal') return v.ready.includes(me) ? null : { type: 'ready' };
    if (v.phase === 'night') { const t = v.mine ? null : pickNight(v, me, level, rand); return t ? { type: 'night', target: t } : null; }
    if (v.phase === 'vote') return v.votes[me] === undefined ? { type: 'vote', target: pickVote(v, me, level, rand) } : null;
    if (v.phase !== 'day' || v.ready.includes(me)) return null;
    // One or two sentences, then ready for the vote.
    const said = SAYS_PER_DAY - v.left;
    if (said < 1 || (said < 2 && rand() < 0.35)) { const x = speak(v, me, level, rand); if (x) return { type: 'say', say: x.say, ...(x.target ? { target: x.target } : {}) }; }
    return { type: 'ready' };
  },
};
