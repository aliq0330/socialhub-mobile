import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import type { Rack } from '../engine/assist.ts';
import type { TableMeld } from '../engine/melds.ts';
import type { TileId } from '../engine/tiles.ts';
import type { PlayerView } from '../engine/view.ts';
import { MELD_OWNER, TILE } from '../components/art.ts';
import { BACK_CELL, CELL_UV, cellOrigin, tileCell } from './atlas.ts';
import { CAP_DEPTH, CAP_PROFILE, PROFILE, RACK_WIDTH, SLOT_COUNT, SLOT_STEP, TILE_D, TILE_H, TILE_W, liftedPose, slotPose } from './rackShape.ts';
import { introPitch, rackSlide, tileRise } from './intro.ts';
import { floorPixels, shadePixels, wallPixels } from './room.ts';
import { DEAL_STEP_MS, FLY_ARC, FLY_MS, LIFT_MS, SHIFT_MS, createTweens, easeOut } from './tween.ts';
import type { Move, Pose } from './tween.ts';
import type { Rel } from './tableScene.ts';
import {
  CELL_H, CELL_W, FLAT_SCALE, INDICATOR_SPOT, PILE_SPOT, TABLE_WIDTH, discardSpot, discardTiles, growthEnd, hiddenSlots, pileTiles, pileTop, placeMelds3d,
  planCamera, rackSpot,
} from './tableScene.ts';

/**
 * The 3D Okey table drawn with three.js (docs/OKEY-3D.md): the Meshy table without chairs, the four classic racks (mine fixed to the
 * camera at the bottom of the screen, the others showing the backs of their tiles), every tile as one instance of a rounded box whose
 * face comes from the atlas, painted contact shadows (no shadow maps, no point lights: phone budget), owner-colour lines under melds
 * and green cells where the selected tile fits. Rendered on demand by `components/Table3D.tsx`; positions come from the pure
 * `tableScene.ts` / `rackShape.ts`. It also reports where things are on the screen, so the React Native layer can put touch targets
 * over the 3D picture.
 */
export interface Rect { x: number; y: number; w: number; h: number }

