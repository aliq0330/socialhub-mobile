import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const PIPS: Readonly<Record<number, readonly [number, number][]>> = {
  1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]],
};
/** Outward direction of each number; opposite sides add up to seven. */
const FACE: Readonly<Record<number, THREE.Vector3>> = {
  1: new THREE.Vector3(0, 1, 0), 6: new THREE.Vector3(0, -1, 0), 2: new THREE.Vector3(0, 0, 1), 5: new THREE.Vector3(0, 0, -1), 3: new THREE.Vector3(1, 0, 0), 4: new THREE.Vector3(-1, 0, 0),
};
const UP = new THREE.Vector3(0, 1, 0);

function painted(geo: THREE.BufferGeometry, color: THREE.Color): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const n = g.attributes.position!.count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 1) color.toArray(c, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

/** One die of side 1 with vertex colours: rounded body and pips. */
export function dieGeometry(body: string, pip: string, onePip = pip): THREE.BufferGeometry {
  const parts = [painted(new RoundedBoxGeometry(1, 1, 1, 4, 0.16), new THREE.Color(body))];
  for (const [value, spots] of Object.entries(PIPS)) {
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), FACE[Number(value)]!);
    for (const [x, y] of spots) {
      const disc = new THREE.CircleGeometry(value === '1' ? 0.13 : 0.092, 18).translate(x * 0.23, y * 0.23, 0.502).applyQuaternion(q);
      parts.push(painted(disc, new THREE.Color(value === '1' ? onePip : pip)));
    }
  }
  const all = mergeGeometries(parts)!;
  for (const p of parts) p.dispose();
  return all;
}

export interface Die {
  mesh: THREE.Mesh;
  /** Throws the die from `from` so that it lies still at `to` with this number on top. */
  roll(value: number, from: THREE.Vector3, to: THREE.Vector3, seconds: number): void;
  /** Lies there without a throw. */
  show(value: number, at: THREE.Vector3): void;
  step(dt: number): boolean;
  /** Height of the die above the table, for its shadow. */
  lift(): number;
}

/**
 * A thrown die. The result is decided by the referee; the movement ends exactly there: hops that get lower, a spin that runs out, and at every
 * moment the lowest corner touches the ground at most (never sinks into it). `onHop` is told how hard it lands.
 */
export function createDie(geometry: THREE.BufferGeometry, material: THREE.Material, size: number, ground: number, onHop?: (strength: number) => void): Die {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.scale.setScalar(size);
  const end = new THREE.Quaternion();
  const spin = new THREE.Quaternion();
  const axis = new THREE.Vector3();
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const m = new THREE.Matrix4();
  let t = 1;
  let length = 1;
  let turns = 0;
  let lift = 0;
  let hop = 0;
  // Hops: share of the time each one takes, and its height.
  const HOPS = [[0.42, 2.6], [0.26, 0.85], [0.18, 0.3], [0.14, 0]] as const;

  const rest = (value: number, yaw: number) => {
    end.setFromUnitVectors(FACE[value]!, UP).premultiply(new THREE.Quaternion().setFromAxisAngle(UP, yaw));
  };
  const lay = (x: number, z: number) => {
    m.makeRotationFromQuaternion(mesh.quaternion);
    const e = m.elements;
    const reach = ((Math.abs(e[1]!) + Math.abs(e[5]!) + Math.abs(e[9]!)) * 0.5 - 0.16 * (Math.abs(e[1]!) + Math.abs(e[5]!) + Math.abs(e[9]!) - 1)) * size;
    mesh.position.set(x, ground + reach + lift, z);
  };
  return {
    mesh,
    roll(value, a, b, seconds) {
      rest(value, (Math.random() - 0.5) * 1.6);
      from.copy(a);
      to.copy(b);
      const dir = b.clone().sub(a);
      // Rolling forwards, with a wobble.
      axis.set(dir.z, (Math.random() - 0.5) * 2, -dir.x).normalize();
      turns = 9 + Math.random() * 3;
      length = Math.max(0.05, seconds);
      t = 0;
      hop = 0;
    },
    show(value, at) {
      rest(value, 0.35);
      mesh.quaternion.copy(end);
      lift = 0;
      t = 1;
      lay(at.x, at.z);
    },
    step(dt) {
      if (t >= 1) return false;
      t = Math.min(1, t + dt / length);
      const run = 1 - (1 - t) ** 2.4;
      let at = 0;
      lift = 0;
      for (const [i, [share, height]] of HOPS.entries()) {
        if (t <= at + share || i === HOPS.length - 1) {
          const k = Math.min(1, (t - at) / share);
          // The first flight starts from the hand, at its top.
          lift = i === 0 ? height * size * (1 - k * k) : height * size * 4 * k * (1 - k);
          if (i > hop) { hop = i; onHop?.(1 / i); }
          break;
        }
        at += share;
      }
      mesh.quaternion.copy(end).premultiply(spin.setFromAxisAngle(axis, -turns * (1 - t) ** 2));
      lay(from.x + (to.x - from.x) * run, from.z + (to.z - from.z) * run);
      return true;
    },
    lift: () => lift,
  };
}
