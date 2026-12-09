import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ANIMATION_IDS, ANIMATIONS } from '../../../features/avatar/domain/animation.ts';
import { catalogKey } from '../../../features/avatar/domain/catalogText.ts';
import { AVATAR_CATALOG } from '../../../features/avatar/catalog/index.ts';
import { BUILT_IN_VENUES } from '../../../features/venues/engine/venue-types/index.ts';
import { localizeVenue } from '../../../features/venues/engine/venue-core/localize.ts';
import { BUILT_IN_LAYOUTS } from '../../../features/world/engine/layouts/index.ts';
import { EMOTES } from '../../../features/world/engine/interactions.ts';
import { eventTimeLabel } from '../../../features/world/engine/worldEvents.ts';
import { rawMessage, setActiveLanguage, translate } from '../translate.ts';
import { labelOr } from '../keys.ts';
import { read, ROOT } from './support.ts';

const both = (key: string) => {
  assert.ok(rawMessage('en', key), `en: ${key}`);
  assert.ok(rawMessage('tr', key), `tr: ${key}`);
};

describe('data-driven text is translated in both languages', () => {
  it('translates every field of the 15 built-in venues (name, tagline, roles, zones, interactions, settings, phases)', () => {
    assert.equal(BUILT_IN_VENUES.length, 15);
    for (const def of BUILT_IN_VENUES) {
      const base = `venues.types.${def.id}`;
      for (const leaf of ['name', 'description', 'tagline']) both(`${base}.${leaf}`);
      for (const r of def.roles) {
        // Roles without their own text fall back to the shared default roles (host, guest).
        const own = rawMessage('tr', `${base}.roles.${r.id}.label`) ?? rawMessage('tr', `venues.defaults.roles.${r.id}.label`);
        assert.ok(own, `${def.id} role ${r.id}`);
      }
      for (const z of def.zones) both(`${base}.zones.${z.id}`);
      for (const i of def.interactions) both(`${base}.interactions.${i.id}`);
      for (const s of def.settings) both(`${base}.settings.${s.key}`);
      for (const p of def.phases?.phases ?? []) both(`${base}.phases.${p.id}`);
    }
  });

  it('shows a venue in Turkish and in English from the same definition', () => {
    const wedding = BUILT_IN_VENUES.find((v) => v.id === 'wedding-registry-office')!;
    assert.equal(localizeVenue(wedding, 'en').name, 'Wedding Registry Office');
    assert.equal(localizeVenue(wedding, 'tr').name, 'Evlendirme dairesi');
    assert.notEqual(localizeVenue(wedding, 'tr').roles[0]!.label, localizeVenue(wedding, 'en').roles[0]!.label);
  });

  it('translates every avatar catalogue label (hair, colours, clothes, categories)', () => {
    const labels = new Set<string>();
    const walk = (node: unknown): void => {
      if (Array.isArray(node)) node.forEach(walk);
      else if (node && typeof node === 'object') {
        const o = node as Record<string, unknown>;
        for (const k of ['label', 'name'] as const) if (typeof o[k] === 'string') labels.add(o[k] as string);
        Object.values(o).forEach(walk);
      }
    };
    walk(AVATAR_CATALOG);
    assert.ok(labels.size > 100);
    for (const label of labels) both(`avatar.catalog.${catalogKey(label)}`);
    setActiveLanguage('tr');
    assert.equal(labelOr('avatar.catalog', 'Dark brown'), 'Koyu kahverengi');
    setActiveLanguage('en');
    assert.equal(labelOr('avatar.catalog', 'Dark brown'), 'Dark brown');
  });

  it('translates the avatar animation names', () => {
    for (const id of ANIMATION_IDS) {
      both(`avatar.animations.${id}`);
      assert.equal(rawMessage('en', `avatar.animations.${id}`), ANIMATIONS[id].label, `${id}: English text matches the fallback`);
    }
  });

  it('translates every landmark name on the world maps', () => {
    let n = 0;
    for (const layout of BUILT_IN_LAYOUTS) {
      for (const p of layout.interactionPoints) {
        n++;
        setActiveLanguage('tr');
        const tr = p.label;
        setActiveLanguage('en');
        const en = p.label;
        assert.ok(rawMessage('tr', `multiplayer.landmarks.${labelKeyOf(en)}`), `${layout.venueId}: ${en} has no Turkish landmark text`);
        assert.ok(tr.length > 0);
      }
    }
    assert.ok(n > 30);
  });

  it('translates the module names and descriptions shown in Settings', () => {
    const ids = [...read(`${ROOT}/src/features/index.ts`).matchAll(/import \{ (\w+)Module \} from '\.\/(\w+)'/g)].map((m) => m[2]!);
    assert.ok(ids.length >= 15);
    for (const dir of ids) {
      const manifest = read(`${ROOT}/src/features/${dir}/manifest.ts`);
      const id = /id: '([a-z-]+)'/.exec(manifest)![1]!;
      both(`modules.${id}.name`);
      both(`modules.${id}.description`);
    }
  });

  it('translates emotes, event times and shared interaction labels', () => {
    setActiveLanguage('tr');
    assert.equal(EMOTES.find((e) => e.id === 'wave')!.label, 'El salla');
    assert.equal(EMOTES.find((e) => e.id === 'clap')!.label, 'Alkışla');
    setActiveLanguage('en');
    assert.equal(EMOTES.find((e) => e.id === 'wave')!.label, 'Wave');
    const soon = { id: 'e', status: 'scheduled', startsAt: new Date(Date.now() + 30 * 60_000 + 5_000).toISOString() } as Parameters<typeof eventTimeLabel>[0];
    setActiveLanguage('tr');
    assert.match(eventTimeLabel(soon, Date.now()), /dk\. içinde başlıyor/);
    setActiveLanguage('en');
    assert.match(eventTimeLabel(soon, Date.now()), /Starts in \d+ min/);
  });

  it('keeps text of services in the language that is active when they answer', () => {
    setActiveLanguage('tr');
    assert.equal(translate('multiplayer.errors.roomFull'), 'Bu oda dolu.');
    setActiveLanguage('en');
    assert.equal(translate('multiplayer.errors.roomFull'), 'This room is full.');
  });
});

function labelKeyOf(label: string): string {
  return catalogKey(label);
}
