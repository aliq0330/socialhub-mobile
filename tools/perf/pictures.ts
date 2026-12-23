import * as THREE from 'three';

/** A renderer on a page of its own, and a way to wait until the graphics side has really finished. */
export function pictures(w: number, h: number): { three: THREE.WebGLRenderer; finish(): void } {
  const canvas = document.createElement('canvas');
  document.body.append(canvas);
  const three = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
  three.setPixelRatio(1);
  three.setSize(w, h, false);
  three.debug.onShaderError = (gl, _p, v, f) => console.error('SHADER', gl.getShaderInfoLog(v as WebGLShader), gl.getShaderInfoLog(f as WebGLShader));
  const one = new Uint8Array(4);
  return { three, finish: () => three.getContext().readPixels(0, 0, 1, 1, 6408, 5121, one) };
}
