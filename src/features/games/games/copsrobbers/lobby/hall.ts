import * as THREE from 'three';

import { createMotes } from '../../../kit/lobby/live';
import { loadRoom, readyLamp } from '../../../kit/lobby/room';
import type { LobbyHall, LobbyRoom } from '../../../kit/lobby/types';
import type { GameOptions } from '../../../kit/options';
import { packed } from '../../../kit/stage/assets';
import { copsrobbersKit } from '../kit';
import { pick, SACKS } from '../skins';
import { sackShape } from '../view/wear';

import { DOOR, HALL, PLAN, TABLE } from './plan';
import { SHINE } from './shine';

const FILES = { model: packed('copsrobbers', 'lobby.glb'), light: packed('copsrobbers', 'lobby_light.jpg'), tiles: packed('copsrobbers', 'tiles.jpg'), glow: packed('copsrobbers', 'tiles.jpg'), shine: SHINE };
/** Sides are drawn when the match begins: until then everybody has a colour of their own. */
const COLORS = ['#FF9A2E', '#3D86FF', '#FFD23F', '#58E08A', '#C07BFF', '#FF7AB8', '#4CF0E0', '#F4F0FF'];

/** The old depot from inside (`tools/games/lobby/halls/copsrobbers.py`): the player's own sack stands beside the loot, gold glints, the police light over the cage turns. */
async function buildHall(quality: { reflections: boolean; detail: number }, options: GameOptions): Promise<LobbyRoom> {
  const group = new THREE.Group();
  const shape = sackShape(pick(SACKS, options.sack), quality.detail < 1 ? 14 : 22);
  shape.translate(-0.04, -1, 0.3);
  const sack = new THREE.Mesh(shape, new THREE.MeshLambertMaterial({ vertexColors: true }));
  sack.position.set(TABLE.x + 0.02, TABLE.top, TABLE.z + 0.34);
  sack.scale.setScalar(1.12);
  group.add(sack);

  // glints on the heap: a handful of points that light up one after the other
  const n = quality.detail < 1 ? 10 : 20;
  const at = new Float32Array(n * 3);
  const phase = new Float32Array(n);
  for (let i = 0; i < n; i += 1) { const a = i * 2.4; const r = 0.3 * Math.sqrt((i + 0.5) / n); at.set([TABLE.x - 0.12 + Math.sin(a) * r, TABLE.top + 0.04 + (1 - r / 0.34) * 0.11, TABLE.z - 0.42 + Math.cos(a) * r], i * 3); phase[i] = (i * 0.37) % 1; }
  const glints = new THREE.BufferGeometry();
  glints.setAttribute('position', new THREE.BufferAttribute(at, 3));
  glints.setAttribute('phase', new THREE.BufferAttribute(phase, 1));
  const glint = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: { value: 0 } },
    vertexShader: 'attribute float phase; uniform float time; varying float on; void main() { float t = fract(time * 0.35 + phase); on = pow(max(0.0, sin(t * 6.2832)), 14.0); vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = clamp(90.0 / max(0.4, -p.z), 6.0, 46.0) * (0.4 + on); }',
    fragmentShader: 'varying float on; void main() { vec2 d = abs(gl_PointCoord - 0.5) * 2.0; float s = max(0.0, 1.0 - d.x * d.x - d.y * d.y) * (max(0.0, 1.0 - d.x * 9.0) + max(0.0, 1.0 - d.y * 9.0) + 0.35 * max(0.0, 1.0 - length(d) * 3.0)); gl_FragColor = vec4(vec3(1.0, 0.86, 0.5) * s * on, 1.0); }',
  });
  const glitter = new THREE.Points(glints, glint);
  glitter.frustumCulled = false;
  glitter.renderOrder = 6;
  group.add(glitter);

  // the police light above the sign of the cage: red and blue take turns, softly
  const lamps = [new THREE.Color('#FF3B4E'), new THREE.Color('#3D7BFF')].map((color, i) => {
    const place = new THREE.Vector3(HALL.w - 0.16, 4.0, 3.2 + i * 0.4);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color }));
    bulb.position.copy(place).setY(3.88);
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { color: { value: color }, power: { value: 0 } },
      vertexShader: 'varying vec2 at; void main() { at = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 color; uniform float power; varying vec2 at; void main() { float d = max(0.0, 1.0 - length(at)); gl_FragColor = vec4(color * d * d * power, 1.0); }',
    }));
    halo.position.copy(place).setX(HALL.w - 0.14);
    halo.rotation.y = -Math.PI / 2;
    halo.renderOrder = 5;
    group.add(bulb, halo);
    return { bulb: bulb.material, halo: halo.material, color };
  });

  const dust = createMotes(quality.detail < 1 ? 26 : 60, [0.5, 0.4, 0.5, HALL.w - 0.5, 3.6, HALL.h - 0.5], { color: '#FFD9A0', size: 0.018, rise: 0.03, power: 0.6 });
  group.add(dust.mesh);
  const lamp = readyLamp('#FFB03A');
  const bar = new THREE.BoxGeometry(0.06, 2.6, 0.04);
  for (const x of [DOOR.from - 0.09, DOOR.to + 0.09]) { const m = new THREE.Mesh(bar, lamp.material); m.position.set(x, 1.55, 0.205); group.add(m); }

  const room = await loadRoom(FILES, quality, { mood: '#FFFFFF', polish: 0.14 }, {
    update(dt, now) {
      const { time } = now;
      lamp.update(dt, now); dust.update(time);
      glint.uniforms.time!.value = time;
      lamps.forEach((l, i) => {
        const on = now.motion ? Math.max(0, Math.sin(time * 3.2 + i * Math.PI)) : 0.5;
        l.bulb.color.copy(l.color).multiplyScalar(0.35 + on * 0.9);
        l.halo.uniforms.power!.value = on * 0.85;
      });
    },
    lighten() { dust.mesh.visible = false; glitter.visible = false; },
  });
  room.group.add(group);
  return room;
}

export const copsrobbersLobby: LobbyHall = { plan: PLAN, kit: copsrobbersKit, build: buildHall, colors: COLORS, looks: ['sack'], air: { sky: '#FFF1DC', ground: '#8A6448', key: '#FFE2B4' } };
