import * as THREE from 'three';

import { GAME_PACKS, packedBytes } from '@/core/packs';

import { loadModel, loadPicture, packed } from '../../../kit/stage/assets';
import { thinIndex } from '../../../kit/stage/thin';
import { CANNON, HZ, PULSE, WARN, breaks, isleAt, ringAt, sweepAt, type Field, type Place } from '../engine/isles';
import { ARENAS, type MapId, type ModeId } from '../engine/maps';
import { REACH } from '../engine/sim';
import { TEAMS, type SkyLook } from '../skins';

import { createExtras, driftWay } from './extras';
import { createGreen } from './green';
import { SUN, airOf, createSky, createSpace, type Air } from './sky';
import { FILES, WORLDS, skyFor } from './worlds';

/** Whoever throws a round shadow: place of the feet, team (-1 = nobody). */
export interface Foot { x: number; y: number; z: number; team: number; mine: boolean }
export interface Arena {
  group: THREE.Group; air: Air; look: SkyLook;
  /** Where every isle is now, between two steps as well. */
  place: readonly Place[];
  /** The light at a place of the arena, for people. */
  lightAt(x: number, y: number, z: number, out: THREE.Color): THREE.Color;
  /** `hold`: who holds the ring of the king's balloon (0, 1, 2 = both, -1 = nobody), null = there is none. */
  update(dt: number, s: { c: number; seed: number; field: Field; windX: number; windZ: number; feet: readonly (Foot | null)[]; motion: boolean; hold: number | null; eye: THREE.Vector3; /** The match is over: nothing sweeps past the winners any more. */ party?: boolean }): void;
  lighten(): void; dispose(): void;
}
const SEATS = 8;
const NONE = 1e6;

/**
 * An arena of Balon Savaşı (`tools/games/balloons/`): colours in the corners, light of the sun and of the sky baked apart, so that every hour is the same
 * file. What belongs to one world alone (water, plants, planets, ropes) is in `green.ts`, `sky.ts` and `extras.ts`; `worlds.ts` says which is which.
 */
