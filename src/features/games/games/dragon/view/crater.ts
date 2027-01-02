import * as THREE from 'three';

import { loadModel, loadPicture, packed } from '../../../kit/stage/assets';
import { spotTexture } from '../../../kit/stage/studio';
import { nestMid } from '../engine/course';
import { DRAGONS, EGGS, GLASSES, SECOND, SECOND_ELSE, pick } from '../skins';

import type { Guard } from './beast';
import { createDragon, type Dragon } from './dragon';
import { createEgg } from './egg';
import { createFire } from './fire';
import { createFlight } from './flight';
import { createBridge } from './glass';
import type { Place, PlaceStyle } from './place';
import { LAKE, loadVolcano } from './volcano';
import { wayOf } from './way';

/* eslint-disable @typescript-eslint/no-require-imports */
const DRAGON = packed('dragon', 'dragon.glb');
const HIDE = packed('dragon', 'dragon.jpg');
const DYE = packed('dragon', 'dragon_dye.jpg');

/** Ejderha Geçidi: glass over the lava of a crater, two dragons, the golden egg in the nest. */
export async function buildCrater(rows: number, style: PlaceStyle, heat: THREE.Texture, quality: { detail: number }): Promise<Place> {
  const { lava } = style;
  const [volcano, root, picture, dye] = await Promise.all([loadVolcano(rows, lava, quality, heat), loadModel(DRAGON), loadPicture(HIDE), loadPicture(DYE, { color: false })]);
  const { group } = volcano;
  const bridge = createBridge(rows, pick(GLASSES, style.glass), heat, quality, style.motion);
  group.add(bridge.group);
  const coat = pick(DRAGONS, style.dragon);
  const bodies: Dragon[] = [];
  const guards: Guard[] = [coat, style.dragon === 'night' ? SECOND_ELSE : SECOND].map((c, i) => {
    const body = createDragon({ root, picture, dye }, c, quality.detail);
    const fire = createFire(heat, quality);
    body.root.name = `dragon${i}`; // i18n-ignore: name for the store's photographs
    bodies.push(body);
    group.add(body.root, fire.group);
    const f = createFlight(body, fire, i, rows);
    return { at: f.at, update: (dt, t, d, wide) => f.update(dt, t, d, wide), soon: f.soon };
  });
  const shell = pick(EGGS, style.egg);
  const middle = nestMid(rows);
  const egg = createEgg(shell, lava.glow, quality.detail);
  egg.position.set(0, 1.18, middle);
  egg.name = 'egg'; // i18n-ignore: name for the store's photographs
  const spot = spotTexture(64, 1.5);
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: spot, color: shell.glow, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.position.set(0, 0.05, middle); halo.scale.setScalar(6.4); halo.renderOrder = 2;
  group.add(egg, halo);
  return {
    way: wayOf('dragon', rows), sky: new THREE.Color(lava.air).multiplyScalar(0.4), exposure: 1.18,
    lamps: { above: '#C6C2F0', below: new THREE.Color(lava.glow).lerp(new THREE.Color('#FFB080'), 0.35), soft: 2.0, key: '#FFE8D0', bright: 2.1, from: [-4, 9, 7], rim: new THREE.Color(lava.glow).lerp(new THREE.Color('#FFFFFF'), 0.25), edge: 1.2 },
    group, bridge, guards, deep: LAKE, splash: lava.core, line: '#FF5A1E',
    update(_dt, time, flash) {
      volcano.update(time, flash);
      (egg.material.uniforms.time as { value: number }).value = time; (egg.material.uniforms.flash as { value: number }).value = flash;
      halo.material.opacity = 0.5 + Math.sin(time * 1.8) * 0.08;
    },
    tint(f, out) { out.setRGB(1 + f * 0.5, 0.95 + f * 0.16, 0.92); },
    spare: volcano.spare, dispose() { for (const b of bodies) b.dispose(); bridge.dispose(); volcano.dispose(); spot.dispose(); },
  };
}
