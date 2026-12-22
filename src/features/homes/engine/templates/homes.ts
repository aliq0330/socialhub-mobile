import type { HomeDoc } from '../types.ts';
import { Builder, f } from './builder.ts';
import { bedGroup, deskGroup, diningGroup, hedges, loungeGroup } from './sets.ts';

const BLACK = f('blackmetal', '#1d1e20');
const WHITE = f('paint', '#f3f1ec');

function fence(b: Builder, w: number, d: number, gate: [number, number], low: ReturnType<typeof f> | null): void {
  const x = w / 2 - 0.4;
  const z = d / 2 - 0.4;
  b.wall(0, -x, -z, x, -z, 'hedge', 0.7, 1.8, hedges).wall(0, -x, -z, -x, z, 'hedge', 0.7, 1.8, hedges).wall(0, x, -z, x, z, 'hedge', 0.7, 1.8, hedges);
  if (low) b.wall(0, -x, z, gate[0], z, 'low', 0.3, 0.9, low).wall(0, gate[1], z, x, z, 'low', 0.3, 0.9, low);
}

/** A quiet single-storey house: white walls, pale oak, one large room towards the garden. */
export function minimalHouse(): HomeDoc {
  const b = new Builder({ w: 26, d: 26, levels: [2.8], height: 0.12, ground: f('grass'), edge: f('plaster', '#f8f7f4'), top: f('gravel', '#dedbd4'), over: 0.7, rim: 0.06, hour: 9.5, north: -35 }, { outer: f('plaster', '#f8f7f4'), inner: f('paint', '#f8f6f1'), frame: f('whiteoak'), door: WHITE, entrance: f('whiteoak') });
  const floor = f('whiteoak');
  b.room(0, -7, -3.5, 1.5, 3.5, 'living', { floor });
  b.room(0, 1.5, -3.5, 4, -0.8, 'bathroom', { floor: f('microcement', '#d9d3c7'), wall: f('microcement', '#e6e0d5') });
  b.room(0, 4, -3.5, 7, -0.8, 'office', { floor });
  b.room(0, 1.5, -0.8, 7, 3.5, 'bedroom', { floor });
  b.paint().accent(0, 4, 3, f('paint', '#e9e3d6'));
  b.open(0, -6, 3.5, 'entrance').open(0, -2, 3.5, 'slide4', { w: 5.6, h: 2.5 }).open(0, 1.5, 0, 'door').open(0, 3.1, -0.8, 'pocket').open(0, 5.8, -0.8, 'door');
  b.open(0, 4.6, 3.5, 'slide4', { w: 3.8, h: 2.4 }).open(0, 7, 1.4, 'panorama', { w: 1.6, h: 2, y: 0.4 }).open(0, 5.5, -3.5, 'panorama', { w: 2, h: 1.6, y: 0.8 }).open(0, 2.7, -3.5, 'strip', { w: 1.4 }).open(0, -2.8, -3.5, 'strip', { w: 3.4, h: 0.6, y: 1.35 });
  b.line(0, -6.9, -3.4, 0, ['kit-pantry', 'kit-fridge', 'kit-drawers', 'kit-sink', 'kit-stove', 'kit-base', 'kit-dishwasher'], { m: {} }).put('kit-island', 0, -4.6, -1.35).row('stool-bar', 0, [-5.2, -0.55], [-4, -0.55], 3, 180).put('bowl', 0, -4.6, -1.35).put('pendant-trio', 0, -4.6, -1.35).put('coffee-machine', 0, -3, -3.1).put('kettle', 0, -1.9, -3.1);
  b.set(0, 0.1, -1.75, 90, diningGroup('dining-round', 'chair-shell', 0, 0.98, 1)).put('pendant-rattan', 0, 0.1, -1.75).put('flowervase', 0, 0.1, -1.75);
  b.set(0, -0.6, 1.5, -90, loungeGroup('sofa-line-3', 'coffee-round', null, 'rug-organic', f('carpet', '#e6e0d2'))).put('tv-unit', 0, -3.4, 1.5, 90).put('tv-stand', 0, -3.4, 1.5, 90).put('monstera', 0, -3.4, 3).put('lamp-tripod', 0, 1, -0.2).put('spot-track', 0, -2, 1.4).put('art-large', 0, 1.3, 1.5).put('shoe-bench', 0, -6.75, 1.9, 90).put('mirror-round', 0, -6.9, 0.9);
  b.set(0, 5.6, 1.4, -90, bedGroup('bed-platform', 1.9, 'lamp-mushroom', f('carpet', '#e2dccf'))).put('art-square', 0, 6.9, -0.4).put('planter-tall', 0, 2, 3.1).put('pendant-rattan', 0, 3.4, 1.4);
  b.line(0, 6.9, -3.35, -90, ['wardrobe-4']).set(0, 5.1, -3, 0, deskGroup('desk-studio', 'chair-office', 'laptop')).put('lamp-desk', 0, 5.6, -3.1).put('lamp-ceiling', 0, 5.4, -2.1);
  b.put('toilet', 0, 1.95, -3.05, 0).put('vanity', 0, 3.85, -2.4, -90).put('mirror-round', 0, 3.85, -2.4).put('shower', 0, 2.2, -1.35, 180).row('spot-recessed', 0, [2, -2.2], [3.4, -2.2], 2);
  b.area(0, 'terrace', -7, 3.61, 7, 7.4, f('bigtiles', '#e4e0d7')).area(0, 'path', -6.6, 7.41, -5.4, 13, f('bigtiles', '#dedad1')).area(0, 'pool', -3, 4.9, 2.2, 6.9, f('mosaic', '#d5ecec')).area(0, 'bed', 7.5, -3, 9, 7, f('gravel', '#e3ded3'));
  b.put('lounger', 0, 4, 5.9, 0).put('lounger', 0, 5.2, 5.9, 0).put('fire-pit', 0, -9.6, 5).row('swing-chair', 0, [-11, 4.4], [-10.6, 6.2], 2, 90).put('tree_aspen', 0, 10.4, 3).put('tree_aspen', 0, -10.4, -4).put('tree_blossom', 0, 9.4, 10).put('tree_ficus', 0, 10, -7).row('grasstuft', 0, [8.2, -2.4], [8.2, 6.4], 9, 30).row('lamp-bollard', 0, [-5, 8], [-5, 12], 3).put('rock1', 0, 8.3, 1, 20);
  fence(b, 26, 26, [-7, -5], f('plaster', '#f8f7f4'));
  return b.done();
}

