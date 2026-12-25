import * as T from 'three';

import type { MirrorUniforms } from './trackMesh';

/**
 * The night circuit's wet road: the scene is drawn once more from below the road at a small size, and the road shader looks the
 * picture up (three.js' Reflector idea, for a flat road at height `level`). Only the two night cities use it, from Medium on.
 */
export interface Mirror {
  uniforms: MirrorUniforms;
  render(renderer: T.WebGLRenderer, scene: T.Scene, cam: T.PerspectiveCamera, hidden: readonly T.Object3D[]): void;
  setSize(width: number, height: number): void;
  dispose(): void;
}

export function mirrorUniforms(): MirrorUniforms {
  return { mirrorMap: { value: null }, mirrorMatrix: { value: new T.Matrix4() }, mirrorOn: { value: 0 } };
}

export function createMirror(uniforms: MirrorUniforms, width: number, height: number, half: boolean, level = 0): Mirror {
  const target = new T.WebGLRenderTarget(Math.max(8, Math.round(width)), Math.max(8, Math.round(height)), { type: half ? T.HalfFloatType : T.UnsignedByteType, depthBuffer: true, generateMipmaps: false });
  const cam = new T.PerspectiveCamera();
  const look = new T.Vector3();
  const pos = new T.Vector3();
  uniforms.mirrorMap.value = target.texture;
  uniforms.mirrorOn.value = 1;
  return {
    uniforms,
    render(renderer, scene, main, hidden) {
      pos.setFromMatrixPosition(main.matrixWorld);
      look.set(0, 0, -1).applyQuaternion(main.quaternion).add(pos);
      cam.position.set(pos.x, 2 * level - pos.y, pos.z);
      cam.up.set(0, 1, 0).applyQuaternion(main.quaternion);
      cam.up.y = -cam.up.y;
      // Mirrored "up" and view direction; the picture comes out left-right mirrored, which the projection below undoes.
      cam.up.negate();
      cam.lookAt(look.x, 2 * level - look.y, look.z);
      cam.near = main.near;
      cam.far = main.far * 0.7;
      cam.projectionMatrix.copy(main.projectionMatrix);
      cam.projectionMatrixInverse.copy(main.projectionMatrixInverse);
      cam.updateMatrixWorld();
      uniforms.mirrorMatrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      const was = hidden.map((o) => o.visible);
      hidden.forEach((o) => (o.visible = false));
      const shadow = renderer.shadowMap.autoUpdate;
      const before = renderer.getRenderTarget();
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, cam);
      renderer.setRenderTarget(before);
      renderer.shadowMap.autoUpdate = shadow;
      hidden.forEach((o, i) => (o.visible = was[i]!));
    },
    setSize: (w, h) => target.setSize(Math.max(8, Math.round(w)), Math.max(8, Math.round(h))),
    dispose() {
      uniforms.mirrorMap.value = null;
      uniforms.mirrorOn.value = 0;
      target.dispose();
    },
  };
}
