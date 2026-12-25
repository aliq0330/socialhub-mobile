import type { RoomPage, RoomQuery, RoomSummary } from './ports.ts';

/** The answer of `room_page` made from a whole list: the demo, and a database without that function. A friend's room is known by its access only. */
export function pageOfRooms(all: readonly RoomSummary[], query: RoomQuery): RoomPage {
  const open = query.roomId ? all.filter((r) => r.id === query.roomId) : all;
  const term = query.search?.trim().toLowerCase() ?? '';
  const wanted = open.filter((r) => (!term || r.name.toLowerCase().includes(term)) && (query.only !== 'mine' || r.hostId === query.me) && (query.only !== 'friends' || r.access === 'friends'));
  return { rooms: wanted.slice(0, query.limit), more: wanted.length > query.limit, total: open.length, inside: open.reduce((n, r) => n + r.members, 0) };
}
