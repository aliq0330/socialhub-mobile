import * as THREE from 'three';

import { loadModel, loadPicture, packed } from '../../../kit/stage/assets';
import { large } from '@/core/gl/halve';
import { spotTexture } from '../../../kit/stage/studio';
import { PLACE_IDS, worldAt } from '../engine/places';

import { SHINE as SHIP_SHINE } from './shine';
import { SHINE as POLAR_SHINE } from './shinePolar';
import { SHINE as SUBMARINE_SHINE } from './shineSubmarine';
import type { Sight } from './sight';

const PICTURES = [
  { model: packed('starship', 'ship.glb'), tiles: packed('starship', 'tiles.jpg'), light: packed('starship', 'light.jpg'), shine: SHIP_SHINE },
  { model: packed('starshippolar', 'place.glb'), tiles: packed('starshippolar', 'tiles.jpg'), light: packed('starshippolar', 'light.jpg'), shine: POLAR_SHINE },
  { model: packed('starshipsubmarine', 'place.glb'), tiles: packed('starshipsubmarine', 'tiles.jpg'), light: packed('starshipsubmarine', 'light.jpg'), shine: SUBMARINE_SHINE },
] as const;
/** The same screens everywhere. */
const SCREENS = packed('starship', 'screens.jpg');
/** What lives in each place: columns of fire or plasma (x, z, radius, height, from, two colours), an orb with rings, a wire globe, soft lights, the warm lights over the valves come from the plan. */
interface Live {
  core: { x: number; z: number; r: number; h: number; y: number; low: string; high: string } | null;
  orb: readonly [number, number] | null; globe: readonly [number, number, number] | null;
  lamps: readonly (readonly [x: number, y: number, z: number, size: number, tone: string])[];
  /** A pool people leave by. */
  pool: readonly [number, number, number] | null;
  engines: boolean;
}
const LIVE: readonly Live[] = [
  { core: { x: 4, z: 12, r: 0.62, h: 1.3, y: 1.13, low: '#0A6CFF', high: '#C8FFFF' }, orb: [29, 4.3], globe: [29.6, 1.45, 20.1], lamps: [[29, 1.1, 4.3, 2.0, '#6A1C54']], pool: null, engines: true },
  { core: { x: 4, z: 13, r: 0.5, h: 0.62, y: 0.72, low: '#FF3A08', high: '#FFD98A' }, orb: null, globe: null, lamps: [[31.5, 1.6, 20.3, 1.6, '#1C3E6E'], [12.4, 2.5, 12.6, 1.3, '#8A1208']], pool: null, engines: false },
  { core: { x: 32, z: 5, r: 0.05, h: 1.2, y: 1.2, low: '#1CFFB0', high: '#C8FFE8' }, orb: null, globe: [27, 1.45, 1.5], lamps: [[33, 0.5, 18.6, 3.2, '#0E5E6E']], pool: [33, 18.6, 1.28], engines: false },
];
/** The brightest value of the light picture, and how much brighter than its picture a colour may make a surface (`tools/games/starship/finish.py`). */
const RANGE = 3;
const TINT = 3;
const SIGNS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** What the ship shows of the state of things. */
export interface ShipState {
  /** Bits of the locked doors. */
  shut: number;
  /** 0..1: lights out, reactor melting, no gravity. */
  dark: number; alarm: number; drift: number;
  /** Which valves are held, as bits. */
  valves: number;
  /** Somebody stands in the scanner. */
  scan: boolean;
  /** Everything is in sight: the player flies as a ghost, watches, or sits at the table. */
  all: boolean;
}
export interface Ship {
  group: THREE.Group;
  /** The baked light of the floor under a place. */
  lightAt(x: number, z: number, out: THREE.Color): THREE.Color;
  /** Opens the walls that stand between the camera and this person (`null`: none does). */
  clear(who: THREE.Vector3 | null, eye: THREE.Vector3): void;
  update(dt: number, time: number, s: ShipState, sight: Sight, motion: boolean): void;
  /** The picture of the rooms and the light, for other things that look like the ship (the pod). */
  material: THREE.ShaderMaterial;
  lighten(): void;
  dispose(): void;
}
export interface ShipStyle { light: string; screens: string }

