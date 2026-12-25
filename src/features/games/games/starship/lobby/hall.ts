import * as THREE from 'three';

import type { LobbyHall, LobbyRoom } from '../../../kit/lobby/types';
import type { GameOptions } from '../../../kit/options';
import { loadModel, loadPicture, packed } from '../../../kit/stage/assets';
import { WALLS, SHIP } from '../engine/ship';
import { starshipKit } from '../kit';
import { LAMPS, PODS as POD_PAINT, SCREENS, SEAT_COLORS, SPACES, pick } from '../skins';
import { createPod, createSpace } from '../view/space';

import { AIRLOCK, HALL, starshipHall, TABLE } from './plan';
import { SHINE } from './shine';

const MODEL = packed('starship', 'lobby.glb');
const LIGHT = packed('starship', 'lobby_light.jpg');
const TILES = packed('starship', 'tiles.jpg');
const PANELS = packed('starship', 'screens.jpg');
/** As in `view/ship.ts` and `tools/games/starship/finish.py`. */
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

/** The departure hall: the light of its walls was worked out in Blender (`tools/games/starship/lobby.py`); space behind the window is the game's own sky. */
async function buildHall(quality: { reflections: boolean; detail: number }, options: GameOptions): Promise<LobbyRoom> {
  const [model, tiles, light, panels] = await Promise.all([loadModel(MODEL), loadPicture(TILES), loadPicture(LIGHT), loadPicture(PANELS)]);
  light.anisotropy = 1;
  const group = new THREE.Group();
  const shared = { mood: { value: new THREE.Color(pick(LAMPS, options.light)) }, tone: { value: new THREE.Color(pick(SCREENS, options.screen)) }, time: { value: 0 } };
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
    uniforms: { ...shared, map: { value: panels } }, vertexShader: VERTEX,
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform sampler2D map; uniform vec3 tone; uniform float time; varying vec2 u; varying vec3 c; varying float h;
      void main() { float screen = step(u.y, 0.75) + step(u.x, 0.75) > 0.5 ? 1.0 : 0.0; float roll = 0.94 + 0.06 * sin(h * 90.0 - time * 7.0);
        gl_FragColor = vec4(texture2D(map, u).rgb * c * mix(vec3(1.5), tone * 1.35 * roll, screen), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const [wall, floor, plants] = [solid(), solid(), solid({ side: THREE.DoubleSide })];
  const parts = new Map<string, THREE.Mesh>();
  model.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; parts.set(m.name, m); m.matrixAutoUpdate = false; m.frustumCulled = false; m.material = m.name === 'floor' ? floor : m.name === 'glow' ? glow : m.name === 'plants' ? plants : wall; });
  group.add(model);

  // the polished floor: the room once more, upside down
  const mirror = new THREE.Group();
  if (quality.reflections) {
    mirror.scale.y = -1;
    const under = solid({ side: THREE.BackSide });
    const shine = glow.clone();
    shine.uniforms = glow.uniforms;
    shine.side = THREE.BackSide;
    for (const [name, mat] of [['solid', under], ['glow', shine]] as const) { const m = new THREE.Mesh(parts.get(name)!.geometry, mat); m.frustumCulled = false; m.renderOrder = -3; mirror.add(m); }
    group.add(mirror);
    floor.transparent = true;
    floor.uniforms.solid!.value = 0.86;
    parts.get('floor')!.renderOrder = -2;
  }

  /* ---- the ship everybody is about to board, in light above the table: the walls of its real plan */
  const K = 1.5 / SHIP.w;
  const line: number[] = [];
  for (const w of WALLS) {
    const q = [[w.x0, w.z0], [w.x1, w.z0], [w.x1, w.z1], [w.x0, w.z1]].map(([x, z]) => [(x! - SHIP.w / 2) * K, (z! - SHIP.h / 2) * K] as const);
    for (let i = 0; i < 4; i += 1) { const [a, b] = [q[i]!, q[(i + 1) % 4]!]; line.push(a[0], 0, a[1], b[0], 0, b[1], a[0], 0.075, a[1], b[0], 0.075, b[1], a[0], 0, a[1], a[0], 0.075, a[1]); }
  }
  const print = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(line, 3)), new THREE.LineBasicMaterial({ color: '#59D8FF', transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.42, 0.5, 40, 1, true), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying float y; void main() { y = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying float y; void main() { gl_FragColor = vec4(vec3(0.1, 0.42, 0.6) * pow(1.0 - y, 1.8) * 0.55, 1.0); }',
  }));
  print.position.set(TABLE.x, 1.38, TABLE.z); print.renderOrder = 6;
  beam.position.set(TABLE.x, 1.08, TABLE.z); beam.renderOrder = 5;
  group.add(beam, print);

  /* ---- the lamps of the airlock: orange while somebody is missing, green when everybody is ready */
  const lamp = new THREE.MeshBasicMaterial({ color: '#FF8A3A', toneMapped: false });
  const bar = new THREE.BoxGeometry(0.03, 0.09, AIRLOCK.to - AIRLOCK.from - 0.3);
  const top = new THREE.Mesh(bar, lamp);
  top.position.set(0.255, 2.46, (AIRLOCK.from + AIRLOCK.to) / 2);
  const posts = [AIRLOCK.from - 0.08, AIRLOCK.to + 0.08].map((z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.5, 0.05), lamp); m.position.set(0.25, 1.15, z); return m; });
  group.add(top, ...posts);

  const space = createSpace(pick(SPACES, options.space), quality.detail);
  group.add(space.mesh);
  // now and then a pod passes outside
  const pod = createPod(pick(POD_PAINT, options.pod));
  pod.group.scale.setScalar(1.15);
  group.add(pod.group);

  const cell = (x: number, z: number, k: number): number => (SIGNS.indexOf(SHINE[Math.max(0, Math.min(HALL.h - 1, z))]![Math.max(0, Math.min(HALL.w - 1, x)) * 3 + k]!) / 61) * RANGE;
  const [orange, green, far] = [new THREE.Color('#FF8A3A'), new THREE.Color('#4CF08C'), new THREE.Vector3()];
  let go = 0;
  return {
    group,
    lightAt(x, z, out) {
      const [ix, iz] = [Math.floor(x - 0.5), Math.floor(z - 0.5)];
      const [tx, tz] = [x - 0.5 - ix, z - 0.5 - iz];
      const at = (k: number) => (cell(ix, iz, k) * (1 - tx) + cell(ix + 1, iz, k) * tx) * (1 - tz) + (cell(ix, iz + 1, k) * (1 - tx) + cell(ix + 1, iz + 1, k) * tx) * tz;
      // the light of the floor alone would make a lit face too bright and a dark corner too dark
      return out.setRGB(0.35 + at(0) * 0.42, 0.35 + at(1) * 0.42, 0.35 + at(2) * 0.42);
    },
    update(dt, { time, ready, camera, aspect, motion }) {
      shared.time.value = time;
      go += ((ready ? 1 : 0) - go) * Math.min(1, dt * 4);
      lamp.color.lerpColors(orange, green, go).multiplyScalar(ready && motion ? 0.85 + 0.25 * Math.sin(time * 5) : 1);
      print.rotation.y = time * 0.35;
      print.position.y = 1.38 + Math.sin(time * 1.3) * 0.025;
      const round = (time + 6) % 16;
      pod.group.visible = motion && round < 9;
      pod.group.position.set(-6 + round * 3, 1.5 + Math.sin(round * 0.6) * 0.5, -9);
      pod.group.rotation.set(0.1, 0, -1.35);
      if (pod.group.visible) pod.update(time);
      // sky and planet stand far behind the window, wherever the camera goes
      const turn = Math.atan2(camera.position.x - TABLE.x, camera.position.z - TABLE.z);
      far.set(TABLE.x + 1.9, 0.3, -6).project(camera);
      space.update(time, aspect, -turn * 217, 0, 1, [far.x, far.y, 0.24]);
    },
    lighten() { mirror.visible = false; floor.transparent = false; floor.uniforms.solid!.value = 1; },
    dispose() { for (const t of [tiles, light, panels]) t.dispose(); },
  };
}

export const starshipLobby: LobbyHall = { plan: starshipHall, kit: starshipKit, build: buildHall, colors: SEAT_COLORS };
