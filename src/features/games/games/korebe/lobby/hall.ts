import * as THREE from 'three';

import { createMotes, createWater } from '../../../kit/lobby/live';
import { loadRoom, readyLamp } from '../../../kit/lobby/room';
import type { LobbyHall, LobbyRoom } from '../../../kit/lobby/types';
import type { GameOptions } from '../../../kit/options';
import { packed } from '../../../kit/stage/assets';
import { korebeKit } from '../kit';
import { LANTERNS as GLASS } from '../skins';
import { SEAT_COLORS } from '../view/people';

import { DOOR, FOUNTAIN, HALL, LANTERNS, PLAN } from './plan';
import { SHINE } from './shine';

const PICTURE = packed('korebe', 'hall.jpg');
const FILES = { model: packed('korebe', 'lobby.glb'), light: packed('korebe', 'lobby_light.jpg'), tiles: PICTURE, glow: PICTURE, shine: SHINE };

/** The fountain court of the palace (`tools/games/lobby/halls/korebe.py`): water runs, brass lanterns swing on their chains. */
async function buildHall(quality: { reflections: boolean; detail: number }, options: GameOptions): Promise<LobbyRoom> {
  const night = options.hour === 'night';
  const group = new THREE.Group();
  const water = createWater(FOUNTAIN, [{ y: 0.53, r: 0.98 }, { y: 1.12, r: 0.45 }], { r: 0.5, r1: 0.66, y0: 1.14, y1: 0.53 }, night ? { low: '#0B3040', high: '#E8C08A' } : { low: '#14808A', high: '#DDFFF8' });
  const gold = createMotes(quality.detail < 1 ? 36 : 80, [1, 0.3, 1, HALL.w - 1, 4, HALL.h - 1], { color: '#FFD890', size: 0.022, rise: 0.05, power: 0.8 });
  group.add(water.group, gold.mesh);

  /* ---- lanterns of brass and coloured glass; the light they throw is baked into the walls */
  const glass = new THREE.Color((options.lantern && GLASS[String(options.lantern)]) || '#FFB45A');
  const sides = 8;
  const brass = new THREE.MeshPhongMaterial({ color: '#C8923C', specular: '#FFE2A0', shininess: 50, flatShading: true });
  const lit = new THREE.ShaderMaterial({
    uniforms: { tone: { value: glass } },
    vertexShader: 'varying vec3 n; varying vec3 e; varying vec2 u; void main() { u = uv; vec4 p = modelMatrix * vec4(position, 1.0); n = normalize(mat3(modelMatrix) * normal); e = normalize(cameraPosition - p.xyz); gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform vec3 tone; varying vec3 n; varying vec3 e; varying vec2 u;
      void main() { vec2 q = abs(fract(vec2(u.x * 16.0, u.y * 5.0)) - 0.5); float lead = smoothstep(0.40, 0.47, max(q.x, q.y)); float heart = pow(max(0.0, dot(normalize(n), normalize(e))), 2.0); float cell = 0.75 + 0.25 * sin(floor(u.x * 16.0) * 2.3 + floor(u.y * 5.0) * 4.1);
        vec3 c = mix(tone * cell * 1.1, vec3(1.0, 0.95, 0.82) * 1.7, heart * 0.62); gl_FragColor = vec4(mix(c, vec3(0.16, 0.09, 0.03), lead), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const turned = (list: readonly (readonly [number, number])[], n: number) => new THREE.LatheGeometry(list.map(([x, y]) => new THREE.Vector2(x, y)), n);
  const [cap, bulb, foot] = [turned([[0.02, 0.62], [0.05, 0.56], [0.04, 0.5], [0.13, 0.42], [0.2, 0.33], [0.21, 0.3]], sides), turned([[0.13, -0.02], [0.2, 0.05], [0.235, 0.16], [0.2, 0.3]], 24), turned([[0, -0.24], [0.022, -0.2], [0.015, -0.14], [0.05, -0.1], [0.14, -0.03], [0.14, 0]], sides)];
  const chain = new THREE.CylinderGeometry(0.011, 0.011, 1, 5).translate(0, 0.5, 0);
  const LOW = 2.75;
  const hung = LANTERNS.map((at, i) => {
    const g = new THREE.Group();
    g.position.set(at.x, HALL.high, at.z);
    const body = new THREE.Group();
    body.position.y = LOW - HALL.high;
    const rope = new THREE.Mesh(chain, brass);
    rope.position.y = 0.6; rope.scale.y = HALL.high - LOW - 0.6;
    body.add(rope, new THREE.Mesh(cap, brass), new THREE.Mesh(bulb, lit), new THREE.Mesh(foot, brass));
    body.scale.set(1.25, 1, 1.25);
    g.add(body);
    group.add(g);
    return { g, seed: i * 1.7 };
  });

  /* ---- the door to the game says whether everybody is ready */
  const lamp = readyLamp();
  const mid = (DOOR.from + DOOR.to) / 2;
  for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.1), lamp.material); m.position.set(mid + s * ((DOOR.to - DOOR.from) / 2 + 0.34), 2.25, HALL.h - 0.24); m.scale.set(1, 1.6, 0.6); group.add(m); }

  const room = await loadRoom(FILES, quality, { mood: night ? '#A9B2F0' : '#FFFFFF', tone: night ? '#8FA4FF' : '#FFFFFF', polish: 0.16 }, {
    update(dt, now) {
      const { time } = now;
      lamp.update(dt, now); water.update(time); gold.update(time);
      for (const { g, seed } of hung) g.rotation.set(Math.sin(time * 1.05 + seed) * 0.022, Math.sin(time * 0.3 + seed) * 0.3, Math.cos(time * 0.85 + seed) * 0.018);
    },
    lighten() { gold.mesh.visible = false; },
  });
  room.group.add(group);
  return room;
}

export const korebeLobby: LobbyHall = { plan: PLAN, kit: korebeKit, build: buildHall, colors: SEAT_COLORS, looks: ['hour', 'lantern'], air: { sky: '#FFF2DC', ground: '#8A6A58', key: '#FFF0D0' } };
