import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { VenueRegistry, createCustomVenue, validateVenueDefinition } from '../venue-registry/index.ts';
import { BUILT_IN_VENUES, VENUE_TYPE_IDS, registerBuiltInVenues } from '../venue-types/index.ts';
import { setActiveLanguage } from '../../../../core/i18n/translate.ts';

// These tests assert the English wording; the Turkish wording is covered in src/core/i18n/__tests__.
setActiveLanguage('en');

describe('venue registration', () => {
  it('registers all fifteen built-in venue types, each with a valid manifest', () => {
    const registry = new VenueRegistry();
    registerBuiltInVenues(registry);
    assert.equal(registry.list().length, 15);
    for (const id of Object.values(VENUE_TYPE_IDS)) assert.ok(registry.has(id), `missing ${id}`);
    for (const def of BUILT_IN_VENUES) assert.deepEqual(validateVenueDefinition(def), [], def.id);
  });

  it('lists the six featured venues first, in discovery order', () => {
    const registry = new VenueRegistry();
    registerBuiltInVenues(registry);
    assert.deepEqual(
      registry.list().slice(0, 6).map((d) => d.id),
      ['wedding-registry-office', 'courtroom', 'concert-arena', 'cinema-hall', 'nightclub', 'cafe'],
    );
    assert.ok(registry.list().slice(0, 6).every((d) => d.featured));
  });

  it('rejects duplicates', () => {
    const registry = new VenueRegistry();
    const venue = createCustomVenue({ id: 'lounge', name: 'Lounge', description: 'x' });
    assert.equal(registry.registerVenue(venue).ok, true);
    const again = registry.registerVenue(venue);
    assert.equal(!again.ok && again.error.code, 'duplicate-venue');
  });

  it('rejects invalid manifests and reports every problem', () => {
    const base = createCustomVenue({ id: 'bad', name: 'Bad', description: 'x' });
    const broken = {
      ...base,
      id: 'Bad_Id',
      capacity: { min: 10, default: 5, max: 20 },
      hostRole: 'nobody',
      zones: [{ id: 'z', label: 'Z', kind: 'other' as const, allowedRoles: ['ghost'] }],
      interactions: [{ id: 'x', label: 'X', icon: 'i', permission: 'stage.perform', target: 'none' as const, cooldownMs: 0 }],
      phases: { initial: 'a', phases: [{ id: 'a', label: 'A', next: ['zzz'] }, { id: 'orphan', label: 'O', next: [] }] },
    };
    const messages = validateVenueDefinition(broken).map((i) => i.message).join('\n');
    assert.match(messages, /Invalid id/);
    assert.match(messages, /Capacity/);
    assert.match(messages, /hostRole/);
    assert.match(messages, /unknown role "ghost"/);
    assert.match(messages, /no role grants/);
    assert.match(messages, /unknown phase "zzz"/);
    assert.match(messages, /unreachable/);
    const registry = new VenueRegistry();
    const result = registry.registerVenue(broken);
    assert.equal(!result.ok && result.error.code, 'invalid-definition');
    assert.equal(registry.has('Bad_Id'), false);
  });

  it('requires the host role to be unique and able to moderate', () => {
    const base = createCustomVenue({ id: 'v', name: 'V', description: 'x' });
    const noMod = { ...base, roles: base.roles.map((r) => (r.id === 'host' ? { ...r, permissions: ['chat.read' as const] } : r)) };
    assert.match(validateVenueDefinition(noMod).map((i) => i.message).join(), /room.moderate/);
    const unlimited = { ...base, roles: base.roles.map((r) => (r.id === 'host' ? { ...r, maxCount: undefined } : r)) };
    assert.match(validateVenueDefinition(unlimited).map((i) => i.message).join(), /maxCount 1/);
  });

  it('supports future custom venues without engine changes', () => {
    const registry = new VenueRegistry();
    const result = registry.registerVenue(
      createCustomVenue({
        id: 'rooftop-bar',
        name: 'Rooftop Bar',
        description: 'Sunset drinks',
        capacity: { default: 15, max: 30 },
        settings: [{ key: 'theme', label: 'Theme', type: 'choice', default: 'sunset', options: ['sunset', 'night'] }],
      }),
    );
    assert.equal(result.ok, true);
    assert.equal(registry.get('rooftop-bar')?.category, 'custom');
    assert.equal(registry.get('rooftop-bar')?.capacity.max, 30);
  });
});

describe('venue availability gate', () => {
  it('can be switched off and on per venue', () => {
    const registry = new VenueRegistry();
    registerBuiltInVenues(registry);
    assert.equal(registry.isAvailable('cafe'), true);
    registry.setEnabled('cafe', false);
    assert.deepEqual(registry.getGate('cafe'), { available: false, reason: 'Turned off' });
    assert.equal(registry.isAvailable('park'), true, 'other venues are unaffected');
    registry.setEnabled('cafe', true);
    assert.equal(registry.isAvailable('cafe'), true);
    assert.equal(registry.setEnabled('nope', true).ok, false);
  });

  it('follows the app module registry for required modules', () => {
    const available = new Set(['chat']);
    const registry = new VenueRegistry({ isModuleAvailable: (id) => available.has(id) });
    registry.registerVenue(createCustomVenue({ id: 'studio', name: 'Studio', description: 'x', modules: { requires: ['chat', 'voice'] } }));
    assert.equal(registry.isAvailable('studio'), false);
    assert.match(registry.getGate('studio').reason ?? '', /voice/);
    available.add('voice');
    assert.equal(registry.isAvailable('studio'), true);
  });

  it('treats unknown venues as unavailable', () => {
    assert.deepEqual(new VenueRegistry().getGate('ghost'), { available: false, reason: 'Not installed' });
  });

  it('notifies subscribers when venues change', () => {
    const registry = new VenueRegistry();
    let calls = 0;
    registry.subscribe(() => (calls += 1));
    registerBuiltInVenues(registry);
    registry.setEnabled('cafe', false);
    // One notification per registered venue, plus one for the setEnabled call.
    assert.equal(calls, BUILT_IN_VENUES.length + 1);
  });
});

describe('extension venues (contributed by other modules)', () => {
  it('registers contributed venues, ignores invalid ones, and removes them when contributors disappear', () => {
    const registry = new VenueRegistry();
    registerBuiltInVenues(registry);
    const good = createCustomVenue({ id: 'bowling-alley', name: 'Bowling Alley', description: 'Strikes' });
    const bad = { ...createCustomVenue({ id: 'broken-one', name: 'Broken', description: 'x' }), hostRole: 'none' };

    const problems = registry.syncExtensions([good, bad]);
    assert.equal(registry.has('bowling-alley'), true);
    assert.equal(registry.has('broken-one'), false);
    assert.equal(problems.length, 1);

    registry.syncExtensions([]);
    assert.equal(registry.has('bowling-alley'), false);
    assert.equal(registry.has('cafe'), true, 'built-ins are never removed by a sync');
  });
});
