import * as THREE from 'three';

/**
 * Shared geometries and materials. Every avatar and every scene piece reuses these, so adding a player allocates no
 * new GPU buffers (a big saver on low-end phones). Materials are cached per colour.
 */
export const geo = {
  box: new THREE.BoxGeometry(1, 1, 1),
  sphere: new THREE.SphereGeometry(1, 10, 8),
  cap: new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.58),
  cylinder: new THREE.CylinderGeometry(1, 1, 1, 12),
  cone: new THREE.CylinderGeometry(0.55, 1, 1, 12, 1, true),
  disc: new THREE.CircleGeometry(1, 14),
  ring: new THREE.RingGeometry(0.88, 1, 32),
  plane: new THREE.PlaneGeometry(1, 1),
};

const lambert = new Map<string, THREE.MeshLambertMaterial>();
const basic = new Map<string, THREE.MeshBasicMaterial>();

export function lambertMaterial(hex: string, doubleSided = false): THREE.MeshLambertMaterial {
  const key = `${hex}|${doubleSided ? 2 : 1}`;
  let m = lambert.get(key);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color: hex, side: doubleSided ? THREE.DoubleSide : THREE.FrontSide });
    lambert.set(key, m);
  }
  return m;
}

export function basicMaterial(hex: string, opacity = 1): THREE.MeshBasicMaterial {
  const key = `${hex}|${opacity}`;
  let m = basic.get(key);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color: hex, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
    basic.set(key, m);
  }
  return m;
}

/**
 * The scene's clock (seconds), shared by every material that moves on its own: wind, water, flames, screens and stage light.
 * The render loop sets `value` once per frame; nothing else changes it.
 */
export const sceneClock = { value: 0 };

let contact: THREE.ShaderMaterial | null = null;

/** The soft shadow under a person: darkest in the middle, gone at the edge. No texture, no depth writes. */
export function contactShadowMaterial(): THREE.ShaderMaterial {
  contact ??= new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `precision mediump float; varying vec2 vUv; void main() { float d = length(vUv); float a = 1.0 - smoothstep(0.1, 1.0, d); gl_FragColor = vec4(0.0, 0.0, 0.0, a * a * 0.62); }`,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  return contact;
}

export function disposeShared(): void {
  for (const g of Object.values(geo)) g.dispose();
  for (const m of lambert.values()) m.dispose();
  for (const m of basic.values()) m.dispose();
  lambert.clear();
  basic.clear();
  contact?.dispose();
  contact = null;
}
