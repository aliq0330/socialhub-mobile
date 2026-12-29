import * as THREE from 'three';

import type { WorldMood } from '../rendererRegistry';

/**
 * The moving light of a dance floor: beams from the ceiling, their spots on the floor and a low fog, all in time with the music. Everything adds
 * light over the baked venue (no shadows, no real lamps), fifteen draw calls in all, so it costs next to nothing on an old phone.
 */
export interface DanceLights {
  root: THREE.Group;
  /** `now`: this phone's clock in ms, the same one the mood's beat is given in. */
  /** `simple` (old phones): nothing hangs in the air, only the pools of light and one veil on the floor. */
  update(mood: WorldMood | null, now: number, dt: number, simple?: boolean): void;
  /** Lends its colour to the two lamps that light the people. */
  light(hemi: THREE.HemisphereLight, sun: THREE.DirectionalLight): void;
  dispose(): void;
}

const BEAMS = 6;
const CEILING = 6.2;
/** The smoke nozzles on the edge of the stage (`CLUB['smoke']` in tools/venues/scenes/nightclub.py, tested), engine metres. */
export const NOZZLES: readonly { x: number; z: number }[] = [-3.2, -1.4, 1.4, 3.2].map((x) => ({ x, z: 9.41 }));
const NOZZLE_Y = 1.08;
const PUFFS = 24;
/** One jet lasts this long (seconds). */
const JET = 2.6;
/** A DJ gets one every so many beats by itself, on the first of them. */
const EVERY = 64;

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

/** Seconds since the last jet of smoke: when hands go up, when the hall goes wild (three in a row), and with a DJ at the start of every sixteenth bar. Infinity: none. */
export function jetAge(mood: WorldMood, now: number): number {
  const beats = ((now - mood.beatAt) * mood.bpm) / 60_000;
  let age = mood.energy > 0.4 && beats >= EVERY ? ((beats % EVERY) * 60) / mood.bpm : Infinity;
  const since = (at: number | null | undefined, times: number) => {
    if (at == null || now < at) return;
    for (let i = 0; i < times; i += 1) if (now - at >= i * 1700) age = Math.min(age, (now - at) / 1000 - i * 1.7);
  };
  since(mood.handsAt, 1);
  since(mood.wildAt, 3);
  return age;
}

