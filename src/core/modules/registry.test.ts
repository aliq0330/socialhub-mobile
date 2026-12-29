import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ModuleRegistry } from './registry.ts';
import type { FeatureModule, ModuleManifest } from './types.ts';

function mod(
  id: string,
  deps: string[] = [],
  extra: Partial<ModuleManifest> = {},
): FeatureModule {
  return {
    manifest: {
      id,
      name: id,
      description: `${id} module`,
      version: '1.0.0',
      category: 'social',
      status: 'active',
      icon: 'cube-outline',
      dependencies: deps,
      defaultEnabled: true,
      ...extra,
    },
  };
}

describe('ModuleRegistry', () => {
  it('registers modules and exposes metadata', () => {
    const r = new ModuleRegistry();
    r.register(mod('a'));
    assert.equal(r.has('a'), true);
    assert.equal(r.getManifest('a')?.name, 'a');
    assert.deepEqual(r.list().map((m) => m.id), ['a']);
  });

  it('rejects duplicate and invalid ids', () => {
    const r = new ModuleRegistry();
    r.register(mod('a'));
    assert.throws(() => r.register(mod('a')), /already registered/);
    assert.throws(() => r.register(mod('Bad_Id')), /Invalid module id/);
  });

  it('respects defaultEnabled', () => {
    const r = new ModuleRegistry();
    r.register(mod('a', [], { defaultEnabled: false }));
    assert.equal(r.isEnabled('a'), false);
    assert.equal(r.isAvailable('a'), false);
    assert.deepEqual(r.getUnavailableReason('a'), { code: 'disabled' });
  });

  it('availability follows required dependencies', () => {
    const r = new ModuleRegistry();
    r.registerAll([mod('a'), mod('b', ['a']), mod('c', ['b'])]);
    assert.equal(r.isAvailable('c'), true);
    assert.deepEqual(r.disable('a', { cascade: true }), { ok: true, changed: ['c', 'b', 'a'] });
    assert.equal(r.isAvailable('c'), false);
  });

  it('treats a missing dependency as unavailable', () => {
    const r = new ModuleRegistry();
    r.register(mod('b', ['ghost']));
    assert.equal(r.isAvailable('b'), false);
    assert.deepEqual(r.getUnavailableReason('b'), { code: 'missing-dependency', moduleIds: ['ghost'] });
    assert.equal(r.validate()[0]?.type, 'missing-dependency');
  });

  it('refuses to disable a module that others depend on, unless cascading', () => {
    const r = new ModuleRegistry();
    r.registerAll([mod('a'), mod('b', ['a'])]);
    const refused = r.disable('a');
    assert.equal(refused.ok, false);
    assert.deepEqual(!refused.ok && refused.blockedBy, ['b']);
    assert.equal(r.isEnabled('a'), true);
  });

  it('refuses to enable a module whose dependency is disabled, unless cascading', () => {
    const r = new ModuleRegistry();
    r.registerAll([mod('a', [], { defaultEnabled: false }), mod('b', ['a'], { defaultEnabled: false })]);
    const refused = r.enable('b');
    assert.equal(refused.ok, false);
    assert.deepEqual(!refused.ok && refused.blockedBy, ['a']);
    assert.deepEqual(r.enable('b', { cascade: true }), { ok: true, changed: ['a', 'b'] });
    assert.equal(r.isAvailable('b'), true);
  });

  it('never disables locked modules', () => {
    const r = new ModuleRegistry();
    r.registerAll([mod('core', [], { locked: true }), mod('x', ['core'])]);
    assert.equal(r.disable('core').ok, false);
    assert.equal(r.disable('core', { cascade: true }).ok, false);
    assert.equal(r.isEnabled('x'), true);
  });

  it('detects dependency cycles without hanging', () => {
    const r = new ModuleRegistry();
    r.registerAll([mod('a', ['b']), mod('b', ['a'])]);
    assert.equal(r.isAvailable('a'), false);
    assert.equal(r.validate().some((i) => i.type === 'dependency-cycle'), true);
    assert.equal(r.getLoadOrder().length, 2);
  });

  it('orders modules so dependencies load first', () => {
    const r = new ModuleRegistry();
    r.registerAll([mod('c', ['b']), mod('b', ['a']), mod('a')]);
    assert.deepEqual(r.getLoadOrder(), ['a', 'b', 'c']);
  });

  it('unregister is refused while dependents exist', () => {
    const r = new ModuleRegistry();
    r.registerAll([mod('a'), mod('b', ['a'])]);
    assert.throws(() => r.unregister('a'), /required by b/);
    r.unregister('b');
    r.unregister('a');
    assert.equal(r.list().length, 0);
  });

  it('collects contributions only from available modules, sorted by order', () => {
    const Dummy = () => null;
    const r = new ModuleRegistry();
    r.register({
      ...mod('a'),
      contributions: { homeSections: [{ id: 'a2', order: 20, component: Dummy }] },
    });
    r.register({
      ...mod('b', ['a']),
      contributions: { homeSections: [{ id: 'b1', order: 10, component: Dummy }] },
    });
    assert.deepEqual(r.getContributions('homeSections').map((c) => c.id), ['b1', 'a2']);
    r.disable('b');
    assert.deepEqual(r.getContributions('homeSections').map((c) => c.id), ['a2']);
    assert.deepEqual(r.getContributions('profileSections'), []);
  });

  it('notifies subscribers and bumps the snapshot only on real changes', () => {
    const r = new ModuleRegistry();
    let calls = 0;
    const unsubscribe = r.subscribe(() => {
      calls += 1;
    });
    r.register(mod('a'));
    const v1 = r.getSnapshot();
    r.enable('a'); // already enabled: no-op
    assert.equal(r.getSnapshot(), v1);
    r.disable('a');
    assert.equal(calls, 2);
    unsubscribe();
    r.enable('a');
    assert.equal(calls, 2);
  });

  it('collects extension-point values only from available modules', () => {
    const r = new ModuleRegistry();
    r.register({ ...mod('host'), extensions: undefined });
    r.register({ ...mod('plugin-a', ['host']), extensions: { 'host.things': ['a1', 'a2'] } });
    r.register({ ...mod('plugin-b'), extensions: { 'host.things': ['b1'], 'other.point': [1] } });
    assert.deepEqual(r.getExtensions<string>('host.things'), ['a1', 'a2', 'b1']);
    assert.deepEqual(r.getExtensions<number>('other.point'), [1]);
    assert.deepEqual(r.getExtensions('missing.point'), []);
    r.disable('plugin-a');
    assert.deepEqual(r.getExtensions<string>('host.things'), ['b1']);
  });
});

