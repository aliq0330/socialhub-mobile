import * as THREE from 'three';

import { GAME_PACKS, packedBytes } from '@/core/packs';

import { loadModel, loadPicture, packed } from '../../../kit/stage/assets';
import { thinIndex } from '../../../kit/stage/thin';
import { DRAFTS, ISLES, STONES, WARN, breaks, isles } from '../engine/isles';
import { TEAMS, type SkyLook } from '../skins';

import { SUN, airOf, createSky, type Air } from './sky';

/** Whoever throws a round shadow: place of the feet, team (-1 = nobody). */
export interface Foot { x: number; y: number; z: number; team: number; mine: boolean }
export interface Arena {
  group: THREE.Group; air: Air;
  /** The light at a place of the arena, for people. */
  lightAt(x: number, y: number, z: number, out: THREE.Color): THREE.Color;
  update(dt: number, s: { c: number; long: number; windX: number; windZ: number; feet: readonly (Foot | null)[]; motion: boolean }): void;
  lighten(): void; dispose(): void;
}
const SEATS = 8;

/** The sky isles (`tools/games/balloons/isles.py`): colours in the corners, light of the sun and of the sky baked apart, so that every hour is the same file. */
export async function loadArena(quality: { detail: number }, look: SkyLook): Promise<Arena> {
  const [model, detail, light, leaves, clouds, bytes] = await Promise.all([
    loadModel(packed('balloons', 'isles.glb')), loadPicture(packed('balloons', 'detail.jpg'), { color: false, repeat: 1 }), loadPicture(packed('balloons', 'light.jpg'), { color: false }), loadPicture(packed('balloons', 'leaves.jpg'), { color: false }), loadPicture(packed('balloons', 'sky.jpg'), { color: false }), packedBytes(GAME_PACKS.balloons, 'plants.bin'),
  ]);
  light.anisotropy = 1;
  const air = airOf(look);
  const group = new THREE.Group();
  const sky = createSky(air, clouds, detail, quality.detail);
  group.add(sky.group);
  const feet = Array.from({ length: SEATS }, () => new THREE.Vector4(0, -99, 0, 0));
  const tones = Array.from({ length: SEATS }, () => new THREE.Vector4(1, 1, 1, 0));
  const shared = { ...air, uDetail: { value: detail }, uLight: { value: light }, uFeet: { value: feet }, uTones: { value: tones } };
  const vertexShader = /* i18n-ignore: shader code */ `attribute vec2 uv1; attribute vec4 tint; uniform float uTime; varying vec2 vUv; varying vec2 vL; varying vec4 vC; varying vec3 w;
    void main() { vUv = uv; vL = uv1; vC = tint; vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`;
  const fragmentShader = /* i18n-ignore: shader code */ `uniform sampler2D uDetail; uniform sampler2D uLight; uniform vec3 uSun, uSky, uShade, uLit, uHaze; uniform float uTime, uWarn; uniform vec4 uFeet[${SEATS}]; uniform vec4 uTones[${SEATS}];
    varying vec2 vUv; varying vec2 vL; varying vec4 vC; varying vec3 w;
    void main() {
      // a tree or a post between the eye and the player dissolves
      if (vL.x > 1.5 && fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) > smoothstep(2.4, 4.8, distance(w, cameraPosition))) discard;
      vec3 fine = texture2D(uDetail, vUv).rgb; vec3 wide = texture2D(uDetail, vUv * 0.23).rgb;
      float k = vC.a;
      float grass = smoothstep(0.55, 0.95, k); float rock = smoothstep(0.42, 0.1, k);
      float d = 1.0 + (fine.b - 0.5) * 0.5 * (1.0 - grass) * (1.0 - rock) + (fine.r - 0.46) * 1.15 * grass + (wide.r - 0.46) * 0.3 * grass + ((fine.g - 0.5) * 1.3 + (wide.g - 0.5) * 0.8) * rock;
      vec2 l = vL.x > 1.5 ? vec2(vL.x - 2.0, vL.y) : pow(texture2D(uLight, vL).rg, vec2(2.2)) * 1.25;
      // clouds pass before the sun
      float veil = smoothstep(0.36, 0.56, texture2D(uDetail, w.xz * 0.0055 + vec2(uTime * 0.004, uTime * 0.0025)).b);
      vec3 col = vC.rgb * max(d, 0.2);
      vec3 lamp = uSun * l.r * mix(0.55, 1.0, veil) + uSky * l.g + vec3(0.05, 0.07, 0.03);
      float shade = 1.0; vec3 ring = vec3(0.0); float mark = 0.0;
      #ifdef FEET
      for (int i = 0; i < ${SEATS}; i++) {
        vec4 f = uFeet[i]; float up = f.y - w.y; if (up < -0.35 || up > 14.0) continue;
        float r = distance(w.xz, f.xz); float size = 0.5 + up * 0.06;
        shade *= 1.0 - (0.62 - up * 0.034) * smoothstep(size, size * 0.25, r);
        vec4 t = uTones[i]; float band = smoothstep(0.07 + up * 0.006, 0.0, abs(r - 0.72 - up * 0.03)); if (band * t.a > mark) { mark = band * t.a; ring = t.rgb; }
      }
      #endif
      col *= lamp * shade;
      col = mix(col, ring * 1.3, mark);
      col = mix(col, vec3(1.0, 0.25, 0.1) * (0.6 + fine.g), uWarn * (0.35 + 0.3 * sin(uTime * 14.0)) * smoothstep(0.62, 0.36, fine.g + 0.1));
      col = mix(col, mix(uShade, uLit, 0.7), smoothstep(-6.5, -15.5, w.y) * AIRY);
      col = mix(col, uHaze, 1.0 - exp(-max(0.0, distance(w, cameraPosition) - 18.0) * 0.0055));
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;
  const material = (airy: boolean, marks: boolean) => new THREE.ShaderMaterial({ uniforms: { ...shared, uWarn: { value: 0 } }, vertexShader, fragmentShader, defines: { AIRY: airy ? '1.0' : '0.85', ...(marks ? { FEET: '1' } : {}) } });

  const parts: Partial<Record<string, THREE.Mesh>> = {};
  model.updateMatrixWorld(true);
  model.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) parts[m.name] = m; });
  const got = (name: string): THREE.BufferGeometry => {
    const g = parts[name]!.geometry;
    // under its own name: three.js reads "color" itself
    if (g.attributes.color) { g.setAttribute('tint', g.attributes.color); g.deleteAttribute('color'); }
    g.computeBoundingSphere();
    return g;
  };
  const lands = ISLES.map((_, i) => { const m = new THREE.Mesh(got(`isle${i}`), material(true, true)); m.name = `isle${i}`; group.add(m); return m; }); // i18n-ignore: names in the model
  if (quality.detail < 0.7) { const g = parts.far!.geometry; g.setIndex(new THREE.BufferAttribute(thinIndex(g.attributes.position as THREE.BufferAttribute, undefined, g.index!.array, 0.6), 1)); }
  const far = new THREE.Mesh(got('far'), material(false, false)); far.name = 'far'; group.add(far);

  /* ------------------------------------------------ grass, flowers, leaves, ivy: one drawing */
  const all = new Int16Array(bytes.slice(0));
  const rows = all.length / 7;
  const hubs: [number, number, number, number][] = [];
  const share = quality.detail < 0.7 ? 0.3 : quality.detail < 1 ? 0.55 : 1;
  const [spots, infos]: [number[], number[]] = [[], []];
  for (let i = 0; i < rows; i += 1) {
    const [x, y, z, s, k, size, isle] = Array.from(all.subarray(i * 7, i * 7 + 7), (v) => v / 100) as [number, number, number, number, number, number, number];
    if (Math.round(k) === 9 && isle > 14) { hubs.push([x, y, z, s]); continue; }
    // leaves stay: a bald tree would look broken
    if (Math.floor(k) !== 2 && (i * 0.618) % 1 > share) continue;
    spots.push(x, y, z, isle); infos.push(s, k, size, (i * 0.7548) % 1);
  }
  const blade = new THREE.InstancedBufferGeometry();
  { const v: number[] = []; const u: number[] = []; const ix: number[] = [];
    [0, Math.PI / 2].forEach((a, n) => { for (const [x, y] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]] as const) { v.push(Math.cos(a) * x, y, Math.sin(a) * x); u.push(x + 0.5, y); } ix.push(...[0, 1, 2, 0, 2, 3].map((q) => q + n * 4)); });
    blade.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); blade.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); blade.setIndex(ix); }
  blade.setAttribute('spot', new THREE.InstancedBufferAttribute(new Float32Array(spots), 4)); blade.setAttribute('info', new THREE.InstancedBufferAttribute(new Float32Array(infos), 4));
  blade.instanceCount = spots.length / 4;
  const at = Array.from({ length: 16 }, () => new THREE.Vector3());
  const wind = { value: new THREE.Vector3() };
  const plants = new THREE.Mesh(blade, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { ...air, uLeaves: { value: leaves }, uAt: { value: at }, uWind: wind },
    vertexShader: /* i18n-ignore: shader code */ `attribute vec4 spot; attribute vec4 info; uniform vec3 uAt[16]; uniform vec3 uWind; uniform float uTime; varying vec2 u; varying vec3 tone; varying float lamp; varying vec3 w; varying float high;
      void main() {
        float kind = floor(info.y + 0.01); float r = info.w * 6.2831853; vec3 p = position; high = position.y;
        float size = info.z * (kind < 0.5 ? 0.42 : kind < 1.5 ? 0.62 : kind < 2.5 ? 1.05 : 0.62);
        u = vec2(mod(kind, 2.0), floor(kind / 2.0)) * 0.5 + vec2(uv.x, 1.0 - uv.y) * 0.488 + 0.006;
        if (kind > 1.5) p.y -= kind < 2.5 ? 0.5 : 1.0;
        p = vec3(p.x * cos(r) - p.z * sin(r), p.y, p.x * sin(r) + p.z * cos(r));
        if (kind > 1.5 && kind < 2.5) { float a = info.w * 41.0; p = vec3(p.x, p.y * cos(a) - p.z * sin(a), p.y * sin(a) + p.z * cos(a)); }
        p *= size;
        vec3 base = spot.xyz + uAt[int(spot.w + 0.5)];
        // a leaf right before the eye would fill the picture
        if (kind > 1.5) p *= smoothstep(2.2, 4.6, distance(base, cameraPosition));
        float bend = kind < 1.5 ? uv.y * uv.y : kind < 2.5 ? 0.6 : (1.0 - uv.y) * 0.5;
        float push = sin(uTime * 2.1 + base.x * 0.7 + base.z * 0.5) * 0.045 + sin(uTime * 5.3 + base.x * 2.0) * 0.015;
        p.x += (push + uWind.x * 0.28 * (0.8 + 0.3 * sin(uTime * 17.0 + base.z * 2.0))) * bend; p.z += (push * 0.7 + uWind.z * 0.28 * (0.8 + 0.3 * sin(uTime * 15.0 + base.x * 2.0))) * bend;
        float pink = step(0.4, fract(info.y + 0.01));
        vec3 grass = mix(vec3(0.115, 0.42, 0.035), vec3(0.36, 0.66, 0.07), info.w);
        vec3 bloom = info.w < 0.25 ? vec3(1.0, 0.85, 0.2) : info.w < 0.5 ? vec3(1.0, 0.35, 0.45) : info.w < 0.75 ? vec3(1.0) : vec3(0.62, 0.42, 1.0);
        tone = kind < 0.5 ? grass : kind < 1.5 ? bloom : kind < 2.5 ? mix(mix(vec3(0.06, 0.3, 0.03), vec3(0.24, 0.55, 0.06), info.w), mix(vec3(0.75, 0.2, 0.4), vec3(1.0, 0.5, 0.68), info.w), pink) : vec3(0.08, 0.33, 0.04);
        lamp = info.x; w = base + p; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: /* i18n-ignore: shader code */ `uniform sampler2D uLeaves; uniform vec3 uSun, uSky, uHaze, uShade, uLit; varying vec2 u; varying vec3 tone; varying float lamp; varying vec3 w; varying float high;
      void main() {
        vec3 t = texture2D(uLeaves, u).rgb; if (t.r < 0.42) discard;
        vec3 body = mix(tone, tone * vec3(0.25, 0.9, 0.2) + vec3(0.02, 0.1, 0.0), step(0.5, u.x) * step(u.y, 0.5) * step(t.b, 0.25));
        vec3 col = body * (0.35 + t.g * 1.0) * (uSun * mix(0.12, 0.72, lamp) + uSky * 0.72) * mix(0.72, 1.1, high);
        col = mix(col, mix(uShade, uLit, 0.7), smoothstep(-6.5, -15.5, w.y));
        col = mix(col, uHaze, 1.0 - exp(-max(0.0, distance(w, cameraPosition) - 18.0) * 0.0055));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  plants.frustumCulled = false; group.add(plants);

  /* ------------------------------------------------ water */
  const water = new THREE.Mesh(got('water'), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...air, uDetail: { value: detail } },
    vertexShader: /* i18n-ignore: shader code */ 'attribute vec4 tint; varying vec3 k; varying vec3 w; void main() { k = tint.rgb; vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: /* i18n-ignore: shader code */ `uniform sampler2D uDetail; uniform vec3 uSun, uSky, uLit; uniform float uTime; varying vec3 k; varying vec3 w;
      void main() {
        float kind = floor(k.r * 4.0 + 0.5); float along = k.g * 16.0; float side = abs(k.b - 0.5) * 2.0;
        float fall = step(1.5, kind); float far = step(2.5, kind);
        vec2 q = kind < 0.5 ? w.xz * 0.9 : vec2(k.b * mix(0.5, 0.9, fall), along * mix(0.9, 0.35, fall));
        float speed = kind < 0.5 ? 0.05 : fall > 0.5 ? 0.55 : 0.3;
        float n = texture2D(uDetail, q - vec2(0.0, uTime * speed)).g; float m = texture2D(uDetail, q * 1.9 + vec2(uTime * 0.03, -uTime * speed * 1.4)).b;
        float foam = smoothstep(0.52, 0.72, n * 0.6 + m * 0.5) + fall * 0.35 + (kind > 0.5 ? smoothstep(0.72, 1.0, side) * 0.5 : 0.0);
        vec3 col = mix(vec3(0.03, 0.38, 0.62), vec3(0.85, 0.97, 1.0), clamp(foam, 0.0, 1.0)) * (uSun * 0.32 + uSky * 0.55);
        float a = mix(0.8, 0.88, fall) * (kind > 0.5 ? smoothstep(1.0, 0.75, side) : 1.0) * smoothstep(mix(-13.0, -34.0, far), mix(-4.0, -8.0, far), w.y);
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  water.renderOrder = 6; group.add(water);

  /* ------------------------------------------------ wind mills, balloons with baskets, birds */
  const mills: THREE.Group[] = [];
  { const g = got('sails').toNonIndexed(); const p = g.attributes.position!; const c = g.attributes.tint!;
    const own = hubs.map(() => ({ p: [] as number[], c: [] as number[] }));
    for (let i = 0; i < p.count; i += 1) { const near = hubs.reduce((b, h, n) => (Math.hypot(h[0] - p.getX(i - (i % 3)), h[2] - p.getZ(i - (i % 3))) < Math.hypot(hubs[b]![0] - p.getX(i - (i % 3)), hubs[b]![2] - p.getZ(i - (i % 3))) ? n : b), 0); const h = hubs[near]!; own[near]!.p.push(p.getX(i) - h[0], p.getY(i) - h[1], p.getZ(i) - h[2]); own[near]!.c.push(c.getX(i), c.getY(i), c.getZ(i)); }
    own.forEach((o, n) => { const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); s.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3)); const m = new THREE.Mesh(s, new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(look.sun).multiplyScalar(0.85) })); const q = new THREE.Group(); q.position.set(hubs[n]![0], hubs[n]![1], hubs[n]![2]); q.add(m); group.add(q); mills.push(q); });
    g.dispose(); }
  const spin = hubs.map((h) => new THREE.Vector3(Math.sin(h[3]), 0, Math.cos(h[3])).normalize());
  const aeros = ([[-40, 14, -62, '#F0503C', '#FFFFFF', 4.4], [48, 24, 72, '#2FA8E0', '#FFE07A', 5], [-78, 30, 18, '#58C878', '#FFFFFF', 4.2], [86, 18, -36, '#FF8FBF', '#8A5CFF', 4.6]] as const).slice(0, quality.detail < 0.7 ? 2 : 4).map(([x, y, z, a, b, size]) => {
    const profile = [[0.001, 1.06], [0.45, 0.98], [0.82, 0.68], [0.99, 0.25], [0.97, -0.12], [0.78, -0.55], [0.48, -0.95], [0.24, -1.22]].map(([r, h]) => new THREE.Vector2(r, h)).reverse();
    const hull = new THREE.LatheGeometry(profile, 24).toNonIndexed(); const n = hull.attributes.position!; const col: number[] = []; const [ca, cb] = [new THREE.Color(a), new THREE.Color(b)];
    for (let i = 0; i < n.count; i += 1) { const j = i - (i % 3); const mid = Math.atan2((n.getX(j) + n.getX(j + 1) + n.getX(j + 2)), (n.getZ(j) + n.getZ(j + 1) + n.getZ(j + 2))); const t = Math.floor((mid / (Math.PI * 2) + 1) * 12) % 2 ? ca : cb; col.push(t.r, t.g, t.b); }
    hull.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const g = new THREE.Group(); const m = new THREE.Mesh(hull, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.scale.setScalar(size);
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.62, 0.95, 10), new THREE.MeshLambertMaterial({ color: '#A8693A' })); basket.position.y = -size * 1.9;
    const ropes = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.25, 0.72, size * 0.62, 8, 1, true), new THREE.MeshBasicMaterial({ color: '#5A3A22', wireframe: true })); ropes.position.y = -size * 1.55;
    g.add(m, basket, ropes); g.position.set(x, y, z); group.add(g);
    return { g, x, y, z };
  });
  const flock = 14;
  const birds = new THREE.InstancedMesh(new THREE.BufferGeometry().setFromPoints([[0, 0, 0.35], [0, 0, -0.35], [-1, 0, -0.2], [0, 0, 0.35], [1, 0, -0.2], [0, 0, -0.35]].map(([x, y, z]) => new THREE.Vector3(x, y, z))), new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: air, vertexShader: /* i18n-ignore: shader code */ 'uniform float uTime; void main() { vec3 p = position; float n = float(gl_InstanceID); p.y += abs(p.x) * sin(uTime * 7.0 + n * 1.7) * 0.7; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(p, 1.0); }'.replace('float(gl_InstanceID)', 'instanceMatrix[3].x'),
    fragmentShader: /* i18n-ignore: shader code */ 'uniform vec3 uLit, uShade; void main() { gl_FragColor = vec4(mix(uShade, uLit, 0.25) * 0.5, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  }), flock);
  birds.frustumCulled = false; birds.visible = quality.detail >= 0.7; group.add(birds);

  /* ------------------------------------------------ rising air */
  const drafts = DRAFTS.map((d) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(d.r * 1.05, d.r * 0.8, d.top + 10, 28, 1, true).translate(0, (d.top - 10) / 2, 0), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...air, uDetail: { value: detail } },
      vertexShader: /* i18n-ignore: shader code */ 'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* i18n-ignore: shader code */ `uniform sampler2D uDetail; uniform float uTime; varying vec2 u;
        float band(float turns, float rise, float speed, float w) { float f = abs(fract(u.x * turns + u.y * rise - uTime * speed) - 0.5) * 2.0; return smoothstep(w, 0.0, 1.0 - f); }
        void main() { float n = texture2D(uDetail, vec2(u.x * 2.0 + u.y * 1.4, u.y * 0.3 - uTime * 0.16)).b;
          float a = band(2.0, 3.2, 0.42, 0.16) * 0.55 * smoothstep(0.3, 0.6, n) + band(3.0, 2.1, 0.55, 0.07) * 0.4 + 0.07;
          a *= smoothstep(0.0, 0.35, u.y) * smoothstep(1.0, 0.6, u.y); gl_FragColor = vec4(vec3(0.72, 0.92, 1.0) * a * 0.6, 1.0); }`,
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
  const mat = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const face = hubs.map((h) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.sin(h[3]), 0, Math.cos(h[3])), 0)));
  const lamp = { sun: air.uSun.value, sky: air.uSky.value };
  return {
    group, air,
    lightAt(x, y, z, out) {
      // under a tree there is less of the sun; everywhere else people stand in it
      let sun = 1;
      for (const s of STONES) { if (s.h < 3) continue; const q = ISLES[s.on]!; const [dx, dz] = [x - (q.x + s.x) + SUN.x * 4.2, z - (q.z + s.z) + SUN.z * 4.2]; if (Math.abs(y - q.y) < 3) sun = Math.min(sun, Math.max(0.35, Math.min(1, (Math.hypot(dx, dz) - 0.7) / 1.4))); }
      return out.setRGB(lamp.sun.r * 0.3 * sun + lamp.sky.r * 0.42, lamp.sun.g * 0.3 * sun + lamp.sky.g * 0.42, lamp.sun.b * 0.3 * sun + lamp.sky.b * 0.42);
    },
    update(dt, s) {
      if (s.motion) time += dt;
      air.uTime.value = time % 3600;
      const now = isles(Math.max(0, Math.floor(s.c)), s.long);
      const next = isles(Math.max(0, Math.floor(s.c)) + 1, s.long).map((p) => ({ x: p.x, y: p.y, z: p.z, gone: p.gone }));
      const u = s.c - Math.floor(s.c);
      const from = isles(Math.max(0, Math.floor(s.c)), s.long);
      lands.forEach((m, i) => {
        const [a, b] = [from[i] ?? now[i]!, next[i]!];
        const warn = Math.max(0, Math.min(1, (s.c - (breaks(i, s.long) - WARN)) / 20));
        const shake = warn && s.motion && !a.gone ? Math.sin(time * 61 + i) * 0.035 * warn : 0;
        at[i]!.set(a.x + (b.x - a.x) * u + shake, a.y + (b.y - a.y) * u, a.z + (b.z - a.z) * u + shake * 0.7);
        m.position.copy(at[i]!); m.visible = !a.gone;
        (m.material as THREE.ShaderMaterial).uniforms.uWarn!.value = warn;
      });
      for (let i = 0; i < SEATS; i += 1) {
        const f = s.feet[i];
        feet[i]!.set(f?.x ?? 0, f ? f.y : -99, f?.z ?? 0, 0);
        if (f) { const c = f.mine ? WHITE : TONES[f.team === 1 ? 1 : 0]!; tones[i]!.set(c.r, c.g, c.b, f.mine ? 0.95 : 0.8); }
      }
      wind.value.set(s.windX, 0, s.windZ);
      const power = Math.min(1, Math.hypot(s.windX, s.windZ));
      weather += (power - weather) * Math.min(1, dt * 3); gust.value = s.motion ? weather : weather * 0.5; gusts.visible = weather > 0.02;
      if (power > 0.02) way.value.set(s.windX / Math.hypot(s.windX, s.windZ), 0, s.windZ / Math.hypot(s.windX, s.windZ));
      mills.forEach((m, i) => m.quaternion.copy(face[i]!).premultiply(turn.setFromAxisAngle(spin[i]!, time * 0.7 + i)));
      aeros.forEach((a, i) => { a.g.position.set(a.x + Math.sin(time * 0.05 + i * 2) * 5, a.y + Math.sin(time * 0.3 + i) * 1.1, a.z + Math.cos(time * 0.04 + i) * 5); a.g.rotation.y = time * 0.05 + i; });
      if (birds.visible) for (let i = 0; i < flock; i += 1) { const g = i < 8 ? 0 : 1; const a = time * (g ? 0.09 : 0.12) + g * 2.4 - i * 0.035; const r = (g ? 74 : 52) + (i % 3) * 2.2; mat.makeRotationY(-a - Math.PI / 2 + Math.PI / 2 + (Math.PI / 2) * 0).setPosition(Math.cos(a) * r, (g ? 26 : 19) + Math.sin(i * 2.1 + time * 0.5) * 1.2, Math.sin(a) * r); birds.setMatrixAt(i, mat); }
      if (birds.visible) birds.instanceMatrix.needsUpdate = true;
    },
    lighten() { sky.lighten(); blade.instanceCount = Math.min(blade.instanceCount, 1100); birds.visible = false; for (const d of drafts) d.renderOrder = 7; },
    dispose() { for (const t of [detail, light, leaves, clouds]) t.dispose(); },
  };
}
const TONES = TEAMS.map((c) => new THREE.Color(c));
const WHITE = new THREE.Color(1, 1, 1);