export interface SceneAssets {
  table: THREE.Object3D | null;
  tableMap: THREE.Texture | null;
  atlas: THREE.Texture;
  wood: THREE.Texture;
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

/** Size of the screen in points; the top line (top bar) and the near line (above my seat plate) the table is framed between; where my rack goes. */
export interface SceneFrame { width: number; height: number; bandTop: number; bandBottom: number; rack: Rect }

export interface SceneHits {
  /** Screen rectangle of each of the 30 rack slots (row 0 = upper row), sized for touch. */
  slots: Rect[];
  rackBox: Rect;
  pile: Rect;
  pileLabel: { x: number; y: number };
  discards: Record<Rel, Rect>;
  discardLabels: Record<Rel, { x: number; y: number }>;
  melds: { id: number; rect: Rect }[];
  aims: { id: number; rect: Rect }[];
  /** Where each other player's melds lie (only players who laid some): tapping there looks at them closely. */
  zones: { rel: FocusRel; rect: Rect }[];
}

/** Another player (1 right, 2 across, 3 left) whose melds the camera can look at closely. */
export type FocusRel = 1 | 2 | 3;

export interface OkeyScene {
  readonly scene: THREE.Scene;
  setFrame(frame: SceneFrame): void;
  update(model: SceneModel): void;
  render(bufferW: number, bufferH: number): void;
  hits(): SceneHits;
  /** The 2D -> 3D switch animation (intro.ts): 0 = seen from above with my rack below the screen, 1 = the playing view (the default). Call update() after it. */
  setIntro(t: number): void;
  /** Look closely at another player's melds from their side (null: back to the playing view); `animate` moves the camera there. */
  setFocus(rel: FocusRel | null, animate: boolean): void;
  /** Tile movement on or off (off: Reduce Motion, and while the switch animation runs). */
  setMotion(on: boolean): void;
  /** Draw the next step of the tile movement (call render after it); true while something still moves. */
  tick(): boolean;
  dispose(): void;
}

const MAX_TABLE_TILES = 260;
const MAX_GLOWS = 40;
const MAX_STRIPS = 60;
const RACK_FOV = 24;
/** The rack camera looks at the rack from the front, this much above the horizontal (the tiles lean back toward it). */
const RACK_ELEVATION = (34 * Math.PI) / 180;
const RACK_FULL_W = RACK_WIDTH + 0.02;
const FELT_ABOVE = 0.016;
/** Radius of the room around the table (metres): where the walls stand. */
const ROOM_R = 3.2;
const SELECT_TINT = new THREE.Color(1, 0.9, 0.55);
const WHITE = new THREE.Color(1, 1, 1);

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
  const m = new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0 });
  const side = new THREE.Color(look.faceLow);
  const back = new THREE.Color(look.back);
  // The atlas is painted on ivory: this turns the ivory into the worn colour and leaves the inks nearly as they are.
  const own = new THREE.Color(look.face);
  const ivory = new THREE.Color(TILE.face);
  const tone = new THREE.Vector3(own.r / ivory.r, own.g / ivory.g, own.b / ivory.b);
  m.onBeforeCompile = (shader) => {
    shader.uniforms.atlasMap = { value: atlas };
    shader.uniforms.cellSize = { value: new THREE.Vector2(CELL_UV.w, CELL_UV.h) };
    shader.uniforms.sideColor = { value: side };
    shader.uniforms.backColor = { value: back };
    shader.uniforms.faceTone = { value: tone };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aFace;\nattribute vec2 aFaceUv;\nattribute vec2 aCell;\nuniform vec2 cellSize;\nvarying float vFace;\nvarying vec2 vAtlasUv;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvFace = aFace;\nvAtlasUv = aCell + clamp(aFaceUv, 0.02, 0.98) * cellSize;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D atlasMap;\nuniform vec3 sideColor;\nuniform vec3 backColor;\nuniform vec3 faceTone;\nvarying float vFace;\nvarying vec2 vAtlasUv;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nvec3 tileTex = vFace > 0.5 ? texture2D(atlasMap, vAtlasUv).rgb * faceTone : (vFace < -0.5 ? backColor : sideColor);\ndiffuseColor.rgb *= tileTex;');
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

/** The rack parts shared by all four racks: the wooden wedge (UVs run 0..1 across the width), the caps with their screws (vertex colours). */
function rackGeometries(): { wood: THREE.BufferGeometry; caps: THREE.BufferGeometry } {
  const wood = new THREE.ExtrudeGeometry(profileShape(PROFILE), { depth: RACK_WIDTH, bevelEnabled: true, bevelSize: 0.0012, bevelThickness: 0.0012, bevelSegments: 2, curveSegments: 1 });
  wood.rotateY(Math.PI / 2);
  wood.translate(-RACK_WIDTH / 2, 0, 0);
  const pos = wood.attributes.position as THREE.BufferAttribute;
  const uv = wood.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) / RACK_WIDTH + 0.5) * 0.96 + 0.02, (pos.getY(i) - pos.getZ(i)) * 3);
  const parts: THREE.BufferGeometry[] = [];
  const paint = (g: THREE.BufferGeometry, hex: string) => {
    const c = new THREE.Color(hex);
    const n = (g.attributes.position as THREE.BufferAttribute).count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g.index ? g.toNonIndexed() : g;
  };
  for (const sx of [-1, 1]) {
    const cap = new THREE.ExtrudeGeometry(profileShape(CAP_PROFILE), { depth: CAP_DEPTH, bevelEnabled: true, bevelSize: 0.001, bevelThickness: 0.001, bevelSegments: 2, curveSegments: 1 });
    cap.rotateY(Math.PI / 2);
    cap.translate(sx > 0 ? RACK_WIDTH / 2 + 0.0005 : -RACK_WIDTH / 2 - CAP_DEPTH - 0.0005, 0, 0);
    cap.deleteAttribute('uv');
    parts.push(paint(cap, '#F3F2EE'));
    for (const [z, y] of [[-0.022, 0.066], [0.024, 0.008]] as const) {
      const sc = new THREE.CylinderGeometry(0.0022, 0.0022, 0.0012, 10);
      sc.rotateZ(Math.PI / 2);
      sc.translate(sx > 0 ? RACK_WIDTH / 2 + CAP_DEPTH + 0.0016 : -RACK_WIDTH / 2 - CAP_DEPTH - 0.0016, y, z);
      sc.deleteAttribute('uv');
      parts.push(paint(sc, '#9AA0A6'));
    }
  }
  const caps = mergeGeometries(parts, false);
  if (!caps) throw new Error('rack caps');
  return { wood, caps };
}

export interface SceneSkin { tile: { face: string; faceLow: string; back: string }; rack: { tint: string }; cloth: { b: string; tint: string | null } }
const PLAIN_SKIN: SceneSkin = { tile: TILE, rack: { tint: '#FFFFFF' }, cloth: { b: '#143658', tint: null } };

/** Another cloth on the table's picture: only its blue parts take the colour, the wooden rim stays. */
function clothTint(mat: THREE.MeshStandardMaterial, color: string): void {
  const tint = { value: new THREE.Color(color) };
  mat.onBeforeCompile = (s) => {
    s.uniforms.clothTint = tint;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 clothTint;')
      .replace('#include <map_fragment>', '#include <map_fragment>\nfloat felt = smoothstep(0.004, 0.03, diffuseColor.b - diffuseColor.r);\nfloat nap = dot(diffuseColor.rgb, vec3(0.25, 0.4, 0.35));\ndiffuseColor.rgb = mix(diffuseColor.rgb, clothTint * clamp(nap * 24.0, 0.45, 1.5), felt);');
  };
  mat.customProgramCacheKey = () => 'okey-cloth';
}

