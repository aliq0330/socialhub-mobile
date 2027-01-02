import * as THREE from 'three';

import type { AvatarCreatorConfig } from '@/features/avatar/public';

import type { Worn } from '../skins';

/**
 * Policeman and thief in one: everybody wears the same registered garments all match long, and only their colours change when the sides do (stripes or a
 * uniform with buttons, badge and belt; `tools/games/copsrobbers/people.py` drew it first). Hats, sack and mask are props made here.
 */
export function inUniform(config: AvatarCreatorConfig): AvatarCreatorConfig {
  const girl = config.sex === 'female';
  return { ...config, wings: undefined, top: girl ? 'female_top_grey_turtleneck' : 'male_top_charcoal_sweater', bottom: girl ? 'female_bottom_black_leggings' : 'male_bottom_black_jeans', shoes: girl ? 'female_shoes_black_runners' : 'male_shoes_black_runners', hair: girl ? 'female_hair_ponytail' : 'male_hair_black_crop' };
}

/** "POLİS" in 5 x 7 points a letter, softened, for the back of the uniform. */
export function policeWord(): THREE.DataTexture {
  const ROWS = ['11110 10001 10001 11110 10000 10000 10000', '01110 10001 10001 10001 10001 10001 01110', '10000 10000 10000 10000 10000 10000 11111', '00100 00000 00100 00100 00100 00100 00100', '01111 10000 10000 01110 00001 00001 11110'].map((d) => d.split(' ')); // i18n-ignore: points of the letters
  const [W, H, K] = [32, 9, 6];
  const data = new Uint8Array(W * K * H * K * 4);
  const at = (x: number, y: number): number => { const d = ROWS[Math.floor((x - 1) / 6)]; const [cx, cy] = [(x - 1) % 6, y - 1]; return x > 0 && d && cy >= 0 && cy < 7 && cx < 5 && d[cy]![cx] === '1' ? 1 : 0; };
  for (let y = 0; y < H * K; y += 1) for (let x = 0; x < W * K; x += 1) {
    const [u, v] = [(x + 0.5) / K - 0.5, (y + 0.5) / K - 0.5]; const [a, b] = [Math.floor(u), Math.floor(v)]; const [f, g] = [u - a, v - b];
    const m = (at(a, b) * (1 - f) + at(a + 1, b) * f) * (1 - g) + (at(a, b + 1) * (1 - f) + at(a + 1, b + 1) * f) * g;
    const i = (y * W * K + x) * 4; data[i] = data[i + 1] = data[i + 2] = 255; data[i + 3] = Math.round(255 * Math.max(0, Math.min(1, (m - 0.36) * 4)));
  }
  const t = new THREE.DataTexture(data, W * K, H * K);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

export interface Cloth { material: THREE.Material & { color: THREE.Color }; side(cop: boolean): void; wear(w: Worn): void }
/** The cloth of a garment, dyed: the picture gives the folds only. */
export function dye(old: THREE.MeshStandardMaterial, what: 'top' | 'bottom' | 'shoes', worn: Worn, girl: boolean, word: THREE.Texture, simple: boolean): Cloth {
  const m = simple ? new THREE.MeshLambertMaterial({ map: old.map, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ map: old.map, normalMap: old.normalMap, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.84, side: THREE.DoubleSide });
  const c = (s: string) => new THREE.Color(s);
  const u = { uWord: { value: word }, uDark: { value: c(worn.jersey[0]) }, uLight: { value: c(worn.jersey[1]) }, uCloth: { value: c(worn.cap[0]) }, uBand: { value: c(worn.cap[1]) }, uMetal: { value: c(worn.cap[2]) }, uCop: { value: 0 }, uGirl: { value: girl ? 1 : 0 } };
  const kind = what === 'top' ? 0 : what === 'bottom' ? 1 : 2;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; varying vec3 vRestN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position; vRestN = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest; varying vec3 vRestN; uniform sampler2D uWord; uniform vec3 uDark; uniform vec3 uLight; uniform vec3 uCloth; uniform vec3 uBand; uniform vec3 uMetal; uniform float uCop; uniform float uGirl;')
      .replace('#include <map_fragment>', /* i18n-ignore: shader code */ `
        vec3 seen = texture2D( map, vMapUv ).rgb; float fold = dot( seen, vec3( 0.3, 0.55, 0.15 ) );
        #if KIND == 0
          fold = clamp( fold * mix( 5.2, 2.1, uGirl ), 0.0, 1.0 ); vec3 p = vRest; float ax = abs( p.x ); vec3 dyed;
          if ( uCop < 0.5 ) {
            float along = ax > 0.215 ? ax : p.y; float w = fwidth( along * 13.5 ) + 0.02; float f = abs( fract( along * 13.5 ) - 0.5 ) * 2.0; dyed = mix( uDark, uLight, smoothstep( 0.5 - w, 0.5 + w, f ) );
          } else {
            dyed = uCloth; float front = step( 0.0, vRestN.z ); float body = step( ax, 0.215 );
            float e = fwidth( p.x ) + 0.0008;
            // the front: a strip of buttons, two pockets, a star of metal; the back: the word
            float strip = smoothstep( 0.014 + e, 0.014, ax ) * front * body; dyed *= 1.0 - 0.35 * strip; float by = ( fract( p.y * 11.0 ) - 0.5 ) / 11.0; dyed = mix( dyed, uMetal, smoothstep( 0.0065 + e, 0.0065 - e, length( vec2( p.x, by ) ) ) * front * body );
            vec2 q = vec2( ax - 0.088, p.y - 1.335 ); float pocket = max( abs( q.x ) - 0.042, abs( q.y ) - 0.046 ); dyed *= 1.0 - 0.45 * smoothstep( 0.0045 + e, 0.0, abs( pocket ) ) * front * body;
            vec2 b = vec2( p.x - 0.088, p.y - 1.425 ); float an = atan( b.x, b.y ); float star = length( b ) * ( 1.0 + 0.26 * cos( an * 5.0 + 3.1416 ) ); dyed = mix( dyed, uMetal, smoothstep( 0.027 + e, 0.027 - e, star ) * front * body );
            vec2 k = vec2( 0.5 - p.x / 0.27, ( 1.47 - p.y ) / 0.078 ); if ( front < 0.5 && k.x > 0.0 && k.x < 1.0 && k.y > 0.0 && k.y < 1.0 ) dyed = mix( dyed, vec3( 0.95 ), texture2D( uWord, k ).a * body );
            // shoulders and cuffs
            float strap = smoothstep( 0.010, 0.006, abs( p.z + 0.01 ) - 0.022 ) * step( 0.13, ax ) * step( ax, 0.225 ) * step( 0.55, vRestN.y ); dyed = mix( dyed, uBand, strap ); dyed = mix( dyed, uMetal, strap * step( 0.6, sin( ax * 330.0 ) ) );
          }
          // a dark belt where the jersey ends
          diffuseColor.rgb *= dyed * ( 0.50 + 0.62 * fold );
        #elif KIND == 1
          vec3 dyed = mix( vec3( 0.017, 0.017, 0.022 ), uCloth * 0.62, uCop ); fold = clamp( fold * 5.0, 0.0, 1.2 );
          float seam = smoothstep( 0.55, 0.75, vRestN.x * sign( vRest.x ) ) * smoothstep( 0.026, 0.016, abs( vRest.z + 0.005 ) ); dyed = mix( dyed, uMetal, seam * uCop * 0.85 );
          float belt = smoothstep( 0.003, -0.003, abs( vRest.y - 1.03 ) - 0.019 ); dyed = mix( dyed, vec3( 0.012 ), belt ); dyed = mix( dyed, uMetal, uCop * belt * smoothstep( 0.024, 0.021, abs( vRest.x ) ) * step( 0.0, vRestN.z ) );
          diffuseColor.rgb *= dyed * ( 0.55 + 0.65 * fold );
        #else
          diffuseColor.rgb *= mix( seen, vec3( fold * 0.55 + 0.012 ), uCop * 0.85 );
        #endif`.replace(/KIND/g, String(kind)));
  };
  m.customProgramCacheKey = () => `copsrobbers-cloth-${kind}`;
  return { material: m, side(cop) { u.uCop.value = cop ? 1 : 0; }, wear(w) { u.uDark.value.set(w.jersey[0]); u.uLight.value.set(w.jersey[1]); u.uCloth.value.set(w.cap[0]); u.uBand.value.set(w.cap[1]); u.uMetal.value.set(w.cap[2]); } };
}

