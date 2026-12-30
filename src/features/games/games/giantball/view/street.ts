import * as THREE from 'three';

import { large } from '@/core/gl/halve';

import { loadModel, loadPicture, meshGeometry, packed } from '../../../kit/stage/assets';
import { createCastShadow } from '../../../kit/stage/castShadow';
import { BARS, GOAL, Z } from '../engine/field';
import { TEAMS } from '../skins';

import { SHINE } from './shine';

/* eslint-disable @typescript-eslint/no-require-imports */
const MODEL = packed('giantball', 'street.glb');
const TILES = packed('giantball', 'tiles.jpg');
const LIGHT = packed('giantball', 'light.jpg');
const SIGNS = packed('giantball', 'signs.jpg');
const ASPHALT = packed('giantball', 'asphalt.jpg');
const DIGITS = packed('giantball', 'digits.jpg');
/** The brightest light and tint a file can hold (`tools/games/giantball/finish.py`). */
const RANGE = 4;
const TINT = 2;
const SIGN_LIST = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** What the wet ground shows upside down lies on this layer too. */
export const MIRRORED = 1;
/** Where the lamp for people and cars hangs. */
export const SUN = new THREE.Vector3(-20, 50, 26);

export interface StreetStyle { sky: readonly [string, string, string, string]; seam: string }
export interface StreetState {
  ball: THREE.Vector3; radius: number;
  /** 0..1: how much the ball burns. */
  hot: number;
  score: readonly [number, number];
  /** 0..1 after a goal, and whose. */
  cheer: number; scorer: number;
  /** x, z, height over the ground of everybody: soft shadows. */
  feet: readonly (readonly [number, number, number])[];
}
export type Street = Awaited<ReturnType<typeof loadStreet>>;

const VARY = 'varying vec3 w; '; // i18n-ignore: shader code
const WORLD = 'vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p;'; // i18n-ignore: shader code
const END = /* i18n-ignore: shader code */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;

