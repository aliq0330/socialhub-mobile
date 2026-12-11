import { dressedChecks } from './dressed.ts';

dressedChecks({
  venueId: 'shopping-mall',
  title: 'shopping mall',
  seatIds: ['b1', 'b2', 'b3', 'b4', 'b5', 'f1', 'f2', 'f3', 'f4'],
  zone: null,
  capacity: { default: 30, max: 100 },
  minParts: 1000,
  signs: 10,
  wallHeight: 7,
  solids: [[0, 0, 'the fountain'], [-14, 12.4, 'the clothing shop'], [14, -12.4, 'the sports shop'], [-9, 2, 'a kiosk'], [6.5, -12.6, 'the information desk'], [7, 12.4, 'the escalator'], [-6, 6, 'a planter'], [-2.2, 7.6, 'a food-court table']],
  reach: [[0, -13, 'the door'], [-14, 8.2, 'in front of the clothing shop'], [14, 8.2, 'in front of the electronics shop'], [0, 8.2, 'in front of the food shop'], [-7, 13, 'the west corridor'], [-20, 0, 'the west end'], [20, 0, 'the east end'], [-14, -8.2, 'in front of the books'], [14, -8.2, 'in front of the sports shop']],
});
