import * as THREE from 'three';

import { roughSphere } from '../../../../core/gl/quickPose.ts';

import { atOnce, fewerStrips, thinning } from './thin.ts';

/**
 * A dressed avatar as ONE mesh with ONE picture (an "atlas"). The full figure is five to eight meshes, each with up to three pictures and a shader of its
 * own: eight people are fifty things to draw, and on a phone every one of them costs JavaScript time (`docs/GAME-PERFORMANCE.md`). Here
 * - the triangles are those of the thin figure (`thinGeometry`), all parts in one list, moved by the same bones;
 * - the picture is painted once, on the graphics chip, by the parts' own materials: each is drawn flat, spread out as its picture lies, into its own
 *   corner. Whatever a game does to a garment (a team's colour, a number, a mask, a uniform) and whatever the player chose (skin, lips, make-up, beard,
 *   hair) is in it without knowing about it. `repaint()` after such a thing has changed;
 * - with `relief` the folds (normal maps) come along in a second picture of the same layout.
 * What cannot be in it stays as it is: capes (moving cloth), glasses and wings (hung on bones).
 *
 * STATUS: rendered in a desktop browser (headless Chromium, software WebGL); never run on a phone (Expo Go / expo-gl).
 */
export interface OneOptions {
  /** Size of a cube in which points become one, body and head/hair: metres. */
  cell: number; fine: number;
  /** Dots along a side of the picture. */
  size: number;
  /** Folds too: a second picture. */
  relief?: boolean;
  /** Moves the points of a part in the rest pose (hair under a cap). */
  shape?: (name: string, place: THREE.Vector3) => void;
}
export interface OneFigure {
  readonly mesh: THREE.SkinnedMesh;
  /** Its colour is laid over everything: the light of the place. */
  readonly material: THREE.MeshStandardMaterial;
  /** Light along its outline, black = none: the colour of a team on who is far away (no ring, no sign; docs/GAME-KIT.md). */
  readonly edge: THREE.Color;
  /** The meshes it stands for. */
  readonly parts: readonly THREE.SkinnedMesh[];
  /** Its picture is made (with the first picture that shows it). */
  painted(): boolean;
  /** Paints it now, a part at a time; otherwise it is painted whole with the first picture that shows it. */
  painting(renderer: THREE.WebGLRenderer): Generator<void>;
  /** A garment or the face has other colours now. */
  repaint(): void;
  dispose(): void;
}

type Rect = readonly [x: number, y: number, w: number, h: number];
export type Corner = 'head' | 'top' | 'bottom' | 'shoes' | 'body' | 'hat' | 'strands' | 'beard';
/** Where each part lies. What is seen most (face, shirt, trousers) has a quarter each. The row from 3/4 up is where holes are cut out. */
export const CORNERS: Record<Corner, Rect> = {
  top: [0, 0, 0.5, 0.5], bottom: [0.5, 0, 0.5, 0.5], head: [0, 0.5, 0.5, 0.5], shoes: [0.5, 0.5, 0.25, 0.25], body: [0.75, 0.5, 0.25, 0.25],
  hat: [0.5, 0.75, 0.25, 0.25], strands: [0.75, 0.75, 0.25, 0.125], beard: [0.75, 0.875, 0.125, 0.125],
};
/** Kept free round a part, so that neighbours do not run into each other in the small versions of the picture. */
const MARGIN = 0.008;
/** How much deeper the skin lies under the cloth: metres. */
const UNDER = 0.004;
/** The picture of the strands lies there twice beside itself: a lock that runs over its edge finds the rest. */
const TILES = 2;

/** From a part's own place in its picture to the place in the atlas. */
export function inCorner(c: Corner, u: number, v: number): [number, number] {
  const [x, y, w, h] = CORNERS[c];
  const k = (t: number) => Math.min(1, Math.max(0, t));
  return [x + MARGIN + k(u) * (w - MARGIN * 2), y + MARGIN + k(v) * (h - MARGIN * 2)];
}

