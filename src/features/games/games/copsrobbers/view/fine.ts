import * as THREE from 'three';

import { CASTS } from '../../../kit/stage/castShadow';

import { COMMON, HEAVEN } from './fineShaders';

/**
 * "Ultra" in Hırsız Polis (docs/COPS-ROBBERS.md): what the finest picture has more than High. One sky, painted once, gives the dome, the fog and what
 * matt things mirror; one shadow picture of the houses, painted once, gives the sun a sharp edge over the soft baked one; a second one follows the
 * player for people and the truck; and a small picture of the street all around, renewed as one walks, is what windows, paint and puddles mirror.
 */
type Tone = readonly [number, number, number];
export interface FineLook { top: Tone; mid: Tone; low: Tone; clouds: number; night: number; sun: number; clear: boolean; day: string }
export interface FineLight { dir: Tone; sun: Tone; high: Tone; low: Tone }

const v3 = (t: Tone) => new THREE.Vector3(...t);
/** Side of the picture of the houses' shadows, and how many metres it covers: 3 cm a dot. */
const STILL = { dots: 2048, across: 66 } as const;
const MOVING = { dots: 1024, across: 24 } as const;
const HALF = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
/** So far one walks until the street around is painted again (one side of the cube with every picture). */
const STEP = 1.4;

