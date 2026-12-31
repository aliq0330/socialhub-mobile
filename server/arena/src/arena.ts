import { dodgeballSim } from '../../../src/features/games/games/dodgeball/engine/sim.ts';
import { headballSim } from '../../../src/features/games/games/headball/engine/sim.ts';
import { hockeySim } from '../../../src/features/games/games/hockey/engine/sim.ts';
import { hideseekSim } from '../../../src/features/games/games/hideseek/engine/sim.ts';
import { korebeSim } from '../../../src/features/games/games/korebe/engine/sim.ts';
import { copsrobbersSim } from '../../../src/features/games/games/copsrobbers/engine/sim.ts';
import { balloonsSim } from '../../../src/features/games/games/balloons/engine/sim.ts';
import { giantballSim } from '../../../src/features/games/games/giantball/engine/sim.ts';
import { dragonSim } from '../../../src/features/games/games/dragon/engine/sim.ts';
import { starshipSim } from '../../../src/features/games/games/starship/engine/sim.ts';
import { ArenaMatch, type Send } from '../../../src/features/games/kit/arena/match.ts';
import { PartyMatch, type PartySim } from '../../../src/features/games/kit/arena/party.ts';
import type { ArenaMatchLike, ArenaResult, ArenaSign, ArenaSettings, ArenaSim } from '../../../src/features/games/kit/arena/types.ts';
import type { Talk } from '../../../src/features/voice/public.ts';

/**
 * The arena (docs/ARENA.md): the platform's games of reflexes, Hava Hokeyi, Kafa Topu, Körebe, Gemideki Hain, Yakan Top and Hangisi Sahte. The clock beats 60 times a second. A phone joins with its
 * Supabase login and its room; the database says who may play and by which rules, never the phone. The `game-referee` function asks for the result.
 */
const SIMS: Readonly<Record<string, ArenaSim>> = { hockey: hockeySim as unknown as ArenaSim, headball: headballSim as unknown as ArenaSim };
/** Games with more than two seats; the computer plays the empty ones (docs/ARENA.md). */
const PARTIES: Readonly<Record<string, { sim: PartySim; most: number }>> = { balloons: { sim: balloonsSim as unknown as PartySim, most: 8 }, korebe: { sim: korebeSim as unknown as PartySim, most: 7 }, starship: { sim: starshipSim as unknown as PartySim, most: 8 }, dodgeball: { sim: dodgeballSim as unknown as PartySim, most: 8 }, copsrobbers: { sim: copsrobbersSim as unknown as PartySim, most: 8 }, giantball: { sim: giantballSim as unknown as PartySim, most: 8 }, dragon: { sim: dragonSim as unknown as PartySim, most: 8 }, hideseek: { sim: hideseekSim as unknown as PartySim, most: 8 } };

/** What the database says about a person in a room. */
export interface Ticket { user: string; session: string; game: string; players: string[]; /** Their names, in the same order. */ names?: string[]; settings: ArenaSettings; live: boolean }
export interface PlayerSign { user: string; kind: ArenaSign['kind']; n: number }
export type Admit = (token: string, room: string) => Promise<Ticket | null>;

export const MAX_ARENA_MESSAGE = 8192;
/** Matches being played; the free plan of the host has a tenth of a processor (ten matches need about 6 % of a full one here). */
const MAX_MATCHES = 16;
const MAX_KEPT = 300;
const MAX_WATCHERS = 30;
/** Messages a second a connection may send for long; bursts up to three times that. */
const RATE = 75;
const MAX_LIST = 60;
/** Finished matches are kept so that the referee can ask, empty ones so that a player can come back. */
const KEEP_OVER_MS = 15 * 60_000;
const KEEP_EMPTY_MS = 90_000;

const chance = (): number => crypto.getRandomValues(new Uint32Array(1))[0]!;

export interface Wire { send(text: string): void; close(code: number, reason: string): void; buffered(): number }
interface Conn { wire: Wire; send: Send; match: ArenaMatchLike | null; seat: number; joining: boolean; tokens: number; seen: number; since: number }