/** A lacquered rack: the grain of the wood stays, its own orange goes (a tint over it would only turn brown). */
function lacquer(mat: THREE.MeshStandardMaterial, color: string): void {
  const paint = { value: new THREE.Color(color) };
  mat.color.set('#FFFFFF');
  mat.roughness = 0.34;
  mat.onBeforeCompile = (s) => {
    s.uniforms.lacquer = paint;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 lacquer;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = lacquer * clamp(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)) * 4.6, 0.45, 1.5);');
  };
  mat.customProgramCacheKey = () => 'okey-lacquer';
}

export function createOkeyScene(renderer: THREE.WebGLRenderer, assets: SceneAssets, skin: SceneSkin = PLAIN_SKIN): OkeyScene {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1a120c);
  scene.fog = new THREE.Fog(0x1a120c, 2.4, 6);
  scene.add(new THREE.HemisphereLight(0xffe2b8, 0x2a1a10, 1.25));
  const key = new THREE.DirectionalLight(0xffd6a0, 2.1);
  key.position.set(0.3, 3, 0.9);
  scene.add(key);
  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T): T => { disposables.push(x); return x; };

  // ---- the kahvehane around it (room.ts, painted in code): floor boards, the lamp's pool of light, panelled walls ----
  const dataTex = (data: Uint8Array<ArrayBuffer>, w: number, h: number, repeatX: number, repeatY: number): THREE.DataTexture => {
    const tex = keep(new THREE.DataTexture(data, w, h, THREE.RGBAFormat));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    return tex;
  };
  const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(ROOM_R * 2.2, ROOM_R * 2.2)), keep(new THREE.MeshStandardMaterial({ map: dataTex(floorPixels(128), 128, 128, (ROOM_R * 2.2) / 0.72, (ROOM_R * 2.2) / 0.72), roughness: 0.8 })));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const shadeTex = keep(new THREE.DataTexture(shadePixels(64, ROOM_R), 64, 64, THREE.RGBAFormat));
  shadeTex.magFilter = THREE.LinearFilter;
  shadeTex.minFilter = THREE.LinearFilter;
  shadeTex.needsUpdate = true;
  const shade = new THREE.Mesh(keep(new THREE.PlaneGeometry(ROOM_R * 2, ROOM_R * 2)), keep(new THREE.MeshBasicMaterial({ map: shadeTex, transparent: true, depthWrite: false, color: 0x000000 })));
  shade.rotation.x = -Math.PI / 2;
  shade.position.y = 0.002;
  scene.add(shade);
  const wall = new THREE.Mesh(
    keep(new THREE.CylinderGeometry(ROOM_R, ROOM_R, 3, 40, 1, true)),
    keep(new THREE.MeshStandardMaterial({ map: dataTex(wallPixels(128, 256), 128, 256, (2 * Math.PI * ROOM_R) / 1.3, 1), roughness: 0.85, side: THREE.BackSide })),
  );
  wall.position.y = 1.5;
  scene.add(wall);

  // ---- the table (no chairs: the owner asked for none) ----
  let top = 0.75;
  if (assets.table) {
    const t = assets.table;
    const mat = keep(new THREE.MeshStandardMaterial({ map: assets.tableMap, color: assets.tableMap ? '#FFFFFF' : skin.cloth.b, roughness: 0.9, metalness: 0 }));
    if (assets.tableMap && skin.cloth.tint) clothTint(mat, skin.cloth.tint);
    t.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.material = mat; } });
    const box = new THREE.Box3().setFromObject(t);
    const size = box.getSize(new THREE.Vector3());
    t.scale.setScalar(TABLE_WIDTH / Math.max(1e-6, size.x));
    t.updateMatrixWorld(true);
    const b2 = new THREE.Box3().setFromObject(t);
    const c = b2.getCenter(new THREE.Vector3());
    t.position.set(-c.x, -b2.min.y, -c.z);
    scene.add(t);
    t.updateMatrixWorld(true);
    top = new THREE.Box3().setFromObject(t).max.y;
  } else {
    const slab = new THREE.Mesh(keep(new THREE.BoxGeometry(TABLE_WIDTH, 0.05, TABLE_WIDTH)), keep(new THREE.MeshStandardMaterial({ color: 0x3a2414, roughness: 0.7 })));
    slab.position.y = top - 0.025;
    scene.add(slab);
    const felt = new THREE.Mesh(keep(new THREE.PlaneGeometry(TABLE_WIDTH - 0.1, TABLE_WIDTH - 0.1)), keep(new THREE.MeshStandardMaterial({ color: skin.cloth.b, roughness: 0.95 })));
    felt.rotation.x = -Math.PI / 2;
    felt.position.y = top + 0.001;
    scene.add(felt);
    top += FELT_ABOVE;
  }
  const feltY = top - FELT_ABOVE;

  // ---- shared pieces ----
  const shadowTex = keep(shadowTexture());
  const shadowMat = keep(new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, color: 0x000000 }));
  const { wood: woodGeo, caps: capsGeo } = rackGeometries();
  keep(woodGeo); keep(capsGeo);
  assets.wood.wrapS = THREE.RepeatWrapping;
  assets.wood.wrapT = THREE.RepeatWrapping;
  const woodMat = keep(new THREE.MeshStandardMaterial({ map: assets.wood, color: skin.rack.tint, roughness: 0.6 }));
  if (skin.rack.tint !== '#FFFFFF') lacquer(woodMat, skin.rack.tint);
  const capMat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 }));
  const blobGeo = keep(new THREE.PlaneGeometry(1, 1));
  blobGeo.rotateX(-Math.PI / 2);

  const makeRack = (): THREE.Group => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(woodGeo, woodMat));
    g.add(new THREE.Mesh(capsGeo, capMat));
    const blob = new THREE.Mesh(blobGeo, shadowMat);
    blob.scale.set(RACK_WIDTH + 0.07, 1, 0.14);
    blob.position.set(0, 0.0008, 0.004);
    blob.renderOrder = -1;
    g.add(blob);
    return g;
  };

  const tileGeo = keep(tileGeometry());
  const tileMat = keep(tileMaterial(assets.atlas, skin.tile));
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

  // table tiles (melds, discards, pile, indicator, opponents' hidden tiles) and their shadows
  const tableTiles = makeTiles(MAX_TABLE_TILES);
  scene.add(tableTiles);
  const blobs = new THREE.InstancedMesh(blobGeo, shadowMat, MAX_TABLE_TILES);
  blobs.frustumCulled = false;
  blobs.renderOrder = -1;
  blobs.count = 0;
  scene.add(blobs);
  const stripMat = keep(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const stripGeo = keep(new THREE.PlaneGeometry(1, 0.004));
  stripGeo.rotateX(-Math.PI / 2);
  const strips = new THREE.InstancedMesh(stripGeo, stripMat, MAX_STRIPS);
  strips.setColorAt(0, WHITE);
  strips.frustumCulled = false;
  strips.count = 0;
  scene.add(strips);
  const glowGeo = keep(new THREE.PlaneGeometry(CELL_W * 0.96, CELL_H * 0.96));
  glowGeo.rotateX(-Math.PI / 2);
  const glows = new THREE.InstancedMesh(glowGeo, keep(new THREE.MeshBasicMaterial({ color: 0x3fbf7f, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false })), MAX_GLOWS);
  glows.frustumCulled = false;
  glows.count = 0;
  scene.add(glows);

  // racks around the table
  const others: Record<1 | 2 | 3, THREE.Group> = { 1: makeRack(), 2: makeRack(), 3: makeRack() };
  for (const rel of [1, 2, 3] as const) {
    const s = rackSpot(rel);
    others[rel].position.set(s.x, feltY, s.z);
    others[rel].rotation.y = s.yaw;
    scene.add(others[rel]);
    others[rel].updateMatrixWorld(true);
  }

  // the table camera
  const camera = new THREE.PerspectiveCamera(46, 2, 0.01, 20);
  scene.add(camera);
  // my rack: its own small scene and camera, drawn in a second pass over the bottom of the screen (no wide-angle stretching there)
  const rackScene = new THREE.Scene();
  rackScene.add(new THREE.HemisphereLight(0xffe2b8, 0x2a1a10, 1.25));
  const rackKey = new THREE.DirectionalLight(0xffd6a0, 2.0);
  rackKey.position.set(0.3, 3, 1.4);
  rackScene.add(rackKey);
  const rackFill = new THREE.DirectionalLight(0xfff0dc, 0.5);
  rackFill.position.set(0, 0.3, 1);
  rackScene.add(rackFill);
  const mine = makeRack();
  mine.remove(mine.children[2] as THREE.Object3D); // no floor under it in its own scene: no shadow blob
  rackScene.add(mine);
  const myTiles = makeTiles(SLOT_COUNT);
  mine.add(myTiles);
  const rackCam = new THREE.PerspectiveCamera(RACK_FOV, 4, 0.01, 10);
  let rackView: Rect = { x: 0, y: 0, w: 1, h: 1 };

  let frame: SceneFrame = { width: 1, height: 1, bandTop: 0, bandBottom: 1, rack: { x: 0, y: 0, w: 1, h: 1 } };
  let model: SceneModel | null = null;
  let melds: ReturnType<typeof placeMelds3d> = [];
  const dummy = new THREE.Object3D();
  dummy.rotation.order = 'YXZ';
  const v = new THREE.Vector3();
  const m4 = new THREE.Matrix4();

  const setCell = (mesh: THREE.InstancedMesh, i: number, cell: number) => {
    const o = cellOrigin(cell);
    (mesh.geometry.attributes.aCell as THREE.InstancedBufferAttribute).setXY(i, o.u, o.v);
  };

  const toScreen = (p: THREE.Vector3): { x: number; y: number } => {
    const q = p.clone().project(camera);
    return { x: ((q.x + 1) / 2) * frame.width, y: ((1 - q.y) / 2) * frame.height };
  };
  const boxOf = (pts: THREE.Vector3[], pad = 0): Rect => {
    let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
    for (const p of pts) { const s = toScreen(p); x0 = Math.min(x0, s.x); y0 = Math.min(y0, s.y); x1 = Math.max(x1, s.x); y1 = Math.max(y1, s.y); }
    return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2 };
  };
  /** Screen rectangle of rack points (seen by the rack camera, shown in the rack's place). */
  const rackBoxOf = (pts: THREE.Vector3[]): Rect => {
    let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
    for (const p of pts) {
      const q = p.clone().project(rackCam);
      const x = rackView.x + ((q.x + 1) / 2) * rackView.w;
      const y = rackView.y + ((1 - q.y) / 2) * rackView.h;
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  };
  const feltBox = (x: number, z: number, hw: number, hd: number, pad = 0): Rect => boxOf([
    new THREE.Vector3(x - hw, feltY, z - hd), new THREE.Vector3(x + hw, feltY, z - hd), new THREE.Vector3(x + hw, feltY, z + hd), new THREE.Vector3(x - hw, feltY, z + hd),
  ], pad);

  // ---- the table camera: the playing view (planCamera) or a close look at another player's melds, and the move between them ----
  interface CamPose { pos: [number, number, number]; look: [number, number, number]; fov: number; fullHeight: number; offsetY: number }
  let focus: FocusRel | null = null;
  let cam: CamPose | null = null;
  let camMove: { from: CamPose; start: number; dur: number } | null = null;
  const CAM_MS = 480;
  function playCam(): CamPose {
    const plan = planCamera(frame.width, frame.height, { top: frame.bandTop, near: frame.bandBottom }, introPitch(intro));
    return {
      pos: [plan.position[0], feltY + plan.position[1], plan.position[2]],
      look: [plan.target[0], feltY + plan.target[1], plan.target[2]],
      fov: plan.fov, fullHeight: plan.fullHeight, offsetY: plan.offsetY,
    };
  }
  /** Seen from the owner's side, so their tiles read upright, framed between the top bar and my rack. */
  function focusCam(rel: FocusRel): CamPose {
    const mine3 = melds.filter((p) => ((((p.owner - (model?.view.seat ?? 0)) % 4) + 4) % 4) === rel);
    let x0 = Infinity; let z0 = Infinity; let x1 = -Infinity; let z1 = -Infinity;
    for (const p of mine3) for (const c of p.corners) { x0 = Math.min(x0, c.x); z0 = Math.min(z0, c.z); x1 = Math.max(x1, c.x); z1 = Math.max(z1, c.z); }
    if (!mine3.length) { const r = rackSpot(rel); x0 = x1 = r.x * 0.6; z0 = z1 = r.z * 0.6; }
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    // look straight from the owner's side (their rack's direction from the centre), so the rows run level across the screen
    const r = rackSpot(rel);
    const dx = r.x;
    const dz = r.z;
    const dl = Math.hypot(dx, dz) || 1;
    // the zone's size across and along the owner's view
    const ax = Math.abs(Math.cos(r.yaw)) * (x1 - x0) + Math.abs(Math.sin(r.yaw)) * (z1 - z0);
    const az = Math.abs(Math.sin(r.yaw)) * (x1 - x0) + Math.abs(Math.cos(r.yaw)) * (z1 - z0);
    const dist = 0.5;
    const pitch = (64 * Math.PI) / 180;
    const pos: [number, number, number] = [cx + (dx / dl) * Math.cos(pitch) * dist, feltY + Math.sin(pitch) * dist, cz + (dz / dl) * Math.cos(pitch) * dist];
    // fit between the top bar and the top of my rack, like planCamera (h = tan of half the screen's height)
    const H = frame.height;
    const top = frame.bandTop / H;
    const bottom = Math.max(top + 0.2, (frame.rack.y - 14) / H);
    const band = bottom - top;
    const half = Math.max((az / 2 + 0.04) * Math.sin(pitch), 0.06) / dist;
    const halfW = (ax / 2 + 0.05) / dist;
    const aspect = frame.width / H;
    const h = Math.max(half / band, halfW / (aspect * 0.92), 0.12);
    const c = (top + bottom) / 2;
    const fullHeight = 2 * Math.max(c, 1 - c) * H;
    return { pos, look: [cx, feltY, cz], fov: 2 * Math.atan(h * (fullHeight / H)) * (180 / Math.PI), fullHeight, offsetY: fullHeight / 2 - c * H };
  }
  function applyCam(c: CamPose): void {
    cam = c;
    camera.fov = c.fov;
    camera.aspect = frame.width / c.fullHeight;
    camera.position.set(c.pos[0], c.pos[1], c.pos[2]);
    camera.lookAt(c.look[0], c.look[1], c.look[2]);
    camera.setViewOffset(frame.width, c.fullHeight, 0, c.offsetY, frame.width, frame.height);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
  }
  const mix = (a: number, b: number, u: number) => a + (b - a) * u;
  /** Step the camera move; true while it still moves. */
  function stepCam(now: number): boolean {
    if (!camMove) return false;
    const to = focus ? focusCam(focus) : playCam();
    const u = easeOut((now - camMove.start) / camMove.dur);
    const f = camMove.from;
    applyCam({
      pos: [mix(f.pos[0], to.pos[0], u), mix(f.pos[1], to.pos[1], u), mix(f.pos[2], to.pos[2], u)],
      look: [mix(f.look[0], to.look[0], u), mix(f.look[1], to.look[1], u), mix(f.look[2], to.look[2], u)],
      fov: mix(f.fov, to.fov, u), fullHeight: mix(f.fullHeight, to.fullHeight, u), offsetY: mix(f.offsetY, to.offsetY, u),
    });
    if (u >= 1) { camMove = null; return false; }
    return true;
  }
  function setFocus(rel: FocusRel | null, animate: boolean): void {
    if (rel === focus) return;
    focus = rel;
    if (animate && cam) camMove = { from: cam, start: Date.now(), dur: CAM_MS };
    else { camMove = null; applyCam(focus ? focusCam(focus) : playCam()); }
  }

  let intro = 1;
  function setFrame(next: SceneFrame): void {
    frame = next;
    if (!camMove) applyCam(focus ? focusCam(focus) : playCam());
    // my rack: in the 2D rack's place (a little taller, for the lifted tile), as large as fits, seen from the front
    const r = next.rack;
    rackView = { x: r.x, y: r.y - 12 + rackSlide(intro) * (r.h + 30), w: r.w, h: r.h + 12 };
    const aspect = rackView.w / rackView.h;
    rackCam.aspect = aspect;
    rackCam.fov = RACK_FOV;
    const tanV = Math.tan((RACK_FOV * Math.PI) / 360);
    // visible height of the rack seen from the elevation: front-bottom edge to back-top edge
    const tallSeen = 0.085 * Math.cos(RACK_ELEVATION) + 0.077 * Math.sin(RACK_ELEVATION);
    const dist = Math.max((RACK_FULL_W / 2) / (tanV * aspect), (tallSeen / 2) / tanV) * 1.04;
    const cy = 0.042;
    rackCam.position.set(0, cy + Math.sin(RACK_ELEVATION) * dist, Math.cos(RACK_ELEVATION) * dist);
    rackCam.lookAt(0, cy, 0.004);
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
  const poseOf = (x: number, y: number, z: number, rx: number, yaw: number, scale: number): Pose => {
    qv.setFromEuler(eul.set(rx, yaw, 0, 'YXZ'));
    return { p: [x, y, z], q: [qv.x, qv.y, qv.z, qv.w], s: scale };
  };
  const poseOfMatrix = (m: THREE.Matrix4): Pose => {
    m.decompose(pv, qv, sv);
    return { p: [pv.x, pv.y, pv.z], q: [qv.x, qv.y, qv.z, qv.w], s: sv.x };
  };
  const lifted = (p: Pose, dy: number): Pose => ({ p: [p.p[0], p.p[1] + dy, p.p[2]], q: p.q, s: p.s });
  const at = (p: Pose, x: number, y: number, z: number): Pose => ({ p: [x, y, z], q: p.q, s: p.s });
  /** Where a tile thrown or laid by the player at `rel` starts: above that player's rack (mine is under the bottom of the screen). */
  const fromRack = (rel: Rel, target: Pose): Pose => {
    const r = rackSpot(rel);
    return { p: [r.x, feltY + 0.06, r.z], q: target.q, s: 1 };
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
    const keep = new Set<string>();
    const items: Item[] = [];
    const aim = (item: Item, move: Move) => {
      keep.add(item.key);
      tweens.aim(item.key, item.pose, now, live ? move : { kind: 'snap' });
      items.push(item);
    };
    const flatPose = (x: number, y: number, z: number, yaw: number, up: boolean) => poseOf(x, feltY + y * FLAT_SCALE, z, up ? -Math.PI / 2 : Math.PI / 2, yaw, FLAT_SCALE);
    /** A face-up tile on the felt that belongs to the player at `rel` (meld or discard). */
    const tableTile = (id: number, x: number, y: number, z: number, yaw: number, rel: Rel, cell: number, shadow: boolean) => {
      const key = `t${id}`;
      const pose = flatPose(x, y, z, yaw, true);
      const fresh = !tweens.has(key);
      const move: Move = !fresh ? { kind: 'fly', dur: SHIFT_MS, arc: 0.02 }
        : deal ? { kind: 'snap' }
        : { kind: 'fly', from: fromRack(wasMine.has(id) ? 0 : rel, pose), dur: FLY_MS, arc: FLY_ARC };
      aim({ key, pose, cell, shadow: shadow ? yaw : null, tint: WHITE }, move);
    };
    // melds
    melds = placeMelds3d(view.melds, me);
    let ns = 0;
    for (const p of melds) {
      const rel = (((p.owner - me) % 4) + 4) % 4 as Rel;
      for (const t of p.tiles) tableTile(t.id, t.x, t.y, t.z, t.yaw, rel, tileCell(t.id, okey, { stands: t.stands }), true);
      if (ns < MAX_STRIPS) {
        dummy.position.set(p.strip.x, feltY + 0.0009, p.strip.z);
        dummy.rotation.set(0, p.strip.yaw, 0, 'YXZ');
        dummy.scale.set(p.strip.w, 1, 1);
        dummy.updateMatrix();
        strips.setMatrixAt(ns, dummy.matrix);
        strips.setColorAt(ns, new THREE.Color(MELD_OWNER[p.owner] ?? MELD_OWNER[0]));
        ns++;
      }
    }
    strips.count = ns;
    // green cells where the selected tile fits
    let ng = 0;
    const byId = new Map(view.melds.map((m) => [m.id, m] as const));
    for (const a of next.aims) {
      const p = melds.find((q) => q.id === a.id);
      const old = byId.get(a.id);
      if (!p || !old || ng >= MAX_GLOWS) continue;
      const end = p.ends[growthEnd(old.meld, a.next)];
      dummy.position.set(end.x, feltY + 0.0012, end.z);
      dummy.rotation.set(0, p.yaw, 0, 'YXZ');
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      glows.setMatrixAt(ng++, dummy.matrix);
    }
    glows.count = ng;
    // discards in the corners
    for (const rel of [0, 1, 2, 3] as const) {
      const seat = (me + rel) % 4;
      const pile = view.discards[seat] ?? [];
      discardTiles(pile, rel).forEach((t, i) => tableTile(t.id, t.x, t.y, t.z, t.yaw, rel, tileCell(t.id, okey), i === 0));
    }
    // draw pile (face down, never moves) and the indicator (turned face up when a hand is dealt)
    const pileList = pileTiles(view.pileCount);
    pileList.forEach((t, i) => aim({ key: `p${i}`, pose: flatPose(t.x, t.y, t.z, t.yaw, false), cell: BACK_CELL, shadow: i < 2 ? t.yaw : null, tint: WHITE }, { kind: 'snap' }));
    const top = pileList.length ? pileList[pileList.length - 1]! : { x: PILE_SPOT.x, y: 0, z: PILE_SPOT.z };
    const pileTopPose = (target: Pose): Pose => at(target, top.x, feltY + (top.y + TILE_D) * FLAT_SCALE, top.z);
    {
      const pose = flatPose(INDICATOR_SPOT.x, TILE_D / 2, INDICATOR_SPOT.z, 0.12, true);
      const faceDown = lifted(flatPose(INDICATOR_SPOT.x, TILE_D / 2, INDICATOR_SPOT.z, 0.12, false), 0);
      aim({ key: `i${view.indicator}`, pose, cell: tileCell(view.indicator, okey), shadow: 0.12, tint: WHITE },
        deal || !tweens.has(`i${view.indicator}`) ? { kind: 'fly', from: faceDown, dur: FLY_MS * 1.4, arc: 0.05, delay: 15 * DEAL_STEP_MS } : { kind: 'snap' });
    }
    // the other players' tiles in their racks: we see the backs; a new one comes from the pile (or the corner it was taken from)
    for (const rel of [1, 2, 3] as const) {
      const seat = (me + rel) % 4;
      const group = others[rel];
      hiddenSlots(view.counts[seat] ?? 0).forEach((slot, i) => {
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
      keep.add(key);
      tweens.aim(key, pose, now, live ? move : { kind: 'snap' });
      rack.push({ key, pose, cell: tileCell(id, okey, { islek: next.islek?.has(id) ?? false }), shadow: null, tint: sel ? SELECT_TINT : WHITE });
    });
    rackItems = rack;
    tweens.drop(keep);
    write(now);
  }

  /** Put every tile where it is at `now`: table tiles with their painted shadows, and my rack. */
  function write(now: number): void {
    let n = 0;
    let nb = 0;
    for (const it of tableItems) {
      if (n >= MAX_TABLE_TILES) break;
      const pose = tweens.at(it.key, now) ?? it.pose;
      pv.set(pose.p[0], pose.p[1], pose.p[2]);
      qv.set(pose.q[0], pose.q[1], pose.q[2], pose.q[3]);
      sv.setScalar(pose.s);
      m4.compose(pv, qv, sv);
      tableTiles.setMatrixAt(n, m4);
      tableTiles.setColorAt(n, it.tint);
      setCell(tableTiles, n, it.cell);
      n++;
      if (it.shadow !== null && nb < MAX_TABLE_TILES) {
        const h = Math.max(0, pose.p[1] - feltY);
        dummy.position.set(pose.p[0] + 0.002, feltY + 0.0008, pose.p[2] + 0.003);
        dummy.rotation.set(0, it.shadow, 0, 'YXZ');
        const spread = 1 + h * 3;
        dummy.scale.set(TILE_W * 1.9 * FLAT_SCALE * spread, 1, TILE_H * 1.5 * FLAT_SCALE * spread);
        dummy.updateMatrix();
        blobs.setMatrixAt(nb++, dummy.matrix);
      }
    }
    tableTiles.count = n;
    blobs.count = nb;
    let k = 0;
    for (const it of rackItems) {
      const pose = tweens.at(it.key, now) ?? it.pose;
      pv.set(pose.p[0], pose.p[1], pose.p[2]);
      qv.set(pose.q[0], pose.q[1], pose.q[2], pose.q[3]);
      sv.setScalar(pose.s);
      m4.compose(pv, qv, sv);
      myTiles.setMatrixAt(k, m4);
      myTiles.setColorAt(k, it.tint);
      setCell(myTiles, k, it.cell);
      k++;
    }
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
    const moving = stepCam(now);
    write(now);
    return tweens.busy(now) || moving;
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
      slots.push(rackBoxOf(pts));
    }
    let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
    for (const r of slots) { x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y); x1 = Math.max(x1, r.x + r.w); y1 = Math.max(y1, r.y + r.h); }
    const rackBox = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    const count = model?.view.pileCount ?? 0;
    const pile = feltBox(PILE_SPOT.x, PILE_SPOT.z, 0.04, 0.03, 6);
    const pl = toScreen(v.set(PILE_SPOT.x, feltY + pileTop(count) * FLAT_SCALE + 0.004, PILE_SPOT.z));
    const discards = {} as Record<Rel, Rect>;
    const discardLabels = {} as Record<Rel, { x: number; y: number }>;
    for (const rel of [0, 1, 2, 3] as const) {
      const s = discardSpot(rel);
      discards[rel] = feltBox(s.x, s.z, 0.035, 0.035, 6);
      discardLabels[rel] = toScreen(v.set(s.x + (s.x > 0 ? 0.03 : -0.03), feltY, s.z + 0.03));
    }
    const meldRects = melds.map((p) => ({ id: p.id, rect: boxOf(p.corners.map((c) => new THREE.Vector3(c.x, feltY, c.z))) }));
    const aimRects: { id: number; rect: Rect }[] = [];
    if (model) {
      const byId = new Map(model.view.melds.map((m) => [m.id, m] as const));
      for (const a of model.aims) {
        const p = melds.find((q) => q.id === a.id);
        const old = byId.get(a.id);
        if (!p || !old) continue;
        const end = p.ends[growthEnd(old.meld, a.next)];
        aimRects.push({ id: a.id, rect: feltBox(end.x, end.z, CELL_W * 0.6, CELL_H * 0.6, 4) });
      }
    }
    const zones: { rel: FocusRel; rect: Rect }[] = [];
    for (const rel of [1, 2, 3] as const) {
      const pts = melds.filter((p) => ((((p.owner - (model?.view.seat ?? 0)) % 4) + 4) % 4) === rel).flatMap((p) => p.corners.map((c) => new THREE.Vector3(c.x, feltY, c.z)));
      if (pts.length) zones.push({ rel, rect: boxOf(pts, 8) });
    }
    return { slots, rackBox, pile, pileLabel: pl, discards, discardLabels, melds: meldRects, aims: aimRects, zones };
  }

  function dispose(): void {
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

  return { scene, setFrame, update, render, hits, setIntro, setFocus, setMotion, tick, dispose };
}