/** Hair under a hat: what is covered is pressed to the head (places of the rest pose). */
export function pressed(m: THREE.Material): void {
  const before = m.onBeforeCompile.bind(m);
  const key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    before(s, r);
    s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float under = smoothstep( 1.762, 1.806, position.y ); transformed.xz = mix( transformed.xz, vec2( 0.0, -0.012 ), under * 0.2 ); transformed.y -= under * max( 0.0, position.y - 1.80 ) * 0.22; }'); // i18n-ignore: shader code
  };
  m.customProgramCacheKey = () => `${key}-pressed`;
  m.needsUpdate = true;
}

/** The same for a figure that is one mesh (`kit/stage/oneFigure.ts`): there the points themselves are moved, once. */
export function pressedPoint(name: string, p: THREE.Vector3): void {
  if (!/^(Garment|Under):\w+?_hair_/.test(name)) return;
  const under = THREE.MathUtils.smoothstep(p.y, 1.762, 1.806);
  p.x *= 1 - under * 0.2; p.z += (-0.012 - p.z) * under * 0.2;
  p.y -= under * Math.max(0, p.y - 1.8) * 0.22;
}

/** The burglar's mask, drawn over the skin of the head by its place in the rest pose. */
export function masked(m: THREE.Material, eyeY: number): (on: boolean) => void {
  const u = { uMask: { value: 0 }, uEye: { value: eyeY } };
  const before = m.onBeforeCompile.bind(m);
  const key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    before(s, r);
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFace;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFace = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFace; uniform float uMask; uniform float uEye;').replace('#include <lights_physical_fragment>', /* i18n-ignore: shader code */ `
        if ( uMask > 0.5 ) {
          float ax = abs( vFace.x ); float dy = vFace.y - uEye; float e = fwidth( vFace.y ) + 0.0006;
          float band = smoothstep( e, -e, abs( dy - 0.003 ) - 0.031 + 0.005 * cos( ax * 62.0 ) ); vec2 d = vec2( ( ax - 0.0425 ) / 0.029, ( dy + 0.003 ) / 0.0165 );
          band *= vFace.z > 0.0 ? smoothstep( 0.92, 1.08, length( d ) ) : 1.0; diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.012, 0.012, 0.016 ), band );
        }
        #include <lights_physical_fragment>`);
  };
  m.customProgramCacheKey = () => `${key}-mask`;
  m.needsUpdate = true;
  return (on) => { u.uMask.value = on ? 1 : 0; };
}