export class ArenaHub {
  private readonly matches = new Map<string, ArenaMatchLike>();
  private readonly conns = new Set<Conn>();
  private readonly admit: Admit;
  private readonly now: () => number;
  private swept = 0;
  /** Messages of players that no app of ours sends, by match and seat. */
  private readonly odd = new WeakMap<ArenaMatchLike, Map<string, ArenaSign>>();

  constructor(admit: Admit, now: () => number = Date.now) {
    this.admit = admit;
    this.now = now;
  }

  open(wire: Wire): Conn {
    const now = this.now();
    const c: Conn = {
      wire, match: null, seat: -1, joining: false, tokens: RATE * 3, seen: now, since: now,
      // A phone that cannot keep up gets fewer pictures, never an ever longer queue.
      send: (text) => { if (wire.buffered() >= 64_000 && text.startsWith('{"t":"s"')) return false; wire.send(text); return true; },
    };
    this.conns.add(c);
    return c;
  }

  close(c: Conn): void {
    this.conns.delete(c);
    c.match?.drop(c.send, this.now());
    c.match = null;
  }

  async message(c: Conn, text: string): Promise<void> {
    const now = this.now();
    c.tokens = Math.min(RATE * 3, c.tokens + ((now - c.seen) / 1000) * RATE);
    c.seen = now;
    c.tokens -= 1;
    if (c.tokens < 0) return this.refuse(c, 'rate_limited');
    let m: { t?: unknown; q?: unknown; l?: unknown; at?: unknown; token?: unknown; room?: unknown; look?: unknown };
    try {
      m = JSON.parse(text) as typeof m;
    } catch {
      return this.refuse(c, 'invalid_action');
    }
    if (!m || typeof m !== 'object') return this.refuse(c, 'invalid_action');
    if (m.t === 'ping') return c.wire.send(JSON.stringify({ t: 'pong', at: typeof m.at === 'number' ? m.at : 0 }));
    if (m.t === 'bye') { if (c.match && c.seat !== -1) c.match.leave(c.seat, now); return; }
    if (m.t === 'i') {
      if (!c.match || c.seat === -1) return;
      if (!Number.isInteger(m.q) || (m.q as number) < 1 || !Array.isArray(m.l) || m.l.length > MAX_LIST || !c.match.input(c.seat, m.q as number, m.l)) return this.refuse(c, 'invalid_action');
      return;
    }
    if (m.t !== 'join' || c.match || c.joining || typeof m.token !== 'string' || typeof m.room !== 'string' || !/^[0-9a-f-]{36}$/i.test(m.room)) return this.refuse(c, 'invalid_action');
    c.joining = true;
    const ticket = await this.admit(m.token, m.room).catch(() => null);
    c.joining = false;
    if (!this.conns.has(c)) return;
    if (!ticket) return this.refuse(c, 'not_found');
    const sim = Object.hasOwn(SIMS, ticket.game) ? SIMS[ticket.game] : undefined;
    const party = Object.hasOwn(PARTIES, ticket.game) ? PARTIES[ticket.game] : undefined;
    const people = ticket.players.length;
    if (party ? people < 2 || people > party.most : !sim || people !== 2) return this.refuse(c, 'unknown_game');
    let match = this.matches.get(ticket.session);
    if (!match) {
      if (!ticket.live) return this.refuse(c, 'not_in_progress');
      if (this.stats().matches >= MAX_MATCHES) return this.refuse(c, 'server_busy');
      const seed = chance();
      match = party ? new PartyMatch(party.sim, { ...ticket.settings, match: ticket.session }, ticket.players, seed, this.now(), Math.random, chance) : new ArenaMatch(sim!, ticket.settings, [ticket.players[0]!, ticket.players[1]!], seed, this.now());
      this.matches.set(ticket.session, match);
    }
    if (!ticket.players.includes(ticket.user) && [...this.conns].filter((x) => x.match === match && x.seat === -1).length >= MAX_WATCHERS) return this.refuse(c, 'server_busy');
    const look = typeof m.look === 'string' && /^[a-z0-9_,]{0,60}$/.test(m.look) ? m.look : '';
    // The same person again (a second phone, or a line that broke without a word): the new connection takes over.
    if (ticket.players.includes(ticket.user)) for (const x of [...this.conns]) if (x !== c && x.match === match && x.seat !== -1 && match.players[x.seat] === ticket.user) { x.match = null; x.wire.close(4001, 'replaced'); }
    c.match = match;
    c.seat = match.join(ticket.user, look, c.send, this.now());
  }

