import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

// locales/*.json hold the system texts of the native builds. A key at the top level goes to BOTH platforms, and Android's
// release check then refuses it ("ExtraTranslation": it has no default-language twin), so the APK is never made.
test('native system texts name their platform', () => {
  const { expo } = JSON.parse(readFileSync('app.json', 'utf8')) as { expo: { locales: Record<string, string> } };
  const keys: string[] = [];
  for (const [lang, path] of Object.entries(expo.locales)) {
    const texts = JSON.parse(readFileSync(path, 'utf8')) as Record<string, Record<string, string>>;
    for (const platform of Object.keys(texts)) assert.ok(platform === 'ios' || platform === 'android', `${lang}: "${platform}" must be inside "ios" or "android"`);
    keys.push(JSON.stringify(Object.keys(texts.ios ?? {}).sort()));
  }
  assert.equal(new Set(keys).size, 1, 'every language has the same iOS texts');
});
