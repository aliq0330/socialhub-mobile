import * as THREE from 'three';

import { applyPreset, defaultSettings } from '../../../src/features/games/games/nightfall/client/settingsModel.ts';
import type { QualityPreset } from '../../../src/features/games/games/nightfall/client/settingsModel.ts';
import { MAPS, isMapId } from '../../../src/features/games/games/nightfall/engine/map.ts';
import type { RemoteView } from '../../../src/features/games/games/nightfall/engine/netclient.ts';
import { HELD, PF } from '../../../src/features/games/games/nightfall/engine/protocol.ts';
import { filesPending } from '../../../src/features/games/games/nightfall/render/loader.ts';
import { createNightfallView } from '../../../src/features/games/games/nightfall/render/view.ts';
import type { FrameInput, NightfallView } from '../../../src/features/games/games/nightfall/render/view.ts';

/** The page behind run.cjs: one map, one frame at a time. */
let view: NightfallView;
let renderer: THREE.WebGLRenderer;
let size: [number, number] = [0, 0];
let crowd = false;
let time = 10;
const canvas = document.createElement('canvas');
document.body.appendChild(canvas);

const frame = (x: number, y: number, z: number, yaw: number, pitch: number, fov: number): FrameInput => ({
  dt: 1 / 30, time, eye: new THREE.Vector3(x, y, z), yaw, pitch, kickPitch: 0, kickYaw: 0, roll: 0, fov,
  players: crowd
    ? [0, 1, 2, 3].map((i) => {
        const a = yaw + (i - 1.5) * 0.2;
        const d = 4.5 + i * 1.3;
        const v = { tick: 0, x: x - Math.sin(a) * d, y: y - 1.6, z: z - Math.cos(a) * d, yaw: yaw + Math.PI + 0.4 * i, pitch: 0, crouch: 0, flags: PF.ALIVE | PF.ON_GROUND, held: HELD.indexOf('volk'), hp: 100, vx: 0, vz: 0, stale: 0 } as RemoteView;
        return { id: i + 1, team: i % 2 ? ('attackers' as const) : ('defenders' as const), view: v, mate: false };
      })
    : [],
  held: crowd ? 'volk' : null, speed: 0, onGround: true, crouch: 0, aim: 0, reload: -1, lookDX: 0, lookDY: 0, firstPerson: crowd,
  bomb: [5, 0, 0, 0, -1], grenades: [], items: [], bombBlink: 0, team: 'defenders', hurt: 0, dirX: 0, dirY: 0, low: 0, kill: 0, white: 0,
});

const page = window as unknown as Record<string, unknown>;
page.start = async (id: string, w: number, h: number, preset: Exclude<QualityPreset, 'custom'>, people: boolean) => {
  size = [w, h];
  crowd = people;
  canvas.width = w;
  canvas.height = h;
  renderer = new THREE.WebGLRenderer({ canvas, preserveDrawingBuffer: true, antialias: false });
  renderer.setPixelRatio(1);
  renderer.setSize(w, h, false);
  renderer.info.autoReset = false;
  if (!isMapId(id)) throw new Error(`no map ${id}`);
  const map = MAPS[id];
  view = createNightfallView(renderer, w, h, map, applyPreset(defaultSettings('ios').graphics, preset));
  view.render(frame(0, 2, 0, 0, 0, 60));
  for (let i = 0; i < 600 && (i < 3 || filesPending() > 0); i++) await new Promise((r) => setTimeout(r, 50));
  await new Promise((r) => setTimeout(r, 300));
};
page.shot = (v: number[] | null) => {
  const rad = Math.PI / 180;
  if (v === null) {
    const top = new THREE.PerspectiveCamera();
    void top;
    v = [0, 95, 0.01, 0, -89.9, 62];
  }
  const f = frame(v[0] as number, v[1] as number, v[2] as number, (v[3] as number) * rad, (v[4] as number) * rad, v[5] ?? 55);
  // Smooth starts (weapon, soldiers) need a few pictures.
  for (let i = 0; i < (crowd ? 12 : 3); i++) {
    time += 1 / 30;
    renderer.info.reset();
    view.render(f);
  }
  return { url: canvas.toDataURL('image/jpeg', 0.9), calls: renderer.info.render.calls, tris: renderer.info.render.triangles, size };
};
page.ready = true;
