import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import type { Rack } from '../engine/assist.ts';
import type { TableMeld } from '../engine/melds.ts';
import type { TileId } from '../engine/tiles.ts';
import type { PlayerView } from '../engine/view.ts';
import { boardFields, boardOf } from '../client/board.ts';
import type { Board } from '../client/board.ts';
import { GRID_ROWS } from '../client/meldGrid.ts';
import type { GridPlan } from '../client/tableLayout.ts';
import { MELD_OWNER, TABLE_ART, TILE } from '../components/art.ts';
import { BACK_CELL, CELL_UV, cellOrigin, laidCell, tileCell } from './atlas.ts';
import { CAP_DEPTH, CAP_PROFILE, PROFILE, RACK_WIDTH, SLOT_COUNT, SLOT_STEP, TILE_D, TILE_H, TILE_W, liftedPose, slotPose } from './rackShape.ts';
import { introPitch, rackSlide, tileRise } from './intro.ts';
import { DEAL_STEP_MS, FLY_ARC, FLY_MS, LIFT_MS, SHIFT_MS, createTweens, sides } from './tween.ts';
import type { Move, Pose, Scale } from './tween.ts';
import type { Rel } from './tableScene.ts';
import {
  BOARD_PITCH, CAMERA_PITCH, CORNER_SCALE, INDICATOR_FRAME, INDICATOR_SPOT, MIDDLE_SCALE, PILE_SPOT, TABLE_L, TABLE_W, boardCamera, discardSpot, discardTiles, hiddenSlots,
  onCloth, pileTiles, pileTop, planCamera, rackSpot,
} from './tableScene.ts';

/**
 * The 3D Okey table drawn with three.js (docs/OKEY-3D.md). Classic Okey is seen from my seat: a wide table with a frame of dark oak, the
 * three other racks with the backs of their tiles, pile and indicator in the middle, the discards in the corners, the coffeehouse out of
 * focus behind. A 101 table is seen from above through a long lens: its tiles lie exactly under the places of the flat layout, column =
 * number, one group a row. My rack is a second picture over the bottom of the screen. Every tile is one instance of a rounded box whose
 * face comes from the atlas; painted contact shadows (no shadow maps, no point lights: phone budget). Rendered on demand by
 * `components/Table3D.tsx`; it also reports where things are on the screen, so the React Native layer can put touch targets over it.
 */
export interface Rect { x: number; y: number; w: number; h: number }

export interface SceneAssets {
  atlas: THREE.Texture;
  wood: THREE.Texture;
  felt: THREE.Texture;
  ornament: THREE.Texture | null;
  room: THREE.Texture | null;
}

export interface SceneModel {
  view: PlayerView;
  rack: Rack;
  selected: TileId | null;
  /** A tile being dragged: not drawn in the rack (the finger carries a flat copy). */
  hidden: TileId | null;
  islek: ReadonlySet<number> | undefined;
  aims: readonly { id: number; next: TableMeld }[];
}

/** What a 101 table lays under the flat layout (screen points). */
export interface BoardFrame { cloth: Rect; grid: GridPlan; discard: Record<Rel, Rect>; indicator: Rect; pile: Rect }

/** Size of the screen in points; the lines the classic table is framed between; where my rack goes; the cloth of a 101 table (null = classic). */
export interface SceneFrame { width: number; height: number; bandTop: number; bandBottom: number; bandSide?: number; rack: Rect; board: BoardFrame | null }

export interface SceneHits {
  /** Screen rectangle of each of the 30 rack slots (row 0 = upper row), sized for touch. */
  slots: Rect[];
  rackBox: Rect;
  pile: Rect;
  indicator: Rect;
  discards: Record<Rel, Rect>;
}

export interface OkeyScene {
  readonly scene: THREE.Scene;
  setFrame(frame: SceneFrame): void;
  update(model: SceneModel): void;
  render(bufferW: number, bufferH: number): void;
  hits(): SceneHits;
  /** The 2D -> 3D switch animation (intro.ts): 0 = seen from above with my rack below the screen, 1 = the playing view (the default). Call update() after it. */
  setIntro(t: number): void;
  /** Tile movement on or off (off: Reduce Motion, and while the switch animation runs). */
  setMotion(on: boolean): void;
  /** Draw the next step of the tile movement (call render after it); true while something still moves. */
  tick(): boolean;
  dispose(): void;
}

const MAX_TABLE_TILES = 260;
const MAX_GLOWS = 40;
const MAX_STRIPS = 60;
const RACK_FOV = 6;
/** The rack camera looks at the rack from the front, this much above the horizontal (the tiles lean back toward it). */
const RACK_ELEVATION = (35 * Math.PI) / 180;
const RACK_FULL_W = RACK_WIDTH + CAP_DEPTH * 2 + 0.004;
/** Height of the cloth over the floor. */
const CLOTH_Y = 0.93;
const SELECT_TINT = new THREE.Color(1, 0.86, 0.48);
const WHITE = new THREE.Color(1, 1, 1);
const BRASS = '#D2A25A';

/** Rounded tile box with the attributes the tile shader needs: which side a vertex is on (1 face, 0 side, -1 back) and its face coordinates. */
function tileGeometry(): THREE.BufferGeometry {
  const g = new RoundedBoxGeometry(TILE_W, TILE_H, TILE_D, 2, 0.0028);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const nor = g.attributes.normal as THREE.BufferAttribute;
  const face = new Float32Array(pos.count);
  const fuv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const nz = nor.getZ(i);
    face[i] = nz > 0.5 ? 1 : nz < -0.5 ? -1 : 0;
    fuv[i * 2] = pos.getX(i) / TILE_W + 0.5;
    fuv[i * 2 + 1] = 0.5 - pos.getY(i) / TILE_H;
  }
  g.setAttribute('aFace', new THREE.BufferAttribute(face, 1));
  g.setAttribute('aFaceUv', new THREE.BufferAttribute(fuv, 2));
  return g;
}

