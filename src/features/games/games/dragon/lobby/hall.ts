import * as THREE from 'three';

import { createFlames, createMotes } from '../../../kit/lobby/live';
import { loadRoom, readyLamp } from '../../../kit/lobby/room';
import type { LobbyHall, LobbyRoom } from '../../../kit/lobby/types';
import type { GameOptions } from '../../../kit/options';
import { loadModel, loadPicture, packed } from '../../../kit/stage/assets';
import { dragonKit } from '../kit';
import { DRAGONS, EGGS, LAVAS, SEAT_COLORS, pick } from '../skins';
import { REST_POSE, createDragon } from '../view/dragon';
import { createEgg } from '../view/egg';

import { CHANNELS, DOOR, FIRES, HALL, NEST, PLAN, WINDOW } from './plan';
import { SHINE } from './shine';

const FILES = { model: packed('dragon', 'lobby.glb'), light: packed('dragon', 'lobby_light.jpg'), tiles: packed('dragon', 'lobby_tiles.jpg'), glow: packed('dragon', 'lobby_glow.jpg'), shine: SHINE };

/** The dragon keepers' hall (`tools/games/lobby/halls/dragon.py`): lava runs under glass, bowls burn, the egg shines in its nest and its mother circles in the crater behind the window. */
async function buildHall(quality: { reflections: boolean; detail: number }, options: GameOptions): Promise<LobbyRoom> {
  const lava = pick(LAVAS, options.lava);
  const shell = pick(EGGS, options.egg);
  const [root, picture, dye, heat] = await Promise.all([loadModel(packed('dragon', 'dragon.glb')), loadPicture(packed('dragon', 'dragon.jpg')), loadPicture(packed('dragon', 'dragon_dye.jpg'), { color: false }), loadPicture(packed('dragon', 'heat.jpg'), { color: false, repeat: 1 })]);
  const group = new THREE.Group();

  /* ---- lava under glass */
  const flow = new THREE.ShaderMaterial({
    uniforms: { heat: { value: heat }, time: { value: 0 }, crust: { value: new THREE.Color(lava.crust) }, glow: { value: new THREE.Color(lava.glow) }, core: { value: new THREE.Color(lava.core) } },
    vertexShader: 'varying vec3 p; void main() { vec4 w = modelMatrix * vec4(position, 1.0); p = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform sampler2D heat; uniform float time; uniform vec3 crust; uniform vec3 glow; uniform vec3 core; varying vec3 p;
      void main() {
        vec3 e = normalize(cameraPosition - p); vec2 q = p.xz - e.xz / max(e.y, 0.25) * 0.35;
        float slow = texture2D(heat, q * 0.05 + vec2(0.0, time * 0.01)).g; float a = texture2D(heat, q * vec2(0.24, 0.16) + vec2(slow * 0.2, time * 0.028)).g; float b = texture2D(heat, q * vec2(0.55, 0.38) + vec2(0.3, time * 0.05)).r;
        float k = a * 0.68 + b * 0.32; vec3 c = mix(crust, glow, smoothstep(0.22, 0.52, k)); c = mix(c, core, smoothstep(0.55, 0.85, k)) * 1.35;
        // the pane above it: a cool edge where one looks along it
        c = mix(c, vec3(0.75, 0.70, 0.85), pow(1.0 - e.y, 5.0) * 0.4); gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  for (const c of CHANNELS) { const m = new THREE.Mesh(new THREE.PlaneGeometry(c.x1 - c.x0, HALL.h).rotateX(-Math.PI / 2), flow); m.position.set((c.x0 + c.x1) / 2, -0.012, HALL.h / 2); group.add(m); }

  /* ---- fire in the bowls, embers in the air */
  const flames = createFlames(FIRES.flatMap((f) => [{ x: f.x, y: 0.9, z: f.z, wide: 0.42, tall: 1.05 }, { x: f.x + 0.1, y: 0.92, z: f.z + 0.08, wide: 0.28, tall: 0.7 }]), lava.glow, lava.core);
  const embers = createMotes(quality.detail < 1 ? 40 : 90, [0.4, 0, 0.4, HALL.w - 0.4, 4.6, HALL.h - 0.4], { color: lava.glow, size: 0.026, rise: 0.35, power: 1.6 });
  group.add(flames.mesh, embers.mesh);

  /* ---- the egg */
  const egg = createEgg(shell, lava.glow, quality.detail);
  egg.position.set(NEST.x, 1.2, NEST.z);
  egg.scale.setScalar(0.56);
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { tone: { value: new THREE.Color(shell.glow) }, k: { value: 1 } },
    vertexShader: 'varying vec2 u; void main() { u = uv * 2.0 - 1.0; vec4 v = viewMatrix * modelMatrix * vec4(0.0, 0.0, 0.0, 1.0); v.xy += position.xy * 4.2; gl_Position = projectionMatrix * v; }',
    fragmentShader: 'uniform vec3 tone; uniform float k; varying vec2 u; void main() { float d = max(0.0, 1.0 - length(u)); gl_FragColor = vec4(tone * d * d * 0.42 * k, 1.0); }',
  }));
  halo.position.copy(egg.position);
  halo.renderOrder = 6;
  group.add(egg, halo);

  /* ---- its mother, out in the crater */
  const beast = createDragon({ root, picture, dye }, pick(DRAGONS, options.dragon), quality.detail);
  beast.root.scale.setScalar(0.62);
  group.add(beast.root);
  const mid = (WINDOW.from + WINDOW.to) / 2;

  /* ---- the gate to the glass bridge */
  const lamp = readyLamp('#FF7A2A');
  const bars = new THREE.BoxGeometry(0.05, 2.5, 0.03);
  for (const x of [DOOR.from + 0.06, DOOR.to - 0.06]) { const m = new THREE.Mesh(bars, lamp.material); m.position.set(x, 1.55, HALL.h - 0.14); group.add(m); }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(DOOR.to - DOOR.from - 0.1, 0.05, 0.03), lamp.material);
  lintel.position.set((DOOR.from + DOOR.to) / 2, 2.96, HALL.h - 0.14);
  group.add(lintel);

  const pose = { ...REST_POSE };
  const room = await loadRoom(FILES, quality, { mood: '#FFFFFF', polish: 0.2 }, {
    update(dt, now) {
      const { time } = now;
      lamp.update(dt, now); flames.update(time); embers.update(time);
      flow.uniforms.time!.value = time;
      egg.material.uniforms.time!.value = time;
      egg.rotation.y = Math.sin(time * 0.4) * 0.25;
      // now and then something moves in there
      const stir = Math.max(0, Math.sin(time * 0.62) - 0.86) / 0.14;
      egg.rotation.z = Math.sin(time * 21) * 0.035 * stir;
      egg.material.uniforms.flash!.value = stir * 0.6;
      halo.material.uniforms.k!.value = 0.85 + 0.15 * Math.sin(time * 1.8) + stir * 0.6;
      // a wide circle: along the window, away over the lake and back
      const a = time * 0.34 + 0.4;
      const [x, z] = [mid + Math.sin(a) * 6.8, -6.1 + Math.cos(a) * 2.3];
      beast.root.position.set(x, 2.35 + Math.sin(a * 2 + 0.6) * 0.55, z);
      beast.root.rotation.set(-0.04, Math.atan2(Math.cos(a) * 6.8, -Math.sin(a) * 2.3), -0.22, 'YXZ'); // i18n-ignore: order of the axes
      pose.beat = 0.95; pose.turn = Math.cos(a) > 0.4 ? -0.55 : 0; pose.jaw = Math.max(0, Math.sin(a * 3)) * 0.35;
      beast.update(now.motion ? dt : 0, pose);
    },
    lighten() { embers.mesh.visible = false; },
    dispose() { beast.dispose(); for (const t of [picture, dye, heat]) t.dispose(); },
  });
  room.group.add(group);
  return room;
}

export const dragonLobby: LobbyHall = { plan: PLAN, kit: dragonKit, build: buildHall, colors: SEAT_COLORS, looks: ['dragon', 'lava', 'egg'], air: { sky: '#FFE6D2', ground: '#8A4A3C', key: '#FFE8D0', power: 1.05 } };
