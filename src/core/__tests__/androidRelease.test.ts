import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

// expo-gl's C++ code looks up `GLContext.flush` by name and ships no keep rule. With R8 on (the default of Expo's template) the class is
// renamed, and an installed APK closes the moment any 3D view opens; Expo Go is not affected, so nothing else shows it (2026-12-22).
test('Android release builds do not rename Java classes', () => {
  const { expo } = JSON.parse(readFileSync('app.json', 'utf8')) as { expo: { plugins: (string | [string, unknown])[] } };
  const entry = expo.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-build-properties') as [string, { android?: { enableMinifyInReleaseBuilds?: boolean } }] | undefined;
  assert.equal(entry?.[1].android?.enableMinifyInReleaseBuilds, false);
});