const FOG = /* i18n-ignore: shader code */ `
  uniform sampler2D sight; uniform vec3 frame; uniform float all; uniform float dark; uniform float alarm; uniform float time;
  float seen(vec3 w) { vec2 q = (w.xz - frame.xy) * frame.z; vec2 e = step(abs(q), vec2(0.49)); return max(all, texture2D(sight, q + 0.5).r * e.x * e.y); }
  float beat() { return 0.5 + 0.5 * sin(time * 5.2 + 1.2); }`;

/** The ship: one mesh for the floor, one for everything built, one for what glows. Its light was worked out in Blender; only the player's sight is new in every picture. */
export async function loadShip(quality: { reflections: boolean; detail: number }, place: number, style: ShipStyle): Promise<Ship> {
  const files = PICTURES[place] ?? PICTURES[0]!;
  const live = LIVE[place] ?? LIVE[0]!;
  const world = worldAt(place);
  const { table: TABLE, valves: VALVES, doors: DOORS } = world;
  const cold = PLACE_IDS[place] === 'polar';
  const [model, tiles, light, screens] = await Promise.all([loadModel(files.model), loadPicture(files.tiles), loadPicture(files.light), loadPicture(SCREENS)]);
  large(tiles);
  large(light);
  light.anisotropy = 1;
  const group = new THREE.Group();
  const shared = {
    sight: { value: null as THREE.Texture | null }, frame: { value: new THREE.Vector3() }, all: { value: 0 }, dark: { value: 0 }, alarm: { value: 0 }, time: { value: 0 },
    man: { value: new THREE.Vector4() }, eye: { value: new THREE.Vector3() },
    mood: { value: new THREE.Color(style.light) }, screenTone: { value: new THREE.Color(style.screens) },
  };
  const vertex = /* i18n-ignore: shader code */ `
    #ifndef USE_COLOR
    attribute vec3 color;
    #endif
    #ifndef USE_UV1
    attribute vec2 uv1;
    #endif
    varying vec2 u; varying vec2 l; varying vec3 c; varying vec3 w;
    void main() { u = uv; l = uv1; c = color * color * ${TINT.toFixed(1)}; vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`;
  const solid = (over: Partial<THREE.ShaderMaterialParameters> = {}, hull = false, opens = false) => new THREE.ShaderMaterial({
    uniforms: { ...shared, map: { value: tiles }, light: { value: light }, solid: { value: 1 } }, vertexShader: vertex, defines: { ...(hull ? { HULL: '' } : {}), ...(opens ? { OPENS: '' } : {}) }, // the hull's light is part of its colours
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform sampler2D map; uniform sampler2D light; uniform vec3 mood; uniform float solid;
      #ifdef OPENS
      uniform vec4 man; uniform vec3 eye;
      #endif
      varying vec2 u; varying vec2 l; varying vec3 c; varying vec3 w; ${FOG}
      void main() {
        #ifdef OPENS
        // a round window in whatever hides the player: a fine grid of holes, denser towards the middle, and never lower than the knee
        if (man.w > 0.01 && w.y > 0.34 && w.z > man.z + 0.3) {
          vec3 d = normalize(man.xyz - eye); vec3 q = w - eye; float k = dot(q, d); float off = length(q - d * k);
          vec2 g = mod(floor(gl_FragCoord.xy), 2.0);
          float grid = (g.x + g.y * 2.0 == 3.0 ? 1.0 : g.x + g.y * 2.0) * 0.25 + 0.2;
          if ((1.0 - smoothstep(0.55, 1.0, off)) * man.w * 0.9 > grid) discard;
        }
        #endif
        vec3 base = texture2D(map, u).rgb * c;
        #ifdef HULL
        vec3 lit = base * mood * 1.6;
        #else
        vec3 lit = base * texture2D(light, l).rgb * ${RANGE.toFixed(1)} * mood;
        // what is built stands in cool shade at the floor and in the lamps' warm light above; dark corners stay dark, pale walls do not burn out
        lit *= mix(vec3(1.0), mix(vec3(0.42, 0.52, 0.78), vec3(0.98, 0.9, 0.8), smoothstep(0.1, 1.7, w.y)), step(0.03, w.y));
        float glare = dot(lit, vec3(0.3, 0.55, 0.15));
        lit *= (0.32 + glare) / (0.5 + glare * 1.12) * 1.12;
        #endif
        float v = seen(w);
        lit *= mix(vec3(1.0), vec3(1.9, 0.42, 0.36) * (0.45 + 0.75 * beat()), alarm * 0.8);
        float grey = dot(lit, vec3(0.3, 0.55, 0.15));
        vec3 dim = mix(vec3(grey), lit, 0.35) * vec3(0.15, 0.2, 0.33) * (1.0 - dark * 0.72) + base * vec3(0.004, 0.007, 0.016);
        vec3 col = mix(dim, lit * (1.0 - dark * 0.25), v);
        gl_FragColor = vec4(col, solid);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    ...over,
  });
  const glow = new THREE.ShaderMaterial({
    uniforms: { ...shared, map: { value: screens } }, vertexShader: vertex,
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform sampler2D map; uniform vec3 screenTone; varying vec2 u; varying vec3 c; varying vec3 w; ${FOG}
      void main() {
        vec3 p = texture2D(map, u).rgb * c;
        // the last field is plain white: lines of light; everything else is a screen
        float screen = step(u.y, 0.75) + step(u.x, 0.75) > 0.5 ? 1.0 : 0.0;
        float roll = 0.94 + 0.06 * sin(w.y * 90.0 - time * 7.0);
        p *= mix(vec3(1.5), screenTone * 1.35 * roll, screen);
        p *= mix(1.0, 0.16, dark);
        p = mix(p, dot(p, vec3(0.4)) * vec3(1.6, 0.12, 0.08) * (0.25 + beat()), alarm * (1.0 - screen) * 0.92);
        float v = seen(w);
        gl_FragColor = vec4(p * mix(0.26, 1.0, v), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const wall = solid({}, false, true);
  const floor = solid();
  const plants = solid({ side: THREE.DoubleSide });
  const roof = solid({}, true);
  const parts = new Map<string, THREE.Mesh>();
  model.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { parts.set(m.name, m); m.matrixAutoUpdate = false; m.frustumCulled = false; m.material = m.name === 'floor' ? floor : m.name === 'glow' ? glow : m.name === 'plants' ? plants : m.name === 'roof' ? roof : wall; } });
  group.add(model);

  // polished floors: walls and lights once more, upside down, seen faintly through the plates
  const mirror = new THREE.Group();
  // snow and planks are no mirror
  if (quality.reflections && !cold) {
    mirror.scale.y = -1;
    const under = solid({ side: THREE.BackSide });
    const shine = glow.clone();
    shine.uniforms = glow.uniforms;
    shine.side = THREE.BackSide;
    for (const [name, mat] of [['solid', under], ['glow', shine]] as const) { const m = new THREE.Mesh(parts.get(name)!.geometry, mat); m.frustumCulled = false; m.renderOrder = -3; mirror.add(m); }
    group.add(mirror);
    floor.transparent = true;
    floor.uniforms.solid!.value = 0.84;
    parts.get('floor')!.renderOrder = -2;
  }

  /* ------------------------------------------------ doors: they rise out of the floor */
  const doorMat = new THREE.ShaderMaterial({
    uniforms: { ...shared, map: { value: tiles } },
    vertexShader: 'varying vec2 u; varying vec3 w; varying float n; void main() { u = uv; vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; n = abs((modelMatrix * vec4(normal, 0.0)).y); gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: /* i18n-ignore: shader code */ `uniform sampler2D map; varying vec2 u; varying vec3 w; varying float n; ${FOG}
      void main() { vec3 p = texture2D(map, u).rgb * mix(vec3(0.95, 0.6, 0.5), vec3(1.5, 0.5, 0.35), n); float v = seen(w); gl_FragColor = vec4(p * mix(0.2, 1.15, v) * (1.0 - dark * 0.5), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  // field 13 of the 4 x 4 fields
  const leafGeo = new THREE.BoxGeometry(1, 1.25, 0.14);
  { const uv = leafGeo.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i += 1) uv.setXY(i, (1 + 0.02 + uv.getX(i) * 0.96) / 4, (3 + 0.98 - uv.getY(i) * 0.96) / 4); }
  const doors = DOORS.map((d) => {
    const g = new THREE.Group();
    const wide = d.to - d.from;
    for (const s of [-1, 1]) { const m = new THREE.Mesh(leafGeo, doorMat); m.scale.x = (wide - 0.3) / 2; m.position.set((s * (wide - 0.3)) / 4, 0.625, 0); if (s > 0) m.rotation.y = Math.PI; g.add(m); }
    if (d.across) g.position.set((d.from + d.to) / 2, -1.4, d.at); else { g.position.set(d.at, -1.4, (d.from + d.to) / 2); g.rotation.y = Math.PI / 2; }
    g.visible = false;
    group.add(g);
    return { g, up: 0 };
  });

  /* ------------------------------------------------ living light: reactor, shield, hologram, scanner, engines */
  const noise = 'float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); } float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }';
  const plasma = new THREE.ShaderMaterial({
    uniforms: { ...shared, low: { value: new THREE.Color('#0A6CFF') }, high: { value: new THREE.Color('#C8FFFF') } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 u; varying vec3 w; varying float rim; void main() { u = uv; vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; vec3 e = normalize(cameraPosition - w); rim = abs(dot(e, normalize(mat3(modelMatrix) * normal))); gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: /* i18n-ignore: shader code */ `uniform vec3 low; uniform vec3 high; varying vec2 u; varying vec3 w; varying float rim; ${FOG} ${noise}
      void main() {
        float s = 1.0 + alarm * 2.0;
        float a = n2(vec2(u.x * 14.0 + sin(u.y * 6.0 + time * 1.4 * s), u.y * 5.0 - time * 1.7 * s)); float b = n2(vec2(u.x * 26.0 - time * 0.8, u.y * 9.0 - time * 3.1 * s));
        float f = pow(a * 0.65 + b * 0.35, 2.2) * 2.6 * (0.35 + rim);
        vec3 col = mix(mix(low, vec3(1.0, 0.16, 0.05), alarm), mix(high, vec3(1.0, 0.85, 0.4), alarm), clamp(f, 0.0, 1.0)) * (0.35 + f);
        gl_FragColor = vec4(col * mix(0.22, 1.0, seen(w)), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const moving: THREE.Mesh[] = [];
  const fuel = live.core;
  if (fuel) for (const [r, sides] of [[fuel.r, 28], [fuel.r * 0.48, 16]] as const) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, fuel.h, sides, 1, true), plasma); m.position.set(fuel.x, fuel.y, fuel.z); moving.push(m); }
  const holo = (color: string, wire: boolean) => new THREE.ShaderMaterial({
    uniforms: { ...shared, tone: { value: new THREE.Color(color) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, wireframe: wire,
    vertexShader: 'varying vec3 w; varying float rim; void main() { vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; vec3 e = normalize(cameraPosition - w); rim = 1.0 - abs(dot(e, normalize(mat3(modelMatrix) * normal))); gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: /* i18n-ignore: shader code */ `uniform vec3 tone; varying vec3 w; varying float rim; ${FOG} void main() { float k = ${wire ? '0.5' : 'pow(rim, 1.8) * 0.9 + 0.06'} + 0.12 * sin(w.y * 60.0 - time * 5.0); gl_FragColor = vec4(tone * max(0.0, k) * mix(0.16, 1.0, seen(w)) * (1.0 - dark * 0.8), 1.0);
      #include <colorspace_fragment>
    }`,
  });
  const orbAt = live.orb;
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.34, 24, 16), holo('#FF5AC8', false));
  orb.position.set(orbAt?.[0] ?? 0, 1.12, orbAt?.[1] ?? 0);
  const halo = [0, 1].map((i) => { const m = new THREE.Mesh(new THREE.TorusGeometry(0.52 + i * 0.12, 0.018, 6, 40), holo(i ? '#8A6CFF' : '#FF8ADA', false)); m.position.copy(orb.position); return m; });
  const globe = new THREE.Mesh(new THREE.IcosahedronGeometry(0.44, 2), holo('#FFD04A', true));
  globe.position.set(...(live.globe ?? [0, 0, 0]));
  const sweep = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.5, 32, 1, true), holo('#4CFFD8', false));
  const scan = world.jobs.find((j) => j.kind === 'scan');
  sweep.position.set(scan?.x ?? 0, 0.4, (scan?.z ?? 0) + (place === 0 ? 0.3 : 0));
  sweep.visible = false;
  // the pool the divers leave by: it moves and shines
  const pool = live.pool ? new THREE.Mesh(new THREE.CircleGeometry(live.pool[2], 40).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { ...shared }, vertexShader: 'varying vec3 w; void main() { vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: /* i18n-ignore: shader code */ `varying vec3 w; ${FOG} ${noise} void main() { vec2 q = w.xz * 2.6; float a = n2(q + time * 0.5); float b = n2(q * 1.6 - time * 0.4); float line = smoothstep(0.09, 0.0, abs(a - b)); vec3 c = mix(vec3(0.005, 0.09, 0.14), vec3(0.03, 0.42, 0.5), a) + vec3(0.45, 0.95, 1.0) * line * 0.6; gl_FragColor = vec4(c * mix(0.22, 1.0, seen(w)) * (1.0 - dark * 0.7), 1.0);
      #include <colorspace_fragment>
    }`,
  })) : null;
  if (pool && live.pool) { pool.position.set(live.pool[0], 0.2, live.pool[1]); pool.matrixAutoUpdate = true; group.add(pool); }
  if (orbAt) moving.push(orb, ...halo);
  if (live.globe) moving.push(globe);
  for (const m of [...moving, sweep]) { m.renderOrder = 4; m.matrixAutoUpdate = true; group.add(m); }

  const spot = spotTexture(64, 1.7);
  const lamp = (x: number, y: number, z: number, size: number, tone: string) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: spot, color: tone, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.position.set(x, y, z); m.scale.setScalar(size); m.renderOrder = 5; m.rotation.x = -1; group.add(m); return m; };
  const big = place === 0 ? '#1C6E9C' : place === 1 ? '#9C3E10' : '#0E6E56';
  const main = fuel ? lamp(fuel.x, 1.2, fuel.z, place === 2 ? 1.6 : 4.4, big) : null;
  lamp(TABLE.x, 1.0, TABLE.z, 0.9, '#8A1710');
  const rest = live.lamps.map((l) => ({ m: lamp(...l), tone: l[4] }));
  const hot = VALVES.map((v) => lamp(v.x + 0.5, 0.8, v.z, 1.9, '#FF3A1C'));
  // each engine: a cone of fire behind the hull
  const fire = new THREE.ShaderMaterial({
    uniforms: { ...shared, power: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* i18n-ignore: shader code */ `varying vec2 u; uniform float time; uniform float power; ${noise} void main() { float k = u.y; float f = pow(k, 1.6) * (0.6 + 0.6 * n2(vec2(u.x * 12.0, k * 5.0 + time * 9.0))); gl_FragColor = vec4(mix(vec3(0.05, 0.25, 1.0), vec3(0.75, 0.97, 1.0), k * k) * f * power, 1.0);
      #include <colorspace_fragment>
    }`,
  });
  const flames = (live.engines ? [9, 12, 15] : []).map((z) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.08, 4.2, 18, 6, true), fire); m.rotation.z = -Math.PI / 2; m.position.set(-3.7, 0.55, z); m.renderOrder = 5; m.frustumCulled = false; group.add(m); return m; });

  const tone = new THREE.Color();
  const num = (s: string): number => (SIGNS.indexOf(s) / 61) * RANGE;
  const cell = (x: number, z: number, k: number): number => { const [i, j] = [Math.max(0, Math.min(world.w - 1, x)), Math.max(0, Math.min(world.h - 1, z))]; return num(files.shine[j]![i * 3 + k]!); };
  return {
    group,
    material: wall,
    lightAt(x, z, out) {
      const [fx, fz] = [x - 0.5, z - 0.5];
      const [ix, iz] = [Math.floor(fx), Math.floor(fz)];
      const [tx, tz] = [fx - ix, fz - iz];
      const v = [0, 0, 0];
      for (let k = 0; k < 3; k += 1) v[k] = (cell(ix, iz, k) * (1 - tx) + cell(ix + 1, iz, k) * tx) * (1 - tz) + (cell(ix, iz + 1, k) * (1 - tx) + cell(ix + 1, iz + 1, k) * tx) * tz;
      return out.setRGB(v[0]!, v[1]!, v[2]!);
    },
    clear(who, eye) {
      const m = shared.man.value;
      if (who) { m.x = who.x; m.y = who.y; m.z = who.z; }
      m.w = who ? 1 : 0;
      shared.eye.value.copy(eye);
    },
    update(dt, time, s, sight, motion) {
      shared.sight.value = sight.texture;
      shared.frame.value.copy(sight.frame);
      shared.time.value = motion ? time : 0;
      const go = (u: { value: number }, to: number, speed: number) => { u.value += (to - u.value) * Math.min(1, dt * speed); };
      go(shared.all, s.all ? 1 : 0, 3.5);
      go(shared.dark, s.dark, 5);
      go(shared.alarm, s.alarm, 4);
      doors.forEach((d, i) => {
        const want = s.shut & (1 << i) ? 1 : 0;
        d.up += (want - d.up) * Math.min(1, dt * 13);
        d.g.visible = d.up > 0.02;
        d.g.position.y = -1.3 * (1 - d.up);
      });
      const t = motion ? time : 0;
      halo.forEach((m, i) => { m.rotation.set(t * (0.9 + i * 0.4), t * (0.6 - i), i); });
      orb.scale.setScalar(1 + Math.sin(t * 3) * 0.05);
      globe.rotation.y = t * 0.6;
      sweep.visible = s.scan;
      sweep.position.y = 0.3 + (0.5 - 0.5 * Math.cos(t * 3)) * 1.5;
      const [red, dim] = [shared.alarm.value, 1 - shared.dark.value * 0.8];
      const flick = 1 + Math.sin(t * 13) * 0.04;
      if (main) (main.material as THREE.MeshBasicMaterial).color.set(big).lerp(tone.set('#FF2208'), red).multiplyScalar(flick * 0.75);
      for (const l of rest) (l.m.material as THREE.MeshBasicMaterial).color.set(l.tone).multiplyScalar(dim * (cold && l.tone === '#8A1208' ? Math.max(0, Math.sin(t * 2.4)) ** 6 * 2 : 1));
      hot.forEach((m, i) => { m.visible = red > 0.05; (m.material as THREE.MeshBasicMaterial).color.set(s.valves & (1 << i) ? '#2AD0FF' : '#FF3A1C').multiplyScalar(red * (0.55 + 0.45 * Math.sin(t * 8))); });
      fire.uniforms.power!.value = 1 - s.drift * 0.85;
      flames.forEach((m, i) => { m.scale.y = 1 + Math.sin(t * 17 + i * 2) * 0.05; });
    },
    lighten() { mirror.visible = false; floor.transparent = false; floor.uniforms.solid!.value = 1; },
    dispose() { for (const t of [tiles, light, screens, spot]) t.dispose(); },
  };
}
