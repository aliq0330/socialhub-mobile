import { SHOW, TALL, alongWalls, fixed, spot, type Plan, type Room, type WallLine } from './world.ts';

/** The toy shop after closing time: a carousel in the middle, a world of its own behind every door. */
const rooms: readonly Room[] = [
  { id: 'plush', x0: 0, z0: 0, x1: 11, z1: 7 }, { id: 'trains', x0: 11, z0: 0, x1: 25, z1: 6.5 }, { id: 'robots', x0: 25, z0: 0, x1: 36, z1: 7.5 },
  { id: 'bricks', x0: 0, z0: 7, x1: 11, z1: 15 }, { id: 'carousel', x0: 11, z0: 6.5, x1: 25, z1: 16.5, tall: 5.4 }, { id: 'dolls', x0: 25, z0: 7.5, x1: 36, z1: 14.5 },
  { id: 'balls', x0: 0, z0: 15, x1: 11, z1: 23 }, { id: 'checkout', x0: 11, z0: 16.5, x1: 25, z1: 23 }, { id: 'boardgames', x0: 25, z0: 14.5, x1: 30.5, z1: 23 }, { id: 'workshop', x0: 30.5, z0: 14.5, x1: 36, z1: 23 },
];
const lines: readonly WallLine[] = [
  { across: true, at: 0, from: 0, to: 36, outer: true, open: [], glass: [[1.4, 3.2, 1.6, 2.8], [7.8, 9.6, 1.6, 2.8], [12, 13.6, 1.7, 2.8], [22.4, 24, 1.7, 2.8], [32, 34.4, 1.6, 2.8]] },
  { across: true, at: 23, from: 0, to: 36, outer: true, open: [], glass: [[2, 4, 1, 2.6], [6.6, 8.6, 1, 2.6], [12.4, 15, 0.6, 2.7], [16.4, 19.6, 0.12, 2.7], [21, 23.6, 0.6, 2.7]] },
  { across: false, at: 0, from: 0, to: 23, outer: true, open: [], glass: [[10.4, 11.8, 1.9, 2.8], [18, 19.8, 1, 2.6]] },
  { across: false, at: 36, from: 0, to: 23, outer: true, open: [], glass: [[1, 2.4, 1.6, 2.8], [10.4, 11.6, 1, 2.6], [20, 21.6, 1, 2.6]] },
  { across: true, at: 7, from: 0, to: 11, outer: false, open: [[1.6, 3.2], [7.6, 9.2]] },
  { across: true, at: 15, from: 0, to: 11, outer: false, open: [[1.6, 3.2], [7.6, 9.2]] },
  { across: true, at: 6.5, from: 11, to: 25, outer: false, open: [[12.6, 14.2], [21.8, 23.4]] },
  { across: true, at: 16.5, from: 11, to: 25, outer: false, open: [[15.6, 20.4]] },
  { across: true, at: 7.5, from: 25, to: 36, outer: false, open: [[26.4, 28], [33, 34.6]] },
  { across: true, at: 14.5, from: 25, to: 36, outer: false, open: [[26.6, 28.2], [33, 34.6]] },
  { across: false, at: 11, from: 0, to: 23, outer: false, open: [[2.6, 4.4], [9.4, 12.8], [18.8, 20.6]] },
  { across: false, at: 25, from: 0, to: 23, outer: false, open: [[2.6, 4.4], [9.2, 12.6], [18.6, 20.2]] },
  { across: false, at: 30.5, from: 14.5, to: 23, outer: false, open: [[17.6, 19.2]] },
];
const shelf = (x: number, z: number, r: number, w: number) => fixed('toyshelf', x, z, r, w, 0.44, 2.05);
const things = [
  // soft animals
  fixed('bigteddy', 5.5, 1.1, 0, 2.1, 1.7, 2.3), shelf(0.4, 5, 90, 2.4), shelf(10.6, 5.7, -90, 1.6), fixed('island', 5.4, 4.3, 0, 2.6, 1.1, 0.5), fixed('toyposter', 0.17, 2.3, 90, 1.5, 0.03, 1.1, { y: 1.2, ...SHOW }),
  // trains
  fixed('traintable', 18, 3.3, 0, 5, 2, 0.82), shelf(16, 0.42, 0, 3), shelf(20, 0.42, 0, 3), shelf(18, 6.12, 180, 4.6), fixed('signal', 11.9, 1, 0, 0.5, 0.5, 2.6), fixed('signal', 24.1, 5.6, 180, 0.5, 0.5, 2.6),
  // robots
  fixed('bigrobot', 30.5, 1.35, 0, 1.7, 1.2, 2.7), shelf(27.4, 0.42, 0, 2.6), shelf(35.6, 4.6, -90, 2.6), fixed('island', 30.6, 4.6, 0, 2.6, 1.1, 0.5), fixed('toyposter', 30.5, 7.38, 180, 2.4, 0.03, 1.1, { y: 1.2, ...SHOW }),
  // bricks
  fixed('brickcastle', 5.3, 11, 0, 3.2, 2.4, 1.7), shelf(0.4, 8.9, 90, 2.2), shelf(0.4, 13.5, 90, 2), fixed('pencils', 10.4, 7.7, 0, 0.7, 0.7, 2.9, TALL), fixed('pencils', 10.4, 14.3, 0, 0.7, 0.7, 2.9, TALL), fixed('bigbrick', 5.4, 14.5, 90, 0.8, 1.6, 0.9),
  // the carousel
  fixed('carousel', 18, 11.5, 0, 3.3, 3.3, 4, TALL), fixed('gifttower', 13, 8.3, 20, 1.2, 1.2, 1.9), fixed('gifttower', 23.1, 14.7, -15, 1.2, 1.2, 1.9), fixed('biggiraffe', 23.7, 7.9, -35, 1, 1.5, 3.8), fixed('gumstand', 12.1, 15.3, 0, 0.8, 0.8, 1.7), fixed('hangstars', 18, 11.5, 0, 11, 8, 0.6, { y: 4, ...SHOW }), shelf(18, 6.9, 0, 4),
  // dolls
  fixed('bigdollhouse', 30.6, 11, 0, 2.8, 1.2, 2.3), shelf(35.6, 8.9, -90, 1.9), shelf(35.6, 13.1, -90, 2), fixed('teatable', 27.6, 12.9, 0, 1, 1, 0.55), fixed('toyposter', 30.4, 7.63, 0, 2.4, 0.03, 1.1, { y: 1.2, ...SHOW }),
  // balls
  fixed('ballpool', 5.3, 19, 0, 4.6, 2.8, 0.58), fixed('hoop', 5.4, 15.12, 0, 1.8, 1.2, 1.1, { y: 1.9, ...SHOW }), shelf(0.4, 21.5, 90, 2.2), shelf(10.6, 17, -90, 2), fixed('slide', 9.7, 22, 0, 1, 1.6, 1.7),
  // tills
  fixed('till', 18, 20.9, 0, 3.2, 0.7, 1.02), fixed('claw', 24.5, 22, -90, 1, 0.9, 1.95), fixed('claw', 11.5, 22, 90, 1, 0.9, 1.95), fixed('gifttower', 13.2, 18.1, 30, 1.1, 1.1, 1.7), fixed('pencils', 15, 17.1, 0, 0.6, 0.6, 2.9, TALL), fixed('pencils', 21, 17.1, 0, 0.6, 0.6, 2.9, TALL),
  // games on a table
  shelf(27.7, 22.6, 180, 3.6), shelf(25.4, 16.6, 90, 1.9), fixed('playtable', 28.4, 20.7, 0, 1.5, 0.9, 0.7), fixed('toyposter', 30.38, 15.9, -90, 1.6, 0.03, 1.1, { y: 1.2, ...SHOW }),
  // where toys are mended
  fixed('workbench', 33.1, 22.5, 180, 3.6, 0.8, 0.92), fixed('tools', 33.1, 22.82, 180, 3, 0.05, 0.9, { y: 1.25, ...SHOW }), fixed('rack', 35.6, 16.2, -90, 0.92, 0.6, 1.9), fixed('rack', 35.6, 17.2, -90, 0.92, 0.6, 1.9), fixed('rack', 35.6, 18.2, -90, 0.92, 0.6, 1.9),
];
export const TOYSHOP: Plan = {
  w: 36, h: 23, rooms, lines, fixed: things,
  spots: alongWalls({ rooms, lines, fixed: things }, {
    plush: ['teddy', 'bunny', 'penguin', 'giraffe', 'teddy', 'rockhorse', 'bunny', 'duck', 'penguin', 'present'],
    trains: ['train', 'soldier', 'toycar', 'present', 'train', 'suitcase', 'drum', 'toycar', 'jackbox', 'soldier'],
    robots: ['robot', 'rocket', 'toycar', 'robot', 'spintop', 'present', 'rocket', 'gumball', 'robot', 'rings'],
    bricks: ['blocks', 'rings', 'present', 'blocks', 'toycar', 'dollhouse', 'blocks', 'spintop', 'duck', 'rings'],
    carousel: ['rockhorse', 'present', 'gumball', 'jackbox', 'teddy', 'soldier', 'plant', 'giraffe', 'present', 'beachball'],
    dolls: ['dollhouse', 'bunny', 'tent', 'rockhorse', 'teddy', 'present', 'dollhouse', 'jackbox', 'spintop', 'tent'],
    balls: ['beachball', 'duck', 'cone', 'beachball', 'rings', 'penguin', 'duck', 'cone', 'spintop', 'drum'],
    checkout: ['present', 'gumball', 'trashcan', 'plant', 'duck', 'present', 'soldier', 'suitcase', 'gumball', 'teddy'],
    boardgames: ['stool', 'blocks', 'present', 'rings', 'jackbox', 'stool', 'spintop', 'plant', 'carton', 'dollhouse'],
    workshop: ['carton', 'stool', 'robot', 'rockhorse', 'bucket', 'carton', 'train', 'trashcan', 'soldier', 'drum'],
  }, [
    ...[[15.3, 9], [20.7, 9], [15.3, 14], [20.7, 14]].map(([x, z]) => spot(x!, z!, 45, 'rockhorse', 'present', 'teddy')), ...[[15.1, 11.5], [20.9, 11.5]].map(([x, z]) => spot(x!, z!, 90, 'gumball', 'jackbox', 'beachball')),
    ...[3.2, 7.7].map((x) => spot(x, 4.3, 0, 'teddy', 'bunny', 'penguin')), ...[14.6, 21.4].map((x) => spot(x, 3.3, 90, 'train', 'stool', 'toycar')), ...[28.4, 32.8].map((x) => spot(x, 4.6, 20, 'robot', 'rocket', 'spintop')),
    spot(2.9, 11, 30, 'blocks', 'rings', 'present'), spot(7.7, 11.4, -30, 'blocks', 'toycar', 'duck'), spot(5.3, 9.2, 0, 'blocks', 'dollhouse', 'rings'), spot(28.4, 9.9, 40, 'rockhorse', 'tent', 'bunny'), spot(32.9, 10.6, -40, 'teddy', 'dollhouse', 'jackbox'), spot(28.5, 13.3, -90, 'stool', 'teddy', 'bunny'), spot(26.7, 12.5, 90, 'stool', 'teddy', 'bunny'),
    spot(2.3, 19, 0, 'beachball', 'duck', 'cone'), spot(8.3, 19, 0, 'beachball', 'duck', 'rings'), spot(5.3, 21.1, 0, 'beachball', 'penguin', 'cone'), spot(28.4, 19.6, 0, 'stool', 'stool', 'blocks'), spot(27.2, 20.7, 90, 'stool', 'stool', 'present'), spot(33, 20.4, 180, 'stool', 'rockhorse', 'robot'),
  ]),
  hideFrom: { x: 18, z: 8.4 },
  seekFrom: [[17.2, 19.9], [18.8, 19.9], [17.2, 18.9], [18.8, 18.9]],
  tour: ['plush', 'carousel', 'robots', 'balls', 'trains', 'dolls', 'bricks', 'checkout'],
  stage: { x: 18, z: 14.6 },
};
