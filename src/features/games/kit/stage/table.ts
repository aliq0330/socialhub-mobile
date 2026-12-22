import * as THREE from 'three';

import { loadPicture } from './assets';

/* eslint-disable @typescript-eslint/no-require-imports */
/** The table under a 3D game (`table` in its settings): Poly Haven CC0 pictures, tinted. */
const TABLES = {
  walnut: { map: require('../../../../../assets/games/textures/darkwood.jpg') as number, normal: require('../../../../../assets/games/textures/darkwood_n.jpg') as number, repeat: 3, tint: '#C9A78C', rough: 0.62 },
  velvet: { map: require('../../../../../assets/games/textures/velvet.jpg') as number, normal: require('../../../../../assets/games/textures/velvet_n.jpg') as number, repeat: 6, tint: '#7A1E2C', rough: 0.95 },
  oak: { map: require('../../../../../assets/games/textures/oak.jpg') as number, normal: require('../../../../../assets/games/textures/oak_n.jpg') as number, repeat: 3, tint: '#E8D2B0', rough: 0.6 },
} as const;
export const WALNUT = { map: require('../../../../../assets/games/textures/walnut.jpg') as number, normal: require('../../../../../assets/games/textures/walnut_n.jpg') as number };

/** A disc that fades into the dark by vertex colours, so the table has no edge. */
export async function createTable(kind: string, radius = 22, y = 0): Promise<THREE.Mesh> {
  const cloth = TABLES[kind as keyof typeof TABLES] ?? TABLES.walnut;
  const [map, normalMap] = await Promise.all([loadPicture(cloth.map, { repeat: cloth.repeat }), loadPicture(cloth.normal, { repeat: cloth.repeat, color: false })]);
  const geo = new THREE.CircleGeometry(radius, 48).rotateX(-Math.PI / 2);
  const n = geo.attributes.position!.count;
  const shade = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 1) shade.fill(i === 0 ? 1 : 0.02, i * 3, i * 3 + 3);
  geo.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, normalMap, color: cloth.tint, roughness: cloth.rough, vertexColors: true, envMapIntensity: 0.4 }));
  mesh.position.y = y;
  return mesh;
}
