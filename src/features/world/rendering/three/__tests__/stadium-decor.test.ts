import { dressedChecks } from './dressed.ts';

const ids = Array.from({ length: 5 }, (_, r) => Array.from({ length: 10 }, (_, c) => [`n${r + 1}-${c + 1}`, `s${r + 1}-${c + 1}`]).flat()).flat();

dressedChecks({
  venueId: 'stadium',
  title: 'stadium',
  seatIds: ids,
  zone: null,
  capacity: { default: 50, max: 100 },
  minParts: 1200,
  signs: 6,
  wallHeight: null,
  solids: [[-23, 0, 'the west goal'], [23, 0, 'the east goal'], [-19.5, -12.2, 'the west bench'], [26.6, 7, 'a kiosk'], [-28.4, 5.5, 'a ticket booth'], [26.8, 18.4, 'a floodlight tower'], [8, 11.9, 'the advertising boards'], [28.4, 4.5, 'the scoreboard leg'], [12.8, 16.8, 'the stand side wall']],
  reach: [[-27.5, 0, 'the main gate'], [0, 0, 'the centre circle'], [0, 12.2, 'the north stairs'], [0, 19, 'the top of the north stairs'], [0, -19, 'the top of the south stairs'], [20, 8, 'the pitch corner'], [-20, -8, 'the other pitch corner'], [25, 0, 'behind the east goal'], [-18, 17, 'behind the north stand, west'], [18, -17, 'behind the south stand, east']],
});
