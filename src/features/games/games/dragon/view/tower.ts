import * as THREE from 'three';

import { NEST, floorOf, EYRIE, isLanding, nestEdge, rowZ } from '../engine/course';
import { PENDULUM, swing } from '../engine/clock';
import { HZ } from '../engine/drakes';
import { GLASSES, OWLS, pick } from '../skins';

import { bakedMaterial, createMotes, loadPart } from './bake';
import type { Guard } from './beast';
import { STEAM, createFire } from './fire';
import { createFlight } from './flight';
import { createOwl } from './owl';
import type { Place, PlaceStyle } from './place';
import { createTiles, rowPlace } from './tiles';
import { ROUND, wayOf } from './way';

const AXLE = 2.95;
/** The pendulum hangs so high above the gears it swings over, and its weight is so high over them. */
const [HANG, OVER] = [14, 0.95];
/** Windows of the tower, in degrees round its middle (`worlds/clock.py`). */
const WINDOWS = [-17, 28, 73, 118, 163, 208, 253, 298];

/** Saat Kulesi: round a shaft of brick, gears climb to the bell. The tower was lit in Blender; gears, pendulums, bell and owl move. */
export async function buildTower(rows: number, style: PlaceStyle, heat: THREE.Texture, quality: { detail: number }): Promise<Place> {
  const few = quality.detail < 1;
  const [near, far, guard] = await Promise.all([loadPart('dragonclock', 'near', few), loadPart('dragonclock', 'far', few), loadPart('dragonclock', 'guard')]);
  const group = new THREE.Group();
  const way = wayOf('clock', rows);
  const time = { value: 0 };
  const air = new THREE.Color('#2A2230');
  const flash = { value: new THREE.Color(0, 0, 0) };
  const edge = nestEdge(rows);
  const high = floorOf(EYRIE, rows, 'clock');
  const mat = bakedMaterial(near.picture, { color: air, from: 14, to: 80, most: 0.3 }, flash, 1.5);
  const start = new THREE.Mesh(near.shape('start'), mat);
  const top = new THREE.Group();
  top.add(new THREE.Mesh(near.shape('nest'), mat));
  const bell = new THREE.Mesh(near.shape('bell'), mat);
  bell.position.set(0, AXLE, -NEST.eggZ);
  top.add(bell);
  way.point(top.position.set(0, high, edge));
  top.rotation.y = way.turn(edge);
  const tower = new THREE.Mesh(far.shape('tower'), bakedMaterial(far.picture, { color: air, from: 6, to: 60, most: 0.5 }, flash, 1.65));
  group.add(start, top, tower);

  const hung = PENDULUM.rows.filter((r) => r < rows);
  const weights = new THREE.InstancedMesh(near.shape('pendulum'), bakedMaterial(near.picture, { color: air, from: 24, to: 80, most: 0.3 }, flash, 1.5, { instanced: true }), hung.length);
  weights.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  weights.frustumCulled = false;
  group.add(weights);

  /* ------------------------------------------------ light that falls through the windows, and the dust in it */
  const shafts = new THREE.Mesh(shaft(), new THREE.ShaderMaterial({
    uniforms: { time, heat: { value: heat } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* i18n-ignore: shader code */ 'uniform sampler2D heat; uniform float time; varying vec2 u; void main() { float a = texture2D(heat, vec2(u.x * 0.2 + floor(u.y), u.y * 0.12 - time * 0.01)).g; float k = pow(max(0.0, 1.0 - abs(u.x * 2.0 - 1.0)), 1.3) * (1.0 - fract(u.y)) * (0.35 + a); gl_FragColor = vec4(vec3(0.34, 0.46, 0.78) * k * 0.20, 1.0); }',
  }));
  shafts.renderOrder = 5; shafts.frustumCulled = false;
  const dust = createMotes(few ? 40 : 110, [-ROUND, -5, 0, 34, 20, 34], { color: '#FFD9A0', size: 0.045, rise: 0.012, sway: 0.7, blink: 0.7 }, time);
  group.add(shafts, dust);

  const look = pick(GLASSES, style.glass);
  const bridge = createTiles('clock', { tile: near.shape('tile'), landing: near.shape('landing') }, near.picture, heat, rows, way, look, air, flash, 1.35, style.motion);
  group.add(bridge.group);
  const guards: Guard[] = [0, 1].map((i) => {
    const body = createOwl(guard, pick(OWLS, i === 0 ? style.owl : style.owl === 'silver' ? 'brass' : 'silver'), air);
    const steam = createFire(heat, quality, STEAM, way.glsl);
    group.add(body.root, steam.group);
    const flight = createFlight(body, steam, i, rows, way, { size: 1.05, tail: false });
    return { at: flight.at, update: (dt, t, d, wide) => flight.update(dt, t, d, wide) * 0.5, soon: flight.soon };
  });
  const o = new THREE.Object3D();
  let ringing = 0;
  let rung = 0;
  let k = 0;
  let known = -1;
  for (const m of [start, top, tower, shafts, dust]) { m.updateMatrix(); m.matrixAutoUpdate = false; }
  return {
    way, sky: '#120E18', exposure: 1.2,
    lamps: { above: '#FFE2BE', below: '#4A3A5A', soft: 2.1, key: '#FFE6C0', bright: 2.0, from: [-6, 9, 5], rim: '#86A8FF', edge: 1.3 },
    group, bridge, guards, deep: -9, splash: '#FFC46A', line: '#9AD8FF',
    update(dt, t, f, v) {
      time.value = t;
      flash.value.setRGB(f * 0.3, f * 0.32, f * 0.4);
      // the steps of the game come fifteen times a second; the pendulum goes on between them
      if (v && v.k !== known) { k = Math.abs(k - v.k) > 6 ? v.k : Math.max(v.k, Math.min(k, v.k + 3)); known = v.k; } else k += dt * HZ;
      if (v) bridge.spin(v.spin);
      hung.forEach((row, i) => {
        const [x] = swing(k, row);
        const level = floorOf(2 + row * 3, rows, 'clock');
        rowPlace(way, 0, level + OVER + HANG, row, o.position);
        o.rotation.set(0, way.turn(rowZ(row)), Math.asin(Math.max(-1, Math.min(1, x / HANG))), 'YXZ'); // i18n-ignore: order of the axes
        o.updateMatrix(); weights.setMatrixAt(i, o.matrix);
      });
      weights.instanceMatrix.needsUpdate = true;
      for (const e of v?.ev ?? []) if (e[1] === 'ring' && e[0] > rung) { rung = e[0]; ringing = 1; }
      if (ringing > 0) { ringing = Math.max(0, ringing - dt * 0.35); bell.rotation.x = Math.sin(t * 5.2) * ringing * 0.55; }
    },
    tint(f, out) { out.setRGB(1.04 + f * 0.1, 1.0 + f * 0.1, 0.94 + f * 0.16); },
    spare: [dust, shafts], dispose() { bridge.dispose(); for (const r of [0]) void r; void isLanding; },
  };
}
/** Three crossed sheets for every window, in one mesh. */
function shaft(): THREE.BufferGeometry {
  const [p, u, ix] = [[] as number[], [] as number[], [] as number[]];
  WINDOWS.forEach((q, n) => {
    const a = (q * Math.PI) / 180;
    const [cx, cz] = [Math.cos(a), Math.sin(a)];
    for (const [tilt, w] of [[0, 1.0], [0.6, 0.8]] as const) {
      const b = p.length / 3;
      const [sx, sz] = [-cz * Math.cos(tilt) + cx * Math.sin(tilt) * 0.3, cx * Math.cos(tilt) + cz * Math.sin(tilt) * 0.3];
      for (const [r, y, wide] of [[21.3, 1.2, 1], [7.5, -9.5, 2.6]] as const) for (const s of [-1, 1]) { p.push(-ROUND + cx * r + sx * s * w * wide, y + s * tilt * 0.8, cz * r + sz * s * w * wide); u.push((s + 1) / 2, n + (r < 10 ? 0.999 : 0)); }
      ix.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix);
  return g;
}
