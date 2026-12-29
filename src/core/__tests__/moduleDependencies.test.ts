import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

import { ModuleRegistry } from '../modules/registry.ts';
import type { ModuleManifest } from '../modules/types.ts';

/**
 * Every module says which other modules it uses (RULES.md A.14): what its files import must be in the manifest, as a requirement or as an
 * option, and what the manifest names must be used. Otherwise the switches (settings, remote kill switch) close too little or too much.
 */
const FEATURES = join('src', 'features');
const modules = readdirSync(FEATURES).filter((d) => statSync(join(FEATURES, d)).isDirectory());

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return n === '__tests__' ? [] : files(p);
    return /\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n) ? [p] : [];
  });
}

/** Other modules named in an import or asked for with `useIsModuleAvailable('x')`, `isAvailable('x')`, `withModuleGate('x', ...)`, `module: 'x'`. */
function usedBy(id: string): Set<string> {
  const used = new Set<string>();
  for (const f of files(join(FEATURES, id))) {
    const text = readFileSync(f, 'utf8');
    for (const m of text.matchAll(/(?:from|import)\s*\(?\s*'(?:@\/features\/|(?:\.\.\/)+)([a-z]+)(?:\/(?:public|index)(?:\.ts)?)?'/g)) if (modules.includes(m[1]!)) used.add(m[1]!);
    for (const m of text.matchAll(/(?:useIsModuleAvailable|isAvailable|withModuleGate|withSectionGate)\('([a-z-]+)'/g)) used.add(m[1]!);
  }
  used.delete(id);
  return used;
}

const manifests = new Map<string, ModuleManifest>();
for (const id of modules) manifests.set(id, ((await import(`../../features/${id}/manifest.ts`)) as { manifest: ModuleManifest }).manifest);
const declared = (m: ModuleManifest) => [...m.dependencies, ...(m.optionalDependencies ?? [])];

test('a module declares every module it uses', () => {
  const missing = modules.flatMap((id) => [...usedBy(id)].filter((x) => !declared(manifests.get(id)!).includes(x)).map((x) => `${id} uses ${x}`));
  assert.deepEqual(missing, []);
});

test('a module declares nothing it does not use', () => {
  /** Used without an import: through a contribution, a route or a server rule. Each with its reason. */
  const silent: Record<string, string> = {
    'video>chat': 'planned only: a call will start from a chat',
    'communities>social': 'the posts of a community are the page of the social module, opened by its route',
    'map>world': 'the map leads into the rooms',
  };
  const idle = modules.flatMap((id) => declared(manifests.get(id)!).filter((x) => !usedBy(id).has(x) && !silent[`${id}>${x}`]).map((x) => `${id} does not use ${x}`));
  assert.deepEqual(idle, []);
});

test('the real modules: complete, without a circle of requirements, each can be switched off remotely', () => {
  const fresh = () => {
    const r = new ModuleRegistry();
    r.registerAll([...manifests.values()].map((manifest) => ({ manifest })));
    return r;
  };
  assert.deepEqual(fresh().validate(), []);
  for (const id of modules) {
    const r = fresh();
    r.setSwitchedOff([id]);
    const closed = modules.filter((m) => r.isSwitchedOff(m));
    for (const m of closed) assert.equal(r.isAvailable(m), false, m);
    for (const m of modules) if (manifests.get(m)!.dependencies.includes(id)) assert.ok(closed.includes(m), `${m} needs ${id}`);
  }
});
