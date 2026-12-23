import * as THREE from 'three';

type Parts = { mesh: THREE.Mesh; at: THREE.Matrix4 }[];

/** What decides whether two different materials may become one that takes its colour from the corners; null = this one stays as it is. */
function lookOf(m: THREE.Material): string | null {
  const s = m as THREE.MeshPhysicalMaterial;
  const plain = (m as unknown as THREE.MeshBasicMaterial).isMeshBasicMaterial === true;
  if (!(s.isMeshStandardMaterial || plain) || m.transparent || m.vertexColors || m.alphaTest > 0) return null;
  // A shader of its own, or a colour that also tints the reflections.
  if (Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile') || s.metalness > 0.5) return null;
  const maps = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap', 'aoMap', 'bumpMap', 'lightMap', 'envMap'].map((k) => (m as unknown as Record<string, THREE.Texture | null>)[k]?.uuid ?? '');
  return [m.type, m.side, s.fog, m.toneMapped, m.depthWrite, m.depthTest, m.polygonOffset, m.polygonOffsetFactor, m.polygonOffsetUnits, s.flatShading, s.roughness, s.metalness, s.envMapIntensity, s.clearcoat, s.clearcoatRoughness, s.sheen, s.transmission, s.emissive?.getHex(), s.emissiveIntensity, ...maps].join('|');
}

/** One shape out of several, each moved to its own place. Only what the material reads is kept. */
function joined(parts: Parts, uv: boolean, colour: boolean): THREE.BufferGeometry {
  let corners = 0;
  let edges = 0;
  for (const { mesh } of parts) {
    const n = mesh.geometry.attributes.position!.count;
    corners += n;
    edges += mesh.geometry.index?.count ?? n;
  }
  const place = new Float32Array(corners * 3);
  const normal = new Float32Array(corners * 3);
  const uvs = uv ? new Float32Array(corners * 2) : null;
  const tint = colour ? new Float32Array(corners * 3) : null;
  const index = corners > 65535 ? new Uint32Array(edges) : new Uint16Array(edges);
  const v = new THREE.Vector3();
  const turn = new THREE.Matrix3();
  let c = 0;
  let e = 0;
  for (const { mesh, at } of parts) {
    const g = mesh.geometry;
    const [p, n, u] = [g.attributes.position!, g.attributes.normal, g.attributes.uv];
    turn.getNormalMatrix(at);
    const own = colour ? (mesh.material as THREE.MeshBasicMaterial).color : null;
    for (let i = 0; i < p.count; i += 1) {
      const k = (c + i) * 3;
      v.fromBufferAttribute(p, i).applyMatrix4(at).toArray(place, k);
      if (n) v.fromBufferAttribute(n, i).applyMatrix3(turn).normalize().toArray(normal, k);
      if (uvs && u) { uvs[(c + i) * 2] = u.getX(i); uvs[(c + i) * 2 + 1] = u.getY(i); }
      if (tint && own) own.toArray(tint, k);
    }
    const many = g.index?.count ?? p.count;
    // A mirrored thing would show its inside: its corners go round the other way.
    const flipped = at.determinant() < 0;
    for (let i = 0; i < many; i += 1) {
      const j = flipped ? i - (i % 3) + (2 - (i % 3)) : i;
      index[e + i] = c + (g.index ? g.index.getX(j) : j);
    }
    c += p.count;
    e += many;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(place, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  if (uvs) g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  if (tint) g.setAttribute('color', new THREE.BufferAttribute(tint, 3));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeBoundingSphere();
  return g;
}

const readsUv = (m: THREE.Material): boolean =>
  Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile') || Object.values(m).some((x) => x instanceof THREE.Texture);

/**
 * Joins everything under `root` that never moves by itself into as few shapes as possible: every separate thing costs the phone's processor a
 * drawing call, however small it is. `moving` lists what the game goes on touching (things with all that hangs on them, and materials whose colour
 * changes); it stays as it is. Things with the same material become one; things that differ only in their colour, too.
 * Call it once, at the end of building.
 */
export function joinStill(root: THREE.Object3D, moving: Iterable<THREE.Object3D | THREE.Material | null | undefined> = []): void {
  const kept = new Set<unknown>(moving);
  kept.delete(null);
  kept.delete(undefined);
  const groups = new Map<string, Parts>();
  const walk = (o: THREE.Object3D, at: THREE.Matrix4): void => {
    for (const child of [...o.children]) {
      if (kept.has(child) || !child.visible) continue;
      child.updateMatrix();
      const here = new THREE.Matrix4().multiplyMatrices(at, child.matrix);
      const mesh = child as THREE.Mesh;
      const m = mesh.material as THREE.Material;
      const special = child as unknown as { isInstancedMesh?: boolean; isSkinnedMesh?: boolean; isLight?: boolean; isCamera?: boolean };
      if (special.isLight || special.isCamera || special.isInstancedMesh || special.isSkinnedMesh) continue;
      const g = mesh.geometry;
      const plain = mesh.isMesh && !Array.isArray(m) && !mesh.name && child.children.length === 0 && Object.keys(g.morphAttributes).length === 0 && g.drawRange.count === Infinity && !g.attributes.color;
      if (plain) {
        const look = kept.has(m) ? null : lookOf(m);
        const key = `${look ?? m.uuid}#${mesh.renderOrder}#${mesh.layers.mask}#${mesh.castShadow ? 1 : 0}${mesh.receiveShadow ? 1 : 0}`;
        const list = groups.get(key);
        if (list) list.push({ mesh, at: here }); else groups.set(key, [{ mesh, at: here }]);
      } else if (!mesh.isMesh) walk(child, here);
    }
  };
  walk(root, new THREE.Matrix4());
  for (const parts of groups.values()) {
    if (parts.length < 2) continue;
    const first = parts[0]!.mesh;
    let paint = first.material as THREE.Material;
    const colours = parts.some(({ mesh }) => mesh.material !== paint);
    const shape = joined(parts, readsUv(paint), colours);
    if (colours) {
      paint = paint.clone();
      (paint as THREE.MeshBasicMaterial).color.set(0xffffff);
      paint.vertexColors = true;
    }
    const all = new THREE.Mesh(shape, paint);
    all.renderOrder = first.renderOrder;
    all.layers.mask = first.layers.mask;
    all.castShadow = first.castShadow;
    all.receiveShadow = first.receiveShadow;
    all.matrixAutoUpdate = false;
    for (const { mesh } of parts) mesh.removeFromParent();
    root.add(all);
  }
}

/** Writes only the living ones of a swarm (sparks, dust) to the front, so the rest costs neither work nor drawing. */
export function swarm(mesh: THREE.InstancedMesh, facing: THREE.Object3D) {
  const spin = new THREE.Matrix4();
  let n = 0;
  mesh.frustumCulled = false;
  if (!mesh.instanceColor) mesh.setColorAt(0, new THREE.Color(1, 1, 1));
  mesh.count = 0;
  return {
    /** Before the first of a picture. */
    begin(): void { n = 0; spin.makeRotationFromQuaternion(facing.quaternion); },
    /** One little picture that looks at the camera. */
    add(x: number, y: number, z: number, size: number, r: number, g: number, b: number): void {
      if (n >= mesh.instanceMatrix.count) return;
      const [a, s, c] = [mesh.instanceMatrix.array, spin.elements, mesh.instanceColor!.array];
      const k = n * 16;
      for (let i = 0; i < 11; i += 1) a[k + i] = s[i]! * size;
      a[k + 3] = 0; a[k + 7] = 0; a[k + 11] = 0;
      a[k + 12] = x; a[k + 13] = y; a[k + 14] = z; a[k + 15] = 1;
      c[n * 3] = r; c[n * 3 + 1] = g; c[n * 3 + 2] = b;
      n += 1;
    },
    end(): void {
      if (n === 0 && mesh.count === 0) return;
      mesh.count = n;
      if (n === 0) return;
      for (const [q, size] of [[mesh.instanceMatrix, 16], [mesh.instanceColor!, 3]] as const) { q.clearUpdateRanges(); q.addUpdateRange(0, n * size); q.needsUpdate = true; }
    },
  };
}
