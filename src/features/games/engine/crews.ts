import { arr, bool, mapPerson, num, obj, str, strOrNull } from './mappers.ts';
import type { GameManifest, Person } from './types.ts';

/**
 * Groups before a game (docs/GAME-GROUPS.md): up to four people, one of them leads. In a team game (`manifest.crew`) they enter as one side and a rival
 * side is looked for; any other game they play among themselves in a private room. The server decides everything; this mirrors what it says, and which
 * games suit how many people so that the page can say why a game cannot be chosen now.
 */
export const CREW_MOST = 4;

export interface CrewMember { user: Person | null; userId: string; ready: boolean; /** The game this person would like. */ wish: string | null; /** Their app is open. */ here: boolean; /** Somewhere else in the app: they hear that place, not the group. */ at: 'game' | 'venue' | null }
export interface Crew {
  id: string;
  code: string;
  leaderId: string;
  gameId: string | null;
  /** A missing place of our side is filled (a person, else the computer); off = it stays closed: three against four. */
  fillSeats: boolean;
  /** Without a rival the group may play against the computer, after the leader has said yes. */
  allowBots: boolean;
  searching: boolean;
  searchAt: string | null;
  /** The server asks now: no rival found, play against the computer? */
  ask: boolean;
  /** The match the group was put into, while I have a seat in it. */
  room: { id: string; gameId: string; live: boolean; at: string } | null;
  members: CrewMember[];
}
export interface CrewInvite { id: string; sender: Person | null; gameId: string | null; people: number }
export interface CrewState { /** false = the database does not know groups yet. */ available: boolean; now: string; crew: Crew | null; invites: CrewInvite[] }

export const NO_CREWS: CrewState = { available: false, now: '', crew: null, invites: [] };

export function mapCrewState(v: unknown): CrewState {
  const s = obj(v);
  const c = obj(s.crew);
  const r = obj(c.room);
  return {
    available: true,
    now: str(s.server_now),
    crew: typeof c.id !== 'string' ? null : {
      id: c.id, code: str(c.code), leaderId: str(c.leader_id), gameId: strOrNull(c.game_id), fillSeats: bool(c.fill_seats), allowBots: bool(c.allow_bots),
      searching: c.status === 'searching', searchAt: strOrNull(c.search_at), ask: bool(c.ask),
      room: typeof r.id === 'string' ? { id: r.id, gameId: str(r.game_id), live: r.status === 'in_progress', at: str(r.at) } : null,
      members: arr(c.members).map(obj).map((m) => ({ user: mapPerson(m.user), userId: str(m.user_id), ready: bool(m.ready), wish: strOrNull(m.wish), here: bool(m.here), at: m.at === 'game' || m.at === 'venue' ? m.at : null })),
    },
    invites: arr(s.invites).map(obj).map((i) => ({ id: str(i.id), sender: mapPerson(i.sender), gameId: strOrNull(i.game_id), people: num(i.people, 1) })),
  };
}

/** A line of the group's chat. */
export interface CrewLine { id: number; userId: string; body: string; createdAt: string }
export const mapCrewLine = (v: unknown): CrewLine => { const o = obj(v); return { id: Number(o.id) || 0, userId: str(o.user_id), body: str(o.body), createdAt: str(o.created_at) }; };
/** New lines after the ones that are there; the newest hundred stay. */
export function addCrewLines(have: readonly CrewLine[], more: readonly CrewLine[]): CrewLine[] {
  const known = new Set(have.map((l) => l.id));
  const fresh = more.filter((l) => l.id > 0 && !known.has(l.id));
  return fresh.length === 0 ? (have as CrewLine[]) : [...have, ...fresh].sort((a, b) => a.id - b.id).slice(-100);
}

/** An emote or a dance on the group's stage: `n` counts up, so that the same one twice is seen twice; an empty `a` ends a dance. */
export interface CrewEmote { u: string; a: string; n: number }
/** What another phone of the group sent, or null. */
export function readCrewEmote(raw: unknown, crew: Pick<Crew, 'members'>, me: string | null): CrewEmote | null {
  const o = obj(raw);
  if (typeof o.u !== 'string' || typeof o.a !== 'string' || typeof o.n !== 'number' || o.a.length > 32 || o.u === me) return null;
  return crew.members.some((m) => m.userId === o.u) ? { u: o.u, a: o.a, n: o.n } : null;
}

export type CrewAction =
  | { type: 'create' } | { type: 'leave' } | { type: 'close' } | { type: 'go' } | { type: 'stop' }
  | { type: 'join'; code: string }
  | { type: 'respond'; invite: string; accept: boolean }
  | { type: 'remove'; userId: string }
  | { type: 'set'; game?: string; fill?: boolean; bots?: boolean }
  | { type: 'say'; ready?: boolean; wish?: string }
  | { type: 'answer'; computer: boolean };

/** The database function of an action and what it is given. */
export function crewCall(a: CrewAction): [string, Record<string, unknown>] {
  switch (a.type) {
    case 'join': return ['game_crew_join', { crew_code: a.code }];
    case 'respond': return ['game_crew_respond', { invite: a.invite, accept: a.accept }];
    case 'close': return ['game_crew_remove', { target: null }];
    case 'remove': return ['game_crew_remove', { target: a.userId }];
    case 'set': return ['game_crew_set', { game: a.game ?? null, fill: a.fill ?? null, bots: a.bots ?? null }];
    case 'say': return ['game_crew_say', { ready: a.ready ?? null, wish: a.wish ?? null }];
    case 'answer': return ['game_crew_answer', { computer: a.computer }];
    default: return [`game_crew_${a.type}`, {}];
  }
}

type Fits = Pick<GameManifest, 'id' | 'minPlayers' | 'maxPlayers' | 'crew'>;

/** How many people of one group a game takes. */
export const crewRange = (g: Fits): [number, number] => (g.crew ? [2, Math.min(CREW_MOST, g.crew.side)] : [Math.max(2, g.minPlayers), g.maxPlayers]);

/** Why `people` cannot play this game as a group now; null = they can. */
export function crewFit(g: Fits, people: number): 'few' | 'many' | null {
  const [from, to] = crewRange(g);
  return people < from ? 'few' : people > to ? 'many' : null;
}

/** Games a group can ever play: more than one person, and not only for more people than a group has. */
export const crewGames = <T extends Fits>(games: readonly T[]): T[] => games.filter((g) => g.maxPlayers > 1 && crewRange(g)[0] <= CREW_MOST);

/** What keeps the leader from starting; null = go. */
export function crewBlocked(c: Crew, g: Fits | undefined): 'game' | 'few' | 'many' | 'ready' | null {
  if (!g || c.gameId !== g.id) return 'game';
  return crewFit(g, c.members.length) ?? (c.members.every((m) => m.ready || m.userId === c.leaderId) ? null : 'ready');
}

/** The sides that will meet, as people would say it: "3 against 4". `null` in a game without sides. */
export function crewSides(c: Crew, g: Fits | undefined): [number, number] | null {
  return g?.crew ? [c.fillSeats ? g.crew.side : c.members.length, g.crew.side] : null;
}

/** A match that has just been found is opened by itself; one I have seen or that is old waits behind a button. */
export const crewOpens = (s: CrewState, seen: ReadonlySet<string>): string | null => {
  const r = s.crew?.room;
  return r && !seen.has(r.id + r.at) && Date.parse(s.now) - Date.parse(r.at) < 60_000 ? r.id : null;
};
