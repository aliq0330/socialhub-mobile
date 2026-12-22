import type { BotLevel } from './protocol.ts';
import type { MapChoice, MapId } from './map.ts';
import { MAP_IDS } from './map.ts';
import type { Rng } from './math.ts';
import { createRng } from './math.ts';
import type { Outbox } from './room.ts';
import { NightfallRoom } from './room.ts';

/**
 * Rooms of one server: quick match (fills the fullest open public room of the asked team size, else opens a new one) and private rooms
 * joined by a 5-letter code. Empty rooms close after a minute. Pure: the transport calls `step()` at the tick rate.
 */
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const MAX_ROOMS = 200;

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
      let c = '';
      for (let i = 0; i < 5; i++) c += CODE_CHARS[Math.floor(this.rng.next() * CODE_CHARS.length)];
      if (!this.rooms.has(c)) return c;
    }
  }

  /** The asked map; for "any" one of those the player's app has. */
  private pickMap(choice: MapChoice, known: readonly MapId[]): MapId {
    if (choice !== 'any' && known.includes(choice)) return choice;
    return known[Math.floor(this.rng.next() * known.length)] ?? 'industrial';
  }

  create(size: number, priv: boolean, map: MapChoice = 'industrial', known: readonly MapId[] = MAP_IDS): NightfallRoom | null {
    if (this.rooms.size >= MAX_ROOMS) return null;
    const code = this.newCode();
    const room = new NightfallRoom({ code, priv, size, seed: Math.floor(this.rng.next() * 2 ** 31), mapId: this.pickMap(map, known) }, this.out(code));
    this.rooms.set(code, room);
    return room;
  }

  /** A private room for one person: a match against computer players, or the shooting range. */
  createSolo(mode: 'bots' | 'training', level: BotLevel, size: number, map: MapChoice = 'industrial', known: readonly MapId[] = MAP_IDS): NightfallRoom | null {
    if (this.rooms.size >= MAX_ROOMS) return null;
    const code = this.newCode();
    const room = new NightfallRoom({ code, priv: true, size, seed: Math.floor(this.rng.next() * 2 ** 31), mode, level, mapId: this.pickMap(map, known) }, this.out(code));
    this.rooms.set(code, room);
    return room;
  }

  /** The best public room for a quick match: same team size, a map this player wants and has, space; a lobby first (fullest), then a running match with a free slot. */
  quick(size: number, map: MapChoice = 'industrial', known: readonly MapId[] = MAP_IDS): NightfallRoom | null {
    let best: NightfallRoom | null = null;
    let bestScore = -1;
    for (const r of this.rooms.values()) {
      if (r.priv || r.size !== size || !r.hasRoom() || !known.includes(r.mapId)) continue;
      if (map !== 'any' && r.mapId !== map) continue;
      const score = (r.phase === 'lobby' || r.phase === 'countdown' ? 1000 : 0) + r.playerCount;
      if (score > bestScore) {
        best = r;
        bestScore = score;
      }
    }
    return best ?? this.create(size, false, map, known);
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