/** A family house with a brick front, tiled gable roof and classic windows. */
export function countryHouse(): HomeDoc {
  const b = new Builder({ w: 30, d: 30, levels: [2.7, 2.6], height: 0.45, ground: f('grass', '#eef0d8'), edge: f('stonewall', '#ffffff'), top: f('gravel'), over: 0.2, rim: 0.1, hour: 18.2, north: 60 }, { outer: f('whitebrick', '#f3ede2'), inner: f('paint', '#f2ead9'), frame: f('paint', '#f7f5ef'), door: f('paint', '#f3efe6'), entrance: f('paint', '#33473a') });
  const wood = f('planks');
  b.room(0, -1.4, -4, 1.4, 4, 'hall', { floor: f('checker') });
  b.room(0, 1.4, -0.4, 6, 4, 'living', { floor: wood, wall: f('paint', '#e8dfcd') });
  b.room(0, 1.4, -4, 6, -0.4, 'kitchen', { floor: f('terracotta') });
  b.room(0, -6, 0.2, -1.4, 4, 'office', { floor: wood, wall: f('paint', '#5b7057') });
  b.room(0, -6, -4, -1.4, 0.2, 'dining', { floor: wood, wall: f('damask', '#efe3cf') });
  b.room(1, -1.4, -4, 1.4, 4, 'hall', { floor: wood });
  b.room(1, 1.4, -0.4, 6, 4, 'bedroom', { floor: wood, wall: f('paint', '#dbe3e4') });
  b.room(1, 1.4, -4, 6, -0.4, 'bathroom', { floor: f('checker', '#f4f4f0'), wall: f('tilelong', '#f8f8f4') });
  b.room(1, -6, 0.2, -1.4, 4, 'kids', { floor: wood, wall: f('stripes', '#f3e3d8') });
  b.room(1, -6, -4, -1.4, 0.2, 'bedroom', { floor: wood, wall: f('botanic', '#eef0e4') });
  b.stair(0, -0.8, 0, 0, { w: 1, k: 'closed', f: f('oak'), rail: 'bars' });
  b.paint();
  b.open(0, 0.3, 4, 'entrance').open(0, 1.4, 2.8, 'doordouble', { w: 1.5, h: 2.2 }).open(0, 1.4, -2.9, 'doorpanel').open(0, -1.4, 3.1, 'doorpanel').open(0, -1.4, -3.1, 'doorpanel').open(0, 3.7, -0.4, 'arch', { w: 1.8, h: 2.2 }).open(0, 3.8, -4, 'windowclassic', { w: 1.6, h: 1.1, y: 1.05 });
  for (const x of [-4.7, -2.7, 2.7, 4.7]) b.open(0, x, 4, 'windowclassic').open(1, x, 4, 'windowclassic', { h: 1.4 });
  b.open(1, 0.3, 4, 'windowclassic', { h: 1.4 }).open(0, 6, 1.8, 'windowclassic', { w: 1.4 }).open(0, -3.7, -4, 'windowclassic', { w: 1.6 }).open(0, -6, 2, 'windowclassic').open(0, 6, -2.4, 'doorglass').open(1, 6, 1.8, 'windowclassic', { h: 1.4 }).open(1, 3.8, -4, 'windowclassic', { h: 1.2, y: 1 }).open(1, -3.7, -4, 'windowclassic', { h: 1.4 }).open(1, -6, 2.1, 'windowclassic', { h: 1.4 });
  b.open(1, 1.4, 3, 'doorpanel').open(1, 1.4, -3, 'doorpanel').open(1, -1.4, 3, 'doorpanel').open(1, -1.4, -3.2, 'doorpanel');
  b.put('fireplace', 0, 4.9, -0.1, 0).set(0, 4.3, 2, 180, loungeGroup('sofachester', 'coffeetable2', null, 'rug-rect', f('jacquard', '#b0573b'))).put('armchair1', 0, 5.25, 1.15, -60).put('floorlamp2', 0, 2.6, 3.6).put('bookcase1', 0, 1.75, 1, 90, { s: 0.8 }).put('chandelier3', 0, 3.7, 1.9, 0, { s: 0.6 }).put('clocktall', 0, 1.8, 3.6, 135);
  b.line(0, 1.5, -3.9, 0, ['kit-drawers', 'kit-base', 'kit-sink', 'kit-stove', 'kit-base', 'kit-dishwasher'], { m: { front: f('paint', '#5b7057') } }).line(0, 1.5, -0.95, 90, ['kit-fridge']).put('tablewood', 0, 4.4, -2, 0).put('chair-wood', 0, 4.4, -1.3, 180).put('chair-wood', 0, 5.3, -2, -90).put('pendant-dome', 0, 4.4, -2).put('flowervase', 0, 4.4, -2).put('brasspot', 0, 4.3, -3.6).put('kettle', 0, 2.2, -3.6).put('bananas', 0, 5, -3.6);
  b.set(0, -3.7, -2, 0, diningGroup('dining-oval', 'chair-wood', 1.3, 0.85, 3)).put('chandelier1', 0, -3.7, -2, 0, { s: 0.6 }).put('sideboard', 0, -3.4, -0.16, 180).put('candelabra', 0, -3.4, -0.2).put('candles', 0, -3.7, -2).put('rug-rect', 0, -3.7, -2, 0, { m: { pile: f('jacquard', '#a58e72') } });
  b.set(0, -4.2, 2.6, 180, deskGroup('desk-studio', 'chair-office', 'laptop')).put('bookcase1', 0, -5.7, 2, 90, { s: 0.9 }).put('bookcase1', 0, -3.4, 0.5, 0, { s: 0.9 }).put('lamp-desk', 0, -4.7, 2.7).put('industrialpendant', 0, -3.7, 2).put('monstera', 0, -1.9, 0.75);
  b.put('console-slim', 0, 1.15, 0.6, -90).put('mirror-round', 0, 1.3, 0.6).put('vase1', 0, 1.15, 0.4).put('lanternchand', 0, 0.3, 2.6, 0, { s: 0.8 }).put('shoerack', 0, 1, -1, -90);
  b.set(1, 4.8, 1.8, -90, bedGroup('bed-canopy', 2, 'lamp-table', f('carpet', '#d8cdb8'))).put('wardrobe-4', 1, 3.5, -0.05, 0).put('lamp-ceiling', 1, 3.4, 1.8).put('dresser', 1, 1.75, 1.4, 90).put('mirror-round', 1, 1.5, 1.4);
  b.put('bathtub', 1, 4.9, -3.3, 0).put('toilet', 1, 1.9, -2.1, 90).put('vanity', 1, 2.6, -3.9, 0).put('mirror-round', 1, 2.6, -3.9).put('shower', 1, 5.2, -1.05, 180).put('towel-rail', 1, 3.4, -0.5).put('lamp-ceiling', 1, 3.6, -2.2);
  b.put('bed-bunk', 1, -5.25, 2.7, 180).put('toy-shelf', 1, -4.2, 0.55).put('rug-round', 1, -3.4, 2.2, 0, { m: { pile: f('carpet', '#e0b9a0') } }).put('blocks', 1, -3.4, 2).put('springhorse', 1, -3.6, 3.4, 90).put('teepee', 1, -2.5, 1.1).put('lamp-ceiling', 1, -3.7, 2.1);
  b.set(1, -4.8, -2, 90, bedGroup('bed-panel', 2.3, 'lamp-table')).put('wardrobe-2', 1, -2.6, -0.15, 180).put('lamp-ceiling', 1, -3.6, -1.9).put('armchair1', 1, -2, -1, -120);
  b.roof('gable', f('clayroof'), 38, 0.5);
  b.area(0, 'path', -0.4, 4.15, 1, 15, f('pavers', '#d3c6b3')).area(0, 'terrace', 6.15, -4, 10.4, 0.8, f('sandstone')).area(0, 'bed', -5.9, 4.3, -1.2, 5.4, f('dirt')).area(0, 'bed', 1.8, 4.3, 5.9, 5.4, f('dirt'));
  b.put('picnictable', 0, 8.4, -1.7, 90, { s: 0.9 }).row('daisies', 0, [-5.4, 4.8], [-1.8, 4.8], 7, 20).row('daisies', 0, [2.2, 4.8], [5.4, 4.8], 6, 70).put('swing-chair', 0, 9.3, 3.4, -30).put('bbq', 0, 9.6, -3.5, -40);
  b.put('tree_oak', 0, -10, -7).put('tree_ash', 0, 10, 9.6).put('tree_pine', 0, 11, -10).put('tree_pine', 0, 6, -11.6, 60).put('tree_blossom', 0, -10, 8).put('hammock', 0, -9.6, 1.4, 20).row('lamp_street', 0, [-1, 8], [-1, 13], 2, 90).put('tree_bush', 0, -8.2, -2).put('rocks', 0, 5.6, 9.6, 50);
  b.wall(0, -14.6, 14.6, -0.7, 14.6, 'fence', 0.08, 1.1, WHITE).wall(0, 1.3, 14.6, 14.6, 14.6, 'fence', 0.08, 1.1, WHITE).wall(0, -14.6, -14.6, -14.6, 14.6, 'fence', 0.08, 1.1, WHITE).wall(0, 14.6, -14.6, 14.6, 14.6, 'fence', 0.08, 1.1, WHITE).wall(0, -14.6, -14.6, 14.6, -14.6, 'hedge', 0.8, 1.9, hedges);
  return b.done();
}