/** Smoke that shoots up from the nozzles: soft discs that face the camera, moved by the shader, one draw call. */
function smoke(disc: THREE.Texture): THREE.Mesh {
  const at: number[] = [];
  const corner: number[] = [];
  const index: number[] = [];
  NOZZLES.forEach((n, j) => {
    for (let i = 0; i < PUFFS; i += 1) {
      const v = at.length / 4;
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
        at.push(n.x, NOZZLE_Y, -n.z, i / PUFFS + j * 0.013);
        corner.push(x, y);
      }
      index.push(v, v + 1, v + 2, v, v + 2, v + 3);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(at.length), 3));
  g.setAttribute('aAt', new THREE.BufferAttribute(new Float32Array(at), 4));
  g.setAttribute('aCorner', new THREE.BufferAttribute(new Float32Array(corner), 2));
  g.setIndex(index);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { uAge: { value: 0 }, uColor: { value: new THREE.Color() }, uMap: { value: disc } },
    vertexShader: /* glsl */ `
      attribute vec4 aAt; attribute vec2 aCorner; uniform float uAge; varying vec2 vC; varying float vA;
      void main() {
        float k = fract(aAt.w), t = uAge - k * 0.8;            // one puff after the other leaves the nozzle
        float up = 3.4 * (1.0 - exp(-2.2 * max(t, 0.0)));       // fast at first, then it hangs
        float w = 0.16 + 0.75 * (1.0 - exp(-1.6 * max(t, 0.0)));
        vec3 p = aAt.xyz + vec3(sin(aAt.w * 90.0 + t * 1.4) * 0.09 * up, up, sin(aAt.w * 53.0 + t) * 0.07 * up);
        vA = step(0.0, t) * smoothstep(0.0, 0.12, t) * smoothstep(${JET.toFixed(1)}, 0.7, uAge);
        vC = aCorner * 0.5 + 0.5;
        vec4 e = viewMatrix * vec4(p, 1.0);
        e.xy += aCorner * w;
        gl_Position = projectionMatrix * e;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform vec3 uColor; varying vec2 vC; varying float vA;
      void main() { gl_FragColor = vec4(uColor * texture2D(uMap, vC).r * vA, 1.0); }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  m.frustumCulled = false;
  m.renderOrder = 8;
  m.visible = false;
  return m;
}

export function createDanceLights(): DanceLights {
  const root = new THREE.Group();
  const disc = softDisc();
  // a cone with its tip at the lamp, soft at the rim and fading towards the floor (the look of the venue's own beams, `venue/effects.ts`)
  const cone = new THREE.ConeGeometry(0.95, 1, 24, 1, true);
  cone.translate(0, -0.5, 0);
  const flat = new THREE.PlaneGeometry(1, 1);
  const ray = () => new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color() } },
    vertexShader: /* glsl */ `
      varying vec3 vW; varying float vDown;
      void main() { vDown = -position.y; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uColor; varying vec3 vW; varying float vDown;
      void main() {
        vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
        float rim = pow(abs(dot(n, normalize(cameraPosition - vW))), 1.8);
        float near = smoothstep(0.4, 2.4, distance(cameraPosition, vW));
        gl_FragColor = vec4(uColor * rim * pow(1.0 - vDown, 1.3) * near, 1.0);
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const glow = (map: THREE.Texture) => new THREE.MeshBasicMaterial({ map, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
  const beams = Array.from({ length: BEAMS }, (_, i) => {
    const beam = new THREE.Mesh(cone, ray());
    const spot = new THREE.Mesh(flat, glow(disc));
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
  const jets = smoke(disc);
  root.add(jets);
  const color = new THREE.Color();
  const warm = new THREE.Color();
  const down = new THREE.Vector3(0, -1, 0);
  const to = new THREE.Vector3();
  let level = 0;
  let misty = 0;
  let pulse = 0;

  return {
    root,
    update(mood, now, dt, simple = false) {
      level += ((mood ? 0.35 + mood.energy * 0.65 : 0) - level) * Math.min(1, dt * 2);
      // a hall with music is never quite clear; the DJ's fog lies thick on the floor
      misty += ((mood ? (mood.fog ? 1 : 0.32) : 0) - misty) * Math.min(1, dt * 0.8);
      root.visible = level > 0.01;
      if (!root.visible) return;
      pulse = mood ? pulseAt(now, mood.beatAt, mood.bpm) : 0;
      const colors = mood && mood.colors.length > 0 ? mood.colors : ['#FFFFFF'];
      const beat = mood ? (now - mood.beatAt) / (60_000 / mood.bpm) : now / 500;
      beams.forEach(({ beam, spot }, i) => {
        beam.visible = !simple;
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
        (beam.material.uniforms.uColor!.value as THREE.Color).copy(color).multiplyScalar(level * (0.26 + pulse * 0.3));
        (spot.material as THREE.MeshBasicMaterial).color.copy(color).multiplyScalar(level * (0.16 + pulse * 0.24));
      });
      const age = mood ? jetAge(mood, now) : Infinity;
      jets.visible = age < JET && !simple;
      if (jets.visible) {
        const u = (jets.material as THREE.ShaderMaterial).uniforms;
        u.uAge!.value = age;
        (u.uColor!.value as THREE.Color).set('#E6ECFF').lerp(warm, 0.35).multiplyScalar(0.13 + pulse * 0.04);
      }
      mist.forEach((m, i) => {
        m.visible = misty > 0.02 && !(simple && i > 0);
        m.scale.setScalar(17 + i * 3 + Math.sin(now / 2600 + i * 2) * 1.6);
        m.position.x = Math.sin(now / 5200 + i * 3) * 1.4;
        (m.material as THREE.MeshBasicMaterial).color.copy(warm).lerp(color.set('#C9D4FF'), 0.55).multiplyScalar(misty * 0.1);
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
      jets.geometry.dispose();
      disc.dispose();
      root.traverse((o) => ((o as THREE.Mesh).material as THREE.Material | undefined)?.dispose?.());
    },
  };
}
