import * as THREE from 'three';

import type { MapDef } from '../engine/map.ts';

/**
 * Sharp shadows of the sun for a whole map in one picture. Buildings, props and trees never move and neither does the sun, so their
 * depth is drawn once behind the curtain and every material reads it (`baked.ts`); only people need a moving shadow map.
 */
export interface SunShadow {
  /** Something was added (a model arrived): draw the picture again at the next chance. */
  dirty(): void;
  /** Draws the picture when something changed; `before` is called only then. */
  draw(renderer: THREE.WebGLRenderer, before: () => void): void;
  texture: THREE.Texture;
  /** World place → picture (0..1) and depth. */
  matrix: THREE.Matrix4;
  /** Metres of one step in depth 0..1. */
  range: number;
  dispose(): void;
}

const VERT = `varying vec2 vU;
void main() {
  vU = uv; vec4 p = vec4(position, 1.0);
  #ifdef USE_INSTANCING
    p = instanceMatrix * p;
  #endif
  gl_Position = projectionMatrix * modelViewMatrix * p;
}`;
// Depth in three bytes; the fourth stays 1 so that nothing is mixed.
const PACK = 'vec4 nfPack(float d) { vec3 e = fract(d * vec3(1.0, 255.0, 65025.0)); e -= e.yzz * vec3(1.0 / 255.0, 1.0 / 255.0, 0.0); return vec4(e, 1.0); }';

/** `casters`: every mesh of the map that throws a shadow. A mesh with `userData.cut` is a picture with holes (trees). */
export function createSunShadow(map: MapDef, size: number, casters: THREE.Object3D): SunShadow {
  const sun = map.sun ?? [0, 1, 0];
  const cam = new THREE.OrthographicCamera();
  cam.position.set(sun[0] * 120, sun[1] * 120, sun[2] * 120);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld();
  // Just around the map, from the tunnel to the roofs.
  const view = new THREE.Matrix4().copy(cam.matrixWorld).invert();
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  for (const x of [map.bounds.x0, map.bounds.x1]) for (const z of [map.bounds.z0, map.bounds.z1]) for (const y of [-3.5, 9]) box.expandByPoint(v.set(x, y, z).applyMatrix4(view));
  cam.left = box.min.x;
  cam.right = box.max.x;
  cam.bottom = box.min.y;
  cam.top = box.max.y;
  // What stands outside the walls (houses, trees) and higher than the roofs also throws shadows.
  cam.near = -box.max.z - 45;
  cam.far = -box.min.z + 2;
  cam.updateProjectionMatrix();
  const target = new THREE.WebGLRenderTarget(size, size, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: true, stencilBuffer: false });
  const solid = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: `${PACK} void main() { gl_FragColor = nfPack(gl_FragCoord.z); }`, side: THREE.DoubleSide, toneMapped: false }); // i18n-ignore: shader code
  const cut = new THREE.ShaderMaterial({
    uniforms: { map: { value: null } },
    vertexShader: VERT,
    fragmentShader: `uniform sampler2D map; varying vec2 vU; ${PACK} void main() { if (texture2D(map, vU + vec2(0.5, 0.0)).g < 0.5) discard; gl_FragColor = nfPack(gl_FragCoord.z); }`, // i18n-ignore: shader code
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const matrix = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(view);
  let old = true;
  const scene = new THREE.Scene();
  scene.matrixAutoUpdate = false;
  return {
    texture: target.texture,
    matrix,
    range: cam.far - cam.near,
    dirty() {
      old = true;
    },
    draw(renderer, before) {
      if (!old) return;
      old = false;
      before();
      // The meshes borrow the depth materials for one picture.
      const swapped: { m: THREE.Mesh; mat: THREE.Material | THREE.Material[] }[] = [];
      const hidden: THREE.Object3D[] = [];
      casters.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!(m.isMesh || (o as THREE.Points).isPoints || (o as THREE.Sprite).isSprite || (o as THREE.LineSegments).isLine)) return;
        if (!m.userData.casts) {
          if (o.visible) {
            hidden.push(o);
            o.visible = false;
          }
          return;
        }
        swapped.push({ m, mat: m.material });
        const picture = m.userData.cut ? (m.material as THREE.MeshLambertMaterial).map : null;
        if (picture) cut.uniforms.map!.value = picture;
        m.material = picture ? cut : solid;
      });
      const parent = casters.parent;
      const auto = renderer.autoClear;
      const shadowOn = renderer.shadowMap.enabled;
      renderer.shadowMap.enabled = false;
      const was = renderer.getRenderTarget();
      const clear = renderer.getClearColor(new THREE.Color());
      const alpha = renderer.getClearAlpha();
      scene.add(casters);
      renderer.setClearColor(0xffffff, 1);
      renderer.setRenderTarget(target);
      renderer.autoClear = true;
      renderer.render(scene, cam);
      renderer.autoClear = auto;
      renderer.setRenderTarget(was);
      renderer.setClearColor(clear, alpha);
      renderer.shadowMap.enabled = shadowOn;
      if (parent) parent.add(casters);
      else scene.remove(casters);
      for (const s of swapped) s.m.material = s.mat;
      for (const o of hidden) o.visible = true;
    },
    dispose() {
      target.dispose();
      solid.dispose();
      cut.dispose();
    },
  };
}
