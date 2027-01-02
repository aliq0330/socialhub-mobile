// The page the picture tool opens: draws one picture with the app's own avatar engine and studio and returns it as WebP.
import * as THREE from 'three';

import type { AvatarCreatorConfig } from '../../../src/features/avatar/creator3d/engine/types';
import { HAIR_COLORS as COLORS } from '../../../src/features/avatar/creator3d/engine/hairColor';
import { STUDIO_FOV } from '../../../src/features/avatar/creator3d/engine/studioShot';
import { CLOTH_FILES } from '../../../src/features/avatar/creator3d/runtime/avatarAssets';
import { createRigFor } from '../../../src/features/avatar/creator3d/runtime/avatarRig';
import { addStudio, setUpStudioRenderer } from '../../../src/features/avatar/creator3d/runtime/studioScene';

/** The colours the hair is drawn in, open to change here only. */
const HAIR_COLORS = COLORS as unknown as Record<string, string[]>;

declare const TRIAL: Record<string, never>;
Object.assign(CLOTH_FILES, TRIAL);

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
  /** The garment worn, seen close: the picture reaches from `top` to `bottom` (metres), and further where the garment does (never below `floor`). */
  /** With `layer: 'garment'`: only the garment of this id is seen. */
  only?: string;
  close?: { garment: string; top: number; bottom: number; floor: number };
  shadow?: boolean;
  /** Looks at this bone (a hand) wherever the clip has it; `span` then only says how much is seen. For checks. */
  bone?: string;
  /**
   * One layer of a round portrait (`portraits.mjs`): the body alone, or only the garment worn, cut where the body stands before it. Hair that takes a colour is
   * three shapes (only their alpha counts) the phone lays over each other: the whole of it, its light parts, its shadows.
   * A beard (drawn in black, with its shadow on the skin: what it darkens), the frame and the lenses of glasses are one shape each.
   */
  layer?: 'body' | 'garment' | 'whole' | 'light' | 'shade' | 'beard' | 'frame' | 'lens';
}