/** Standard material that takes the face of each instance from the atlas (per-instance cell) and paints the sides and back plain. */
function tileMaterial(atlas: THREE.Texture, look: SceneSkin['tile']): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0 });
  const side = new THREE.Color(look.faceLow);
  const back = new THREE.Color(look.back);
  // The atlas is painted on ivory: this turns the ivory into the worn colour and leaves the inks nearly as they are.
  const own = new THREE.Color(look.face);
  const ivory = new THREE.Color(TILE.face);
  const tone = new THREE.Vector3(own.r / ivory.r, own.g / ivory.g, own.b / ivory.b);
  m.onBeforeCompile = (shader) => {
    shader.uniforms.atlasMap = { value: atlas };
    shader.uniforms.cellSize = { value: new THREE.Vector2(CELL_UV.w, CELL_UV.h) };
    shader.uniforms.backCell = { value: new THREE.Vector2(cellOrigin(BACK_CELL).u, cellOrigin(BACK_CELL).v) };
    shader.uniforms.sideColor = { value: side };
    shader.uniforms.backColor = { value: back };
    shader.uniforms.faceTone = { value: tone };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aFace;\nattribute vec2 aFaceUv;\nattribute vec2 aCell;\nuniform vec2 cellSize;\nvarying float vFace;\nvarying vec2 vAtlasUv;\nvarying vec2 vBackUv;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvFace = aFace;\nvBackUv = clamp(aFaceUv, 0.0, 1.0);\nvAtlasUv = aCell + clamp(aFaceUv, 0.02, 0.98) * cellSize;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D atlasMap;\nuniform vec3 sideColor;\nuniform vec3 backColor;\nuniform vec3 faceTone;\nuniform vec2 cellSize;\nuniform vec2 backCell;\nvarying float vFace;\nvarying vec2 vAtlasUv;\nvarying vec2 vBackUv;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nvec3 tileTex = sideColor;\nif (vFace > 0.5) tileTex = texture2D(atlasMap, vAtlasUv).rgb * faceTone;\nif (vFace < -0.5) {\n  tileTex = texture2D(atlasMap, backCell + vBackUv * cellSize).rgb;\n  tileTex = mix(tileTex, backColor * clamp(tileTex.b * 5.0, 0.7, 1.5), smoothstep(0.02, 0.08, tileTex.b - tileTex.r));\n}\ndiffuseColor.rgb *= tileTex;');
  };
  m.customProgramCacheKey = () => 'okey-tile-atlas';
  return m;
}

/** A soft dark blob (painted contact shadow) made in code, so no picture has to be decoded. */
function shadowTexture(): THREE.DataTexture {
  const w = 64;
  const h = 64;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = Math.max(0, Math.abs((x + 0.5) / w - 0.5) * 2 - 0.55) / 0.45;
    const dy = Math.max(0, Math.abs((y + 0.5) / h - 0.5) * 2 - 0.45) / 0.55;
    const d = Math.min(1, Math.hypot(dx, dy));
    const a = Math.pow(1 - d, 1.6) * 0.75;
    const i = (y * w + x) * 4;
    data[i] = 0; data[i + 1] = 0; data[i + 2] = 0; data[i + 3] = Math.round(a * 255);
  }
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

function profileShape(points: readonly (readonly [number, number])[]): THREE.Shape {
  const s = new THREE.Shape();
  points.forEach(([z, y], i) => (i ? s.lineTo(-z, y) : s.moveTo(-z, y)));
  return s;
}

/** The rack parts shared by all four racks: the wooden wedge (the grain runs along it) and the brass caps. */
function rackGeometries(): { wood: THREE.BufferGeometry; caps: THREE.BufferGeometry } {
  const wood = new THREE.ExtrudeGeometry(profileShape(PROFILE), { depth: RACK_WIDTH, bevelEnabled: true, bevelSize: 0.0012, bevelThickness: 0.0012, bevelSegments: 2, curveSegments: 1 });
  wood.rotateY(Math.PI / 2);
  wood.translate(-RACK_WIDTH / 2, 0, 0);
  const pos = wood.attributes.position as THREE.BufferAttribute;
  const uv = wood.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) * 1.6, (pos.getY(i) - pos.getZ(i)) * 1.6);
  const parts: THREE.BufferGeometry[] = [];
  for (const sx of [-1, 1]) {
    const cap = new THREE.ExtrudeGeometry(profileShape(CAP_PROFILE), { depth: CAP_DEPTH, bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 3, curveSegments: 1 });
    cap.rotateY(Math.PI / 2);
    cap.translate(sx > 0 ? RACK_WIDTH / 2 + 0.001 : -RACK_WIDTH / 2 - CAP_DEPTH - 0.001, 0, 0);
    cap.deleteAttribute('uv');
    parts.push(cap.index ? cap.toNonIndexed() : cap);
  }
  const caps = mergeGeometries(parts, false);
  if (!caps) throw new Error('rack caps');
  return { wood, caps };
}

export interface SceneSkin { tile: { face: string; faceLow: string; back: string }; rack: { tint: string }; cloth: { a: string; b: string; tint: string | null } }
const PLAIN_SKIN: SceneSkin = { tile: TILE, rack: { tint: '#FFFFFF' }, cloth: { a: '#0A2E3C', b: '#17607A', tint: null } };

/** A lacquered rack: the grain of the wood stays, its own brown goes (a tint over it would only turn darker). */
function lacquer(mat: THREE.MeshStandardMaterial, color: string): void {
  const paint = { value: new THREE.Color(color) };
  mat.color.set('#FFFFFF');
  mat.roughness = 0.34;
  mat.onBeforeCompile = (s) => {
    s.uniforms.lacquer = paint;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 lacquer;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = lacquer * clamp(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)) * 3.6, 0.5, 1.35);');
  };
  mat.customProgramCacheKey = () => 'okey-lacquer';
}

type Spot = readonly [number, number];