/** What a mesh of the avatar is; null = it cannot be part of the one mesh. */
export function cornerOf(mesh: THREE.SkinnedMesh): Corner | null {
  const key = (mesh.material as THREE.Material).customProgramCacheKey?.() ?? '';
  if (key.startsWith('avatar-cape')) return null;
  if (mesh.name === 'Beard') return 'beard';
  if (mesh.geometry.getAttribute('_hair')) return 'strands';
  if (mesh.name.startsWith('Head')) return 'head';
  const slot = /^Garment:\w+?_(top|bottom|shoes|hair)_/.exec(mesh.name)?.[1];
  if (slot) return slot === 'hair' ? 'hat' : slot as Corner;
  return mesh.geometry.getAttribute('uv') ? 'body' : null;
}

/** The head has no picture of its own: it is rolled out round the neck's axis, the face in the middle and larger than the back. */
export function rollOut(x: number, y: number, z: number, low: number, high: number): [number, number] {
  const a = Math.atan2(x, z + 0.02) / Math.PI;
  return [0.5 + 0.5 * Math.sign(a) * Math.abs(a) ** 0.72, (y - low) / Math.max(1e-6, high - low)];
}

type Attribute = THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
interface Piece { corner: Corner; mesh: THREE.SkinnedMesh; /** The part's own colour, before a game lays light over it. */ own: THREE.Color; flat: THREE.BufferGeometry | null }

const PAINT = (code: string) => `{ vec3 flatOut = ${code}; gl_FragColor = vec4( sqrt( clamp( flatOut, 0.0, 1.0 ) ), diffuseColor.a ); return; }`;