const canvas = document.createElement('canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
setUpStudioRenderer(renderer);

async function draw(p: Picture): Promise<string> {
  const shape = p.layer === 'whole' || p.layer === 'light' || p.layer === 'shade';
  if (shape) HAIR_COLORS.black!.splice(0, 2, ...(p.layer === 'shade' ? ['#777777', '#777777'] : ['#000000', '#ffffff']));
  const scene = new THREE.Scene();
  const studio = addStudio(scene);
  studio.shadow.visible = !!p.shadow;
  const rig = await createRigFor(p.config);
  scene.add(rig.root);
  rig.play(p.clip);
  rig.applyLook(p.config);
  rig.update(p.at, 1);
  // a crown or a hat has the hair in a mesh of its own
  let rigHasUnder = false;
  rig.root.traverse((n) => (rigHasUnder ||= n.name.startsWith('Under:')));
  const worn = p.layer === 'frame' ? 'GlassesFrame' : p.layer === 'lens' ? 'GlassesLens' : shape && rigHasUnder ? 'Under:' : `Garment:${p.only ?? ''}`;
  if (p.layer === 'garment' || p.layer === 'frame' || p.layer === 'lens' || shape) {
    rig.root.traverse((n) => {
      const m = n as THREE.Mesh;
      // the body hides what is behind it and is not seen itself
      if (m.isMesh && !m.name.startsWith(worn)) for (const x of [m.material].flat()) x.colorWrite = false;
    });
  }
  // a cape needs time to swing: the clip runs on for `flow` seconds before the picture
  for (let t = 0; t < (p.flow ?? 0); t += 1 / 60) rig.update(1 / 60, 1 + t);
  rig.root.updateMatrixWorld(true);
  // seen this close, a bare leg may lie a little over the rim of a boot: there the boot is drawn
  if (p.shadow && p.close) {
    rig.root.traverse((n) => {
      const m = n as THREE.SkinnedMesh;
      if (m.isSkinnedMesh && m.name.startsWith('Garment:')) Object.assign(m.material as THREE.Material, { polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -9000 });
    });
  }
  const yaw = (p.turn * Math.PI) / 180;
  studio.lamps.rotation.y = yaw;

  const alone = !p.span && !p.close;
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
    if (p.bone) {
      rig.root.traverse((n) => {
        if (!n.name.endsWith(p.bone!)) return;
        n.updateWorldMatrix(true, false);
        target.setFromMatrixPosition(n.matrixWorld);
      });
    }
  } else {
    const box = new THREE.Box3();
    rig.root.traverse((n) => {
      const m = n as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      if (!/^(Garment|Under):/.test(m.name)) {
        if (alone) m.visible = false;
        return;
      }
      if (p.close && m.name.replace('Under:', 'Garment:') !== `Garment:${p.close.garment}`) return;
      // the app's skeleton no longer keeps its bones' world places (core/gl/quickPose): they are worked out here, then three.js can measure
      for (const bone of m.skeleton.bones) bone.updateWorldMatrix(true, false);
      const back = m.bindMatrixInverse.clone();
      m.bindMatrixInverse.copy(m.matrixWorld).invert();
      m.computeBoundingBox();
      m.bindMatrixInverse.copy(back);
      box.union(m.boundingBox!.clone().applyMatrix4(m.matrixWorld));
    });
    if (box.isEmpty()) throw new Error(`${p.name}: no garment was drawn`);
    box.getCenter(target);
    if (p.close) {
      const top = Math.max(p.close.top, box.max.y + 0.025);
      const bottom = Math.max(p.close.floor, Math.min(p.close.bottom, box.min.y - 0.01));
      target.y = (top + bottom) / 2;
      distance = (top - bottom) / 2 / half;
    } else distance = (box.getSize(new THREE.Vector3()).length() / 2 / half) * 1.05;
  }
  camera.position.set(target.x + Math.sin(yaw) * Math.cos(p.pitch) * distance, target.y + Math.sin(p.pitch) * distance, target.z + Math.cos(yaw) * Math.cos(p.pitch) * distance);
  camera.lookAt(target);
  renderer.render(scene, camera);
  // the same face without the beard, to see what the beard darkens
  let bare: HTMLCanvasElement | null = null;
  if (p.layer === 'beard') {
    bare = document.createElement('canvas');
    [bare.width, bare.height] = [w, h];
    const { beard: _b, mustache: _m, ...rest } = p.config;
    const withBeard = document.createElement('canvas');
    [withBeard.width, withBeard.height] = [w, h];
    withBeard.getContext('2d')!.drawImage(canvas, 0, 0);
    rig.applyLook(rest);
    renderer.render(scene, camera);
    bare.getContext('2d')!.drawImage(canvas, 0, 0);
    renderer.clear();
    const g = bare.getContext('2d')!;
    const [a, b] = [g.getImageData(0, 0, w, h), withBeard.getContext('2d')!.getImageData(0, 0, w, h)];
    for (let i = 0; i < a.data.length; i += 4) {
      const [skin, hair] = [a.data[i]! + a.data[i + 1]!, b.data[i]! + b.data[i + 1]!];
      // hair beside the face stands before nothing
      const much = a.data[i + 3]! < 128 ? b.data[i + 3]! / 255 : Math.min(1, Math.max(0, ((skin - hair) / Math.max(1, skin)) * 1.15 - 0.03));
      a.data[i] = a.data[i + 1] = a.data[i + 2] = 255;
      a.data[i + 3] = much * 255;
    }
    g.putImageData(a, 0, 0);
  }
  rig.dispose();
  studio.dispose();

  const out = document.createElement('canvas');
  out.width = p.width;
  out.height = p.height;
  const g = out.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingQuality = 'high';
  if (shape) {
    g.drawImage(canvas, 0, 0);
    const px = g.getImageData(0, 0, w, h);
    const lit: number[] = [];
    for (let i = 0; i < px.data.length; i += 4) if (px.data[i + 3]! > 200) lit.push(px.data[i]!);
    const usual = Math.max(1, lit.sort((x, y) => x - y)[Math.floor(lit.length * 0.7)] ?? 1);
    for (let i = 0; i < px.data.length; i += 4) {
      const v = px.data[i]!;
      if (p.layer === 'light') px.data[i + 3]! *= v / 255;
      if (p.layer === 'shade') px.data[i + 3]! *= Math.max(0, 1 - v / usual) * 0.75;
      px.data[i] = px.data[i + 1] = px.data[i + 2] = p.layer === 'shade' ? 0 : 255;
    }
    g.putImageData(px, 0, 0);
  } else if (!alone) g.drawImage(bare ?? canvas, 0, 0);
  else {
    // cut to the garment, then fit it into the box in the middle of the picture
    const copy = document.createElement('canvas');
    copy.width = w;
    copy.height = h;
    const c = copy.getContext('2d', { willReadFrequently: true })!;
    c.drawImage(canvas, 0, 0);
    const px = c.getImageData(0, 0, w, h).data;
    const filled = (): [number, number, number, number] | null => {
      let [l, t, r, b] = [w, h, -1, -1];
      for (let y = 0; y < h; y += 1) {
        for (let x = 0; x < w; x += 1) {
          if (px[(y * w + x) * 4 + 3]! < 24) continue;
          l = Math.min(l, x);
          r = Math.max(r, x);
          t = Math.min(t, y);
          b = Math.max(b, y);
        }
      }
      return r < 0 ? null : [l, t, r - l + 1, b - t + 1];
    };
    const all = filled();
    if (!all) throw new Error(`${p.name}: the picture is empty`);
    const [bw, bh] = p.box ?? [p.width, p.height];
    const k = Math.min(bw / all[2], bh / all[3]);
    g.drawImage(copy, ...all, (p.width - all[2] * k) / 2, (p.height - all[3] * k) / 2, all[2] * k, all[3] * k);
  }
  return out.toDataURL('image/webp', 0.86);
}

/** The turn of every bone in one moment of a clip (what the skin is multiplied with), by the bone's name: tools/avatars/modern fits clothes in it. */
async function bones(p: Picture): Promise<string> {
  const rig = await createRigFor(p.config);
  rig.play(p.clip);
  rig.update(p.at, 1);
  const out: Record<string, number[]> = {};
  rig.root.traverse((n) => {
    const m = n as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh || Object.keys(out).length) return;
    m.skeleton.bones.forEach((bone, i) => {
      bone.updateWorldMatrix(true, false);
      const k = m.bindMatrixInverse.clone().multiply(bone.matrixWorld).multiply(m.skeleton.boneInverses[i]!).multiply(m.bindMatrix);
      out[bone.name] = k.elements.map((x) => Math.round(x * 1e6) / 1e6);
    });
  });
  rig.dispose();
  return JSON.stringify(out);
}

Object.assign(window, { draw, bones });
