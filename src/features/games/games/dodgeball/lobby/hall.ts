import * as THREE from 'three';

import { loadRoom, readyLamp } from '../../../kit/lobby/room';
import type { LobbyHall, LobbyRoom } from '../../../kit/lobby/types';
import type { GameOptions } from '../../../kit/options';
import { packed } from '../../../kit/stage/assets';
import { BALL } from '../engine/court';
import { dodgeballKit } from '../kit';
import { LIGHTS, TEAMS, pick } from '../skins';
import { createBalls } from '../view/ball';

import { DOOR, PLAN, STAND } from './plan';
import { SHINE } from './shine';

const FILES = { model: packed('dodgeball', 'lobby.glb'), light: packed('dodgeball', 'lobby_light.jpg'), tiles: packed('dodgeball', 'lobby_tiles.jpg'), glow: packed('dodgeball', 'lobby_glow.jpg'), shine: SHINE };
/** Teams are drawn when the match begins: until then everybody has a colour of their own. */
const COLORS = ['#FF5068', '#4C90FF', '#FFE24A', '#4CF0A0', '#C07BFF', '#FF9A3C', '#4CE8F0', '#F4F6FF'];
const TOP = 0.72;
const SIZE = 0.24;

/** The changing room beside the court (`tools/games/lobby/halls/dodgeball.py`): the player's own ball jumps on the rack and changes sides with every bounce. */
async function buildHall(quality: { reflections: boolean; detail: number }, options: GameOptions): Promise<LobbyRoom> {
  const lamps = pick(LIGHTS, options.light);
  const group = new THREE.Group();
  const balls = createBalls(1, String(options.ball), quality.detail < 1);
  const K = SIZE / (BALL * 1.14);
  balls.mesh.scale.setScalar(K);
  group.add(balls.mesh);
  const wave = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  wave.renderOrder = 5;
  wave.position.set(STAND.x, TOP + 0.03, STAND.z);
  group.add(wave);

  const lamp = readyLamp('#FFC83A');
  const bar = new THREE.BoxGeometry(0.06, 2.55, 0.04);
  for (const x of [DOOR.from - 0.11, DOOR.to + 0.11]) { const m = new THREE.Mesh(bar, lamp.material); m.position.set(x, 1.45, 0.215); group.add(m); }

  const [at, turn, spin, axis] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Vector3(0.8, 0.5, 0.3).normalize()];
  const room = await loadRoom(FILES, quality, { mood: lamps.hall, polish: 0.2 }, {
    update(dt, now) {
      const { time } = now;
      lamp.update(dt, now);
      const beat = time / 1.15;
      const t = beat % 1;
      const side = TEAMS[Math.floor(beat) % 2]!;
      at.set(STAND.x, TOP + SIZE + 4 * t * (1 - t) * 1.35, STAND.z).divideScalar(K);
      if (now.motion) turn.premultiply(spin.setFromAxisAngle(axis, dt * 3.1));
      balls.set(0, at, turn, side, 0.3);
      balls.end();
      wave.material.color.set(side);
      wave.material.opacity = now.motion ? Math.max(0, 1 - t * 2.4) * 0.9 : 0;
      wave.scale.setScalar(0.24 + t * 0.9);
    },
  });
  room.group.add(group);
  return room;
}

export const dodgeballLobby: LobbyHall = { plan: PLAN, kit: dodgeballKit, build: buildHall, colors: COLORS, looks: ['light', 'ball'], air: { sky: '#FFFDF4', ground: '#8A7464', key: '#FFFFFF', power: 1.0 } };