/** A rectangle with round corners as points (x, z), corner by corner. */
function roundPoints(x0: number, z0: number, x1: number, z1: number, r: number, steps = 7): Spot[] {
  const out: Spot[] = [];
  const corners: [number, number, number][] = [[x1 - r, z1 - r, 0], [x0 + r, z1 - r, 1], [x0 + r, z0 + r, 2], [x1 - r, z0 + r, 3]];
  for (const [cx, cz, q] of corners) for (let i = 0; i <= steps; i++) {
    const a = (q + i / steps) * (Math.PI / 2);
    out.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
  }
  return out;
}

/** A flat frame between two outlines, `h` high, lying on the cloth. */
function frameGeometry(outer: readonly Spot[], inner: readonly Spot[], h: number, bevel = 0): THREE.BufferGeometry {
  const v = (p: Spot) => new THREE.Vector2(p[0], -p[1]);
  const shape = new THREE.Shape(outer.map(v));
  shape.holes.push(new THREE.Path(inner.map(v)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 1 });
  g.rotateX(-Math.PI / 2);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.7, uv.getY(i) * 1.7);
  return g;
}

/** One cell of the 101 cloth, repeated: the dark field with a fine line on two sides. */
function cellTexture(): THREE.DataTexture {
  const n = 64;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const line = x < 2 || y < 2;
    data.set(line ? [150, 190, 196, 78] : [2, 14, 22, 104], (y * n + x) * 4);
  }
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

