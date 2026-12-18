import * as THREE from 'three';

import type { WeaponId } from '../engine/weapons.ts';
import { WEAPON_GLB } from './assetFiles.ts';
import { loadGlb } from './loader.ts';

/**
 * The loadout screen's 3D preview: the real weapon model turning slowly on a dark stand, lit like a night street (cool fill, warm
 * key, a rim light). The model is framed by its own size, so the knife and the sniper both fill the view.
 */
export interface WeaponPreview {
  setWeapon(id: WeaponId): void;
  resize(w: number, h: number): void;
  render(dt: number): void;
  dispose(): void;
}

export function createWeaponPreview(renderer: THREE.WebGLRenderer, w: number, h: number): WeaponPreview {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0c0f14);
  const camera = new THREE.PerspectiveCamera(30, w / Math.max(1, h), 0.05, 20);
  renderer.setSize(w, h, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  scene.add(new THREE.HemisphereLight(0x8fa4c8, 0x201810, 1.6));
  const key = new THREE.DirectionalLight(0xffd2a0, 2.4);
  key.position.set(2, 3, 2);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x6fa8ff, 1.8);
  rim.position.set(-3, 1, -2);
  scene.add(rim);
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1, 0.04, 40), new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.35, metalness: 0.6 }));
  stand.position.y = -0.32;
  scene.add(stand);
  const pivot = new THREE.Group();
  scene.add(pivot);
  let current: THREE.Object3D | null = null;
  let want: WeaponId | null = null;
  let angle = 0.6;

  const frame = (obj: THREE.Object3D) => {
    const box = new THREE.Box3().setFromObject(obj);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    obj.position.sub(center);
    const len = Math.max(size.x, size.y, size.z, 0.2);
    const dist = (len / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) * 1.25;
    camera.position.set(0, len * 0.18, dist);
    camera.lookAt(0, 0, 0);
    stand.position.y = -Math.max(0.12, size.y / 2 + 0.06);
  };

  return {
    setWeapon(id) {
      want = id;
      loadGlb(WEAPON_GLB[id])
        .then((g) => {
          if (want !== id) return;
          if (current) pivot.remove(current);
          const m = g.scene.clone();
          // Weapons point down -Z; turn them sideways for the showroom.
          const holder = new THREE.Group();
          m.rotation.y = Math.PI / 2;
          holder.add(m);
          frame(holder);
          current = holder;
          pivot.add(holder);
        })
        .catch(() => undefined);
    },
    resize(nw, nh) {
      renderer.setSize(nw, nh, false);
      camera.aspect = nw / Math.max(1, nh);
      camera.updateProjectionMatrix();
    },
    render(dt) {
      angle += dt * 0.5;
      pivot.rotation.y = Math.sin(angle) * 0.9;
      renderer.render(scene, camera);
    },
    dispose() {
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && m.geometry && !current?.getObjectById(m.id)) m.geometry.dispose();
      });
      scene.clear();
    },
  };
}
