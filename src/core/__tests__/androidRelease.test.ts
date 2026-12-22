import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

// expo-gl ships no keep rules. With R8 on (the default of Expo's template) the constructor of its view is removed and its classes are
// renamed, so an installed APK breaks the moment any 3D view opens ("Didn't find a correct constructor", seen in an emulator on
// 2026-12-22). Expo Go is not shrunk, so nothing else shows it.
test('Android release builds do not rename Java classes', () => {
  const { expo } = JSON.parse(readFileSync('app.json', 'utf8')) as { expo: { plugins: (string | [string, unknown])[] } };
  const entry = expo.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-build-properties') as [string, { android?: { enableMinifyInReleaseBuilds?: boolean } }] | undefined;
  assert.equal(entry?.[1].android?.enableMinifyInReleaseBuilds, false);
});
