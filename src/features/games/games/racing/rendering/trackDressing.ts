import * as T from 'three';

import { hash01 } from '../engine/math';
import type { QualityProfile } from '../engine/quality';
import type { TrackDef } from '../engine/tracks';
import { pointAt, type Track } from '../engine/trackGeometry';
import type { RacingAssets } from './assets';
import { box, colored, merge, type RGB } from './materials';
import { OUTPUT_GLSL, SCENE_GLSL, solidMaterial, withScene, type SceneUniforms } from './shading';

/**
 * Track dressing (phase 5): a grandstand with a crowd after the finish line, flags on the straights and chevron boards on the
 * outside of sharp corners. All of it stands behind the barriers (the cars never reach it) and is one vertex-coloured mesh;
 * the crowd (instanced people who jump) and the advert boards are one draw call each. The amount follows the quality level
 * (`propDensity`); the grandstand is always there.
 */

export interface TrackDressing {
  group: T.Group;
  triangles: number;
  dispose(): void;
}

/** The grandstand: along the track from `from` to `to` (m after the line: every lap ends with it in view), right side, behind the barrier. */
export const STAND = { from: 12, to: 66, gap: 2, rows: 6, rowDepth: 1.1, rowRise: 0.45 } as const;
const STAND_DEPTH = STAND.gap + STAND.rows * STAND.rowDepth + 1;

/** Whether a prop at track sample `i`, `d` metres from the centre line, would stand inside the grandstand (environment.ts asks). */
export function inStand(track: Track, i: number, d: number, radius: number): boolean {
  const s = i * track.spacing;
  const fromLine = s > track.length / 2 ? s - track.length : s;
  if (fromLine < STAND.from - 6 || fromLine > STAND.to + 6) return false;
  return d < track.width[i]! / 2 + track.shape.shoulder + STAND_DEPTH + radius;
}

const CROWD: readonly RGB[] = [
  [0.75, 0.12, 0.1],
  [0.1, 0.3, 0.75],
  [0.9, 0.75, 0.15],
  [0.85, 0.85, 0.85],
  [0.15, 0.55, 0.25],
  [0.55, 0.2, 0.6],
  [0.95, 0.45, 0.1],
  [0.1, 0.1, 0.12],
];

