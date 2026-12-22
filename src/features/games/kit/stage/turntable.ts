import * as THREE from 'three';

import { createOrbit } from './orbit';
import { spotTexture } from './studio';
import type { StageScene } from './Stage3D';

/**
 * One thing on a lit stand that turns slowly until a finger takes it (the store's fitting room): the car of Racing, the rifle of NIGHTFALL.
 * The caller brings the thing, already standing on y = 0, and its lights.
 */
export interface TurntableStyle {
  scene: THREE.Scene;
  thing: THREE.Object3D;
  /** Half the width of the thing and the height the camera looks at. */
  radius: number;
  middle: number;
  /** Ground and the ring of light round the stand. */
  floor: string;
  glow: string;
  start?: { yaw: number; pitch: number };
  motion: boolean;
  dispose(): void;
}

export function createTurntable(s: TurntableStyle): StageScene {
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 80);
  const spot = spotTexture(128, 1.3);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(s.radius * 7, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: s.floor, roughness: 0.42, metalness: 0.35 }));
  const pool = new THREE.Mesh(
    new THREE.PlaneGeometry(s.radius * 6, s.radius * 6).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: spot, color: s.glow, transparent: true, opacity: 0.34, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(s.radius * 2.7, s.radius * 2.7).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: spot, color: '#000000', transparent: true, opacity: 0.75, depthWrite: false }));
  const ring = new THREE.Mesh(new THREE.RingGeometry(s.radius * 1.42, s.radius * 1.46, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: s.glow, transparent: true, opacity: 0.85 }));
  pool.position.y = 0.002 * s.radius;
  shade.position.y = 0.004 * s.radius;
  ring.position.y = 0.006 * s.radius;
  s.scene.add(floor, pool, shade, ring, s.thing);
  const home = { yaw: s.start?.yaw ?? 0.7, pitch: s.start?.pitch ?? 0.22, zoom: 1 };
  const orbit = createOrbit(home, { yaw: Math.PI * 4, pitchMin: 0.03, pitchMax: 1.2, zoomMin: 0.55, zoomMax: 1.5 });
  let turn = 0;
  let far = 1;
  const place = () => {
    const r = far * orbit.now.zoom;
    const { yaw, pitch } = orbit.now;
    camera.position.set(Math.sin(yaw) * Math.cos(pitch) * r, s.middle + Math.sin(pitch) * r, Math.cos(yaw) * Math.cos(pitch) * r);
    camera.lookAt(0, s.middle, 0);
  };
  return {
    scene: s.scene,
    camera,
    orbit,
    resize(w, h) {
      const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      far = (s.radius * 1.18) / (half * Math.min(1.5, w / Math.max(1, h)));
      place();
    },
    update(dt) {
      if (s.motion) turn += dt * 0.35;
      s.thing.rotation.y = turn;
      place();
      return s.motion;
    },
    dispose() {
      for (const m of [floor, pool, shade, ring]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
      spot.dispose();
      s.dispose();
    },
  };
}
