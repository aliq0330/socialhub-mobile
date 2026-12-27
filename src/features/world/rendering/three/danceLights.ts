import * as THREE from 'three';

import type { WorldMood } from '../rendererRegistry';

/**
 * The moving light of a dance floor: beams from the ceiling, their spots on the floor and a low fog, all in time with the music. Everything adds
 * light over the baked venue (no shadows, no real lamps), twelve draw calls in all, so it costs next to nothing on an old phone.
 */
export interface DanceLights {
  root: THREE.Group;
  /** `now`: this phone's clock in ms, the same one the mood's beat is given in. */
  update(mood: WorldMood | null, now: number, dt: number): void;
  /** Lends its colour to the two lamps that light the people. */
  light(hemi: THREE.HemisphereLight, sun: THREE.DirectionalLight): void;
  dispose(): void;
}

const BEAMS = 6;
const CEILING = 6.2;

/** Bright on the beat, falling until the next one. */
export function pulseAt(now: number, beatAt: number, bpm: number): number {
  const beat = 60_000 / Math.max(40, bpm);
  const part = ((((now - beatAt) % beat) + beat) % beat) / beat;
  return (1 - part) ** 2;
}

/** A soft round spot, drawn into a small picture once (no file, no canvas on the phone). */
function softDisc(): THREE.DataTexture {
  const n = 32;
  const px = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      const d = Math.hypot(x - n / 2 + 0.5, y - n / 2 + 0.5) / (n / 2);
      const v = Math.round(255 * Math.max(0, 1 - d) ** 1.6);
      px.set([v, v, v, 255], (y * n + x) * 4);
    }
  }
  const t = new THREE.DataTexture(px, n, n);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export function createDanceLights(): DanceLights {
  const root = new THREE.Group();
  const disc = softDisc();
  // a cone with its tip at the lamp; the colour fades towards the floor through the vertex colours
  const cone = new THREE.ConeGeometry(1.15, 1, 20, 1, true);
  cone.translate(0, -0.5, 0);
  const shade = new Float32Array(cone.attributes.position!.count * 3);
  for (let i = 0; i < shade.length / 3; i += 1) shade.fill(cone.attributes.position!.getY(i) > -0.5 ? 1 : 0.06, i * 3, i * 3 + 3);
  cone.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  const flat = new THREE.PlaneGeometry(1, 1);
  const glow = (map: THREE.Texture | null, vertex: boolean) => new THREE.MeshBasicMaterial({ map, vertexColors: vertex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
  const beams = Array.from({ length: BEAMS }, (_, i) => {
    const beam = new THREE.Mesh(cone, glow(null, true));
    const spot = new THREE.Mesh(flat, glow(disc, false));
    beam.position.set(Math.cos((i / BEAMS) * Math.PI * 2) * 4.6, CEILING, Math.sin((i / BEAMS) * Math.PI * 2) * 4.2);
    spot.rotation.x = -Math.PI / 2;
    beam.renderOrder = 6;
    spot.renderOrder = 5;
    root.add(beam, spot);
    return { beam, spot };
  });
  const mist = [0, 1].map((i) => {
    const m = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ map: disc, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.28 + i * 0.32;
    m.renderOrder = 7;
    root.add(m);
    return m;
  });
  const color = new THREE.Color();
  const warm = new THREE.Color();
  const down = new THREE.Vector3(0, -1, 0);
  const to = new THREE.Vector3();
  let level = 0;
  let misty = 0;
  let pulse = 0;

  return {
    root,
    update(mood, now, dt) {
      level += ((mood ? 0.35 + mood.energy * 0.65 : 0) - level) * Math.min(1, dt * 2);
      misty += ((mood?.fog ? 1 : 0) - misty) * Math.min(1, dt * 0.8);
      root.visible = level > 0.01;
      if (!root.visible) return;
      pulse = mood ? pulseAt(now, mood.beatAt, mood.bpm) : 0;
      const colors = mood && mood.colors.length > 0 ? mood.colors : ['#FFFFFF'];
      const beat = mood ? (now - mood.beatAt) / (60_000 / mood.bpm) : now / 500;
      beams.forEach(({ beam, spot }, i) => {
        color.set(colors[(i + Math.floor(beat / 8)) % colors.length]!);
        if (i === 0) warm.copy(color);
        // each lamp swings over the floor once in sixteen beats, neighbours in opposite directions
        const a = (beat / 16) * Math.PI * 2 * (i % 2 ? 1 : -1) + i * 1.05;
        const x = Math.cos(a) * (2.6 + (i % 3) * 1.1);
        const z = Math.sin(a * 0.9) * (2.4 + (i % 2) * 1.4);
        to.set(x - beam.position.x, 0.02 - beam.position.y, z - beam.position.z);
        beam.scale.set(1, to.length(), 1);
        beam.quaternion.setFromUnitVectors(down, to.normalize());
        spot.position.set(x, 0.045 + i * 0.002, z);
        spot.scale.setScalar(3.1 + pulse * 0.5);
        (beam.material as THREE.MeshBasicMaterial).color.copy(color).multiplyScalar(level * (0.1 + pulse * 0.16));
        (spot.material as THREE.MeshBasicMaterial).color.copy(color).multiplyScalar(level * (0.35 + pulse * 0.5));
      });
      mist.forEach((m, i) => {
        m.visible = misty > 0.02;
        m.scale.setScalar(17 + i * 3 + Math.sin(now / 2600 + i * 2) * 1.6);
        m.position.x = Math.sin(now / 5200 + i * 3) * 1.4;
        (m.material as THREE.MeshBasicMaterial).color.copy(warm).lerp(color.set('#C9D4FF'), 0.55).multiplyScalar(misty * 0.17);
      });
    },
    light(hemi, sun) {
      if (level < 0.02) return;
      // small steps: the venue draws both lamps back to its own light in every picture
      hemi.color.lerp(warm, 0.03 * level);
      sun.color.lerp(warm, 0.06 * level * (0.4 + pulse * 0.6));
      sun.intensity *= 1 + pulse * 0.35 * level;
    },
    dispose() {
      cone.dispose();
      flat.dispose();
      disc.dispose();
      root.traverse((o) => ((o as THREE.Mesh).material as THREE.Material | undefined)?.dispose?.());
    },
  };
}
