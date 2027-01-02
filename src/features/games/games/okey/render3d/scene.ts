import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

import { softCard } from '../../../kit/cards3d/sheet';
import { loadPicture } from '../../../kit/stage/assets';
import type { StageScene } from '../../../kit/stage/Stage3D';
import { disposeScene, lightStudio } from '../../../kit/stage/studio';
import { CELLS, RACK_TILE, RACK_Y, type Tile3 } from '../client/model3d.ts';
import { FOV, TILE_L, TILE_T, type Cam, type FarRack, type Table3 } from '../client/view3d.ts';
import type { RackLook, TileLook } from '../skins.ts';
import type { OkeyTheme } from '../themes.ts';

const FACES = require('../../../../../../assets/okey/faces.png') as number;
const FELT = require('../../../../../../assets/games/textures/felt.jpg') as number;

/** How long the camera moves and a tile flies, seconds. */
export const MOVE_S = 0.65;
const FLY_S = 0.36;
/** Most tiles ever drawn: all of a hand. */
const MOST = 190;

export interface OkeySceneStyle { theme: OkeyTheme; rack: RackLook; tile: TileLook; back: readonly [string, string]; inks: Readonly<Record<number, string>>; gold: string; owners: readonly string[] }
export interface OkeyScene extends StageScene {
  /** The table for this size of the screen. */
  table(t: Table3, field: { lanes: readonly number[]; pairs: readonly number[]; cols: number; rows: number } | null): void;
  tiles(list: readonly Tile3[], fresh: boolean): void;
  aim(cam: Cam, /** The others' racks stand at the table. */ racks: boolean, still: boolean): void;
}

interface Body { goal: Tile3; at: THREE.Vector3; turn: THREE.Quaternion; size: number; fly: { at: THREE.Vector3; turn: THREE.Quaternion; size: number; t: number } | null }

const rgba = (css: string): { c: THREE.Color; a: number } => {
  const m = /^rgba\((\d+),(\d+),(\d+),([\d.]+)\)$/.exec(css);
  if (m) return { c: new THREE.Color(Number(m[1]) / 255, Number(m[2]) / 255, Number(m[3]) / 255).convertSRGBToLinear(), a: Number(m[4]) };
  return css.length === 9 ? { c: new THREE.Color(css.slice(0, 7)), a: parseInt(css.slice(7), 16) / 255 } : { c: new THREE.Color(css), a: 1 };
};
const smooth = (t: number): number => t * t * (3 - 2 * t);

function rounded(w: number, h: number, r: number, into: THREE.Path | THREE.Shape): typeof into {
  const [x, y] = [-w / 2, -h / 2];
  into.moveTo(x + r, y);
  into.lineTo(x + w - r, y); into.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  into.lineTo(x + w, y + h - r); into.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  into.lineTo(x + r, y + h); into.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  into.lineTo(x, y + r); into.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return into;
}

