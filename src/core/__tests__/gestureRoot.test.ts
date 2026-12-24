import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

/**
 * On Android a `GestureDetector` works only under a `GestureHandlerRootView`; iOS and the web do not need one, so only this test notices a missing root
 * before a phone does (2026-12-24: every arena game stood still on Android; RULES.md C.7).
 */
const read = (...p: string[]) => readFileSync(join(...p), 'utf8');

test('the gesture root is the outermost view of the app', () => {
  assert.match(read('src', 'core', 'providers', 'AppProviders.tsx'), /return \(\s*<GestureHandlerRootView>[\s\S]*\{children\}[\s\S]*<\/GestureHandlerRootView>\s*\);/);
  assert.match(read('app', '_layout.tsx'), /return \(\s*<AppProviders>\s*<RootStack \/>/);
});

test('a file that opens a Modal of its own and has gestures brings its own root', () => {
  const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx'));
  const bad = files.filter((f) => {
    const text = read('src', f);
    return /<Modal[\s>]/.test(text) && text.includes('<GestureDetector') && !text.includes('<GestureHandlerRootView');
  });
  assert.deepEqual(bad, []);
});