/* ------------------------------------------------ hats and sack: one body each, colours at the corners */
type Ring = readonly [r: number, y: number];
class Shape {
  readonly at: number[] = [];
  readonly tone: number[] = [];
  readonly face: number[] = [];
  /** Rings of points around an upright axis at x, y, z; `deep` stretches them to the front. */
  turn(p: readonly Ring[], x: number, y: number, z: number, color: string, n: number, deep = 1): this {
    const c = new THREE.Color(color);
    const from = this.at.length / 3;
    for (const [r, h] of p) for (let i = 0; i <= n; i += 1) { const a = (i / n) * Math.PI * 2; this.at.push(x + Math.sin(a) * r, y + h, z + Math.cos(a) * r * deep); this.tone.push(c.r, c.g, c.b); }
    for (let j = 0; j + 1 < p.length; j += 1) for (let i = 0; i < n; i += 1) { const a = from + j * (n + 1) + i; this.face.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1); }
    return this;
  }
  /** A sheet of points, seen from both sides. */
  sheet(rows: readonly (readonly (readonly [number, number, number])[])[], color: string): this {
    const c = new THREE.Color(color); const w = rows[0]!.length;
    for (const back of [false, true]) { const from = this.at.length / 3; for (const q of rows.flat()) { this.at.push(q[0], q[1] - (back ? 0.004 : 0), q[2]); this.tone.push(c.r, c.g, c.b); }
      for (let j = 0; j + 1 < rows.length; j += 1) for (let i = 0; i + 1 < w; i += 1) { const a = from + j * w + i; const f = [a, a + w, a + w + 1, a, a + w + 1, a + 1]; this.face.push(...(back ? f.reverse() : f)); } }
    return this;
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.at, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.tone, 3)); g.setIndex(this.face); g.computeVertexNormals();
    return g;
  }
}
/** Places are those of the rest pose of the 1.9 m model; `props` hangs them on the bones. */
export function capShape(c: Worn['cap'], n: number): THREE.BufferGeometry {
  const s = new Shape();
  s.turn([[0.104, -0.012], [0.119, -0.004], [0.121, 0.03], [0.119, 0.04]], 0, 1.80, -0.012, c[1], n, 1.12).turn([[0.119, 0.04], [0.152, 0.082], [0.158, 0.1], [0.135, 0.125], [0.065, 0.14], [0.001, 0.143]], 0, 1.80, -0.012, c[0], n, 1.1);
  const row = (r: number, y: number, bend: number) => Array.from({ length: 11 }, (_, i) => { const a = ((-68 + (136 * i) / 10) * Math.PI) / 180; return [r * Math.sin(a), 1.80 + y - bend * Math.abs(Math.sin(a)), -0.012 + r * Math.cos(a) * 1.12] as const; });
  s.sheet([row(0.112, 0.024, 0), row(0.152, 0.018, 0.008), row(0.186, 0.004, 0.02)], c[1]);
  const star = Array.from({ length: 11 }, (_, i) => { const a = (i / 10) * Math.PI * 2; const r = i % 2 ? 0.013 : 0.03; return [Math.sin(a) * r, 1.866 + Math.cos(a) * r, 0.1335 + Math.cos(a) * r * 0.75] as const; });
  s.sheet([star, star.map(() => [0, 1.866, 0.142] as const)], c[2]);
  return s.geometry();
}
/** A knitted cap: ribs, a turned-up brim, a bobble. */
export function beanieShape(color: string, n: number): THREE.BufferGeometry {
  const wool = new THREE.Color(color).lerp(new THREE.Color('#FFFFFF'), 0.13);
  const s = new Shape();
  const m = n * 2;
  const knit = (from: number, c: THREE.Color) => { for (let v = from; v < s.at.length / 3; v += 1) { const k = v % 2 ? 1.22 : 0.66; s.tone[v * 3] = c.r * k; s.tone[v * 3 + 1] = c.g * k; s.tone[v * 3 + 2] = c.b * k; } };
  s.turn([[0.119, 0.03], [0.124, 0.062], [0.109, 0.108], [0.07, 0.139], [0.001, 0.15]], 0, 1.80, -0.012, color, m, 1.12);
  knit(0, wool);
  const brim = s.at.length / 3;
  s.turn([[0.113, -0.02], [0.127, -0.012], [0.131, 0.024], [0.119, 0.036]], 0, 1.80, -0.012, color, m, 1.12);
  knit(brim, wool.clone().lerp(new THREE.Color('#FFFFFF'), 0.16));
  const c = '#C9C4BA';
  return s.turn([[0.001, -0.026], [0.022, -0.018], [0.029, 0], [0.022, 0.018], [0.001, 0.026]], 0, 1.965, -0.012, c, 10).geometry();
}
export function sackShape(c: Worn['sack'], n: number): THREE.BufferGeometry {
  const [x, y, z] = [0.04, 1.0, -0.30];
  const s = new Shape().turn([[0.001, 0], [0.15, 0.015], [0.212, 0.1], [0.218, 0.2], [0.175, 0.33], [0.078, 0.42], [0.06, 0.45]], x, y, z, c[0], n).turn([[0.078, 0.425], [0.086, 0.44], [0.074, 0.458]], x, y, z, c[1], n).turn([[0.06, 0.45], [0.105, 0.52], [0.08, 0.5], [0.001, 0.47]], x, y, z, c[0], n);
  // the sign of the lira on it
  const bar = (x0: number, y0: number, x1: number, y1: number, w: number) => { const d = (px: number, py: number) => [x - px, y + py, z - 0.205 + Math.abs(py - 0.19) * 0.12] as const; const [ux, uy] = [x1 - x0, y1 - y0]; const l = Math.hypot(ux, uy); const [nx, ny] = [(-uy / l) * w, (ux / l) * w]; s.sheet([[d(x0 + nx, y0 + ny), d(x1 + nx, y1 + ny)], [d(x0 - nx, y0 - ny), d(x1 - nx, y1 - ny)]], c[2]); };
  bar(-0.02, 0.29, -0.02, 0.12, 0.012); bar(-0.07, 0.205, 0.035, 0.265, 0.009); bar(-0.07, 0.17, 0.035, 0.23, 0.009); bar(-0.02, 0.125, 0.035, 0.135, 0.011); bar(0.03, 0.13, 0.065, 0.18, 0.011);
  return s.geometry();
}

/** Hangs a thing, made at its place in the rest pose, on a bone. */
export function hang(root: THREE.Object3D, bone: RegExp, mesh: THREE.Object3D): void {
  let b: THREE.Object3D | null = null;
  let skin: THREE.SkinnedMesh | null = null;
  root.traverse((o) => { if (!b && bone.test(o.name)) b = o; if (!skin && (o as THREE.SkinnedMesh).isSkinnedMesh) skin = o as THREE.SkinnedMesh; });
  if (!b || !skin) return;
  const s = skin as THREE.SkinnedMesh;
  const i = s.skeleton.bones.indexOf(b as THREE.Bone);
  if (i < 0) return;
  // rest place of the model -> the bone's own
  mesh.matrix.copy(s.skeleton.boneInverses[i]!).multiply(s.bindMatrix);
  mesh.matrixAutoUpdate = false;
  (b as THREE.Object3D).add(mesh);
}