export function buildTrackDressing(def: TrackDef, track: Track, quality: QualityProfile, groundAt: (x: number, z: number) => number, assets: RacingAssets, scene: SceneUniforms): TrackDressing {
  const look = def.look;
  const density = quality.propDensity;
  const parts: T.BufferGeometry[] = [];
  const crowd: { m: T.Matrix4; c: RGB }[] = [];
  const boards: { m: T.Matrix4; cell: readonly number[] }[] = [];
  const concrete: RGB = look.kind === 'neo' ? [0.2, 0.21, 0.3] : look.kind === 'city' ? [0.4, 0.4, 0.43] : look.kind === 'canyon' || look.kind === 'desert' ? [0.5, 0.36, 0.26] : [0.38, 0.36, 0.33];
  const steel: RGB = [0.22, 0.23, 0.26];
  const accent: RGB = { city: [0.55, 0.12, 0.6], neo: [0.06, 0.4, 0.75], coast: [0.05, 0.45, 0.6], forest: [0.12, 0.38, 0.16], canyon: [0.7, 0.25, 0.08], desert: [0.75, 0.5, 0.1] }[look.kind] as [number, number, number];
  const flagColours: readonly RGB[] = look.night ? [[0.3, 0.03, 0.16], [0.02, 0.2, 0.3], [0.24, 0.24, 0.28]] : [[0.8, 0.12, 0.1], accent, [0.9, 0.6, 0.12]];
  const ok = (i: number) => !track.tunnel[i] && !track.bridge[i];
  /** A point `lat` metres to the right of the centre line (negative: left) at distance `s`, and the heading there. */
  const at = (s: number, lat: number) => {
    const p = pointAt(track, s);
    return { x: p.x - p.tz * lat, y: p.y + p.bank * lat, z: p.z + p.tx * lat, tx: p.tx, tz: p.tz, yaw: Math.atan2(p.tx, p.tz), half: p.width / 2 };
  };
  const index = (s: number) => ((Math.floor(s / track.spacing) % track.n) + track.n) % track.n;
  const barrier = (half: number) => half + track.shape.shoulder;

  /** Foot of the stand: the ground, on the motorway of the mega city its own thick floor. */
  const under = (x: number, z: number, y: number) => (look.kind === 'neo' ? y - 2 : Math.min(groundAt(x, z), y) - 0.5);

  // ---------- Grandstand after the line, on the side where the ground is lower (not dug into a hillside) ----------
  const seg = 2;
  let rise = 0;
  for (let s = STAND.from; s < STAND.to; s += 6) {
    const b = at(s, 0);
    const out = barrier(b.half) + STAND.gap + 4;
    const r = at(s, out),
      l = at(s, -out);
    rise += groundAt(r.x, r.z) - groundAt(l.x, l.z);
  }
  const standSide = rise <= 0 ? 1 : -1;
  for (let s = STAND.from; s < STAND.to; s += seg) {
    const sc = s + seg / 2;
    const base = at(sc, 0);
    if (!ok(index(sc))) continue;
    const edge = barrier(base.half) + STAND.gap;
    for (let r = 0; r < STAND.rows; r++) {
      const lat = edge + (r + 0.5) * STAND.rowDepth;
      const p = at(sc, standSide * lat);
      const top = base.y + 0.5 + (r + 1) * STAND.rowRise;
      const ground = under(p.x, p.z, base.y);
      parts.push(box(STAND.rowDepth, top - ground, seg + 0.02, p.x, (top + ground) / 2, p.z, r % 2 ? concrete : [concrete[0] * 0.9, concrete[1] * 0.9, concrete[2] * 0.9], 0, base.yaw));
      // The crowd: one block per seat, some seats empty (fewer people on lower quality).
      for (let k = 0; k < 3; k++) {
        const h = hash01(s * 7.31 + r * 13.7 + k * 3.1);
        if (h > 0.35 + 0.6 * density) continue;
        const along = sc - seg / 2 + (k + 0.5) * (seg / 3);
        const q = at(along, standSide * (lat + 0.15));
        const c = CROWD[Math.floor(hash01(h * 91.7) * CROWD.length)]!;
        crowd.push({ m: new T.Matrix4().compose(new T.Vector3(q.x, top, q.z), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), base.yaw + (standSide * Math.PI) / 2 + (hash01(h * 17) - 0.5) * 0.7), new T.Vector3(1, 0.9 + 0.22 * hash01(h * 31), 1)), c });
      }
    }
    // Back wall and a roof on posts every 8 m.
    const back = at(sc, standSide * (edge + STAND.rows * STAND.rowDepth + 0.15));
    const roofY = base.y + 0.5 + STAND.rows * STAND.rowRise + 3.2;
    const backGround = under(back.x, back.z, base.y);
    parts.push(box(0.3, roofY - backGround, seg + 0.02, back.x, (roofY + backGround) / 2, back.z, concrete, 0, base.yaw));
    const roof = at(sc, standSide * (edge + (STAND.rows * STAND.rowDepth) / 2));
    parts.push(box(STAND.rows * STAND.rowDepth + 1.2, 0.18, seg + 0.02, roof.x, roofY, roof.z, accent, 0, base.yaw));
    if (Math.round(s - STAND.from) % 8 === 0) {
      const post = at(sc, standSide * (edge + 0.2));
      parts.push(box(0.2, roofY - base.y, 0.2, post.x, (roofY + base.y) / 2, post.z, steel, 0, base.yaw));
    }
  }

  // ---------- Flags on the straights, chevron boards on the outside of sharp corners ----------
  const yellow: RGB = [0.95, 0.72, 0.05];
  const black: RGB = [0.02, 0.02, 0.025];
  for (let s = 0; s < track.length; s += 6) {
    const i = index(s);
    if (!ok(i)) continue;
    const fromLine = s > track.length / 2 ? s - track.length : s;
    if (fromLine > -12 && fromLine < STAND.to + 10) continue; // the finish gantry and the grandstand
    const curve = track.curve[i]!;
    const edge = barrier(track.width[i]! / 2);
    if (Math.abs(curve) > 1 / 75 && Math.round(s) % 12 === 0) {
      if (hash01(s * 1.7) > 0.4 + 0.6 * density) continue;
      // Outside of the bend (curvature > 0 bends left, so the outside is on the right); arrows point the way the road turns.
      const side = curve > 0 ? 1 : -1;
      const p = at(s, side * (edge + 0.5));
      const y = p.y + 1.6;
      parts.push(box(0.12, 1.2, 0.12, p.x, p.y + 0.6, p.z, steel, 0, p.yaw));
      parts.push(box(0.08, 1.0, 2.6, p.x, y, p.z, yellow, 0, p.yaw));
      const face = at(s, side * (edge + 0.5) - side * 0.06);
      for (const dz of [-0.55, 0.45]) {
        for (const up of [1, -1]) {
          // ">" made of two strokes that meet toward the direction of travel (+z along the track).
          const sx = face.x + face.tx * (dz - 0.18),
            sz = face.z + face.tz * (dz - 0.18);
          parts.push(box(0.03, 0.5, 0.15, sx, y + up * 0.17, sz, black, up * -0.8, p.yaw));
        }
      }
    } else if (Math.abs(curve) < 1 / 250 && Math.round(s) % 36 === 0 && hash01(s * 0.37) < density) {
      for (const side of [-1, 1]) {
        const p = at(s, side * (edge + 1.2));
        const y0 = look.kind === 'neo' ? p.y - 1 : Math.min(groundAt(p.x, p.z), p.y);
        const c = flagColours[Math.floor(hash01(s * 3.3 + side) * flagColours.length)]!;
        parts.push(box(0.12, p.y + 7 - y0, 0.12, p.x, (p.y + 7 + y0) / 2, p.z, steel, 0, p.yaw));
        // The banner hangs from the pole toward the road, facing along the track.
        const f = at(s, side * (edge + 1.2 - 0.8));
        parts.push(box(1.5, 2.6, 0.05, f.x, p.y + 5.5, f.z, c, 0, p.yaw));
      }
    }
  }

  // ---------- Advert boards: roadside billboards and a row of boards on the front of the grandstand ----------
  const up = new T.Vector3(0, 1, 0);
  const board = (x: number, y: number, z: number, yaw: number, w: number, h: number, n: number) =>
    boards.push({ m: new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromAxisAngle(up, yaw), new T.Vector3(w, h, 1)), cell: [0, (n % 8) / 8, 0.5, 1 / 8] });
  const poles: T.Matrix4[] = [];
  let ad = 0;
  for (let s = 90; s < track.length - 60; s += look.night ? 210 : 260) {
    const i = index(s);
    if (!ok(i) || Math.abs(track.curve[i]!) > 1 / 160) continue;
    const side = ad % 2 ? 1 : -1;
    const p = at(s, side * (barrier(track.width[i]! / 2) + 5.2));
    const y = look.kind === 'neo' ? p.y - 1.5 : Math.max(groundAt(p.x, p.z), p.y - 3) - 0.2;
    poles.push(new T.Matrix4().compose(new T.Vector3(p.x, y, p.z), new T.Quaternion().setFromAxisAngle(up, p.yaw + Math.PI + side * 0.35), new T.Vector3(1, 1, 1)));
    const yaw = p.yaw + Math.PI + side * 0.35;
    board(p.x + Math.sin(yaw) * 0.62, y + 8.9, p.z + Math.cos(yaw) * 0.62, yaw, 7.5, 3.4, ad++);
  }
  for (let s = STAND.from + 2; s < STAND.to - 4; s += 9) {
    const p = at(s + 4, standSide * (barrier(at(s, 0).half) + STAND.gap - 0.1));
    if (ok(index(s))) board(p.x, p.y + 1.55, p.z, p.yaw + (standSide * Math.PI) / 2, 8.6, 1.0, ad++);
  }

  const group = new T.Group();
  const own: { dispose(): void }[] = [];
  let triangles = 0;
  if (crowd.length) {
    // One spectator: legs, torso, arms and head in a few triangles; everybody bounces a little in their own rhythm.
    const person = merge([
      colored(new T.CylinderGeometry(0.13, 0.15, 0.42, 5, 1, true).translate(0, 0.21, 0), [0.12, 0.13, 0.2]),
      colored(new T.CylinderGeometry(0.2, 0.15, 0.5, 6, 1).translate(0, 0.66, 0), [1, 1, 1]),
      colored(new T.BoxGeometry(0.56, 0.13, 0.13).translate(0, 0.78, 0.05), [0.95, 0.95, 0.95]),
      colored(new T.IcosahedronGeometry(0.125, 0).translate(0, 1.05, 0), [0.7, 0.46, 0.34]),
    ]);
    const mat = new T.ShaderMaterial({
      vertexShader: `attribute vec3 color; varying vec3 vC; varying vec3 vN; varying vec3 vW; uniform float clock;
void main(){ float seed = instanceMatrix[3].x * 3.1 + instanceMatrix[3].z * 1.7; vec3 p = position; float hop = max(0.0, sin(clock * (5.0 + fract(seed) * 3.0) + seed)); p.y += hop * 0.09 * step(0.35, fract(seed * 0.37)); if (abs(p.x) > 0.21) p.y += hop * 0.28;
 vC = color * (color.r > 0.9 ? instanceColor : vec3(1.0)); vN = normalize(mat3(instanceMatrix) * normal); vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `varying vec3 vC; varying vec3 vN; varying vec3 vW;
${SCENE_GLSL}
void main(){ vec3 n = normalize(vN); vec3 l = skyAmbient(n) + sunColor * max(dot(n, sunDir), 0.0) * 0.7 + night * vec3(0.55, 0.5, 0.6); gl_FragColor = vec4(applyFog(vC * l, distance(cameraPosition, vW)), 1.0);
${OUTPUT_GLSL} }`,
      uniforms: withScene(scene, {}),
    });
    const mesh = new T.InstancedMesh(person, mat, crowd.length);
    const c3 = new T.Color();
    crowd.forEach((p, k) => {
      mesh.setMatrixAt(k, p.m);
      mesh.setColorAt(k, c3.setRGB(p.c[0], p.c[1], p.c[2]));
    });
    mesh.computeBoundingSphere();
    group.add(mesh);
    own.push(person, mat, mesh);
    triangles += crowd.length * (person.getAttribute('position').count / 3);
  }
  if (boards.length && assets.textures.signs) {
    const g = new T.PlaneGeometry(1, 1);
    g.setAttribute('cell', new T.InstancedBufferAttribute(new Float32Array(boards.flatMap((b) => [...b.cell])), 4));
    const mat = new T.ShaderMaterial({
      vertexShader: `attribute vec4 cell; varying vec2 vUv; varying vec3 vW; void main(){ vUv = cell.xy + vec2(uv.x, 1.0 - uv.y) * cell.zw; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform sampler2D atlas; varying vec2 vUv; varying vec3 vW;
${SCENE_GLSL}
void main(){ vec3 t = texture2D(atlas, vUv).rgb; gl_FragColor = vec4(applyFog(vec3(0.02, 0.022, 0.03) + t * t * (night > 0.5 ? 2.6 : 1.5), distance(cameraPosition, vW)), 1.0);
${OUTPUT_GLSL} }`,
      uniforms: withScene(scene, { atlas: { value: assets.textures.signs } }),
    });
    const mesh = new T.InstancedMesh(g, mat, boards.length);
    boards.forEach((b, k) => mesh.setMatrixAt(k, b.m));
    mesh.computeBoundingSphere();
    group.add(mesh);
    own.push(g, mat, mesh);
    triangles += boards.length * 2;
  }
  const hoarding = assets.models.billboard?.near;
  if (poles.length && hoarding) {
    const mat = solidMaterial(scene, { map: assets.colour, tint: 0.7 });
    const mesh = new T.InstancedMesh(hoarding, mat, poles.length);
    poles.forEach((m, k) => mesh.setMatrixAt(k, m));
    mesh.computeBoundingSphere();
    group.add(mesh);
    own.push(mat, mesh);
  }
  let geo: T.BufferGeometry | null = null;
  const mat = solidMaterial(scene, { tint: 0.6 });
  if (parts.length) {
    geo = merge(parts);
    triangles += geo.getAttribute('position').count / 3;
    group.add(new T.Mesh(geo, mat));
  }
  return {
    group,
    triangles,
    dispose: () => {
      geo?.dispose();
      for (const o of own) o.dispose();
      mat.dispose();
    },
  };
}