/** A city loft on one level: brick, black steel windows, a long balcony. */
export function cityLoft(): HomeDoc {
  const b = new Builder({ w: 18, d: 18, levels: [3.4], height: 1.2, ground: f('concrete', '#c9c9c6'), edge: f('concrete', '#b8b7b2'), top: f('concrete', '#c4c2bc'), over: 0.1, rim: 0.4, hour: 20.3, north: 100 }, { outer: f('brick'), inner: f('paint', '#efebe3'), frame: BLACK, door: f('walnut'), entrance: BLACK });
  const floor = f('planksdark', '#e8d8c4');
  b.room(0, -6.5, -1, 1.4, 4.4, 'living', { floor });
  b.room(0, -6.5, -4.4, -1.2, -1, 'kitchen', { floor: f('concrete', '#dcdad4') });
  b.room(0, -1.2, -4.4, 1.4, -1, 'hall', { floor });
  b.room(0, 1.4, -4.4, 4, -1.2, 'bathroom', { floor: f('terrazzodark'), wall: f('tilesquare', '#f2f2ee') });
  b.room(0, 4, -4.4, 6.5, -1.2, 'storage', { floor });
  b.room(0, 1.4, -1.2, 6.5, 4.4, 'bedroom', { floor });
  b.paint().accent(0, -6.2, 2, f('brick')).accent(0, -6.2, -3, f('brick')).accent(0, 5, 0, f('paint', '#33473a'));
  b.open(0, 0.2, -4.4, 'entrance', { h: 2.3 }).open(0, -3.8, -1, 'arch', { w: 4.6, h: 2.9 }).open(0, 0.1, -1, 'arch', { w: 1.9, h: 2.7 }).open(0, 1.4, 0, 'pocket').open(0, 2.6, -1.2, 'pocket').open(0, 5.2, -1.2, 'pocket');
  b.open(0, -2.6, 4.4, 'slide4', { w: 7, h: 2.9 }).open(0, 4, 4.4, 'slide2', { w: 3.6, h: 2.7 }).open(0, 6.5, 1.6, 'windowgrid', { w: 2.4, h: 2.2, y: 0.6 }).open(0, -4, -4.4, 'windowgrid', { w: 1.6, h: 1.2, y: 1.3 });
  b.line(0, -6.4, -4.3, 0, ['kit-pantry', 'kit-fridge', 'kit-base', 'kit-sink', 'kit-stove', 'kit-drawers'], { m: { front: f('blackgloss', '#1b1c1e') } }).put('kit-island', 0, -4.2, -2.15).row('barstool', 0, [-4.9, -1.35], [-3.5, -1.35], 3, 180).put('industrialpendant', 0, -4.9, -2.15).put('industrialpendant', 0, -3.5, -2.15).put('coffee-machine', 0, -4.6, -4).put('winebottles', 0, -4.6, -2.15);
  b.set(0, -4.2, 1.7, 90, loungeGroup('sofatan', 'coffee-block', null, 'rug-rect', f('jacquard', '#9a8b7a'))).put('leatherchair', 0, -4.3, 3.6, 200).put('tv-unit', 0, 1.05, 1.9, -90).put('tv-65', 0, 1.3, 1.9).put('lamp-arc', 0, -5.7, 0, -30).put('neon-ring', 0, -6.3, 1.8).put('guitarstand', 0, 0.9, 3.9, -120).put('amp', 0, 0.9, 3.3, -90, { s: 0.7 }).put('monstera', 0, -6, 3.9).put('industrialpendant', 0, -2.6, 1.7).put('soundbar', 0, 1.05, 1.9, -90);
  b.set(0, -1.1, 0.9, 0, [['dining-round', 0, 0, 0, { s: 0.8 }], ['chair-shell', -0.85, 0, 90], ['chair-shell', 0.85, 0, -90]]).put('bowl', 0, -1.1, 0.9);
  b.put('console-slim', 0, 1.1, -2.9, -90).put('mirror-round', 0, 1.3, -2.9).put('pendantglobe', 0, 0.1, -2.7).put('vase3', 0, 1.1, -2.6);
  b.set(0, 5.2, 1.6, -90, bedGroup('bed-platform', 1.9, 'lamp-mushroom', f('carpet', '#8d9294'))).put('wardrobe-2', 0, 3.9, -0.8, 0).put('floorlamp3', 0, 2, 3.9).put('art-trio', 0, 1.5, 2.2).put('industrialpendant', 0, 3.4, 1.6).put('pachira', 0, 6, 3.9, 0, { s: 0.8 });
  b.put('shower', 0, 2.12, -3.8, 0).put('toilet', 0, 3.6, -3.9, 0).put('vanity', 0, 3.8, -2.3, -90).put('mirror-round', 0, 3.8, -2.3).row('spot-recessed', 0, [2, -2.7], [3.4, -2.7], 2).line(0, 6.4, -4.3, -90, ['washer', 'wardrobe-2', 'wardrobe-2']).put('lamp-ceiling', 0, 5, -2.8).put('bike', 0, 4.4, -2.8, 0);
  b.area(0, 'terrace', -6.5, 4.51, 6.5, 6.6, f('deck'), 'bars').put('sofa-outdoor', 0, -4.8, 5.1, 0).put('side-drum', 0, -3.2, 5.2).row('planter-box', 0, [2.4, 6.2], [5.6, 6.2], 3, 180).put('bistrotable', 0, 1, 5.5).put('bistrochair', 0, 0.3, 5.5, 90).put('bistrochair', 0, 1.7, 5.5, -90).put('lamp-lantern', 0, -6.1, 6.2);
  b.row('tree_aspen', 0, [-7, 8], [7, 8], 3).row('lamp_street', 0, [-4, 8.4], [4, 8.4], 2, 180);
  return b.done();
}

