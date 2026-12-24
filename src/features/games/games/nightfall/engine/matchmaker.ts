import type { BotLevel } from './protocol.ts';
import type { MapChoice, MapId } from './map.ts';
import { MAP_IDS } from './map.ts';
import type { Rng } from './math.ts';
import { createRng } from './math.ts';
import type { Outbox, RoomOptions } from './room.ts';
import { NightfallRoom } from './room.ts';

/**
 * Rooms of one server: quick match (fills the fullest open public room of the asked team size, else opens a new one) and private rooms
 * joined by a 5-letter code. Empty rooms close after a minute. Pure: the transport calls `step()` at the tick rate.
 */
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const MAX_ROOMS = 200;

/** What choosing a room needs to know about it. */
export interface OpenRoom { priv: boolean; size: number; mapId: MapId; phase: string; playerCount: number; space: boolean }

/** The best public room for a quick match: same team size, a map this player wants and has, space; a lobby first (fullest), then a running match with a free slot. */
export function bestRoom<R extends OpenRoom>(rooms: Iterable<R>, size: number, map: MapChoice, known: readonly MapId[]): R | null {
  let best: R | null = null;
  let bestScore = -1;
  for (const r of rooms) {
    if (r.priv || r.size !== size || !r.space || !known.includes(r.mapId)) continue;
    if (map !== 'any' && r.mapId !== map) continue;
    const score = (r.phase === 'lobby' || r.phase === 'countdown' ? 1000 : 0) + r.playerCount;
    if (score > bestScore) { best = r; bestScore = score; }
  }
  return best;
}

/** Five letters nobody mistakes for others; `random` gives numbers from 0 to 1. */
export function roomCode(random: () => number): string {
  let c = '';
  for (let i = 0; i < 5; i++) c += CODE_CHARS[Math.floor(random() * CODE_CHARS.length)];
  return c;
}
export const isRoomCode = (c: string): boolean => c.length === 5 && [...c].every((x) => CODE_CHARS.includes(x));

/** The asked map; for "any" one of those the player's app has. */
export function chooseMap(choice: MapChoice, known: readonly MapId[], random: () => number): MapId {
  if (choice !== 'any' && known.includes(choice)) return choice;
  return known[Math.floor(random() * known.length)] ?? 'industrial';
}

export class Matchmaker {
  readonly rooms = new Map<string, NightfallRoom>();
  private readonly rng: Rng;
  private readonly out: (code: string) => Outbox;

  constructor(seed: number, out: (code: string) => Outbox) {
    this.rng = createRng(seed);
    this.out = out;
  }

  private newCode(): string {
    for (;;) {
      const c = roomCode(() => this.rng.next());
      if (!this.rooms.has(c)) return c;
    }
  }

  /** Opens the room somebody else already gave a code (the lobby of the Cloudflare server, `server/games/`). */
  open(opts: Omit<RoomOptions, 'seed'>): NightfallRoom {
    const room = new NightfallRoom({ ...opts, seed: Math.floor(this.rng.next() * 2 ** 31) }, this.out(opts.code));
    this.rooms.set(opts.code, room);
    return room;
  }

  create(size: number, priv: boolean, map: MapChoice = 'industrial', known: readonly MapId[] = MAP_IDS): NightfallRoom | null {
    if (this.rooms.size >= MAX_ROOMS) return null;
    return this.open({ code: this.newCode(), priv, size, mapId: chooseMap(map, known, () => this.rng.next()) });
  }

  /** A private room for one person: a match against computer players, or the shooting range. */
  createSolo(mode: 'bots' | 'training', level: BotLevel, size: number, map: MapChoice = 'industrial', known: readonly MapId[] = MAP_IDS): NightfallRoom | null {
    if (this.rooms.size >= MAX_ROOMS) return null;
    return this.open({ code: this.newCode(), priv: true, size, mode, level, mapId: chooseMap(map, known, () => this.rng.next()) });
  }

  /** A public room that suits (`bestRoom`), else a new one. */
  quick(size: number, map: MapChoice = 'industrial', known: readonly MapId[] = MAP_IDS): NightfallRoom | null {
    const all = [...this.rooms.values()].map((room) => ({ room, priv: room.priv, size: room.size, mapId: room.mapId, phase: room.phase, playerCount: room.playerCount, space: room.hasRoom() }));
    return bestRoom(all, size, map, known)?.room ?? this.create(size, false, map, known);
  }

  get(code: string): NightfallRoom | null {
    return this.rooms.get(code) ?? null;
  }

  step(): void {
    for (const [code, r] of this.rooms) {
      r.step();
      // An empty shooting range is closed at once, other rooms after a minute (somebody may come back).
      if (r.playerCount === 0 && r.emptyFor > (r.mode === 'training' ? 3 : 60)) this.rooms.delete(code);
    }
  }

  stats(): { rooms: number; players: number; matches: number } {
    let players = 0;
    let matches = 0;
    for (const r of this.rooms.values()) {
      players += r.connectedCount();
      if (r.phase === 'match') matches++;
    }
    return { rooms: this.rooms.size, players, matches };
  }
}
