import { dressedChecks } from './dressed.ts';

dressedChecks({
  venueId: 'beach',
  title: 'beach',
  seatIds: ['t1', 't2', 't3', 't4', 't5', 'k1', 'k2', 'k3'],
  zone: null,
  capacity: { default: 30, max: 80 },
  minParts: 700,
  signs: 6,
  wallHeight: null,
  solids: [[-10, 14, 'the sea'], [10, 16, 'the sea, east'], [-18, -12.4, 'the beach bar'], [14, -4, 'the volleyball net'], [21, 5, 'the lifeguard tower'], [-7, -16.6, 'a beach hut'], [-6, 6.5, 'the beached boat']],
  reach: [[0, 17, 'the end of the pier'], [0, 11, 'the pier root'], [-18, -9.5, 'in front of the beach bar'], [10.8, -4, 'the volleyball court'], [-23, 0, 'the west end'], [23, -8, 'the east end'], [0, 8, 'the shore'], [0, -13, 'the boardwalk']],
});
