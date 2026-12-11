import * as THREE from 'three';

import type { SeatState } from '../../engine/seating.ts';
import type { Seat } from '../../engine/types.ts';

import { ringStyle } from './seatSpots.ts';

const SEGMENTS = 20;
const INNER = 0.4;
const OUTER = 0.5;

export interface SeatRings {
  mesh: THREE.Mesh;
  /** Recolours the rings (free / taken / reserved, fading with the distance from the player). Cheap: only seats that visibly changed are rewritten. */
  update(states: readonly SeatState[], playerX: number, playerZ: number): void;
  dispose(): void;
}

/**
 * One flat ring on the floor under every seat, all in one mesh (one draw call) whose vertex colours are rewritten when a seat's state changes.
 * `lift(x, z)` is the height of the floor there (a dais is higher than the hall).
 */
export function buildSeatRings(seats: readonly Seat[], lift: (x: number, z: number) => number): SeatRings {
  const per = SEGMENTS * 2;
  const positions = new Float32Array(seats.length * per * 3);
  const colors = new Float32Array(seats.length * per * 4);
  const index: number[] = [];
  seats.forEach((s, k) => {
    const y = lift(s.x, s.z) + 0.075;
    for (let i = 0; i < SEGMENTS; i += 1) {
      const t = (i / SEGMENTS) * Math.PI * 2;
      const c = Math.cos(t);
      const sn = Math.sin(t);
      const a = (k * per + i * 2) * 3;
      positions.set([s.x + c * INNER, y, -s.z + sn * INNER, s.x + c * OUTER, y, -s.z + sn * OUTER], a);
      const v = k * per + i * 2;
      const w = k * per + ((i + 1) % SEGMENTS) * 2;
      index.push(v, w, v + 1, v + 1, w, w + 1);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const colorAttr = new THREE.BufferAttribute(colors, 4);
  geometry.setAttribute('color', colorAttr);
  geometry.setIndex(index);
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 3;
  mesh.frustumCulled = false;
  const last: string[] = seats.map(() => '');
  const tint = new THREE.Color();
  return {
    mesh,
    update(states, px, pz) {
      let dirty = false;
      states.forEach((st, k) => {
        const s = seats[k];
        if (!s || s.id !== st.id) return;
        const style = ringStyle(st.status, Math.hypot(s.x - px, s.z - pz));
        const sig = `${st.status}|${style.alpha}`;
        if (last[k] === sig) return;
        last[k] = sig;
        tint.set(style.color);
        for (let i = 0; i < per; i += 1) colors.set([tint.r, tint.g, tint.b, style.alpha], (k * per + i) * 4);
        dirty = true;
      });
      if (dirty) colorAttr.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
