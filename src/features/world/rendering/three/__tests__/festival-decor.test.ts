import { dressedChecks } from './dressed.ts';

dressedChecks({
  venueId: 'festival',
  title: 'festival',
  seatIds: ['l1', 'l2', 'l3', 'l4', 'l5', 'l6', 'f1', 'f2', 'f3', 'f4'],
  zone: null,
  capacity: { default: 50, max: 100 },
  minParts: 1200,
  signs: 7,
  wallHeight: null,
  solids: [[0, 17, 'the main stage'], [0, 5.5, 'the sound desk'], [-21, -12.2, 'a food truck'], [21, -12.2, 'the east food truck'], [-17.5, -7.5, 'a picnic table'], [21, 8, 'the Ferris wheel'], [24.8, 1.5, 'a market stall'], [5, -19.8, 'a ticket booth']],
  reach: [[0, -20, 'the gate'], [0, 11, 'in front of the stage'], [-20, 3, 'the chill lawn'], [-13.5, -9.4, 'the food trucks'], [24, 6, 'the fairground'], [-26, 20, 'the north-west corner'], [26, 20, 'the north-east corner'], [26, -20, 'the south-east corner'], [-26, -20, 'the south-west corner'], [0, 21, 'behind the stage']],
});