/** The material that paints a part flat: the part's own colours, without any light. */
function flatMaterial(part: Piece): THREE.Material {
  const from = part.mesh.material as THREE.MeshStandardMaterial;
  const m = from.clone();
  // no light, no folds: their pictures need not be sent to the chip for this
  const s = m as Partial<Pick<THREE.MeshStandardMaterial, 'normalMap' | 'roughnessMap' | 'metalnessMap'>>;
  if ('normalMap' in s) s.normalMap = null;
  if ('roughnessMap' in s) s.roughnessMap = s.metalnessMap = null;
  m.defines = { ...from.defines };
  m.color.copy(part.own);
  m.side = THREE.DoubleSide; m.transparent = false; m.alphaTest = 0; m.blending = THREE.NoBlending; m.toneMapped = false; m.fog = false;
  m.onBeforeCompile = (shader, renderer) => {
    from.onBeforeCompile(shader, renderer);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aFlat;').replace('#include <fog_vertex>', 'gl_Position = vec4( aFlat.xy * 2.0 - 1.0, aFlat.z, 1.0 );\n#ifndef FLAT_SHADED\n\tvNormal = normal;\n#endif\n\tvViewPosition = vec3( 0.0, 0.0, 1.0 );');
    shader.fragmentShader = shader.fragmentShader.replace(/#include <lights_(physical|lambert)_fragment>/, (own) => `${PAINT('diffuseColor.rgb')}\n${own}`); // as late as that: a mask may still be drawn just before it
  };
  const key = from.customProgramCacheKey();
  m.customProgramCacheKey = () => `${key}-flat`;
  return m;
}

/** The grey picture of the strands, twice beside itself; the colours of the hair are in the points. */
const STRANDS = /* glsl */ `
  vec2 lock = texture2D( map, vec2( fract( at.x * ${TILES}.0 ), at.y ) ).rg;
  gl_FragColor = vec4( vec3( sqrt( mix( 1.0, clamp( lock.g / 0.32, 0.4, 1.8 ), 0.8 ) / 1.8 ) ), at.y > 0.86 + 0.15 * lock.r ? 0.0 : 1.0 );`;
/** One lock of a beard: whole at the skin, in points at its end. */
const LOCK = /* glsl */ `
  float n = at.x * 4.0; float own = fract( sin( floor( n ) * 12.9898 ) * 43758.5453 ); float off = abs( fract( n ) - 0.5 );
  gl_FragColor = vec4( vec3( 0.92 - 0.25 * off ), off < 0.56 * ( 1.0 - smoothstep( 0.35, 0.65 + 0.35 * own, at.y ) ) ? 1.0 : 0.0 );`;
const FLAT_VERTEX = 'varying vec2 at; uniform vec4 corner; void main() { at = uv; gl_Position = vec4( ( corner.xy + uv * corner.zw ) * 2.0 - 1.0, 0.0, 1.0 ); }';

/** Fills what no triangle has painted with the colour that lies next to it, or the edges of every part would be seen from afar. */
const FILL = /* glsl */ `
  varying vec2 at; uniform sampler2D map; uniform float cutHat;
  void main() {
    vec4 c = texture2D( map, at ); float a = c.a;
    bool cut = at.y > 0.75 && at.x > 0.5 && ( at.x > 0.75 || cutHat > 0.5 );
    // of the body only hands, neck and ankles are left, small islands: round them lies the skin of the neck, not the shoes and the hair of the neighbours
    bool skin = at.x > 0.75 && at.y > 0.5 && at.y < 0.75;
    vec4 neck = textureLod( map, vec2( 0.25, 0.53 ), 2.0 );
    for ( int i = 1; i < 9; i ++ ) { if ( c.a > 0.3 ) break; if ( skin && i > 2 && neck.a > 0.3 ) { c = neck; break; } c = textureLod( map, at, float( i ) ); }
    gl_FragColor = vec4( c.a > 0.001 ? c.rgb / c.a : vec3( 0.5 ), cut ? a : 1.0 );
  }`;
const FLAT_BUMP = /* glsl */ `
  vec3 n = texture2D( map, at ).xyz * 2.0 - 1.0; gl_FragColor = vec4( vec3( n.xy * scale, 1.0 ) * 0.5 + 0.5, 1.0 );`;

/** When any figure was painted last. */
let lastPaint = 0;
export const sincePainting = (): number => performance.now() - lastPaint;
/** Holds what painting needs, one for every renderer. */
interface Easel { raw: THREE.WebGLRenderTarget; scene: THREE.Scene; eye: THREE.Camera; quad: THREE.BufferGeometry }
const easels = new WeakMap<THREE.WebGLRenderer, Map<number, Easel>>();
function easelOf(renderer: THREE.WebGLRenderer, size: number): Easel {
  let all = easels.get(renderer);
  if (!all) { all = new Map(); easels.set(renderer, all); }
  let e = all.get(size);
  if (!e) { e = { raw: canvas(size, true), scene: new THREE.Scene(), eye: new THREE.Camera(), quad: new THREE.PlaneGeometry(2, 2) }; e.scene.matrixWorldAutoUpdate = false; all.set(size, e); }
  return e;
}
/** The shared canvas is only needed while people come in. */
export function putEaselAway(renderer: THREE.WebGLRenderer): void {
  const all = easels.get(renderer);
  if (!all) return;
  for (const e of all.values()) { e.raw.dispose(); e.quad.dispose(); }
  easels.delete(renderer);
}
function canvas(size: number, depth: boolean): THREE.WebGLRenderTarget {
  const t = new THREE.WebGLRenderTarget(size, size, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: depth });
  t.texture.colorSpace = THREE.NoColorSpace;
  return t;
}

