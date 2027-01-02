import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { mapSnapshot } from '../mappers.ts';
import { faceRows, faceSize, sideOf, stripSize } from '../roomFaces.ts';
import type { RoomSides } from '../types.ts';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);
const sides = (teams: RoomSides['teams'], places: [number, number] = [4, 4]): RoomSides => ({ places, choose: true, teams });

describe('faces of a waiting room', () => {
  it('shows everybody and every free place once, whatever the number of places', () => {
    for (let places = 2; places <= 12; places += 1) for (let n = 1; n <= places; n += 1) {
      const all = faceRows(ids(n), places, null).flatMap((r) => r.seats);
      assert.equal(all.length, places);
      assert.deepEqual(all.filter((x) => x !== null), ids(n));
    }
  });

  it('never reaches over the edge of a small phone, and faces stay large enough to recognise', () => {
    for (const width of [288, 343, 398, 620]) for (let places = 2; places <= 12; places += 1) {
      for (const rows of [faceRows(ids(1), places, null), ...(places <= 8 ? [faceRows(ids(1), places, sides({ p0: 0 }, [Math.ceil(places / 2), Math.ceil(places / 2)]))] : [])]) {
        const s = faceSize(rows, width);
        const cols = Math.max(...rows.map((r) => r.seats.length));
        assert.ok(s.cell * cols + s.gap * (cols - 1) + (rows[0]!.team === null ? 0 : 24) <= width, `${places} at ${width}`);
        assert.ok(s.face >= 40 && s.face <= s.cell, `${places} at ${width}: ${s.face}`);
      }
    }
  });

  it('a side has its people and its own free places, and never more places than the room', () => {
    const rows = faceRows(ids(5), 8, sides({ p0: 0, p1: 0, p2: 0, p3: 1, p4: 1 }));
    assert.deepEqual(rows.map((r) => r.seats.map((x) => x ?? '-').join()), ['p0,p1,p2,-', 'p3,p4,-,-']);
    assert.deepEqual(faceRows(ids(4), 5, sides({ p0: 0, p1: 0, p2: 1, p3: 1 }, [3, 3])).map((r) => r.seats.length), [3, 3]);
    assert.deepEqual(faceRows(ids(5), 5, sides({ p0: 0, p1: 0, p2: 0, p3: 1, p4: 1 }, [3, 3])).map((r) => r.seats.length), [3, 2]);
  });

  it('somebody the server has not placed yet stands where fewer are', () => {
    assert.deepEqual(sideOf(ids(3), sides({ p0: 0, p1: 0 })), { p0: 0, p1: 0, p2: 1 });
  });

  it('the strip over the keyboard fits twelve people on the smallest phone', () => {
    for (const n of [1, 2, 5, 8, 12]) assert.ok((stripSize(n, 288) + 5) * n + 24 <= 288, String(n));
    assert.equal(stripSize(4, 288), 38);
  });

  it('reads the sides from the server and nothing it does not know', () => {
    const l = mapSnapshot({ lobby: { sides: { places: [4, 4], choose: true, teams: { a: 0, b: 1, c: 7 } } } }).lobby;
    assert.deepEqual(l.sides, { places: [4, 4], choose: true, teams: { a: 0, b: 1 } });
    assert.equal(mapSnapshot({ lobby: {} }).lobby.sides, null);
  });
});
