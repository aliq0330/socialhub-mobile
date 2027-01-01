import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const src = fileURLToPath(new URL('../../../', import.meta.url));

describe('3D views', () => {
  it('every 3D view says how many samples it takes: expo-gl takes 4 per pixel on an iPhone when nothing is said', () => {
    const views = readdirSync(src, { recursive: true, encoding: 'utf8' })
      .filter((f) => f.endsWith('.tsx'))
      .flatMap((f) => (readFileSync(src + f, 'utf8').match(/<SceneView\s[\s\S]*?\/>/g) ?? []).map((tag) => [f, tag] as const));
    assert.ok(views.length >= 9, `found ${views.length}`);
    for (const [file, tag] of views) assert.match(tag, /msaaSamples=/, file);
  });
  it('every 3D view is a SceneView: only through it does a picture of the screen show the scene', () => {
    const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx') && /<GLView\b/.test(readFileSync(src + f, 'utf8')));
    assert.deepEqual(files, ['core/gl/SceneView.tsx']);
  });
});
