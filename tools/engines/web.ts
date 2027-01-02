/** The trial's three.js page: the app's own scene (`moderation/engines/scene.ts`) in the browser's drawing instead of expo-gl. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import { createEngineScene } from '../../src/features/moderation/engines/scene.ts';
import { openPage } from './page.ts';

const bench = openPage('web', 'Three.js (web)');
void (async () => {
  try {
    const canvas = document.querySelector('canvas')!;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    const at = '../files/';
    const view = await createEngineScene(renderer, {
      model: (name) => new GLTFLoader().loadAsync(at + name),
      picture: async (name) => { const t = await new THREE.TextureLoader().loadAsync(at + name); t.flipY = false; return t; },
    });
    let [w, h] = [0, 0];
    let count = 0;
    let before = 0;
    const frame = (now: number) => {
      requestAnimationFrame(frame);
      if (w !== innerWidth || h !== innerHeight) { w = innerWidth; h = innerHeight; renderer.setPixelRatio(devicePixelRatio); renderer.setSize(w, h); view.resize(w, h); }
      const s = bench.state;
      if (s.count !== count) { count = s.count; view.setCount(count); }
      const dt = Math.min(0.05, before ? (now - before) / 1000 : 1 / 60); before = now;
      view.frame(dt, s.auto ? null : s, s.look); s.look = 0;
    };
    requestAnimationFrame(frame);
    bench.ready();
  } catch (e) { bench.failed(e); }
})();
