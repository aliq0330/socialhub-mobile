import * as THREE from 'three';

import { defaultSettings } from '../../../src/features/games/games/nightfall/client/settingsModel.ts';
import { INDUSTRIAL_DISTRICT } from '../../../src/features/games/games/nightfall/engine/map.ts';
import { createHero } from '../../../src/features/games/games/nightfall/render/hero.ts';
import { filesPending } from '../../../src/features/games/games/nightfall/render/loader.ts';

/** The page behind hero.cjs: the menu's opening scene at any second. */
const canvas = document.createElement('canvas');
document.body.appendChild(canvas);
const page = window as unknown as Record<string, unknown>;
let hero: ReturnType<typeof createHero>;
page.start = async (w: number, h: number) => {
  canvas.width = w;
  canvas.height = h;
  const renderer = new THREE.WebGLRenderer({ canvas, preserveDrawingBuffer: true, antialias: false });
  renderer.setPixelRatio(1);
  renderer.setSize(w, h, false);
  hero = createHero(renderer, w, h, INDUSTRIAL_DISTRICT, defaultSettings('ios').graphics);
  hero.render(1 / 30);
  for (let i = 0; i < 600 && (i < 3 || filesPending() > 0); i++) await new Promise((r) => setTimeout(r, 50));
  await new Promise((r) => setTimeout(r, 300));
};
/** Plays `seconds` on and returns the picture. */
page.play = (seconds: number) => {
  for (let i = 0; i < Math.max(1, Math.round(seconds * 10)); i++) hero.render(1 / 10);
  return canvas.toDataURL('image/jpeg', 0.92);
};
page.ready = true;
