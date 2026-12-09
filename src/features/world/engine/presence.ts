import { unknownPlayer } from './playerManager.ts';
import type { PlayerInfo } from './types.ts';

/** Roster of who is in the room (names, avatars, roles). Presence says who is online; the roster says who they are. */
export class Roster {
  private readonly byId = new Map<string, PlayerInfo>();

  replace(members: readonly PlayerInfo[]): void {
    this.byId.clear();
    for (const m of members) this.byId.set(m.userId, m);
  }

  upsert(m: PlayerInfo): void {
    this.byId.set(m.userId, m);
  }

  get(userId: string): PlayerInfo | undefined {
    return this.byId.get(userId);
  }

  getOrUnknown(userId: string): PlayerInfo {
    return this.byId.get(userId) ?? unknownPlayer(userId);
  }

  list(): PlayerInfo[] {
    return [...this.byId.values()];
  }

  setHost(hostId: string | null): void {
    for (const [id, p] of this.byId) {
      const isHost = id === hostId;
      if (p.isHost !== isHost) this.byId.set(id, { ...p, isHost });
    }
  }

  get size(): number {
    return this.byId.size;
  }
}