/** Light on the whole figure: what `studioShade.ts` does for skin and cloth, in one shader for both. `aMade`: metal, roughness, skin (1) or not (0). */
function light(material: THREE.MeshStandardMaterial, studio: { value: number }, env: string, edge: THREE.Color): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uStudio = studio;
    shader.uniforms.uEdge = { value: edge };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aMade;\nvarying vec3 vMade;').replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvMade = aMade;');
    const wrap = `vec3 wrap = mix( vec3( 0.2 ), vec3( 0.23, 0.17, 0.14 ), vMade.z );
	reflectedLight.directDiffuse += clamp( ( vec3( dot( geometryNormal, directLight.direction ) ) + wrap ) / ( 1.0 + wrap ), 0.0, 1.0 ) * directLight.color * BRDF_Lambert( material.diffuseColor );`;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* i18n-ignore: shader code */ `#include <common>\nvarying vec3 vMade;\nuniform vec3 uEdge;\n${env}`)
      // the picture holds the root of the colours: dark cloth keeps its steps in eight bits
      .replace('#include <map_fragment>', 'vec4 dots = texture2D( map, vMapUv );\n\tdiffuseColor *= vec4( dots.rgb * dots.rgb, dots.a );')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vMade.y;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMade.x;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n\tif ( ! gl_FrontFacing ) normal = normalize( normal + vec3( 0.0, 1.3, 0.7 ) );')
      .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );', wrap))
      .replace('#include <lights_fragment_end>', `
	radiance += studioEnv( reflect( - geometryViewDir, geometryNormal ), material.roughness );
	#include <lights_fragment_end>
	float edgeLight = 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ); edgeLight *= edgeLight * mix( 1.0, edgeLight, vMade.z );
	reflectedLight.indirectDiffuse += uStudio * edgeLight * ( 0.35 + 0.65 * smoothstep( -0.6, 0.6, geometryNormal.y ) ) * ( 1.0 - metalnessFactor ) * mix( material.diffuseColor * 0.45 + vec3( 0.006 ), material.diffuseColor * vec3( 0.34, 0.24, 0.20 ), vMade.z );
	reflectedLight.indirectDiffuse += uStudio * vMade.z * material.diffuseColor * vec3( 0.36, 0.25, 0.21 ) * smoothstep( 0.25, -0.75, geometryNormal.y );
	reflectedLight.indirectDiffuse += uEdge * smoothstep( 0.16, 0.72, edgeLight );`);
  };
  material.customProgramCacheKey = () => 'avatar-one';
}

/** Thin meshes are worked out once for everybody who wears them (`thin.ts` counts its own in the same way). */
const made = new Map<string, { geometry: THREE.BufferGeometry; users: number }>();
function* thinOnce(mesh: THREE.SkinnedMesh, step: number, out: 1 | -1): Generator<void, { geometry: THREE.BufferGeometry; done(): void }> {
  const g = mesh.geometry; const index = g.index!.array; const pos = g.attributes.position as Attribute;
  let h = 7;
  for (let i = 0; i < index.length; i += 3) h = (Math.imul(h, 31) + index[i]!) | 0;
  for (let v = 0; v < pos.count; v += 5) h = (Math.imul(h, 31) + Math.round((pos.getX(v) + pos.getY(v) * 3 + pos.getZ(v) * 7) * 1e5)) | 0;
  const key = `${mesh.name}#${index.length}#${h}#${step}`;
  yield;
  let e = made.get(key);
  if (!e) { const geometry = yield* thinning(g, step, out); e = made.get(key) ?? { geometry, users: 0 }; made.set(key, e); }
  e.users += 1;
  const mine = e;
  return { geometry: e.geometry, done() { if ((mine.users -= 1) <= 0) { made.delete(key); mine.geometry.dispose(); } } };
}

const soft = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
interface HairTones { uHairRoot: { value: THREE.Color }; uHairTip: { value: THREE.Color } }

