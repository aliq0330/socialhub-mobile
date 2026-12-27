import * as THREE from 'three';

import type { ScreenRect, WallScreen, WorldShot } from '../rendererRegistry';

/** Part of the picture the screen takes up at most: the seats in front stay in the picture, so it is a cinema and not a video player. */
const WIDE = 0.96;
const HIGH = 0.82;
/** The eyes of somebody in a cinema seat, above the floor. */
const EYE = 1.32;

/**
 * Looks at a wall screen from one's place. The camera looks along +z exactly, so the screen stays a true rectangle whatever seat one has, and
 * the picture is moved (view offset) until the screen stands in the middle, a little above it. `fit`: until it stands behind that place instead, as high as it
 * (`scale`: pixels of the picture per point).
 */
export function filmCamera(camera: THREE.PerspectiveCamera, s: WallScreen, at: { x: number; z: number }, ground: number, w: number, h: number, fit: (ScreenRect & { scale: number }) | null = null): void {
  const away = Math.max(2.5, s.z - at.z);
  const aspect = w / h;
  // tangent of half the picture's height that lets the screen fill the wanted share
  const tan = fit ? (h * (s.y1 - s.y0)) / (2 * away * fit.height * fit.scale) : Math.max((s.x1 - s.x0) / (2 * away * WIDE * aspect), (s.y1 - s.y0) / (2 * away * HIGH));
  const eye = { x: at.x, y: ground + EYE };
  const middle = { x: (s.x0 + s.x1) / 2, y: (s.y0 + s.y1) / 2 };
  camera.fov = (2 * Math.atan(tan) * 180) / Math.PI;
  camera.aspect = aspect;
  camera.near = 0.3;
  camera.position.set(eye.x, eye.y, -at.z);
  camera.lookAt(eye.x, eye.y, -at.z - 10);
  const perMetre = h / (2 * tan * away);
  const lift = fit ? h / 2 - (fit.top + fit.height / 2) * fit.scale : w > h ? 0 : h * 0.1;
  const aside = fit ? w / 2 - (fit.left + fit.width / 2) * fit.scale : 0;
  camera.setViewOffset(w, h, (middle.x - eye.x) * perMetre + aside, -(middle.y - eye.y) * perMetre + lift, w, h);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

const corner = new THREE.Vector3();
/** Where the screen lies on the phone (points). */
export function screenRect(camera: THREE.PerspectiveCamera, s: WallScreen, width: number, height: number): ScreenRect {
  const at = (x: number, y: number) => {
    corner.set(x, y, -s.z).project(camera);
    return { x: (corner.x * 0.5 + 0.5) * width, y: (-corner.y * 0.5 + 0.5) * height };
  };
  const a = at(s.x0, s.y1);
  const b = at(s.x1, s.y0);
  const left = Math.round(a.x);
  const top = Math.round(a.y);
  return { left, top, width: Math.round(b.x) - left, height: Math.round(b.y) - top };
}

/** A camera standing somewhere in the room (metres, y above the floor): `wide` metres around what it looks at fit into the picture. */
export function shotCamera(camera: THREE.PerspectiveCamera, s: WorldShot, w: number, h: number): void {
  const away = Math.max(0.5, Math.hypot(s.at.x - s.eye.x, s.at.y - s.eye.y, s.at.z - s.eye.z));
  const aspect = w / h;
  const tan = s.wide / 2 / away / aspect;
  camera.fov = Math.min(74, Math.max(24, (2 * Math.atan(tan) * 180) / Math.PI));
  camera.aspect = aspect;
  camera.near = 0.2;
  camera.position.set(s.eye.x, s.eye.y, -s.eye.z);
  camera.lookAt(s.at.x, s.at.y, -s.at.z);
  camera.clearViewOffset();
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}