  private refuse(c: Conn, code: string): void {
    if (c.match && c.seat !== -1 && c.match.phase !== 'over') {
      const kind = code === 'rate_limited' ? 'flooding' : 'refused';
      const list = this.odd.get(c.match) ?? new Map<string, ArenaSign>();
      this.odd.set(c.match, list.set(`${c.seat}${kind}`, { seat: c.seat, kind, n: (list.get(`${c.seat}${kind}`)?.n ?? 0) + 1 }));
    }
    c.wire.send(JSON.stringify({ t: 'error', code }));
    c.wire.close(4000, code);
  }

  /** One sixtieth of a second for every match. */
  tick(): void {
    const now = this.now();
    for (const m of this.matches.values()) m.tick(now);
    if (now - this.swept > 5000) { this.swept = now; this.sweep(); for (const c of this.conns) if (!c.match && !c.joining && now - c.since > 20_000) c.wire.close(4002, 'idle'); }
  }

  private sweep(): void {
    const now = this.now();
    for (const [id, m] of this.matches) if (now - m.idleSince > (m.phase === 'over' ? KEEP_OVER_MS : KEEP_EMPTY_MS)) this.matches.delete(id);
    for (const [id, m] of this.matches) if (this.matches.size > MAX_KEPT && m.phase === 'over') this.matches.delete(id);
  }

  result(session: string): ArenaResult | { over: false } { return this.matches.get(session)?.result ?? { over: false }; }
  /** What was odd about the players of a match, for the staff (docs/ANTI-CHEAT.md). */
  signs(session: string): PlayerSign[] {
    const m = this.matches.get(session);
    return m ? [...m.signs(), ...(this.odd.get(m)?.values() ?? [])].map(({ seat, kind, n }) => ({ user: m.players[seat]!, kind, n })) : [];
  }
  talk(session: string): Talk | null | undefined { return this.matches.get(session)?.talk?.(); }
  get busy(): boolean { return this.matches.size > 0 || this.conns.size > 0; }
  stats(): { matches: number; connections: number } { return { matches: [...this.matches.values()].filter((m) => m.phase !== 'over').length, connections: this.conns.size }; }
}

/** Asks Supabase with the player's own login; both addresses and the key are public. */
export function supabaseAdmit(url: string, anon: string, http: typeof fetch = fetch): Admit {
  return async (token, room) => {
    if (!url || !anon || !/^[\w.-]{20,6000}$/.test(token)) return null;
    const headers = { apikey: anon, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    const signal = AbortSignal.timeout(8000);
    const [who, state] = await Promise.all([
      http(`${url}/auth/v1/user`, { headers, signal }),
      http(`${url}/rest/v1/rpc/game_state`, { method: 'POST', headers, body: JSON.stringify({ room }), signal }),
    ]);
    if (!who.ok || !state.ok) return null;
    const user = ((await who.json()) as { id?: unknown }).id;
    const s = (await state.json()) as { room?: { game_id?: unknown; settings?: ArenaSettings }; session?: { id?: unknown; status?: unknown; players?: { id?: unknown; display_name?: unknown; username?: unknown }[]; active?: unknown[] } | null; me?: { role?: unknown; status?: unknown } | null };
    if (typeof user !== 'string' || typeof s.session?.id !== 'string' || typeof s.room?.game_id !== 'string') return null;
    // Anybody may read a public room; only who is in it now sits down or looks on, and a look on is for those who joined as spectators.
    if (s.me?.status !== 'joined' || (s.me.role !== 'spectator' && !s.session.players?.some((p) => String(p.id) === user))) return null;
    return { user, session: s.session.id, game: s.room.game_id, players: (s.session.players ?? []).map((p) => String(p.id)), names: (s.session.players ?? []).map((p) => String(p.display_name || p.username || 'Player').slice(0, 40)), settings: s.room.settings ?? {}, live: s.session.status === 'in_progress' };
  };
}
