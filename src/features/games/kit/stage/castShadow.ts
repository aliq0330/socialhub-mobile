import * as THREE from 'three';

/** Whoever throws a real shadow lies on this layer too. */
export const CASTS = 2;

/**
 * Real shadows of people and things that move, on flat ground ("Ultra"): their outlines as the light sees them, in one picture that the ground
 * looks up. Everything stands on the ground, so no depth is needed. The picture follows the player in whole dots, or the edges would crawl.
 */
export function createCastShadow(light: THREE.Vector3, across: number, dots = 1024) {
  const target = new THREE.WebGLRenderTarget(dots, dots, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false });
  const eye = new THREE.OrthographicCamera(-across / 2, across / 2, across / 2, -across / 2, 1, 260);
  eye.layers.set(CASTS);
  const way = light.clone().normalize();
  eye.position.copy(way).multiplyScalar(130);
  eye.lookAt(0, 0, 0);
  eye.updateMatrixWorld();
  const outline = new THREE.MeshBasicMaterial({ color: '#FFFFFF', side: THREE.DoubleSide, toneMapped: false });
  const [right, up] = [new THREE.Vector3(), new THREE.Vector3()];
  eye.matrixWorld.extractBasis(right, up, new THREE.Vector3());
  const half = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  const from = new THREE.Matrix4();
  const black = new THREE.Color(0);
  const was = new THREE.Color();
  return {
    texture: target.texture,
    /** World place → place in the picture (0..1). */
    from,
    /** One dot of the picture, for soft edges. */
    dot: 1 / dots,
    draw(renderer: THREE.WebGLRenderer, scene: THREE.Scene, x: number, z: number) {
      const step = across / dots;
      const a = Math.round((right.x * x + right.z * z) / step) * step;
      const b = Math.round((up.x * x + up.z * z) / step) * step;
      eye.position.copy(way).multiplyScalar(130).addScaledVector(right, a).addScaledVector(up, b);
      eye.updateMatrixWorld();
      from.copy(half).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse);
      const before = renderer.getRenderTarget();
      const alpha = renderer.getClearAlpha();
      const { overrideMaterial, background } = scene;
      renderer.getClearColor(was);
      renderer.setClearColor(black, 1);
      scene.overrideMaterial = outline;
      scene.background = null;
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, eye);
      renderer.setRenderTarget(before);
      renderer.setClearColor(was, alpha);
      scene.overrideMaterial = overrideMaterial;
      scene.background = background;
    },
    dispose() { target.dispose(); outline.dispose(); },
  };
}
export type CastShadow = ReturnType<typeof createCastShadow>;
