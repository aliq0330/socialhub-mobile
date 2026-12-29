import * as THREE from 'three';

import { createMotes } from '../../../kit/lobby/live';
import { loadRoom, readyLamp } from '../../../kit/lobby/room';
import type { LobbyHall, LobbyRoom } from '../../../kit/lobby/types';
import type { GameOptions } from '../../../kit/options';
import { packed } from '../../../kit/stage/assets';
import { balloonsKit } from '../kit';
import { BALLOONS, SKIES, pick } from '../skins';
import { createBalloons } from '../view/balloons';
import { SUN, airOf } from '../view/sky';

import { BASKET, GATE, HALL, PLAN } from './plan';
import { SHINE } from './shine';

const FILES = { model: packed('balloons', 'lobby.glb'), light: packed('balloons', 'lobby_light.jpg'), tiles: packed('balloons', 'lobby_tiles.jpg'), glow: packed('balloons', 'lobby_glow.jpg'), shine: SHINE };
/** Teams are drawn when the match begins: until then everybody has a colour of their own. */
const COLORS = ['#FFC21A', '#7A3EF0', '#FF5A6A', '#46B9FF', '#35C98A', '#FF7AB8', '#FF8A2A', '#F4F0FF'];

/** The balloon workshop (`tools/games/lobby/halls/balloons.py`): the player's own balloons, twelve of them, pull at the basket and sway. */
async function buildHall(quality: { reflections: boolean; detail: number }, options: GameOptions): Promise<LobbyRoom> {
  const group = new THREE.Group();
  const balloons = createBalloons(airOf(pick(SKIES, 'day'), 0), SUN, 4, quality.detail);
  const look = pick(BALLOONS, options.balloon);
  for (let i = 0; i < 4; i += 1) balloons.dress(i, i % 2, look);
  group.add(balloons.group);
  const dust = createMotes(quality.detail < 1 ? 24 : 60, [0.5, 0.4, 0.5, HALL.w - 0.5, 4, HALL.h - 0.5], { color: '#FFF3D0', size: 0.018, rise: 0.03, power: 0.5 });
  group.add(dust.mesh);

  const lamp = readyLamp('#FFB03A');
  const bar = new THREE.BoxGeometry(0.07, GATE.top - 0.6, 0.05);
  for (const x of [GATE.from - 0.16, GATE.to + 0.16]) { const m = new THREE.Mesh(bar, lamp.material); m.position.set(x, GATE.top / 2 + 0.3, 0.17); group.add(m); }

  const knots = Array.from({ length: 4 }, (_, i) => new THREE.Vector3(BASKET.x + Math.sin(i * 1.571 + 0.6) * 0.16, 1.78, BASKET.z + Math.cos(i * 1.571 + 0.6) * 0.16));
  const pull = Array.from({ length: 4 }, () => new THREE.Vector3());
  const room = await loadRoom(FILES, quality, { mood: '#FFFFFF', polish: 0.12 }, {
    update(dt, now) {
      const time = now.motion ? now.time : 1;
      lamp.update(dt, now); dust.update(now.time);
      // each bunch leans its own way, all sway together
      knots.forEach((k, i) => { const a = i * 1.571 + 0.6; pull[i]!.set(Math.sin(a) * 0.32 + Math.sin(time * 0.7) * 0.06, 0, Math.cos(a) * 0.32 + Math.cos(time * 0.55) * 0.06); balloons.hang(i, k, 3, dt, pull[i]!, time, false); });
      balloons.send();
    },
    lighten() { dust.mesh.visible = false; },
  });
  room.group.add(group);
  return room;
}

export const balloonsLobby: LobbyHall = { plan: PLAN, kit: balloonsKit, build: buildHall, colors: COLORS, looks: ['balloon'], air: { sky: '#FFF8EC', ground: '#B98A5C', key: '#FFF1D8' } };