/** One mesh for everything of `root` that can be in it; null when there is nothing. */
export const oneFigure = (root: THREE.Object3D, studio: { strength: { value: number }; env: string }, options: OneOptions): OneFigure | null => atOnce(joining(root, studio, options));
/** The same a part at a time. Until the end nothing of `root` has changed. */
export function* joining(root: THREE.Object3D, studio: { strength: { value: number }; env: string }, { cell, fine, size, relief = false, shape }: OneOptions): Generator<void, OneFigure | null> {
  const pieces: Piece[] = [];
  let body: THREE.SkinnedMesh | null = null;
  root.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh || !mesh.geometry.index || /:(thin|one)$/.test(mesh.name)) return;
    const corner = cornerOf(mesh);
    if (!corner || (body && mesh.skeleton !== body.skeleton) || (corner !== 'strands' && pieces.some((p) => p.corner === corner))) return;
    body ??= mesh;
    pieces.push({ corner, mesh, own: (mesh.material as THREE.MeshStandardMaterial).color.clone(), flat: null });
  });
  const first = pieces[0];
  if (!first) return null;
  const scale = first.mesh.getWorldScale(new THREE.Vector3()).x || 1;

  /* ---- the triangles of all parts in one list */
  const thin: { geometry: THREE.BufferGeometry; done(): void }[] = [];
  for (const { mesh, corner } of pieces) thin.push(corner === 'beard' ? { geometry: fewerStrips(mesh.geometry, 3), done() {} } : yield* thinOnce(mesh, (corner === 'head' || corner === 'strands' || corner === 'hat' ? fine : cell) / scale, mesh.name.startsWith('Garment') ? 1 : -1));
  let points = 0;
  let corners = 0;
  for (const { geometry } of thin) { points += geometry.getAttribute('position').count * 2; corners += geometry.index!.count; }
  const position = new Float32Array(points * 3); const normal = new Int8Array(points * 4); const uv = new Float32Array(points * 2); const color = new Float32Array(points * 3);
  const made3 = new Uint8Array(points * 4); const skinIndex = new Uint16Array(points * 4); const skinWeight = new Float32Array(points * 4);
  const list = new Uint32Array(corners);
  const hands = new Set(first.mesh.skeleton.bones.flatMap((b, i) => (/Hand/.test(b.name) ? [i] : [])));
  let at = 0;
  let to = 0;
  const place = new THREE.Vector3(); const tone = new THREE.Color();
  for (const [i, { mesh, corner }] of pieces.entries()) {
    const g = thin[i]!.geometry;
    const [p, n, t, h, k, si, sw, rest, lock] = ['position', 'normal', 'uv', '_hair', '_surface', 'skinIndex', 'skinWeight', 'aRest', 'aLock'].map((name) => g.getAttribute(name) as Attribute | undefined);
    const mat = mesh.material as THREE.MeshStandardMaterial;
    const hair = mat.userData.hair as HairTones | undefined;
    const [low, high] = corner === 'head' ? headSpan(rest ?? p!) : [0, 1];
    const shift = corner === 'strands' || !t ? [0, 0] : [Math.floor(leastOf(t, 0) + 0.02), Math.floor(leastOf(t, 1) + 0.02)];
    const known = new Map<number, number>();
    const index = g.index!.array;
    for (let c = 0; c < index.length; c += 3) {
      if (c % 1500 === 1497) yield;
      // a lock's triangle is moved as a whole to where the picture begins; a triangle over the back seam of the head keeps to one side
      const us = [0, 1, 2].map((q) => { const v = index[c + q]!; return corner === 'head' ? rollOut((rest ?? p!).getX(v), (rest ?? p!).getY(v), (rest ?? p!).getZ(v), low, high)[0] : t ? t.getX(v) : 0; });
      const turn = corner === 'strands' ? Math.floor(Math.min(...us)) : 0;
      const seam = corner === 'head' && Math.max(...us) - Math.min(...us) > 0.5;
      for (let q = 0; q < 3; q += 1) {
        const v = index[c + q]!;
        const key = (v * 64 + turn + 16) * 2 + (seam && us[q]! < 0.5 ? 1 : 0);
        let e = known.get(key);
        if (e === undefined) {
          e = at; at += 1; known.set(key, e);
          place.set(p!.getX(v), p!.getY(v), p!.getZ(v));
          shape?.(mesh.name, place);
          const long = Math.hypot(n!.getX(v), n!.getY(v), n!.getZ(v)) || 1;
          // with fewer triangles cloth cuts its corners: the skin under it lies a little deeper, or it shows through in spots (the hands stay as they are)
          if (corner === 'body' && !hands.has(si!.getComponent(v, 0))) { const k = -UNDER / scale / long; place.x += n!.getX(v) * k; place.y += n!.getY(v) * k; place.z += n!.getZ(v) * k; }
          place.toArray(position, e * 3);
          normal[e * 4] = (n!.getX(v) / long) * 127; normal[e * 4 + 1] = (n!.getY(v) / long) * 127; normal[e * 4 + 2] = (n!.getZ(v) / long) * 127;
          tone.setRGB(1, 1, 1);
          let [a, b] = [0, 0];
          if (corner === 'head') [a, b] = [seam && us[q]! < 0.5 ? 1 : us[q]!, rollOut(0, (rest ?? p!).getY(v), 1, low, high)[1]];
          else if (corner === 'strands') {
            [a, b] = [(us[q]! - turn) / TILES, t!.getY(v)];
            if (hair && h) { const [along, own, lit] = [h.getX(v), h.getY(v), h.getZ(v)]; tone.copy(hair.uHairRoot.value).lerp(hair.uHairTip.value, soft(0.02, 0.85, along + (own - 0.5) * 0.22)).multiplyScalar((0.91 + 0.18 * own) * (0.45 + 0.55 * lit) * 1.8); }
          } else if (corner === 'beard') {
            [a, b] = [lock!.getX(v), lock!.getY(v)];
            if (hair) { const tip = hair.uHairTip.value; const pale = soft(0.12, 0.55, tip.r * 0.2126 + tip.g * 0.7152 + tip.b * 0.0722); tone.copy(hair.uHairRoot.value).lerp(tip, Math.min(1, 0.2 + 0.42 * pale + 0.34 * b + 0.3 * lock!.getZ(v))).multiplyScalar(0.55 + 0.45 * lock!.getW(v)); }
          } else if (t) [a, b] = [t.getX(v) - shift[0]!, t.getY(v) - shift[1]!];
          // pictures of a model begin at the top, a canvas at the bottom; both are turned the same way here, so nothing has to be turned over
          const spot = inCorner(corner, a, b);
          uv[e * 2] = spot[0]; uv[e * 2 + 1] = spot[1];
          tone.toArray(color, e * 3);
          const skin = corner === 'head' || corner === 'body';
          made3[e * 4] = k ? k.getX(v) * 255 : skin ? 0 : Math.min(1, mat.metalness ?? 0) * 255;
          made3[e * 4 + 1] = (k ? k.getY(v) : skin ? 0.56 : hair ? 0.62 : Math.max(0.3, mat.roughness ?? 0.85)) * 255;
          made3[e * 4 + 2] = skin ? 255 : 0;
          for (let j = 0; j < 4; j += 1) { skinIndex[e * 4 + j] = si!.getComponent(v, j); skinWeight[e * 4 + j] = sw!.getComponent(v, j); }
        }
        list[to] = e; to += 1;
      }
    }
  }
  yield;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position.slice(0, at * 3), 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal.slice(0, at * 4), 4, true));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv.slice(0, at * 2), 2));
  geometry.setAttribute('color', new THREE.BufferAttribute(color.slice(0, at * 3), 3));
  geometry.setAttribute('aMade', new THREE.BufferAttribute(made3.slice(0, at * 4), 4, true));
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex.slice(0, at * 4), 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight.slice(0, at * 4), 4));
  geometry.setIndex(new THREE.BufferAttribute(at < 65536 ? Uint16Array.from(list) : list, 1));
  for (const t of thin) t.done();

  /* ---- the picture */
  const picture = canvas(size, false);
  const folds = relief ? canvas(size, false) : null;
  const holes = pieces.some((p) => p.corner === 'strands' || p.corner === 'beard');
  const cutHat = pieces.some((p) => p.corner === 'hat' && !!(p.mesh.material as THREE.MeshStandardMaterial).alphaMap);
  const material = new THREE.MeshStandardMaterial({ map: picture.texture, vertexColors: true, side: THREE.DoubleSide, roughness: 0.8, alphaTest: holes || cutHat ? 0.42 : 0, normalMap: folds?.texture ?? null });
  const edge = new THREE.Color(0, 0, 0);
  light(material, studio.strength, studio.env, edge);
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.name = `${root.name || 'figure'}:one`;
  mesh.frustumCulled = false;
  roughSphere(mesh);
  first.mesh.parent!.add(mesh);
  mesh.bind(first.mesh.skeleton, first.mesh.bindMatrix);

  let fresh = false;
  let ever = false;
  const painting = function* (renderer: THREE.WebGLRenderer): Generator<void> {
    fresh = ever = true;
    lastPaint = performance.now();
    const gone: { dispose(): void }[] = [];
    const sheet = (fragment: string, uniforms: Record<string, THREE.IUniform>, rect?: Rect) => {
      const m = new THREE.ShaderMaterial({ uniforms: { ...uniforms, corner: { value: new THREE.Vector4(...(rect ?? [0, 0, 1, 1])) } }, vertexShader: FLAT_VERTEX, fragmentShader: fragment.includes('void main') ? fragment : /* i18n-ignore: shader code */ `varying vec2 at; uniform sampler2D map; uniform float scale; void main() {${fragment}}`, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
      gone.push(m);
      const q = new THREE.Mesh(easelOf(renderer, size).quad, m); q.frustumCulled = false; q.matrixAutoUpdate = false;
      return q;
    };
    /** One after the other onto the same canvas, each leaves the renderer as it was: the picture of the game may be drawn in between. */
    const draw = (target: THREE.WebGLRenderTarget, thing: THREE.Object3D | null, clear: number | null) => {
      const { scene, eye } = easelOf(renderer, size);
      const before = { target: renderer.getRenderTarget(), color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), auto: renderer.autoClear, shadows: renderer.shadowMap.autoUpdate };
      try {
        renderer.shadowMap.autoUpdate = false;
        scene.children = thing ? [thing] : [];
        if (clear !== null) renderer.setClearColor(clear, 0);
        renderer.autoClear = clear !== null;
        renderer.setRenderTarget(target);
        renderer.render(scene, eye);
      } finally {
        scene.children = [];
        renderer.setRenderTarget(before.target);
        renderer.setClearColor(before.color, before.alpha);
        renderer.autoClear = before.auto;
        renderer.shadowMap.autoUpdate = before.shadows;
        lastPaint = performance.now();
      }
    };
    const within = (c: Corner): Rect => { const [x, y, w, h] = CORNERS[c]; return [x + MARGIN, y + MARGIN, w - MARGIN * 2, h - MARGIN * 2]; };
    const own = (p: Piece) => p.mesh.material as THREE.MeshStandardMaterial;
    try {
      const { raw } = easelOf(renderer, size);
      const seen = new Set<Corner>();
      for (const p of pieces) {
        if (seen.has(p.corner)) continue;
        const clear = seen.size === 0 ? 0 : null;
        seen.add(p.corner);
        if (p.corner === 'strands') draw(raw, sheet(STRANDS, { map: { value: own(p).map } }, within('strands')), clear);
        else if (p.corner === 'beard') draw(raw, sheet(LOCK, {}, within('beard')), clear);
        else {
          p.flat ??= flatten(p.mesh.geometry, p.corner);
          yield;
          const m = flatMaterial(p); gone.push(m);
          // a thin triangle may reach over a gap between two pieces of the cloth: FILL gives it the colour beside it (the garment's own picture is often white there)
          const x = new THREE.Mesh(p.flat, m); x.frustumCulled = false; x.matrixAutoUpdate = false;
          draw(raw, x, clear);
        }
        yield;
      }
      draw(picture, sheet(FILL, { map: { value: raw.texture }, cutHat: { value: cutHat ? 1 : 0 } }), 0);
      if (folds) {
        yield;
        const bumps = pieces.filter((p, i) => own(p).normalMap && p.corner !== 'beard' && p.corner !== 'head' && pieces.findIndex((q) => q.corner === p.corner) === i);
        draw(folds, null, 0x8080ff);
        for (const p of bumps) {
          const tiles = p.corner === 'strands' ? `vec2( fract( at.x * ${TILES}.0 ), at.y )` : 'at';
          draw(folds, sheet(FLAT_BUMP.replace('map, at', `map, ${tiles}`), { map: { value: own(p).normalMap }, scale: { value: own(p).normalScale.x } }, within(p.corner)), null);
          yield;
        }
      }
    } finally {
      for (const g of gone) g.dispose();
      for (const p of pieces) { p.flat?.dispose(); p.flat = null; }
    }
  };
  const paint = (renderer: THREE.WebGLRenderer) => { atOnce(painting(renderer)); };
  // when eight people change their clothes at once they do it one after the other, never in one picture
  // with the picture that shows it first, behind the loading screen: only then is it certain which renderer draws it
  mesh.onBeforeRender = (renderer) => { if (!fresh && (!ever || performance.now() - lastPaint > 45)) paint(renderer); };
  return {
    mesh, material, edge, parts: pieces.map((p) => p.mesh),
    painted: () => fresh,
    painting,
    repaint() { fresh = false; },
    dispose() { mesh.removeFromParent(); geometry.dispose(); material.dispose(); picture.dispose(); folds?.dispose(); },
  };
}