/** Glass and dark metal: a floating upper floor, light lines, everything open. */
export function futureHouse(): HomeDoc {
  const b = new Builder({ w: 36, d: 32, levels: [3.6, 3.1], height: 0.2, ground: f('grass'), edge: f('seamroof', '#d9dde0'), top: f('concrete', '#8f9396'), over: 0.3, rim: 0.12, hour: 19.3, north: 70 }, { outer: f('seamroof', '#2b2e33'), inner: f('paint', '#eceae6'), frame: BLACK, door: f('blackgloss', '#202226'), entrance: f('blackgloss', '#15171a') });
  const floor = f('terrazzo', '#e9e9e7');
  b.room(0, -7, -4, 3.5, 4, 'living', { floor });
  b.room(0, 3.5, -4, 8, 4, 'kitchen', { floor });
  b.room(1, -7, -4, 1.5, 2.4, 'gaming', { floor: f('carpet', '#5f6669') });
  b.room(1, 1.5, -4, 4.2, 2.4, 'bathroom', { floor: f('nero'), wall: f('calacatta') });
  b.room(1, 4.2, -4, 10.4, 2.4, 'bedroom', { floor: f('greyoak') });
  b.stair(0, -2.4, -3.3, 1, { w: 1.1, k: 'floating', rail: 'glass', f: f('whiteoak') });
  b.paint();
  b.accent(1, 9.9, 0, f('slats', '#c9c4bd')).accent(0, 0, -3.8, f('concrete', '#d9d9d6'));
  b.open(0, -5.9, 4, 'entrance', { w: 1.5, h: 3 }).open(0, -1, 4, 'slide4', { w: 7.6, h: 3.3 }).open(0, 5.8, 4, 'slide4', { w: 4, h: 3.3 }).open(0, 3.5, 0.4, 'arch', { w: 5.6, h: 3.2 }).open(0, 8, 0, 'panorama', { w: 6, h: 2.9, y: 0.2 }).open(0, -7, 0.6, 'panorama', { w: 5, h: 2.9, y: 0.2 });
  b.open(1, -3, 2.4, 'panorama', { w: 7, h: 2.5, y: 0.2 }).open(1, 7.3, 2.4, 'slide4', { w: 5, h: 2.7 }).open(1, 10.4, -1, 'panorama', { w: 4, h: 2.4, y: 0.3 }).open(1, 1.5, 0.6, 'pocket').open(1, 4.2, 0.6, 'pocket').open(1, 2.85, 2.4, 'panorama', { w: 1.6, h: 2.2, y: 0.4 });
  b.set(0, -2.2, 1.1, 180, loungeGroup('sofa-curve', 'coffee-round', 'armchair-tub', 'rug-round', f('carpet', '#d6d8da'))).put('pendant-rings', 0, -2.2, 1.1, 0, { s: 1.5 }).put('speaker-floor', 0, 1.9, -3.4).put('speaker-floor', 0, 3.0, -3.4, 0, {}).put('sculpture', 0, -2.2, 1.1).put('palma', 0, -5.9, -0.6, 0, { s: 0.5 }).put('lamp-arc', 0, 1.2, 2.9, 200);
  b.line(0, 3.75, -3.9, 0, ['kit-fridge', 'kit-oven-tall', 'kit-drawers', 'kit-sink', 'kit-stove'], { m: { front: f('blackgloss', '#2a2d31'), top: f('nero') } }).put('kit-island', 0, 5.8, -1.7, 0, { m: { top: f('calacatta'), front: f('blackgloss', '#2a2d31') } }).row('stool-bar', 0, [5.1, -0.9], [6.5, -0.9], 3, 180).put('pendant-linear', 0, 5.8, -1.7).set(0, 5.8, 1.9, 90, diningGroup('dining-long', 'chair-shell', 1.4, 0.85, 3)).put('pendant-linear', 0, 5.8, 1.9, 90).put('bowl', 0, 5.8, 1.9).put('coffee-machine', 0, 5.6, -3.5);
  b.set(1, -5.9, 1, 180, deskGroup('desk-gaming', 'gamingchair', 'pc-setup')).put('pc-tower', 1, -4.9, 1.6, 180).set(1, -3.9, 1, 180, deskGroup('desk-gaming', 'gamingchair', 'pc-setup')).put('sofa-line-3', 1, -1.6, -0.2, 90).put('tv-unit', 1, 1.15, -1.8, -90).put('tv-65', 1, 1.3, -1.8).put('game-console', 1, 1.15, -1.3, -90).put('led-strip', 1, -3, -3.9, 0).put('neon-ring', 1, -6.8, -1).put('arcade1', 1, 0.9, 1.9, 180).put('lamp-ceiling', 1, -2.8, 0.9).put('beanbag', 1, -0.6, -1.7);
  b.put('bathtub', 1, 2.85, -3.4, 0).put('vanity', 1, 4, -1.8, -90).put('mirror-round', 1, 4, -1.8).put('toilet', 1, 1.95, -1.6, 90).put('shower', 1, 2.3, 1.85, 180, { s: 0.95 }).row('spot-recessed', 1, [2.8, -2.6], [2.8, 0.4], 3);
  b.set(1, 9.1, -1, -90, bedGroup('bed-platform', 1.9, 'lamp-mushroom', f('carpet', '#aeb2b5'))).put('wardrobe-4', 1, 5.4, -3.65).put('wardrobe-4', 1, 7.4, -3.65).put('pendant-rings', 1, 7.2, -0.9).put('led-strip', 1, 10.2, -1, -90, { y: 1.35 }).put('tv-65', 1, 4.4, -1).put('daybed', 1, 5.4, 1.7, 180);
  b.area(0, 'terrace', -7, 4.11, 8, 7, f('bigtiles', '#cfd1d1')).area(0, 'pool', -3.5, 7.8, 8, 11.2, f('mosaic', '#7fb6c4')).area(0, 'path', -6.6, 7.01, -5.2, 16, f('bigtiles', '#b9bcbd')).area(0, 'drive', 9.5, 4, 13.5, 16, f('concrete', '#c6c8c8')).area(0, 'terrace', -3.5, 11.21, 8, 12.6, f('deck', '#cfcac2'));
  b.put('coupe', 0, 11.5, 8, 0, {}).put('hot-tub', 0, -9.4, 9).row('lounger', 0, [0, 12], [6, 12], 3, 180).put('fire-pit', 0, 5.6, 5.6).put('sofa-outdoor', 0, 3.6, 5.6, 90).row('lamp-bollard', 0, [-4.8, 8], [-4.8, 14.5], 4).row('lamp-bollard', 0, [9.2, 6], [9.2, 14.5], 4);
  b.row('palmb', 0, [-10.5, 13], [-10.5, -3], 4).put('tree_ficus', 0, 14.5, -2).put('tree_pine', 0, -12, -10).put('tree_pine', 0, 10, -11).row('grasstuft', 0, [-7.6, 7.2], [-7.6, 14], 9, 30).put('rock1', 0, -8.6, 4.6);
  fence(b, 36, 32, [-7.4, -4.6], null);
  return b.done();
}