export function createOkeyScene(renderer: THREE.WebGLRenderer, assets: SceneAssets, worn: SceneSkin | null, first: SceneFrame): OkeyScene {
  const skin = worn ?? PLAIN_SKIN;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 0.92;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x140c07);
  const sky = new THREE.HemisphereLight(0xfff8ee, 0x57463a, 1.65);
  scene.add(sky);
  const key = new THREE.DirectionalLight(0xfff1dc, 2.4);
  key.position.set(-0.7, 3, 0.5);
  scene.add(key);
  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T): T => { disposables.push(x); return x; };
  const feltY = CLOTH_Y;

  // ---- materials: made once, so a phone that wants simple ones changes them once (kit/stage/plain.ts) ----
  for (const t of [assets.wood, assets.felt]) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  const wood = (k: number) => new THREE.Color('#87502F').multiplyScalar(k);
  // the cloth's picture is grey: a brighter colour under it gives back the worn one
  const clothMat = keep(new THREE.MeshStandardMaterial({ map: assets.felt, color: new THREE.Color(skin.cloth.tint ?? skin.cloth.b).multiplyScalar(skin.cloth.tint ? 1.05 : 1.75), vertexColors: true, roughness: 0.95, metalness: 0 }));
  const frameMat = keep(new THREE.MeshStandardMaterial({ map: assets.wood, color: wood(2.1), roughness: 0.42, metalness: 0 }));
  const brassMat = keep(new THREE.MeshStandardMaterial({ color: BRASS, roughness: 0.32, metalness: 0 }));
  const stitchMat = keep(new THREE.MeshBasicMaterial({ color: TABLE_ART.brass, transparent: true, opacity: 0.62, toneMapped: false, depthWrite: false }));
  const flowerMat = keep(new THREE.MeshBasicMaterial({ map: assets.ornament, color: TABLE_ART.stitch, transparent: true, opacity: 0.24, toneMapped: false, depthWrite: false }));
  const fieldMat = keep(new THREE.MeshBasicMaterial({ map: keep(cellTexture()), transparent: true, toneMapped: false, depthWrite: false }));
  const roomMat = keep(new THREE.MeshBasicMaterial({ map: assets.room, color: assets.room ? 0xffc090 : 0x140c07, side: THREE.BackSide, depthWrite: false }));
  const shadowMat = keep(new THREE.MeshBasicMaterial({ map: keep(shadowTexture()), transparent: true, depthWrite: false, color: 0x000000 }));
  const woodMat = keep(new THREE.MeshStandardMaterial({ map: assets.wood, color: wood(2.4), roughness: 0.45 }));
  if (skin.rack.tint !== '#FFFFFF') lacquer(woodMat, skin.rack.tint);
  const tileMat = keep(tileMaterial(assets.atlas, skin.tile));

  // ---- shared pieces ----
  const { wood: woodGeo, caps: capsGeo } = rackGeometries();
  keep(woodGeo); keep(capsGeo);
  const blobGeo = keep(new THREE.PlaneGeometry(1, 1));
  blobGeo.rotateX(-Math.PI / 2);
  const makeRack = (): THREE.Group => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(woodGeo, woodMat));
    g.add(new THREE.Mesh(capsGeo, brassMat));
    return g;
  };
  const tileGeo = keep(tileGeometry());
  const makeTiles = (n: number): THREE.InstancedMesh => {
    const geo = tileGeo.clone();
    keep(geo);
    geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2));
    const m = new THREE.InstancedMesh(geo, tileMat, n);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.setColorAt(0, WHITE);
    m.frustumCulled = false;
    m.count = 0;
    return m;
  };

  // tiles on the table and their shadows; the owner's line under each group; the green cells where the chosen tile fits
  const tableTiles = makeTiles(MAX_TABLE_TILES);
  scene.add(tableTiles);
  const blobs = new THREE.InstancedMesh(blobGeo, shadowMat, MAX_TABLE_TILES);
  blobs.frustumCulled = false;
  blobs.renderOrder = 2;
  blobs.count = 0;
  scene.add(blobs);
  const strips = new THREE.InstancedMesh(blobGeo, keep(new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })), MAX_STRIPS);
  strips.setColorAt(0, WHITE);
  strips.frustumCulled = false;
  strips.renderOrder = 3;
  strips.count = 0;
  scene.add(strips);
  const glows = new THREE.InstancedMesh(blobGeo, keep(new THREE.MeshBasicMaterial({ color: TABLE_ART.fit, transparent: true, opacity: 0.55, toneMapped: false, depthWrite: false })), MAX_GLOWS);
  glows.frustumCulled = false;
  glows.renderOrder = 2;
  glows.count = 0;
  scene.add(glows);

  // ---- the table: built for the frame it is seen in ----
  const others: Record<1 | 2 | 3, THREE.Group> = { 1: makeRack(), 2: makeRack(), 3: makeRack() };
  let table: THREE.Group | null = null;
  let made: THREE.BufferGeometry[] = [];
  const own = <G extends THREE.BufferGeometry>(g: G): G => { made.push(g); return g; };
  const lay = (g: THREE.BufferGeometry, mat: THREE.Material, y: number, order = 0): THREE.Mesh => {
    const m = new THREE.Mesh(own(g), mat);
    m.position.y = feltY + y;
    m.renderOrder = order;
    m.frustumCulled = false;
    (table as THREE.Group).add(m);
    return m;
  };
  /** The cloth, lighter under the lamp: `lit` says how bright a point is. */
  const layCloth = (w: number, l: number, cz: number, lit: (x: number, z: number) => number) => {
    const g = new THREE.PlaneGeometry(w, l, 28, 18);
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0, cz);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, pos.getX(i) * 3.2, pos.getZ(i) * 3.2);
      col.fill(lit(pos.getX(i), pos.getZ(i)), i * 3, i * 3 + 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    lay(g, clothMat, 0);
  };
  const pool = (d: number): number => 0.34 + 0.86 * Math.exp(-d * d * 1.5);

  function buildClassic(): void {
    const w = TABLE_W / 2;
    const l = TABLE_L / 2;
    layCloth(TABLE_W, TABLE_L, 0, (x, z) => pool(Math.hypot(x / (w * 1.05), (z + 0.04) / (l * 1.15))));
    const rect = (by: number, r: number) => roundPoints(-w - by, -l - by, w + by, l + by, r);
    lay(frameGeometry(rect(0.05, 0.09), rect(-0.012, 0.05), 0.024, 0.008), frameMat, -0.004);
    lay(frameGeometry(rect(0.021, 0.068), rect(0.016, 0.066), 0.002), brassMat, 0.0275);
    lay(frameGeometry(rect(-0.034, 0.05), rect(-0.0365, 0.049), 0.0002), stitchMat, 0.0006, 1);
    lay(frameGeometry(rect(-0.044, 0.045), rect(-0.0455, 0.044), 0.0002), stitchMat, 0.0006, 1);
    if (assets.ornament) {
      const g = new THREE.PlaneGeometry(0.44, 0.44);
      g.rotateX(-Math.PI / 2);
      g.translate(0, 0, PILE_SPOT.z);
      lay(g, flowerMat, 0.0006, 1);
    }
    // the brass frame of the indicator
    const f = INDICATOR_FRAME;
    const base = new RoundedBoxGeometry(f.w, f.h, f.l, 3, 0.004);
    base.translate(INDICATOR_SPOT.x, f.h / 2, INDICATOR_SPOT.z);
    lay(base, brassMat, 0);
    const wood = new RoundedBoxGeometry(f.w - 0.014, 0.004, f.l - 0.014, 2, 0.0015);
    wood.translate(INDICATOR_SPOT.x, f.h, INDICATOR_SPOT.z);
    lay(wood, frameMat, 0.0006);
    for (const rel of [1, 2, 3] as const) {
      const s = rackSpot(rel);
      others[rel].position.set(s.x, feltY, s.z);
      others[rel].rotation.y = s.yaw;
      (table as THREE.Group).add(others[rel]);
      others[rel].updateMatrixWorld(true);
      const blob = new THREE.Mesh(blobGeo, shadowMat);
      blob.scale.set(RACK_WIDTH + 0.1, 1, 0.17);
      blob.position.set(s.x * 0.985, feltY + 0.0007, s.z * 0.97);
      blob.rotation.y = s.yaw;
      blob.renderOrder = 2;
      (table as THREE.Group).add(blob);
    }
    const room = new THREE.SphereGeometry(4, 32, 16);
    room.rotateY(1.57);
    room.rotateX(-0.85); // the camera looks down: the lit part of the room is turned up to where it looks past the table
    lay(room, roomMat, 0.4, -5);
  }

  /** The point of the cloth under a point of the screen. */
  const spot = (x: number, y: number) => onCloth(frame.width, frame.height, x, y);
  function buildBoard(b: BoardFrame): void {
    const mid = spot(frame.width / 2, frame.height * 0.36);
    const far = spot(frame.width, frame.height * 0.36);
    layCloth(Math.abs(far.x) * 2.5, 1.7, 0.1, (x, z) => pool(Math.hypot(x / (Math.abs(far.x) * 1.12), (z - mid.z) / 0.46)));
    // the frame of the table is laid around the cloth of the flat layout
    const c = b.cloth;
    const edge = (by: number, r: number): Spot[] => roundPoints(c.x - by, c.y - by, c.x + c.w + by, c.y + c.h + 60 + by, r).map(([x, y]) => { const p = spot(x, y); return [p.x, p.z] as const; });
    lay(frameGeometry(edge(130, 60), edge(0, 18), 0.014, 0.002), frameMat, 0);
    lay(frameGeometry(edge(-0.4, 18), edge(-2, 17), 0.0014), brassMat, 0.001);
    const parts: THREE.BufferGeometry[] = [];
    const lines: THREE.BufferGeometry[] = [];
    for (const { rect: r, cols } of boardFields(b.grid)) {
      const g = new THREE.PlaneGeometry(1, 1, cols, GRID_ROWS);
      const pos = g.attributes.position as THREE.BufferAttribute;
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const u = pos.getX(i) + 0.5;
        const v = 0.5 - pos.getY(i);
        const p = spot(r.x + u * r.w, r.y + v * r.h);
        pos.setXYZ(i, p.x, 0, p.z);
        uv.setXY(i, u * cols, v * GRID_ROWS);
      }
      parts.push(g);
      const ring = (by: number) => roundPoints(r.x - by, r.y - by, r.x + r.w + by, r.y + r.h + by, 3).map(([x, y]) => { const p = spot(x, y); return [p.x, p.z] as const; });
      lines.push(frameGeometry(ring(2.1), ring(0.9), 0.0002));
    }
    const fields = mergeGeometries(parts, false);
    const edges = mergeGeometries(lines, false);
    for (const g of [...parts, ...lines]) g.dispose();
    if (!fields || !edges) throw new Error('okey fields');
    lay(fields, fieldMat, 0.0004, 1);
    lay(edges, stitchMat, 0.0006, 1);
  }

  let built = '';
  function build(): void {
    const b = frame.board;
    const name = b ? JSON.stringify([frame.width, frame.height, b.cloth, b.grid]) : 'classic';
    if (name === built) return;
    built = name;
    if (table) scene.remove(table);
    for (const g of made) g.dispose();
    made = [];
    table = new THREE.Group();
    scene.add(table);
    if (b) buildBoard(b); else buildClassic();
  }

  // the table camera
  const camera = new THREE.PerspectiveCamera(46, 2, 0.05, 20);
  // my rack: its own small scene and camera, drawn in a second pass over the bottom of the screen (no wide-angle stretching there)
  const rackScene = new THREE.Scene();
  rackScene.add(new THREE.HemisphereLight(0xfff8ee, 0x7a6858, 1.75));
  const rackKey = new THREE.DirectionalLight(0xfff1dc, 2.2);
  rackKey.position.set(-0.5, 2.2, 2);
  rackScene.add(rackKey);
  const mine = makeRack();
  rackScene.add(mine);
  const myTiles = makeTiles(SLOT_COUNT);
  mine.add(myTiles);
  const rackCam = new THREE.PerspectiveCamera(RACK_FOV, 4, 0.05, 10);
  let rackView: Rect = { x: 0, y: 0, w: 1, h: 1 };

  let frame: SceneFrame = first;
  let model: SceneModel | null = null;
  const dummy = new THREE.Object3D();
  dummy.rotation.order = 'YXZ';
  const m4 = new THREE.Matrix4();

  const setCell = (mesh: THREE.InstancedMesh, i: number, cell: number) => {
    const o = cellOrigin(cell);
    (mesh.geometry.attributes.aCell as THREE.InstancedBufferAttribute).setXY(i, o.u, o.v);
  };

  /** Screen rectangle around points seen by a camera whose picture fills `view`. */
  const boxOf = (pts: THREE.Vector3[], cam: THREE.Camera, view: Rect, pad = 0): Rect => {
    let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
    for (const p of pts) {
      const q = p.project(cam);
      const x = view.x + ((q.x + 1) / 2) * view.w;
      const y = view.y + ((1 - q.y) / 2) * view.h;
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    }
    return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2 };
  };
  const screen = (): Rect => ({ x: 0, y: 0, w: frame.width, h: frame.height });
  /** A tile-sized piece of the cloth on the screen, `h` above it. */
  const clothBox = (x: number, z: number, hw: number, hd: number, h = 0, pad = 0): Rect => boxOf(
    [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([dx, dz]) => new THREE.Vector3(x + (dx as number), feltY + h, z + (dz as number))), camera, screen(), pad);

  let intro = 1;
  function applyCam(): void {
    camera.clearViewOffset();
    if (frame.board) {
      const c = boardCamera(introPitch(intro, BOARD_PITCH));
      camera.fov = c.fov;
      camera.aspect = frame.width / frame.height;
      camera.position.set(c.position[0], feltY + c.position[1], c.position[2]);
      camera.lookAt(c.target[0], feltY + c.target[1], c.target[2]);
    } else {
      const plan = planCamera(frame.width, frame.height, { top: frame.bandTop, near: frame.bandBottom, side: frame.bandSide }, introPitch(intro, CAMERA_PITCH));
      camera.fov = plan.fov;
      camera.aspect = plan.aspect;
      camera.position.set(plan.position[0], feltY + plan.position[1], plan.position[2]);
      camera.lookAt(plan.target[0], feltY + plan.target[1], plan.target[2]);
      camera.setViewOffset(frame.width, plan.fullHeight, 0, plan.offsetY, frame.width, frame.height);
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
  }

  function setFrame(next: SceneFrame): void {
    frame = next;
    build();
    applyCam();
    // my rack: in the flat rack's place (a little taller, for the lifted tile), as large as fits, seen from the front
    const r = next.rack;
    const over = Math.round(r.h * 0.1);
    rackView = { x: r.x, y: r.y - over + rackSlide(intro) * (r.h + 40), w: r.w, h: next.height - r.y + over };
    rackCam.fov = RACK_FOV;
    rackCam.aspect = rackView.w / rackView.h;
    // what must be seen: the caps from side to side, and from the feet of the lower tiles to the top of the back
    const tanV = Math.tan((RACK_FOV * Math.PI) / 360);
    const sn = Math.sin(RACK_ELEVATION);
    const cs = Math.cos(RACK_ELEVATION);
    const flat = (z: number, y: number) => ({ v: y * cs - z * sn, near: y * sn + z * cs });
    const foot = flat(0.045, 0.004);
    const head = flat(-0.036, 0.09);
    const room = (r.h + over) / rackView.h;
    let h = 0.05;
    for (let i = 0; i < 6; i++) {
      const dist = h / tanV;
      const seen = (v: number, near: number) => (v * dist) / (dist - near);
      h = Math.max((seen(RACK_FULL_W / 2, foot.near) * 1.004) / rackCam.aspect, (seen(head.v, head.near) - seen(foot.v, foot.near)) / 2 / room);
    }
    const dist = h / tanV;
    // the feet of the lower row stand at the lower edge of the flat rack, whatever lies below it on the screen
    const lift = (foot.v * dist) / (dist - foot.near) - (1 - room) * 2 * h + h;
    rackCam.position.set(0, cs * lift + sn * dist, -sn * lift + cs * dist);
    rackCam.lookAt(0, cs * lift, -sn * lift);
    rackCam.updateProjectionMatrix();
    rackCam.updateMatrixWorld(true);
    mine.updateMatrixWorld(true);
  }

  // ---- tile movement (tween.ts): every drawn tile has a key and a target pose; tick() draws them where they are on the way ----
  const tweens = createTweens();
  let motion = true;
  let prev: SceneModel | null = null;
  const clock = (): number => Date.now();
  const eul = new THREE.Euler(0, 0, 0, 'YXZ');
  const qv = new THREE.Quaternion();
  const pv = new THREE.Vector3();
  const sv = new THREE.Vector3();
  const poseOf = (x: number, y: number, z: number, rx: number, yaw: number, scale: Scale): Pose => {
    qv.setFromEuler(eul.set(rx, yaw, 0, 'YXZ'));
    return { p: [x, y, z], q: [qv.x, qv.y, qv.z, qv.w], s: scale };
  };
  const poseOfMatrix = (m: THREE.Matrix4): Pose => {
    m.decompose(pv, qv, sv);
    return { p: [pv.x, pv.y, pv.z], q: [qv.x, qv.y, qv.z, qv.w], s: sv.x };
  };
  const lifted = (p: Pose, dy: number): Pose => ({ p: [p.p[0], p.p[1] + dy, p.p[2]], q: p.q, s: p.s });
  const at = (p: Pose, x: number, y: number, z: number): Pose => ({ p: [x, y, z], q: p.q, s: p.s });
  /** Where a tile thrown or laid by the player at `rel` comes from: above that player's rack (mine is under the bottom of the screen). */
  const fromRack = (rel: Rel, target: Pose): Pose => {
    if (frame.board) {
      const w = frame.width;
      const h = frame.height;
      const p = rel === 0 ? spot(w / 2, h * 0.86) : rel === 1 ? spot(w * 1.02, h * 0.2) : rel === 2 ? spot(frame.board.indicator.x, -h * 0.06) : spot(-w * 0.02, h * 0.2);
      return at(target, p.x, feltY + 0.03, p.z);
    }
    const r = rackSpot(rel);
    return at(target, r.x, feltY + 0.08, r.z);
  };

  interface Item { key: string; pose: Pose; cell: number; shadow: number | null; tint: THREE.Color }
  let tableItems: Item[] = [];
  let rackItems: Item[] = [];

  function update(next: SceneModel): void {
    model = next;
    const view = next.view;
    const me = view.seat;
    const okey = view.okey;
    const now = clock();
    const before = prev;
    prev = next;
    // no movement for the first picture, a new hand's table (only the deal moves), or when motion is off
    const live = motion && before !== null;
    const deal = live && before !== null && before.view.handNo !== view.handNo;
    const wasMine = new Set<number>();
    if (before) for (const id of before.rack) if (id !== null) wasMine.add(id);
    const pileDrew = before !== null && view.pileCount < before.view.pileCount;
    const used = new Set<string>();
    const items: Item[] = [];
    const aim = (item: Item, move: Move) => {
      used.add(item.key);
      tweens.aim(item.key, item.pose, now, live ? move : { kind: 'snap' });
      items.push(item);
    };
    const flat = (x: number, y: number, z: number, yaw: number, up: boolean, scale: Scale) => poseOf(x, feltY + y, z, up ? -Math.PI / 2 : Math.PI / 2, yaw, scale);
    /** A face-up tile on the cloth that comes from the player at `rel`. */
    const place = (id: number, pose: Pose, rel: Rel, cell: number, shadow: number | null) => {
      const key = `t${id}`;
      const move: Move = tweens.has(key) ? { kind: 'fly', dur: SHIFT_MS, arc: 0.02 }
        : deal || before?.hidden === id ? { kind: 'snap' } // the finger has carried it here
        : { kind: 'fly', from: fromRack(wasMine.has(id) ? 0 : rel, pose), dur: FLY_MS, arc: FLY_ARC };
      aim({ key, pose, cell, shadow, tint: WHITE }, move);
    };
    const relOfSeat = (seat: number): Rel => ((((seat - me) % 4) + 4) % 4) as Rel;
    const indicator = (pose: Pose, down: Pose, shadow: number | null) => {
      const key = `i${view.indicator}`;
      aim({ key, pose, cell: tileCell(view.indicator, okey), shadow, tint: WHITE },
        deal || !tweens.has(key) ? { kind: 'fly', from: down, dur: FLY_MS * 1.4, arc: 0.05, delay: 15 * DEAL_STEP_MS } : { kind: 'snap' });
    };
    let ns = 0;
    let ng = 0;
    const b = frame.board;
    if (b) {
      // ---- 101: every tile under its place of the flat layout ----
      const thick = (Math.abs(spot(b.grid.laneX[0] + b.grid.cellW, b.grid.y).x - spot(b.grid.laneX[0], b.grid.y).x) * 0.36) / TILE_D;
      const under = (r: Rect, inset = 0): { x: number; z: number; w: number; d: number } => {
        const p = spot(r.x + r.w / 2, r.y + r.h / 2);
        const l = spot(r.x + inset, r.y + r.h / 2);
        const u = spot(r.x + r.w / 2, r.y + inset);
        return { x: p.x, z: p.z, w: (p.x - l.x) * 2, d: (p.z - u.z) * 2 };
      };
      const onRect = (r: Rect, up: boolean, inset = 0, level = 0, yaw = 0): Pose => {
        const p = under(r, inset);
        return flat(p.x, TILE_D * thick * (0.5 + level), p.z, yaw, up, [p.w / TILE_W, p.d / TILE_H, thick]);
      };
      const board: Board = boardOf(view.melds, b.grid, next.aims);
      for (const t of board.tiles) place(t.id, onRect({ ...t.rect, h: t.rect.h - 1.6 }, true, 0.4), relOfSeat(t.owner), laidCell(t.face, b.grid.cellW / b.grid.cellH < 0.9), 0);
      for (const g of board.melds) {
        if (ns >= MAX_STRIPS) break;
        const p = under({ x: g.rect.x + 1, y: g.rect.y + g.rect.h - 2.2, w: g.rect.w - 2, h: 2.2 });
        dummy.position.set(p.x, feltY + TILE_D * thick * 0.6, p.z);
        dummy.rotation.set(0, 0, 0, 'YXZ');
        dummy.scale.set(p.w, 1, p.d);
        dummy.updateMatrix();
        strips.setMatrixAt(ns, dummy.matrix);
        strips.setColorAt(ns++, new THREE.Color(MELD_OWNER[g.owner] ?? MELD_OWNER[0]));
      }
      for (const a of board.aims) {
        if (ng >= MAX_GLOWS) break;
        const p = under(a.rect, 1);
        dummy.position.set(p.x, feltY + 0.0012, p.z);
        dummy.rotation.set(0, 0, 0, 'YXZ');
        dummy.scale.set(p.w, 1, p.d);
        dummy.updateMatrix();
        glows.setMatrixAt(ng++, dummy.matrix);
      }
      for (const rel of [0, 1, 2, 3] as const) {
        const pile = view.discards[(me + rel) % 4] ?? [];
        const id = pile[pile.length - 1];
        if (id !== undefined) place(id, onRect(b.discard[rel], true), rel, tileCell(id, okey), 0);
      }
      const levels = view.pileCount <= 0 ? 0 : Math.min(4, Math.max(1, Math.ceil(view.pileCount / 5)));
      for (let i = 0; i < levels; i++) aim({ key: `p${i}`, pose: onRect(b.pile, false, 0, i), cell: BACK_CELL, shadow: i === 0 ? 0 : null, tint: WHITE }, { kind: 'snap' });
      indicator(onRect(b.indicator, true), onRect(b.indicator, false), 0);
    } else {
      // ---- classic: the corners, the middle and the three other racks ----
      for (const rel of [0, 1, 2, 3] as const) {
        const tiles = discardTiles(view.discards[(me + rel) % 4] ?? [], rel);
        tiles.forEach((t) => place(t.id, flat(t.x, t.y * CORNER_SCALE, t.z, t.yaw, true, CORNER_SCALE), rel, tileCell(t.id, okey), t.yaw));
      }
      const stack = pileTiles(view.pileCount);
      stack.forEach((t, i) => aim({ key: `p${i}`, pose: flat(t.x, t.y * MIDDLE_SCALE, t.z, t.yaw, false, MIDDLE_SCALE), cell: BACK_CELL, shadow: i < 2 ? t.yaw : null, tint: WHITE }, { kind: 'snap' }));
      const pileTopPose = (target: Pose): Pose => at(target, PILE_SPOT.x, feltY + (pileTop(view.pileCount) + TILE_D) * MIDDLE_SCALE, PILE_SPOT.z);
      const iy = INDICATOR_FRAME.h + 0.0028 + (TILE_D / 2) * MIDDLE_SCALE;
      indicator(flat(INDICATOR_SPOT.x, iy, INDICATOR_SPOT.z, 0, true, MIDDLE_SCALE), flat(INDICATOR_SPOT.x, iy, INDICATOR_SPOT.z, 0, false, MIDDLE_SCALE), null);
      // the other players' tiles in their racks: we see the backs; a new one comes from the pile (or the corner it was taken from)
      for (const rel of [1, 2, 3] as const) {
        const group = others[rel];
        hiddenSlots(view.counts[(me + rel) % 4] ?? 0).forEach((slot, i) => {
          const p = slotPose(slot);
          dummy.position.set(p.x, p.y, p.z);
          dummy.rotation.set(p.rx, 0, 0, 'YXZ');
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          m4.multiplyMatrices(group.matrixWorld, dummy.matrix);
          const pose = poseOfMatrix(m4);
          const key = `h${rel}.${slot}`;
          let move: Move = { kind: 'snap' };
          if (deal) move = { kind: 'fly', from: pileTopPose(pose), dur: FLY_MS, arc: FLY_ARC, delay: i * DEAL_STEP_MS };
          else if (!tweens.has(key)) {
            const corner = discardSpot(((rel + 3) % 4) as Rel);
            move = { kind: 'fly', from: pileDrew ? pileTopPose(pose) : at(pose, corner.x, feltY + 0.01, corner.z), dur: FLY_MS, arc: FLY_ARC };
          }
          aim({ key, pose, cell: BACK_CELL, shadow: null, tint: WHITE }, move);
        });
      }
    }
    strips.count = ns;
    glows.count = ng;
    tableItems = items.slice();

    // my rack (in its own scene): a drawn tile drops into its slot, a moved one slides, a lifted one rises; the deal fills it slot by slot
    const rack: Item[] = [];
    let order = 0;
    next.rack.forEach((id, slot) => {
      if (id === null || id === next.hidden) return;
      const sel = id === next.selected;
      const p = sel ? liftedPose(slot) : slotPose(slot);
      // the switch animation: tiles lie on their backs and stand up one column after another
      const up = tileRise(intro, slot % (SLOT_COUNT / 2));
      const pose = poseOf(p.x, p.y - 0.01 * (1 - up), p.z, -Math.PI / 2 + (p.rx + Math.PI / 2) * up, 0, 1);
      const key = `m${id}`;
      const fresh = !tweens.has(key);
      const selChanged = before !== null && ((before.selected === id) !== sel);
      const move: Move = deal ? { kind: 'fly', from: lifted(pose, 0.12), dur: FLY_MS, arc: 0, delay: order * DEAL_STEP_MS }
        : !fresh ? { kind: 'fly', dur: selChanged ? LIFT_MS : SHIFT_MS, arc: selChanged ? 0 : 0.012 }
        : before?.hidden === id ? { kind: 'snap' }
        : { kind: 'fly', from: lifted(pose, 0.1), dur: FLY_MS, arc: 0 };
      order++;
      used.add(key);
      tweens.aim(key, pose, now, live ? move : { kind: 'snap' });
      rack.push({ key, pose, cell: tileCell(id, okey, { islek: next.islek?.has(id) ?? false }), shadow: null, tint: sel ? SELECT_TINT : WHITE });
    });
    rackItems = rack;
    tweens.drop(used);
    write(now);
  }

  /** Put every tile where it is at `now`: table tiles with their painted shadows, and my rack. */
  function write(now: number): void {
    let n = 0;
    let nb = 0;
    const put = (mesh: THREE.InstancedMesh, i: number, it: Item): Pose => {
      const pose = tweens.at(it.key, now) ?? it.pose;
      const s = sides(pose.s);
      pv.set(pose.p[0], pose.p[1], pose.p[2]);
      qv.set(pose.q[0], pose.q[1], pose.q[2], pose.q[3]);
      sv.set(s[0], s[1], s[2]);
      m4.compose(pv, qv, sv);
      mesh.setMatrixAt(i, m4);
      mesh.setColorAt(i, it.tint);
      setCell(mesh, i, it.cell);
      return pose;
    };
    for (const it of tableItems) {
      if (n >= MAX_TABLE_TILES) break;
      const pose = put(tableTiles, n++, it);
      if (it.shadow === null || nb >= MAX_TABLE_TILES) continue;
      const s = sides(pose.s);
      const h = Math.max(0, pose.p[1] - feltY - (TILE_D / 2) * s[2]);
      const wide = 1 + h * 3;
      // the lamp hangs up left: the shadow falls a little down and right
      dummy.position.set(pose.p[0] + 0.0035 * s[2] + h * 0.2, feltY + 0.0008, pose.p[2] + 0.0045 * s[2] + h * 0.1);
      dummy.rotation.set(0, it.shadow, 0, 'YXZ');
      dummy.scale.set((TILE_W * s[0] + 0.012 * s[2]) * 1.28 * wide, 1, (TILE_H * s[1] + 0.012 * s[2]) * 1.22 * wide);
      dummy.updateMatrix();
      blobs.setMatrixAt(nb++, dummy.matrix);
    }
    tableTiles.count = n;
    blobs.count = nb;
    let k = 0;
    for (const it of rackItems) put(myTiles, k++, it);
    myTiles.count = k;
    for (const mesh of [tableTiles, myTiles]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      (mesh.geometry.attributes.aCell as THREE.InstancedBufferAttribute).needsUpdate = true;
    }
    blobs.instanceMatrix.needsUpdate = true;
    strips.instanceMatrix.needsUpdate = true;
    if (strips.instanceColor) strips.instanceColor.needsUpdate = true;
    glows.instanceMatrix.needsUpdate = true;
  }

  function tick(): boolean {
    const now = clock();
    write(now);
    return tweens.busy(now);
  }

  function setMotion(on: boolean): void {
    motion = on;
    if (!on) tweens.settle();
  }

  function render(bufferW: number, bufferH: number): void {
    const size = renderer.getSize(new THREE.Vector2());
    if (size.x !== bufferW || size.y !== bufferH) renderer.setSize(bufferW, bufferH, false);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, bufferW, bufferH);
    renderer.render(scene, camera);
    // second pass: my rack in its own place (buffer pixels, y up)
    const k = bufferW / Math.max(1, frame.width);
    const vx = Math.round(rackView.x * k);
    const vw = Math.round(rackView.w * k);
    const vh = Math.round(rackView.h * k);
    const vy = Math.round(bufferH - (rackView.y + rackView.h) * k);
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.setViewport(vx, vy, vw, vh);
    renderer.setScissor(vx, vy, vw, vh);
    renderer.setScissorTest(true);
    renderer.render(rackScene, rackCam);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, bufferW, bufferH);
    renderer.autoClear = auto;
  }

  function hits(): SceneHits {
    camera.updateMatrixWorld(true);
    // rack slots: the tile's face, widened to the full slot step so the whole rack is touchable
    const slots: Rect[] = [];
    for (let s = 0; s < SLOT_COUNT; s++) {
      const p = slotPose(s);
      const hw = SLOT_STEP / 2;
      const hh = TILE_H / 2 + 0.002;
      const c = Math.cos(p.rx);
      const sn = Math.sin(p.rx);
      const pts = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([x, y]) => mine.localToWorld(new THREE.Vector3(p.x + (x as number), p.y + (y as number) * c, p.z + (y as number) * sn)));
      slots.push(boxOf(pts, rackCam, rackView));
    }
    let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
    for (const r of slots) { x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y); x1 = Math.max(x1, r.x + r.w); y1 = Math.max(y1, r.y + r.h); }
    const rackBox = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    if (frame.board) return { slots, rackBox, pile: frame.board.pile, indicator: frame.board.indicator, discards: frame.board.discard };
    const discards = {} as Record<Rel, Rect>;
    for (const rel of [0, 1, 2, 3] as const) {
      const s = discardSpot(rel);
      discards[rel] = clothBox(s.x, s.z, (TILE_W / 2) * CORNER_SCALE, (TILE_H / 2) * CORNER_SCALE, TILE_D * CORNER_SCALE);
    }
    const pile = clothBox(PILE_SPOT.x, PILE_SPOT.z, TILE_W * MIDDLE_SCALE, (TILE_H / 2) * MIDDLE_SCALE, pileTop(model?.view.pileCount ?? 0) * MIDDLE_SCALE, 2);
    const indicator = clothBox(INDICATOR_SPOT.x, INDICATOR_SPOT.z, INDICATOR_FRAME.w / 2, INDICATOR_FRAME.l / 2);
    return { slots, rackBox, pile, indicator, discards };
  }

  function dispose(): void {
    for (const g of made) g.dispose();
    for (const d of disposables) d.dispose();
    tableTiles.dispose();
    myTiles.dispose();
    blobs.dispose();
    strips.dispose();
    glows.dispose();
  }

  function setIntro(t: number): void {
    intro = Math.max(0, Math.min(1, t));
    setFrame(frame);
  }

  setFrame(first);
  return { scene, setFrame, update, render, hits, setIntro, setMotion, tick, dispose };
}
