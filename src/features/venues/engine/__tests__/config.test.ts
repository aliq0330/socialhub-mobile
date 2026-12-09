import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { resolveRoomConfig } from '../venue-core/config.ts';
import { cafe, cinemaHall, concertArena, courtroom, weddingRegistryOffice } from '../venue-types/index.ts';

describe('venue configuration', () => {
  it('fills in each venue\'s own defaults', () => {
    const c = resolveRoomConfig(concertArena);
    assert.ok(c.ok);
    assert.equal(c.value.capacity, 200);
    assert.deepEqual(c.value.settings, { genre: 'electronic', vipAreaOpen: true });
    assert.equal(c.value.visibility, 'public');
    assert.equal(c.value.autoCloseWhenEmpty, true);
  });

  it('keeps configuration independent between venues', () => {
    const concert = resolveRoomConfig(concertArena, { settings: { genre: 'jazz' } });
    const cinema = resolveRoomConfig(cinemaHall, { settings: { movieTitle: 'Metropolis' } });
    assert.ok(concert.ok && cinema.ok);
    assert.deepEqual(Object.keys(concert.value.settings).sort(), ['genre', 'vipAreaOpen']);
    assert.deepEqual(Object.keys(cinema.value.settings).sort(), ['allowChatDuringMovie', 'movieTitle']);
    // a setting that belongs to another venue is rejected, not silently ignored
    const leak = resolveRoomConfig(concertArena, { settings: { movieTitle: 'x' } });
    assert.equal(!leak.ok && leak.error.code, 'invalid-config');
  });

  it('validates setting types, ranges and choices', () => {
    assert.equal(resolveRoomConfig(concertArena, { settings: { genre: 'polka' } }).ok, false);
    assert.equal(resolveRoomConfig(concertArena, { settings: { vipAreaOpen: 'yes' as unknown as boolean } }).ok, false);
    assert.equal(resolveRoomConfig(courtroom, { settings: { caseTitle: 'x'.repeat(81) } }).ok, false);
    assert.equal(resolveRoomConfig(weddingRegistryOffice, { settings: { ceremonyStyle: 'traditional', coupleNames: 'A & B' } }).ok, true);
  });

  it('validates capacity against the venue limits', () => {
    assert.equal(resolveRoomConfig(cafe, { capacity: 24 }).ok, true);
    for (const capacity of [1, 25, 12.5, Number.NaN]) {
      const r = resolveRoomConfig(cafe, { capacity });
      assert.equal(!r.ok && r.error.code, 'invalid-capacity', String(capacity));
    }
    // the same number is fine for a bigger venue
    assert.equal(resolveRoomConfig(concertArena, { capacity: 25 }).ok, true);
  });

  it('validates title and visibility', () => {
    assert.equal(resolveRoomConfig(cafe, { title: '   ' }).ok, false);
    assert.equal(resolveRoomConfig(cafe, { title: 'x'.repeat(61) }).ok, false);
    assert.equal(resolveRoomConfig(cafe, { visibility: 'secret' as never }).ok, false);
    const ok = resolveRoomConfig(cafe, { title: '  Morning coffee  ', visibility: 'friends' });
    assert.ok(ok.ok);
    assert.equal(ok.value.title, 'Morning coffee');
  });
});
