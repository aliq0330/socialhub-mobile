import * as THREE from 'three';

import { createMotes } from '../../../kit/lobby/live';
import { loadRoom, readyLamp } from '../../../kit/lobby/room';
import type { LobbyHall, LobbyRoom } from '../../../kit/lobby/types';
import type { GameOptions } from '../../../kit/options';
import { loadModel, loadPicture, meshGeometry, packed } from '../../../kit/stage/assets';
import { hideseekKit } from '../kit';
import { PUFFS, SKIES, pick } from '../skins';

import { CARPET, DOOR, HALL, PLAN } from './plan';
import { SHINE } from './shine';

const FILES = { model: packed('hideseek', 'lobby.glb'), light: packed('hideseek', 'lobby_light.jpg'), tiles: packed('hideseek', 'tiles.jpg'), glow: packed('hideseek', 'lobby_glow.jpg'), shine: SHINE };
/** The sides are drawn when the match begins: until then everybody has a colour of their own. */
const COLORS = ['#FFC93C', '#5CC8FF', '#7CF08A', '#FF7AB0', '#B08CFF', '#FF9A4C', '#4CE8D0', '#F6F0E4'];
/** What stands on the carpet, one after the other: the game's own disguises, none wider than the place the rules keep free. */
const SHAPES = ['armchair', 'globe', 'chair', 'gymball', 'trashcan', 'plant', 'suitcase', 'vault'] as const; // i18n-ignore: names of meshes
const LONG = 9;
const PUFF = 9;

/** The classroom at night (`tools/games/lobby/halls/hideseek.py`): the chair on the carpet is not a chair. */
async function buildHall(quality: { reflections: boolean; detail: number }, options: GameOptions): Promise<LobbyRoom> {
  const [things, skin] = await Promise.all([loadModel(packed('hideseek', 'things.glb')), loadPicture(packed('hideseek', 'things.jpg'))]);
  const group = new THREE.Group();
  const shapes = SHAPES.map((id) => meshGeometry(things, id));
  const body = new THREE.Mesh(shapes[0]!, new THREE.MeshLambertMaterial({ map: skin }));
  const stage = new THREE.Group();
  stage.position.set(CARPET.x, 0.015, CARPET.z);
  stage.add(body);
  group.add(stage);

  /* ---- the cloud in which it changes */
  const [pale, deep] = pick(PUFFS, options.puff);
  const cloud = Array.from({ length: PUFF }, (_, i) => {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshLambertMaterial({ color: i % 3 ? pale : deep, transparent: true, depthWrite: false }));
    m.renderOrder = 6;
    m.visible = false;
    stage.add(m);
    return { m, a: (i / PUFF) * Math.PI * 2, y: 0.25 + (i % 3) * 0.32, s: 0.2 + (i % 4) * 0.035 };
  });
  const dust = createMotes(quality.detail < 1 ? 36 : 90, [0.2, 0.3, 0.8, 5.5, 3.2, HALL.h - 0.8], { color: '#9CB8FF', size: 0.018, rise: 0.035, power: 0.9 });
  group.add(dust.mesh);

  const lamp = readyLamp('#FFB04A');
  const line = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, DOOR.to - DOOR.from + 0.2), lamp.material);
  line.position.set(HALL.w - 0.175, 2.78, (DOOR.from + DOOR.to) / 2);
  group.add(line);

  const light = new THREE.Color();
  const material = body.material;
  const sky = pick(SKIES, options.sky);
  let now_ = -1;
  const room = await loadRoom(FILES, quality, { mood: sky.light, polish: 0.12 }, {
    update(dt, now) {
      const { time } = now;
      lamp.update(dt, now); dust.update(time);
      const round = Math.floor(time / LONG);
      if (round !== now_) { now_ = round; body.geometry = shapes[round % shapes.length]!; }
      const t = time - round * LONG;
      // it lands, stands as if it were nothing, trembles, takes two hops and is something else
      const born = Math.min(1, t / 0.45);
      const pop = now.motion && round > 0 && born < 1 ? 1 + Math.sin(born * 9.4) * (1 - born) * 0.4 - (1 - born) ** 4 * 0.6 : 1;
      const itch = now.motion ? Math.max(0, Math.sin((t - 3.2) * 1.9) - 0.7) / 0.3 * (t > 3 && t < 5.2 ? 1 : 0) : 0;
      const hop = now.motion && t > LONG - 1.7 && t < LONG - 0.35 ? Math.abs(Math.sin(((t - LONG + 1.7) / 1.35) * Math.PI * 3)) : 0;
      const low = now.motion && t > LONG - 0.35 ? (t - LONG + 0.35) / 0.35 : 0;
      body.position.y = hop * 0.2;
      body.rotation.set(0, 0.35 + round * 1.1 + hop * 0.12, Math.sin(time * 34) * 0.045 * itch);
      body.scale.set((2 - pop) * 0.5 + 0.5 + low * 0.18, Math.max(0.05, pop * (1 + hop * 0.06) * (1 - low * 0.35)), (2 - pop) * 0.5 + 0.5 + low * 0.18);
      const c = now.motion && round > 0 ? t / 0.8 : 1;
      for (const p of cloud) {
        p.m.visible = c < 1;
        if (c >= 1) continue;
        const r = 0.25 + Math.sqrt(c) * 0.62;
        p.m.position.set(Math.cos(p.a) * r, p.y + c * 0.35, Math.sin(p.a) * r);
        p.m.scale.setScalar(p.s * (0.6 + c * 0.9));
        p.m.material.opacity = (1 - c) * 0.85;
      }
      room.lightAt(CARPET.x, CARPET.z, light);
      material.color.copy(light).multiplyScalar(0.95);
      // the lamps of an old school
      room.pulse.value = now.motion && Math.sin(time * 0.7) > 0.99 ? 0.8 + 0.2 * Math.abs(Math.sin(time * 36)) : 1;
    },
    lighten() { dust.mesh.visible = false; },
    dispose() { skin.dispose(); for (const g of shapes) g.dispose(); },
  });
  room.group.add(group);
  return room;
}

export const hideseekLobby: LobbyHall = { plan: PLAN, kit: hideseekKit, build: buildHall, colors: COLORS, looks: ['sky', 'puff'], air: { sky: '#FFF0DC', ground: '#5A5A78', key: '#FFE8C8' } };
