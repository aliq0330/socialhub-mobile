import { dressedChecks } from './dressed.ts';

dressedChecks({
  venueId: 'park',
  title: 'park',
  seatIds: ['b1', 'b2', 'b3', 'b4', 'n1', 'n2', 'n3', 'n4', 'w1', 'w2'],
  zone: null,
  capacity: { default: 40, max: 100 },
  minParts: 1000,
  signs: 7,
  wallHeight: null,
  solids: [[-11, 10, 'the pond'], [0, 2, 'the fountain'], [12, -10, 'the slide'], [-16, -6, 'the picnic table'], [10, -2, 'the chess table'], [-23.4, 0, 'the west forest belt'], [0, 23.4, 'the north forest belt'], [-10, -23.4, 'the south forest belt'], [-6, -8, 'an oak']],
  reach: [[0, -23, 'the gate'], [0, -15, 'the gate path'], [-20, -18, 'the south-west lawn'], [20, 20, 'the north-east corner'], [-20, 20, 'the north-west corner'], [20, -19, 'the south-east lawn'], [12, 8, 'in front of the gazebo'], [-11, 4.2, 'the pond bench'], [17, -3.5, 'north of the playground'], [-8, 2, 'west of the fountain']],
});
