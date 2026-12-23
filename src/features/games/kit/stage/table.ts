import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { loadPicture } from './assets';
import { TABLE_LOOKS, type TableBase } from './tables';

/* eslint-disable @typescript-eslint/no-require-imports */
/** The table under a 3D game (`table` in its settings): Poly Haven CC0 pictures, tinted. */
const PICTURES: Readonly<Record<TableBase, { map: number | null; normal: number | null; repeat: number }>> = {
  felt: { map: null, normal: require('../../../../../assets/games/textures/velvet_n.jpg') as number, repeat: 6 },
  darkwood: { map: require('../../../../../assets/games/textures/darkwood.jpg') as number, normal: require('../../../../../assets/games/textures/darkwood_n.jpg') as number, repeat: 3 },
  velvet: { map: require('../../../../../assets/games/textures/velvet.jpg') as number, normal: require('../../../../../assets/games/textures/velvet_n.jpg') as number, repeat: 6 },
  oak: { map: require('../../../../../assets/games/textures/oak.jpg') as number, normal: require('../../../../../assets/games/textures/oak_n.jpg') as number, repeat: 3 },
  marble: { map: require('../../../../../assets/games/textures/marble.jpg') as number, normal: null, repeat: 2 },
  leather: { map: require('../../../../../assets/games/textures/leather.jpg') as number, normal: require('../../../../../assets/games/textures/leather_n.jpg') as number, repeat: 5 },
};
export const WALNUT = { map: require('../../../../../assets/games/textures/walnut.jpg') as number, normal: require('../../../../../assets/games/textures/walnut_n.jpg') as number };

/** A disc that fades into the dark by vertex colours, so the table has no edge. */
export async function createTable(kind: string, radius = 22, y = 0): Promise<THREE.Mesh> {
  const look = TABLE_LOOKS[kind] ?? TABLE_LOOKS.walnut!;
  const cloth = PICTURES[look.base];
  const [map, normalMap] = await Promise.all([cloth.map === null ? null : loadPicture(cloth.map, { repeat: cloth.repeat }), cloth.normal === null ? null : loadPicture(cloth.normal, { repeat: cloth.repeat, color: false })]);
  const geo = new THREE.CircleGeometry(radius, 48).rotateX(-Math.PI / 2);
  const n = geo.attributes.position!.count;
  const shade = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 1) shade.fill(i === 0 ? 1 : 0.02, i * 3, i * 3 + 3);
  geo.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, normalMap, color: look.tint, roughness: look.rough, vertexColors: true, envMapIntensity: 0.4 }));
  mesh.position.y = y;
  return mesh;
}

/** A round table with a turned edge, standing in a room (`room.ts`): everything of it is seen, nothing fades into the dark. */
export async function createRoundTable(kind: string, radius: number, y = 0): Promise<THREE.Mesh> {
  const look = TABLE_LOOKS[kind] ?? TABLE_LOOKS.walnut!;
  const cloth = PICTURES[look.base];
  const [map, normalMap] = await Promise.all([cloth.map === null ? null : loadPicture(cloth.map, { repeat: 1 }), cloth.normal === null ? null : loadPicture(cloth.normal, { repeat: 1, color: false })]);
  const t = radius * 0.05;
  const side = [[0, 0], [radius * 0.5, 0], [radius * 0.93, 0], [radius * 0.965, -t * 0.02], [radius * 0.985, -t * 0.12], [radius, -t * 0.45], [radius * 0.985, -t * 0.85], [radius * 0.95, -t], [radius * 0.9, -t]].map(([x, h]) => new THREE.Vector2(x!, h!));
  const geo = new THREE.LatheGeometry(side.reverse(), 72);
  const pos = geo.attributes.position!;
  const uv = geo.attributes.uv!;
  const shade = new Float32Array(pos.count * 3);
  const tile = cloth.repeat / 16;
  for (let i = 0; i < pos.count; i += 1) {
    uv.setXY(i, pos.getX(i) * tile, (pos.getZ(i) + pos.getY(i)) * tile);
    const r = Math.hypot(pos.getX(i), pos.getZ(i)) / radius;
    shade.fill(1 - 0.35 * r * r, i * 3, i * 3 + 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, normalMap, color: look.tint, roughness: look.rough * 0.8, vertexColors: true, envMapIntensity: cloth.map === null || look.base === 'velvet' ? 0.5 : 0.9 }));
  // Two lines of brass let into the top.
  const brass = [[0.868, 0.872], [0.884, 0.9]].map(([a, b]) => new THREE.RingGeometry(radius * a!, radius * b!, 96).rotateX(-Math.PI / 2).translate(0, 0.006, 0));
  const inlay = new THREE.Mesh(mergeGeometries(brass), new THREE.MeshStandardMaterial({ color: '#D9A548', metalness: 1, roughness: 0.3, envMapIntensity: 1.2, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  mesh.add(inlay);
  mesh.position.y = y;
  return mesh;
}
