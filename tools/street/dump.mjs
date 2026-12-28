// The houses of the street on the Home tab, step 1: the map's own house and building models as triangles (docs/HOME-STREET.md).
// node tools/street/dump.mjs <work folder>
import fs from 'node:fs';

import { plotSolid } from '../../src/features/map/rendering/homeModels.ts';
import { Kit } from '../../src/features/map/rendering/kit.ts';
import { miniOf } from '../../src/features/homes/engine/mini.ts';
import { TEMPLATES } from '../../src/features/homes/engine/templates/index.ts';

const out = process.argv[2];
if (!out) throw new Error('work folder?');
fs.mkdirSync(out, { recursive: true });
/** The garden of each kind: the one of the eight that hides nothing of the house. */
const GARDEN = { cottage: 3, villa: 5, tower: 6, treehouse: 12, lighthouse: 8, dome: 11, castle: 9 };
/** Homes drawn as built by their owner: the ready-made plan that comes closest stands in (`engine/street.ts`, `houseOf`). */
const OWN = { low: 'minimal', gable: 'country', flat: 'villa', hip: 'mansion' };
const save = (name, no, state) => {
  const k = new Kit();
  plotSolid(k, { x: 0, y: 0, z: 0, ry: 0, no, area: 'a' }, state, 0);
  const q = k.solid();
  fs.writeFileSync(`${out}/${name}.json`, JSON.stringify({ p: [...q.position].map((v) => +v.toFixed(4)), n: [...q.normal], c: [...q.color], i: [...q.index] }));
};
for (const [style, no] of Object.entries(GARDEN)) {
  for (let roof = 0; roof < 10; roof++) save(`${style}_${roof}`, no, { kind: 'house', look: { style, roof, mini: null, lit: false } });
  save(`${style}_lit`, no, { kind: 'house', look: { style, roof: 0, mini: null, lit: true } });
}
for (const [name, id] of Object.entries(OWN)) {
  const mini = miniOf(TEMPLATES.find((t) => t.id === id).make());
  for (const lit of [false, true]) save(`own_${name}${lit ? '_lit' : ''}`, 3, { kind: 'house', look: { style: 'own', roof: 0, mini, lit } });
}
for (let floors = 1; floors <= 7; floors++) {
  for (const lit of [false, true]) {
    const flats = Array.from({ length: floors }, (_, floor) => ({ floor, balcony: [0, 4, 3, 2, 1, 4, 3][floor], windows: [0, 1, 3, 4, 2, 1, 3][floor], lit }));
    save(`flats_${floors}${lit ? '_lit' : ''}`, 4, { kind: 'building', look: { shape: 0, colour: 5, floors, community: false, flats } });
  }
}
save('free', 2, { kind: 'free' });