function apart(a: Attribute): Attribute {
  if (!('data' in a)) return new THREE.BufferAttribute(a.array.slice(), a.itemSize, a.normalized);
  return new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(a.data.array.slice(), a.data.stride), a.itemSize, a.offset, a.normalized);
}
function leastOf(a: Attribute, item: number): number {
  let low = Infinity;
  for (let i = 0; i < a.count; i += 1) low = Math.min(low, a.getComponent(i, item));
  return low;
}
function headSpan(p: Attribute): [number, number] {
  let [low, high] = [Infinity, -Infinity];
  for (let i = 0; i < p.count; i += 1) { const y = p.getY(i); low = Math.min(low, y); high = Math.max(high, y); }
  return [low, high];
}

/** The whole part (every triangle) with its place in the atlas: what is drawn to paint it. */
function flatten(g: THREE.BufferGeometry, corner: Corner): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  // copies: throwing this geometry away would take the points out of the chip's memory, and with them those of the figure that may still be drawn
  for (const [name, a] of Object.entries(g.attributes) as [string, Attribute][]) if (!/^skin(Index|Weight)$/.test(name)) out.setAttribute(name, apart(a));
  const rest = (g.getAttribute('aRest') ?? g.getAttribute('position')) as Attribute;
  const t = g.getAttribute('uv') as Attribute | undefined;
  const flat = new Float32Array(rest.count * 3);
  const head = corner === 'head';
  const [low, high] = head ? headSpan(rest) : [0, 1];
  const shift = head || !t ? [0, 0] : [Math.floor(leastOf(t, 0) + 0.02), Math.floor(leastOf(t, 1) + 0.02)];
  const own = new Float32Array(rest.count);
  for (let i = 0; i < rest.count; i += 1) {
    const [u, v] = head ? rollOut(rest.getX(i), rest.getY(i), rest.getZ(i), low, high) : [t!.getX(i) - shift[0]!, t!.getY(i) - shift[1]!];
    own[i] = u;
    const [x, y] = inCorner(corner, u, v);
    flat[i * 3] = x; flat[i * 3 + 1] = y;
    // of a head the outermost skin counts, not the inside of the nose
    flat[i * 3 + 2] = head ? 0.5 - Math.min(0.9, Math.hypot(rest.getX(i), rest.getZ(i) + 0.02) * 3) : 0;
  }
  out.setAttribute('aFlat', new THREE.BufferAttribute(flat, 3));
  if (head) {
    const index = g.index!.array; const kept: number[] = [];
    for (let i = 0; i < index.length; i += 3) { const us = [own[index[i]!]!, own[index[i + 1]!]!, own[index[i + 2]!]!]; if (Math.max(...us) - Math.min(...us) < 0.5) kept.push(index[i]!, index[i + 1]!, index[i + 2]!); }
    out.setIndex(kept);
  } else out.setIndex(new THREE.BufferAttribute(g.index!.array.slice(), 1));
  return out;
}
