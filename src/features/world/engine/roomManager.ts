import type { EndReason } from './connection.ts';
import type { RoomClock } from './roomClock.ts';
import type { JoinedRoom, RoomErrorCode, RoomResult, RoomSummary, WorldRoomService } from './ports.ts';
import type { RoomId } from './types.ts';
import { translate } from '../../../core/i18n/translate.ts';

export type HeartbeatOutcome = { kind: 'ok'; status: RoomSummary['status']; hostId: string | null; clock?: RoomClock } | { kind: 'lapsed' } | { kind: 'transient' } | { kind: 'ended'; reason: EndReason };

/** Maps a backend error code on a heartbeat to what the session should do about it. */
export function classifyHeartbeatError(code: RoomErrorCode): HeartbeatOutcome {
  switch (code) {
    case 'session_replaced':
      return { kind: 'ended', reason: 'replaced' };
    case 'moved':
      return { kind: 'ended', reason: 'replaced' };
    case 'room_closed':
      return { kind: 'ended', reason: 'room_closed' };
    case 'banned':
      return { kind: 'ended', reason: 'banned' };
    case 'removed':
      return { kind: 'ended', reason: 'removed' };
    case 'timed_out':
    case 'not_in_room':
      return { kind: 'lapsed' };
    case 'not_signed_in':
    case 'forbidden':
      return { kind: 'ended', reason: 'removed' };
    default:
      return { kind: 'transient' };
  }
}

/**
 * Owns "which room am I in". The backend enforces one active room per user and joins atomically, so a failed
 * join leaves the previous room intact: this class mirrors that and never clears `current` on failure.
 */
export class RoomManager {
  current: JoinedRoom | null = null;
  private readonly service: WorldRoomService;

  constructor(service: WorldRoomService) {
    this.service = service;
  }

  private adopt(result: RoomResult<JoinedRoom>): RoomResult<JoinedRoom> {
    if (result.ok) this.current = result.value;
    return result;
  }

  async join(roomId: RoomId, password?: string): Promise<RoomResult<JoinedRoom>> {
    const cur = this.current;
    if (cur && cur.room.id === roomId) return { ok: true, value: cur };
    return this.adopt(await this.service.joinRoom(roomId, password));
  }

  async create(input: Parameters<WorldRoomService['createRoom']>[0]): Promise<RoomResult<JoinedRoom>> {
    return this.adopt(await this.service.createRoom(input));
  }

  async quickJoin(venueId: string, capacity: number, newRoomName: string): Promise<RoomResult<JoinedRoom>> {
    return this.adopt(await this.service.quickJoin(venueId, capacity, newRoomName));
  }

  /** Re-enters the current room after the lease lapsed: new session id and epoch. */
  async rejoin(password?: string): Promise<RoomResult<JoinedRoom>> {
    if (!this.current) return { ok: false, code: 'not_in_room', message: translate('multiplayer.roomManager.roomRejoin') };
    return this.adopt(await this.service.joinRoom(this.current.room.id, password));
  }

  async leave(): Promise<void> {
    const room = this.current;
    this.current = null;
    if (room) await this.service.leaveRoom(room.room.id);
  }

  /** Drop local state without telling the backend (it already removed us: kicked, room closed, replaced). */
  forget(): void {
    this.current = null;
  }

  async heartbeat(): Promise<HeartbeatOutcome> {
    const room = this.current;
    if (!room) return { kind: 'ended', reason: 'left' };
    const r = await this.service.heartbeat(room.room.id, room.sessionId);
    if (r.ok) return { kind: 'ok', ...r.value };
    return classifyHeartbeatError(r.code);
  }
}
