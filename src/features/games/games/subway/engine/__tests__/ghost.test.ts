import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { GhostTrack, MAX_POSES, POSE_FIELDS, decodePacket, encodePacket, ghostDelay, ghostInterval, type GhostPose } from '../ghost.ts';

const A = 'aaaaaaaa-0000-4000-8000-000000000001';
const B = 'bbbbbbbb-0000-4000-8000-000000000002';
const pose = (at: number, x = at * 10): GhostPose => ({ at, p: [x, 1, -x], q: [0, 0, 0, 1], t: at, lean: 0.5, air: 0 });

describe('subway ghost packets', () => {
  it('fewer sends per rider as the room fills (about 5 packets a second in the whole room)', () => {
    assert.equal(ghostInterval(2), 700);
    assert.equal(ghostInterval(7), 1400);
    assert.ok(7 / (ghostInterval(7) / 1000) <= 5.01);
    assert.ok(ghostDelay(7) > ghostInterval(7) / 1000);
  });

  it('round-trips poses (3 decimals) for a rider of the race', () => {
    const packet = encodePacket(A, 'riding', [pose(1.23456), pose(1.33456)]);
    assert.equal(packet.s.length, 2 * POSE_FIELDS);
    const back = decodePacket(JSON.parse(JSON.stringify(packet)), [A, B])!;
    assert.equal(back.user, A);
    assert.equal(back.poses.length, 2);
    assert.equal(back.poses[0]!.at, 1.235);
    assert.deepEqual(back.poses[1]!.q, [0, 0, 0, 1]);
    assert.ok(encodePacket(A, 'riding', Array.from({ length: 40 }, (_, i) => pose(i))).s.length === MAX_POSES * POSE_FIELDS);
  });

  it('tells which courier somebody rides as, and only one that exists', () => {
    const packet = encodePacket(A, 'riding', [pose(1)], 'lodos');
    assert.equal(decodePacket(packet, [A])!.poses[0]!.rider, 'lodos');
    assert.equal(decodePacket({ ...packet, r: 'nobody' }, [A])!.poses[0]!.rider, undefined);
    assert.equal('r' in encodePacket(A, 'riding', [pose(1)]), false, 'as before');
  });

  it('drops anything that is not a pose of a rider of this race', () => {
    const good = encodePacket(A, 'riding', [pose(1)]);
    assert.equal(decodePacket(good, [B]), null, 'not a rider of this race');
    assert.equal(decodePacket({ ...good, v: 2 }, [A]), null);
    assert.equal(decodePacket({ ...good, st: 'won' }, [A]), null);
    assert.equal(decodePacket({ ...good, s: good.s.slice(1) }, [A]), null, 'broken length');
    assert.equal(decodePacket({ ...good, s: good.s.map((x, i) => (i === 1 ? 1e9 : x)) }, [A]), null, 'off the course');
    assert.equal(decodePacket({ ...good, s: good.s.map((x, i) => (i === 1 ? Number.NaN : x)) }, [A]), null);
    assert.equal(decodePacket({ ...good, s: good.s.map((x, i) => (i >= 4 && i <= 7 ? 0 : x)) }, [A]), null, 'no rotation');
    assert.equal(decodePacket(encodePacket(A, 'riding', [pose(2), pose(1)]), [A]), null, 'time runs backwards');
    assert.equal(decodePacket('x', [A]), null);
    assert.equal(decodePacket(null, [A]), null);
  });

  it('draws between the two poses around a moment, never across a respawn jump, and forgets stale riders', () => {
    const track = new GhostTrack();
    track.add('riding', [pose(1), pose(1.1), pose(1.2)], 1.2);
    const mid = track.at(1.05)!;
    assert.ok(Math.abs(mid.p[0] - 10.5) < 1e-9);
    assert.equal(track.at(0.5), null, 'before the first pose');
    assert.ok(track.at(1.5), 'shortly after the last pose: hold it');
    assert.equal(track.at(2.5), null, 'stale');
    track.add('riding', [pose(3.5, 0)], 3.5);
    assert.equal(track.at(2.0), null, 'a gap over a second (crash, respawn) is not glided across');
    track.add('riding', [pose(1.15)], 3.6);
    assert.equal(track.poses.at(-1)!.at, 3.5, 'late or repeated poses are ignored');
  });
});
