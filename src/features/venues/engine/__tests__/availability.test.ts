import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { computeVenueAvailability } from '../venue-core/availability.ts';
import { buildSceneModel } from '../venue-core/scene.ts';
import type { DataSourceInfo } from '../venue-core/types.ts';
import { VenueRoom } from '../venue-room/index.ts';
import { cafe, cinemaHall, concertArena } from '../venue-types/index.ts';
import { testRuntime, user } from './helpers.ts';

const mock: DataSourceInfo = { source: 'mock', simulated: true };
const gateOpen = { available: true };

function room(def = cafe, capacity = 4, fill = 1) {
  const created = VenueRoom.create(def, { host: user(`h${Math.random()}`), config: { capacity } }, { runtime: testRuntime() });
  assert.ok(created.ok);
  for (let i = 1; i < fill; i += 1) created.value.join(user(`u${Math.random()}`, { simulated: true }));
  return created.value;
}

describe('venue availability', () => {
  it('is available (and can create rooms) when no rooms exist', () => {
    const a = computeVenueAvailability(cafe, [], gateOpen, mock);
    assert.equal(a.status, 'available');
    assert.equal(a.openRooms, 0);
    assert.equal(a.canCreateRoom, true);
  });

  it('counts only rooms of that venue, with simulated participants separated', () => {
    const rooms = [room(cafe, 10, 3).snapshot(), room(cafe, 10, 2).snapshot(), room(cinemaHall, 10, 5).snapshot()];
    const a = computeVenueAvailability(cafe, rooms, gateOpen, mock);
    assert.equal(a.openRooms, 2);
    assert.equal(a.joinableRooms, 2);
    assert.equal(a.participantCount, 5);
    assert.equal(a.simulatedCount, 3);
    assert.equal(a.dataSource.simulated, true);
  });

  it('is busy when joinable rooms are mostly full', () => {
    const a = computeVenueAvailability(cafe, [room(cafe, 4, 3).snapshot()], gateOpen, mock);
    assert.equal(a.status, 'busy');
  });

  it('is full when no room has a free slot, but a new room can still be created', () => {
    const a = computeVenueAvailability(cafe, [room(cafe, 3, 3).snapshot()], gateOpen, mock);
    assert.equal(a.status, 'full');
    assert.equal(a.joinableRooms, 0);
    assert.equal(a.canCreateRoom, true);
  });

  it('treats locked and closed rooms as not joinable / not open', () => {
    const locked = room(cafe, 10, 2);
    const hostId = locked.hostId as string;
    locked.lock(hostId);
    const closed = room(cafe, 10, 1);
    closed.close(closed.hostId as string);
    const a = computeVenueAvailability(cafe, [locked.snapshot(), closed.snapshot()], gateOpen, mock);
    assert.equal(a.openRooms, 1);
    assert.equal(a.joinableRooms, 0);
    assert.equal(a.status, 'full');
  });

  it('is unavailable when the venue is gated off', () => {
    const a = computeVenueAvailability(cafe, [room().snapshot()], { available: false, reason: 'Turned off' }, mock);
    assert.equal(a.status, 'unavailable');
    assert.equal(a.canCreateRoom, false);
    assert.equal(a.reason, 'Turned off');
  });
});

describe('scene model (renderer-agnostic)', () => {
  it('describes zones and avatars without any rendering dependency', () => {
    const r = room(concertArena, 50, 20);
    const model = buildSceneModel(concertArena, r.snapshot(), { maxAvatars: 10 });
    assert.equal(model.renderer, 'placeholder-2d');
    assert.equal(model.sceneAssetId, 'concert-arena');
    assert.deepEqual(model.zones.map((z) => z.id), ['stage', 'vip-area', 'dance-floor']);
    assert.equal(model.avatars.length, 10);
    assert.equal(model.hiddenAvatarCount, 10);
    assert.equal(model.zones.find((z) => z.id === 'vip-area')?.restricted, true);
    assert.equal(model.zones.find((z) => z.id === 'dance-floor')?.occupants, 19);
  });
});
