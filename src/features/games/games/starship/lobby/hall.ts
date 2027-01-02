import * as THREE from 'three';

import type { LobbyHall, LobbyRoom } from '../../../kit/lobby/types';
import type { GameOptions } from '../../../kit/options';
import { loadRoom, readyLamp } from '../../../kit/lobby/room';
import { packed } from '../../../kit/stage/assets';
import { worldAt } from '../engine/places';
import { starshipKit } from '../kit';
import { LAMPS, PODS as POD_PAINT, SCREENS, SEAT_COLORS, SPACES, pick } from '../skins';
import { createPod, createSpace } from '../view/space';

import { AIRLOCK, PLAN, TABLE } from './plan';
import { SHINE } from './shine';

const FILES = { model: packed('starship', 'lobby.glb'), light: packed('starship', 'lobby_light.jpg'), tiles: packed('starship', 'tiles.jpg'), glow: packed('starship', 'screens.jpg'), shine: SHINE };

/** The departure hall: the light of its walls was worked out in Blender (`tools/games/lobby/halls/starship.py`); space behind the window is the game's own sky. */
async function buildHall(quality: { reflections: boolean; detail: number }, options: GameOptions): Promise<LobbyRoom> {
  const group = new THREE.Group();

  /* ---- the ship everybody is about to board, in light above the table: the walls of its real plan */
  const plan = worldAt(0);
  const K = 1.5 / plan.w;
  const line: number[] = [];
  for (const w of plan.walls) {
    const q = [[w.x0, w.z0], [w.x1, w.z0], [w.x1, w.z1], [w.x0, w.z1]].map(([x, z]) => [(x! - plan.w / 2) * K, (z! - plan.h / 2) * K] as const);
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
  const lamp = readyLamp();
  const bar = new THREE.BoxGeometry(0.03, 0.09, AIRLOCK.to - AIRLOCK.from - 0.3);
  const top = new THREE.Mesh(bar, lamp.material);
  top.position.set(0.255, 2.46, (AIRLOCK.from + AIRLOCK.to) / 2);
  const posts = [AIRLOCK.from - 0.08, AIRLOCK.to + 0.08].map((z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.5, 0.05), lamp.material); m.position.set(0.25, 1.15, z); return m; });
  group.add(top, ...posts);

  const space = createSpace(pick(SPACES, options.space), quality.detail);
  group.add(space.mesh);
  // now and then a pod passes outside
  const pod = createPod(pick(POD_PAINT, options.pod));
  pod.group.scale.setScalar(1.15);
  group.add(pod.group);

  const far = new THREE.Vector3();
  const room = await loadRoom(FILES, quality, { mood: pick(LAMPS, options.light), tone: pick(SCREENS, options.screen), screens: true, polish: 0.14 }, {
    update(dt, now) {
      const { time, camera, aspect, motion } = now;
      lamp.update(dt, now);
      print.rotation.y = time * 0.35;
      print.position.y = 1.38 + Math.sin(time * 1.3) * 0.025;
      const round = (time + 6) % 16;
      pod.group.visible = motion && round < 9;
      pod.group.position.set(-6 + round * 3, 1.5 + Math.sin(round * 0.6) * 0.5, -9);
      pod.group.rotation.set(0.1, 0, -1.35);
      if (pod.group.visible) pod.update(time);
      // sky and planet stand far behind the window, wherever the camera goes
      const turn = Math.atan2(camera.position.x - TABLE.x, camera.position.z - TABLE.z);
      far.set(TABLE.x + 1.9, 0.3, -6);
      const ahead = far.clone().sub(camera.position).dot(camera.getWorldDirection(new THREE.Vector3())) > 0;
      far.project(camera);
      space.update(time, aspect, -turn * 217, 0, 1, ahead ? [far.x, far.y, 0.24] : [9, 9, 0.24]);
    },
  });
  room.group.add(group);
  return room;
}

export const starshipLobby: LobbyHall = { plan: PLAN, kit: starshipKit, build: buildHall, colors: SEAT_COLORS, looks: ['light', 'screen', 'space', 'pod'], air: { sky: '#F2F6FF', ground: '#6A7488', key: '#FFFFFF' } };
