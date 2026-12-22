import * as THREE from 'three';

import type { WeaponId } from '../engine/weapons.ts';
import { loadWeapon } from './weaponLook.ts';

/**
 * The loadout screen's 3D preview: the real weapon model turning slowly on a dark stand in the evening light of the game (cool
 * sky, warm lamp, a hard edge light). The model is framed by its own size, so the knife and the sniper both fill the view.
 */
export interface WeaponPreview {
  setWeapon(id: WeaponId): void;
  resize(w: number, h: number): void;
  render(dt: number): void;
  dispose(): void;
}

export function createWeaponPreview(renderer: THREE.WebGLRenderer, w: number, h: number): WeaponPreview {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x111a2e);
  const camera = new THREE.PerspectiveCamera(30, w / Math.max(1, h), 0.05, 20);
  renderer.setSize(w, h, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.45;
  scene.add(new THREE.HemisphereLight(0x9db8ea, 0x2a2a38, 2.4));
  const key = new THREE.DirectionalLight(0xffc890, 3.2);
  key.position.set(2, 3, 2);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x8fb8ff, 3.4);
  rim.position.set(-3, 1, -2);
  scene.add(rim);
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1, 0.04, 40), new THREE.MeshStandardMaterial({ color: 0x18233c, roughness: 0.35, metalness: 0.4 }));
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
    // Far enough for the length across the panel and the height in it, so a rifle fills a wide panel.
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const dist = Math.max(len / camera.aspect, size.y * 1.6, 0.16) * (0.5 / half) * 1.3 + 0.1;
    camera.position.set(0, dist * 0.14, dist);
    camera.lookAt(0, 0, 0);
    stand.position.y = -Math.max(0.12, size.y / 2 + 0.06);
  };

  return {
    setWeapon(id) {
      want = id;
      loadWeapon(id, 'object', true)
        .then((g) => {
          if (want !== id) return;
          if (current) pivot.remove(current);
          const m = g.clone();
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
