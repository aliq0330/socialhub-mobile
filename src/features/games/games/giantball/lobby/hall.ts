import * as THREE from 'three';

import { createMotes } from '../../../kit/lobby/live';
import { loadRoom, readyLamp } from '../../../kit/lobby/room';
import type { LobbyHall, LobbyRoom } from '../../../kit/lobby/types';
import type { GameOptions } from '../../../kit/options';
import { packed } from '../../../kit/stage/assets';
import { giantballKit } from '../kit';
import { BALLS, pick } from '../skins';
import { createBall } from '../view/ball';
import { shineMap } from '../view/street';

import { BALL, DOOR, HALL, PLAN } from './plan';
import { SHINE } from './shine';

const FILES = { model: packed('giantball', 'lobby.glb'), light: packed('giantball', 'lobby_light.jpg'), tiles: packed('giantball', 'tiles.jpg'), glow: packed('giantball', 'signs.jpg'), shine: SHINE };
/** Teams are drawn when the match begins: until then everybody has a colour of their own. */
const COLORS = ['#FF6A4C', '#3FA6FF', '#FFD23F', '#58E08A', '#C07BFF', '#FF7AB8', '#4CF0E0', '#F4F0FF'];

/** The neon arcade beside the street (`tools/games/lobby/halls/giantball.py`): the player's own giant ball floats over its stand and turns. */
async function buildHall(quality: { reflections: boolean; detail: number }, options: GameOptions): Promise<LobbyRoom> {
  const group = new THREE.Group();
  const shine = shineMap();
  const ball = createBall(pick(BALLS, options.ball), quality.detail, shine, new THREE.Color('#2A2450'));
  const light = new THREE.Color();
  group.add(ball.group);
  const pull = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.5, 0.75, 40, 1, true), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { time: { value: 0 } },
    vertexShader: 'varying float y; void main() { y = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float time; varying float y; void main() { float r = 0.6 + 0.4 * sin(y * 26.0 - time * 5.0); gl_FragColor = vec4(vec3(0.75, 0.25, 0.7) * pow(1.0 - y, 1.6) * r * 0.55, 1.0); }',
  }));
  pull.position.set(BALL.x, 0.9, BALL.z);
  pull.renderOrder = 5;
  const dust = createMotes(quality.detail < 1 ? 30 : 70, [0.5, 0.4, 0.5, HALL.w - 0.5, 4, HALL.h - 0.5], { color: '#A8C4FF', size: 0.02, rise: 0.04, power: 0.6 });
  group.add(pull, dust.mesh);

  const lamp = readyLamp('#FFB03A');
  const bar = new THREE.BoxGeometry(0.06, 2.7, 0.04);
  for (const x of [DOOR.from - 0.1, DOOR.to + 0.1]) { const m = new THREE.Mesh(bar, lamp.material); m.position.set(x, 1.6, 0.185); group.add(m); }

  const s = { x: BALL.x, y: 0, z: BALL.z, vx: 2.6, vy: 0, vz: 0.9, hot: 0, size: 1.05, light };
  const room = await loadRoom(FILES, quality, { mood: '#FFFFFF', polish: 0.24 }, {
    update(dt, now) {
      const { time } = now;
      lamp.update(dt, now); dust.update(time);
      pull.material.uniforms.time!.value = time;
      s.y = 1.78 + Math.sin(time * 1.1) * 0.07;
      room.lightAt(BALL.x, BALL.z + 1, light).multiplyScalar(1.1);
      ball.update(now.motion ? dt : 0, s);
      // one tube of the signs is old
      room.pulse.value = now.motion && Math.sin(time * 0.9) > 0.985 ? 0.72 + 0.28 * Math.abs(Math.sin(time * 40)) : 1;
    },
    lighten() { dust.mesh.visible = false; },
    dispose() { shine.dispose(); },
  });
  room.group.add(group);
  return room;
}

export const giantballLobby: LobbyHall = { plan: PLAN, kit: giantballKit, build: buildHall, colors: COLORS, looks: ['ball'], air: { sky: '#E8ECFF', ground: '#6A5488', key: '#FFF1DC' } };
