import type { HomeDoc } from '../types.ts';
import { Builder, f } from './builder.ts';

const BLACK = f('blackmetal', '#1d1e20');

/** Modern villa: white plaster, oak and dark frames; a garage, an open ground floor towards terrace and pool, bedrooms above with a balcony. */
export function modernVilla(): HomeDoc {
  const b = new Builder(
    { w: 32, d: 30, levels: [3, 2.8], height: 0.16, ground: f('grass'), edge: f('plaster', '#f7f5f0'), top: f('gravel', '#d8d4cc'), over: 0.5, rim: 0.12, hour: 17.4 },
    { outer: f('plaster', '#f7f5f0'), inner: f('paint', '#f4f0e8'), frame: BLACK, door: f('oak'), entrance: f('walnut') },
  );
  const oak = { floor: f('herringbone') };
  b.room(0, -7.5, -1, -2.5, 4.5, 'garage', { floor: f('concrete', '#d9d9d6') });
  b.room(0, -7.5, -5, -2.5, -1, 'office', oak);
  b.room(0, -2.5, -5, 1, -3.3, 'bathroom', { floor: f('bigtiles'), wall: f('microcement', '#e4ddd0') });
  b.room(0, -2.5, -3.3, 1, 4.5, 'hall', { floor: f('travertine') });
  b.room(0, 1, -5, 8, -0.8, 'kitchen', oak);
  b.room(0, 1, -0.8, 8, 4.5, 'living', oak);
  b.room(1, -7.5, -5, -2.5, -2.6, 'bathroom', { floor: f('marblegrey'), wall: f('marblebeige') });
  b.room(1, -7.5, -2.6, -2.5, 1.8, 'kids', { floor: f('whiteoak'), wall: f('paint', '#e6eadf') });
  b.room(1, -2.5, -5, 1, 1.8, 'hall', oak);
  b.room(1, 1, -5, 8, 1.8, 'bedroom', oak);
  b.stair(0, -1.85, 0.85, 0, { w: 1.1 });
  b.paint();
  b.accent(0, 7.7, 2, f('slats')).accent(0, 4, -4.8, f('microcement', '#cfc8bb')).accent(1, 7.7, -2, f('slats')).accent(0, -5, 4.7, f('walnut')).accent(0, -0.8, 4.7, f('stonewall', '#efe9de'));

  // openings
  b.open(0, 0.1, 4.5, 'entrance', { flip: 2 }).open(0, -1.7, 4.5, 'panorama', { w: 0.9, h: 2.4, y: 0.1 });
  b.open(0, -5, 4.5, 'garage', { w: 3.6 }).open(0, -2.5, 3.4, 'door', { f: f('paint', '#e9e5dc') });
  b.open(0, -2.5, -2.4, 'door').open(0, 0.2, -3.3, 'door');
  b.open(0, 1, 1.6, 'arch', { w: 2.6, h: 2.6 }).open(0, 4.4, -0.8, 'arch', { w: 5.4, h: 2.6 });
  b.open(0, 4.5, 4.5, 'slide4', { w: 5.8, h: 2.65 }).open(0, 8, -2.8, 'panorama', { w: 2.4, h: 1.9, y: 0.7 });
  b.open(0, 3.4, -5, 'strip', { w: 3, h: 0.55, y: 1.5 }).open(0, -5, -5, 'panorama', { w: 2.6, h: 2, y: 0.5 }).open(0, -7.5, 1.6, 'strip', { w: 2.4 }).open(0, -0.8, -5, 'strip', { w: 1.2 });
  b.open(1, 1, 0.8, 'door').open(1, -2.5, -2.05, 'door').open(1, -2.5, -3.7, 'door');
  b.open(1, 4.5, 1.8, 'slide4', { w: 5, h: 2.4 }).open(1, 8, 0, 'panorama', { w: 1.6, h: 2, y: 0.4 }).open(1, -5, 1.8, 'panorama', { w: 2.6, h: 1.8, y: 0.6 }).open(1, -0.8, 1.8, 'panorama', { w: 2, h: 2.4, y: 0.1 });
  b.open(1, -5.6, -5, 'strip', { w: 2.4, y: 1.7 }).open(1, -0.8, -5, 'panorama', { w: 1.8, h: 1.8, y: 0.5 }).open(1, 4.5, -5, 'strip', { w: 3, y: 1.9 });

  // living
  b.put('rug-rect', 0, 4.2, 1.7, 0, { m: { pile: f('carpet', '#e9e2d4') } });
  b.put('sofa-line-chaise', 0, 4.1, 3.5, 180).put('armchair-lounge', 0, 2.1, 0.3, 45).put('coffee-marble', 0, 3.9, 1.45).put('book-stack', 0, 3.6, 1.45).put('vase3', 0, 4.3, 1.5);
  b.put('tv-unit', 0, 4.4, -0.35, 0).put('lamp-arc', 0, 6.4, 3.4, 180).put('side-drum', 0, 5.85, 3.0).put('planter-tall', 0, 7.5, -0.3);
  b.put('art-large', 0, 7.8, 2.1).put('sideboard', 0, 7.62, 2.1, -90).put('lamp-table', 0, 7.6, 1.6, -90).put('vase-set', 0, 7.6, 2.5, -90).put('spot-track', 0, 4.3, 1.9, 0);
  // kitchen and dining
  b.row('kit-base', 0, [1.45, -4.57], [2.05, -4.57], 2).put('kit-sink', 0, 2.75, -4.57).put('kit-dishwasher', 0, 3.45, -4.57).put('kit-stove', 0, 4.05, -4.57).put('kit-drawers', 0, 4.75, -4.57).put('kit-oven-tall', 0, 5.45, -4.57).put('kit-fridge', 0, 6.25, -4.53).put('kit-pantry', 0, 7.03, -4.57).put('kit-pantry', 0, 7.6, -4.57);
  b.put('kit-hood', 0, 4.05, -4.8).put('kettle', 0, 1.5, -4.5).put('coffee-machine', 0, 2.05, -4.5).put('kit-island', 0, 2.9, -2.65).row('stool-bar', 0, [2.3, -1.85], [3.5, -1.85], 3, 180).put('bowl', 0, 3.4, -2.65).put('pendant-trio', 0, 2.9, -2.65);
  b.put('dining-long', 0, 6.3, -2.5, 90).put('chair-uph', 0, 5.45, -3.1, 90).put('chair-uph', 0, 5.45, -1.9, 90).put('chair-uph', 0, 7.15, -3.1, -90).put('chair-uph', 0, 7.15, -1.9, -90).put('pendant-linear', 0, 6.3, -2.5, 90).put('flowervase', 0, 6.3, -2.5);
  // hall, office, bath, garage
  b.put('console-slim', 0, 0.68, -0.8, -90).put('mirror-round', 0, 0.9, -0.8).put('vase1', 0, 0.68, -0.5).put('pendant-rings', 0, 0.1, 2.2).put('shoe-bench', 0, 0.68, 3.2, -90);
  b.put('desk-studio', 0, -5, -4.4, 180, {}).put('chair-office', 0, -5, -3.4, 180).put('laptop', 0, -5, -4.35, 0).put('lamp-desk', 0, -5.6, -4.4).put('bookcase-styled', 0, -7.2, -3, 90).put('bookcase-styled', 0, -7.2, -1.88, 90).put('sofatan', 0, -4.2, -1.62, 180).put('rug-round', 0, -4.9, -2.9).put('art-square', 0, -4.2, -1.2).put('lamp-ceiling', 0, -5, -3);
  b.put('toilet', 0, -2, -4.5).put('vanity', 0, 0.0, -4.8).put('mirror-round', 0, 0, -4.9).row('spot-recessed', 0, [-1.6, -4.1], [0.2, -4.1], 2);
  b.put('supercar', 0, -4.95, 1.75).put('workbench', 0, -7.03, 0.3, 90).put('tool-chest', 0, -2.95, 0, -90).put('lamp-ceiling', 0, -5, 0.6).put('lamp-ceiling', 0, -5, 3).put('bike', 0, -7, 3, 0);
  // upstairs
  b.put('bed-panel', 1, 6.7, -2.2, -90).put('nightstand', 1, 7.62, -3.75, -90).put('nightstand', 1, 7.62, -0.65, -90).put('lamp-mushroom', 1, 7.6, -3.75).put('lamp-mushroom', 1, 7.6, -0.65).put('rug-rect', 1, 5.8, -2.2, 90, { m: { pile: f('carpet', '#ded6c8') } }).put('bench-uph', 1, 5.2, -2.2, 90).put('wardrobe-4', 1, 2.15, -4.55).put('wardrobe-4', 1, 4.17, -4.55).put('armchair-tub', 1, 2.3, -0.55, 60).put('floorlamp2', 1, 1.45, -0.9).put('mirror-floor', 1, 1.35, -1.8, 90).put('pendant-rattan', 1, 4.3, -1.6).put('art-trio', 1, 7.8, -2.2).put('curtain-open', 1, 4.5, 1.6, 180, { s: 1 });
  b.put('bathtub', 1, -6.4, -3.2, 180).put('shower', 1, -6.75, -4.4).put('toilet', 1, -5.4, -4.55).put('vanity', 1, -3.9, -4.8).put('mirror-round', 1, -3.9, -4.9).put('towel-rail', 1, -4.4, -2.5).row('spot-recessed', 1, [-6.4, -3.7], [-3.6, -3.7], 3);
  b.put('bed-single', 1, -6.85, -1.15).put('teepee', 1, -6.6, 1).put('toy-shelf', 1, -4.6, -2.25).put('blocks', 1, -4.6, 0.4).put('rug-round', 1, -4.8, -0.2, 0, { m: { pile: f('carpet', '#d9b7a6') } }).put('lamp-ceiling', 1, -5, -0.3).put('desk-studio', 1, -3, 0.85, -90).put('chair-shell', 1, -3.75, 0.85, 90);
  b.put('armchair-lounge', 1, 0, -4.2, -20).put('bookcase-styled', 1, 0.75, -2.6, -90).put('floorlamp1', 1, -1, -4.5).put('pendantglobe', 1, 0.2, -0.4);

  // garden
  const deck = f('deck');
  b.area(0, 'terrace', 1, 4.61, 9.5, 12.6, deck).area(0, 'pool', 3, 7.6, 8.6, 11.4, f('mosaic', '#bfe6ea'));
  b.area(0, 'drive', -7, 4.61, -3, 15, f('pavers', '#cfccc6')).area(0, 'path', -0.9, 4.61, 0.9, 15, f('bigtiles', '#dcd8cf'));
  b.area(1, 'terrace', 0.95, 1.91, 8.2, 4.75, deck, 'glass');
  b.put('monstera', 0, 8.9, 5.2).put('lounger', 0, 1.9, 8.4, 90).put('lounger', 0, 1.9, 9.45, 90).put('parasol', 0, 2, 11.2).put('sofa-outdoor', 0, 4.6, 6.6, 180, {}).put('side-drum', 0, 6.2, 6.5).put('fire-pit', 0, 11.8, 8).put('swing-chair', 1, 2.2, 3.2, 20).put('planter-box', 1, 7.2, 3.9);
  b.row('swing-chair', 0, [11, 6], [13, 6.4], 2, 10);
  b.put('tree_oak', 0, -12, -9).put('tree_aspen', 0, 12.5, -4).put('tree_aspen', 0, 13.6, -9).put('tree_blossom', 0, 12.6, 11.5).put('tree_ash', 0, 4, -11).put('tree_blossom', 0, -11.8, 8.5).put('tree_bush', 0, 10.6, -1).put('tree_bush2', 0, 9.4, 2.8).put('tree_bush2', 0, 9.6, 0.8);
  b.row('topiary', 0, [-1.5, 5.6], [-1.5, 11], 3).row('topiary', 0, [1.4, 13.6], [1.4, 13.6], 1).row('lamp-bollard', 0, [1.15, 5.4], [1.15, 5.4], 1).row('lamp-bollard', 0, [-1.2, 7], [-1.2, 13.6], 3).row('grasstuft', 0, [-2.6, 5], [-1.9, 14], 8).row('grasstuft', 0, [9.9, 4.8], [10.1, 12.4], 9, 40).put('rocks', 0, 10.9, 12.2, 30);
  b.wall(0, -15.6, -14.6, 15.6, -14.6, 'hedge', 0.7, 1.9, f('hedge')).wall(0, -15.6, -14.6, -15.6, 14.6, 'hedge', 0.7, 1.9, f('hedge')).wall(0, 15.6, -14.6, 15.6, 14.6, 'hedge', 0.7, 1.9, f('hedge'));
  b.wall(0, -15.6, 14.6, -7.4, 14.6, 'low', 0.3, 1, f('stucco', '#f2efe8')).wall(0, -2.6, 14.6, -1.3, 14.6, 'low', 0.3, 1, f('stucco', '#f2efe8')).wall(0, 1.3, 14.6, 15.6, 14.6, 'low', 0.3, 1, f('stucco', '#f2efe8'));
  return b.done();
}