export function createFine(renderer: THREE.WebGLRenderer, look: FineLook, at: FineLight, noise: string) {
  const sunny = look.sun > 0 && Math.max(...at.sun) > 0;
  const linear = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter } as const;
  const pano = new THREE.WebGLRenderTarget(2048, 1024, { ...linear, generateMipmaps: true, wrapS: THREE.RepeatWrapping });
  const cube = () => new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  const [front, back] = [cube(), cube()];
  let [shown, hidden] = [front, back];
  const empty = new THREE.WebGLCubeRenderTarget(1);
  const depth = (dots: number) => new THREE.WebGLRenderTarget(sunny ? dots : 1, sunny ? dots : 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
  const [still, moving] = [depth(STILL.dots), depth(MOVING.dots)];
  const uniforms = {
    pano: { value: pano.texture }, scenic: { value: empty.texture as THREE.Texture }, scenicOn: { value: 0 }, discs: { value: 1 },
    still: { value: still.texture }, stillFrom: { value: new THREE.Matrix4() }, moving: { value: moving.texture }, movingFrom: { value: new THREE.Matrix4() },
    /** Light in an open place without the sun. */
    soft: { value: new THREE.Vector3(...at.high.map((h, i) => h * 0.42 + at.low[i]! * 0.38)) },
  };
  const defines: Record<string, string> = { ...(sunny ? { SUNNY: '' } : {}), ...(look.clear ? { CLEAR: '' } : {}) };

  const kept = () => { const to = renderer.getRenderTarget(); const tone = renderer.getClearColor(new THREE.Color()); const alpha = renderer.getClearAlpha(); return () => { renderer.setRenderTarget(to); renderer.setClearColor(tone, alpha); }; };
  /** Draws into a picture and leaves the renderer as it was. */
  const into = (to: THREE.WebGLRenderTarget, scene: THREE.Scene, camera: THREE.Camera) => { const undo = kept(); renderer.setClearColor(0xffffff, 1); renderer.setRenderTarget(to); renderer.clear(); renderer.render(scene, camera); undo(); };

  /* ------------------------------------------------ the sky, once */
  {
    const golden = look.day === 'golden';
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, defines: look.clear && !look.night ? { PHYSICAL: '' } : {},
      uniforms: { top: { value: v3(look.top) }, mid: { value: v3(look.mid) }, low: { value: v3(look.low) }, sunDir: { value: v3(at.dir) }, sunTone: { value: v3(at.sun).multiplyScalar(look.sun) }, clouds: { value: look.clouds }, night: { value: look.night }, disc: { value: look.sun }, sinks: { value: golden ? 0.085 : Math.asin(at.dir[1]) }, power: { value: golden ? 34 : 17 } },
      vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', // i18n-ignore: shader code
      fragmentShader: HEAVEN(noise),
    }));
    sheet.frustumCulled = false;
    const scene = new THREE.Scene(); scene.add(sheet);
    into(pano, scene, new THREE.Camera());
    sheet.geometry.dispose(); sheet.material.dispose();
  }

  /* ------------------------------------------------ shadows */
  const way = v3(at.dir).normalize();
  const eyeOf = (across: number) => { const c = new THREE.OrthographicCamera(-across / 2, across / 2, across / 2, -across / 2, 1, 160); c.position.copy(way).multiplyScalar(80); c.lookAt(0, 0, 0); c.updateMatrixWorld(); return c; };
  const wideEye = eyeOf(STILL.across);
  const nearEye = eyeOf(MOVING.across);
  nearEye.layers.set(CASTS);
  const [right, up] = [new THREE.Vector3(), new THREE.Vector3()];
  nearEye.matrixWorld.extractBasis(right, up, new THREE.Vector3());
  const outline = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  /** The houses' shadows, once; leaves throw them by their picture. */
  const shadows = (solid: readonly THREE.BufferGeometry[], scales: readonly number[], leaves: THREE.BufferGeometry, leaf: THREE.Texture) => {
    if (!sunny) return;
    const scene = new THREE.Scene();
    const leafy = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { map: { value: leaf } }, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: '#include <packing>\nuniform sampler2D map; varying vec2 u; void main() { if (texture2D(map, u).a < 0.42) discard; gl_FragColor = packDepthToRGBA(gl_FragCoord.z); }' }); // i18n-ignore: shader code
    solid.forEach((g, i) => { const m = new THREE.Mesh(g, outline); m.scale.setScalar(scales[i]!); m.frustumCulled = false; scene.add(m); });
    const l = new THREE.Mesh(leaves, leafy); l.frustumCulled = false; scene.add(l);
    into(still, scene, wideEye);
    uniforms.stillFrom.value.copy(HALF).multiply(wideEye.projectionMatrix).multiply(wideEye.matrixWorldInverse);
    leafy.dispose();
  };
  const follow = (scene: THREE.Scene, x: number, z: number) => {
    if (!sunny) return;
    const dot = MOVING.across / MOVING.dots;
    const a = Math.round((right.x * x + right.z * z) / dot) * dot;
    const b = Math.round((up.x * x + up.z * z) / dot) * dot;
    nearEye.position.copy(way).multiplyScalar(80).addScaledVector(right, a).addScaledVector(up, b);
    nearEye.updateMatrixWorld();
    uniforms.movingFrom.value.copy(HALF).multiply(nearEye.projectionMatrix).multiply(nearEye.matrixWorldInverse);
    const { overrideMaterial } = scene;
    scene.overrideMaterial = outline;
    into(moving, scene, nearEye);
    scene.overrideMaterial = overrideMaterial;
  };

  /* ------------------------------------------------ the street all around */
  const street = new THREE.Scene();
  const eyes = new THREE.CubeCamera(0.3, 400, front);
  eyes.coordinateSystem = renderer.coordinateSystem;
  eyes.updateCoordinateSystem();
  const centre = new THREE.Vector3(0, -99, 0);
  const from = new THREE.Vector3();
  let side = -1;
  const paint = (n: number) => {
    const undo = kept();
    // it must not look into itself, and the sun's disc would sparkle in every pane
    uniforms.scenic.value = empty.texture; const on = uniforms.scenicOn.value; uniforms.scenicOn.value = 0; uniforms.discs.value = 0;
    hidden.texture.generateMipmaps = n === 5;
    renderer.setRenderTarget(hidden, n);
    renderer.clear();
    renderer.render(street, eyes.children[n] as THREE.Camera);
    uniforms.scenicOn.value = on; uniforms.scenic.value = on ? shown.texture : empty.texture; uniforms.discs.value = 1;
    undo();
  };
  const around = (x: number, y: number, z: number, all: boolean) => {
    from.set(x, y, z);
    if (side < 0) { if (from.distanceTo(centre) < STEP) return; centre.copy(from); eyes.position.copy(from); eyes.updateMatrixWorld(true); side = 0; }
    do { paint(side); side += 1; } while (all && side < 6);
    if (side > 5) { [shown, hidden] = [hidden, shown]; uniforms.scenic.value = shown.texture; uniforms.scenicOn.value = 1; side = -1; }
  };

  /* ------------------------------------------------ people and the truck: the sun and the shadow of their place */
  const bodies = { value: v3(at.sun).multiplyScalar((look.sun * Math.PI) / 1.5) };
  const body = (m: THREE.Material, sky: THREE.Color, paintwork = false): void => {
    const before = m.onBeforeCompile.bind(m);
    const key = m.customProgramCacheKey();
    m.onBeforeCompile = (s, r) => {
      before(s, r);
      Object.assign(s.uniforms, uniforms, { uSky: { value: sky }, uSun: bodies, sunDir: { value: way }, sunTone: { value: v3(at.sun).multiplyScalar(look.sun) } });
      s.fragmentShader = s.fragmentShader
        .replace('#include <packing>', '')
        .replace('void main() {', `uniform vec3 uSky; uniform vec3 uSun;\n${sunny ? '#define SUNNY\n' : ''} ${COMMON.replaceAll('luma(', 'luma_(')}\nvoid main() {`)
        .replace('#include <lights_fragment_end>', /* i18n-ignore: shader code */ `
          #include <lights_fragment_end>
          mat3 toWorld = transpose(mat3(viewMatrix)); vec3 wAt = cameraPosition - toWorld * vViewPosition; vec3 wN = normalize(toWorld * normal); float sunHere = sunAt(wAt + sunDir * 0.05, wN);
          reflectedLight.directDiffuse *= sunHere * uSun; reflectedLight.directSpecular *= sunHere * uSun; reflectedLight.indirectDiffuse *= uSky * 1.366; reflectedLight.indirectSpecular *= uSky * 1.366;
          ${paintwork ? 'vec3 wE = normalize(cameraPosition - wAt); float fr = schlick(max(dot(wN, wE), 0.02), 0.2); reflectedLight.indirectSpecular += around(reflect(-wE, wN), 0.22, 1.0) * fr; reflectedLight.directSpecular += sunTone * max(dot(wN, sunDir), 0.0) * sunHere * ggx(wN, wE, sunDir, 0.24);' : ''}`);
    };
    m.customProgramCacheKey = () => `${key}-fine${paintwork ? '-paint' : ''}`;
    m.needsUpdate = true;
  };

  return {
    uniforms, defines, shadows, street, body, sunny,
    /** Before every picture: shadows of who moves, and a piece of the street around where the look goes. */
    frame(scene: THREE.Scene, camera: THREE.PerspectiveCamera, x: number, z: number) {
      follow(scene, x, z);
      const e = camera.matrixWorld.elements;
      around(e[12]! - e[8]! * 2, Math.max(1.2, Math.min(9, e[13]!)), e[14]! - e[10]! * 2, uniforms.scenicOn.value === 0);
    },
    dispose() { for (const t of [pano, front, back, empty, still, moving]) t.dispose(); outline.dispose(); },
  };
}
export type Fine = ReturnType<typeof createFine>;