/** The body of the tiles: ivory above, the darker half below, and on top what is printed on it. All tiles are one drawing. */
function tileMaterial(faces: THREE.Texture, s: OkeySceneStyle, shiny: boolean): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: shiny ? 0.4 : 0.62, envMapIntensity: 0.5 });
  mat.onBeforeCompile = (x) => {
    Object.assign(x.uniforms, { faces: { value: faces }, rearA: { value: new THREE.Color(s.back[0]) }, rearB: { value: new THREE.Color(s.back[1]) } });
    x.vertexShader = x.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float cell; attribute vec4 ink; attribute vec3 foot; varying float vCell; varying vec4 vInk; varying vec3 vFoot; varying vec3 vOn; varying float vTop;') // i18n-ignore: shader
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vCell = cell; vInk = ink; vFoot = foot; vOn = position / vec3(1.0, ${TILE_T.toFixed(3)}, ${TILE_L.toFixed(3)}); vTop = normal.y;`); // i18n-ignore: shader
    x.fragmentShader = x.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D faces; uniform vec3 rearA; uniform vec3 rearB; varying float vCell; varying vec4 vInk; varying vec3 vFoot; float vMask; varying vec3 vOn; varying float vTop;') // i18n-ignore: shader
      // `ink.a`: 1 printed, 2 the coloured back of the pile. i18n-ignore: shader
      .replace('#include <map_fragment>', /* i18n-ignore: shader */ `
        vec2 on = clamp(vOn.xz + 0.5, 0.004, 0.996);
        float n = floor(vCell + 0.5);
        float mask = texture2D(faces, (vec2(mod(n, ${CELLS}.0), floor(n / ${CELLS}.0)) + on) / vec2(${CELLS}.0, 2.0)).r;
        vMask = 0.0;
        vec3 body = vOn.y < -0.02 ? vFoot : diffuseColor.rgb;
        if (vTop > 0.5 && vInk.a > 0.5) {
          vec2 rim = abs(vOn.xz) * 2.0;
          float in1 = step(max(rim.x, rim.y * 1.02), 0.84);
          if (vInk.a > 1.5) body = mix(body, mix(rearA, rearB, on.y), in1);
          body = mix(body, vInk.rgb, mask);
          vMask = mask * (vInk.a > 1.5 ? 0.0 : 0.85);
        }
        diffuseColor.rgb = body;`)
      // the print keeps the colours of the flat table, whatever light falls on it. i18n-ignore: shader
      .replace('#include <colorspace_fragment>', 'gl_FragColor.rgb = mix(gl_FragColor.rgb, vInk.rgb, vMask);\n#include <colorspace_fragment>');
  };
  mat.customProgramCacheKey = () => 'okey-tile';
  return mat;
}

/** The Okey table seen from my chair: the cloth of the theme, the racks of the three others, every tile on the table. My own rack is drawn over it by the app. */
export async function createOkeyScene(renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }, s: OkeySceneStyle, motion: boolean): Promise<OkeyScene> {
  const scene = new THREE.Scene();
  const [light, mid, dark] = s.theme.cloth;
  const unlight = lightStudio(renderer, scene, { background: dark, key: '#FFF6E8', rim: light, sky: '#FFFFFF', ground: mid, glow: 0.55, keyPower: 1.9 }, quality.reflections);
  const [faces, felt] = await Promise.all([loadPicture(FACES, { color: false }), loadPicture(FELT, { color: false, repeat: 1 })]);
  felt.wrapS = felt.wrapT = THREE.RepeatWrapping;
  const camera = new THREE.PerspectiveCamera(FOV, 2, 4, 400);

  // ---- tiles and their shadows ----
  const shape = new RoundedBoxGeometry(1, TILE_T, TILE_L, quality.detail < 0.8 ? 1 : 2, 0.1);
  const mat = tileMaterial(faces, s, quality.reflections);
  const geo = shape as THREE.BufferGeometry;
  const cell = new THREE.InstancedBufferAttribute(new Float32Array(MOST), 1);
  const ink = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
  geo.setAttribute('cell', cell);
  geo.setAttribute('ink', ink);
  const foot = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 3), 3);
  geo.setAttribute('foot', foot);
  const tiles = new THREE.InstancedMesh(geo, mat, MOST);
  tiles.setColorAt(0, new THREE.Color('#FFFFFF'));
  const shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: softCard(0.45), color: '#000000', transparent: true, opacity: 0.42, depthWrite: false }), MOST);
  for (const m of [tiles, shade]) { m.frustumCulled = false; scene.add(m); }
  shade.renderOrder = 2;

  // ---- what depends on the size of the screen ----
  let ground = new THREE.Group();
  const rackAt: { group: THREE.Group; rel: 1 | 2 | 3; home: FarRack }[] = [];
  const bodyMat = new THREE.MeshStandardMaterial({ color: s.rack.body[1], roughness: 0.34, envMapIntensity: 0.8 });
  // the rim of the table is of its cloth's colour and dull: no bright line round the picture
  const rimMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(mid).lerp(new THREE.Color(dark), 0.6), roughness: 0.95, envMapIntensity: 0.15 });
  const lipMat = new THREE.MeshBasicMaterial({ color: s.rack.lip[1], toneMapped: false });
  const clothMat = new THREE.MeshBasicMaterial({ vertexColors: true, map: felt, toneMapped: false });
  clothMat.onBeforeCompile = (x) => { x.fragmentShader = x.fragmentShader.replace('#include <map_fragment>', `diffuseColor.rgb *= 1.0 + (texture2D(map, vMapUv).g - 0.45) * ${(0.5 + s.theme.felt * 2).toFixed(2)};`); }; // i18n-ignore: shader
  const markMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false });

  const blobMat = new THREE.MeshBasicMaterial({ map: softCard(0.5), color: '#000000', transparent: true, opacity: 0.45, depthWrite: false });

  function rackMesh(r: FarRack): THREE.Group {
    const g = new THREE.Group();
    const p = new THREE.Shape();
    // seen from the side: the front, towards its owner, leans back and the tiles stand behind a low lip; the back is low, so that the table sees the backs of the tiles
    for (const [i, [x, y]] of ([[1.0, 0], [0.9, 0.34], [0.42, 0.62], [0.3, 0.62], [0.1, 1.02], [-0.35, 1.02], [-0.95, 0.3], [-1, 0]] as const).entries()) { if (i === 0) p.moveTo(x, y); else p.lineTo(x, y); }
    const body = new THREE.ExtrudeGeometry(p, { depth: r.long, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.07, bevelSegments: 2 });
    body.translate(0, 0.05, -r.long / 2).rotateY(-Math.PI / 2);
    const lip = new THREE.BoxGeometry(r.long - 0.3, 0.09, 0.14).translate(0, 0.72, 0.42);
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(r.long + 1.6, 3.6).rotateX(-Math.PI / 2).translate(0.15, 0.015, 0.25), blobMat);
    blob.renderOrder = 1;
    g.add(new THREE.Mesh(body, bodyMat), new THREE.Mesh(lip, lipMat), blob);
    g.position.set(r.x, 0, r.z);
    g.rotation.y = r.yaw;
    return g;
  }

  let racksIn = 1;
  let racksGoal = 1;
  let cam: Cam | null = null;
  let move: { from: Cam; to: Cam; was: number; t: number } | null = null;
  let dirty = true;
  const bodies = new Map<string, Body>();
  let order: Body[] = [];
  const spots = new Map<0 | 1 | 2 | 3, THREE.Vector3>();

  const put = (c: Cam) => {
    camera.position.set(0, Math.sin(c.pitch) * c.dist, c.z + Math.cos(c.pitch) * c.dist);
    camera.lookAt(0, 0, c.z);
    camera.near = Math.max(1, c.dist - 45);
    camera.far = c.dist + 90;
    camera.updateProjectionMatrix();
  };

  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const LEAN = 1.16;
  const aimTile = (g: Tile3, at: THREE.Vector3, turn: THREE.Quaternion) => {
    const half = (TILE_T * g.size) / 2;
    if (g.yaw === undefined) { at.set(g.x, g.y + half, g.z); turn.identity(); return; }
    // on a far rack: leaning against it, its face to its owner
    e.set(LEAN, g.yaw, 0, 'YXZ');
    turn.setFromEuler(e);
    at.set(0.0, RACK_Y + (TILE_L * RACK_TILE) / 2, 0.16).applyAxisAngle(THREE.Object3D.DEFAULT_UP, g.yaw);
    at.x += g.x; at.z += g.z;
    const r = rackAt.find((x) => x.home.yaw === g.yaw);
    if (r) { at.x += r.group.position.x - r.home.x; at.z += r.group.position.z - r.home.z; }
  };
  const inks = new Map<Tile3['ink'], [THREE.Color, number]>([
    ...([0, 1, 2, 3] as const).map((i) => [i, [new THREE.Color(s.inks[i]), 1]] as [Tile3['ink'], [THREE.Color, number]]),
    ['back', [new THREE.Color(s.tile.backLine), 2]], ['plain', [new THREE.Color(s.tile.edgeDark), 1]], ['hidden', [new THREE.Color(s.tile.edgeDark), 0]],
  ]);
  const plain = new THREE.Color(s.tile.edgeDark);
  const owners = s.owners.map((c) => new THREE.Color(c));
  const ivory = new THREE.Color(s.tile.faceMid);
  const gold = new THREE.Color(s.gold);

  const o = new THREE.Object3D();
  const goal = new THREE.Vector3();
  const face = new THREE.Quaternion();
  return {
    scene, camera,
    table(t, field) {
      scene.remove(ground);
      ground.traverse((m) => { (m as THREE.Mesh).geometry?.dispose(); });
      ground = new THREE.Group();
      rackAt.length = 0;
      const { x, z1, z2 } = t.edge;
      const [w, h] = [x * 2, z2 - z1];
      // the cloth: light in the middle, dark towards the edges, as on the flat table
      const cloth = new THREE.PlaneGeometry(w, h, 24, 16).rotateX(-Math.PI / 2).translate(0, 0, (z1 + z2) / 2);
      const pos = cloth.attributes.position!;
      const col = new Float32Array(pos.count * 3);
      const uv = cloth.attributes.uv!;
      const [a, b, c] = [new THREE.Color(light), new THREE.Color(mid), new THREE.Color(dark)];
      const v = new THREE.Color();
      for (let i = 0; i < pos.count; i += 1) {
        const d = Math.hypot(pos.getX(i) / (w * 0.56), (pos.getZ(i) - 3) / 22);
        if (d < 0.58) v.lerpColors(a, b, d / 0.58); else v.lerpColors(b, c, Math.min(1, (d - 0.58) / 0.5));
        v.toArray(col, i * 3);
        uv.setXY(i, pos.getX(i) / 12, pos.getZ(i) / 12);
      }
      cloth.setAttribute('color', new THREE.BufferAttribute(col, 3));
      ground.add(new THREE.Mesh(cloth, clothMat));
      // the wooden frame of the table
      const ring = rounded(w + 2.2, h + 2.2, 4, new THREE.Shape()) as THREE.Shape;
      ring.holes.push(rounded(w - 0.4, h - 0.4, 3, new THREE.Path()) as THREE.Path);
      const frame = new THREE.ExtrudeGeometry(ring, { depth: 1.1, bevelEnabled: true, bevelSize: 0.28, bevelThickness: 0.28, bevelSegments: 3, curveSegments: 8 });
      frame.rotateX(-Math.PI / 2).translate(0, -0.9, (z1 + z2) / 2);
      ground.add(new THREE.Mesh(frame, rimMat));
      if (field) {
        const p: number[] = [];
        const k: number[] = [];
        const quad = (x1: number, za: number, x2: number, zb: number, css: string) => {
          const { c: q4, a: al } = rgba(css);
          for (const [qx, qz] of [[x1, za], [x1, zb], [x2, zb], [x1, za], [x2, zb], [x2, za]] as const) { p.push(qx, 0.01, qz); k.push(q4.r, q4.g, q4.b, al); }
        };
        const low = field.rows * TILE_L;
        const parts = [{ at: field.lanes[0]!, cols: field.cols * 2 }, { at: field.pairs[0]!, cols: field.pairs.length * 2 }];
        for (const { at, cols } of parts) {
          quad(at - 0.15, -0.15, at + cols + 0.15, low + 0.15, s.theme.field);
          for (let i = 1; i < cols; i += 1) quad(at + i - 0.03, 0, at + i + 0.03, low, s.theme.grid);
          for (let i = 1; i < field.rows; i += 1) quad(at, i * TILE_L - 0.03, at + cols, i * TILE_L + 0.03, s.theme.grid);
          for (const [x1, za, x2, zb] of [[at - 0.2, -0.2, at + cols + 0.2, -0.12], [at - 0.2, low + 0.12, at + cols + 0.2, low + 0.2], [at - 0.2, -0.12, at - 0.12, low + 0.12], [at + cols + 0.12, -0.12, at + cols + 0.2, low + 0.12]] as const) quad(x1, za, x2, zb, s.theme.lineSoft);
        }
        for (const at of [field.lanes[1]!, ...field.pairs.slice(1)]) quad(at - 0.07, 0, at + 0.07, low, s.theme.line);
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(k, 4));
        const marks = new THREE.Mesh(g, markMat);
        marks.renderOrder = 1;
        ground.add(marks);
      }
      if (t.racks) for (const rel of [1, 2, 3] as const) { const group = rackMesh(t.racks[rel]); rackAt.push({ group, rel, home: t.racks[rel] }); ground.add(group); }
      spots.set(0, new THREE.Vector3(0, 2, z2 - 2));
      for (const r of rackAt) spots.set(r.rel, new THREE.Vector3(r.home.x, 1.6, r.home.z));
      scene.add(ground);
      dirty = true;
    },
    tiles(list, fresh) {
      dirty = true;
      const keep = new Set<string>();
      order = list.slice(0, MOST).map((g) => {
        keep.add(g.key);
        const old = bodies.get(g.key);
        const flies = motion && !fresh;
        if (!old) {
          const b: Body = { goal: g, at: new THREE.Vector3(), turn: new THREE.Quaternion(), size: g.size, fly: null };
          aimTile(g, b.at, b.turn);
          const from = g.from === undefined ? undefined : spots.get(g.from);
          if (flies && from) { b.at.copy(from); b.fly = { at: from.clone(), turn: b.turn.clone(), size: RACK_TILE, t: 0 }; b.size = RACK_TILE; }
          bodies.set(g.key, b);
          return b;
        }
        const moved = Math.hypot(old.goal.x - g.x, old.goal.z - g.z) > 0.02 && g.yaw === undefined;
        old.goal = g;
        if (moved && flies) old.fly = { at: old.at.clone(), turn: old.turn.clone(), size: old.size, t: 0 };
        else if (!old.fly || !flies) { old.fly = null; old.size = g.size; }
        return old;
      });
      for (const key of bodies.keys()) if (!keep.has(key)) bodies.delete(key);
    },
    aim(to, racks, still) {
      racksGoal = racks ? 1 : 0;
      dirty = true;
      if (!cam || still || !motion) { cam = to; move = null; racksIn = racksGoal; put(to); return; }
      if (move && move.to.dist === to.dist && move.to.pitch === to.pitch && move.to.z === to.z) return;
      if (!move && to.dist === cam.dist && to.pitch === cam.pitch && to.z === cam.z) return;
      move = { from: cam, to, was: racksIn, t: 0 };
    },
    update(dt) {
      let more = dirty;
      dirty = false;
      if (move) {
        move.t = Math.min(1, move.t + dt / MOVE_S);
        const k = smooth(move.t);
        cam = { pitch: move.from.pitch + (move.to.pitch - move.from.pitch) * k, dist: move.from.dist * (move.to.dist / move.from.dist) ** k, z: move.from.z + (move.to.z - move.from.z) * k };
        racksIn = move.was + (racksGoal - move.was) * k;
        put(cam);
        if (move.t >= 1) move = null;
        more = true;
      }
      // on my turn the others' racks leave the table: my buttons stand there
      for (const r of rackAt) {
        const out = (1 - racksIn) * 8;
        r.group.position.set(r.home.x + (r.rel === 1 ? out : r.rel === 3 ? -out : 0), 0, r.home.z - (r.rel === 2 ? out : 0));
        r.group.visible = racksIn > 0.02;
      }
      let n = 0;
      for (const b of order) {
        const g = b.goal;
        if (g.yaw !== undefined && racksIn <= 0.02) continue;
        aimTile(g, goal, face);
        if (b.fly) {
          const f = b.fly;
          f.t = Math.min(1, f.t + dt / FLY_S);
          const k = smooth(f.t);
          b.at.lerpVectors(f.at, goal, k);
          b.at.y += Math.sin(Math.PI * f.t) * 2.2;
          b.turn.slerpQuaternions(f.turn, face, k);
          b.size = f.size + (g.size - f.size) * k;
          if (f.t >= 1) b.fly = null;
          more = true;
        } else { b.at.copy(goal); b.turn.copy(face); b.size = g.size; }
        o.position.copy(b.at);
        o.quaternion.copy(b.turn);
        o.scale.setScalar(b.size);
        o.updateMatrix();
        tiles.setMatrixAt(n, o.matrix);
        tiles.setColorAt(n, g.gold ? gold : ivory);
        const [c, kind] = inks.get(g.ink)!;
        cell.setX(n, g.cell);
        ink.setXYZW(n, c.r, c.g, c.b, kind);
        const f = (g.owner === undefined ? undefined : owners[g.owner]) ?? plain;
        foot.setXYZ(n, f.r, f.g, f.b);
        const lift = Math.max(0, b.at.y - g.y - (TILE_T * g.size) / 2);
        q.identity();
        o.quaternion.copy(q);
        o.position.set(b.at.x + 0.06 * b.size + lift * 0.2, 0.02 + g.y, b.at.z + 0.1 * b.size + lift * 0.1);
        // what stands on a rack has the shadow of the rack
        o.scale.set(g.yaw === undefined ? b.size * (1.3 + lift * 0.1) : 0, 1, b.size * TILE_L * (1.24 + lift * 0.1));
        o.updateMatrix();
        shade.setMatrixAt(n, o.matrix);
        n += 1;
      }
      tiles.count = shade.count = n;
      tiles.instanceMatrix.needsUpdate = shade.instanceMatrix.needsUpdate = cell.needsUpdate = foot.needsUpdate = ink.needsUpdate = true;
      if (tiles.instanceColor) tiles.instanceColor.needsUpdate = true;
      return more;
    },
    dispose() {
      for (const m of [bodyMat, rimMat, lipMat, clothMat, markMat, blobMat]) m.dispose();
      blobMat.map?.dispose();
      unlight();
      disposeScene(scene);
      faces.dispose();
      felt.dispose();
    },
  };
}
