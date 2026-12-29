import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, normalize, sep } from 'node:path';
import test from 'node:test';

/**
 * Module boundary rule (RULES.md A.2): a feature module (src/features/<name>) may only be imported by other code through its
 * public entry points: `@/features/<name>` (index.ts) or `@/features/<name>/public` (public.ts). Reaching into another module's
 * folders, by alias or by a relative path, fails this test.
 */
const FEATURES = join('src', 'features');
const modules = readdirSync(FEATURES).filter((d) => statSync(join(FEATURES, d)).isDirectory());
/**
 * Files allowed to read module internals, each with the reason. Keep this list tiny; production code never belongs here.
 */
const ALLOWED_INTERNAL_IMPORTERS: Record<string, string> = {
  [join('src', 'core', 'i18n', '__tests__', 'coverage.test.ts')]:
    'Checks that the translation tables cover every venue type, avatar item, animation and landmark, so it must read each module\'s data.',
  [join('src', 'features', 'places', '__tests__', 'barista.test.ts')]:
    'Lets the barista of the café serve every real chair of the world module\'s layout, on its own walking grid.',
  [join('src', 'features', 'places', '__tests__', 'clubStaff.test.ts')]:
    'The same for the night club: serves every seat and walks to the decks on the world module\'s layout, and compares the plan with it.',
  [join('src', 'features', 'places', '__tests__', 'venueStaff.test.ts')]:
    'The same for the arcade, the cinema and the wedding hall: serves every chair with a table on the world module\'s layouts.',
};
const PUBLIC_ENTRIES = new Set(['index', 'index.ts', 'public', 'public.ts']);

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (name !== 'node_modules') sourceFiles(p, out);
    } else if (/\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}

/** Returns "target module + path inside it" for an import that points into a feature module, else null. */
export function resolveFeatureImport(file: string, spec: string): { module: string; rest: string[] } | null {
  let parts: string[];
  if (spec.startsWith('@/features/')) parts = spec.split('/').slice(2);
  else if (spec.startsWith('.')) {
    const full = normalize(join(dirname(file), spec)).split(sep);
    if (full[0] !== 'src' || full[1] !== 'features') return null;
    parts = full.slice(2);
  } else return null;
  if (parts.length === 0 || !modules.includes(parts[0])) return null;
  return { module: parts[0], rest: parts.slice(1) };
}

function violations(): string[] {
  const found: string[] = [];
  for (const file of [...sourceFiles('src'), ...sourceFiles('app')]) {
    if (file in ALLOWED_INTERNAL_IMPORTERS) continue;
    const own = file.startsWith(FEATURES + sep) ? file.split(sep)[2] : null;
    const text = readFileSync(file, 'utf8');
    for (const m of text.matchAll(/(?:from|import)\s*\(?\s*'([^']+)'/g)) {
      const hit = resolveFeatureImport(file, m[1]);
      if (!hit || hit.module === own) continue;
      if (hit.rest.length === 0 || (hit.rest.length === 1 && PUBLIC_ENTRIES.has(hit.rest[0]))) continue;
      found.push(`${file}: imports ${m[1]} (use @/features/${hit.module} or @/features/${hit.module}/public)`);
    }
  }
  return found;
}

test('no module imports another module\'s internals (only index.ts / public.ts)', () => {
  const found = violations();
  assert.deepEqual(found, [], `Module boundary violations:\n${found.join('\n')}`);
});

test('every feature module has an index.ts and a manifest.ts', () => {
  for (const m of modules) {
    assert.ok(statSync(join(FEATURES, m, 'index.ts')).isFile(), `${m}/index.ts missing`);
    assert.ok(statSync(join(FEATURES, m, 'manifest.ts')).isFile(), `${m}/manifest.ts missing`);
  }
});

test('the checker itself: detects alias and relative breaches, accepts public entries', () => {
  const f = join('src', 'features', 'world', 'a.ts');
  assert.deepEqual(resolveFeatureImport(f, '@/features/avatar/domain/types'), { module: 'avatar', rest: ['domain', 'types'] });
  assert.deepEqual(resolveFeatureImport(f, '../avatar/domain/types.ts'), { module: 'avatar', rest: ['domain', 'types.ts'] });
  assert.deepEqual(resolveFeatureImport(f, '../avatar/public.ts'), { module: 'avatar', rest: ['public.ts'] });
  assert.deepEqual(resolveFeatureImport(f, './x'), { module: 'world', rest: ['x'] }); // own module: allowed by the caller
  assert.equal(resolveFeatureImport(join('src', 'core', 'a.ts'), './x'), null);
  assert.equal(resolveFeatureImport(f, 'react'), null);
});