/** The street: one mesh for everything built, one for what glows, the ground, and the sky. Its light was worked out in Blender; the ball lights it anew in every picture. */
/** The light along the houses as a tiny picture (a dot for 4 m): what the wet ground shows on phones without the mirror. */
export function shineMap(): THREE.DataTexture {
  const [w, h] = [16, SHINE.length];
  const data = new Uint8Array(w * h * 4);
  SHINE.forEach((row, z) => { for (let x = 0; x < w; x += 1) { for (let n = 0; n < 3; n += 1) data[(z * w + x) * 4 + n] = Math.round((SIGN_LIST.indexOf(row[x * 3 + n]!) / 61) * 255); data[(z * w + x) * 4 + 3] = 255; } });
  const t = new THREE.DataTexture(data, w, h);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export async function loadStreet(quality: { reflections: boolean; detail: number; ultra?: boolean }, style: StreetStyle) {
  const [model, tiles, light, signs, asphalt, digits] = await Promise.all([loadModel(MODEL), loadPicture(TILES), loadPicture(LIGHT), loadPicture(SIGNS), loadPicture(ASPHALT, { repeat: 1 }), loadPicture(DIGITS)]);
  large(tiles);
  large(light);
  light.anisotropy = 1;
  const group = new THREE.Group();
  const teams = TEAMS.map((c) => new THREE.Color(c));
  const shared = {
    time: { value: 0 }, mood: { value: new THREE.Color(style.sky[3]) }, haze: { value: new THREE.Color(style.sky[1]) },
    ball: { value: new THREE.Vector4(0, 13, 0, 5) }, ballTone: { value: new THREE.Color() }, a: { value: teams[0]! }, b: { value: teams[1]! }, cheer: { value: new THREE.Vector2(0, 0) },
  };
  const LIT = /* i18n-ignore: shader code */ `
    uniform vec4 ball; uniform vec3 ballTone; uniform vec3 mood; uniform vec3 haze;
    vec3 fromBall(vec3 at, vec3 n) { vec3 d = ball.xyz - at; float l = length(d); float far = max(l - ball.w, 0.3); return ballTone * (0.5 + 0.5 * dot(n, d / l)) * 9.0 / (7.0 + far * far); }
    vec3 misty(vec3 c, vec3 at) { float f = 1.0 - exp(-max(0.0, distance(at, cameraPosition) - 20.0) * 0.0042); return mix(c, haze * 0.42, f); }`;
  const add = (name: string, mat: THREE.Material, mirrored = true): THREE.Mesh => { const m = new THREE.Mesh(meshGeometry(model, name), mat); m.frustumCulled = false; if (mirrored) m.layers.enable(MIRRORED); group.add(m); return m; };

  add('solid', new THREE.ShaderMaterial({
    uniforms: { ...shared, map: { value: tiles }, light: { value: light } }, vertexColors: true,
    vertexShader: `attribute vec2 uv1; varying vec2 u; varying vec2 l; varying vec3 c; ${VARY} void main() { u = uv; l = uv1; c = color * color * ${TINT.toFixed(1)}; ${WORLD} }`, // i18n-ignore: shader code
    fragmentShader: /* i18n-ignore: shader code */ `uniform sampler2D map; uniform sampler2D light; varying vec2 u; varying vec2 l; varying vec3 c; ${VARY} ${LIT}
      void main() {
        vec3 n = normalize(cross(dFdx(w), dFdy(w)));
        vec3 lit = texture2D(light, l).rgb * ${RANGE.toFixed(1)} * mood + fromBall(w, n);
        gl_FragColor = vec4(misty(texture2D(map, u).rgb * c * lit * 1.25, w), 1.0); ${END}
      }`,
  }));
  add('glow', new THREE.ShaderMaterial({
    uniforms: { ...shared, map: { value: signs } }, vertexColors: true,
    vertexShader: `varying vec2 u; varying vec3 c; ${VARY} void main() { u = uv; c = color * color * ${TINT.toFixed(1)}; ${WORLD} }`, // i18n-ignore: shader code
    fragmentShader: `uniform sampler2D map; varying vec2 u; varying vec3 c; ${VARY} ${LIT} void main() { vec3 t = texture2D(map, u).rgb; gl_FragColor = vec4(misty(t * c * (0.85 + 0.75 * max(t.r, max(t.g, t.b))), w), 1.0); ${END} }`, // i18n-ignore: shader code
  }));
  add('wire', new THREE.MeshBasicMaterial({ color: '#0B0C12' }), false);
  // goal frames and the pillars of light: the colours of the teams, bright after a goal
  add('team', new THREE.ShaderMaterial({
    uniforms: shared, vertexShader: `${VARY} void main() { ${WORLD} }`, // i18n-ignore: names in the model
    fragmentShader: `uniform vec3 a; uniform vec3 b; uniform vec2 cheer; uniform float time; ${VARY} void main() { float side = step(0.0, w.z); vec3 c = mix(a, b, side); float k = mix(cheer.x, cheer.y, side); gl_FragColor = vec4(c * (1.7 + 0.35 * sin(w.y * 0.7 - time * 3.0) + k * 3.0 * (0.5 + 0.5 * sin(time * 26.0))) + 0.16, 1.0); ${END} }`, // i18n-ignore: shader code
  }));

  /* ------------------------------------------------ the ground: asphalt, paving, painted lines, wet places that mirror the street */
  const mirror = quality.reflections && quality.detail >= 1 ? new THREE.WebGLRenderTarget(quality.ultra ? 1120 : 640, quality.ultra ? 630 : 360, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }) : null;
  // "Ultra": people and cars throw a real shadow on the road (the lamp that lights them, scene.ts).
  const cast = quality.ultra ? createCastShadow(SUN, 56, 1536) : null;
  const ground = {
    outlines: { value: cast?.texture ?? null }, castFrom: { value: cast?.from ?? new THREE.Matrix4() }, castDot: { value: cast?.dot ?? 0 },
    ...shared, light: { value: light }, map: { value: asphalt }, mirror: { value: mirror?.texture ?? null }, shine: { value: shineMap() }, seenBy: { value: new THREE.Matrix4() }, wet: { value: mirror ? 1 : 0 },
    feet: { value: Array.from({ length: 8 }, () => new THREE.Vector3(0, 0, 99)) },
  };
  const floor = add('floor', new THREE.ShaderMaterial({
    uniforms: ground, defines: { ...(mirror ? { MIRROR: '' } : {}), ...(cast ? { CAST: '' } : {}) },
    vertexShader: `attribute vec2 uv1; varying vec2 l; varying vec4 m; uniform mat4 seenBy; ${VARY} void main() { l = uv1; ${WORLD} m = seenBy * p; }`, // i18n-ignore: shader code
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform sampler2D light; uniform sampler2D map; uniform sampler2D mirror; uniform sampler2D shine; uniform float wet; uniform vec3 a; uniform vec3 b; uniform vec3 feet[8]; uniform vec2 cheer; uniform float time;
      varying vec2 l; varying vec4 m; ${VARY} ${LIT}
      #ifdef CAST
      uniform sampler2D outlines; uniform mat4 castFrom; uniform float castDot;
      float thrown(vec3 at) {
        vec2 q = (castFrom * vec4(at, 1.0)).xy; vec2 rim = abs(q - 0.5); if (max(rim.x, rim.y) > 0.495) return 0.0;
        float s = texture2D(outlines, q).r * 2.0; vec2 r = vec2(1.7, 0.0) * castDot; vec2 d = vec2(1.2) * castDot;
        s += texture2D(outlines, q + r).r + texture2D(outlines, q - r).r + texture2D(outlines, q + r.yx).r + texture2D(outlines, q - r.yx).r;
        s += texture2D(outlines, q + d).r + texture2D(outlines, q - d).r + texture2D(outlines, q + d * vec2(1.0, -1.0)).r + texture2D(outlines, q - d * vec2(1.0, -1.0)).r;
        return s * 0.1 * smoothstep(0.495, 0.40, max(rim.x, rim.y));
      }
      #endif
      float line(float d, float half_) { float e = fwidth(d) + 0.001; return 1.0 - smoothstep(half_ - e, half_ + e, abs(d)); }
      void main() {
        vec3 grain = texture2D(map, w.xz * 0.21).rgb; vec3 wide = texture2D(map, w.zx * 0.023 + 0.3).rgb;
        float ax = abs(w.x), az = abs(w.z), side = step(0.0, w.z);
        vec3 team = mix(a, b, side);
        vec3 base = grain * vec3(0.62, 0.66, 0.78) * (0.55 + wide.g * 1.3);
        // the pavement along the houses
        float walk = max(step(26.2, ax), step(83.4, ax + az) * step(ax, 26.2) * step(az, 71.2));
        vec2 q = w.xz / vec2(1.5, 1.0); q.x += 0.5 * mod(floor(q.y), 2.0); vec2 f = abs(fract(q) - 0.5);
        float gap = smoothstep(0.455, 0.49, max(f.x, f.y));
        float stone = fract(sin(dot(floor(q), vec2(12.98, 78.23))) * 43758.5);
        base = mix(base, vec3(0.42, 0.42, 0.46) * (0.72 + 0.35 * stone) * (0.6 + grain.g) * (1.0 - gap * 0.6), walk);
        base = mix(base, vec3(0.72, 0.70, 0.66) * (0.6 + grain.g), max(line(ax - 26.2, 0.17) * step(az, 57.4), line(ax + az - 83.4, 0.24) * step(ax, 26.2) * step(az, 71.2)));
        // painted lines: the middle, the circle, the boxes in front of the goals, parking places
        float worn = smoothstep(0.18, 0.42, grain.r + wide.r * 0.35);
        float paint = line(w.z, 0.16) * step(ax, 26.0); paint = max(paint, line(length(w.xz) - 11.0, 0.16)); paint = max(paint, 1.0 - smoothstep(0.55, 0.62, length(w.xz)));
        paint = max(paint, line(az - 52.0, 0.16) * step(ax, 19.0)); paint = max(paint, line(ax - 19.0, 0.16) * step(52.0, az) * step(az, 71.9)); paint = max(paint, line(length(vec2(w.x, az - 52.0)) - 9.0, 0.14) * step(az, 52.0));
        paint = max(paint, line(mod(az + 3.0, 7.0) - 3.5, 0.09) * step(21.8, ax) * step(ax, 26.0) * step(az, 50.0) * 0.8);
        base = mix(base, vec3(1.05), paint * worn * 0.92);
        // each half glows a little in its colour, the box and the goal line more
        float box = step(az, 72.0) * step(52.0, az) * step(ax, 19.0);
        float mesh = box * (0.10 + 0.30 * step(0.86, fract((w.x + az) * 0.25))) * (0.5 + 0.5 * smoothstep(52.0, 72.0, az));
        vec3 own = team * (mesh * 0.55 + line(az - 72.0, 0.35) * step(ax, 13.0) * 3.2 + step(72.0, az) * 0.10) * (1.0 + 3.0 * mix(cheer.x, cheer.y, side));
        vec3 lit = texture2D(light, l).rgb * ${RANGE.toFixed(1)} * mood + fromBall(w, vec3(0.0, 1.0, 0.0));
        // shadows: the ball, and a soft spot under everybody
        float up = max(0.0, ball.y - ball.w); float d2 = distance(w.xz, ball.xz) / (ball.w * (0.95 + up * 0.035));
        float shade = 1.0 - 0.72 * exp(-d2 * d2 * 1.5) / (1.0 + up * 0.09);
        #ifdef CAST
        for (int i = 0; i < 8; i++) { vec2 e = w.xz - feet[i].xy; shade *= 1.0 - 0.42 * exp(-dot(e, e) * 5.0) * max(0.0, 1.0 - feet[i].z * 0.5); }
        float dark = thrown(w); shade *= 1.0 - 0.5 * dark;
        #else
        for (int i = 0; i < 8; i++) { vec2 e = w.xz - feet[i].xy; shade *= 1.0 - 0.62 * exp(-dot(e, e) * 3.2) * max(0.0, 1.0 - feet[i].z * 0.12); }
        #endif
        vec3 col = base * (lit + vec3(0.05, 0.055, 0.075)) * shade * 1.5;
        // wet: more in the hollows of the road than on the pavement
        vec3 eye = normalize(cameraPosition - w); float grazing = pow(1.0 - max(eye.y, 0.0), 3.0);
        float pool = smoothstep(0.30, 0.46, wide.r + grain.r * 0.18) * (1.0 - walk * 0.75);
        float gloss = (0.10 + 0.62 * grazing) * (0.32 + 0.68 * pool) * (1.0 - paint * 0.4);
        #ifdef MIRROR
        if (wet > 0.5) {
          vec2 s = m.xy / m.w + (grain.rg - 0.35) * 0.028 * (1.3 - pool);
          vec3 over = texture2D(mirror, s, 1.2 + 2.4 * (1.0 - pool)).rgb;
          col = mix(col, over * 1.15, clamp(gloss, 0.0, 0.85));
        } else
        #endif
        {
          // without a mirror: where the look, bounced off the road, meets the houses, the light at their feet, drawn out into streaks
          vec3 r = reflect(-eye, normalize(vec3((grain.r - 0.35) * 0.24, 1.0, (grain.g - 0.35) * 0.24)));
          vec2 k = (vec2(29.0, 71.0) * sign(r.xz) - w.xz) / (r.xz + sign(r.xz) * 0.0001); float hitAt = max(0.0, min(k.x, k.y)); vec3 h = w + r * hitAt;
          vec3 shone = texture2D(shine, vec2(h.x + 32.0, h.z + 88.0) / vec2(64.0, 176.0)).rgb * ${RANGE.toFixed(1)};
          vec3 o = ball.xyz - w; float t = max(dot(o, r), 0.0); float miss = length(o - r * t) / ball.w;
          float along = k.x < k.y ? h.z : h.x; float bay = fract(sin(floor(along / 3.2) * 12.98) * 43758.5); float soft = 0.5 - 0.5 * cos(along / 3.2 * 6.2832);
          vec3 over = shone * shone * 0.62 * exp(-h.y * 0.10) * (0.94 + 0.12 * soft) + vec3(1.0, 0.66, 0.34) * (0.3 + 0.7 * bay) * soft * soft * 0.06 * smoothstep(44.0, 26.0, h.y) + haze * 0.16;
          over = mix(over, vec3(0.42, 0.42, 0.50) + ballTone * 0.05, smoothstep(1.15, 0.55, miss) * 0.6);
          col = mix(col, over, clamp(gloss * (0.35 + 0.75 * pool), 0.0, 0.72));
        }
        #ifdef CAST
        col *= 1.0 - 0.42 * dark;
        #endif
        gl_FragColor = vec4(misty(col + own, w), 1.0); ${END}
      }`,
  }), false);

  /* ------------------------------------------------ sky and the city behind the roofs */
  const dome = new THREE.Mesh(new THREE.SphereGeometry(420, 28, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { ...shared, top: { value: new THREE.Color(style.sky[0]) }, mid: { value: new THREE.Color(style.sky[1]) }, low: { value: new THREE.Color(style.sky[2]) } },
    vertexShader: 'varying vec3 d; void main() { d = normalize(position); vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform vec3 top; uniform vec3 mid; uniform vec3 low; uniform float time; varying vec3 d;
      float h(vec3 p) { return fract(sin(dot(p, vec3(12.98, 78.23, 37.7))) * 43758.5); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(vec3(i, 1.0)), h(vec3(i + vec2(1, 0), 1.0)), f.x), mix(h(vec3(i + vec2(0, 1), 1.0)), h(vec3(i + vec2(1, 1), 1.0)), f.x), f.y); }
      void main() {
        vec3 v = normalize(d); float y = max(v.y, 0.0);
        vec3 c = mix(mix(low, mid, smoothstep(0.0, 0.32, y)), top, smoothstep(0.25, 0.85, y));
        vec2 q = v.xz / (y + 0.25) * 2.6; float cloud = n(q + time * 0.012) * 0.55 + n(q * 2.3 - time * 0.02) * 0.3 + n(q * 5.1) * 0.15;
        c = mix(c, mix(mid, low, 0.55) * 1.15, smoothstep(0.52, 0.86, cloud) * 0.7);
        vec3 g = floor(v * 150.0); float star = step(0.9965, h(g)) * smoothstep(0.25, 0.6, y) * (1.0 - smoothstep(0.45, 0.7, cloud)); c += star * (0.6 + 0.4 * sin(time * 2.0 + h(g + 3.0) * 40.0));
        vec3 moon = normalize(vec3(-0.34, 0.78, -0.52)); float mo = dot(v, moon); c += vec3(1.0, 0.95, 0.85) * (smoothstep(0.9975, 0.9981, mo) * 0.95 + pow(max(mo, 0.0), 260.0) * 0.4);
        gl_FragColor = vec4(c, 1.0); ${END}
      }`,
  }));
  dome.frustumCulled = false; dome.renderOrder = -10; dome.layers.enable(MIRRORED); group.add(dome);
  // towers behind the houses, windows by a formula
  const N = quality.detail < 1 ? 26 : 54;
  const far = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.ShaderMaterial({
    uniforms: shared,
    vertexShader: 'varying vec3 w; varying vec3 q; varying vec3 n; varying float s; void main() { vec4 p = modelMatrix * instanceMatrix * vec4(position, 1.0); w = p.xyz; s = fract(instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.71); q = p.xyz; n = normal; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform vec3 haze; varying vec3 w; varying vec3 q; varying vec3 n; varying float s;
      void main() { vec2 e = vec2(abs(n.x) > 0.5 ? q.z : q.x, q.y) / vec2(2.6, 3.4); vec2 i = floor(e), f = fract(e); float r = fract(sin(dot(i, vec2(12.98, 78.23)) + s * 91.7) * 43758.5);
        float on = step(0.80, r) * step(0.2, f.x) * step(f.x, 0.8) * step(0.3, f.y) * step(f.y, 0.8) * (1.0 - step(0.5, n.y));
        vec3 c = haze * 0.16 + on * mix(vec3(1.0, 0.72, 0.4), vec3(0.6, 0.8, 1.0), step(0.93, r)) * (0.18 + 0.3 * fract(r * 57.0)); gl_FragColor = vec4(mix(c, haze * 0.42, 0.25), 1.0); ${END} }`,
  }), N);
  const o = new THREE.Object3D();
  for (let i = 0; i < N; i += 1) {
    const a = (i / N) * Math.PI * 2 + Math.sin(i * 7.3) * 0.1;
    const r = 84 + ((i * 37) % 60);
    o.position.set(Math.sin(a) * r * 0.86, 0, Math.cos(a) * (r + 44)); o.scale.set(13 + ((i * 13) % 14), 58 + ((i * 29) % 66), 13 + ((i * 17) % 13)); o.updateMatrix(); far.setMatrixAt(i, o.matrix);
  }
  far.frustumCulled = false; group.add(far);

  /* ------------------------------------------------ boards: the score on the cube and over both goals */
  const boardMat = new THREE.ShaderMaterial({
    uniforms: { ...shared, digits: { value: digits }, score: { value: new THREE.Vector2() }, shape: { value: 1 }, win: { value: new THREE.Vector2(0, -1) } },
    vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform sampler2D digits; uniform vec2 score; uniform vec3 a; uniform vec3 b; uniform float time; uniform vec2 win; varying vec2 u;
      float digit(vec2 p, float n) { if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) return 0.0; return texture2D(digits, vec2((n + p.x) / 10.0, 1.0 - p.y)).r; }
      float number(vec2 p, float n) { if (n < 10.0) return digit(p, n); return max(digit(vec2(p.x * 1.0 + 0.42, p.y), floor(n / 10.0)), digit(vec2(p.x - 0.42, p.y), mod(n, 10.0))); }
      void main() {
        float side = smoothstep(0.485, 0.515, u.x + (u.y - 0.5) * 0.12); vec3 team = mix(a, b, side); vec2 k = fract(u * vec2(148.0, 78.0)) - 0.5; float led = 0.72 + 0.28 * smoothstep(0.42, 0.2, length(k));
        vec3 c = team * (0.42 + 0.22 * u.y + 0.10 * sin((u.x + u.y) * 26.0 - time * 2.6)); c *= 1.0 - 0.8 * smoothstep(0.012, 0.0, abs(u.x + (u.y - 0.5) * 0.12 - 0.5));
        if (win.x > 0.0) { vec3 g = mix(a, b, win.y); c = g * (0.55 + 0.85 * step(0.5, fract((u.x - u.y * 0.6) * 5.0 - time * 1.8))); }
        float d = max(number((u - vec2(0.10, 0.14)) / vec2(0.30, 0.72), score.x), number((u - vec2(0.60, 0.14)) / vec2(0.30, 0.72), score.y));
        float edge = max(abs(u.x - 0.5) * 2.0, abs(u.y - 0.5) * 2.0); c = mix(c, vec3(1.0), d * 0.96) + step(0.965, edge) * 0.35;
        gl_FragColor = vec4(c * led * 1.35, 1.0); ${END}
      }`,
  });
  const cube = BARS[2]!;
  const half = cube.x1 + 0.08;
  const plane = (w: number, h: number, x: number, y: number, z: number, r: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), boardMat); m.position.set(x, y, z); m.rotation.y = r; m.layers.enable(MIRRORED); group.add(m); };
  for (let i = 0; i < 4; i += 1) plane(7.4, 5.2, Math.sin((i * Math.PI) / 2) * half, 30, Math.cos((i * Math.PI) / 2) * half, (i * Math.PI) / 2);
  for (const s of [-1, 1]) plane(24.8, 12.2, 0, 31.1, s * (Z + 0.05), s < 0 ? 0 : Math.PI);

  /* ------------------------------------------------ goals: a net that gives way, and a curtain of light in the mouth */
  const nets = [-1, 1].map((s, i) => {
    const hit = { value: new THREE.Vector4(0, 0, 0, 99) };
    // What lies over the picture adds up in true light with "Ultra": a paler net and a deeper curtain keep the colour of the team.
    const deep = quality.ultra ? { DEEP: '' } : {};
    const uniforms = { ...shared, tone: { value: teams[i]! }, hit };
    const net = new THREE.ShaderMaterial({
      uniforms, defines: deep, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `uniform vec4 hit; varying vec2 u; ${VARY} void main() { u = uv; vec4 p = modelMatrix * vec4(position, 1.0); float d = distance(p.xyz, hit.xyz); p.z += sign(p.z) * exp(-d * d * 0.018) * 3.4 * exp(-hit.w * 1.6) * cos(hit.w * 9.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`, // i18n-ignore: shader code
      fragmentShader: /* i18n-ignore: shader code */ `uniform vec3 tone; varying vec2 u; ${VARY} void main() { vec2 f = abs(fract(u) - 0.5); float e = fwidth(u.x) + fwidth(u.y); float k = smoothstep(0.455 - e, 0.47, max(f.x, f.y)); gl_FragColor = vec4(mix(tone, vec3(1.0), 0.55) * 0.9, k * 0.62 * clamp(1.6 - e * 2.0, 0.25, 1.0));
        #ifdef DEEP
        gl_FragColor = vec4(mix(tone, vec3(1.0), 0.2) * 0.8, gl_FragColor.a * 0.55);
        #endif
        ${END} }`, // i18n-ignore: shader code
    });
    const cells = 1.1;
    const sheet = (w: number, h: number, seg: number) => { const g = new THREE.PlaneGeometry(w, h, seg, Math.round(seg * 0.6)); const uv = g.attributes.uv as THREE.BufferAttribute; for (let n = 0; n < uv.count; n += 1) uv.setXY(n, uv.getX(n) * Math.round(w / cells), uv.getY(n) * Math.round(h / cells)); return g; };
    const back = new THREE.Mesh(sheet(GOAL.half * 2, GOAL.high, 26), net); back.position.set(0, GOAL.high / 2, s * (Z + GOAL.deep - 1.2));
    const roof = new THREE.Mesh(sheet(GOAL.half * 2, GOAL.deep, 12).rotateX(Math.PI / 2), net); roof.position.set(0, GOAL.high - 0.15, s * (Z + GOAL.deep / 2));
    const sides = [-1, 1].map((q) => { const m = new THREE.Mesh(sheet(GOAL.deep, GOAL.high, 12).rotateY(Math.PI / 2), net); m.position.set(q * (GOAL.half - 0.12), GOAL.high / 2, s * (Z + GOAL.deep / 2)); return m; });
    const curtain = new THREE.Mesh(new THREE.PlaneGeometry(GOAL.half * 2, GOAL.high), new THREE.ShaderMaterial({
      uniforms, defines: deep, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 u; ${VARY} void main() { u = uv; ${WORLD} }`, // i18n-ignore: shader code
      fragmentShader: /* i18n-ignore: shader code */ `uniform vec3 tone; uniform vec4 hit; uniform vec4 ball; uniform float time; varying vec2 u; ${VARY}
        void main() { float low = pow(1.0 - u.y, 3.0); float edge = pow(max(abs(u.x - 0.5) * 2.0, u.y), 9.0); float scan = 0.5 + 0.5 * sin(w.y * 5.0 - time * 3.0); float r = distance(w.xy, hit.xy); float wave = exp(-abs(r - hit.w * 26.0) * 0.5) * exp(-hit.w * 1.3);
          float near = exp(-max(0.0, distance(w, ball.xyz) - ball.w) * 0.22); gl_FragColor = vec4(tone * (low * 0.34 + edge * 0.34 + 0.035 * scan + near * (0.18 + 0.12 * scan) + wave * 1.6), 1.0);
        #ifdef DEEP
        gl_FragColor.rgb *= tone * 0.7;
        #endif
        ${END} }`,
    }));
    curtain.position.set(0, GOAL.high / 2, s * Z);
    curtain.renderOrder = 6;
    for (const m of [back, roof, ...sides]) { m.renderOrder = 3; m.frustumCulled = false; }
    group.add(back, roof, ...sides, curtain);
    return { hit, s };
  });

  /* ------------------------------------------------ the picture upside down for the wet ground */
  const under = new THREE.PerspectiveCamera();
  under.layers.set(MIRRORED);
  const [at, to, up] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  const seam = new THREE.Color(style.seam);
  const fire = new THREE.Color('#FF7A22');
  let wet = mirror !== null;
  let time = 0;
  let turn = 0;
  return {
    group,
    shine: ground.shine.value,
    haze: shared.haze.value,
    /** The baked light of the ground under a place. */
    lightAt(x: number, z: number, out: THREE.Color): THREE.Color {
      const row = SHINE[Math.max(0, Math.min(SHINE.length - 1, Math.floor((z + 88) / 4)))]!;
      const i = Math.max(0, Math.min(15, Math.floor((x + 32) / 4))) * 3;
      const v = (n: number) => (SIGN_LIST.indexOf(row[i + n]!) / 61) * RANGE;
      return out.setRGB(v(0), v(1), v(2));
    },
    hit(team: number, x: number, y: number) { const n = nets[team]!; n.hit.value.set(x, y, n.s * (Z + GOAL.deep - 1.2), 0); },
    update(dt: number, s: StreetState) {
      time += dt;
      shared.time.value = time % 1000;
      shared.ball.value.set(s.ball.x, s.ball.y, s.ball.z, s.radius);
      shared.ballTone.value.copy(seam).lerp(fire, Math.min(1, s.hot * 1.4)).multiplyScalar(s.radius < 0.5 ? 0 : 1.1 + s.hot * 2.6);
      shared.cheer.value.set(s.scorer === 1 ? s.cheer : 0, s.scorer === 0 ? s.cheer : 0);
      boardMat.uniforms.score!.value.set(s.score[0], s.score[1]);
      boardMat.uniforms.win!.value.set(s.cheer > 0.25 && s.scorer >= 0 ? 1 : 0, s.scorer);
      for (const n of nets) n.hit.value.w += dt;
      for (let i = 0; i < 8; i += 1) { const f = s.feet[i]; ground.feet.value[i]!.set(f ? f[0] : 0, f ? f[1] : 0, f ? f[2] : 99); }
    },
    /** Draws what the wet ground shows. Every second picture is enough: it is blurred. With "Ultra" first the shadows around what the camera looks at. */
    reflect(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, near: { x: number; z: number }) {
      cast?.draw(renderer, scene, near.x, near.z);
      if (!mirror || !wet) return;
      turn += 1;
      at.setFromMatrixPosition(camera.matrixWorld);
      to.set(0, 0, -1).transformDirection(camera.matrixWorld);
      if (turn % 2 === 0 && turn > 4) return;
      under.position.set(at.x, -at.y, at.z);
      up.set(0, 1, 0);
      under.up.copy(up);
      under.lookAt(at.x + to.x, -at.y - to.y, at.z + to.z);
      under.projectionMatrix.copy(camera.projectionMatrix);
      under.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
      under.updateMatrixWorld();
      ground.seenBy.value.copy(bias).multiply(under.projectionMatrix).multiply(under.matrixWorldInverse);
      floor.visible = false;
      const before = renderer.getRenderTarget();
      renderer.setRenderTarget(mirror);
      renderer.clear();
      renderer.render(scene, under);
      renderer.setRenderTarget(before);
      floor.visible = true;
    },
    lighten() { wet = false; ground.wet.value = 0; },
    dispose() { mirror?.dispose(); cast?.dispose(); ground.shine.value.dispose(); for (const x of [tiles, light, signs, asphalt, digits]) x.dispose(); },
  };
}