describe('ModuleRegistry: switched off remotely', () => {
  it('closes the module and everything that requires it, contributions and extensions included, and gives them back', () => {
    const Dummy = () => null;
    const r = new ModuleRegistry();
    r.register(mod('venues'));
    r.register({ ...mod('world', ['venues']), contributions: { homeHero: [{ id: 'w', order: 0, component: Dummy }] } });
    r.register({ ...mod('map', ['world']), extensions: { point: ['m'] } });
    r.register(mod('chat'));
    r.setSwitchedOff(['venues']);
    assert.deepEqual(['venues', 'world', 'map', 'chat'].map((id) => r.isAvailable(id)), [false, false, false, true]);
    assert.deepEqual(r.getUnavailableReason('map'), { code: 'switched-off' });
    assert.deepEqual(r.getContributions('homeHero'), []);
    assert.deepEqual(r.getExtensions('point'), []);
    // what the build ships switched on is untouched
    assert.equal(r.isEnabled('venues'), true);
    r.disable('map');
    r.setSwitchedOff([]);
    assert.equal(r.isAvailable('world'), true);
    assert.deepEqual(r.getUnavailableReason('map'), { code: 'disabled' });
  });

  it('names the switch that closes a module, and everything that falls with one', () => {
    const r = new ModuleRegistry();
    r.register(mod('venues'));
    r.register(mod('world', ['venues']));
    r.register(mod('map', ['world']));
    r.register(mod('places', ['world', 'chat']));
    r.register(mod('chat'));
    assert.deepEqual(r.getAllDependents('venues').sort(), ['map', 'places', 'world']);
    assert.deepEqual(r.getAllDependents('map'), []);
    r.setSwitchedOff(['venues']);
    assert.deepEqual(['venues', 'map', 'chat'].map((id) => r.switchedOffBy(id)), ['venues', 'venues', null]);
  });

  it('tells subscribers once per real change, also for a locked module; unknown ids are harmless', () => {
    const r = new ModuleRegistry();
    r.register({ manifest: { ...mod('feed').manifest, locked: true } });
    let calls = 0;
    r.subscribe(() => { calls += 1; });
    r.setSwitchedOff(['feed', 'nothing']);
    r.setSwitchedOff(['nothing', 'feed']);
    assert.equal(calls, 1);
    assert.equal(r.isAvailable('feed'), false);
  });
});
