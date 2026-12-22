// The page the picture tool opens: draws one picture with the app's own avatar engine and studio and returns it as WebP.
import * as THREE from 'three';

import type { AvatarCreatorConfig } from '../../../src/features/avatar/creator3d/engine/types';
import { STUDIO_FOV } from '../../../src/features/avatar/creator3d/engine/studioShot';
import { createRigFor } from '../../../src/features/avatar/creator3d/runtime/avatarRig';
import { addStudio, setUpStudioRenderer } from '../../../src/features/avatar/creator3d/runtime/studioScene';

export interface Picture {
  name: string;
  config: AvatarCreatorConfig;
  clip: string;
  /** Seconds into the clip. */
  at: number;
  /** Seconds the clip runs on before the picture (capes). */
  flow?: number;
  /** Turn of the camera, degrees, and its height angle, radians. */
  turn: number;
  pitch: number;
  width: number;
  height: number;
  /** The avatar: these heights (metres) are the top and the bottom of the picture. Absent: only the garments, fitted into `box`. */
  span?: [number, number];
  /** Metres the avatar's middle lies to the left of the picture's middle (a head leans forward out of the body's axis). */
  aside?: number;
  box?: [number, number];
  shadow?: boolean;
  /** A pair (shoes): the empty space between the two is closed, so each is drawn larger. */
  pair?: boolean;
}

const canvas = document.createElement('canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
setUpStudioRenderer(renderer);

async function draw(p: Picture): Promise<string> {
  const scene = new THREE.Scene();
  const studio = addStudio(scene);
  studio.shadow.visible = !!p.shadow;
  const rig = await createRigFor(p.config);
  scene.add(rig.root);
  rig.play(p.clip);
  rig.applyLook(p.config);
  rig.update(p.at, 1);
  // a cape needs time to swing: the clip runs on for `flow` seconds before the picture
  for (let t = 0; t < (p.flow ?? 0); t += 1 / 60) rig.update(1 / 60, 1 + t);
  rig.root.updateMatrixWorld(true);
  const yaw = (p.turn * Math.PI) / 180;
  studio.lamps.rotation.y = yaw;

  const alone = !p.span;
  const over = alone ? 3 : 1;
  const [w, h] = [p.width * over, p.height * over];
  renderer.setSize(w, h, false);
  const camera = new THREE.PerspectiveCamera(STUDIO_FOV, w / h, 0.05, 30);
  const half = Math.tan((STUDIO_FOV * Math.PI) / 360);
  const target = new THREE.Vector3();
  let distance: number;
  if (p.span) {
    target.y = (p.span[0] + p.span[1]) / 2;
    target.x = -Math.cos(yaw) * (p.aside ?? 0);
    target.z = Math.sin(yaw) * (p.aside ?? 0);
    distance = (p.span[0] - p.span[1]) / 2 / half;
  } else {
    const box = new THREE.Box3();
    rig.root.traverse((n) => {
      const m = n as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      if (!m.name.startsWith('Garment:')) {
        m.visible = false;
        return;
      }
      m.computeBoundingBox();
      box.union(m.boundingBox!.clone().applyMatrix4(m.matrixWorld));
    });
    if (box.isEmpty()) throw new Error(`${p.name}: no garment was drawn`);
    box.getCenter(target);
    distance = (box.getSize(new THREE.Vector3()).length() / 2 / half) * 1.05;
  }
  camera.position.set(target.x + Math.sin(yaw) * Math.cos(p.pitch) * distance, target.y + Math.sin(p.pitch) * distance, target.z + Math.cos(yaw) * Math.cos(p.pitch) * distance);
  camera.lookAt(target);
  renderer.render(scene, camera);
  rig.dispose();
  studio.dispose();

  const out = document.createElement('canvas');
  out.width = p.width;
  out.height = p.height;
  const g = out.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingQuality = 'high';
  if (!alone) g.drawImage(canvas, 0, 0);
  else {
    // cut to the garment, then fit it into the box in the middle of the picture
    const copy = document.createElement('canvas');
    copy.width = w;
    copy.height = h;
    const c = copy.getContext('2d', { willReadFrequently: true })!;
    c.drawImage(canvas, 0, 0);
    const px = c.getImageData(0, 0, w, h).data;
    const filled = (x0: number, x1: number): [number, number, number, number] | null => {
      let [l, t, r, b] = [x1, h, -1, -1];
      for (let y = 0; y < h; y += 1) {
        for (let x = x0; x < x1; x += 1) {
          if (px[(y * w + x) * 4 + 3]! < 24) continue;
          l = Math.min(l, x);
          r = Math.max(r, x);
          t = Math.min(t, y);
          b = Math.max(b, y);
        }
      }
      return r < 0 ? null : [l, t, r - l + 1, b - t + 1];
    };
    const all = filled(0, w);
    if (!all) throw new Error(`${p.name}: the picture is empty`);
    let parts = [all];
    if (p.pair) {
      // the first empty column inside the garment separates the two
      const used = (x: number) => filled(x, x + 1) !== null;
      let cut = all[0];
      while (cut < all[0] + all[2] && used(cut)) cut += 1;
      if (cut < all[0] + all[2]) parts = [filled(0, cut)!, filled(cut, w)!];
    }
    const gap = parts.length > 1 ? all[2] * 0.03 : 0;
    const width = parts.reduce((n, q) => n + q[2], 0) + gap * (parts.length - 1);
    const [bw, bh] = p.box ?? [p.width, p.height];
    const k = Math.min(bw / width, bh / all[3]);
    let x = (p.width - width * k) / 2;
    const y = (p.height - all[3] * k) / 2;
    for (const q of parts) {
      g.drawImage(copy, ...q, x, y + (q[1] - all[1]) * k, q[2] * k, q[3] * k);
      x += (q[2] + gap) * k;
    }
  }
  return out.toDataURL('image/webp', 0.86);
}

(window as unknown as { draw: typeof draw }).draw = draw;
