import { dressedChecks } from './dressed.ts';

dressedChecks({
  venueId: 'home',
  title: 'home',
  seatIds: ['s1', 's2', 's3', 'a1', 'k1', 'k2', 'd1', 'd2', 'd3', 'd4'],
  zone: null,
  capacity: { default: 8, max: 15 },
  minParts: 500,
  signs: 5,
  wallHeight: 3.2,
  solids: [[-3, 1.45, 'the back of the sofa'], [-3, 3.7, 'the coffee table'], [-3, 4.6, 'the TV unit'], [3.1, 4.55, 'the kitchen counter'], [3.6, 3.0, 'the island'], [3.6, -1.2, 'the dining table'], [-4.6, -3.6, 'the bed'], [-5.6, -0.7, 'the wardrobe']],
  reach: [[-3, 2.65, 'in front of the sofa'], [0, -3.5, 'inside the front door'], [5.2, 1.0, 'the balcony door'], [-1.0, -2.0, 'the bedroom side'], [3.6, 1.2, 'beside the island'], [5.2, -2.5, 'east of the table']],
});
