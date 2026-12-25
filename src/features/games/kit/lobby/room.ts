import * as THREE from 'three';

import type { FileRef } from '../stage/assets';
import { loadModel, loadPicture } from '../stage/assets';

import type { LobbyRoom, RoomNow } from './types';

/** The brightest light a light picture holds, and how far a tint may brighten: `tools/games/lobby/kit.py`. */
const RANGE = 3;
const TINT = 3;
const SIGNS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

const VERTEX = /* i18n-ignore: shader code */ `
  #ifndef USE_COLOR
  attribute vec3 color;
  #endif
  #ifndef USE_UV1
  attribute vec2 uv1;
  #endif
  varying vec2 u; varying vec2 l; varying vec3 c; varying float h;
  void main() { u = uv; l = uv1; c = color * color * ${TINT.toFixed(1)}; vec4 p = modelMatrix * vec4(position, 1.0); h = p.y; gl_Position = projectionMatrix * viewMatrix * p; }`;

export interface RoomFiles {
  model: FileRef; light: FileRef;
  /** The surfaces, and the pictures that shine by themselves (the same file if they share one). */
  tiles: FileRef; glow: FileRef;
  shine: readonly string[];
}
export interface BakedRoom extends LobbyRoom {
  /** Colour of all lamps; of what shines; how strongly it shines (a flicker). */
  mood: THREE.Color; tone: THREE.Color; pulse: { value: number };
}

/**
 * A room whose light was worked out beforehand in Blender (`tools/games/lobby/kit.py`): one picture of surfaces, one of light, no lamp and no shadow in
 * the game itself. `more` lets the game add what lives in it.
 */
export async function loadRoom(files: RoomFiles, quality: { reflections: boolean }, look: { mood: string; tone?: string; /** Lines that run over screens. */ screens?: boolean; /** How clear the floor mirrors, 0..1. */ polish?: number }, more?: { update?(dt: number, now: RoomNow): void; lighten?(): void; dispose?(): void }): Promise<BakedRoom> {
  const same = files.tiles === files.glow;
  const [model, tiles, light, glowing] = await Promise.all([loadModel(files.model), loadPicture(files.tiles), loadPicture(files.light), same ? null : loadPicture(files.glow)]);
  light.anisotropy = 1;
  const group = new THREE.Group();
  const shared = { mood: { value: new THREE.Color(look.mood) }, tone: { value: new THREE.Color(look.tone ?? '#FFFFFF') }, time: { value: 0 }, pulse: { value: 1 } };
  const solid = (over: Partial<THREE.ShaderMaterialParameters> = {}) => new THREE.ShaderMaterial({
    uniforms: { ...shared, map: { value: tiles }, light: { value: light }, solid: { value: 1 } }, vertexShader: VERTEX,
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform sampler2D map; uniform sampler2D light; uniform vec3 mood; uniform float solid; varying vec2 u; varying vec2 l; varying vec3 c; varying float h;
      void main() { gl_FragColor = vec4(texture2D(map, u).rgb * c * texture2D(light, l).rgb * ${RANGE.toFixed(1)} * mood, solid);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    ...over,
  });
  const glow = new THREE.ShaderMaterial({
    uniforms: { ...shared, map: { value: glowing ?? tiles } }, vertexShader: VERTEX,
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform sampler2D map; uniform vec3 tone; uniform float time; uniform float pulse; varying vec2 u; varying vec3 c; varying float h;
      void main() { ${look.screens ? 'float s = step(u.y, 0.75) + step(u.x, 0.75) > 0.5 ? 1.0 : 0.0; float roll = 0.94 + 0.06 * sin(h * 90.0 - time * 7.0); vec3 k = mix(vec3(1.5), tone * 1.35 * roll, s);' : 'vec3 k = tone * 1.45;'}
        gl_FragColor = vec4(texture2D(map, u).rgb * c * k * pulse, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const [wall, floor, leaves] = [solid(), solid(), solid({ side: THREE.DoubleSide })];
  const parts = new Map<string, THREE.Mesh>();
  model.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; parts.set(m.name, m); m.matrixAutoUpdate = false; m.frustumCulled = false; m.material = m.name === 'floor' ? floor : m.name === 'glow' ? glow : m.name === 'plants' ? leaves : wall; });
  group.add(model);

  // the polished floor: the room once more, upside down
  const mirror = new THREE.Group();
  if (quality.reflections && look.polish) {
    mirror.scale.y = -1;
    const [under, shine] = [solid({ side: THREE.BackSide }), glow.clone()];
    shine.uniforms = glow.uniforms;
    shine.side = THREE.BackSide;
    for (const [name, mat] of [['solid', under], ['glow', shine]] as const) { const at = parts.get(name); if (!at) continue; const m = new THREE.Mesh(at.geometry, mat); m.frustumCulled = false; m.renderOrder = -3; mirror.add(m); }
    group.add(mirror);
    floor.transparent = true;
    floor.uniforms.solid!.value = 1 - look.polish;
    parts.get('floor')!.renderOrder = -2;
  }
  const { shine } = files;
  const cell = (x: number, z: number, k: number): number => { const row = shine[Math.max(0, Math.min(shine.length - 1, z))]!; return (SIGNS.indexOf(row[Math.max(0, Math.min(row.length / 3 - 1, x)) * 3 + k]!) / 61) * RANGE; };
  return {
    group, mood: shared.mood.value, tone: shared.tone.value, pulse: shared.pulse,
    lightAt(x, z, out) {
      const [ix, iz] = [Math.floor(x - 0.5), Math.floor(z - 0.5)];
      const [tx, tz] = [x - 0.5 - ix, z - 0.5 - iz];
      const at = (k: number) => (cell(ix, iz, k) * (1 - tx) + cell(ix + 1, iz, k) * tx) * (1 - tz) + (cell(ix, iz + 1, k) * (1 - tx) + cell(ix + 1, iz + 1, k) * tx) * tz;
      // the light of the floor alone would make a lit face too bright and a dark corner too dark
      return out.setRGB(0.35 + at(0) * 0.42, 0.35 + at(1) * 0.42, 0.35 + at(2) * 0.42).multiply(shared.mood.value);
    },
    update(dt, now) { shared.time.value = now.time; more?.update?.(dt, now); },
    lighten() { mirror.visible = false; floor.transparent = false; floor.uniforms.solid!.value = 1; more?.lighten?.(); },
    dispose() { for (const t of [tiles, light, glowing]) t?.dispose(); more?.dispose?.(); },
  };
}

/** The lamps that say whether everybody is ready: warm while somebody is missing, green when it can begin. */
export function readyLamp(waiting = '#FF8A3A', go = '#4CF08C'): { material: THREE.MeshBasicMaterial; update(dt: number, now: RoomNow): void } {
  const [a, b] = [new THREE.Color(waiting), new THREE.Color(go)];
  const material = new THREE.MeshBasicMaterial({ color: a.clone(), toneMapped: false });
  let k = 0;
  return { material, update(dt, now) { k += ((now.ready ? 1 : 0) - k) * Math.min(1, dt * 4); material.color.lerpColors(a, b, k).multiplyScalar(now.ready && now.motion ? 0.85 + 0.25 * Math.sin(now.time * 5) : 1); } };
}
