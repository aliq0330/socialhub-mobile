import * as THREE from 'three';

import { loadPicture } from './assets';
import { TABLE_LOOKS, type TableBase } from './tables';

/* eslint-disable @typescript-eslint/no-require-imports */
/** The table under a 3D game (`table` in its settings): Poly Haven CC0 pictures, tinted. */
const PICTURES: Readonly<Record<TableBase, { map: number | null; normal: number; repeat: number }>> = {
  felt: { map: null, normal: require('../../../../../assets/games/textures/velvet_n.jpg') as number, repeat: 6 },
  darkwood: { map: require('../../../../../assets/games/textures/darkwood.jpg') as number, normal: require('../../../../../assets/games/textures/darkwood_n.jpg') as number, repeat: 3 },
  velvet: { map: require('../../../../../assets/games/textures/velvet.jpg') as number, normal: require('../../../../../assets/games/textures/velvet_n.jpg') as number, repeat: 6 },
  oak: { map: require('../../../../../assets/games/textures/oak.jpg') as number, normal: require('../../../../../assets/games/textures/oak_n.jpg') as number, repeat: 3 },
};
export const WALNUT = { map: require('../../../../../assets/games/textures/walnut.jpg') as number, normal: require('../../../../../assets/games/textures/walnut_n.jpg') as number };

/** A disc that fades into the dark by vertex colours, so the table has no edge. */
export async function createTable(kind: string, radius = 22, y = 0): Promise<THREE.Mesh> {
  const look = TABLE_LOOKS[kind] ?? TABLE_LOOKS.walnut!;
  const cloth = PICTURES[look.base];
  const [map, normalMap] = await Promise.all([cloth.map === null ? null : loadPicture(cloth.map, { repeat: cloth.repeat }), loadPicture(cloth.normal, { repeat: cloth.repeat, color: false })]);
  const geo = new THREE.CircleGeometry(radius, 48).rotateX(-Math.PI / 2);
  const n = geo.attributes.position!.count;
  const shade = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 1) shade.fill(i === 0 ? 1 : 0.02, i * 3, i * 3 + 3);
  geo.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, normalMap, color: look.tint, roughness: look.rough, vertexColors: true, envMapIntensity: 0.4 }));
  mesh.position.y = y;
  return mesh;
}