/** A grand house on a wide plot: symmetric front, double staircase, library, cinema, hipped slate roof. */
export function grandMansion(): HomeDoc {
  const b = new Builder({ w: 48, d: 46, levels: [3.6, 3.2], height: 0.6, ground: f('grass'), edge: f('sandstone', '#f4efe4'), top: f('gravel'), over: 0.25, rim: 0.2, hour: 17.8, north: 50 }, { outer: f('stucco', '#f6efe0'), inner: f('paint', '#f4eee1'), frame: f('paint', '#f4f1ea'), door: f('paint', '#f4f1ea'), entrance: f('darkoak') });
  const wood = f('herringbone', '#f0dcc4');
  b.room(0, -3.4, -6, 3.4, 6, 'hall', { floor: f('marblebeige') });
  b.room(0, 3.4, -1, 11.5, 6, 'living', { floor: wood });
  b.room(0, 3.4, -6, 11.5, -1, 'dining', { floor: wood, wall: f('deco', '#e8dcc4') });
  b.room(0, -11.5, 0, -3.4, 6, 'office', { floor: wood, wall: f('paint', '#33473a') });
  b.room(0, -11.5, -6, -3.4, 0, 'kitchen', { floor: f('travertine') });
  b.room(1, -3.4, -6, 3.4, 6, 'hall', { floor: wood });
  b.room(1, 3.4, -1, 11.5, 6, 'bedroom', { floor: wood, wall: f('damask', '#e8dfd0') });
  b.room(1, 3.4, -6, 11.5, -1, 'bathroom', { floor: f('carrara'), wall: f('carrara') });
  b.room(1, -11.5, 0, -3.4, 6, 'bedroom', { floor: wood, wall: f('paint', '#dbe6ea') });
  b.room(1, -11.5, -6, -3.4, 0, 'cinema', { floor: f('carpet', '#4b2b30'), wall: f('velvet', '#5a2a33') });
  b.stair(0, -2.55, 0, 0, { w: 1.3, k: 'closed', f: f('marblebeige'), rail: 'bars' }).stair(0, 2.55, 0, 0, { w: 1.3, k: 'closed', f: f('marblebeige'), rail: 'bars' });
  b.paint();
  b.open(0, 0, 6, 'doordouble', { w: 2.4, h: 3, f: f('darkoak') });
  for (const x of [-9.6, -7.5, -5.4, 5.4, 7.5, 9.6]) b.open(0, x, 6, 'windowclassic', { w: 1.3, h: 2.3, y: 0.5 }).open(1, x, 6, 'windowclassic', { w: 1.3, h: 1.9, y: 0.6 });
  b.open(1, 0, 6, 'doordouble', { w: 2.4, h: 2.6, f: f('paint', '#f4f1ea') }).open(0, 3.4, 4, 'doordouble', { h: 2.6 }).open(0, 3.4, -4, 'doordouble', { h: 2.6 }).open(0, -3.4, 4, 'doordouble', { h: 2.6 }).open(0, -3.4, -4, 'doordouble', { h: 2.6 }).open(0, 7.5, -1, 'arch', { w: 3, h: 2.8 });
  b.open(0, 7.5, -6, 'doordouble', { w: 2.4, h: 2.8 }).open(0, -7.5, -6, 'windowgrid', { w: 3, h: 1.6, y: 1.1 }).open(0, 11.5, 2.5, 'slide4', { w: 5, h: 2.8 }).open(0, -11.5, 3, 'windowclassic', { w: 1.6, h: 2.2, y: 0.5 }).open(0, 0, -6, 'doordouble', { w: 2.2, h: 2.8 });
  b.open(1, 3.4, 4, 'doorpanel').open(1, 7, -1, 'doorpanel').open(1, -3.4, 4, 'doorpanel').open(1, -3.4, -4, 'doorpanel').open(1, 7.5, -6, 'windowclassic', { w: 1.6, h: 1.8 }).open(1, 11.5, 2.5, 'windowclassic', { w: 1.6, h: 1.9 }).open(1, -11.5, 3, 'windowclassic', { w: 1.6, h: 1.9 }).open(1, 0, -6, 'windowclassic', { w: 1.8, h: 1.9, y: 0.6 });
  b.put('chandelier1', 0, 0, 2.6).put('rug-runner', 0, 0, 2.6, 90, { s: 1.5, m: { pile: f('jacquard', '#8c3b2a') } }).put('horsestatue', 0, 0, -3.4).put('dining-round', 0, 0, -3.4, 0, { s: 0.9 }).put('vaseantique', 0, 0, -3.4).put('marblebust', 0, 0.4, -3.4).put('palma', 0, 2.5, 4.9, 0, { s: 0.42 }).put('palma', 0, -2.5, 4.9, 0, { s: 0.42 });
  b.set(0, 7.4, 2.4, 0, loungeGroup('sofachester', 'coffee-marble', 'clubchair', 'rug-rect', f('jacquard', '#b8a58a'))).put('fireplace', 0, 5.2, -0.6, 0).put('sofachester', 0, 7.4, 4.3, 180).put('piano', 0, 9.9, 0.6, -140).put('chandelier1', 0, 7.4, 2.4, 0, { s: 0.8 }).put('candelabra', 0, 7.4, 2.4).put('art-large', 0, 10.2, -0.8).put('goldvase', 0, 5.2, -0.6, 0, {}).put('floorlamp1', 0, 4, 5.3).put('pachira', 0, 10.8, 5.3);
  b.set(0, 7.5, -3.6, 0, diningGroup('dining-long', 'chair-uph', 1.7, 0.85, 4)).put('chair-uph', 0, 5.95, -3.6, 90).put('chair-uph', 0, 9.05, -3.6, -90).put('chandelier3', 0, 7.5, -3.6).put('candelabra', 0, 7.5, -3.6).put('rug-rect', 0, 7.5, -3.6, 0, { s: 1.3, m: { pile: f('jacquard', '#7a634c') } }).put('sideboard', 0, 11.2, -3.5, -90).put('mirror-round', 0, 11.3, -3.5).put('candleholders', 0, 11.2, -3.5, -90);
  b.set(0, -7.4, 3.3, 0, deskGroup('desk-studio', 'chair-office', 'laptop')).line(0, -11.35, 0.1, 0, ['bookcase1', 'bookcase1', 'bookcase1']).put('leatherchair', 0, -10.6, 4.6, 120).put('leatherchair', 0, -8.4, 5, 220).put('sidetable', 0, -9.6, 5.4).put('lamp-desk', 0, -7.9, 3.2).put('lanternchand', 0, -7.4, 3).put('rug-rect', 0, -7.4, 3.6, 0, { m: { pile: f('jacquard', '#8c3b2a') } }).put('clocktall', 0, -3.8, 1, -90).put('chess', 0, -9.6, 5.4);
  b.line(0, -11.4, -5.9, 0, ['kit-pantry', 'kit-fridge', 'kit-oven-tall', 'kit-drawers', 'kit-sink', 'kit-stove', 'kit-drawers', 'kit-dishwasher', 'kit-base'], { m: { front: f('paint', '#e6dfcf'), top: f('carrara') } }).put('kit-island', 0, -7.6, -3, 0, { m: { front: f('paint', '#33473a'), top: f('carrara') } }).row('stool-bar', 0, [-8.4, -2.15], [-6.8, -2.15], 4, 180).put('pendant-trio', 0, -7.6, -3).put('bowl', 0, -7.6, -3).set(0, -9.8, -1.2, 0, diningGroup('tablewood', 'chair-wood', 0, 0.7, 1)).put('teaset', 0, -9.8, -1.2).put('lamp-ceiling', 0, -9.8, -1.2).put('kettle', 0, -7.4, -5.6);
  b.set(1, 9.9, 2.5, -90, bedGroup('bed-canopy', 2, 'lamp-table', f('jacquard', '#cbbba0'))).put('sofachester', 1, 6.2, 5.1, 180).put('chandelier3', 1, 7.4, 2.4, 0, { s: 0.8 }).put('wardrobe-4', 1, 9.6, -0.55).put('dresser', 1, 3.85, 1.4, 90).put('mirror-round', 1, 3.6, 1.4).put('armchair-tub', 1, 5, 0.8, 40);
  b.put('bathtub', 1, 7.5, -4.6, 0, { s: 1.1 }).put('shower', 1, 10.7, -5.4).put('toilet', 1, 11, -2.6, -90).put('vanity', 1, 3.7, -3, 90).put('mirror-round', 1, 3.6, -3).put('vanity', 1, 3.7, -4.6, 90).put('mirror-round', 1, 3.6, -4.6).put('chandelier3', 1, 7.4, -3.2, 0, { s: 0.6 }).put('palma', 1, 4.4, -1.8, 0, { s: 0.4 }).put('washer', 1, 9.4, -1.5, 180);
  b.set(1, -9.9, 3, 90, bedGroup('bed-panel', 2.3, 'lamp-table', f('carpet', '#c9d6da'))).put('wardrobe-4', 1, -6.5, 0.45).put('armchair1', 1, -5, 4.8, -140).put('chandelier3', 1, -7.4, 3, 0, { s: 0.7 }).put('desk-studio', 1, -4, 2.2, -90).put('chair-shell', 1, -4.7, 2.2, 90);
  b.row('cinemaseat', 1, [-6.4, -4.4], [-6.4, -1.8], 4, -90).row('cinemaseat', 1, [-5, -4.4], [-5, -1.8], 4, -90).put('projector-screen', 1, -11.3, -3).put('speaker-floor', 1, -10.9, -5.2, 90).put('speaker-floor', 1, -10.9, -0.8, 90).put('popcorncart', 1, -4.2, -0.7, 180).row('sconce-dual', 1, [-9, -0.1], [-5.5, -0.1], 2).row('sconce-dual', 1, [-9, -5.9], [-5.5, -5.9], 2);
  b.put('chandelier3', 1, 0, 3.6).put('sofa-line-2', 1, 0, 5, 180).put('art-large', 1, -3.3, -2).put('console-slim', 1, 0, -5.7).put('vase-set', 1, 0, -5.7).put('pendantglobe', 1, 0, -4.4);
  b.roof('hip', f('slateroof'), 30, 0.6);
  b.area(0, 'terrace', -3.4, 6.15, 3.4, 8.6, f('marblebeige')).area(0, 'drive', -2.6, 8.61, 2.6, 23, f('gravel', '#e8dfcf')).area(0, 'drive', -8, 12, -2.61, 18, f('gravel', '#e8dfcf')).area(0, 'drive', 2.61, 12, 8, 18, f('gravel', '#e8dfcf'));
  b.area(0, 'terrace', 4, -10, 20, -6.15, f('sandstone')).area(0, 'pool', 6, -16.5, 18, -10.4, f('mosaic', '#9fd8dc')).area(0, 'terrace', 4, -18, 5.9, -10.05, f('sandstone')).area(1, 'terrace', -3.4, 6.11, 3.4, 8.4, f('marblebeige'), 'bars');
  b.put('fountaina', 0, 0, 15, 0, { s: 0.7 }).put('coupe', 0, 5.6, 15.4, 90).put('supercar', 0, -5.6, 15.4, 100).row('topiary', 0, [-3.6, 9.5], [-9.5, 9.5], 4).row('topiary', 0, [3.6, 9.5], [9.5, 9.5], 4).row('lamp_street', 0, [-3.4, 20.5], [3.4, 20.5], 2).put('pergola', 0, -8, -10).set(0, -8, -10, 0, [['sofa-outdoor', 0, -0.9], ['side-drum', 0, 0.3]]).row('lounger', 0, [8, -9], [16, -9], 5, 180).put('hot-tub', 0, 18.6, -8).put('bbq', 0, 5, -7.2);
  b.row('tree_oak', 0, [-18, 12], [-18, -16], 3).row('tree_ash', 0, [18, 14], [18, 2], 2).row('tree_blossom', 0, [-12.6, 18.6], [12.6, 18.6], 2).put('tree_pine', 0, -10, -18).put('tree_pine', 0, 0, -19).put('swing-chair', 0, -14, -8, 60);
  fence(b, 48, 46, [-3, 3], f('stucco', '#f6efe0'));
  return b.done();
}

/** A bare plot. */
export function emptyPlot(): HomeDoc {
  const b = new Builder({ w: 28, d: 28, levels: [2.8], height: 0.15, ground: f('grass'), edge: f('plaster', '#f2efe8'), top: f('gravel', '#d8d4cc'), over: 0.4, rim: 0.12, hour: 15 }, { outer: f('plaster', '#f2efe8'), inner: WHITE, frame: BLACK, door: f('oak'), entrance: f('walnut') });
  return b.done();
}