export async function loadArena(quality: { detail: number }, map: MapId, mode: ModeId, chosen: SkyLook): Promise<Arena> {
  const world = WORLDS[map];
  const { isles: ISLES, stones: STONES, sweeper, zone } = ARENAS[map];
  const green = map === 'isles';
  const [model, detail, light, leaves, clouds, bytes] = await Promise.all([
    loadModel(FILES[map][0]), loadPicture(FILES[map][1], { color: false, repeat: 1 }), loadPicture(FILES[map][2], { color: false }),
    green ? loadPicture(packed('balloons', 'leaves.jpg'), { color: false }) : null, world.below === 'space' ? null : loadPicture(packed('balloons', 'sky.jpg'), { color: false }), green ? packedBytes(GAME_PACKS.balloons, 'plants.bin') : null,
  ]);
  light.anisotropy = 1;
  const look = skyFor(map, chosen);
  const air = airOf(look, world.fog);
  const group = new THREE.Group();
  const sky = world.below === 'space' ? createSpace(air, detail, quality.detail) : createSky(air, world.below, clouds!, detail, quality.detail);
  group.add(sky.group);
  const feet = Array.from({ length: SEATS }, () => new THREE.Vector4(0, -99, 0, 0));
  const tones = Array.from({ length: SEATS }, () => new THREE.Vector4(1, 1, 1, 0));
  const [ring, pulse] = [{ value: new THREE.Vector4(NONE, 1, 1, 1) }, { value: new THREE.Vector2() }];
  const shots = [0, 1].map(() => new THREE.Vector4(0, 0, 0, -1));
  const shared = { ...air, uDetail: { value: detail }, uLight: { value: light }, uFeet: { value: feet }, uTones: { value: tones }, uRing: ring, uPulse: pulse, uShots: { value: shots }, uWay: { value: SUN }, uGrain: { value: new THREE.Vector3(...world.grain) }, uGloss: { value: world.gloss } };
  // the files of the newer arenas are packed in whole numbers (`tools/games/balloons/kit.py`, write)
  let whole = false;
  model.traverse((o) => { const g = (o as THREE.Mesh).geometry; if (g?.attributes.position && !(((g.attributes.position as THREE.InterleavedBufferAttribute).array) instanceof Float32Array)) whole = true; });
  const always = { ...(whole ? { PACKED: '1' } : {}), ...(world.gloss ? { GLOSS: '1' } : {}) };
  const vertexShader = /* i18n-ignore: shader code */ `attribute vec2 uv1; attribute vec4 tint; varying vec2 vUv; varying vec2 vL; varying vec4 vC; varying vec3 w;
    #ifdef GLOSS
    varying vec3 vN;
    #endif
    void main() { vUv = uv; vL = uv1; vC = tint;
      #ifdef PACKED
      vUv /= 1024.0; vL /= 4096.0; vC.rgb *= vC.rgb;
      #endif
      #ifdef GLOSS
      vN = mat3(modelMatrix) * normal;
      #endif
      vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`;
  const fragmentShader = /* i18n-ignore: shader code */ `uniform sampler2D uDetail; uniform sampler2D uLight; uniform vec3 uSun, uSky, uShade, uLit, uHaze, uGrain, uTop, uFoot, uWay; uniform float uTime, uWarn, uFog, uGloss; uniform vec4 uFeet[${SEATS}]; uniform vec4 uTones[${SEATS}]; uniform vec4 uRing; uniform vec2 uPulse; uniform vec4 uShots[2];
    varying vec2 vUv; varying vec2 vL; varying vec4 vC; varying vec3 w;
    #ifdef GLOSS
    varying vec3 vN;
    #endif
    void main() {
      // a tree or a post between the eye and the player dissolves
      if (vL.x > 1.5 && fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) > smoothstep(2.4, 4.8, distance(w, cameraPosition))) discard;
      vec3 fine = texture2D(uDetail, vUv).rgb; vec3 wide = texture2D(uDetail, vUv * 0.23).rgb;
      float k = vC.a;
      float grass = smoothstep(0.55, 0.95, k); float rock = smoothstep(0.42, 0.1, k);
      float d = 1.0 + (fine.b - 0.5) * uGrain.y * (1.0 - grass) * (1.0 - rock) + (fine.r - 0.46) * uGrain.x * grass + (wide.r - 0.46) * uGrain.x * 0.26 * grass + ((fine.g - 0.5) * uGrain.z + (wide.g - 0.5) * 0.8) * rock;
      // what shines by itself: lamps, windows, engines
      float glow = max(0.0, vL.x - 5.0) * step(4.5, vL.x);
      vec2 l = vL.x > 1.5 ? vec2(min(vL.x, 4.0) - 2.0, vL.y) : pow(texture2D(uLight, vL).rg, vec2(2.2)) * 1.25;
      // clouds pass before the sun
      #ifdef CLOUDS
      l.r *= mix(0.55, 1.0, smoothstep(0.36, 0.56, texture2D(uDetail, w.xz * 0.0055 + vec2(uTime * 0.004, uTime * 0.0025)).b));
      #endif
      vec3 col = vC.rgb * max(d, 0.2);
      vec3 lamp = uSun * l.r + uSky * l.g + vec3(0.05, 0.07, 0.03);
      float shade = 1.0; vec3 mark = vec3(0.0); float marked = 0.0;
      #ifdef FEET
      for (int i = 0; i < ${SEATS}; i++) {
        vec4 f = uFeet[i]; float up = f.y - w.y; if (up < -0.35 || up > 14.0) continue;
        float r = distance(w.xz, f.xz); float size = 0.5 + up * 0.06;
        shade *= 1.0 - (0.62 - up * 0.034) * smoothstep(size, size * 0.25, r);
        vec4 t = uTones[i]; float band = smoothstep(0.07 + up * 0.006, 0.0, abs(r - 0.72 - up * 0.03)); if (band * t.a > marked) { marked = band * t.a; mark = t.rgb; }
      }
      #endif
      col *= lamp * shade;
      #ifdef GLOSS
      vec3 n = normalize(vN); vec3 e = normalize(cameraPosition - w); if (dot(n, e) < 0.0) n = -n; vec3 q = reflect(-e, n); float shine = grass * uGloss;
      float rim = pow(1.0 - max(dot(n, e), 0.0), 3.0);
      col += (uSun * (pow(max(dot(q, uWay), 0.0), 38.0) * 0.42 * l.r) + mix(uFoot, uTop, smoothstep(-0.2, 0.8, q.y)) * (0.05 + rim * 0.5) * min(l.g, 1.0)) * shine * shade;
      #endif
      col = mix(col, vC.rgb * (0.4 + glow), step(0.001, glow));
      col = mix(col, mark * 1.3, marked);
      #ifdef FEET
      float mid = length(w.xz);
      #ifdef AIM
      // the ring of light: a bright line with a soft glow on its inner side; in Hayatta Kalma what lies outside is lost
      float in_ = uRing.x - mid; float line = smoothstep(0.16, 0.05, abs(in_));
      col = mix(col, uRing.yzw * 1.25, max(line, smoothstep(1.7, 0.0, in_) * step(0.0, in_) * (0.34 + 0.12 * sin(uTime * 3.0))) * step(-7.0, w.y));
      #ifdef STORM
      col = mix(col, col * vec3(0.62, 0.36, 0.78) + vec3(0.13, 0.02, 0.2), step(in_, 0.0) * 0.8);
      #endif
      #endif
      #ifdef PULSE
      // the core loads: light creeps out to where it will reach; then it goes off
      float to = ${PULSE.far.toFixed(1)}; float edge = smoothstep(0.14, 0.03, abs(mid - to)); float full = step(mid, to * uPulse.x) * step(0.001, uPulse.x);
      vec3 hot = mix(vec3(0.2, 0.9, 1.0), vec3(1.0, 0.35, 0.2), uPulse.x);
      col = mix(col, hot * 1.2, step(-0.4, w.y) * (edge * step(0.001, uPulse.x) + full * (0.16 + 0.2 * smoothstep(1.2, 0.0, to * uPulse.x - mid) + 0.12 * uPulse.x * sin(uTime * 22.0))));
      float wave = uPulse.y * 26.0; col += vec3(0.5, 0.95, 1.0) * smoothstep(1.6, 0.0, abs(mid - wave)) * step(0.001, uPulse.y) * (1.0 - uPulse.y);
      #endif
      #ifdef SHOTS
      for (int i = 0; i < 2; i++) { vec4 f = uShots[i]; if (f.w < 0.0 || abs(w.y - f.y) > 1.3) continue; float r = distance(w.xz, f.xz);
        float target = smoothstep(0.12, 0.03, abs(r - REACH)) + smoothstep(0.1, 0.02, abs(r - REACH * f.w)) + step(r, REACH) * (0.2 + 0.12 * sin(uTime * 16.0));
        col = mix(col, vec3(1.0, 0.16, 0.08), min(1.0, target)); }
      #endif
      #endif
      col = mix(col, vec3(1.0, 0.25, 0.1) * (0.6 + fine.g), uWarn * (0.35 + 0.3 * sin(uTime * 14.0)) * smoothstep(0.62, 0.36, fine.g + 0.1));
      #ifdef CLOUDS
      col = mix(col, mix(uShade, uLit, 0.7), smoothstep(-6.5, -15.5, w.y) * AIRY);
      #endif
      col = mix(col, uHaze, (1.0 - exp(-max(0.0, distance(w, cameraPosition) - 18.0) * uFog)) * (glow > 0.001 ? 0.4 : 1.0));
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;
  const own = { ...(mode === 'survival' ? { AIM: '1', STORM: '1' } : mode === 'king' ? { AIM: '1' } : {}), ...(ARENAS[map].pulse ? { PULSE: '1' } : {}), ...(ARENAS[map].cannons ? { SHOTS: '1', REACH: (REACH.blast * 0.9).toFixed(1) } : {}) };
  const material = (airy: boolean, marks: boolean) => new THREE.ShaderMaterial({ uniforms: { ...shared, uWarn: { value: 0 } }, vertexShader, fragmentShader, defines: { AIRY: airy ? '1.0' : '0.85', ...(world.below === 'clouds' ? { CLOUDS: '1' } : {}), ...always, ...(marks ? { FEET: '1', ...own } : {}) } });

  const parts: Partial<Record<string, THREE.Mesh>> = {};
  model.updateMatrixWorld(true);
  model.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) parts[m.name] = m; });
  const at = Array.from({ length: 16 }, () => new THREE.Vector3());
  const place: Place[] = ISLES.map((q) => ({ x: q.x, y: q.y, z: q.z, gone: false }));
  const wind = { value: new THREE.Vector3() };
  const got = (name: string): THREE.BufferGeometry => {
    const g = parts[name]!.geometry;
    // under its own name: three.js reads "color" itself
    if (g.attributes.color) { g.setAttribute('tint', g.attributes.color); g.deleteAttribute('color'); }
    g.computeBoundingSphere();
    return g;
  };
  const lands = ISLES.map((_, i) => { const m = new THREE.Mesh(got(`isle${i}`), material(true, true)); m.name = `isle${i}`; m.scale.copy(parts[m.name]!.scale); group.add(m); return m; }); // i18n-ignore: names in the model
  // Low: fewer triangles, and an isle far from the eye has fewer still. Colours that meet stay apart.
  const thinner = (g: THREE.BufferGeometry, cell: number, scale: number): THREE.BufferGeometry => { const c = (g.attributes.tint ?? g.attributes.color)!; const q = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) q.setAttribute(k, a); q.setIndex(new THREE.BufferAttribute(thinIndex(g.attributes.position as THREE.BufferAttribute, undefined, g.index!.array, cell / scale, (i) => ((c.getX(i) * 7) | 0) * 64 + ((c.getY(i) * 7) | 0) * 8 + ((c.getZ(i) * 7) | 0)), 1)); q.computeBoundingSphere(); return q; };
  const levels = quality.detail < 0.7 ? lands.map((m) => { const pair = [thinner(m.geometry, map === 'candy' ? 0.14 : 0.08, m.scale.x), thinner(m.geometry, 0.3, m.scale.x)] as const; m.geometry = pair[0]; return pair; }) : null;
  if (quality.detail < 0.7) { const g = parts.far!.geometry; g.setIndex(new THREE.BufferAttribute(thinIndex(g.attributes.position as THREE.BufferAttribute, undefined, g.index!.array, (map === 'candy' ? 1.1 : 0.6) / parts.far!.scale.x), 1)); }
  const far = new THREE.Mesh(got('far'), material(false, false)); far.name = 'far'; far.scale.copy(parts.far!.scale); group.add(far);
  /** Whole numbers back to metres and colours, for what is put together anew here. */
  const plain = (g: THREE.BufferGeometry, k: number) => { if (!whole) return g; const [p, c] = [g.attributes.position!, g.attributes.tint!]; const [a, b] = [[] as number[], [] as number[]]; for (let i = 0; i < p.count; i += 1) { a.push(p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); b.push(c.getX(i) ** 2, c.getY(i) ** 2, c.getZ(i) ** 2, c.getW(i)); } const q = new THREE.BufferGeometry(); q.setIndex(g.index); q.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); q.setAttribute('tint', new THREE.Float32BufferAttribute(b, 4)); return q; };
  // the lollipop with two arms, and what sails or flies by far away
  const lone = (name: string) => { const p = parts[name]; if (!p) return null; const g = got(name); const m = new THREE.Mesh(quality.detail < 0.7 ? thinner(g, name === 'turner' ? 0.12 : 0.3, p.scale.x) : g, material(false, false)); m.name = name; m.scale.copy(p.scale); group.add(m); return m; };
  const turner = sweeper ? lone('turner') : null; // i18n-ignore: name in the model
  const drifts = [0, 1, 2].flatMap((n) => lone(`drift${n}`) ?? []); // i18n-ignore: name in the model
  const plants = green ? createGreen({ group, air, look, detail: quality.detail, leaves: leaves!, bytes: bytes!, sails: plain(got('sails'), parts.sails!.scale.x), at, wind }) : null;
  const extras = createExtras({ group, air, detail: quality.detail, noise: detail, map });

  /* ------------------------------------------------ water */
  if (parts.water) { const water = new THREE.Mesh(got('water'), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...air, uDetail: { value: detail } }, defines: { ...always, ...(map === 'candy' ? { CHOCOLATE: '1' } : {}) },
    vertexShader: /* i18n-ignore: shader code */ 'attribute vec4 tint; varying vec3 k; varying vec3 w; void main() { k = tint.rgb;\n#ifdef PACKED\nk *= k;\n#endif\nvec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: /* i18n-ignore: shader code */ `uniform sampler2D uDetail; uniform vec3 uSun, uSky, uLit; uniform float uTime; varying vec3 k; varying vec3 w;
      void main() {
        float kind = floor(k.r * 4.0 + 0.5); float along = k.g * 16.0; float side = abs(k.b - 0.5) * 2.0;
        float fall = step(1.5, kind); float far = step(2.5, kind);
        vec2 q = kind < 0.5 ? w.xz * 0.9 : vec2(k.b * mix(0.5, 0.9, fall), along * mix(0.9, 0.35, fall));
        float speed = kind < 0.5 ? 0.05 : fall > 0.5 ? 0.55 : 0.3;
        float n = texture2D(uDetail, q - vec2(0.0, uTime * speed)).g; float m = texture2D(uDetail, q * 1.9 + vec2(uTime * 0.03, -uTime * speed * 1.4)).b;
        float foam = smoothstep(0.52, 0.72, n * 0.6 + m * 0.5) + fall * 0.35 + (kind > 0.5 ? smoothstep(0.72, 1.0, side) * 0.5 : 0.0);
        #ifdef CHOCOLATE
        vec3 col = mix(vec3(0.16, 0.05, 0.02), vec3(0.52, 0.24, 0.11), clamp(foam, 0.0, 1.0)) * (uSun * 0.32 + uSky * 0.55) + uSun * 0.2 * smoothstep(0.74, 0.9, foam);
        #else
        vec3 col = mix(vec3(0.03, 0.38, 0.62), vec3(0.85, 0.97, 1.0), clamp(foam, 0.0, 1.0)) * (uSun * 0.32 + uSky * 0.55);
        #endif
        float a = mix(0.8, 0.88, fall) * (kind > 0.5 ? smoothstep(1.0, 0.75, side) : 1.0) * smoothstep(mix(-13.0, -34.0, far), mix(-4.0, -8.0, far), w.y);
        // foam that comes and goes round an island in the sea
        if (kind > 3.5) { float lap = sin(uTime * 0.9 + n * 7.0 + along); col = vec3(0.95, 0.99, 1.0) * (uSun * 0.32 + uSky * 0.45); a = smoothstep(1.0, 0.1, abs(k.b * 2.0 - 0.8 - lap * 0.18)) * smoothstep(0.42, 0.62, n * 0.5 + m * 0.5) * 0.85; }
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  water.scale.copy(parts.water.scale); water.renderOrder = 6; group.add(water); }

  /* ------------------------------------------------ rising air */
  const rise = new THREE.Color(world.draft);
  const drafts = ARENAS[map].drafts.map((d) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(d.r * 1.05, d.r * 0.8, d.top + 10, 28, 1, true).translate(0, (d.top - 10) / 2, 0), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...air, uDetail: { value: detail }, uTone: { value: rise } },
      vertexShader: /* i18n-ignore: shader code */ 'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* i18n-ignore: shader code */ `uniform sampler2D uDetail; uniform float uTime; uniform vec3 uTone; varying vec2 u;
        float band(float turns, float rise, float speed, float w) { float f = abs(fract(u.x * turns + u.y * rise - uTime * speed) - 0.5) * 2.0; return smoothstep(w, 0.0, 1.0 - f); }
        void main() { float n = texture2D(uDetail, vec2(u.x * 2.0 + u.y * 1.4, u.y * 0.3 - uTime * 0.16)).b;
          float a = band(2.0, 3.2, 0.42, 0.16) * 0.55 * smoothstep(0.3, 0.6, n) + band(3.0, 2.1, 0.55, 0.07) * 0.4 + 0.07;
          a *= smoothstep(0.0, 0.35, u.y) * smoothstep(1.0, 0.6, u.y); gl_FragColor = vec4(uTone * a * 0.62, 1.0); }`,
    }));
    m.position.set(d.x, 0, d.z); m.renderOrder = 7; group.add(m);
    return m;
  });

  /* ------------------------------------------------ gusts: long white strokes along the wind */
  const strokes = quality.detail < 0.7 ? 10 : 26;
  const gust = { value: 0 };
  const way = { value: new THREE.Vector3(1, 0, 0) };
  const streak = new THREE.InstancedBufferGeometry(); streak.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); streak.setIndex([0, 1, 2, 0, 2, 3]);
  streak.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: strokes * 3 }, (_, i) => (i * 0.7548776662 + Math.floor(i / 3) * 0.2137) % 1), 3)); streak.instanceCount = strokes;
  const gusts = new THREE.Mesh(streak, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uTime: air.uTime, uPower: gust, uWay: way }, side: THREE.DoubleSide,
    vertexShader: /* i18n-ignore: shader code */ `attribute vec3 seed; uniform float uTime, uPower; uniform vec3 uWay; varying vec2 v;
      void main() { float t = fract(seed.x + uTime * (0.35 + seed.y * 0.2)); vec3 across = vec3(-uWay.z, 0.0, uWay.x);
        vec3 o = uWay * ((t - 0.5) * 64.0) + across * ((seed.z - 0.5) * 60.0) + vec3(0.0, seed.y * 15.0 - 2.0, 0.0);
        float l = 9.0; vec3 a = o + uWay * position.x * l; a.y += sin(position.x * 3.0 + uTime + seed.x * 20.0) * 0.3; vec3 e = normalize(cameraPosition - a); a += normalize(cross(uWay, e)) * position.y * 0.035;
        v = vec2(position.x, sin(t * 3.14159) * uPower); gl_Position = projectionMatrix * viewMatrix * vec4(a, 1.0); }`,
    fragmentShader: /* i18n-ignore: shader code */ 'varying vec2 v; void main() { gl_FragColor = vec4(1.0, 1.0, 1.0, sin(v.x * 3.14159) * v.y * 0.6); }',
  }));
  gusts.frustumCulled = false; gusts.renderOrder = 8; group.add(gusts);

  let time = 0;
  let weather = 0;
  let wave = 1;
  const lamp = { sun: air.uSun.value, sky: air.uSky.value };
  const trees = green ? STONES.filter((q) => q.h >= 3) : [];
  return {
    group, air, look, place,
    lightAt(x, y, z, out) {
      // under a tree there is less of the sun; everywhere else people stand in it
      let sun = 1;
      for (const s of trees) { const q = ISLES[s.on]!; const [dx, dz] = [x - (q.x + s.x) + SUN.x * 4.2, z - (q.z + s.z) + SUN.z * 4.2]; if (Math.abs(y - q.y) < 3) sun = Math.min(sun, Math.max(0.35, Math.min(1, (Math.hypot(dx, dz) - 0.7) / 1.4))); }
      return out.setRGB(lamp.sun.r * 0.3 * sun + lamp.sky.r * 0.42, lamp.sun.g * 0.3 * sun + lamp.sky.g * 0.42, lamp.sun.b * 0.3 * sun + lamp.sky.b * 0.42);
    },
    update(dt, s) {
      if (s.motion) time += dt;
      air.uTime.value = time % 3600;
      const c = Math.max(0, s.c);
      lands.forEach((m, i) => {
        const p = place[i] = isleAt(s.field, i, c);
        const warn = Math.max(0, Math.min(1, (c - (breaks(s.field, i) - WARN)) / 20));
        const shake = warn && s.motion && !p.gone ? Math.sin(time * 61 + i) * 0.035 * warn : 0;
        at[i]!.set(p.x + shake, p.y, p.z + shake * 0.7);
        m.position.copy(at[i]!); m.visible = !p.gone;
        if (levels) { const far_ = s.eye.distanceTo(m.position); if (far_ > 25) m.geometry = levels[i]![1]; else if (far_ < 23) m.geometry = levels[i]![0]; }
        const turns = ISLES[i]!.turns; if (turns) m.rotation.y = (c / HZ) * turns;
        (m.material as THREE.ShaderMaterial).uniforms.uWarn!.value = warn;
      });
      if (turner) turner.rotation.y = s.party ? Math.PI / 2 : sweepAt(s.field, c);
      drifts.forEach((m, i) => { const [x, y, z, a, roll] = driftWay(map, i, time); m.position.set(x, y, z); m.rotation.set(roll, a, 0, 'YXZ'); });
      for (let i = 0; i < SEATS; i += 1) {
        const f = s.feet[i];
        feet[i]!.set(f?.x ?? 0, f ? f.y : -99, f?.z ?? 0, 0);
        if (f) { const c = f.mine ? WHITE : TONES[f.team === 1 ? 1 : 0]!; tones[i]!.set(c.r, c.g, c.b, f.mine ? 0.95 : 0.8); }
      }
      /* ---- the ring of light on the ground */
      if (mode === 'survival') ring.value.set(ringAt(s.field, c), 1, 0.36, 0.86);
      else if (s.hold === null) ring.value.x = NONE;
      else { const t = s.hold === 0 || s.hold === 1 ? TONES[s.hold]! : s.hold === 2 && Math.sin(time * 12) > 0 ? RED : WHITE; ring.value.set(zone, t.r, t.g, t.b); }
      /* ---- the core, the cannon balls */
      const [k, ball] = extras.update(time, { c, seed: s.seed, field: s.field, motion: s.motion });
      if (pulse.value.x > 0.9 && k < 0.1) wave = 0;
      wave = Math.min(1, wave + dt * 1.7);
      pulse.value.set(k, wave < 1 ? wave : 0);
      shots.forEach((q, i) => { if (ball) q.set(ball.at[i]!.x, ball.at[i]!.y, ball.at[i]!.z, ball.left / CANNON.warn); else q.w = -1; });
      wind.value.set(s.windX, 0, s.windZ);
      const power = Math.min(1, Math.hypot(s.windX, s.windZ));
      weather += (power - weather) * Math.min(1, dt * 3); gust.value = s.motion ? weather : weather * 0.5; gusts.visible = weather > 0.02;
      if (power > 0.02) way.value.set(s.windX / Math.hypot(s.windX, s.windZ), 0, s.windZ / Math.hypot(s.windX, s.windZ));
      plants?.update(time);
      sky.update(time);
    },
    lighten() { sky.lighten(); plants?.lighten(); extras.lighten(); for (const d of drafts) d.renderOrder = 7; },
    dispose() { for (const t of [detail, light, leaves, clouds]) t?.dispose(); },
  };
}
const TONES = TEAMS.map((c) => new THREE.Color(c));
const WHITE = new THREE.Color(1, 1, 1);
const RED = new THREE.Color(1, 0.12, 0.08);
