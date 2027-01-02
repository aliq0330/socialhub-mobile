import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = (name: string): string => readFileSync(new URL(`../components/${name}`, import.meta.url), 'utf8');

test('a running clock does not draw the whole table again (docs/OKEY-TABLE.md section 8)', () => {
  assert.doesNotMatch(source('TableView.tsx'), /useNow\(|useTurnLeft\(/);
  assert.match(source('useCarry.ts'), /usePanGesture\(config\)/, 'one gesture for the life of a tile');
});
