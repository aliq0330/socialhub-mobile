import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import test from 'node:test';

// @ts-expect-error a tool without types
import { layoutOf } from '../../../../tools/venues/chairs.mjs';
import { beatOf, DJ_TITLES, djTitle, energyOf, heartsNeeded, LIGHTS, readClub } from '../engine/club.ts';
import { bestSeat, FILMS, fitFilm, readCinema, showPhase, showNow } from '../engine/films.ts';
import { freeSeat, lapTime, readBoard, readTables, SPOTS, spotAt } from '../engine/spots.ts';
import { TRACKS } from '../engine/tracks.ts';
import { TREATS, treatPrice } from '../engine/treats.ts';

const root = new URL('../../../../', import.meta.url);
const sql = readFileSync(new URL('supabase/migrations/20270216000000_places.sql', root), 'utf8');
const cafe = readFileSync(new URL('supabase/migrations/20270219000000_cafe_tables.sql', root), 'utf8');
const block = (from: string, text = sql): string => {
  const i = text.indexOf(from);
  assert.ok(i >= 0, from);
  return text.slice(i, text.indexOf(';', i));
};

test('the database has the same tables and machines', () => {
  const read = (text: string) => [...block('insert into public.place_spots', text).matchAll(/\('([\w-]+)', '([\w-]+)', '(\w+)', (\d+), '[^']+', '(\w+)'\)/g)].map((m) => m.slice(1).join('|'));
  // what the first migration made, without the tables the café gave up, with the ones it got
  const gone = new Set([...block('delete from public.place_spots', cafe).matchAll(/'(tavla-\w)'/g)].map((m) => m[1]!));
  assert.equal(gone.size, 2);
  const rows = [...read(sql).filter((r) => !gone.has(r.split('|')[1]!)), ...read(cafe)];
  const mine = Object.entries(SPOTS).flatMap(([venue, spots]) => spots.map((s) => [venue, s.id, s.game, s.players, s.metric].join('|')));
  assert.deepEqual(rows.sort(), mine.sort());
});

test('the database has the same tracks, films and treats', () => {
  const tracks = [...block('insert into public.club_tracks').matchAll(/\('(\w+)', [\d.]+, (\d+), \d+\)/g)].map((m) => `${m[1]}|${m[2]}`);
  assert.deepEqual(tracks.sort(), TRACKS.map((t) => `${t.id}|${t.bpm}`).sort());
  const films = [...block('insert into public.cinema_films').matchAll(/\('(\w+)', (\d+), \d+\)/g)].map((m) => `${m[1]}|${m[2]}`);
  assert.deepEqual(films.sort(), FILMS.map((f) => `${f.id}|${f.seconds}`).sort());
  const treats = new Set([...sql.matchAll(/\('treat_(\w+)', \d+/g)].map((m) => m[1]));
  assert.deepEqual([...treats].sort(), [...new Set(Object.values(TREATS).flat())].sort());
});

test('every track and poster is there and small enough to load on the way', () => {
  for (const t of TRACKS) assert.ok(statSync(new URL(`public/media/club/${t.id}.m4a`, root)).size < 3_500_000, t.id);
  for (const f of FILMS) {
    assert.ok(existsSync(new URL(`assets/cinema/${f.id}.webp`, root)), f.id);
    assert.match(f.url, /^https:\/\/archive\.org\//);
  }
});

test('the chairs of a table exist, belong to one table only, and stand at it', () => {
  for (const [venue, spots] of Object.entries(SPOTS)) {
    const layout = layoutOf(venue) as { seats: { id: string; x: number; z: number }[]; bounds: { maxX: number; maxZ: number } };
    const used = new Set<string>();
    for (const s of spots) {
      for (const id of s.seats) {
        const seat = layout.seats.find((x) => x.id === id);
        assert.ok(seat, `${venue} ${id}`);
        assert.ok(!used.has(id), id);
        used.add(id);
        assert.ok(Math.hypot(seat.x - s.x, seat.z - s.z) < s.reach + 2.2, `${venue} ${id} is far from ${s.id}`);
        assert.equal(spotAt(spots, 0, 0, id)?.id, s.id);
      }
      if (s.seats.length > 0) assert.ok(s.seats.length >= Math.min(s.players, 4), s.id);
      assert.ok(Math.abs(s.x) < layout.bounds.maxX + 0.01 && Math.abs(s.z) < layout.bounds.maxZ + 0.01, s.id);
    }
  }
});

test('standing: the nearest table in reach; sitting elsewhere: none', () => {
  const cafe = SPOTS.cafe!;
  assert.equal(spotAt(cafe, -1.6, -0.9, null)?.id, 'okey');
  assert.equal(spotAt(cafe, -4.9, -2.9, null)?.id, 'tavla-b');
  assert.equal(spotAt(cafe, 40, 40, null), null);
  assert.equal(spotAt(cafe, -1.6, -0.9, 'sofa-1'), null);
});

test('a free chair, the nearest first', () => {
  const all = [{ id: 'a-1', x: 0, z: 0 }, { id: 'a-2', x: 2, z: 0 }];
  const s = SPOTS.cafe!.find((x) => x.id === 'tavla-a')!;
  assert.equal(freeSeat(s, all, new Set(), 2, 0), 'a-2');
  assert.equal(freeSeat(s, all, new Set(['a-2']), 2, 0), 'a-1');
  assert.equal(freeSeat(s, all, new Set(['a-1', 'a-2']), 2, 0), null);
});

test('readers take what the server sends and survive what it does not', () => {
  assert.deepEqual(readTables(null), []);
  assert.deepEqual(readBoard('x'), []);
  assert.equal(readClub(null, 0), null);
  assert.equal(readCinema(undefined, 0), null);
  const t = readTables([{ spot: 'okey', room: 'r', game: 'okey', status: 'waiting', max: 4, min: 2, host: 'u', players: ['u'], watching: 0 }])[0]!;
  assert.equal(t.players.length, 1);
  assert.equal(lapTime(88_000), '1:28.00');
});

test('the clock of the server counts, not the one of the phone', () => {
  const phone = Date.parse('2027-02-16T12:00:00Z');
  const c = readClub({ now: '2027-02-16T12:00:30Z', track: 'voltaic', started_at: '2027-02-16T12:00:00Z', ends_at: '2027-02-16T12:02:10Z', queue: [], likes: 0, crowd: 5 }, phone)!;
  assert.equal(c.startedAt, phone - 30_000);
  assert.equal(beatOf(c).bpm, 120);
  const s = readCinema({ now: '2027-02-16T12:00:30Z', kind: 'open', film: 'bunny', starts_at: '2027-02-16T12:00:40Z', ends_at: '2027-02-16T12:10:37Z', next: [] }, phone)!;
  assert.equal(s.open, true);
  assert.equal(showPhase(s.show!, phone), 'before');
  assert.equal(showPhase(s.show!, phone + 11_000), 'on');
  assert.equal(showPhase(s.show!, phone + 700_000), 'after');
});

test('DJ titles rise with likes, the hall goes wild at half of the listeners', () => {
  assert.equal(djTitle(0).id, 'rookie');
  for (const x of DJ_TITLES) assert.equal(djTitle(x.from).id, x.id);
  assert.equal(djTitle(5000).next, null);
  assert.deepEqual([1, 2, 3, 5].map(heartsNeeded), [1, 1, 2, 2]);
  assert.equal(heartsNeeded(11), 5);
  assert.equal(LIGHTS.length, 6);
  const base = readClub({ now: '2027-02-16T12:00:00Z', dj: { id: 'x' }, likes: 99, crowd: 3 }, 0)!;
  assert.equal(energyOf(base), 1);
  assert.equal(energyOf({ ...base, dj: null }), 0.3);
});

test('a film lies whole on the screen', () => {
  const wide = fitFilm(2.35, 320, 180);
  assert.equal(wide.width, 320);
  assert.ok(wide.top > 0 && wide.left === 0);
  const old = fitFilm(4 / 3, 320, 180);
  assert.ok(old.left > 0 && old.top === 0);
  assert.equal(treatPrice({ treat_tea: 5 }, 'tea'), 5);
  assert.equal(treatPrice(null, 'tea'), null);
});

test('the best seat of the cinema is in the middle, and the next best when it is taken', () => {
  const seats = layoutOf('cinema-hall')!.seats;
  const first = bestSeat(seats, new Set())!;
  const s = seats.find((x) => x.id === first)!;
  assert.ok(Math.abs(s.x) < 1.5);
  assert.notEqual(bestSeat(seats, new Set([first])), first);
  assert.equal(bestSeat(seats, new Set(seats.map((x) => x.id))), null);
});

test('a film of the programme begins at its time, without asking the server again', () => {
  const c = { open: true, show: { film: 'bunny', startsAt: 1_000, endsAt: 598_000 }, next: [{ film: 'steel', startsAt: 900_000 }, { film: 'sintel', startsAt: 1_900_000 }], tickets: {}, stars: {}, video: null, list: [] };
  assert.equal(showNow(c, 899_999)?.film, 'bunny');
  assert.deepEqual(showNow(c, 900_000), { film: 'steel', startsAt: 900_000, endsAt: 900_000 + 734_000 });
  assert.equal(showNow(c, 1_900_001)?.film, 'sintel');
  assert.equal(showNow({ ...c, show: null }, 900_001)?.film, 'steel');
  assert.equal(showNow({ ...c, open: false }, 2_000_000)?.film, 'bunny');
  assert.equal(showNow(null, 5), null);
});
